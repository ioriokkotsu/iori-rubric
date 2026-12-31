import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FaceTangentProjection,
  buildLayerTrack,
  sampleLayerTrack,
  settleAngle,
  QUARTER_ANGLE,
  buildViewTurnsFromSnap,
  getFaceTangentAxes,
  hitPointToScreenCoord,
  resolveMouseFaceRotation,
  resolveMouseLayerDrag,
  resolveShiftViewDrag,
  wrapAngleDelta,
} from './mouseControls';
import {
  applyViewTurn,
  projectScreenMoveToCube,
  resolveGridKeyMove,
  resolveViewTurn,
} from './controls';
import { applyMove, getAxisIndex, createSolvedCube, isCubeSolved, validateCubeIntegrity } from './cube';
import {
  applyPlayerMove,
  applyViewRotationToSession,
  createInitialSession,
  redoPlayerMove,
  startNewScramble,
  switchGameMode,
  undoPlayerMove,
} from './gameSession';
import { IDENTITY_MAT3, IntVec3, makeAxisRotation90, matVecMul, generateAll24Orientations } from './math';

// Realistic 3/4 perspective tangent projections (CSS pixels: +X right, +Y down)
const FRONT_TANGENTS: FaceTangentProjection = {
  ...getFaceTangentAxes([0, 0, 1]),
  uScreen2D: { x: 0.99, y: 0.1 },   // +X goes right
  vScreen2D: { x: 0.0, y: -1.0 },   // +Y goes up
};

const TOP_TANGENTS: FaceTangentProjection = {
  ...getFaceTangentAxes([0, 1, 0]),
  uScreen2D: { x: 0.94, y: 0.34 },  // +X goes right & slightly down
  vScreen2D: { x: -0.42, y: 0.91 }, // +Z goes down & slightly left (non-orthogonal perspective!)
};

const RIGHT_TANGENTS: FaceTangentProjection = {
  ...getFaceTangentAxes([1, 0, 0]),
  uScreen2D: { x: 0.0, y: -1.0 },   // +Y goes up
  vScreen2D: { x: -0.68, y: 0.73 }, // +Z goes left & down
};

test('hitPointToScreenCoord maps exterior face points accurately to discrete cubie coordinates', () => {
  // Front face top-left, center, bottom-right
  assert.deepEqual(hitPointToScreenCoord([-1.1, 1.0, 1.52], [0, 0, 1]), [-1, 1, 1]);
  assert.deepEqual(hitPointToScreenCoord([0.1, -0.2, 1.52], [0, 0, 1]), [0, 0, 1]);
  assert.deepEqual(hitPointToScreenCoord([1.2, -1.1, 1.52], [0, 0, 1]), [1, -1, 1]);

  // Top face front-right & back-left
  assert.deepEqual(hitPointToScreenCoord([1.0, 1.52, 1.0], [0, 1, 0]), [1, 1, 1]);
  assert.deepEqual(hitPointToScreenCoord([-1.0, 1.52, -1.0], [0, 1, 0]), [-1, 1, -1]);

  // Right face middle-front & bottom-back
  assert.deepEqual(hitPointToScreenCoord([1.52, 0.0, 1.0], [1, 0, 0]), [1, 0, 1]);
  assert.deepEqual(hitPointToScreenCoord([1.52, -1.2, -1.1], [1, 0, 0]), [1, -1, -1]);
});

