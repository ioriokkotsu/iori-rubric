import { ScreenMove, ViewDirection, ViewTurn, resolveViewTurn } from './controls';
import {
  Axis,
  IntCoord,
  IntVec3,
  QuarterTurn,
  decomposeSignedUnitVector,
} from './math';

export interface Vec2 {
  readonly x: number;
  readonly y: number;
}

/**
 * Result of raycasting the cube's screen-space exterior faces.
 * Both faceNormal and screenCoord are in canonical screen space (+X right, +Y up, +Z toward viewer).
 */
export interface CubeSurfaceHit {
  readonly faceNormal: IntVec3;
  readonly screenCoord: IntVec3;
  /** Exact 3D hit point in world/screen coordinates. */
  readonly hitPoint: readonly [number, number, number];
}

/**
 * Tangent basis of a face in 3D screen space, paired with its 2D projected
 * unit directions on the viewport canvas (+X right, +Y down in CSS pixels).
 */
export interface FaceTangentProjection {
  readonly uAxis3D: IntVec3;
  readonly vAxis3D: IntVec3;
  readonly uScreen2D: Vec2;
  readonly vScreen2D: Vec2;
}

export interface MouseDragThresholds {
  readonly previewPx: number;
  readonly ambiguityRatio: number;
}

export const LAYER_DRAG_THRESHOLDS: MouseDragThresholds = {
  previewPx: 9,
  ambiguityRatio: 1.6,
};

export const FACE_ROTATE_THRESHOLDS = {
  minArcPx: 16,
  previewRad: 0.035,
} as const;

export const VIEW_DRAG_THRESHOLDS = {
  lockPx: 10,
  commitPx: 38,
  radiansPerPx: 0.009,
  ambiguityRatio: 1.35,
} as const;

export type MouseDragResolution =
  | {
      readonly status: 'ready';
      readonly move: ScreenMove;
      /** 2D unit direction vector in CSS pixels for the visual movement arrow. */
      readonly arrowDir2D: Vec2;
    }
  | {
      readonly status: 'ambiguous-wide-middle';
      readonly reason: string;
    }
  | {
      readonly status: 'pending';
    };

export type FaceRotateResolution =
  | {
      readonly status: 'ready';
      readonly move: ScreenMove;
      readonly canCommit: boolean;
      readonly clockwiseOnScreen: boolean;
    }
  | {
      readonly status: 'pending';
    };

export interface ShiftViewDragPreview {
  readonly lockedAxis: 'horizontal' | 'vertical' | null;
  /** Screen-space rotation axis ('y' for horizontal drag, 'x' for vertical drag). */
  readonly axis: Axis | null;
  /** Smooth angle in radians around screen +axis for live visual rotation. */
  readonly angleRad: number;
  /** Direction that will commit on release, or null if below threshold (snaps back). */
  readonly snapDirection: ViewDirection | null;
  /** Number of 90-degree turns (0, 1, or 2) in snapDirection. */
  readonly snapSteps: 0 | 1 | 2;
}

export function getAxisIndex(axis: Axis): 0 | 1 | 2 {
  if (axis === 'x') return 0;
  if (axis === 'y') return 1;
  return 2;
}

/**
 * Exact integer 3D cross product of two signed cardinal unit vectors.
 */
export function crossIntVec3(a: IntVec3, b: IntVec3): IntVec3 {
  const cx = a[1] * b[2] - a[2] * b[1];
  const cy = a[2] * b[0] - a[0] * b[2];
  const cz = a[0] * b[1] - a[1] * b[0];
  return [
    (cx > 0 ? 1 : cx < 0 ? -1 : 0) as IntCoord,
    (cy > 0 ? 1 : cy < 0 ? -1 : 0) as IntCoord,
    (cz > 0 ? 1 : cz < 0 ? -1 : 0) as IntCoord,
  ];
}

/**
 * Returns the two orthogonal positive screen-space tangent unit axes for a face normal.
 */
