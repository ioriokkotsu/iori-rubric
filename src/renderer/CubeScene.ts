import * as THREE from 'three';
import { createAppearance } from './cubeAppearance';
import { CubeStyleId } from '../engine/cubeStyles';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  CubeMove,
  CubeState,
  getAxisIndex,
} from '../engine/cube';
import { ScreenMove } from '../engine/controls';
import {
  CubeSurfaceHit,
  QUARTER_ANGLE,
  buildLayerTrack,
  settleAngle,
  FaceTangentProjection,
  Vec2,
  getFaceTangentAxes,
  hitPointToScreenCoord,
} from '../engine/mouseControls';
import { Axis, IntCoord, IntMat3, IntVec3 } from '../engine/math';

const CUBIE_STEP = 1.0;
const HIT_BOX_HALF = 1.5;
const MAX_VISUAL_QUEUE = 8;

// Module-scope reusable scratch objects (zero GC inside animation frames or pointermove)
const _mat4 = new THREE.Matrix4();
const _quatA = new THREE.Quaternion();
const _quatB = new THREE.Quaternion();
const _axisVec = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();
const _ndc = new THREE.Vector2();
const _projA = new THREE.Vector3();
const _projB = new THREE.Vector3();
const _dragQuat = new THREE.Quaternion();
const _baseQuat = new THREE.Quaternion();
const _facePlane = new THREE.Plane();
const _zAxis = new THREE.Vector3(0, 0, 1);

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function intMat3ToQuaternion(m: IntMat3, target: THREE.Quaternion): THREE.Quaternion {
  _mat4.set(
    m[0], m[1], m[2], 0,
    m[3], m[4], m[5], 0,
    m[6], m[7], m[8], 0,
    0,    0,    0,    1,
  );
  return target.setFromRotationMatrix(_mat4);
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      size * 0.06,
      size / 2,
      size / 2,
      size * 0.48,
    );
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.62)');
    grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.25)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

type VisualTask =
  | {
      kind: 'move';
      move: CubeMove;
      stateBefore: CubeState;
      stateAfter: CubeState;
      highlightScreenMove?: ScreenMove;
    }
  | {
      kind: 'view';
      targetViewRot: IntMat3;
    };

export interface CubeSceneOptions {
  speedMs: number;
  reducedMotion: boolean;
}

export class CubeScene {
  private readonly container: HTMLElement;
  private readonly isSoftwareGl: boolean;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly resizeObserver: ResizeObserver;

  private readonly cubeRootGroup: THREE.Group;
  private readonly pivotGroup: THREE.Group;
  private appearance: ReturnType<typeof createAppearance>;
  private readonly cubieGroups = new Map<string, THREE.Group>();

  // Highlight frame for pre-turn / hover layer preview (in screen space)
  private readonly highlightRoot: THREE.Group;
  private highlightLines: THREE.LineSegments | null = null;
  private highlightFill: THREE.Mesh | null = null;
  private readonly highlightLineMat: THREE.LineBasicMaterial;
  private readonly highlightFillMat: THREE.MeshBasicMaterial;
  private previewMove: ScreenMove | null = null;

  // Dedicated highlight for Manual Mode selected starting cubie position (screen space)
  private readonly selectionRoot: THREE.Group;
  private readonly selectionLineMat: THREE.LineBasicMaterial;
  private readonly selectionFaceMat: THREE.MeshBasicMaterial;

  // Lightweight proxy box & reusable sticker hover highlight for native mouse raycasting
  private readonly hitBoxMesh: THREE.Mesh;
  private readonly pickFaces: THREE.Mesh[] = [];
  private liveTurn: { axis: Axis; angle: number } | null = null;
  private readonly hoverRoot: THREE.Group;
  private lastHoverKey: string | null = null;
  private isShiftViewPreviewing = false;

  // Shared disposable resources
  private readonly disposables: Array<{ dispose: () => void }> = [];

  // Animation & rendering loop state
  private options: CubeSceneOptions;
  private queue: VisualTask[] = [];
  private activeTask:
    | {
        kind: 'settle';
        axis: Axis;
        start: number;
        target: number;
        stateAfter: CubeState;
        elapsedMs: number;
        durationMs: number;
      }
    | {
        kind: 'move';
        move: CubeMove;
        stateAfter: CubeState;
        elapsedMs: number;
        leadInMs: number;
        turnMs: number;
        stateBefore: CubeState;
        attached: boolean;
      }
    | {
        kind: 'view';
        startQuat: THREE.Quaternion;
        targetQuat: THREE.Quaternion;
        elapsedMs: number;
        durationMs: number;
      }
    | null = null;

  private solvedPulseMs = -1;
  private lastCubeState: CubeState;
  private currentViewRot: IntMat3;

  private frameId = 0;
  private lastFrameTime = 0;
  private isLoopRunning = false;
  private renderBusy = false;
  private renderDirty = false;
  private disposed = false;
  private contextLost = false;

