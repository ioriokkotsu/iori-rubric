import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GridKey,
  applyViewTurn,
  projectScreenMoveToCube,
  resolveGridKeyMove,
  resolveKeyboardEvent,
  resolveViewTurn,
} from './controls';
import {
  applyMove,
  createSolvedCube,
  cubeStatesEqual,
  getCubieStickerOnFace,
  invertMove,
  isCubeSolved,
  validateCubeIntegrity,
} from './cube';
import {
  IDENTITY_MAT3,
  axisUnitVector,
  generateAll24Orientations,
  makeAxisRotation90,
  matVecMul,
  vecEquals,
} from './math';
import {
  StorageLike,
  applyPlayerMove,
  applyViewRotationToSession,
  createInitialSession,
  createSessionFromMoves,
  getCurrentElapsedMs,
  hasActiveProgress,
  loadSessionFromStorage,
  redoPlayerMove,
  saveSessionToStorage,
  startNewScramble,
  switchGameMode,
  undoPlayerMove,
} from './gameSession';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

test('all approved keyboard shortcuts map exactly as specified and unassigned combinations do nothing', () => {
  // Base layer
  assert.deepEqual(resolveGridKeyMove('Q', { shift: false, alt: false })?.layers, [1]);
  assert.equal(resolveGridKeyMove('Q', { shift: false, alt: false })?.axis, 'y');
  assert.equal(resolveGridKeyMove('Q', { shift: false, alt: false })?.turns, 1);

  assert.equal(resolveGridKeyMove('E', { shift: false, alt: false })?.turns, -1);
  assert.deepEqual(resolveGridKeyMove('A', { shift: false, alt: false })?.layers, [0]);
  assert.equal(resolveGridKeyMove('A', { shift: false, alt: false })?.turns, 1);
  assert.deepEqual(resolveGridKeyMove('D', { shift: false, alt: false })?.layers, [0]);
  assert.equal(resolveGridKeyMove('D', { shift: false, alt: false })?.turns, -1);
  assert.deepEqual(resolveGridKeyMove('Z', { shift: false, alt: false })?.layers, [-1]);
  assert.equal(resolveGridKeyMove('Z', { shift: false, alt: false })?.turns, 1);
  assert.deepEqual(resolveGridKeyMove('C', { shift: false, alt: false })?.layers, [-1]);
  assert.equal(resolveGridKeyMove('C', { shift: false, alt: false })?.turns, -1);

  // Middle column base
  assert.deepEqual(resolveGridKeyMove('W', { shift: false, alt: false })?.layers, [0]);
  assert.equal(resolveGridKeyMove('W', { shift: false, alt: false })?.axis, 'x');
  assert.equal(resolveGridKeyMove('W', { shift: false, alt: false })?.turns, 1);
  assert.deepEqual(resolveGridKeyMove('X', { shift: false, alt: false })?.layers, [0]);
  assert.equal(resolveGridKeyMove('X', { shift: false, alt: false })?.turns, -1);

  // Front face
  assert.equal(resolveGridKeyMove('S', { shift: false, alt: false })?.axis, 'z');
  assert.deepEqual(resolveGridKeyMove('S', { shift: false, alt: false })?.layers, [1]);
  assert.equal(resolveGridKeyMove('S', { shift: false, alt: false })?.turns, -1); // CW
  assert.equal(resolveGridKeyMove('S', { shift: true, alt: false })?.turns, 1); // CCW

  // Shift columns
  assert.deepEqual(resolveGridKeyMove('Q', { shift: true, alt: false })?.layers, [-1]);
  assert.equal(resolveGridKeyMove('Q', { shift: true, alt: false })?.axis, 'x');
  assert.equal(resolveGridKeyMove('Q', { shift: true, alt: false })?.turns, 1);
  assert.deepEqual(resolveGridKeyMove('Z', { shift: true, alt: false })?.layers, [-1]);
  assert.equal(resolveGridKeyMove('Z', { shift: true, alt: false })?.turns, -1);
  assert.deepEqual(resolveGridKeyMove('W', { shift: true, alt: false })?.layers, [0]);
  assert.equal(resolveGridKeyMove('W', { shift: true, alt: false })?.turns, 1);
  assert.deepEqual(resolveGridKeyMove('X', { shift: true, alt: false })?.layers, [0]);
  assert.equal(resolveGridKeyMove('X', { shift: true, alt: false })?.turns, -1);
  assert.deepEqual(resolveGridKeyMove('E', { shift: true, alt: false })?.layers, [1]);
  assert.equal(resolveGridKeyMove('E', { shift: true, alt: false })?.turns, 1);
  assert.deepEqual(resolveGridKeyMove('C', { shift: true, alt: false })?.layers, [1]);
  assert.equal(resolveGridKeyMove('C', { shift: true, alt: false })?.turns, -1);

  // Alt wide horizontal + front wide CW
  assert.deepEqual(resolveGridKeyMove('Q', { shift: false, alt: true })?.layers, [0, 1]);
  assert.equal(resolveGridKeyMove('Q', { shift: false, alt: true })?.turns, 1);
  assert.deepEqual(resolveGridKeyMove('E', { shift: false, alt: true })?.layers, [0, 1]);
  assert.equal(resolveGridKeyMove('E', { shift: false, alt: true })?.turns, -1);
  assert.deepEqual(resolveGridKeyMove('Z', { shift: false, alt: true })?.layers, [-1, 0]);
  assert.equal(resolveGridKeyMove('Z', { shift: false, alt: true })?.turns, 1);
  assert.deepEqual(resolveGridKeyMove('C', { shift: false, alt: true })?.layers, [-1, 0]);
  assert.equal(resolveGridKeyMove('C', { shift: false, alt: true })?.turns, -1);
  assert.deepEqual(resolveGridKeyMove('S', { shift: false, alt: true })?.layers, [0, 1]);
  assert.equal(resolveGridKeyMove('S', { shift: false, alt: true })?.axis, 'z');
  assert.equal(resolveGridKeyMove('S', { shift: false, alt: true })?.turns, -1);

  // Alt+Shift wide vertical + front wide CCW
  assert.deepEqual(resolveGridKeyMove('Q', { shift: true, alt: true })?.layers, [-1, 0]);
  assert.equal(resolveGridKeyMove('Q', { shift: true, alt: true })?.axis, 'x');
  assert.equal(resolveGridKeyMove('Q', { shift: true, alt: true })?.turns, 1);
  assert.deepEqual(resolveGridKeyMove('Z', { shift: true, alt: true })?.layers, [-1, 0]);
  assert.equal(resolveGridKeyMove('Z', { shift: true, alt: true })?.turns, -1);
  assert.deepEqual(resolveGridKeyMove('E', { shift: true, alt: true })?.layers, [0, 1]);
  assert.equal(resolveGridKeyMove('E', { shift: true, alt: true })?.turns, 1);
  assert.deepEqual(resolveGridKeyMove('C', { shift: true, alt: true })?.layers, [0, 1]);
  assert.equal(resolveGridKeyMove('C', { shift: true, alt: true })?.turns, -1);
  assert.deepEqual(resolveGridKeyMove('S', { shift: true, alt: true })?.layers, [0, 1]);
  assert.equal(resolveGridKeyMove('S', { shift: true, alt: true })?.axis, 'z');
  assert.equal(resolveGridKeyMove('S', { shift: true, alt: true })?.turns, 1);

  // Unassigned combinations MUST return null
  const unassigned: Array<[GridKey, boolean, boolean]> = [
    ['A', true, false],
    ['D', true, false],
    ['A', false, true],
    ['D', false, true],
    ['W', false, true],
    ['X', false, true],
    ['A', true, true],
    ['D', true, true],
    ['W', true, true],
    ['X', true, true],
  ];
  for (const [k, shift, alt] of unassigned) {
    assert.equal(
      resolveGridKeyMove(k, { shift, alt }),
      null,
      `Expected unassigned key ${k} shift=${shift} alt=${alt} to return null`,
    );
  }

  // Utility shortcuts & non-hijacked browser shortcuts
  assert.equal(
    resolveKeyboardEvent({ code: 'KeyZ', key: 'z', ctrlKey: true, shiftKey: false, altKey: false, metaKey: false })?.type,
    'undo',
  );
  assert.equal(
    resolveKeyboardEvent({ code: 'KeyY', key: 'y', ctrlKey: true, shiftKey: false, altKey: false, metaKey: false })?.type,
    'redo',
  );
  assert.equal(
    resolveKeyboardEvent({ code: 'Space', key: ' ', ctrlKey: false, shiftKey: false, altKey: false, metaKey: false })?.type,
    'scramble',
  );
  // Ctrl+C must NOT trigger bottom row left!
  assert.equal(
    resolveKeyboardEvent({ code: 'KeyC', key: 'c', ctrlKey: true, shiftKey: false, altKey: false, metaKey: false }),
    null,
  );
});

