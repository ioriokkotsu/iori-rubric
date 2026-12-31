import test from 'node:test';
import assert from 'node:assert/strict';
import { STYLES, STYLE_IDS, readCubeStyle } from './cubeStyles';
import {
  applyPlayerMove, applyViewRotationToSession, createInitialSession, createSessionFromMoves,
  loadSessionFromStorage, selectCubeStyle, serializeSessionForStorage, undoPlayerMove,
} from './gameSession';
import { makeAxisRotation90 } from './math';

const load = (raw: string) => loadSessionFromStorage({
  getItem: () => raw, setItem() {}, removeItem() {},
});

test('all six choices have distinct profiles and preserve the six sticker identities', () => {
  assert.equal(STYLE_IDS.length, 6);
  const profiles = new Set<string>();
  for (const id of STYLE_IDS) {
    const style = STYLES[id];
    assert.equal(readCubeStyle(id), id);
    assert.deepEqual(Object.keys(style.color).sort(), ['blue', 'green', 'orange', 'red', 'white', 'yellow']);
    assert.equal(new Set(Object.values(style.color)).size, 6);
    profiles.add([style.gap, style.centerRadius, style.edgeRadius, style.bevel].join());
  }
  assert.equal(profiles.size, 6);
});

test('legacy, missing and unknown styles load the original without losing records or progress', () => {
  const best = { bestTimeMs: 2000, lowestMoves: 9, timedSolvesCount: 1 };
  const legacy = load(JSON.stringify({ version: 1, personalBests: best }));
  assert.equal(legacy.settings.cubeStyle, 'original');
  assert.deepEqual(legacy.recordsByMode.classic, best);
  const data = JSON.parse(serializeSessionForStorage(applyPlayerMove(createInitialSession(),
    { axis: 'z', layers: [1], turns: -1 }, 0)));
  for (const value of [undefined, null, 'constructor', 'newer-style', 42, ['gan356']]) {
    data.settings.cubeStyle = value;
    const session = load(JSON.stringify(data));
    assert.equal(session.settings.cubeStyle, 'original');
    assert.deepEqual(session.cube, data.savedPractice.cube);
    assert.equal(session.moveCount, 1);
  }
});

test('changing and reloading styles preserves an oriented practice solve with both history stacks', () => {
  for (const controlMode of ['classic', 'manual'] as const) {
    const base = createInitialSession({ controlMode, personalBests: {
      bestTimeMs: 15100, lowestMoves: 24, timedSolvesCount: 7,
    } });
    const first = applyPlayerMove(base, { axis: 'y', layers: [0, 1], turns: -1 }, 100);
    const second = applyPlayerMove(first, { axis: 'z', layers: [0], turns: 1 }, 200);
    const session = applyViewRotationToSession(undoPlayerMove(second, 300).session, makeAxisRotation90('x', -1));
    for (const id of STYLE_IDS) {
      const next = selectCubeStyle(session, id);
      assert.equal(next.cube, session.cube);
      assert.equal(next.viewRot, session.viewRot);
      assert.equal(next.undoStack, session.undoStack);
      assert.equal(next.redoStack, session.redoStack);
      assert.equal(next.recordsByMode, session.recordsByMode);
      assert.equal(selectCubeStyle(next, id), next);
      const saved = serializeSessionForStorage(next);
      assert.equal(serializeSessionForStorage(load(saved)), saved);
    }
  }
});

test('switching styles mid-timer preserves the start time and attributes the solve to the active mode', () => {
  for (const controlMode of ['classic', 'manual'] as const) {
    const base = createSessionFromMoves([{ axis: 'x', layers: [1], turns: -1 },
      { axis: 'y', layers: [0, 1], turns: 1 }], 'timed', controlMode);
    let session = applyPlayerMove(base, { axis: 'y', layers: [0, 1], turns: -1 }, 251);
    for (const id of STYLE_IDS) session = selectCubeStyle(session, id);
    assert.equal(session.timerStartedAtMs, 251);
    assert.equal(session.moveCount, 1);
    const solved = applyPlayerMove(session, { axis: 'x', layers: [1], turns: 1 }, 2251);
    assert.equal(solved.timerStatus, 'solved');
    assert.equal(solved.lastSolveResult?.moves, 2);
    assert.equal(solved.recordsByMode[controlMode].bestTimeMs, 2000);
    assert.equal(solved.recordsByMode[controlMode === 'manual' ? 'classic' : 'manual'].timedSolvesCount, 0);
  }
});
