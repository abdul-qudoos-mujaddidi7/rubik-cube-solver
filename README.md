# Rubik's Cube Solver

[![make.fun](https://make.fun/badge/rubiks-cube-solver-01-run-20261129.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129)
[![Rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/abdul-qudoos-mujaddidi7/rubik-cube-solver/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129)
[![Reward pool](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/abdul-qudoos-mujaddidi7/rubik-cube-solver/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129)

A deterministic 3×3×3 Rubik's Cube solver in dependency-free JavaScript for Node 22. It reads a scrambled
cube, searches for a short solution with a bounded two-phase algorithm, verifies the answer by replaying it,
and writes the move list in the half-turn metric.

Entry for the [make.fun Rubik's Cube Solver competition](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129)
(`rubiks-cube-solver-01-run-20261129`).

## How it works

The solver is Herbert Kociemba's two-phase algorithm, as cubejs 1.3.2 implements it, with a search policy of
its own on top.

1. **Two phases.** Phase 1 turns the cube into the `G1` subgroup (corner and edge orientations solved, the
   four middle-slice edges in their slice) using coordinates and pruning tables. Phase 2 finishes the cube
   inside `G1`, where the branching factor is small enough to search deeply.
2. **Total-length descent.** Instead of minimizing each phase separately, the driver bounds the length of the
   *whole* solution: a phase-1 leaf is only extended when the best possible completion can still beat the
   answer already in hand, and every shorter solution found lowers the bound for the rest of the walk.
3. **Equivalent cubes.** A solution of a cube is its inverse written as a word, and turning a cube in the hand
   only renames its faces. The driver therefore also searches the cube's inverse state and its 24 rotated
   orientations, asking each for an answer shorter than the best one so far, then maps the result back. Each
   rotation's move map is derived from the cubie model at run time, not copied from another solver.
4. **Nothing unverified.** Every translated answer is replayed on the original cube before it may replace the
   best one, and the output must fit the scorer's 1,024-byte limit. An answer that does not solve the cube is
   never written.

Searches are limited by fixed node budgets, never by the clock, so two runs over the same input produce
byte-identical output.

## Requirements

- **Node.js 22** — it runs `main.ts` directly, stripping TypeScript syntax natively.
- No dependencies, no build step, no `npm install`. Only Node's built-in modules are used.

## Running it

The program reads a set of instances from an input directory and writes one answer per instance:

```sh
MAKEFUN_INPUT_DIR=./input MAKEFUN_OUTPUT_DIR=./output node main.ts
```

| Variable | Default | Meaning |
| --- | --- | --- |
| `MAKEFUN_INPUT_DIR` | `/input` | Holds one directory per instance, `i001` … `i010` |
| `MAKEFUN_OUTPUT_DIR` | `/output` | Receives `<id>/solution.txt` for each instance |

- **Input:** `<input>/<id>/cube.txt` — a 54-letter facelet string in Kociemba's order (faces `U R F D L B`,
  nine facelets each, row by row).
- **Output:** `<output>/<id>/solution.txt` — moves separated by whitespace, each a face letter (`U R F D L B`)
  for a clockwise quarter turn, suffixed with `2` for a half turn or `'` for a counter-clockwise turn.

The build tables take about a second at startup. All ten instances of the practice set are answered well
inside the competition's 60-second wall budget on one CPU.

## Files

| File | Purpose |
| --- | --- |
| `main.ts` | Entrypoint: reads each cube, runs the search, writes and size-checks each answer |
| `search.mjs` | Deterministic total-length search driver and answer verification |
| `twophase.mjs` | Two-phase coordinates, move tables, pruning tables and the base solver |
| `orient.mjs` | Equivalent cubes: the inverse state and the 24 rotated orientations |
| `cube.mjs` | Cubie model, facelet parsing and the 18 face turns |
| `NOTICE` | Upstream attribution for cubejs 1.3.2 |

## License

Released under the [MIT License](LICENSE).

`cube.mjs` and `twophase.mjs` are ported from [cubejs 1.3.2](https://github.com/ldez/cubejs) (MIT,
Copyright © 2013–2017 Petri Lehtinen, © 2018 Ludovic Fernandez); its licence and copyright line are reproduced
in [NOTICE](NOTICE).
