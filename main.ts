// Phase C's entry for rubiks-cube-solver-01. The two-phase algorithm is Herbert Kociemba's, as cubejs 1.3.2 implements
// it (twophase.mjs, its coordinates, move tables and pruning tables; cube.mjs its cubie model; MIT, NOTICE). This driver
// changes only the search policy and the answer's checks:
//
//   * a fallback first: cubejs's solve() with `first` gives a valid answer within 22 moves, cheaply;
//   * then a fixed node budget per equivalent cube: the cube itself, its inverse, and a few whole-cube rotations
//     (orient.mjs, each transform verified before it is used), searched by search.mjs's total-length descent, each one
//     asked only for an answer shorter than the best one held so far;
//   * every translated answer is replayed on the original cube before it may replace the best, and the text must fit
//     the 1,024 bytes the scorer allows. Nothing unverified is written.
//
// The searches count nodes, never the clock, so two runs of the same input write the same bytes.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { initTables } from './twophase.mjs';
import { bestOf } from './search.mjs';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
/** Search nodes for the original cube and for its inverse: ten cubes spend ten of each, well inside 60 s. */
const NODES = 3_000_000;
/** Search nodes for each rotated orientation. */
const ROTATION_NODES = 3_000_000;
/** The scorer's par is at most 16, and 22 is the house baseline's ceiling: never answer longer than that. */
const MAX_LENGTH = 22;

initTables();
for (const id of readdirSync(I).sort()) {
  const cube = Cube.fromFacelets(readFileSync(join(I, id, 'cube.txt'), 'utf8').trim());
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);

  const answer = bestOf(cube, { nodes: NODES, rotationNodes: ROTATION_NODES, maxLength: MAX_LENGTH });

  const text = answer.moves.map(moveName).join(' ') + '\n';
  if (Buffer.byteLength(text) > 1024) throw new Error(`${id}: the answer is ${Buffer.byteLength(text)} bytes`);
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), text);
}