  private readonly onContextLost: (e: Event) => void;
  private readonly onContextRestored: () => void;

  constructor(
    container: HTMLElement,
    initialCube: CubeState,
    initialViewRot: IntMat3,
    options: CubeSceneOptions,
    style: CubeStyleId = 'original',
  ) {
    this.container = container;
    this.lastCubeState = initialCube;
    this.currentViewRot = initialViewRot;
    this.options = { ...options };
    this.isSoftwareGl = detectSoftwareWebGL();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0d0f14');

    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);

    this.camera = new THREE.PerspectiveCamera(26, width / height, 0.1, 60);
    this.updateCameraFraming(width, height);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.98;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const canvas = this.renderer.domElement;
    canvas.style.touchAction = 'none';
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.setAttribute('data-testid', 'cube-canvas');
    container.appendChild(canvas);

    // Skip the costly environment bake on software renderers. A fill light
    // substitutes for diffuse bounce while the same geometry stays in use.
    if (!this.isSoftwareGl) {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const roomEnv = new RoomEnvironment();
      const envRT = pmrem.fromScene(roomEnv, 0.04, 0.1, 100, { size: 128 });
      this.scene.environment = envRT.texture;
      this.scene.environmentIntensity = 0.55;
      roomEnv.dispose();
      pmrem.dispose();
      this.disposables.push(envRT);
    } else {
      const fill = new THREE.DirectionalLight('#e2efff', 0.38);
      fill.position.set(-4.5, -3, 8);
      this.scene.add(fill, new THREE.AmbientLight('#ffffff', 1.3));
    }

