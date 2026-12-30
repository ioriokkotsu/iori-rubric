import {
  Axis,
  IDENTITY_MAT3,
  IntCoord,
  IntMat3,
  IntVec3,
  QuarterTurn,
  isValidRotationMat3,
  makeAxisRotation90,
  matEquals,
  matMul,
  matTranspose,
  matVecMul,
  vecEquals,
  vecKey,
} from './math';

export type FaceKey = 'U' | 'D' | 'L' | 'R' | 'F' | 'B';
export type StickerColor = 'white' | 'yellow' | 'orange' | 'red' | 'green' | 'blue';

export interface CubieState {
  /** Immutable unique identifier derived from solved coordinates (e.g. "1,1,1"). */
  readonly id: string;
  /** Exact home position in solved state. */
  readonly homePos: IntVec3;
  /** Current discrete grid coordinates in {-1, 0, 1}^3. */
  readonly pos: IntVec3;
  /** Current exact integer orientation matrix in SO(3, Z). */
  readonly rot: IntMat3;
  /** Immutable stickers attached to this cubie's local faces in solved state. */
  readonly localStickers: Readonly<Partial<Record<FaceKey, StickerColor>>>;
}

export interface CubeState {
  /** All 26 exterior cubies of the 3x3x3 puzzle. */
  readonly cubies: readonly CubieState[];
}

export interface CubeMove {
  /** Puzzle-space rotation axis. */
  readonly axis: Axis;
  /** Sorted unique layer indices in {-1, 0, 1} moved by this turn (1 layer or 2 adjacent layers). */
  readonly layers: readonly IntCoord[];
  /** +1 = +90 degrees (right-hand rule around +axis), -1 = -90 degrees. */
  readonly turns: QuarterTurn;
}

export const FACE_NORMALS: Readonly<Record<FaceKey, IntVec3>> = {
  U: [0, 1, 0],
  D: [0, -1, 0],
  R: [1, 0, 0],
  L: [-1, 0, 0],
  F: [0, 0, 1],
  B: [0, 0, -1],
};

export const FACE_KEYS: readonly FaceKey[] = ['U', 'D', 'L', 'R', 'F', 'B'];

/** Standard WCA competition color scheme: White Up, Green Front, Red Right. */
export const SOLVED_FACE_COLORS: Readonly<Record<FaceKey, StickerColor>> = {
  U: 'white',
  D: 'yellow',
  F: 'green',
  B: 'blue',
  R: 'red',
  L: 'orange',
};

export const STICKER_HEX: Readonly<Record<StickerColor, string>> = {
  white: '#f2f4f8',
  yellow: '#f0c020',
  green: '#169c4f',
  blue: '#1e5bc6',
  red: '#cf2b2b',
  orange: '#e56514',
};

export function normalToFaceKey(n: IntVec3): FaceKey {
  if (n[1] === 1) return 'U';
  if (n[1] === -1) return 'D';
  if (n[0] === 1) return 'R';
  if (n[0] === -1) return 'L';
  if (n[2] === 1) return 'F';
  if (n[2] === -1) return 'B';
  throw new Error(`Invalid face normal: ${n.join(',')}`);
}

export function createSolvedCube(): CubeState {
  const cubies: CubieState[] = [];
  const coords: readonly IntCoord[] = [-1, 0, 1];

  for (const x of coords) {
    for (const y of coords) {
      for (const z of coords) {
        if (x === 0 && y === 0 && z === 0) continue; // Interior core, not a cubie
        const localStickers: Partial<Record<FaceKey, StickerColor>> = {};
        if (y === 1) localStickers.U = SOLVED_FACE_COLORS.U;
        if (y === -1) localStickers.D = SOLVED_FACE_COLORS.D;
        if (x === 1) localStickers.R = SOLVED_FACE_COLORS.R;
        if (x === -1) localStickers.L = SOLVED_FACE_COLORS.L;
        if (z === 1) localStickers.F = SOLVED_FACE_COLORS.F;
        if (z === -1) localStickers.B = SOLVED_FACE_COLORS.B;

        const homePos: IntVec3 = [x, y, z];
        cubies.push({
          id: vecKey(homePos),
          homePos,
          pos: homePos,
          rot: IDENTITY_MAT3,
          localStickers,
        });
      }
    }
  }

  return { cubies };
}

export function getAxisIndex(axis: Axis): 0 | 1 | 2 {
  if (axis === 'x') return 0;
  if (axis === 'y') return 1;
  return 2;
}