export function getFaceTangentAxes(faceNormal: IntVec3): {
  readonly uAxis3D: IntVec3;
  readonly vAxis3D: IntVec3;
} {
  const { axis } = decomposeSignedUnitVector(faceNormal);
  if (axis === 'z') {
    return { uAxis3D: [1, 0, 0], vAxis3D: [0, 1, 0] };
  }
  if (axis === 'y') {
    return { uAxis3D: [1, 0, 0], vAxis3D: [0, 0, 1] };
  }
  // axis === 'x'
  return { uAxis3D: [0, 1, 0], vAxis3D: [0, 0, 1] };
}

/**
 * Converts a continuous hit point on a cube bounding box of half-extent `halfSize`
 * and outward integer `faceNormal` into the exact screen-space cubie coordinate in {-1, 0, 1}^3.
 */
export function hitPointToScreenCoord(
  point: readonly [number, number, number],
  faceNormal: IntVec3,
  halfSize = 1.52,
): IntVec3 {
  const { axis, sign } = decomposeSignedUnitVector(faceNormal);
  const third = halfSize / 3; // Boundary between middle (-1/3..+1/3) and outer bands

  const quantize = (value: number): IntCoord => {
    if (value > third) return 1;
    if (value < -third) return -1;
    return 0;
  };

  const x: IntCoord = axis === 'x' ? sign : quantize(point[0]);
  const y: IntCoord = axis === 'y' ? sign : quantize(point[1]);
  const z: IntCoord = axis === 'z' ? sign : quantize(point[2]);
  return [x, y, z];
}

function normalize2D(v: Vec2): Vec2 {
  const len = Math.hypot(v.x, v.y);
  if (len < 1e-6) return { x: 0, y: 0 };
  return { x: v.x / len, y: v.y / len };
}

function buildMouseScreenMove(
  axis: Axis,
  layers: readonly IntCoord[],
  turns: QuarterTurn,
  isWide: boolean,
  arrowDir2D?: Vec2,
  faceClockwise?: boolean,
): ScreenMove {
  let icon: ScreenMove['icon'];
  let category: ScreenMove['category'];
  let label: string;

  if (faceClockwise !== undefined) {
    icon = faceClockwise ? 'cw' : 'ccw';
    category = isWide ? 'wide' : 'front';
    const faceName =
      axis === 'z'
        ? layers.includes(1)
          ? 'Front'
          : 'Back'
        : axis === 'y'
        ? layers.includes(1)
          ? 'Top'
          : 'Bottom'
        : layers.includes(1)
        ? 'Right'
        : 'Left';
    label = isWide
      ? `${faceName} two layers ${faceClockwise ? 'CW' : 'CCW'}`
      : `${faceName} face ${faceClockwise ? 'CW' : 'CCW'}`;
  } else {
    category = isWide
      ? 'wide'
      : axis === 'y'
      ? 'horizontal'
      : axis === 'x'
      ? 'vertical'
      : 'front';

    if (arrowDir2D && (Math.abs(arrowDir2D.x) > 0.01 || Math.abs(arrowDir2D.y) > 0.01)) {
      if (Math.abs(arrowDir2D.x) >= Math.abs(arrowDir2D.y)) {
        icon = arrowDir2D.x >= 0 ? 'right' : 'left';
      } else {
        icon = arrowDir2D.y >= 0 ? 'down' : 'up';
      }
    } else if (axis === 'y') {
      icon = turns === 1 ? 'right' : 'left';
    } else if (axis === 'x') {
      icon = turns === 1 ? 'down' : 'up';
    } else {
      icon = turns === -1 ? 'cw' : 'ccw';
    }

    if (axis === 'y') {
      const dirText = turns === 1 ? 'right' : 'left';
      if (isWide) {
        label = layers.includes(1) ? `Top two rows ${dirText}` : `Bottom two rows ${dirText}`;
      } else {
        label =
          layers[0] === 1
            ? `Top row ${dirText}`
            : layers[0] === 0
            ? `Middle row ${dirText}`
            : `Bottom row ${dirText}`;
      }
    } else if (axis === 'x') {
      const dirText = turns === 1 ? 'down' : 'up';
      if (isWide) {
        label = layers.includes(-1) ? `Left two cols ${dirText}` : `Right two cols ${dirText}`;
      } else {
        label =
          layers[0] === -1
            ? `Left col ${dirText}`
            : layers[0] === 0
            ? `Middle col ${dirText}`
            : `Right col ${dirText}`;
      }
    } else {
      const dirText = turns === -1 ? 'CW' : 'CCW';
      if (isWide) {
        label = layers.includes(1) ? `Front two layers ${dirText}` : `Back two layers ${dirText}`;
      } else {
        label =
          layers[0] === 1
            ? `Front face ${dirText}`
            : layers[0] === 0
            ? `Middle depth ${dirText}`
            : `Back face ${dirText}`;
      }
    }
  }

  return {
    key: 'S',
    shift: false,
    alt: isWide,
    axis,
    layers,
    turns,
    isWide,
    label,
    icon,
    category,
  };
}