    // 3-Point Warm/Cool Studio Lighting Rig
    const hemiLight = new THREE.HemisphereLight('#c4d8f8', '#171a24', 0.95);
    this.scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#fff5e6', 2.05);
    keyLight.position.set(5.2, 8.0, 6.8);
    if (!this.isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 22;
      const d = 3.6;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#93b8ff', 0.85);
    rimLight.position.set(-5.8, 3.8, -5.5);
    this.scene.add(rimLight);

    const underFill = new THREE.DirectionalLight('#475569', 0.35);
    underFill.position.set(0, -6, 3);
    this.scene.add(underFill);

    // Soft radial contact shadow plane below the cube
    const shadowTex = createContactShadowTexture();
    const shadowGeo = new THREE.CircleGeometry(2.35, 40);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    });
    const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = -2.25;
    this.scene.add(shadowDisc);
    this.disposables.push(shadowTex, shadowGeo, shadowMat);

    // Cube hierarchy
    this.cubeRootGroup = new THREE.Group();
    this.pivotGroup = new THREE.Group();
    this.cubeRootGroup.add(this.pivotGroup);
    this.scene.add(this.cubeRootGroup);

    // Interior core so mid-turn gaps look solid dark mechanical plastic
    const coreGeo = new THREE.SphereGeometry(1.15, 20, 14);
    const coreMat = new THREE.MeshStandardMaterial({
      color: '#0b0d12',
      roughness: 0.9,
      metalness: 0.05,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    this.cubeRootGroup.add(coreMesh);
    this.disposables.push(coreGeo, coreMat);

    // Highlight slab frame (sits in screen space around cube)
    this.highlightRoot = new THREE.Group();
    this.highlightLineMat = new THREE.LineBasicMaterial({
      color: '#60a5fa',
      transparent: true,
      opacity: 0.92,
      depthTest: true,
    });
    this.highlightFillMat = new THREE.MeshBasicMaterial({
      color: '#60a5fa',
      transparent: true,
      opacity: 0.08,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.disposables.push(this.highlightLineMat, this.highlightFillMat);
    this.scene.add(this.highlightRoot);

    // Manual Mode selected starting cubie highlight (reusable geometry, zero per-selection GC)
    this.selectionRoot = new THREE.Group();
    this.selectionRoot.visible = false;
    this.selectionLineMat = new THREE.LineBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 1,
    });
    this.selectionFaceMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const selBoxGeo = new THREE.BoxGeometry(1.08, 1.08, 1.08);
    const selEdgesGeo = new THREE.EdgesGeometry(selBoxGeo);
    const selLines = new THREE.LineSegments(selEdgesGeo, this.selectionLineMat);

    // Crisp visible perimeter frame right over the front sticker face (consistent thickness on all GPUs)
    const selFrontPlateGeo = new THREE.PlaneGeometry(0.92, 0.92);
    const selFrontPlate = new THREE.Mesh(selFrontPlateGeo, this.selectionFaceMat);
    selFrontPlate.position.z = 0.542;

    const frameBarMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.95,
    });
    const hBarGeo = new THREE.BoxGeometry(1.04, 0.055, 0.03);
    const vBarGeo = new THREE.BoxGeometry(0.055, 0.96, 0.03);
    const topBar = new THREE.Mesh(hBarGeo, frameBarMat);
    topBar.position.set(0, 0.495, 0.546);
    const botBar = new THREE.Mesh(hBarGeo, frameBarMat);
    botBar.position.set(0, -0.495, 0.546);
    const leftBar = new THREE.Mesh(vBarGeo, frameBarMat);
    leftBar.position.set(-0.495, 0, 0.546);
    const rightBar = new THREE.Mesh(vBarGeo, frameBarMat);
    rightBar.position.set(0.495, 0, 0.546);
    this.selectionRoot.userData.frameBarMat = frameBarMat;

    this.selectionRoot.add(selLines, selFrontPlate, topBar, botBar, leftBar, rightBar);
    this.scene.add(this.selectionRoot);
    this.disposables.push(
      this.selectionLineMat,
      this.selectionFaceMat,
      frameBarMat,
      selBoxGeo,
      selEdgesGeo,
      selFrontPlateGeo,
      hBarGeo,
      vBarGeo,
    );

    // Lightweight invisible axis-aligned proxy box for fast raycasting on all 6 visible faces
    const hitBoxGeo = new THREE.BoxGeometry(HIT_BOX_HALF * 2, HIT_BOX_HALF * 2, HIT_BOX_HALF * 2);
    const hitBoxMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
      colorWrite: false,
    });
    this.hitBoxMesh = new THREE.Mesh(hitBoxGeo, hitBoxMat);
    this.scene.add(this.hitBoxMesh);

    // Reusable subtle mouse-hover sticker highlight (oriented dynamically to the hovered face normal)
    this.hoverRoot = new THREE.Group();
    this.hoverRoot.visible = false;
    const hoverPlateGeo = new THREE.PlaneGeometry(0.84, 0.84);
    const hoverPlateMat = new THREE.MeshBasicMaterial({
      color: '#e2ecff',
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const hoverRingSourceGeo = new THREE.PlaneGeometry(0.88, 0.88);
    const hoverRingGeo = new THREE.EdgesGeometry(hoverRingSourceGeo);
    hoverRingSourceGeo.dispose();
    const hoverRingMat = new THREE.LineBasicMaterial({
      color: '#cbdcf8',
      transparent: true,
      opacity: 0.72,
    });
    const hoverPlate = new THREE.Mesh(hoverPlateGeo, hoverPlateMat);
    const hoverRing = new THREE.LineSegments(hoverRingGeo, hoverRingMat);
    hoverRing.position.z = 0.004;
    this.hoverRoot.add(hoverPlate, hoverRing);
    this.scene.add(this.hoverRoot);

    this.disposables.push(
      hitBoxGeo,
      hitBoxMat,
      hoverPlateGeo,
      hoverPlateMat,
      hoverRingGeo,
      hoverRingMat,
    );

    this.appearance = createAppearance(style, this.isSoftwareGl);
    this.buildCubies(initialCube);
    this.applyImmediateState(initialCube, initialViewRot);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Handle WebGL context loss gracefully
    this.onContextLost = (e: Event) => {
      e.preventDefault();
      this.contextLost = true;
      this.stopLoop();
    };
    this.onContextRestored = () => {
      this.contextLost = false;
      this.syncImmediate(this.lastCubeState, this.currentViewRot);
    };
    canvas.addEventListener('webglcontextlost', this.onContextLost);
    canvas.addEventListener('webglcontextrestored', this.onContextRestored);

    this.resizeObserver = new ResizeObserver((entries) => {
      if (this.disposed) return;
      for (const entry of entries) {
        const w = Math.max(Math.floor(entry.contentRect.width), 1);
        const h = Math.max(Math.floor(entry.contentRect.height), 1);
        this.renderer.setSize(w, h, false);
        this.updateCameraFraming(w, h);
        this.requestSingleRender();
      }
    });
    this.resizeObserver.observe(container);

    this.requestSingleRender();
  }

  private updateCameraFraming(width: number, height: number): void {
    const aspect = width / height;
    this.camera.aspect = aspect;

    // Direction vector for refined 3/4 isometric-front framing (Front dominant, Top & Right clearly legible)
    const dirX = 0.46;
    const dirY = 0.41;
    const dirZ = 0.82;
    const dirLen = Math.hypot(dirX, dirY, dirZ);
    const nx = dirX / dirLen;
    const ny = dirY / dirLen;
    const nz = dirZ / dirLen;

    const halfFovRad = THREE.MathUtils.degToRad(this.camera.fov * 0.5);
    const tanHalfFov = Math.tan(halfFovRad);

    // The host occupies only the space between the HUD and controls.
    // Reserve room for the longest diagonal traveled by a turning layer.
    const dist = Math.max(2.62, 2.63 / aspect) / tanHalfFov;
    this.camera.position.set(nx * dist, ny * dist, nz * dist);
    this.camera.lookAt(0, 0, 0);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
  }

  private buildCubies(cube: CubeState): void {
    this.pickFaces.length = 0;
    for (const cubie of cube.cubies) {
      let group = this.cubieGroups.get(cubie.id);
      if (!group) {
        group = new THREE.Group();
        group.name = `cubie_${cubie.id}`;
        this.cubieGroups.set(cubie.id, group);
        this.cubeRootGroup.add(group);
      }
      this.appearance.build(group, cubie, this.pickFaces, !this.isSoftwareGl);
    }
  }

  public setStyle(style: CubeStyleId): void {
    if (this.appearance.id === style) return;
    const previous = this.appearance;
    this.appearance = createAppearance(style, this.isSoftwareGl);
    this.buildCubies(this.lastCubeState);
    previous.dispose();
    this.requestSingleRender();
  }

  private applyImmediateState(cube: CubeState, viewRot: IntMat3): void {
    this.applyCubieTransformsOnly(cube);
    intMat3ToQuaternion(viewRot, this.cubeRootGroup.quaternion);
    this.lastCubeState = cube;
    this.currentViewRot = viewRot;
  }

  public setOptions(options: CubeSceneOptions): void {
    this.options = { ...options };
  }

  /**
   * Immediately flushes pending animations and snaps to exact authoritative state
   * (used on Reset, Scramble, or restoring saved state).
   */
  public syncImmediate(cube: CubeState, viewRot: IntMat3): void {
    this.queue = [];
    this.activeTask = null;
    this.liveTurn = null;
    this.solvedPulseMs = -1;
    this.cubeRootGroup.position.y = 0;
    this.cubeRootGroup.scale.setScalar(1);
    this.isShiftViewPreviewing = false;
    this.clearActiveHighlightGeometry();
    this.applyImmediateState(cube, viewRot);
    if (this.previewMove) {
      this.showHighlightForMove(this.previewMove, 0.85);
    }
    this.requestSingleRender();
  }

  /** A new grab must start at the exact view and state used for picking. */
  public prepareGrab(cube: CubeState, view: IntMat3): void {
    if (this.activeTask || this.queue.length || this.liveTurn || this.isShiftViewPreviewing || this.solvedPulseMs >= 0) {
      this.syncImmediate(cube, view);
    }
    this.scene.updateMatrixWorld(true);
    this.camera.updateMatrixWorld(true);
  }

  private setPivotAngle(axis: Axis, angle: number): void {
    this.pivotGroup.rotation.set(axis === 'x' ? angle : 0, axis === 'y' ? angle : 0, axis === 'z' ? angle : 0);
  }

  private attachSlab(move: CubeMove, before: CubeState): void {
    const index = getAxisIndex(move.axis);
    for (const cubie of before.cubies) {
      if (!move.layers.includes(cubie.pos[index])) continue;
      const group = this.cubieGroups.get(cubie.id);
      if (group) this.pivotGroup.add(group);
    }
  }

  /** Only the selected pieces leave the cube root. No session writes here. */
  public previewTurn(move: CubeMove, radians: number): void {
    if (!this.liveTurn) {
      this.clearActiveHighlightGeometry();
      this.attachSlab(move, this.lastCubeState);
      this.liveTurn = { axis: move.axis, angle: 0 };
    }
    this.liveTurn.angle = move.turns * radians;
    this.setPivotAngle(this.liveTurn.axis, this.liveTurn.angle);
    this.requestSingleRender();
  }

  public zeroTurnPreview(): void {
    if (!this.liveTurn) return;
    this.liveTurn.angle = 0;
    this.setPivotAngle(this.liveTurn.axis, 0);
    this.requestSingleRender();
  }

  /** Continue from the hand's last angle. Omitting the result returns to zero. */
  public finishTurn(result?: { move: CubeMove; state: CubeState }): void {
    const live = this.liveTurn;
    if (!live) return;
    this.liveTurn = null;
    const target = result ? result.move.turns * QUARTER_ANGLE : 0;
    const remaining = Math.abs(target - live.angle);
    if (result) this.lastCubeState = result.state;
    if (this.options.reducedMotion || remaining < 0.001) {
      this.applyCubieTransformsOnly(this.lastCubeState);
      this.requestSingleRender();
      return;
    }
    this.activeTask = {
      kind: 'settle', axis: live.axis, start: live.angle, target,
      stateAfter: this.lastCubeState, elapsedMs: 0,
      durationMs: Math.max(75, this.options.speedMs * Math.sqrt(remaining / QUARTER_ANGLE)),
    };
    this.ensureLoopRunning();
  }

  public enqueueMove(
    move: CubeMove,
    stateBefore: CubeState,
    stateAfter: CubeState,
    highlightScreenMove?: ScreenMove,
  ): void {
    this.lastCubeState = stateAfter;

    if (this.options.reducedMotion) {
      // Brief crisp slab highlight then instant snap
      this.queue = [];
      this.activeTask = null;
      this.applyImmediateState(stateAfter, this.currentViewRot);
      if (highlightScreenMove) {
        this.showHighlightForMove(highlightScreenMove, 0.85);
        window.setTimeout(() => {
          if (!this.disposed && !this.previewMove) {
            this.clearActiveHighlightGeometry();
            this.requestSingleRender();
          }
        }, 120);
      }
      this.requestSingleRender();
      return;
    }

    // If queue grows too deep during extreme key-mashing, compact older tasks safely
    if (this.queue.length >= MAX_VISUAL_QUEUE) {
      const latestView = this.currentViewRot;
      this.queue = [];
      this.activeTask = null;
      this.applyImmediateState(stateBefore, latestView);
    }

    this.queue.push({
      kind: 'move',
      move,
      stateBefore,
      stateAfter,
      highlightScreenMove,
    });
    this.ensureLoopRunning();
  }

  public enqueueViewTurn(targetViewRot: IntMat3): void {
    this.currentViewRot = targetViewRot;

    if (this.options.reducedMotion) {
      this.queue = [];
      this.activeTask = null;
      this.applyImmediateState(this.lastCubeState, targetViewRot);
      this.requestSingleRender();
      return;
    }

    if (this.queue.length >= MAX_VISUAL_QUEUE) {
      this.queue = [];
      this.activeTask = null;
      this.applyImmediateState(this.lastCubeState, targetViewRot);
      this.requestSingleRender();
      return;
    }

    this.queue.push({
      kind: 'view',
      targetViewRot,
    });
    this.ensureLoopRunning();
  }

  public setPreviewHighlight(screenMove: ScreenMove | null): void {
    this.previewMove = screenMove;
    if (this.activeTask || this.liveTurn) return; // Don't clobber active move highlight
    if (screenMove) {
      this.showHighlightForMove(screenMove, 0.85);
    } else {
      this.clearActiveHighlightGeometry();
    }
    this.requestSingleRender();
  }

  public setSelectedPositionHighlight(coord: IntVec3 | null, isWide: boolean): void {
    if (!coord) {
      if (this.selectionRoot.visible) {
        this.selectionRoot.visible = false;
        this.renderDirty = true;
        this.requestSingleRender();
      }
      return;
    }

    const accent = isWide ? '#fbbf24' : '#38bdf8';
    this.selectionLineMat.color.set(accent);
    this.selectionFaceMat.color.set(accent);
    const frameBarMat = this.selectionRoot.userData.frameBarMat as THREE.MeshBasicMaterial | undefined;
    if (frameBarMat) {
      frameBarMat.color.set(accent);
    }
    this.selectionRoot.position.set(
      coord[0] * CUBIE_STEP,
      coord[1] * CUBIE_STEP,
      coord[2] * CUBIE_STEP,
    );
    this.selectionRoot.visible = true;
    this.renderDirty = true;
    this.requestSingleRender();
  }

  public getCanvasElement(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  private setPointerRay(clientX: number, clientY: number): boolean {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;

    _ndc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );

    _raycaster.setFromCamera(_ndc, this.camera);
    return true;
  }

  public raycastCubeSurface(clientX: number, clientY: number, precise = false): CubeSurfaceHit | null {
    if (!this.setPointerRay(clientX, clientY)) return null;
    const hits = _raycaster.intersectObject(this.hitBoxMesh, false);
    const hit = hits[0];
    if (!hit || !hit.face) return null;

    // Prefer the actual colored surface. On a seam use the closest cell on
    // the visible proxy face, never a piece glimpsed through the opening.
    const candidate = precise ? _raycaster.intersectObjects(this.pickFaces, false)[0] : null;
    const cap = candidate && candidate.distance - hit.distance < 0.2 ? candidate : null;
    const n = cap ? _projB.copy(_zAxis).transformDirection(cap.object.matrixWorld) : hit.face.normal;
    const faceNormal: IntVec3 = [
      (Math.abs(n.x) > 0.5 ? (n.x > 0 ? 1 : -1) : 0) as IntCoord,
      (Math.abs(n.y) > 0.5 ? (n.y > 0 ? 1 : -1) : 0) as IntCoord,
      (Math.abs(n.z) > 0.5 ? (n.z > 0 ? 1 : -1) : 0) as IntCoord,
    ];
    const pt = cap?.point ?? hit.point;
    const center = cap ? cap.object.parent!.getWorldPosition(_projA) : pt;
    const screenCoord = hitPointToScreenCoord([center.x, center.y, center.z], faceNormal, HIT_BOX_HALF);

    return {
      faceNormal,
      screenCoord,
      hitPoint: [pt.x, pt.y, pt.z],
    };
  }

  private projectWorldPointToClient(x: number, y: number, z: number): Vec2 {
    const rect = this.renderer.domElement.getBoundingClientRect();
    _projA.set(x, y, z).project(this.camera);
    return {
      x: rect.left + (_projA.x * 0.5 + 0.5) * rect.width,
      y: rect.top + (-_projA.y * 0.5 + 0.5) * rect.height,
    };
  }

  public projectFaceTangents(hit: CubeSurfaceHit): FaceTangentProjection {
    const { uAxis3D, vAxis3D } = getFaceTangentAxes(hit.faceNormal);
    const [px, py, pz] = hit.hitPoint;
    const p0 = this.projectWorldPointToClient(px, py, pz);
    const pu = this.projectWorldPointToClient(px + uAxis3D[0] * 0.6, py + uAxis3D[1] * 0.6, pz + uAxis3D[2] * 0.6);
    const pv = this.projectWorldPointToClient(px + vAxis3D[0] * 0.6, py + vAxis3D[1] * 0.6, pz + vAxis3D[2] * 0.6);
    return {
      uAxis3D,
      vAxis3D,
      uScreen2D: { x: pu.x - p0.x, y: pu.y - p0.y },
      vScreen2D: { x: pv.x - p0.x, y: pv.y - p0.y },
    };
  }

  public layerTrack(hit: CubeSurfaceHit, intent: Parameters<typeof buildLayerTrack>[0]) {
    const axis = intent.move.axis;
    _axisVec.set(axis === 'x' ? 1 : 0, axis === 'y' ? 1 : 0, axis === 'z' ? 1 : 0);
    const rect = this.renderer.domElement.getBoundingClientRect();
    const pixelsPerUnit = rect.height / (2 * Math.tan(this.camera.fov * Math.PI / 360) * this.camera.position.length());
    return buildLayerTrack(intent, angle => {
      _projA.set(...hit.hitPoint).applyAxisAngle(_axisVec, angle).project(this.camera);
      return { x: _projA.x * rect.width / 2, y: -_projA.y * rect.height / 2 };
    }, pixelsPerUnit);
  }

  /** Deproject the pointer onto the face plane before measuring the sweep. */
  public faceAngle(hit: CubeSurfaceHit, x: number, y: number): number | null {
    if (!this.setPointerRay(x, y)) return null;
    const normal = _axisVec.set(...hit.faceNormal);
    const depth = _projA.set(...hit.hitPoint).dot(normal);
    const plane = _facePlane.set(normal, -depth);
    const point = _raycaster.ray.intersectPlane(plane, _projB);
    if (!point || Math.abs(_raycaster.ray.direction.dot(normal)) < 0.025) return null;
    point.addScaledVector(normal, -depth);
    if (point.lengthSq() < 0.035) return null;
    if (normal.x) return -normal.x * Math.atan2(point.z, point.y);
    if (normal.y) return -normal.y * Math.atan2(point.x, point.z);
    return -normal.z * Math.atan2(point.y, point.x);
  }

  public setHoverStickerHighlight(hit: CubeSurfaceHit | null): void {
    if (!hit) {
      if (this.hoverRoot.visible) {
        this.hoverRoot.visible = false;
        this.lastHoverKey = null;
        this.renderDirty = true;
        this.requestSingleRender();
      }
      return;
    }

    const key = `${hit.faceNormal.join(',')}|${hit.screenCoord.join(',')}`;
    if (this.lastHoverKey === key && this.hoverRoot.visible) {
      return;
    }
    this.lastHoverKey = key;

    const [nx, ny, nz] = hit.faceNormal;
    const [cx, cy, cz] = hit.screenCoord;
    const surfaceOffset = 0.508;

    this.hoverRoot.position.set(
      cx * CUBIE_STEP + nx * surfaceOffset,
      cy * CUBIE_STEP + ny * surfaceOffset,
      cz * CUBIE_STEP + nz * surfaceOffset,
    );
    _projB.set(nx, ny, nz);
    this.hoverRoot.quaternion.setFromUnitVectors(_zAxis, _projB);
    this.hoverRoot.visible = true;
    this.renderDirty = true;
    this.requestSingleRender();
  }

  /**
   * Applies a live whole-cube visual rotation offset during Shift + left-drag without
   * mutating authoritative puzzle state or viewRot. Pass axis = null to snap back cleanly.
   */
  public setShiftViewDragPreview(axis: Axis | null, angleRad: number): void {
    if (!axis) {
      if (this.isShiftViewPreviewing) {
        this.isShiftViewPreviewing = false;
        this.enqueueViewTurn(this.currentViewRot);
      }
      return;
    }

    if ((this.activeTask && this.activeTask.kind !== 'settle') || this.queue.length > 0) return;

    this.isShiftViewPreviewing = true;
    intMat3ToQuaternion(this.currentViewRot, _baseQuat);
    _axisVec.set(axis === 'x' ? 1 : 0, axis === 'y' ? 1 : 0, axis === 'z' ? 1 : 0);
    _dragQuat.setFromAxisAngle(_axisVec, angleRad);
    this.cubeRootGroup.quaternion.multiplyQuaternions(_dragQuat, _baseQuat);
    this.renderDirty = true;
    this.requestSingleRender();
  }

  public clearShiftViewDragFlag(): void {
    this.isShiftViewPreviewing = false;
  }

  public triggerSolvedPulse(): void {
    if (this.options.reducedMotion) return;
    this.solvedPulseMs = 0;
    this.ensureLoopRunning();
  }

  private clearActiveHighlightGeometry(): void {
    if (this.highlightLines) {
      this.highlightRoot.remove(this.highlightLines);
      this.highlightLines.geometry.dispose();
      this.highlightLines = null;
    }
    if (this.highlightFill) {
      this.highlightRoot.remove(this.highlightFill);
      this.highlightFill.geometry.dispose();
      this.highlightFill = null;
    }
  }

  private showHighlightForMove(screenMove: ScreenMove, intensity: number): void {
    this.clearActiveHighlightGeometry();

    const span = screenMove.layers.length === 2 ? 2.04 : 1.04;
    const centerCoord =
      screenMove.layers.reduce<number>((sum, l) => sum + l, 0) / screenMove.layers.length;
    const full = 3.12;

    let sx = full;
    let sy = full;
    let sz = full;
    let cx = 0;
    let cy = 0;
    let cz = 0;

    if (screenMove.axis === 'x') {
      sx = span;
      cx = centerCoord * CUBIE_STEP;
    } else if (screenMove.axis === 'y') {
      sy = span;
      cy = centerCoord * CUBIE_STEP;
    } else {
      sz = span;
      cz = centerCoord * CUBIE_STEP;
    }

    const accentHex = screenMove.isWide ? '#f59e0b' : '#60a5fa';
    this.highlightLineMat.color.set(accentHex);
    this.highlightLineMat.opacity = Math.max(0, Math.min(1, intensity));
    this.highlightFillMat.color.set(accentHex);
    this.highlightFillMat.opacity = Math.max(0, Math.min(0.14, intensity * 0.11));

    const boxGeo = new THREE.BoxGeometry(sx, sy, sz);
    const edgesGeo = new THREE.EdgesGeometry(boxGeo);

    this.highlightLines = new THREE.LineSegments(edgesGeo, this.highlightLineMat);
    this.highlightLines.position.set(cx, cy, cz);
    this.highlightRoot.add(this.highlightLines);

    this.highlightFill = new THREE.Mesh(boxGeo, this.highlightFillMat);
    this.highlightFill.position.set(cx, cy, cz);
    this.highlightRoot.add(this.highlightFill);
  }

  private startNextTaskIfIdle(): void {
    if (this.activeTask || this.queue.length === 0) return;

    const next = this.queue.shift()!;
    const catchup = 1 / (1 + this.queue.length * 0.42);

    if (next.kind === 'move') {
      // Ensure cubies sit at exact stateBefore before pivoting
      this.applyCubieTransformsOnly(next.stateBefore);

      const leadInMs = this.queue.length === 0 ? 32 : 10;
      const turnMs = Math.max(65, this.options.speedMs * catchup);

      if (next.highlightScreenMove) {
        this.showHighlightForMove(next.highlightScreenMove, 0.95);
      }

      this.activeTask = {
        kind: 'move',
        move: next.move,
        stateAfter: next.stateAfter,
        elapsedMs: 0,
        leadInMs,
        turnMs,
        stateBefore: next.stateBefore,
        attached: false,
      };
    } else {
      const startQuat = this.cubeRootGroup.quaternion.clone();
      const targetQuat = intMat3ToQuaternion(next.targetViewRot, new THREE.Quaternion());
      const durationMs = Math.max(85, this.options.speedMs * 1.05 * catchup);

      this.clearActiveHighlightGeometry();
      this.activeTask = {
        kind: 'view',
        startQuat,
        targetQuat,
        elapsedMs: 0,
        durationMs,
      };
    }
  }

  private applyCubieTransformsOnly(cube: CubeState): void {
    while (this.pivotGroup.children.length > 0) {
      const child = this.pivotGroup.children[0];
      this.pivotGroup.remove(child);
      this.cubeRootGroup.add(child);
    }
    this.pivotGroup.rotation.set(0, 0, 0);

    for (const cubie of cube.cubies) {
      const group = this.cubieGroups.get(cubie.id);
      if (!group) continue;
      group.position.set(
        cubie.pos[0] * CUBIE_STEP,
        cubie.pos[1] * CUBIE_STEP,
        cubie.pos[2] * CUBIE_STEP,
      );
      intMat3ToQuaternion(cubie.rot, group.quaternion);
    }
  }

  private stepSimulation(dtMs: number): boolean {
    let needsMoreFrames = false;

    this.startNextTaskIfIdle();

    if (this.activeTask) {
      needsMoreFrames = true;
      const task = this.activeTask;
      task.elapsedMs += dtMs;

      if (task.kind === 'settle') {
        const t = Math.min(1, task.elapsedMs / task.durationMs);
        this.setPivotAngle(task.axis, settleAngle(task.start, task.target, t));
        if (t >= 1) {
          this.applyCubieTransformsOnly(task.stateAfter);
          this.activeTask = null;
          if (!this.queue.length && this.previewMove) this.showHighlightForMove(this.previewMove, 0.85);
        }
      } else if (task.kind === 'move') {
        if (task.elapsedMs < task.leadInMs) {
          // Pre-turn layer highlight telegraph
          return true;
        }

        if (!task.attached) {
          this.pivotGroup.rotation.set(0, 0, 0);
          this.attachSlab(task.move, task.stateBefore);
          task.attached = true;
        }

        const rawT = Math.min(1, (task.elapsedMs - task.leadInMs) / task.turnMs);
        const angle = settleAngle(0, task.move.turns * QUARTER_ANGLE, rawT);
        this.setPivotAngle(task.move.axis, angle);

        // Fade out layer highlight smoothly as turn progresses
        if (this.highlightLines) {
          const fade = Math.max(0, 1 - rawT * 1.45);
          this.highlightLineMat.opacity = fade * 0.9;
          this.highlightFillMat.opacity = fade * 0.1;
        }

        if (rawT >= 1) {
          // Snap strictly to authoritative discrete integer state
          this.applyCubieTransformsOnly(task.stateAfter);
          this.activeTask = null;
          if (this.queue.length === 0) {
            if (this.previewMove) {
              this.showHighlightForMove(this.previewMove, 0.85);
            } else {
              this.clearActiveHighlightGeometry();
            }
          } else {
            this.startNextTaskIfIdle();
          }
        }
      } else {
        const rawT = Math.min(1, task.elapsedMs / task.durationMs);
        const eased = 1 - Math.pow(1 - rawT, 3);
        _quatA.copy(task.startQuat);
        _quatB.copy(task.targetQuat);
        this.cubeRootGroup.quaternion.slerpQuaternions(_quatA, _quatB, eased);

        if (rawT >= 1) {
          this.cubeRootGroup.quaternion.copy(task.targetQuat);
          this.activeTask = null;
          if (this.queue.length === 0 && this.previewMove) {
            this.showHighlightForMove(this.previewMove, 0.85);
          } else {
            this.startNextTaskIfIdle();
          }
        }
      }
    }

    // Subtle celebration lift/scale pulse on solve
    if (this.solvedPulseMs >= 0) {
      needsMoreFrames = true;
      this.solvedPulseMs += dtMs;
      const total = 650;
      const p = Math.min(1, this.solvedPulseMs / total);
      const lift = Math.sin(p * Math.PI) * 0.16;
      const scale = 1 + Math.sin(p * Math.PI) * 0.035;
      this.cubeRootGroup.position.y = lift;
      this.cubeRootGroup.scale.setScalar(scale);
      if (p >= 1) {
        this.solvedPulseMs = -1;
        this.cubeRootGroup.position.y = 0;
        this.cubeRootGroup.scale.setScalar(1);
      }
    }

    return needsMoreFrames || this.queue.length > 0;
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (status === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 65);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 65);
    }
  }

  private requestSingleRender(): void {
    if (this.disposed || this.isLoopRunning || this.contextLost) return;
    if (this.renderBusy) {
      this.renderDirty = true;
      return;
    }
    this.renderBusy = true;
    this.frameId = requestAnimationFrame(() => {
      if (this.disposed) return;
      this.renderDirty = false;
      this.renderer.render(this.scene, this.camera);
      const done = () => {
        this.renderBusy = false;
        if (this.renderDirty && !this.disposed && !this.isLoopRunning) {
          this.requestSingleRender();
        }
      };
      if (this.isSoftwareGl) this.afterDraw(done);
      else done();
    });
  }

  private ensureLoopRunning(): void {
    if (this.disposed || this.isLoopRunning || this.contextLost) return;
    this.isLoopRunning = true;
    this.lastFrameTime = performance.now();

    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      // Clamp dt to 60ms max so tab switches never jump awkwardly
      const dtMs = Math.min(Math.max(now - this.lastFrameTime, 1), 60);
      this.lastFrameTime = now;

      const keepRunning = this.stepSimulation(dtMs);
      this.renderer.render(this.scene, this.camera);

      if (keepRunning) {
        if (this.isSoftwareGl) {
          this.afterDraw(tick);
        } else {
          this.frameId = requestAnimationFrame(tick);
        }
      } else {
        this.isLoopRunning = false;
        this.renderBusy = false;
        if (this.renderDirty && !this.disposed) {
          this.requestSingleRender();
        }
      }
    };

    this.frameId = requestAnimationFrame(tick);
  }

  private stopLoop(): void {
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.isLoopRunning = false;
    this.renderBusy = false;
  }

  public dispose(): void {
    this.disposed = true;
    this.stopLoop();
    this.resizeObserver.disconnect();
    this.clearActiveHighlightGeometry();

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('webglcontextlost', this.onContextLost);
    canvas.removeEventListener('webglcontextrestored', this.onContextRestored);

    for (const d of this.disposables) {
      d.dispose();
    }
    this.appearance.dispose();
    this.renderer.dispose();
    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
