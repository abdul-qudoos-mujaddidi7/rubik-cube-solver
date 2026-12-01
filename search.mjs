// Phase B's search driver: a deterministic bounded two-phase search that treats the length of the whole solution, not
// the length of each phase, as the thing to minimise, plus the checks every answer has to pass before it is written.
// make.fun's own work; it reuses twophase.mjs's coordinates, move tables and pruning tables unchanged (those come from
// cubejs 1.3.2, MIT, NOTICE) and replaces only the driver.
//
// cubejs's solve() walks phase 1 by iterative deepening and, at the first phase-1 leaf whose phase 2 fits, stops. This
// driver keeps the phase-1 walk and changes what happens at the leaves:
//
//   * `bound` is the length of the best solution in hand so far; a leaf at depth d1 is only worth phase 2 if
//     d1 + d2min < bound, and then phase 2 is searched at increasing depth d2 = d2min .. bound - 1 - d1. The search
//     therefore only ever spends nodes on splits that can still beat the best answer -- total length is the bound.
//   * every leaf is tried, not just the first: phase 2 continues the same phase-1 walk, so a shorter answer found
//     late is still found. Each success lowers `bound` for the leaves after it, which tightens the rest of the walk.
//   * phase 1 is walk-once: the leaves come from a single iterative deepening to MAX_PHASE1, so the phase-1 tree is
//     not rebuilt for every new bound (that is what eats a budget in a naive "restart per target length" descent).
//
// Deterministic: the tree, the move order, MAX_PHASE1 and the node budget are fixed, and nothing reads the clock.

import {
  COORD,
  IN_MOVES2,
  N_SLICE1,
  N_SLICE2,
  NEXT1,
  NEXT2,
  PARITY_MOVE,
  cornerParity,
  initTables,
  solve,
  tables,
} from './twophase.mjs';
import { initOrientations, inverseCube, reverseInverse } from './orient.mjs';

/** Longest phase-1 prefix worth searching: Kociemba's phase 1 never needs more than 12 moves. */
export const MAX_PHASE1 = 12;

/** Longest phase-2 tail worth searching: every cube of <U, D, R2, F2, L2, B2> is at most 18 moves from solved. */
export const MAX_PHASE2 = 18;

/**
 * The shortest solution of `cube` that `nodes` phase-1/phase-2 nodes can find, never longer than `maxLength` moves.
 * {moves, nodes, exhausted}: moves is null when nothing fits the budget, nodes is what was spent, and exhausted says
 * the phase-1 walk ran out on its own rather than on the budget.
 */
export function search(cube, { nodes = 3_000_000, maxLength = 22, maxPhase1 = MAX_PHASE1 } = {}) {
  initTables();
  const T = tables();

  const flip0 = COORD.flip.get(cube);
  const twist0 = COORD.twist.get(cube);
  const frtobr0 = COORD.FRtoBR.get(cube);
  const slice0 = (frtobr0 / 24) | 0;
  const parity0 = cornerParity(cube);
  const urftodlf0 = COORD.URFtoDLF.get(cube);
  const urtoul0 = COORD.URtoUL.get(cube);
  const ubtodf0 = COORD.UBtoDF.get(cube);

  const path = new Int8Array(64);
  let best = null;
  let bound = maxLength + 1;
  let spent = 0;
  let out = false;

  const dist1 = (flip, twist, slice) =>
    Math.max(T.sliceFlip[N_SLICE1 * flip + slice], T.sliceTwist[N_SLICE1 * twist + slice]);
  const dist2 = (urtodf, urftodlf, frtobr, parity) =>
    Math.max(
      T.sliceURtoDFParity[(N_SLICE2 * urtodf + frtobr) * 2 + parity],
      T.sliceURFtoDLFParity[(N_SLICE2 * urftodlf + frtobr) * 2 + parity],
    );

  function phase2(depth, togo, urtodf, urftodlf, frtobr, parity, last) {
    if (++spent > nodes) {
      out = true;
      return false;
    }
    if (togo === 0) return dist2(urtodf, urftodlf, frtobr, parity) === 0;
    if (dist2(urtodf, urftodlf, frtobr, parity) > togo) return false;
    const next = NEXT2[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      if (
        phase2(
          depth + 1,
          togo - 1,
          T.URtoDF[urtodf * 18 + m],
          T.URFtoDLF[urftodlf * 18 + m],
          T.FRtoBR[frtobr * 18 + m],
          PARITY_MOVE[parity][m],
          (m / 3) | 0,
        )
      )
        return true;
      if (out) return false;
    }
    return false;
  }

  /** A phase-1 leaf: the split after `d1` moves, and the phase-2 tails that could still beat `bound`. */
  function splitAt(d1) {
    let urftodlf = urftodlf0;
    let frtobr = frtobr0;
    let parity = parity0;
    let urtoul = urtoul0;
    let ubtodf = ubtodf0;
    for (let i = 0; i < d1; i++) {
      const m = path[i];
      urftodlf = T.URFtoDLF[urftodlf * 18 + m];
      frtobr = T.FRtoBR[frtobr * 18 + m];
      parity = PARITY_MOVE[parity][m];
      urtoul = T.URtoUL[urtoul * 18 + m];
      ubtodf = T.UBtoDF[ubtodf * 18 + m];
    }
    const urtodf = T.merge[urtoul * 336 + ubtodf];
    if (urtodf < 0) return;
    const d2min = dist2(urtodf, urftodlf, frtobr, parity);
    const d2max = Math.min(MAX_PHASE2, bound - 1 - d1);
    if (d2min > d2max) return;
    const last = d1 === 0 ? 6 : (path[d1 - 1] / 3) | 0;
    for (let d2 = d2min; d2 <= d2max; d2++) {
      if (phase2(d1, d2, urtodf, urftodlf, frtobr, parity, last)) {
        best = Array.from(path.subarray(0, d1 + d2));
        bound = d1 + d2;
        return; // the shallowest tail this leaf can finish in: nothing deeper here can beat it
      }
      if (out) return;
    }
  }

  function phase1(depth, togo, flip, twist, slice, last) {
    if (++spent > nodes) {
      out = true;
      return;
    }
    if (togo === 0) {
      if (dist1(flip, twist, slice) === 0 && (depth === 0 || !IN_MOVES2[path[depth - 1]])) splitAt(depth);
      return;
    }
    if (dist1(flip, twist, slice) > togo) return;
    const next = NEXT1[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      phase1(
        depth + 1,
        togo - 1,
        T.flip[flip * 18 + m],
        T.twist[twist * 18 + m],
        (T.FRtoBR[slice * 24 * 18 + m] / 24) | 0,
        (m / 3) | 0,
      );
      if (out) return;
    }
  }

  const cap = Math.min(maxPhase1, maxLength);
  for (let d1 = 0; d1 <= cap && !out; d1++) phase1(0, d1, flip0, twist0, slice0, 6);

  return { moves: best, nodes: spent > nodes ? nodes : spent, exhausted: !out };
}

