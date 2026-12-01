// Phase B's entry for rubiks-cube-solver-01. The two-phase algorithm is Herbert Kociemba's, as cubejs 1.3.2
// implements it (twophase.mjs, its coordinates, move tables and pruning tables; cube.mjs its cubie model; MIT,
// NOTICE). This driver changes only the search policy and the answer's checks:
//
//   * a fallback first: cubejs's solve() with `first` gives a valid answer within 22 moves, cheaply;
//   * then search.mjs's total-length descent, which bounds the whole solution rather than each phase and lowers
//     the bound every time it finds something shorter, until its fixed node budget is spent;
//   * the shorter answer is used only if replaying it solves the cube with no two turns of one face running, and
//     the text fits the 1,024 bytes the scorer allows. Nothing unverified is written.
//
// Its search counts nodes, never the clock, so two runs of the same input write the same bytes.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { initTables, solve } from './twophase.mjs';
import { check, search } from './search.mjs';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
/** Search nodes per cube: ten cubes spend ten of these, well inside the 60 s wall budget. */
const NODES = 3_000_000;
/** The scorer's par is at most 16, and 22 is the house baseline's ceiling: never answer longer than that. */
const MAX_LENGTH = 22;

initTables();
for (const id of readdirSync(I).sort()) {
  const cube = Cube.fromFacelets(readFileSync(join(I, id, 'cube.txt'), 'utf8').trim());
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);

  // The fallback: the house baseline's own answer, always valid, at most 22 moves.
  const base = solve(cube, { maxLength: MAX_LENGTH, first: true });
  let moves = base.moves ?? [];
  if (check(cube, moves) !== null) throw new Error(`${id}: the fallback answer failed its own check`);

  // The budget: look for anything strictly shorter than what we already hold (nothing to look for when the cube is
  // already solved, and the empty answer is the shortest there is).
  if (moves.length > 0) {
    const better = search(cube, { nodes: NODES, maxLength: Math.min(MAX_LENGTH, moves.length - 1) });
    if (better.moves !== null && better.moves.length < moves.length) {
      const why = check(cube, better.moves);
      if (why !== null) throw new Error(`${id}: the search answer failed its own check (${why})`);
      moves = better.moves;
    }
  }

  const text = moves.map(moveName).join(' ') + '\n';
  if (Buffer.byteLength(text) > 1024) throw new Error(`${id}: the answer is ${Buffer.byteLength(text)} bytes`);
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), text);
}