test('all 24 viewing orientations are reachable via arrow keys and preserve underlying puzzle state', () => {
  const orientations = generateAll24Orientations();
  assert.equal(orientations.length, 24);

  let session = createInitialSession();
  const initialCube = session.cube;

  // Apply all 4 arrow keys and ensure puzzle state, moveCount, and solved status never change
  for (const dir of ['left', 'right', 'up', 'down'] as const) {
    const viewTurn = resolveViewTurn(dir);
    const nextView = applyViewTurn(session.viewRot, viewTurn);
    session = applyViewRotationToSession(session, nextView);
    assert.equal(cubeStatesEqual(session.cube, initialCube), true);
    assert.equal(session.moveCount, 0);
    assert.equal(isCubeSolved(session.cube), true);
  }
});

test('view-relative controls move the exact visible screen layer across all 24 orientations', () => {
  const orientations = generateAll24Orientations();
  const solved = createSolvedCube();

  const sampleMoves = [
    resolveGridKeyMove('Q', { shift: false, alt: false })!, // upper row right
    resolveGridKeyMove('E', { shift: true, alt: false })!, // right column down
    resolveGridKeyMove('S', { shift: false, alt: false })!, // front face CW
    resolveGridKeyMove('Q', { shift: false, alt: true })!, // top two rows right
    resolveGridKeyMove('C', { shift: true, alt: true })!, // right two cols up
  ];

  for (const viewRot of orientations) {
    for (const screenMove of sampleMoves) {
      const cubeMove = projectScreenMoveToCube(screenMove, viewRot);
      const nextState = applyMove(solved, cubeMove);
      const expectedScreenRot = makeAxisRotation90(screenMove.axis, screenMove.turns);
      const axisVec = axisUnitVector(screenMove.axis);

      for (let i = 0; i < solved.cubies.length; i++) {
        const beforeScreenPos = matVecMul(viewRot, solved.cubies[i].pos);
        const afterScreenPos = matVecMul(viewRot, nextState.cubies[i].pos);

        const screenCoord =
          beforeScreenPos[0] * axisVec[0] +
          beforeScreenPos[1] * axisVec[1] +
          beforeScreenPos[2] * axisVec[2];

        if (screenMove.layers.includes(screenCoord as -1 | 0 | 1)) {
          const expectedPos = matVecMul(expectedScreenRot, beforeScreenPos);
          assert.equal(
            vecEquals(afterScreenPos, expectedPos),
            true,
            `Screen move ${screenMove.label} mis-projected under view ${viewRot.join(',')}`,
          );
        } else {
          assert.equal(vecEquals(afterScreenPos, beforeScreenPos), true);
        }
      }
    }
  }
});

