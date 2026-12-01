// Phase C's equivalent cubes: the inverse state, and the whole-cube rotations. make.fun's own work over cube.mjs's
// cubie model and the facelet net its header draws; nothing else is borrowed.
//
// Both are one trick. A solution of a cube S is its group inverse S^-1 written out as a word, so:
//
//   * the inverse state: a word w solves S^-1 exactly when w = S, so reading that word backwards with every turn
//     inverted gives S^-1, which solves S. Same length as the word the search found, on a different cube, so the
//     search takes a different path through a different tree.
//   * a rotation R: turning the cube in the hand renames its faces, and a word w solves R(S) exactly when R^-1(w)
//     solves S. The 24 rotations are proper rotations of space, so a face turn keeps its sense under one (a clockwise
//     R is still a clockwise R): the move map is a permutation of the 18 moves, not a new set of them.
//
// Each rotation is built from coordinates. Every facelet has a position and an outward normal in {-1,0,1}^3, taken from
// the net in cube.mjs's header (U and D are numbered from the F side, R, F, L and B with U up), and a rotation is a
// 3x3 signed permutation matrix of determinant +1. Its move map is not written down on paper and trusted: it is
// searched for. The move a rotation maps m to is the one move that turns the rotated cube into the rotation of the cube
// m turned (a move is determined by its effect, so that move is unique). A rotation whose map is not found is dropped.

import { Cube, FACES } from './cube.mjs';

/** The outward normal of each face, in FACES order (x right, y up, z front). */
const NORMAL = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [0, -1, 0], [-1, 0, 0], [0, 0, -1]];

/** Each face's nine facelets read row by row from outside: [right, up] of that picture, in space. */
const NET = [
  [[1, 0, 0], [0, 0, -1]], // U: F at the foot of its picture, so its rows run back to front
  [[0, 0, -1], [0, 1, 0]], // R: U up, F left
  [[1, 0, 0], [0, 1, 0]], // F: U up, R right
  [[1, 0, 0], [0, 0, 1]], // D: F at the head of its picture, so its rows run front to back
  [[0, 0, 1], [0, 1, 0]], // L: U up, F right
  [[-1, 0, 0], [0, 1, 0]], // B: U up, R left
];

/** Position and normal of facelet i, and the facelet at a (position, normal) pair. */
const POS = [];
const NRM = [];
const AT = new Map();
for (let f = 0; f < 6; f++) {
  const n = NORMAL[f];
  const [right, up] = NET[f];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const u = c - 1;
      const v = 1 - r;
      const p = [0, 1, 2].map((k) => n[k] + u * right[k] + v * up[k]);
      AT.set(`${p}|${n}`, 9 * f + 3 * r + c);
      POS.push(p);
      NRM.push(n);
    }
  }
}

const mul = (q, v) => [
  q[0][0] * v[0] + q[0][1] * v[1] + q[0][2] * v[2],
  q[1][0] * v[0] + q[1][1] * v[1] + q[1][2] * v[2],
  q[2][0] * v[0] + q[2][1] * v[1] + q[2][2] * v[2],
];
const dot = (a, b) => [0, 1, 2].map((i) => [0, 1, 2].map((j) => a[i][0] * b[0][j] + a[i][1] * b[1][j] + a[i][2] * b[2][j]));
const same3 = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];

/** Quarter turns of the whole cube about +x and +y, right-handed; the two of them make all 24 rotations. */
const X = [[1, 0, 0], [0, 0, -1], [0, 1, 0]];
const Y = [[0, 0, 1], [0, 1, 0], [-1, 0, 0]];

const I3 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

/**
 * The 24 rotations, each named by the shortest run of quarter turns about x and y that makes it, written in the order
 * they are applied ('x y' is x then y, and two turns of one axis merge: 'x x' is 'x2', 'x x x' is "x'"). Walked out
 * from the identity, so the table is complete and every name is one rotation; 'id' is the cube as it came in.
 */
const NAMED = (() => {
  const POWER = [null, '', '2', "'"];
  const gens = [
    [0, 1, X],
    [1, 1, Y],
    [0, 3, dot(dot(X, X), X)],
    [1, 3, dot(dot(Y, Y), Y)],
  ];
  const parts = (list, axis, power) => {
    const out = list.slice();
    const last = out[out.length - 1];
    if (last !== undefined && last[0] === axis) {
      const sum = (last[1] + power) % 4;
      if (sum === 0) out.pop();
      else out[out.length - 1] = [axis, sum];
    } else out.push([axis, power]);
    return out;
  };
  const nameOf = (list) =>
    list.length === 0 ? 'id' : list.map(([axis, power]) => (axis === 0 ? 'x' : 'y') + POWER[power]).join(' ');

  const seen = new Set([I3.join()]);
  const queue = [{ q: I3, parts: [] }];
  const out = [];
  while (queue.length > 0) {
    const cur = queue.shift();
    out.push({ name: nameOf(cur.parts), q: cur.q });
    for (const [axis, power, g] of gens) {
      const q = dot(g, cur.q);
      if (seen.has(q.join())) continue;
      seen.add(q.join());
      queue.push({ q, parts: parts(cur.parts, axis, power) });
    }
  }
  return out;
})();

if (NAMED.length !== 24) throw new Error(`the rotations are ${NAMED.length} of 24`);
if (new Set(NAMED.map((r) => r.q.join())).size !== 24) throw new Error('two rotations share a matrix');
if (new Set(NAMED.map((r) => r.name)).size !== 24) throw new Error('two rotations share a name');

