import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GridKey,
  applyViewTurn,
  projectScreenMoveToCube,
  resolveGridKeyMove,
  resolveViewTurn,
} from './controls';
import {
  applyMove,
  createSolvedCube,
  cubeStatesEqual,
  invertMove,
  validateCubeIntegrity,
} from './cube';
import {
  getManualGuideDescriptors,
  handleManualAltChange,
  resolveManualSequence,
  stepManualInput,
} from './manualControls';
import {
  STORAGE_KEY_V1,
  StorageLike,
  applyPlayerMove,
  applyViewRotationToSession,
  clearPersonalBestsForMode,
  createInitialSession,
  createSessionFromMoves,
  getCurrentElapsedMs,
  loadSessionFromStorage,
  needsConfirmForControlModeSwitch,
  pauseSessionTimer,
  redoPlayerMove,
  resumeSessionTimer,
  saveSessionToStorage,
  switchControlMode,
  undoPlayerMove,
} from './gameSession';
import {
  axisUnitVector,
  generateAll24Orientations,
  makeAxisRotation90,
  matVecMul,
  vecEquals,
} from './math';

const ALL_KEYS: readonly GridKey[] = ['Q', 'W', 'E', 'A', 'S', 'D', 'Z', 'X', 'C'];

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

test('all 14 valid single-layer Manual combinations match exact canonical Classic turns', () => {
  const expected: Array<{
    from: GridKey;
    to: GridKey;
    classicKey: GridKey;
    classicShift: boolean;
  }> = [
    // Horizontal rows
    { from: 'Q', to: 'E', classicKey: 'Q', classicShift: false }, // top row right
    { from: 'E', to: 'Q', classicKey: 'E', classicShift: false }, // top row left
    { from: 'A', to: 'D', classicKey: 'A', classicShift: false }, // middle row right
    { from: 'D', to: 'A', classicKey: 'D', classicShift: false }, // middle row left
    { from: 'Z', to: 'C', classicKey: 'Z', classicShift: false }, // bottom row right
    { from: 'C', to: 'Z', classicKey: 'C', classicShift: false }, // bottom row left
    // Vertical columns (no Shift required)
    { from: 'Q', to: 'Z', classicKey: 'Q', classicShift: true },  // left col down
    { from: 'Z', to: 'Q', classicKey: 'Z', classicShift: true },  // left col up
    { from: 'W', to: 'X', classicKey: 'W', classicShift: false }, // mid col down
    { from: 'X', to: 'W', classicKey: 'X', classicShift: false }, // mid col up
    { from: 'E', to: 'C', classicKey: 'E', classicShift: true },  // right col down
    { from: 'C', to: 'E', classicKey: 'C', classicShift: true },  // right col up
    // Front face
    { from: 'S', to: 'E', classicKey: 'S', classicShift: false }, // front CW
    { from: 'S', to: 'Q', classicKey: 'S', classicShift: true },  // front CCW
  ];

  const validPairs = new Set<string>();
  for (const item of expected) {
    validPairs.add(`${item.from}->${item.to}`);
    const manualMove = resolveManualSequence(item.from, item.to, false);
    const classicMove = resolveGridKeyMove(item.classicKey, {
      shift: item.classicShift,
      alt: false,
    });
    assert.ok(manualMove, `Expected ${item.from}->${item.to} to resolve`);
    assert.ok(classicMove);
    assert.equal(manualMove.axis, classicMove.axis);
    assert.deepEqual(manualMove.layers, classicMove.layers);
    assert.equal(manualMove.turns, classicMove.turns);
    assert.equal(manualMove.isWide, false);
  }

  // Exhaustively verify all other 67 pairs return null
  for (const from of ALL_KEYS) {
    for (const to of ALL_KEYS) {
      const pair = `${from}->${to}`;
      if (!validPairs.has(pair)) {
        assert.equal(
          resolveManualSequence(from, to, false),
          null,
          `Unspecified single-layer pair ${pair} should return null`,
        );
      }
    }
  }
});