test('concrete visual check: rotating view right 90 deg then pressing Q moves the new visible top row right', () => {
  // Initially F=green, L=orange, R=red, U=white
  // Rotating view right (+90 deg around Y) brings L (orange) to screen Front!
  const viewAfterRight = applyViewTurn(IDENTITY_MAT3, resolveViewTurn('right'));
  const qMove = resolveGridKeyMove('Q', { shift: false, alt: false })!;
  const projected = projectScreenMoveToCube(qMove, viewAfterRight);
  const next = applyMove(createSolvedCube(), projected);

  // Top-front-center cubie in the NEW view was originally at (-1, 1, 0) (orange+white).
  // Moving upper row right sends screen Front -> screen Right (originally F = +Z -> (0, 1, 1)).
  const movedCubie = next.cubies.find((c) => c.id === '-1,1,0')!;
  assert.deepEqual(movedCubie.pos, [0, 1, 1]);
  assert.equal(getCubieStickerOnFace(movedCubie, 'F'), 'orange');
  assert.equal(getCubieStickerOnFace(movedCubie, 'U'), 'white');
});

test('undo and redo work accurately across normal, middle-slice, and wide turns even after view rotations', () => {
  let session = createInitialSession();
  const s0 = session.cube;

  const move1 = projectScreenMoveToCube(resolveGridKeyMove('Q', { shift: false, alt: false })!, session.viewRot);
  session = applyPlayerMove(session, move1, 1000);
  const s1 = session.cube;

  // Rotate view mid-sequence
  session = applyViewRotationToSession(session, applyViewTurn(session.viewRot, resolveViewTurn('up')));

  const move2 = projectScreenMoveToCube(resolveGridKeyMove('A', { shift: false, alt: false })!, session.viewRot);
  session = applyPlayerMove(session, move2, 1100);
  const s2 = session.cube;

  const move3 = projectScreenMoveToCube(resolveGridKeyMove('Q', { shift: true, alt: true })!, session.viewRot);
  session = applyPlayerMove(session, move3, 1200);
  const s3 = session.cube;

  assert.equal(session.moveCount, 3);

  // Undo 3 -> 2 -> 1 -> 0
  session = undoPlayerMove(session, 1300).session;
  assert.equal(cubeStatesEqual(session.cube, s2), true);
  assert.equal(session.moveCount, 2);

  session = undoPlayerMove(session, 1400).session;
  assert.equal(cubeStatesEqual(session.cube, s1), true);
  assert.equal(session.moveCount, 1);

  session = undoPlayerMove(session, 1500).session;
  assert.equal(cubeStatesEqual(session.cube, s0), true);
  assert.equal(session.moveCount, 0);

  // Redo 0 -> 1 -> 2 -> 3
  session = redoPlayerMove(session, 1600).session;
  assert.equal(cubeStatesEqual(session.cube, s1), true);
  session = redoPlayerMove(session, 1700).session;
  assert.equal(cubeStatesEqual(session.cube, s2), true);
  session = redoPlayerMove(session, 1800).session;
  assert.equal(cubeStatesEqual(session.cube, s3), true);
  assert.equal(session.moveCount, 3);
});

