import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { CubieState, FACE_KEYS, FACE_NORMALS, StickerColor } from '../engine/cube';
import { CubeStyle, CubeStyleId, STYLES } from '../engine/cubeStyles';

const STICKER_SIZE = 0.77;
const STICKER_RADIUS = 0.11;
const STICKER_DEPTH = 0.022;

function createRoundedStickerGeometry(): THREE.ExtrudeGeometry {
  const half = STICKER_SIZE / 2;
  const r = STICKER_RADIUS;
  const shape = new THREE.Shape();

  shape.moveTo(-half + r, -half);
  shape.lineTo(half - r, -half);
  shape.quadraticCurveTo(half, -half, half, -half + r);
  shape.lineTo(half, half - r);
  shape.quadraticCurveTo(half, half, half - r, half);
  shape.lineTo(-half + r, half);
  shape.quadraticCurveTo(-half, half, -half, half - r);
  shape.lineTo(-half, -half + r);
  shape.quadraticCurveTo(-half, -half, -half + r, -half);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: STICKER_DEPTH,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 2,
    curveSegments: 6,
  });
  geo.center();
  return geo;
}

type Profile = 'center' | 'edge' | 'corner';

/**
 * A cap is built outward along local Z. The outer side of an edge is +Y,
 * and the outer sides of a corner are +X and +Y. Each shell gets a shallow
 * crown, a rolled lip, and tapered walls that meet its neighboring colors.
 * Rotate the three shared profiles into place on each solved piece.
 */