test('all 10 valid Alt wide-turn Manual combinations match exact canonical Classic wide turns', () => {
  const expected: Array<{
    from: GridKey;
    to: GridKey;
    classicKey: GridKey;
    classicShift: boolean;
  }> = [
    { from: 'Q', to: 'E', classicKey: 'Q', classicShift: false }, // top two rows right
    { from: 'E', to: 'Q', classicKey: 'E', classicShift: false }, // top two rows left
    { from: 'Z', to: 'C', classicKey: 'Z', classicShift: false }, // bottom two rows right
    { from: 'C', to: 'Z', classicKey: 'C', classicShift: false }, // bottom two rows left
    { from: 'Q', to: 'Z', classicKey: 'Q', classicShift: true },  // left & mid cols down
    { from: 'Z', to: 'Q', classicKey: 'Z', classicShift: true },  // left & mid cols up
    { from: 'E', to: 'C', classicKey: 'E', classicShift: true },  // right & mid cols down
    { from: 'C', to: 'E', classicKey: 'C', classicShift: true },  // right & mid cols up
    { from: 'S', to: 'E', classicKey: 'S', classicShift: false }, // front two CW
    { from: 'S', to: 'Q', classicKey: 'S', classicShift: true },  // front two CCW
  ];

  const validPairs = new Set<string>();
  for (const item of expected) {
    validPairs.add(`${item.from}->${item.to}`);
    const manualMove = resolveManualSequence(item.from, item.to, true);
    const classicMove = resolveGridKeyMove(item.classicKey, {
      shift: item.classicShift,
      alt: true,
    });
    assert.ok(manualMove, `Expected Alt+${item.from}->${item.to} to resolve`);
    assert.ok(classicMove);
    assert.equal(manualMove.axis, classicMove.axis);
    assert.deepEqual(manualMove.layers, classicMove.layers);
    assert.equal(manualMove.turns, classicMove.turns);
    assert.equal(manualMove.isWide, true);
  }

  // Exhaustively verify all other 71 wide pairs return null
  for (const from of ALL_KEYS) {
    for (const to of ALL_KEYS) {
      const pair = `${from}->${to}`;
      if (!validPairs.has(pair)) {
        assert.equal(
          resolveManualSequence(from, to, true),
          null,
          `Unspecified wide pair Alt+${pair} should return null`,
        );
      }
    }
  }
});

test('sequential state machine handles valid completion, cancellation, repeated keys, and Alt release safely', () => {
  // 1. Valid two-key single turn: Q -> E
  const s1 = stepManualInput(null, 'Q', false);
  assert.equal(s1.status, 'selected');
  assert.deepEqual(s1.pending, { startKey: 'Q', wide: false });

  const s2 = stepManualInput(s1.pending, 'E', false);
  assert.equal(s2.status, 'resolved');
  assert.equal(s2.pending, null);
  assert.equal(s2.move.axis, 'y');
  assert.deepEqual(s2.move.layers, [1]);
  assert.equal(s2.move.turns, 1);

  // 2. Repeated key Q -> Q cancels without moving
  const rep1 = stepManualInput(null, 'Q', false);
  const rep2 = stepManualInput(rep1.pending, 'Q', false);
  assert.equal(rep2.status, 'cancelled');
  assert.equal(rep2.pending, null);

  // 3. Invalid destination Q -> D cancels without moving
  const inv1 = stepManualInput(null, 'Q', false);
  const inv2 = stepManualInput(inv1.pending, 'D', false);
  assert.equal(inv2.status, 'cancelled');
  assert.equal(inv2.pending, null);

  // 4. Unassigned wide starts (W, A, D, X) are ignored under Alt
  for (const k of ['W', 'A', 'D', 'X'] as const) {
    const res = stepManualInput(null, k, true);
    assert.equal(res.status, 'ignored');
    assert.equal(res.pending, null);
  }

  // 5. Releasing Alt mid-wide sequence cancels it instead of executing single-layer turn
  const wideStart = stepManualInput(null, 'Q', true);
  assert.equal(wideStart.status, 'selected');
  const afterAltRelease = handleManualAltChange(wideStart.pending, false);
  assert.equal(afterAltRelease, null);

  // Pressing E after Alt release must start a new selection, NOT execute Q -> E!
  const afterNextPress = stepManualInput(afterAltRelease, 'E', false);
  assert.equal(afterNextPress.status, 'selected');
  assert.deepEqual(afterNextPress.pending, { startKey: 'E', wide: false });

  // Also direct stepManualInput with mismatched Alt cancels cleanly
  const mismatch = stepManualInput(wideStart.pending, 'E', false);
  assert.equal(mismatch.status, 'cancelled');
  assert.equal(mismatch.pending, null);

  // 6. Guide descriptors highlight selected start and valid destinations accurately
  const descriptors = getManualGuideDescriptors(wideStart.pending, true);
  const byKey = new Map(descriptors.map((d) => [d.key, d]));
  assert.equal(byKey.get('Q')?.state, 'selected-start');
  assert.equal(byKey.get('E')?.state, 'valid-destination');
  assert.equal(byKey.get('Z')?.state, 'valid-destination');
  assert.equal(byKey.get('S')?.state, 'dimmed');
  assert.equal(byKey.get('A')?.state, 'dimmed');
});