/**
 * The shortest verified answer a fixed budget can find for `cube`, searched over equivalent cubes: the cube itself,
 * its inverse, and the rotations `initOrientations()` verified. {moves, from, variants}.
 *
 * Every search is asked only for an answer shorter than the best one held, so the later ones cost less the better the
 * early ones do. A translated answer is replayed on the original cube before it can replace the best one, and a
 * candidate that fails that replay is dropped, never used: the fallback always remains.
 */
export function bestOf(cube, opts = {}) {
  const {
    nodes = 3_000_000,
    rotationNodes = 3_000_000,
    maxLength = 22,
    rotations = initOrientations(),
  } = opts;

  const variants = [];
  let best = solve(cube, { maxLength, first: true }).moves ?? [];
  const why = check(cube, best);
  if (why !== null) throw new Error(`the fallback answer failed its own check (${why})`);
  let from = 'fallback';
  variants.push({ from, length: best.length, nodes: 0 });
  if (best.length === 0) return { moves: best, from, variants };

  /** Searches `target`, translates what it finds, and keeps it only if it is shorter and solves `cube`. */
  const run = (label, target, budget, translate) => {
    const r = search(target, { nodes: budget, maxLength: Math.min(maxLength, best.length - 1) });
    const moves = r.moves === null ? null : translate(r.moves);
    variants.push({ from: label, length: moves === null ? null : moves.length, nodes: r.nodes });
    if (moves === null || moves.length >= best.length) return;
    if (check(cube, moves) !== null) return;
    best = moves;
    from = label;
  };

  run('original', cube, nodes, (moves) => moves);
  run('inverse', inverseCube(cube), nodes, reverseInverse);
  for (const r of rotations) run(r.name, r.cube(cube), rotationNodes, r.unrotate);

  return { moves: best, from, variants };
}

/**
 * Why `moves` is not an answer for `cube`, or null when it is one: the move numbers are all turns, no face turns
 * twice running (they would merge into one move), and replaying them solves the cube.
 */
export function check(cube, moves) {
  if (!Array.isArray(moves)) return 'no moves';
  if (moves.length === 0) return cube.isSolved() ? null : 'no moves';
  if (moves.length > 100) return 'too many moves';
  let prevFace = -1;
  for (const m of moves) {
    if (!Number.isInteger(m) || m < 0 || m > 17) return `move ${m} is no turn`;
    const face = (m / 3) | 0;
    if (face === prevFace) return 'two turns of one face running';
    prevFace = face;
  }
  return cube.clone().apply(moves).isSolved() ? null : 'does not solve the cube';
}
