import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { STYLES, STYLE_IDS } from '../engine/cubeStyles';
import { createSolvedCube } from '../engine/cube';
import { createAppearance, createCapGeometry } from './cubeAppearance';

test('each molded profile has finite geometry, unit normals and clearance on all axes', () => {
  for (const id of STYLE_IDS.slice(1)) {
    const style = STYLES[id];
    const limit = (1 - style.gap) / 2;
    for (const profile of ['corner', 'edge', 'center'] as const) {
      const geometry = createCapGeometry(style, profile);
      const positions = geometry.getAttribute('position');
      const normals = geometry.getAttribute('normal');
      assert.equal(normals.count, positions.count);
      assert.ok(positions.count < 250);
      for (let i = 0; i < positions.count; i++) {
        const p = new THREE.Vector3().fromBufferAttribute(positions, i);
        assert.ok(p.toArray().every(n => Number.isFinite(n) && Math.abs(n) <= limit + 1e-6));
        assert.ok(Math.abs(new THREE.Vector3().fromBufferAttribute(normals, i).length() - 1) < 1e-6);
      }
      assert.ok(geometry.index!.array.every(i => i < positions.count));
      geometry.dispose();
    }
  }
});

test('a style swap reuses all 26 groups and shares geometry across 54 pickable faces', () => {
  const pieces = createSolvedCube().cubies;
  const groups = pieces.map(() => new THREE.Group());
  for (const id of ['original', 'meilong', 'original'] as const) {
    const kit = createAppearance(id);
    const faces: THREE.Mesh[] = [];
    pieces.forEach((piece, i) => kit.build(groups[i], piece, faces, false));
    assert.equal(faces.length, 54);
    assert.equal(groups.reduce((count, group) => count + group.children.length, 0), 26 + 54);
    assert.equal(new Set(faces.map(face => face.material)).size, 6);
    const geometries = new Set(faces.map(face => face.geometry));
    assert.equal(geometries.size, id === 'original' ? 1 : 3);
    let disposed = 0;
    for (const geometry of geometries) geometry.addEventListener('dispose', () => disposed++);
    kit.dispose();
    assert.equal(disposed, geometries.size);
  }
});