test('left-drag on front face resolves exact rows and columns matching canonical Classic turns', () => {
  // Top row right (matches Classic Q)
  const topRight = resolveMouseLayerDrag([0, 0, 1], [-1, 1, 1], FRONT_TANGENTS, { x: 40, y: 3 }, false);
  assert.equal(topRight.status, 'ready');
  const classicQ = resolveGridKeyMove('Q', { shift: false, alt: false })!;
  assert.equal(topRight.move.axis, classicQ.axis);
  assert.deepEqual(topRight.move.layers, classicQ.layers);
  assert.equal(topRight.move.turns, classicQ.turns);

  // Middle row left (matches Classic D)
  const midLeft = resolveMouseLayerDrag([0, 0, 1], [1, 0, 1], FRONT_TANGENTS, { x: -45, y: -4 }, false);
  assert.equal(midLeft.status, 'ready');
  const classicD = resolveGridKeyMove('D', { shift: false, alt: false })!;
  assert.equal(midLeft.move.axis, classicD.axis);
  assert.deepEqual(midLeft.move.layers, classicD.layers);
  assert.equal(midLeft.move.turns, classicD.turns);

  // Left column down (matches Classic Shift+Q)
  const leftDown = resolveMouseLayerDrag([0, 0, 1], [-1, 1, 1], FRONT_TANGENTS, { x: 2, y: 42 }, false);
  assert.equal(leftDown.status, 'ready');
  const classicShiftQ = resolveGridKeyMove('Q', { shift: true, alt: false })!;
  assert.equal(leftDown.move.axis, classicShiftQ.axis);
  assert.deepEqual(leftDown.move.layers, classicShiftQ.layers);
  assert.equal(leftDown.move.turns, classicShiftQ.turns);

  // Right column up (matches Classic Shift+C)
  const rightUp = resolveMouseLayerDrag([0, 0, 1], [1, -1, 1], FRONT_TANGENTS, { x: -3, y: -42 }, false);
  assert.equal(rightUp.status, 'ready');
  const classicShiftC = resolveGridKeyMove('C', { shift: true, alt: false })!;
  assert.equal(rightUp.move.axis, classicShiftC.axis);
  assert.deepEqual(rightUp.move.layers, classicShiftC.layers);
  assert.equal(rightUp.move.turns, classicShiftC.turns);
});

test('left-drag on perspective-tilted Top and Right faces resolves accurate layers', () => {
  // Top face front-right sticker [1, 1, 1], drag toward front (+Z in TOP_TANGENTS) -> right col down (+X, layer 1, turns +1)
  const topToFront = resolveMouseLayerDrag(
    [0, 1, 0],
    [1, 1, 1],
    TOP_TANGENTS,
    { x: -18, y: 39 }, // aligned with vScreen2D (-0.42, 0.91)
    false,
  );
  assert.equal(topToFront.status, 'ready');
  assert.equal(topToFront.move.axis, 'x');
  assert.deepEqual(topToFront.move.layers, [1]);
  assert.equal(topToFront.move.turns, 1);

  // Top face front-most row [0, 1, 1], drag right (+X in TOP_TANGENTS) -> front face clockwise (axis z, layer 1, turns -1)
  const topDragRight = resolveMouseLayerDrag(
    [0, 1, 0],
    [0, 1, 1],
    TOP_TANGENTS,
    { x: 40, y: 14 }, // aligned with uScreen2D (0.94, 0.34)
    false,
  );
  assert.equal(topDragRight.status, 'ready');
  assert.equal(topDragRight.move.axis, 'z');
  assert.deepEqual(topDragRight.move.layers, [1]);
  assert.equal(topDragRight.move.turns, -1);

  // Right face front sticker [1, 0, 1], drag up (+Y in RIGHT_TANGENTS) -> front face CCW (axis z, layer 1, turns +1)
  const rightDragUp = resolveMouseLayerDrag(
    [1, 0, 0],
    [1, 0, 1],
    RIGHT_TANGENTS,
    { x: 0, y: -42 },
    false,
  );
  assert.equal(rightDragUp.status, 'ready');
  assert.equal(rightDragUp.move.axis, 'z');
  assert.deepEqual(rightDragUp.move.layers, [1]);
  assert.equal(rightDragUp.move.turns, 1);

  // Right face top-middle sticker [1, 1, 0], drag back (-Z in RIGHT_TANGENTS) -> top row right (axis y, layer 1, turns +1)
  const rightDragBack = resolveMouseLayerDrag(
    [1, 0, 0],
    [1, 1, 0],
    RIGHT_TANGENTS,
    { x: 30, y: -32 }, // aligned with -vScreen2D (+0.68, -0.73)
    false,
  );
  assert.equal(rightDragBack.status, 'ready');
  assert.equal(rightDragBack.move.axis, 'y');
  assert.deepEqual(rightDragBack.move.layers, [1]);
  assert.equal(rightDragBack.move.turns, 1);
});

test('short clicks and ambiguous diagonal drags never commit turns', () => {
  // Short click (8px)
  const shortClick = resolveMouseLayerDrag([0, 0, 1], [-1, 1, 1], FRONT_TANGENTS, { x: 8, y: 2 }, false);
  assert.equal(shortClick.status, 'pending');

  // A clear intent locks the layer. The actual angle determines commitment.
  const previewOnly = resolveMouseLayerDrag([0, 0, 1], [-1, 1, 1], FRONT_TANGENTS, { x: 18, y: 0 }, false);
  assert.equal(previewOnly.status, 'ready');

  // Diagonal 45-degree ambiguous gesture (40px, 40px)
  const diagonal = resolveMouseLayerDrag([0, 0, 1], [-1, 1, 1], FRONT_TANGENTS, { x: 32, y: 32 }, false);
  assert.equal(diagonal.status, 'pending');
});