/**
 * Resolves a left-click drag on a specific cube sticker into an exact screen-space layer turn.
 *
 * Uses exact 2x2 affine decomposition onto the face's projected tangent basis so perspective
 * foreshortening on the Top and Right faces never causes cross-axis leakage.
 * When `wide` (Alt) is held on a middle layer (coord === 0), returns 'ambiguous-wide-middle'
 * rather than guessing a side.
 */
export function resolveMouseLayerDrag(
  faceNormal: IntVec3,
  screenCoord: IntVec3,
  tangents: FaceTangentProjection,
  deltaPx: Vec2,
  wide: boolean,
  thresholds: MouseDragThresholds = LAYER_DRAG_THRESHOLDS,
): MouseDragResolution {
  const dist = Math.hypot(deltaPx.x, deltaPx.y);
  if (dist < thresholds.previewPx) {
    return { status: 'pending' };
  }

  const u = normalize2D(tangents.uScreen2D);
  const v = normalize2D(tangents.vScreen2D);

  // Solve delta = a * u + b * v via Cramer's rule
  const det = u.x * v.y - u.y * v.x;
  let a: number;
  let b: number;
  if (Math.abs(det) > 0.15) {
    a = (deltaPx.x * v.y - deltaPx.y * v.x) / det;
    b = (u.x * deltaPx.y - u.y * deltaPx.x) / det;
  } else {
    // Degenerate grazing angle fallback
    a = deltaPx.x * u.x + deltaPx.y * u.y;
    b = deltaPx.x * v.x + deltaPx.y * v.y;
  }

  const absA = Math.abs(a);
  const absB = Math.abs(b);

  // Reject ambiguous diagonal drags
  const dominant = Math.max(absA, absB);
  const secondary = Math.min(absA, absB);
  if (dominant < thresholds.previewPx * 0.65 || dominant < secondary * thresholds.ambiguityRatio) {
    return { status: 'pending' };
  }

  let dragDir3D: IntVec3;
  let arrowDir2D: Vec2;
  if (absA >= absB) {
    const sign: IntCoord = a >= 0 ? 1 : -1;
    dragDir3D = [
      (tangents.uAxis3D[0] * sign) as IntCoord,
      (tangents.uAxis3D[1] * sign) as IntCoord,
      (tangents.uAxis3D[2] * sign) as IntCoord,
    ];
    arrowDir2D = { x: u.x * sign, y: u.y * sign };
  } else {
    const sign: IntCoord = b >= 0 ? 1 : -1;
    dragDir3D = [
      (tangents.vAxis3D[0] * sign) as IntCoord,
      (tangents.vAxis3D[1] * sign) as IntCoord,
      (tangents.vAxis3D[2] * sign) as IntCoord,
    ];
    arrowDir2D = { x: v.x * sign, y: v.y * sign };
  }

  // Right-hand rule: dragging face `n` in tangent direction `d` rotates around `r = n x d` by +90 deg
  const rotVec = crossIntVec3(faceNormal, dragDir3D);
  const { axis, sign } = decomposeSignedUnitVector(rotVec);
  const turns: QuarterTurn = sign;
  const layerCoord = screenCoord[getAxisIndex(axis)];

  let layers: readonly IntCoord[];
  if (wide) {
    if (layerCoord === 0) {
      return {
        status: 'ambiguous-wide-middle',
        reason: 'Middle layer cannot execute an unambiguous wide turn',
      };
    }
    layers = layerCoord === 1 ? [0, 1] : [-1, 0];
  } else {
    layers = [layerCoord];
  }

  const move = buildMouseScreenMove(axis, layers, turns, wide, arrowDir2D);
  return {
    status: 'ready',
    move,
    arrowDir2D,
  };
}