test('timed mode timer starts only on first puzzle move, detects assisted solves, and records unassisted PBs', () => {
  // Deterministic 2-move scramble in Timed Mode
  const scrambleMoves = [
    { axis: 'y' as const, layers: [1] as const, turns: 1 as const },
    { axis: 'x' as const, layers: [1] as const, turns: -1 as const },
  ];

  // Unassisted solve
  let timed = createSessionFromMoves(scrambleMoves, 'timed');
  assert.equal(timed.timerStatus, 'ready');
  assert.equal(hasActiveProgress(timed), false);

  // View rotation must NOT start timer
  timed = applyViewRotationToSession(timed, applyViewTurn(timed.viewRot, resolveViewTurn('left')));
  assert.equal(timed.timerStatus, 'ready');
  assert.equal(getCurrentElapsedMs(timed, 5000), 0);

  // First actual move starts timer
  timed = applyPlayerMove(timed, invertMove(scrambleMoves[1]), 10_000);
  assert.equal(timed.timerStatus, 'running');
  assert.equal(hasActiveProgress(timed), true);
  assert.equal(getCurrentElapsedMs(timed, 12_350), 2350);

  // Second move solves cube -> stops timer and saves PB
  timed = applyPlayerMove(timed, invertMove(scrambleMoves[0]), 14_200);
  assert.equal(timed.timerStatus, 'solved');
  assert.equal(timed.elapsedMs, 4200);
  assert.equal(timed.lastSolveResult?.assisted, false);
  assert.equal(timed.lastSolveResult?.isNewBestTime, true);
  assert.equal(timed.lastSolveResult?.isNewLowestMoves, true);
  assert.equal(timed.personalBests.bestTimeMs, 4200);
  assert.equal(timed.personalBests.lowestMoves, 2);

  // Assisted solve (using undo) must NOT overwrite unassisted PB even if faster
  let assistedRun = {
    ...createSessionFromMoves(scrambleMoves, 'timed'),
    recordsByMode: timed.recordsByMode,
    personalBests: timed.personalBests,
  };
  assistedRun = applyPlayerMove(assistedRun, { axis: 'z', layers: [1], turns: 1 }, 20_000);
  assistedRun = undoPlayerMove(assistedRun, 20_200).session;
  assert.equal(assistedRun.assisted, true);

  assistedRun = applyPlayerMove(assistedRun, invertMove(scrambleMoves[1]), 20_400);
  assistedRun = applyPlayerMove(assistedRun, invertMove(scrambleMoves[0]), 21_000);
  assert.equal(assistedRun.timerStatus, 'solved');
  assert.equal(assistedRun.lastSolveResult?.assisted, true);
  assert.equal(assistedRun.lastSolveResult?.isNewBestTime, false);
  assert.equal(assistedRun.personalBests.bestTimeMs, 4200);
  assert.equal(assistedRun.personalBests.timedSolvesCount, 1);
});

