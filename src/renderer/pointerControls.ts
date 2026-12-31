import type { DragIndicatorState } from '../components/DragIndicator';
import { projectScreenMoveToCube, ScreenMove, ViewDirection } from '../engine/controls';
import { GameSession } from '../engine/gameSession';
import {
  CubeSurfaceHit, FaceTangentProjection, LayerTrack, QUARTER_ANGLE,
  resolveMouseFaceRotation, resolveMouseLayerDrag, resolveShiftViewDrag,
  sampleLayerTrack, wrapAngleDelta, Vec2,
} from '../engine/mouseControls';
import { CubeScene } from './CubeScene';

interface Callbacks {
  session(): GameSession;
  enabled(): boolean;
  wide(): boolean;
  clearSelection(): void;
  indicate(indicator: DragIndicatorState | null): void;
  turn(move: ScreenMove): void;
  view(direction: ViewDirection, steps: 1 | 2): void;
}

interface Grab {
  pointerId: number;
  start: Vec2;
  touch: boolean;
}

type Turn = Grab & {
  hit: CubeSurfaceHit;
  physicalAlt: boolean;
  wide: boolean;
  move: ScreenMove | null;
} & (
  | { kind: 'layer'; tangents: FaceTangentProjection; track: LayerTrack | null }
  | { kind: 'face'; last: Vec2; lastAngle: number | null; sweep: number; travel: number }
);

type View = Grab & {
  kind: 'view';
  lockedAxis: 'horizontal' | 'vertical' | null;
  snapDirection: ViewDirection | null;
  snapSteps: 0 | 1 | 2;
};

export interface PointerControls {
  readonly active: boolean;
  modifiers(shift: boolean, alt: boolean): void;
  cancel(): void;
  dispose(): void;
}

const position = (event: PointerEvent): Vec2 => ({ x: event.clientX, y: event.clientY });