test('Alt wide drags move two adjacent layers on outer stickers and reject ambiguous middle layers', () => {
  // Outer top row wide right -> layers [0, 1]
  const wideTop = resolveMouseLayerDrag([0, 0, 1], [-1, 1, 1], FRONT_TANGENTS, { x: 40, y: 2 }, true);
  assert.equal(wideTop.status, 'ready');
  assert.equal(wideTop.move.isWide, true);
  assert.equal(wideTop.move.axis, 'y');
  assert.deepEqual(wideTop.move.layers, [0, 1]);
  assert.equal(wideTop.move.turns, 1);

  // Outer left col wide down -> layers [-1, 0]
  const wideLeft = resolveMouseLayerDrag([0, 0, 1], [-1, 1, 1], FRONT_TANGENTS, { x: 0, y: 40 }, true);
  assert.equal(wideLeft.status, 'ready');
  assert.equal(wideLeft.move.isWide, true);
  assert.equal(wideLeft.move.axis, 'x');
  assert.deepEqual(wideLeft.move.layers, [-1, 0]);
  assert.equal(wideLeft.move.turns, 1);

  // Ambiguous middle row with Alt held -> MUST NOT guess a side!
  const wideMidRow = resolveMouseLayerDrag([0, 0, 1], [-1, 0, 1], FRONT_TANGENTS, { x: 40, y: 0 }, true);
  assert.equal(wideMidRow.status, 'ambiguous-wide-middle');

  // Ambiguous middle column with Alt held -> MUST NOT guess a side!
  const wideMidCol = resolveMouseLayerDrag([0, 0, 1], [0, 1, 1], FRONT_TANGENTS, { x: 0, y: 40 }, true);
  assert.equal(wideMidCol.status, 'ambiguous-wide-middle');
});

test('right-drag angular face rotation supports CW, CCW, Alt wide, and rejects tiny jitter', () => {
  // Front face clockwise (+0.5 rad)
  const frontCW = resolveMouseFaceRotation([0, 0, 1], 0.5, 30, false);
  assert.equal(frontCW.status, 'ready');
  assert.equal(frontCW.canCommit, false); // 0.5 radians is below 45 degrees.
  assert.equal(frontCW.clockwiseOnScreen, true);
  assert.equal(frontCW.move.axis, 'z');
  assert.deepEqual(frontCW.move.layers, [1]);
  assert.equal(frontCW.move.turns, -1);

  // Front face anticlockwise (-1 rad) with Alt -> wide front two layers [0, 1]
  const frontWideCCW = resolveMouseFaceRotation([0, 0, 1], -1, 32, true);
  assert.equal(frontWideCCW.status, 'ready');
  assert.equal(frontWideCCW.canCommit, true);
  assert.equal(frontWideCCW.move.isWide, true);
  assert.equal(frontWideCCW.move.axis, 'z');
  assert.deepEqual(frontWideCCW.move.layers, [0, 1]);
  assert.equal(frontWideCCW.move.turns, 1);

  // Top face clockwise (+0.45 rad) -> top layer [1] around Y with turns -1
  const topCW = resolveMouseFaceRotation([0, 1, 0], 0.45, 28, false);
  assert.equal(topCW.status, 'ready');
  assert.equal(topCW.move.axis, 'y');
  assert.deepEqual(topCW.move.layers, [1]);
  assert.equal(topCW.move.turns, -1);

  // Right face clockwise (+0.45 rad) with Alt -> right two layers [0, 1] around X with turns -1
  const rightWideCW = resolveMouseFaceRotation([1, 0, 0], 0.45, 28, true);
  assert.equal(rightWideCW.status, 'ready');
  assert.equal(rightWideCW.move.axis, 'x');
  assert.deepEqual(rightWideCW.move.layers, [0, 1]);
  assert.equal(rightWideCW.move.turns, -1);

  // Small jitter below threshold stays pending
  const jitter = resolveMouseFaceRotation([0, 0, 1], 0.08, 5, false);
  assert.equal(jitter.status, 'pending');

  // Angle wrap across PI / -PI seam
  assert.ok(Math.abs(wrapAngleDelta(Math.PI * 1.9) - (-Math.PI * 0.1)) < 1e-6);
  assert.ok(Math.abs(wrapAngleDelta(-Math.PI * 1.9) - (Math.PI * 0.1)) < 1e-6);
});