export function createCapGeometry(style: CubeStyle, profile: Profile): THREE.BufferGeometry {
  const half = (1 - style.gap) / 2;
  const radii = profile === 'center'
    ? Array<number>(4).fill(style.centerRadius)
    : profile === 'edge'
    ? [style.edgeRadius, style.outerRadius, style.outerRadius, style.edgeRadius]
    : [style.outerRadius, style.outerRadius, style.outerRadius, style.innerRadius];
  const segments = 7;
  const count = 4 * (segments + 1);
  const vertices: number[] = [0, 0, half];
  const normals: number[] = [0, 0, 1];
  const indices: number[] = [];
  // Bake the reduction in ambient light along recessed edges into shared
  // vertices. This also gives software WebGL legible seams without shadows.
  const shades: number[] = [1, 1, 1];
  const occlusion = [0.98, 0.94, 0.82, 0.62, 0.42, 0.27];
  const bevel = style.bevel;
  const crown = bevel * 0.21;
  const normal = new THREE.Vector3();
  for (let ring = 0; ring <= 5; ring++) {
    const phi = Math.min(ring, 4) * Math.PI / 8;
    const inset = bevel * (1 - Math.sin(phi));
    const z = half - (ring === 5 ? style.shoulder : crown + bevel * (1 - Math.cos(phi)));
    for (let k = 0; k < 4; k++) {
      const radius = radii[k];
      const cx = (k < 2 ? 1 : -1) * (half - radius);
      const cy = (k === 1 || k === 2 ? 1 : -1) * (half - radius);
      for (let j = 0; j <= segments; j++) {
        const theta = (k - 1 + j / segments) * Math.PI / 2;
        const dx = Math.cos(theta);
        const dy = Math.sin(theta);
        const r = Math.max(0.002, radius - inset);
        let x = cx + r * dx;
        let y = cy + r * dy;
        // Miter each shared exterior border to keep the two caps flush.
        if (profile === 'corner') x = Math.min(x, z);
        if (profile !== 'center') y = Math.min(y, z);
        vertices.push(x, y, z);
        const light = occlusion[ring];
        shades.push(light, light, light);
        const slope = Math.sin(phi);
        normal.set(dx * slope + x * 0.09, dy * slope + y * 0.09, Math.cos(phi)).normalize();
        normals.push(normal.x, normal.y, normal.z);
        const i = k * (segments + 1) + j;
        const a = 1 + ring * count + i;
        const b = 1 + ring * count + ((i + 1) % count);
        if (ring === 0) indices.push(0, a, b);
        else indices.push(a - count, a, b, a - count, b, b - count);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(shades, 3));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  return geometry;
}

/** A shared procedural recess and small metal insert on exposed inner walls. */
function innerTexture(style: CubeStyle): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = style.inner;
  ctx.fillRect(0, 0, 128, 128);
  for (const [radius, color] of [[24, '#00000033'], [22, '#ffffff26'], [20, style.inner],
    [16, '#00000099'], [13, style.accent], [9, '#303741'], [7, '#c8cdd7'], [4, '#8d949d']] as const) {
    ctx.beginPath();
    ctx.arc(64, 64, radius, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** One kit is active at a time. No renderer, camera or session is recreated. */
export function createAppearance(id: CubeStyleId, software = false) {
  const style = STYLES[id];
  const original = id === 'original';
  const bodySize = original ? 1 - style.gap : 0.916;
  const body = new RoundedBoxGeometry(bodySize, bodySize, bodySize, 2, original ? style.outerRadius : 0.205);
  const map = original || id === 'meilong' ? null : innerTexture(style);
  const bodyOptions = { color: map ? '#ffffff' : style.inner, map };
  const plastic = software
    ? new THREE.MeshPhongMaterial({ ...bodyOptions, shininess: 18, specular: '#242838', emissive: '#171b24' })
    : new THREE.MeshStandardMaterial({ ...bodyOptions, roughness: original ? 0.72 : 0.55, metalness: 0.04 });
  const sticker = original ? createRoundedStickerGeometry() : null;
  const profiles = {
    center: sticker ?? createCapGeometry(style, 'center'),
    corner: sticker ?? createCapGeometry(style, 'corner'),
    edge: sticker ?? createCapGeometry(style, 'edge'),
  };
  const colors = new Map<StickerColor, THREE.Material>();
  for (const key of Object.keys(style.color) as StickerColor[]) {
    const face = { vertexColors: !original, color: style.color[key] };
    const material = software
      ? new THREE.MeshPhongMaterial({
          ...face, emissive: '#252632', shininess: 12 + 105 * (1 - style.roughness),
          specular: new THREE.Color().setScalar(0.025 + 0.12 * style.coat),
        })
      : new THREE.MeshPhysicalMaterial({
          ...face, roughness: style.roughness, metalness: original ? 0.02 : 0,
          clearcoat: style.coat, clearcoatRoughness: original ? 0.18 : style.roughness * 0.65,
        });
    colors.set(key, material);
  }

  return {
    id,
    build(group: THREE.Group, piece: CubieState, pickFaces: THREE.Mesh[], shadows: boolean) {
      group.clear();
      const housing = new THREE.Mesh(body, plastic);
      housing.castShadow = housing.receiveShadow = shadows;
      group.add(housing);
      const faceCount = Object.keys(piece.localStickers).length;
      const profile = faceCount === 3 ? 'corner' : faceCount === 2 ? 'edge' : 'center';
      for (const face of FACE_KEYS) {
        const color = piece.localStickers[face];
        if (!color) continue;
        const cap = new THREE.Mesh(profiles[profile], colors.get(color));
        const outward = new THREE.Vector3(...FACE_NORMALS[face]);
        cap.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), outward);
        if (original) {
          cap.position.copy(outward).multiplyScalar(bodySize / 2 + 0.002);
        } else if (profile !== 'center') {
          const local = new THREE.Vector3(...piece.homePos).applyQuaternion(cap.quaternion.clone().invert());
          const reference = profile === 'corner' ? Math.PI / 4 : Math.PI / 2;
          cap.rotateZ(Math.atan2(local.y, local.x) - reference);
        }
        pickFaces.push(cap);
        group.add(cap);
      }
    },
    dispose() {
      for (const geometry of new Set(Object.values(profiles))) geometry.dispose();
      for (const material of colors.values()) material.dispose();
      body.dispose();
      plastic.dispose();
      map?.dispose();
    },
  };
}