/** One gesture owns the pivot, including across canvas exits and finger handoffs. */
export function bindPointerControls(scene: CubeScene, callbacks: Callbacks): PointerControls {
  const canvas = scene.getCanvasElement();
  const touches = new Map<number, Vec2>();
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  let active: Turn | View | null = null;
  let lastHover = 0;

  function capture(id: number) {
    if (canvas.isConnected) {
      try { canvas.setPointerCapture(id); } catch { /* Pointer already ended. */ }
    }
  }

  function release() {
    const ids = active && !active.touch ? [active.pointerId] : Array.from(touches.keys());
    active = null;
    touches.clear();
    for (const id of ids) {
      if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
    }
    callbacks.indicate(null);
    canvas.style.cursor = 'default';
  }

  function cancel() {
    if (!active && !touches.size) return;
    if (active?.kind === 'view') scene.setShiftViewDragPreview(null, 0);
    else scene.finishTurn();
    release();
    scene.setHoverStickerHighlight(null);
  }

  function modifiers(shift: boolean, alt: boolean) {
    if (!active || active.touch) return;
    if (active.kind === 'view' ? !shift : active.physicalAlt !== alt) cancel();
  }

  function midpoint(): Vec2 {
    const [a, b] = touches.values();
    return { x: (a.x + b.x) * 0.5, y: (a.y + b.y) * 0.5 };
  }

  function down(event: PointerEvent) {
    if (!callbacks.enabled()) return;
    const touch = event.pointerType === 'touch';
    if (active && (!touch || !active.touch)) return;
    if (!touch && (touches.size || (event.button !== 0 && event.button !== 2))) return;
    const start = position(event);
    if (touch) {
      if (touches.size >= 2) return;
      touches.set(event.pointerId, start);
      capture(event.pointerId);
    }
    const view = touch ? touches.size === 2 : event.button === 0 && event.shiftKey;
    const { cube, viewRot } = callbacks.session();
    if (view && active?.kind === 'layer') {
      scene.finishTurn(); // No layer commit when transitioning to two fingers.
    } else {
      scene.prepareGrab(cube, viewRot);
    }
    const base = { pointerId: event.pointerId, touch, start };
    if (view) {
      active = { ...base, kind: 'view', start: touch ? midpoint() : start,
        lockedAxis: null, snapDirection: null, snapSteps: 0 };
    } else {
      if (event.shiftKey && !touch) return;
      const hit = scene.raycastCubeSurface(start.x, start.y, true);
      if (!hit) return; // A second finger can still begin a view gesture on the stage.
      const turn = { ...base, hit, move: null, physicalAlt: event.altKey,
        wide: callbacks.wide() || event.altKey };
      active = event.button === 2 && !touch
        ? { ...turn, kind: 'face', lastAngle: scene.faceAngle(hit, start.x, start.y),
            sweep: 0, travel: 0, last: start }
        : { ...turn, kind: 'layer', tangents: scene.projectFaceTangents(hit), track: null };
    }
    event.preventDefault();
    callbacks.clearSelection();
    callbacks.indicate(null);
    scene.setHoverStickerHighlight(null);
    if (!touch) {
      capture(event.pointerId);
      canvas.style.cursor = 'grabbing';
    }
  }

  function owns(event: PointerEvent) {
    return active?.touch ? touches.has(event.pointerId) : active?.pointerId === event.pointerId;
  }

  function sample(event: PointerEvent) {
    if (touches.has(event.pointerId)) touches.set(event.pointerId, position(event));
    if (!active || !owns(event)) return;
    modifiers(event.shiftKey, event.altKey);
    const drag = active;
    if (!drag || !callbacks.enabled()) return cancel();
    const point = drag.kind === 'view' && drag.touch ? midpoint() : position(event);
    const delta = { x: point.x - drag.start.x, y: point.y - drag.start.y };
    if (drag.kind === 'view') {
      const preview = resolveShiftViewDrag(delta, drag.lockedAxis);
      drag.lockedAxis = preview.lockedAxis;
      drag.snapDirection = preview.snapDirection;
      drag.snapSteps = preview.snapSteps;
      if (preview.axis) scene.setShiftViewDragPreview(preview.axis, preview.angleRad);
      callbacks.indicate({ kind: 'view', ...point, snapDirection: drag.snapDirection, snapSteps: drag.snapSteps });
      return;
    }

    if (drag.wide !== (event.altKey || callbacks.wide())) return cancel();
    const { viewRot } = callbacks.session();
    if (drag.kind === 'layer') {
      if (!drag.track) {
        const intent = resolveMouseLayerDrag(drag.hit.faceNormal, drag.hit.screenCoord,
          drag.tangents, delta, drag.wide);
        if (intent.status !== 'ready') {
          callbacks.indicate(intent.status === 'ambiguous-wide-middle'
            ? { kind: 'invalid', ...point, message: 'Wide needs an outer layer' } : null);
          return;
        }
        drag.track = scene.layerTrack(drag.hit, intent);
      }
      const { move, angle, arrowDir2D, canCommit } = sampleLayerTrack(drag.track, delta);
      scene.previewTurn(projectScreenMoveToCube(move, viewRot), angle);
      drag.move = canCommit ? move : null;
      callbacks.indicate({ kind: 'layer', ...point, arrowDir2D, label: move.label, isWide: drag.wide, canCommit, angle });
    } else {
      const next = scene.faceAngle(drag.hit, point.x, point.y);
      if (next !== null && drag.lastAngle !== null) {
        const change = wrapAngleDelta(next - drag.lastAngle);
        drag.sweep = Math.max(-QUARTER_ANGLE, Math.min(QUARTER_ANGLE, drag.sweep + change));
        drag.travel += Math.hypot(point.x - drag.last.x, point.y - drag.last.y);
      }
      drag.lastAngle = next;
      drag.last = point;
      const result = resolveMouseFaceRotation(drag.hit.faceNormal, drag.sweep, drag.travel, drag.wide);
      if (result.status !== 'ready') {
        // Reversing to the start must also unwind an already attached slab.
        scene.zeroTurnPreview();
        drag.move = null;
        callbacks.indicate(null);
        return;
      }
      const { move, canCommit, clockwiseOnScreen } = result;
      const angle = Math.abs(drag.sweep);
      scene.previewTurn(projectScreenMoveToCube(move, viewRot), angle);
      drag.move = canCommit ? move : null;
      callbacks.indicate({ kind: 'face', ...point, clockwise: clockwiseOnScreen,
        label: move.label, isWide: drag.wide, canCommit, angle });
    }
  }

  function move(event: PointerEvent) {
    if (active || touches.size) return sample(event);
    if (event.pointerType === 'touch' || !callbacks.enabled()) return;
    const now = performance.now();
    if (now - lastHover < 28) return;
    lastHover = now;
    const hit = event.shiftKey ? null : scene.raycastCubeSurface(event.clientX, event.clientY);
    scene.setHoverStickerHighlight(hit);
    canvas.style.cursor = event.shiftKey ? 'move' : hit ? 'grab' : 'default';
  }

  function up(event: PointerEvent) {
    if (!active) {
      touches.delete(event.pointerId);
      return;
    }
    if (!owns(event)) return;
    sample(event); // Include the final coordinate even on coalesced touch streams.
    const drag = active;
    if (!drag) return;
    release(); // Consume once, before a solve modal or lostpointercapture can run.
    if (drag.kind === 'view') {
      if (drag.snapDirection && drag.snapSteps) {
        scene.clearShiftViewDragFlag();
        callbacks.view(drag.snapDirection, drag.snapSteps);
      } else scene.setShiftViewDragPreview(null, 0);
    } else if (drag.move) callbacks.turn(drag.move);
    else scene.finishTurn();
  }

  function lost(event: PointerEvent) {
    if (owns(event) || touches.has(event.pointerId)) cancel();
  }

  // Ignore browser-generated fling and compatibility clicks after a fast
  // swipe. Otherwise Chromium can swallow the next tap on a HUD control.
  canvas.addEventListener('touchstart', event => {
    if (callbacks.enabled() && event.cancelable) event.preventDefault();
  }, { ...options, passive: false });
  canvas.addEventListener('pointerdown', down, options);
  canvas.addEventListener('pointermove', move, options);
  canvas.addEventListener('pointerup', up, options);
  canvas.addEventListener('pointercancel', lost, options);
  canvas.addEventListener('lostpointercapture', lost, options);
  canvas.addEventListener('webglcontextlost', cancel, options);
  canvas.addEventListener('pointerleave', () => {
    if (!active) scene.setHoverStickerHighlight(null);
  }, options);
  canvas.addEventListener('contextmenu', event => {
    if (active?.kind === 'face' || (callbacks.enabled() && scene.raycastCubeSurface(event.clientX, event.clientY))) {
      event.preventDefault();
    }
  }, options);
  // UI buttons stay usable with a second pointer without racing the current grab.
  document.addEventListener('pointerdown', event => {
    if (event.target !== canvas) cancel();
  }, { ...options, capture: true });
  window.addEventListener('resize', cancel, options);
  return {
    get active() { return !!active; },
    modifiers, cancel,
    dispose() { listeners.abort(); touches.clear(); active = null; },
  };
}