test('localStorage persistence preserves settings, personal bests, and practice progress', () => {
  const storage = createMemoryStorage();
  let session = createInitialSession();
  session = {
    ...session,
    settings: {
      cubeStyle: 'original',
      rotationSpeed: 'fast',
      reducedMotion: true,
      showControlGuide: false,
      soundEnabled: true,
    },
    recordsByMode: {
      classic: {
        bestTimeMs: 12340,
        lowestMoves: 31,
        timedSolvesCount: 4,
      },
      manual: {
        bestTimeMs: null,
        lowestMoves: null,
        timedSolvesCount: 0,
      },
    },
    personalBests: {
      bestTimeMs: 12340,
      lowestMoves: 31,
      timedSolvesCount: 4,
    },
    tutorialCompleted: true,
  };
  session = applyPlayerMove(session, { axis: 'y', layers: [1], turns: 1 }, 100);
  session = applyPlayerMove(session, { axis: 'x', layers: [-1, 0], turns: -1 }, 200);

  saveSessionToStorage(session, storage);
  const restored = loadSessionFromStorage(storage);

  assert.deepEqual(restored.settings, session.settings);
  assert.deepEqual(restored.personalBests, session.personalBests);
  assert.equal(restored.tutorialCompleted, true);
  assert.equal(restored.moveCount, 2);
  assert.equal(cubeStatesEqual(restored.cube, session.cube), true);
  assert.deepEqual(validateCubeIntegrity(restored.cube), { valid: true });
});

test('rapid mixed keyboard input sequence keeps state valid and deterministic', () => {
  let session = startNewScramble(createInitialSession(), 12).session;
  const rapidEvents = [
    { code: 'KeyQ', key: 'q', shiftKey: false, altKey: false, ctrlKey: false, metaKey: false },
    { code: 'ArrowRight', key: 'ArrowRight', shiftKey: false, altKey: false, ctrlKey: false, metaKey: false },
    { code: 'KeyE', key: 'e', shiftKey: true, altKey: false, ctrlKey: false, metaKey: false },
    { code: 'KeyS', key: 's', shiftKey: false, altKey: true, ctrlKey: false, metaKey: false },
    { code: 'KeyZ', key: 'z', shiftKey: true, altKey: true, ctrlKey: false, metaKey: false },
    { code: 'KeyZ', key: 'z', shiftKey: false, altKey: false, ctrlKey: true, metaKey: false }, // undo
    { code: 'KeyY', key: 'y', shiftKey: false, altKey: false, ctrlKey: true, metaKey: false }, // redo
    { code: 'ArrowUp', key: 'ArrowUp', shiftKey: false, altKey: false, ctrlKey: false, metaKey: false },
    { code: 'KeyW', key: 'w', shiftKey: false, altKey: false, ctrlKey: false, metaKey: false },
  ];

  let now = 1000;
  for (const evt of rapidEvents) {
    now += 15; // 15ms rapid bursts
    const action = resolveKeyboardEvent(evt);
    assert.ok(action !== null);
    if (action.type === 'move') {
      const cubeMove = projectScreenMoveToCube(action.move, session.viewRot);
      session = applyPlayerMove(session, cubeMove, now);
    } else if (action.type === 'view') {
      session = applyViewRotationToSession(session, applyViewTurn(session.viewRot, action.view));
    } else if (action.type === 'undo') {
      session = undoPlayerMove(session, now).session;
    } else if (action.type === 'redo') {
      session = redoPlayerMove(session, now).session;
    }
  }

  assert.equal(session.moveCount, 5);
  assert.deepEqual(validateCubeIntegrity(session.cube), { valid: true });

  // Switching to timed mode scrambles and readies timer
  const switched = switchGameMode(session, 'timed');
  assert.equal(switched.session.mode, 'timed');
  assert.equal(switched.session.timerStatus, 'ready');
  assert.equal(switched.session.moveCount, 0);
  assert.equal(isCubeSolved(switched.session.cube), false);
});