export function normalizeMove(move: CubeMove): CubeMove {
  const sortedLayers = Array.from(new Set(move.layers)).sort((a, b) => a - b) as IntCoord[];
  return {
    axis: move.axis,
    layers: sortedLayers,
    turns: move.turns,
  };
}

export function invertMove(move: CubeMove): CubeMove {
  return {
    axis: move.axis,
    layers: [...move.layers],
    turns: move.turns === 1 ? -1 : 1,
  };
}

/**
 * Applies a single legal 90-degree layer or wide turn in exact integer math.
 */
export function applyMove(state: CubeState, move: CubeMove): CubeState {
  const axisIdx = getAxisIndex(move.axis);
  const rotMat = makeAxisRotation90(move.axis, move.turns);

  const nextCubies = state.cubies.map((cubie) => {
    const coord = cubie.pos[axisIdx];
    if (!move.layers.includes(coord)) {
      return cubie;
    }
    return {
      ...cubie,
      pos: matVecMul(rotMat, cubie.pos),
      rot: matMul(rotMat, cubie.rot),
    };
  });

  return { cubies: nextCubies };
}

export function applyMoves(state: CubeState, moves: readonly CubeMove[]): CubeState {
  let current = state;
  for (const move of moves) {
    current = applyMove(current, move);
  }
  return current;
}

/**
 * Returns the sticker color currently pointing toward the given puzzle-space face
 * on a cubie, or null if no sticker points in that direction.
 */
export function getCubieStickerOnFace(cubie: CubieState, worldFace: FaceKey): StickerColor | null {
  const worldNormal = FACE_NORMALS[worldFace];
  const localNormal = matVecMul(matTranspose(cubie.rot), worldNormal);
  const localFace = normalToFaceKey(localNormal);
  return cubie.localStickers[localFace] ?? null;
}

/**
 * Returns the 9 sticker colors on the specified puzzle-space face.
 */
export function getFaceStickers(state: CubeState, face: FaceKey): StickerColor[] {
  const normal = FACE_NORMALS[face];
  const colors: StickerColor[] = [];

  for (const cubie of state.cubies) {
    const dot =
      cubie.pos[0] * normal[0] +
      cubie.pos[1] * normal[1] +
      cubie.pos[2] * normal[2];
    if (dot === 1) {
      const color = getCubieStickerOnFace(cubie, face);
      if (color) {
        colors.push(color);
      }
    }
  }

  return colors;
}

/**
 * Checks whether the cube is solved (all 6 faces are completely monochrome).
 * Orientation-invariant: remains true even if middle slices or wide turns shifted
 * center pieces to different world faces, and unaffected by viewing orientation.
 */
export function isCubeSolved(state: CubeState): boolean {
  for (const face of FACE_KEYS) {
    const stickers = getFaceStickers(state, face);
    if (stickers.length !== 9) return false;
    const first = stickers[0];
    for (let i = 1; i < stickers.length; i++) {
      if (stickers[i] !== first) return false;
    }
  }
  return true;
}

/**
 * Checks exact structural equality of two CubeStates (same cubie positions and orientations).
 */
export function cubeStatesEqual(a: CubeState, b: CubeState): boolean {
  if (a.cubies.length !== b.cubies.length) return false;
  for (let i = 0; i < a.cubies.length; i++) {
    const ca = a.cubies[i];
    const cb = b.cubies[i];
    if (ca.id !== cb.id) return false;
    if (!vecEquals(ca.pos, cb.pos)) return false;
    if (!matEquals(ca.rot, cb.rot)) return false;
  }
  return true;
}

export interface IntegrityResult {
  valid: boolean;
  reason?: string;
}

/**
 * Verifies all invariants of a 3x3x3 cube state:
 * - Exactly 26 distinct cubies matching canonical solved IDs
 * - All 26 exterior grid positions occupied exactly once (never (0,0,0))
 * - Every cubie orientation is a valid orthonormal det=+1 integer matrix
 * - Exactly 9 stickers of each of the 6 colors across the 6 exterior faces
 * - Zero stickers pointing inward
 */
