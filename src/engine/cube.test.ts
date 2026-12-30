import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CubeMove,
  applyMove,
  applyMoves,
  createSolvedCube,
  cubeStatesEqual,
  generateScramble,
  invertMove,
  isCubeSolved,
  validateCubeIntegrity,
} from './cube';
import { Axis, IntCoord, QuarterTurn } from './math';

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

const ALL_LEGAL_MOVES: CubeMove[] = (() => {
  const axes: readonly Axis[] = ['x', 'y', 'z'];
  const layerGroups: readonly (readonly IntCoord[])[] = [
    [-1],
    [0],
    [1],
    [-1, 0],
    [0, 1],
  ];
  const turnsList: readonly QuarterTurn[] = [-1, 1];
  const moves: CubeMove[] = [];
  for (const axis of axes) {
    for (const layers of layerGroups) {
      for (const turns of turnsList) {
        moves.push({ axis, layers, turns });
      }
    }
  }
  return moves;
})();

test('initial cube state is solved and passes integrity validation', () => {
  const cube = createSolvedCube();
  assert.equal(isCubeSolved(cube), true);
  assert.deepEqual(validateCubeIntegrity(cube), { valid: true });
});

test('four quarter turns on any layer or wide slab restore the original state', () => {
  const solved = createSolvedCube();
  for (const move of ALL_LEGAL_MOVES) {
    let state = solved;
    for (let i = 0; i < 4; i++) {
      state = applyMove(state, move);
    }
    assert.equal(
      cubeStatesEqual(state, solved),
      true,
      `4x move failed to restore solved state: ${JSON.stringify(move)}`,
    );
  }
});

test('any legal turn followed by its inverse restores the original state', () => {
  const rng = createSeededRng(42);
  const { state: scrambled } = generateScramble(18, rng);

  for (const move of ALL_LEGAL_MOVES) {
    const after = applyMove(applyMove(scrambled, move), invertMove(move));
    assert.equal(
      cubeStatesEqual(after, scrambled),
      true,
      `Move + inverse failed: ${JSON.stringify(move)}`,
    );
  }
});

test('wide turns equal two adjacent compatible single-layer turns', () => {
  const solved = createSolvedCube();
  const axes: readonly Axis[] = ['x', 'y', 'z'];
  const pairs: readonly [IntCoord, IntCoord][] = [
    [-1, 0],
    [0, 1],
  ];
  const turnsList: readonly QuarterTurn[] = [-1, 1];

  for (const axis of axes) {
    for (const [l1, l2] of pairs) {
      for (const turns of turnsList) {
        const wideState = applyMove(solved, { axis, layers: [l1, l2], turns });
        const twoSingleState = applyMoves(solved, [
          { axis, layers: [l1], turns },
          { axis, layers: [l2], turns },
        ]);
        assert.equal(
          cubeStatesEqual(wideState, twoSingleState),
          true,
          `Wide turn mismatch for axis=${axis} layers=[${l1},${l2}] turns=${turns}`,
        );
      }
    }
  }
});

test('all sticker colors and cubie identities remain valid after long random move sequences', () => {
  const rng = createSeededRng(2026);
  let state = createSolvedCube();

  for (let i = 0; i < 350; i++) {
    const move = ALL_LEGAL_MOVES[Math.floor(rng() * ALL_LEGAL_MOVES.length)];
    state = applyMove(state, move);
    if (i % 25 === 0) {
      const check = validateCubeIntegrity(state);
      assert.equal(check.valid, true, `Integrity failed at step ${i}: ${check.reason}`);
    }
  }

  const finalCheck = validateCubeIntegrity(state);
  assert.equal(finalCheck.valid, true, `Final integrity failed: ${finalCheck.reason}`);
});

test('a valid scramble is not reported as solved and its inverse solves the cube', () => {
  const rng = createSeededRng(9001);
  for (let trial = 0; trial < 20; trial++) {
    const { moves, state } = generateScramble(20, rng);
    assert.equal(moves.length, 20);
    assert.equal(isCubeSolved(state), false, `Scramble trial ${trial} was unexpectedly solved`);
    assert.deepEqual(validateCubeIntegrity(state), { valid: true });

    const inverseMoves = [...moves].reverse().map(invertMove);
    const restored = applyMoves(state, inverseMoves);
    assert.equal(isCubeSolved(restored), true);
    assert.equal(cubeStatesEqual(restored, createSolvedCube()), true);
  }
});

test('solved detection holds even when centers shift via wide turns and middle slices', () => {
  // Turning all 3 layers around Y by +90° (top two wide + bottom single) rotates the whole solved cube
  const rotatedWholeCube = applyMoves(createSolvedCube(), [
    { axis: 'y', layers: [0, 1], turns: 1 },
    { axis: 'y', layers: [-1], turns: 1 },
  ]);
  assert.equal(isCubeSolved(rotatedWholeCube), true);

  // One single layer turn breaks solved state
  const broken = applyMove(rotatedWholeCube, { axis: 'x', layers: [1], turns: 1 });
  assert.equal(isCubeSolved(broken), false);
});