test('Manual Mode moves remain strictly view-relative across all 24 orientations', () => {
  const orientations = generateAll24Orientations();
  const solved = createSolvedCube();
  const samples = [
    resolveManualSequence('Q', 'E', false)!,
    resolveManualSequence('Q', 'Z', false)!,
    resolveManualSequence('S', 'E', false)!,
    resolveManualSequence('Q', 'E', true)!,
    resolveManualSequence('C', 'E', true)!,
  ];

  for (const viewRot of orientations) {
    for (const screenMove of samples) {
      const cubeMove = projectScreenMoveToCube(screenMove, viewRot);
      const next = applyMove(solved, cubeMove);
      const expectedScreenRot = makeAxisRotation90(screenMove.axis, screenMove.turns);
      const axisVec = axisUnitVector(screenMove.axis);

      for (let i = 0; i < solved.cubies.length; i++) {
        const beforeScreen = matVecMul(viewRot, solved.cubies[i].pos);
        const afterScreen = matVecMul(viewRot, next.cubies[i].pos);
        const coord =
          beforeScreen[0] * axisVec[0] +
          beforeScreen[1] * axisVec[1] +
          beforeScreen[2] * axisVec[2];

        if (screenMove.layers.includes(coord as -1 | 0 | 1)) {
          assert.equal(vecEquals(afterScreen, matVecMul(expectedScreenRot, beforeScreen)), true);
        } else {
          assert.equal(vecEquals(afterScreen, beforeScreen), true);
        }
      }
    }
  }
});

test('Manual two-key turn counts as ONE move, first key never starts timer, and undo/redo stays exact', () => {
  // Single-move scramble solvable by Q -> E (top row right)
  const qToE = resolveManualSequence('Q', 'E', false)!;
  const scrambleMove = invertMove(projectScreenMoveToCube(qToE, createInitialSession().viewRot));
  let session = createSessionFromMoves([scrambleMove], 'timed', 'manual');

  assert.equal(session.timerStatus, 'ready');
  assert.equal(session.moveCount, 0);

  // First key only selects starting key; does NOT mutate session or start timer
  const firstStep = stepManualInput(null, 'Q', false);
  assert.equal(firstStep.status, 'selected');
  assert.equal(session.timerStatus, 'ready');
  assert.equal(getCurrentElapsedMs(session, 5000), 0);
  assert.equal(session.moveCount, 0);

  // View rotation preserves state and ready timer
  session = applyViewRotationToSession(session, applyViewTurn(session.viewRot, resolveViewTurn('right')));
  assert.equal(session.timerStatus, 'ready');

  // Reset view back to identity and complete second key
  session = applyViewRotationToSession(session, applyViewTurn(session.viewRot, resolveViewTurn('left')));
  const secondStep = stepManualInput(firstStep.pending, 'E', false);
  assert.equal(secondStep.status, 'resolved');

  const cubeMove = projectScreenMoveToCube(secondStep.move, session.viewRot);
  session = applyPlayerMove(session, cubeMove, 10_000);
  assert.equal(session.moveCount, 1);
  assert.equal(session.timerStatus, 'solved');
  assert.equal(session.lastSolveResult?.controlMode, 'manual');
  assert.equal(session.recordsByMode.manual.timedSolvesCount, 1);
  assert.equal(session.recordsByMode.manual.lowestMoves, 1);
  // Classic records remain completely separate and untouched!
  assert.equal(session.recordsByMode.classic.timedSolvesCount, 0);
  assert.equal(session.recordsByMode.classic.bestTimeMs, null);

  // Practice undo/redo with Manual wide turn
  let practice = createInitialSession({ controlMode: 'manual' });
  const before = practice.cube;
  const wideMove = projectScreenMoveToCube(resolveManualSequence('Q', 'Z', true)!, practice.viewRot);
  practice = applyPlayerMove(practice, wideMove, 100);
  assert.equal(practice.moveCount, 1);
  assert.equal(cubeStatesEqual(practice.cube, before), false);

  practice = undoPlayerMove(practice, 200).session;
  assert.equal(practice.moveCount, 0);
  assert.equal(cubeStatesEqual(practice.cube, before), true);

  practice = redoPlayerMove(practice, 300).session;
  assert.equal(practice.moveCount, 1);
  assert.deepEqual(validateCubeIntegrity(practice.cube), { valid: true });
});