test('Shift + left-drag resolves smooth whole-cube view rotation and 90-deg snaps without altering puzzle state', () => {
  // Small drag -> snaps back (0 steps)
  const small = resolveShiftViewDrag({ x: 20, y: 2 }, null);
  assert.equal(small.lockedAxis, 'horizontal');
  assert.equal(small.snapSteps, 0);
  assert.equal(small.snapDirection, null);

  // Horizontal right drag -> snaps right 90 deg
  const rightSnap = resolveShiftViewDrag({ x: 70, y: 5 }, small.lockedAxis);
  assert.equal(rightSnap.snapDirection, 'right');
  assert.equal(rightSnap.snapSteps, 1);
  const turnsRight = buildViewTurnsFromSnap(rightSnap.snapDirection, rightSnap.snapSteps);
  assert.equal(turnsRight.length, 1);
  assert.equal(turnsRight[0].direction, 'right');

  // Vertical up drag -> snaps up 90 deg
  const upSnap = resolveShiftViewDrag({ x: -3, y: -65 }, null);
  assert.equal(upSnap.lockedAxis, 'vertical');
  assert.equal(upSnap.snapDirection, 'up');
  assert.equal(upSnap.snapSteps, 1);

  // Applying Shift-drag view rotation in Timed Mode NEVER mutates cube, moves, or timer
  let session = createInitialSession({ controlMode: 'manual' });
  session = switchGameMode(session, 'timed', () => 0.42).session;
  const cubeBefore = session.cube;
  let nextView = session.viewRot;
  for (const vt of turnsRight) {
    nextView = applyViewTurn(nextView, vt);
  }
  const afterView = applyViewRotationToSession(session, nextView);
  assert.deepEqual(afterView.cube, cubeBefore);
  assert.equal(afterView.moveCount, 0);
  assert.equal(afterView.timerStatus, 'ready');
  assert.equal(afterView.timerStartedAtMs, null);
});

test('mouse moves project cleanly across all 24 viewing orientations and integrate with undo/redo & Timed Mode', () => {
  const orientations = generateAll24Orientations();
  const baseCube = createSolvedCube();

  for (const viewRot of orientations) {
    // Test a front-face left-drag, right-drag, and Alt wide drag in every orientation
    const res = resolveMouseLayerDrag([0, 0, 1], [-1, 1, 1], FRONT_TANGENTS, { x: 45, y: 0 }, false);
    assert.equal(res.status, 'ready');
    const cubeMove = projectScreenMoveToCube(res.move, viewRot);
    const turned = applyMove(baseCube, cubeMove);
    assert.equal(validateCubeIntegrity(turned).valid, true);
    assert.equal(isCubeSolved(turned), false);

    // Repeating 4 times restores solved state
    let loopCube = turned;
    for (let i = 0; i < 3; i++) loopCube = applyMove(loopCube, cubeMove);
    assert.equal(isCubeSolved(loopCube), true);
  }

  // Timed Mode + Undo/Redo integration with mouse turns (including wide turn = 1 move)
  let session = createInitialSession({ controlMode: 'classic' });
  session = switchGameMode(session, 'timed', () => 0.25).session;
  session = startNewScramble(session, 10, () => 0.3).session;
  assert.equal(session.timerStatus, 'ready');
  assert.equal(session.moveCount, 0);

  // Rotate view via Shift-drag first
  const viewAfterShift = applyViewTurn(IDENTITY_MAT3, resolveViewTurn('right'));
  session = applyViewRotationToSession(session, viewAfterShift);
  assert.equal(session.timerStatus, 'ready');

  // Execute an Alt+right-drag wide face rotation -> counts as 1 move & starts timer
  const wideFace = resolveMouseFaceRotation([0, 0, 1], 1.0, 35, true);
  assert.equal(wideFace.status, 'ready');
  assert.equal(wideFace.canCommit, true);
  const cubeMove = projectScreenMoveToCube(wideFace.move, session.viewRot);
  const cubeBeforeMove = session.cube;
  session = applyPlayerMove(session, cubeMove, 5000);
  assert.equal(session.moveCount, 1);
  assert.equal(session.timerStatus, 'running');
  assert.equal(session.timerStartedAtMs, 5000);

  // Undo restores exact cube before mouse move; redo reapplies it
  const undone = undoPlayerMove(session, 5500);
  assert.deepEqual(undone.session.cube, cubeBeforeMove);
  const redone = redoPlayerMove(undone.session, 5800);
  assert.deepEqual(redone.session.cube, session.cube);
});