export function validateCubeIntegrity(state: CubeState): IntegrityResult {
  if (state.cubies.length !== 26) {
    return { valid: false, reason: `Expected 26 cubies, got ${state.cubies.length}` };
  }

  const solved = createSolvedCube();
  const expectedIds = new Set(solved.cubies.map((c) => c.id));
  const seenIds = new Set<string>();
  const occupiedPositions = new Set<string>();

  for (const cubie of state.cubies) {
    if (!expectedIds.has(cubie.id)) {
      return { valid: false, reason: `Unknown cubie id: ${cubie.id}` };
    }
    if (seenIds.has(cubie.id)) {
      return { valid: false, reason: `Duplicate cubie id: ${cubie.id}` };
    }
    seenIds.add(cubie.id);

    const [x, y, z] = cubie.pos;
    if (x === 0 && y === 0 && z === 0) {
      return { valid: false, reason: `Cubie ${cubie.id} moved into center core (0,0,0)` };
    }
    if (
      (x !== -1 && x !== 0 && x !== 1) ||
      (y !== -1 && y !== 0 && y !== 1) ||
      (z !== -1 && z !== 0 && z !== 1)
    ) {
      return { valid: false, reason: `Cubie ${cubie.id} has invalid coordinates ${cubie.pos}` };
    }
    const posKey = vecKey(cubie.pos);
    if (occupiedPositions.has(posKey)) {
      return { valid: false, reason: `Duplicate cubie position: ${posKey}` };
    }
    occupiedPositions.add(posKey);

    if (!isValidRotationMat3(cubie.rot)) {
      return { valid: false, reason: `Cubie ${cubie.id} has invalid rotation matrix` };
    }

    // Verify no sticker points inward
    const expectedStickerCount = Object.keys(cubie.localStickers).length;
    let exteriorCount = 0;
    for (const face of FACE_KEYS) {
      const normal = FACE_NORMALS[face];
      const dot = x * normal[0] + y * normal[1] + z * normal[2];
      const color = getCubieStickerOnFace(cubie, face);
      if (dot === 1 && color) {
        exteriorCount++;
      } else if (dot !== 1 && color) {
        return { valid: false, reason: `Cubie ${cubie.id} has sticker pointing inward on ${face}` };
      }
    }
    if (exteriorCount !== expectedStickerCount) {
      return { valid: false, reason: `Cubie ${cubie.id} exterior sticker mismatch` };
    }
  }

  const colorCounts: Record<StickerColor, number> = {
    white: 0,
    yellow: 0,
    green: 0,
    blue: 0,
    red: 0,
    orange: 0,
  };

  for (const face of FACE_KEYS) {
    const stickers = getFaceStickers(state, face);
    if (stickers.length !== 9) {
      return { valid: false, reason: `Face ${face} has ${stickers.length} stickers, expected 9` };
    }
    for (const color of stickers) {
      colorCounts[color]++;
    }
  }

  for (const [color, count] of Object.entries(colorCounts)) {
    if (count !== 9) {
      return { valid: false, reason: `Color ${color} has ${count} stickers, expected 9` };
    }
  }

  return { valid: true };
}

/**
 * Generates a valid scramble sequence using legal outer-layer quarter turns,
 * avoiding immediate cancellations or redundant same-axis repetitions,
 * and guaranteeing the resulting state is not solved.
 */
export function generateScramble(
  length = 20,
  rng: () => number = Math.random,
): { moves: CubeMove[]; state: CubeState } {
  const axes: readonly Axis[] = ['x', 'y', 'z'];
  const outerLayers: readonly IntCoord[] = [-1, 1];
  const turnsOptions: readonly QuarterTurn[] = [-1, 1];

  for (let attempt = 0; attempt < 10; attempt++) {
    const moves: CubeMove[] = [];
    let lastAxis: Axis | null = null;

    for (let i = 0; i < length; i++) {
      const candidateAxes: readonly Axis[] = lastAxis
        ? axes.filter((a) => a !== lastAxis)
        : axes;
      const axis: Axis = candidateAxes[Math.floor(rng() * candidateAxes.length)];
      const layer = outerLayers[Math.floor(rng() * outerLayers.length)];
      const turns = turnsOptions[Math.floor(rng() * turnsOptions.length)];

      moves.push({ axis, layers: [layer], turns });
      lastAxis = axis;
    }

    const state = applyMoves(createSolvedCube(), moves);
    if (!isCubeSolved(state)) {
      return { moves, state };
    }
  }

  // Deterministic fallback if custom RNG produces degenerate output
  const fallbackMoves: CubeMove[] = [
    { axis: 'y', layers: [1], turns: 1 },
    { axis: 'x', layers: [1], turns: -1 },
    { axis: 'z', layers: [1], turns: -1 },
    { axis: 'y', layers: [-1], turns: -1 },
  ];
  return { moves: fallbackMoves, state: applyMoves(createSolvedCube(), fallbackMoves) };
}