test('separate Classic/Manual records, V1 migration, safe mode switching, and pause/resume timer', () => {
  const storage = createMemoryStorage();

  // Simulate legacy V1 storage payload with Classic personal bests
  const legacyV1 = {
    version: 1,
    settings: {
      rotationSpeed: 'fast',
      reducedMotion: false,
      showControlGuide: true,
      soundEnabled: false,
    },
    personalBests: {
      bestTimeMs: 18400,
      lowestMoves: 34,
      timedSolvesCount: 3,
    },
    tutorialCompleted: true,
    savedPractice: null,
  };
  storage.setItem(STORAGE_KEY_V1, JSON.stringify(legacyV1));

  // Load migrates V1 records into Classic and starts Manual fresh
  let session = loadSessionFromStorage(storage);
  assert.equal(session.controlMode, 'classic');
  assert.equal(session.recordsByMode.classic.bestTimeMs, 18400);
  assert.equal(session.recordsByMode.classic.lowestMoves, 34);
  assert.equal(session.recordsByMode.classic.timedSolvesCount, 3);
  assert.equal(session.recordsByMode.manual.bestTimeMs, null);
  assert.equal(session.recordsByMode.manual.timedSolvesCount, 0);

  // Practice switch preserves cube progress & history
  session = applyPlayerMove(session, { axis: 'y', layers: [1], turns: 1 }, 500);
  const cubeBeforeSwitch = session.cube;
  assert.equal(needsConfirmForControlModeSwitch(session), false);
  const switchedPractice = switchControlMode(session, 'manual');
  assert.equal(switchedPractice.scrambled, false);
  assert.equal(switchedPractice.session.controlMode, 'manual');
  assert.equal(switchedPractice.session.moveCount, 1);
  assert.equal(cubeStatesEqual(switchedPractice.session.cube, cubeBeforeSwitch), true);
  assert.equal(switchedPractice.session.personalBests.bestTimeMs, null);

  // Save V2 and reload -> controlMode='manual' and both record sets preserved
  saveSessionToStorage(switchedPractice.session, storage);
  const reloaded = loadSessionFromStorage(storage);
  assert.equal(reloaded.controlMode, 'manual');
  assert.equal(reloaded.recordsByMode.classic.bestTimeMs, 18400);
  assert.equal(reloaded.recordsByMode.manual.bestTimeMs, null);
  assert.equal(reloaded.moveCount, 1);

  // Active Timed solve requires confirmation to switch control mode & starts fresh scramble
  let timed = createSessionFromMoves(
    [{ axis: 'y', layers: [1], turns: 1 }, { axis: 'x', layers: [1], turns: -1 }],
    'timed',
    'classic',
  );
  assert.equal(needsConfirmForControlModeSwitch(timed), false); // ready, 0 moves
  timed = applyPlayerMove(timed, { axis: 'z', layers: [1], turns: 1 }, 1000);
  assert.equal(needsConfirmForControlModeSwitch(timed), true);

  // Pause & resume timer accurately excludes paused duration
  timed = pauseSessionTimer(timed, 2500);
  assert.equal(timed.timerStatus, 'paused');
  assert.equal(getCurrentElapsedMs(timed, 9000), 1500);
  timed = resumeSessionTimer(timed, 9000);
  assert.equal(getCurrentElapsedMs(timed, 9500), 2000);

  // Switching control mode during active timed solve resets cleanly into a fresh scramble
  const switchedTimed = switchControlMode(timed, 'manual');
  assert.equal(switchedTimed.scrambled, true);
  assert.equal(switchedTimed.session.controlMode, 'manual');
  assert.equal(switchedTimed.session.timerStatus, 'ready');
  assert.equal(switchedTimed.session.moveCount, 0);
  assert.equal(switchedTimed.session.elapsedMs, 0);

  // Clearing one mode's records leaves the other intact
  const withBoth = createInitialSession({
    controlMode: 'manual',
    recordsByMode: {
      classic: { bestTimeMs: 12000, lowestMoves: 25, timedSolvesCount: 2 },
      manual: { bestTimeMs: 15000, lowestMoves: 28, timedSolvesCount: 1 },
    },
  });
  const clearedManual = clearPersonalBestsForMode(withBoth, 'manual');
  assert.equal(clearedManual.recordsByMode.manual.bestTimeMs, null);
  assert.equal(clearedManual.recordsByMode.classic.bestTimeMs, 12000);
});