/**
 * The rotations to search, in the order they are searched: a quarter and a half turn about R's axis (x, x2) and about
 * F's axis (z, z2). Each one carries U's face to a different face, so each puts a different phase-1 problem in front of
 * the search, and a rotation about U's own axis would only rename the faces of the same one. Measured on the practice
 * cubes at a fixed budget per orientation: these four beat six and beat all twenty-four, so what pays is a different
 * problem, not more of them. The set is small on purpose, since every orientation costs a whole search per cube.
 */
const WANTED = ['x', 'x2', 'z', 'z2'];

/** A fixed scramble, so the move map is derived the same way on every run. */
const PROBE = new Cube().apply([0, 4, 8, 13, 16, 2, 7, 11]);

/** The 18 moves, inverted: a quarter turn one way becomes a quarter turn the other, a half turn stays as it is. */
const INVERSE_MOVE = new Int8Array(18);
for (let m = 0; m < 18; m++) INVERSE_MOVE[m] = m - (m % 3) + (2 - (m % 3));

/** The cube S^-1: this cube's state undone. */
export function inverseCube(c) {
  const inv = new Cube();
  for (let p = 0; p < 8; p++) {
    const k = c.cp[p];
    inv.cp[k] = p;
    inv.co[k] = (3 - c.co[p]) % 3;
  }
  for (let p = 0; p < 12; p++) {
    const k = c.ep[p];
    inv.ep[k] = p;
    inv.eo[k] = c.eo[p];
  }
  return inv;
}

/** A word as its group inverse: the moves reversed, each one inverted. */
export function reverseInverse(moves) {
  const out = new Array(moves.length);
  for (let i = 0; i < moves.length; i++) out[i] = INVERSE_MOVE[moves[moves.length - 1 - i]];
  return out;
}

const sameCube = (a, b) => {
  for (let i = 0; i < 8; i++) if (a.cp[i] !== b.cp[i] || a.co[i] !== b.co[i]) return false;
  for (let i = 0; i < 12; i++) if (a.ep[i] !== b.ep[i] || a.eo[i] !== b.eo[i]) return false;
  return true;
};

/** One rotation, with its facelet map and the derived move map; throws rather than return a doubtful one. */
function build({ name, q }) {
  const tau = new Int8Array(54);
  const faceOf = new Int8Array(6);
  for (let f = 0; f < 6; f++) faceOf[f] = NORMAL.findIndex((n) => same3(mul(q, NORMAL[f]), n));
  for (let i = 0; i < 54; i++) {
    const j = AT.get(`${mul(q, POS[i])}|${mul(q, NRM[i])}`);
    if (j === undefined) throw new Error(`rotation ${name}: facelet ${i} has nowhere to go`);
    tau[i] = j;
  }

  const cube = (c) => {
    const s = c.toFacelets();
    const out = new Array(54);
    for (let i = 0; i < 54; i++) out[tau[i]] = FACES[faceOf[FACES.indexOf(s[i])]];
    const r = Cube.fromFacelets(out.join(''));
    if (r === null) throw new Error(`rotation ${name} turned a cube into no cube`);
    return r;
  };

  const probe = cube(PROBE);
  if (!cube(new Cube()).isSolved()) throw new Error(`rotation ${name} does not keep the solved cube solved`);
  const fwd = new Int8Array(18);
  const seen = new Set();
  for (let m = 0; m < 18; m++) {
    const want = cube(PROBE.clone().turn(m));
    let hit = -1;
    for (let k = 0; k < 18 && hit < 0; k++) if (sameCube(probe.clone().turn(k), want)) hit = k;
    if (hit < 0) throw new Error(`rotation ${name} has no image for move ${m}`);
    if (seen.has(hit)) throw new Error(`rotation ${name} maps two moves to ${hit}`);
    seen.add(hit);
    fwd[m] = hit;
  }
  const back = new Int8Array(18);
  for (let m = 0; m < 18; m++) back[fwd[m]] = m;

  return {
    name,
    fwd,
    back,
    /** This cube in the rotated orientation: the same cube, its faces renamed. */
    cube,
    /** A solution of `cube(c)` as a solution of `c`. */
    unrotate: (moves) => moves.map((m) => back[m]),
  };
}

/**
 * The names of the usual cube notation, resolved to the canonical name the walk gave the same matrix: z turns the whole
 * cube a quarter turn about F's axis and z2 a half turn, which is what "x y' x'" and "x2 y2" are.
 */
const ALIAS = { z: "x y' x'", z2: 'x2 y2', "z'": "x y x'" };

/** Every rotation `rotation()` can build, by name. */
export const ROTATION_NAMES = NAMED.map((r) => r.name).concat(Object.keys(ALIAS));

const built = new Map();

/** One verified rotation by name. Throws if the rotation is not a symmetry of the cube. */
export function rotation(name) {
  let r = built.get(name);
  if (r === undefined) {
    const named = NAMED.find((n) => n.name === (ALIAS[name] ?? name));
    if (named === undefined) throw new Error(`no rotation named ${name}`);
    r = Object.assign(build(named), { name });
    built.set(name, r);
  }
  return r;
}

/** The verified rotations to search, in a fixed order. */
export function initOrientations() {
  return WANTED.map(rotation);
}