export const QUARTER_ANGLE = Math.PI / 2;
export const SNAP_ANGLE = QUARTER_ANGLE / 2;
const ARC_SEGMENTS = 18;

type LayerIntent = Extract<MouseDragResolution, { status: 'ready' }>;
export interface LayerTrack {
  readonly intent: LayerIntent;
  readonly positive: readonly number[];
  readonly negative: readonly number[];
}

/**
 * Project the grabbed point's circular path once at axis lock. The visible
 * travel is perspective dependent (especially at the far edge of a side).
 * Extend it monotonically past the silhouette so dragging never flips
 * direction when the original sticker disappears around the corner.
 */
export function buildLayerTrack(
  intent: LayerIntent,
  project: (angleAboutPositiveAxis: number) => Vec2,
  pixelsPerUnit: number,
): LayerTrack {
  const origin = project(0);
  const { arrowDir2D: dir, move } = intent;
  const step = QUARTER_ANGLE / ARC_SEGMENTS;
  const minimum = Math.max(24, pixelsPerUnit * 0.56) * step;
  const sample = (sign: number) => {
    const distances = [0];
    for (let i = 1; i <= ARC_SEGMENTS; i++) {
      const p = project(sign * move.turns * i * step);
      const travel = sign * ((p.x - origin.x) * dir.x + (p.y - origin.y) * dir.y);
      distances.push(Math.max(travel, distances[i - 1] + minimum));
    }
    return distances;
  };
  return { intent, positive: sample(1), negative: sample(-1) };
}

/** The locked slab survives jitter, reversals and returning through zero. */
export function sampleLayerTrack(track: LayerTrack, delta: Vec2) {
  const { arrowDir2D: dir, move } = track.intent;
  const along = delta.x * dir.x + delta.y * dir.y;
  const distance = Math.abs(along);
  const samples = along < 0 ? track.negative : track.positive;
  let i = 1;
  while (i < ARC_SEGMENTS && samples[i] < distance) i++;
  const fraction = Math.min(1, (distance - samples[i - 1]) / (samples[i] - samples[i - 1]));
  const angle = ((i - 1 + fraction) / ARC_SEGMENTS) * QUARTER_ANGLE;
  const arrowDir2D = along < 0 ? { x: -dir.x, y: -dir.y } : dir;
  const resolved = along < 0
    ? buildMouseScreenMove(move.axis, move.layers, move.turns === 1 ? -1 : 1, move.isWide, arrowDir2D)
    : move;
  return { move: resolved, arrowDir2D, angle, canCommit: angle >= SNAP_ANGLE };
}

/** Short magnetic pull into alignment. Both endpoints are exact. */
export function settleAngle(from: number, to: number, progress: number): number {
  if (progress <= 0) return from;
  if (progress >= 1) return to;
  const remaining = (1 + 5 * progress) * Math.pow(1 - progress, 5);
  return to + (from - to) * remaining;
}

/**
 * Wraps an angular delta into [-PI, +PI].
 */
