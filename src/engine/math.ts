export type Axis = 'x' | 'y' | 'z';
export type IntCoord = -1 | 0 | 1;
export type IntVec3 = readonly [IntCoord, IntCoord, IntCoord];
export type QuarterTurn = 1 | -1;

/**
 * Exact 3x3 integer rotation matrix in row-major order.
 * Elements are strictly in {-1, 0, 1}, orthonormal, with determinant +1.
 */
export type IntMat3 = readonly [
  IntCoord, IntCoord, IntCoord,
  IntCoord, IntCoord, IntCoord,
  IntCoord, IntCoord, IntCoord,
];

export const IDENTITY_MAT3: IntMat3 = [
  1, 0, 0,
  0, 1, 0,
  0, 0, 1,
];

function toIntCoord(n: number): IntCoord {
  if (n > 0) return 1;
  if (n < 0) return -1;
  return 0;
}

export function matMul(a: IntMat3, b: IntMat3): IntMat3 {
  return [
    toIntCoord(a[0] * b[0] + a[1] * b[3] + a[2] * b[6]),
    toIntCoord(a[0] * b[1] + a[1] * b[4] + a[2] * b[7]),
    toIntCoord(a[0] * b[2] + a[1] * b[5] + a[2] * b[8]),

    toIntCoord(a[3] * b[0] + a[4] * b[3] + a[5] * b[6]),
    toIntCoord(a[3] * b[1] + a[4] * b[4] + a[5] * b[7]),
    toIntCoord(a[3] * b[2] + a[4] * b[5] + a[5] * b[8]),

    toIntCoord(a[6] * b[0] + a[7] * b[3] + a[8] * b[6]),
    toIntCoord(a[6] * b[1] + a[7] * b[4] + a[8] * b[7]),
    toIntCoord(a[6] * b[2] + a[7] * b[5] + a[8] * b[8]),
  ];
}

export function matTranspose(m: IntMat3): IntMat3 {
  return [
    m[0], m[3], m[6],
    m[1], m[4], m[7],
    m[2], m[5], m[8],
  ];
}

export function matVecMul(m: IntMat3, v: IntVec3): IntVec3 {
  return [
    toIntCoord(m[0] * v[0] + m[1] * v[1] + m[2] * v[2]),
    toIntCoord(m[3] * v[0] + m[4] * v[1] + m[5] * v[2]),
    toIntCoord(m[6] * v[0] + m[7] * v[1] + m[8] * v[2]),
  ];
}

/**
 * Exact 90-degree right-handed rotation matrix around a cardinal axis.
 * turns = +1 means +90 deg (+pi/2); turns = -1 means -90 deg (-pi/2).
 */
export function makeAxisRotation90(axis: Axis, turns: QuarterTurn): IntMat3 {
  const s: IntCoord = turns === 1 ? 1 : -1;
  const ns: IntCoord = turns === 1 ? -1 : 1;

  if (axis === 'x') {
    // (x, y, z) -> (x, -s*z, s*y)
    return [
      1, 0, 0,
      0, 0, ns,
      0, s, 0,
    ];
  }
  if (axis === 'y') {
    // (x, y, z) -> (s*z, y, -s*x)
    return [
      0, 0, s,
      0, 1, 0,
      ns, 0, 0,
    ];
  }
  // axis === 'z': (x, y, z) -> (-s*y, s*x, z)
  return [
    0, ns, 0,
    s, 0, 0,
    0, 0, 1,
  ];
}

export function axisUnitVector(axis: Axis): IntVec3 {
  if (axis === 'x') return [1, 0, 0];
  if (axis === 'y') return [0, 1, 0];
  return [0, 0, 1];
}

export function decomposeSignedUnitVector(v: IntVec3): { axis: Axis; sign: 1 | -1 } {
  if (v[0] !== 0) return { axis: 'x', sign: v[0] > 0 ? 1 : -1 };
  if (v[1] !== 0) return { axis: 'y', sign: v[1] > 0 ? 1 : -1 };
  if (v[2] !== 0) return { axis: 'z', sign: v[2] > 0 ? 1 : -1 };
  throw new Error('Vector is zero; expected signed cardinal unit vector.');
}

export function matDet(m: IntMat3): number {
  return (
    m[0] * (m[4] * m[8] - m[5] * m[7]) -
    m[1] * (m[3] * m[8] - m[5] * m[6]) +
    m[2] * (m[3] * m[7] - m[4] * m[6])
  );
}

export function isValidRotationMat3(m: IntMat3): boolean {
  if (m.length !== 9) return false;
  for (const val of m) {
    if (val !== -1 && val !== 0 && val !== 1) return false;
  }
  const prod = matMul(m, matTranspose(m));
  for (let i = 0; i < 9; i++) {
    if (prod[i] !== IDENTITY_MAT3[i]) return false;
  }
  return matDet(m) === 1;
}

export function matKey(m: IntMat3): string {
  return m.join(',');
}

export function matEquals(a: IntMat3, b: IntMat3): boolean {
  for (let i = 0; i < 9; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export function vecEquals(a: IntVec3, b: IntVec3): boolean {
  return a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
}

export function vecKey(v: IntVec3): string {
  return `${v[0]},${v[1]},${v[2]}`;
}

/**
 * Generates all 24 proper cube rotation matrices in SO(3, Z) via BFS
 * using only X and Y 90-degree generators (matching the 4 arrow keys).
 */
export function generateAll24Orientations(): IntMat3[] {
  const generators: IntMat3[] = [
    makeAxisRotation90('x', 1),
    makeAxisRotation90('x', -1),
    makeAxisRotation90('y', 1),
    makeAxisRotation90('y', -1),
  ];

  const visited = new Map<string, IntMat3>();
  const queue: IntMat3[] = [IDENTITY_MAT3];
  visited.set(matKey(IDENTITY_MAT3), IDENTITY_MAT3);

  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const g of generators) {
      const next = matMul(g, current);
      const key = matKey(next);
      if (!visited.has(key)) {
        visited.set(key, next);
        queue.push(next);
      }
    }
  }

  return Array.from(visited.values());
}