test('locked drag follows projected distance, reverses through zero and snaps on the 45° boundary', () => {
  const intent = resolveMouseLayerDrag([0, 0, 1], [-1, 1, 1], {
    ...FRONT_TANGENTS, uScreen2D: { x: 1, y: 0 },
  }, { x: 18, y: 0 }, true);
  assert.equal(intent.status, 'ready');
  for (const unit of [40, 120, 175]) {
    const track = buildLayerTrack(intent, angle => ({ x: Math.sin(angle) * unit * 1.5, y: 0 }), unit);
    const sample = (x: number) => sampleLayerTrack(track, { x, y: 250 }); // off-axis drift
    const halfway = Math.sin(Math.PI / 4) * unit * 1.5;
    assert.equal(sample(halfway - 0.01).canCommit, false);
    assert.equal(sample(halfway).canCommit, true);
    assert.equal(sample(halfway).angle, Math.PI / 4);
    assert.equal(sample(unit * 10).angle, QUARTER_ANGLE);
    assert.equal(sample(0).angle, 0);
    assert.deepEqual(sample(-halfway).move.layers, [0, 1]);
    assert.equal(sample(-halfway).move.turns, -1);
    assert.equal(sample(-halfway).canCommit, true);
    assert.ok(sample(halfway / 3).angle < sample(halfway / 2).angle);
  }
});

test('foreshortened arcs remain monotone past the silhouette and settle without overshoot', () => {
  const intent = resolveMouseLayerDrag([0, 0, 1], [1, -1, 1], FRONT_TANGENTS, { x: 29, y: 0 }, false);
  assert.equal(intent.status, 'ready');
  const track = buildLayerTrack(intent, a => ({ x: 100 * Math.sin(a + 1.2), y: 0 }), 80);
  for (const direction of [1, -1]) {
    let previous = 0;
    for (let n = 0; n < 180; n++) {
      const { angle } = sampleLayerTrack(track, { x: n * direction, y: 0 });
      assert.ok(angle >= previous && angle <= QUARTER_ANGLE);
      previous = angle;
    }
    for (const target of [0, direction * QUARTER_ANGLE]) {
      const start = direction * 0.65;
      assert.equal(settleAngle(start, target, 0), start);
      assert.equal(settleAngle(start, target, 1), target);
      let distance = Math.abs(start - target);
      for (let n = 1; n <= 100; n++) {
        const value = settleAngle(start, target, n / 100);
        assert.ok(Math.abs(value - target) <= distance);
        distance = Math.abs(value - target);
      }
    }
  }
});

test('every face direction and wide slab maps to the same physical pieces in all 24 views', () => {
  const cube = createSolvedCube();
  const faces: IntVec3[] = [[0,0,1], [0,1,0], [1,0,0]];
  for (const normal of faces) {
    const tangents = { ...getFaceTangentAxes(normal), uScreen2D: { x: 1, y: 0 }, vScreen2D: { x: 0, y: 1 } };
    for (const wide of [false, true]) {
      for (const side of [-1, 1] as const) {
        const coord = normal.map(n => n || side) as unknown as IntVec3;
        const drags = [{ x: 45, y: 0 }, { x: -45, y: 0 }, { x: 0, y: 45 }, { x: 0, y: -45 }]
          .map(delta => resolveMouseLayerDrag(normal, coord, tangents, delta, wide));
        for (const res of [...drags, resolveMouseFaceRotation(normal, side * Math.PI / 4, 40, wide)]) {
          assert.equal(res.status, 'ready');
          if ('canCommit' in res) assert.equal(res.canCommit, true);
          for (const view of generateAll24Orientations()) {
            const projected = projectScreenMoveToCube(res.move, view);
            const next = applyMove(cube, projected);
            assert.equal(validateCubeIntegrity(next).valid, true);
            const index = getAxisIndex(res.move.axis);
            const rotation = makeAxisRotation90(res.move.axis, res.move.turns);
            cube.cubies.forEach((piece, i) => {
              const before = matVecMul(view, piece.pos);
              if (res.move.layers.includes(before[index])) {
                assert.deepEqual(matVecMul(view, next.cubies[i].pos), matVecMul(rotation, before));
              } else {
                assert.equal(next.cubies[i], piece);
              }
            });
          }
        }
      }
    }
  }
});