export function wrapAngleDelta(deltaRad: number): number {
  let d = deltaRad;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Resolves a right-click angular drag in the plane of a visible face
 * into a clockwise or anticlockwise rotation of that face (or face + adjacent inner layer when Alt held).
 *
 * In CSS pixel coordinates (+X right, +Y down), positive unwrapped angular delta means clockwise on screen.
 */
export function resolveMouseFaceRotation(
  faceNormal: IntVec3,
  accumAngleRad: number,
  arcTravelPx: number,
  wide: boolean,
): FaceRotateResolution {
  const absAngle = Math.abs(accumAngleRad);
  if (absAngle < FACE_ROTATE_THRESHOLDS.previewRad || arcTravelPx < FACE_ROTATE_THRESHOLDS.minArcPx * 0.5) {
    return { status: 'pending' };
  }

  const clockwiseOnScreen = accumAngleRad > 0;
  const { axis, sign } = decomposeSignedUnitVector(faceNormal);

  // Looking from outside against outward normal `n`:
  // Clockwise on screen = -90 deg right-hand around `n` (-sign around +axis).
  // Anticlockwise on screen = +90 deg right-hand around `n` (+sign around +axis).
  const aroundNormal: QuarterTurn = clockwiseOnScreen ? -1 : 1;
  const turns: QuarterTurn = (aroundNormal * sign) as QuarterTurn;

  const layers: readonly IntCoord[] = wide
    ? sign === 1
      ? [0, 1]
      : [-1, 0]
    : [sign];

  const move = buildMouseScreenMove(axis, layers, turns, wide, undefined, clockwiseOnScreen);
  return {
    status: 'ready',
    move,
    canCommit:
      absAngle >= SNAP_ANGLE &&
      arcTravelPx >= FACE_ROTATE_THRESHOLDS.minArcPx,
    clockwiseOnScreen,
  };
}

/**
 * Evaluates a Shift + left-drag gesture for smooth whole-cube viewing rotation
 * and computes its exact 90-degree snap target on release.
 * Never alters puzzle state, move count, or timer.
 */
export function resolveShiftViewDrag(
  deltaPx: Vec2,
  prevLockedAxis: 'horizontal' | 'vertical' | null,
): ShiftViewDragPreview {
  const absX = Math.abs(deltaPx.x);
  const absY = Math.abs(deltaPx.y);

  let lockedAxis = prevLockedAxis;
  if (!lockedAxis) {
    if (Math.max(absX, absY) < VIEW_DRAG_THRESHOLDS.lockPx) {
      return {
        lockedAxis: null,
        axis: null,
        angleRad: 0,
        snapDirection: null,
        snapSteps: 0,
      };
    }
    if (absX >= absY * VIEW_DRAG_THRESHOLDS.ambiguityRatio) {
      lockedAxis = 'horizontal';
    } else if (absY >= absX * VIEW_DRAG_THRESHOLDS.ambiguityRatio) {
      lockedAxis = 'vertical';
    } else {
      return {
        lockedAxis: null,
        axis: null,
        angleRad: 0,
        snapDirection: null,
        snapSteps: 0,
      };
    }
  }

  const primaryDelta = lockedAxis === 'horizontal' ? deltaPx.x : deltaPx.y;
  const axis: Axis = lockedAxis === 'horizontal' ? 'y' : 'x';
  // Dragging right (+dx) rotates +Y (front moves right); dragging down (+dy) rotates +X (front moves down)
  const rawAngle = primaryDelta * VIEW_DRAG_THRESHOLDS.radiansPerPx;
  const clampedAngle = Math.max(-Math.PI, Math.min(Math.PI, rawAngle));

  const absPrimary = Math.abs(primaryDelta);
  if (absPrimary < VIEW_DRAG_THRESHOLDS.commitPx) {
    return {
      lockedAxis,
      axis,
      angleRad: clampedAngle,
      snapDirection: null,
      snapSteps: 0,
    };
  }

  const absAngle = Math.abs(clampedAngle);
  const snapSteps: 0 | 1 | 2 = absAngle >= Math.PI * 0.72 ? 2 : 1;
  const snapDirection: ViewDirection =
    lockedAxis === 'horizontal'
      ? primaryDelta > 0
        ? 'right'
        : 'left'
      : primaryDelta > 0
      ? 'down'
      : 'up';

  return {
    lockedAxis,
    axis,
    angleRad: clampedAngle,
    snapDirection,
    snapSteps,
  };
}

/**
 * Converts a committed Shift-drag view snap into an ordered list of canonical ViewTurns.
 */
export function buildViewTurnsFromSnap(
  direction: ViewDirection | null,
  steps: 0 | 1 | 2,
): readonly ViewTurn[] {
  if (!direction || steps === 0) return [];
  const turn = resolveViewTurn(direction);
  return steps === 2 ? [turn, turn] : [turn];
}
