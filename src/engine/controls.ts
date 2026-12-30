import { CubeMove, normalizeMove } from './cube';
import {
  Axis,
  IntCoord,
  IntMat3,
  QuarterTurn,
  axisUnitVector,
  decomposeSignedUnitVector,
  makeAxisRotation90,
  matMul,
  matTranspose,
  matVecMul,
} from './math';

export type GridKey = 'Q' | 'W' | 'E' | 'A' | 'S' | 'D' | 'Z' | 'X' | 'C';
export type ViewDirection = 'left' | 'right' | 'up' | 'down';

export interface ModifierState {
  readonly shift: boolean;
  readonly alt: boolean;
}

export interface ScreenMove {
  readonly key: GridKey;
  readonly shift: boolean;
  readonly alt: boolean;
  /** Screen-space rotation axis (+X right, +Y up, +Z toward viewer). */
  readonly axis: Axis;
  /** Screen-space layer coordinates in {-1, 0, 1}. */
  readonly layers: readonly IntCoord[];
  /** +1 = +90 deg right-hand rule around screen +axis, -1 = -90 deg. */
  readonly turns: QuarterTurn;
  /** True when moving two adjacent layers simultaneously (Alt held). */
  readonly isWide: boolean;
  /** Short human-readable action label. */
  readonly label: string;
  /** Visual direction indicator for the 3x3 interactive keycap guide. */
  readonly icon: 'right' | 'left' | 'down' | 'up' | 'cw' | 'ccw';
  /** Category for tutorial progression and help grouping. */
  readonly category: 'horizontal' | 'vertical' | 'front' | 'wide';
}

export interface ViewTurn {
  readonly direction: ViewDirection;
  readonly axis: Axis;
  readonly turns: QuarterTurn;
  readonly label: string;
}

export type KeyboardAction =
  | { readonly type: 'move'; readonly move: ScreenMove }
  | { readonly type: 'view'; readonly view: ViewTurn }
  | { readonly type: 'undo' }
  | { readonly type: 'redo' }
  | { readonly type: 'scramble' };

export const GRID_KEYS_LAYOUT: readonly (readonly GridKey[])[] = [
  ['Q', 'W', 'E'],
  ['A', 'S', 'D'],
  ['Z', 'X', 'C'],
];

const CODE_TO_GRID_KEY: Readonly<Record<string, GridKey>> = {
  KeyQ: 'Q',
  KeyW: 'W',
  KeyE: 'E',
  KeyA: 'A',
  KeyS: 'S',
  KeyD: 'D',
  KeyZ: 'Z',
  KeyX: 'X',
  KeyC: 'C',
};

const CHAR_TO_GRID_KEY: Readonly<Record<string, GridKey>> = {
  q: 'Q',
  w: 'W',
  e: 'E',
  a: 'A',
  s: 'S',
  d: 'D',
  z: 'Z',
  x: 'X',
  c: 'C',
};

/**
 * Resolves the exact approved IoriRubric QWE/ASD/ZXC mapping for a grid key
 * under the active Shift and Alt modifiers. Returns null for unassigned
 * combinations (never invents ambiguous wide turns or extra bindings).
 */
export function resolveGridKeyMove(
  key: GridKey,
  modifiers: ModifierState,
): ScreenMove | null {
  const { shift, alt } = modifiers;

  // ALT + SHIFT: Vertical wide turns + front wide anticlockwise
  if (alt && shift) {
    switch (key) {
      case 'Q':
        return {
          key, shift, alt,
          axis: 'x', layers: [-1, 0], turns: 1, isWide: true,
          label: 'Left two cols down', icon: 'down', category: 'wide',
        };
      case 'Z':
        return {
          key, shift, alt,
          axis: 'x', layers: [-1, 0], turns: -1, isWide: true,
          label: 'Left two cols up', icon: 'up', category: 'wide',
        };
      case 'E':
        return {
          key, shift, alt,
          axis: 'x', layers: [0, 1], turns: 1, isWide: true,
          label: 'Right two cols down', icon: 'down', category: 'wide',
        };
      case 'C':
        return {
          key, shift, alt,
          axis: 'x', layers: [0, 1], turns: -1, isWide: true,
          label: 'Right two cols up', icon: 'up', category: 'wide',
        };
      case 'S':
        return {
          key, shift, alt,
          axis: 'z', layers: [0, 1], turns: 1, isWide: true,
          label: 'Front two layers CCW', icon: 'ccw', category: 'wide',
        };
      default:
        // Unassigned: A, D, W, X under Alt+Shift do nothing
        return null;
    }
  }

  // ALT only: Horizontal wide turns + front wide clockwise
  if (alt && !shift) {
    switch (key) {
      case 'Q':
        return {
          key, shift, alt,
          axis: 'y', layers: [0, 1], turns: 1, isWide: true,
          label: 'Top two rows right', icon: 'right', category: 'wide',
        };
      case 'E':
        return {
          key, shift, alt,
          axis: 'y', layers: [0, 1], turns: -1, isWide: true,
          label: 'Top two rows left', icon: 'left', category: 'wide',
        };
      case 'Z':
        return {
          key, shift, alt,
          axis: 'y', layers: [-1, 0], turns: 1, isWide: true,
          label: 'Bottom two rows right', icon: 'right', category: 'wide',
        };
      case 'C':
        return {
          key, shift, alt,
          axis: 'y', layers: [-1, 0], turns: -1, isWide: true,
          label: 'Bottom two rows left', icon: 'left', category: 'wide',
        };
      case 'S':
        return {
          key, shift, alt,
          axis: 'z', layers: [0, 1], turns: -1, isWide: true,
          label: 'Front two layers CW', icon: 'cw', category: 'wide',
        };
      default:
        // Unassigned: A, D, W, X under Alt do nothing
        return null;
    }
  }

  // SHIFT only: Vertical columns + front anticlockwise
  if (!alt && shift) {
    switch (key) {
      case 'Q':
        return {
          key, shift, alt,
          axis: 'x', layers: [-1], turns: 1, isWide: false,
          label: 'Left column down', icon: 'down', category: 'vertical',
        };
      case 'Z':
        return {
          key, shift, alt,
          axis: 'x', layers: [-1], turns: -1, isWide: false,
          label: 'Left column up', icon: 'up', category: 'vertical',
        };
      case 'W':
        return {
          key, shift, alt,
          axis: 'x', layers: [0], turns: 1, isWide: false,
          label: 'Middle column down', icon: 'down', category: 'vertical',
        };
      case 'X':
        return {
          key, shift, alt,
          axis: 'x', layers: [0], turns: -1, isWide: false,
          label: 'Middle column up', icon: 'up', category: 'vertical',
        };
      case 'E':
        return {
          key, shift, alt,
          axis: 'x', layers: [1], turns: 1, isWide: false,
          label: 'Right column down', icon: 'down', category: 'vertical',
        };
      case 'C':
        return {
          key, shift, alt,
          axis: 'x', layers: [1], turns: -1, isWide: false,
          label: 'Right column up', icon: 'up', category: 'vertical',
        };
      case 'S':
        return {
          key, shift, alt,
          axis: 'z', layers: [1], turns: 1, isWide: false,
          label: 'Front face CCW', icon: 'ccw', category: 'front',
        };
      default:
        // Unassigned: Shift+A, Shift+D do nothing
        return null;
    }
  }

  // Base layer (no modifiers): Horizontal rows + middle column + front clockwise
  switch (key) {
    case 'Q':
      return {
        key, shift, alt,
        axis: 'y', layers: [1], turns: 1, isWide: false,
        label: 'Upper row right', icon: 'right', category: 'horizontal',
      };
    case 'E':
      return {
        key, shift, alt,
        axis: 'y', layers: [1], turns: -1, isWide: false,
        label: 'Upper row left', icon: 'left', category: 'horizontal',
      };
    case 'A':
      return {
        key, shift, alt,
        axis: 'y', layers: [0], turns: 1, isWide: false,
        label: 'Middle row right', icon: 'right', category: 'horizontal',
      };
    case 'D':
      return {
        key, shift, alt,
        axis: 'y', layers: [0], turns: -1, isWide: false,
        label: 'Middle row left', icon: 'left', category: 'horizontal',
      };
    case 'Z':
      return {
        key, shift, alt,
        axis: 'y', layers: [-1], turns: 1, isWide: false,
        label: 'Bottom row right', icon: 'right', category: 'horizontal',
      };
    case 'C':
      return {
        key, shift, alt,
        axis: 'y', layers: [-1], turns: -1, isWide: false,
        label: 'Bottom row left', icon: 'left', category: 'horizontal',
      };
    case 'W':
      return {
        key, shift, alt,
        axis: 'x', layers: [0], turns: 1, isWide: false,
        label: 'Middle column down', icon: 'down', category: 'vertical',
      };
    case 'X':
      return {
        key, shift, alt,
        axis: 'x', layers: [0], turns: -1, isWide: false,
        label: 'Middle column up', icon: 'up', category: 'vertical',
      };
    case 'S':
      return {
        key, shift, alt,
        axis: 'z', layers: [1], turns: -1, isWide: false,
        label: 'Front face CW', icon: 'cw', category: 'front',
      };
  }
}

export function resolveViewTurn(direction: ViewDirection): ViewTurn {
  switch (direction) {
    case 'right':
      return { direction, axis: 'y', turns: 1, label: 'Rotate view right 90°' };
    case 'left':
      return { direction, axis: 'y', turns: -1, label: 'Rotate view left 90°' };
    case 'up':
      return { direction, axis: 'x', turns: -1, label: 'Rotate view up 90°' };
    case 'down':
      return { direction, axis: 'x', turns: 1, label: 'Rotate view down 90°' };
  }
}

export interface KeyboardEventLike {
  readonly code?: string;
  readonly key: string;
  readonly shiftKey: boolean;
  readonly altKey: boolean;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
}

/**
 * Extracts a physical QWE / ASD / ZXC GridKey from a keyboard event, preferring
 * event.code so Alt/Shift keyboard layout transformations never break detection.
 */
export function extractGridKey(event: Pick<KeyboardEventLike, 'code' | 'key'>): GridKey | null {
  if (event.code && event.code in CODE_TO_GRID_KEY) {
    return CODE_TO_GRID_KEY[event.code];
  }
  return CHAR_TO_GRID_KEY[event.key.toLowerCase()] ?? null;
}

/**
 * Resolves a DOM keyboard event (or test mock) to an approved IoriRubric action.
 * Never hijacks unrelated Ctrl/Cmd browser shortcuts.
 */
export function resolveKeyboardEvent(event: KeyboardEventLike): KeyboardAction | null {
  const hasPrimaryCtrl = event.ctrlKey || event.metaKey;

  // Undo / Redo: Ctrl+Z and Ctrl+Y (also supports Cmd+Z / Cmd+Y)
  if (hasPrimaryCtrl) {
    if (event.altKey) return null;
    const isZ = event.code === 'KeyZ' || event.key.toLowerCase() === 'z';
    const isY = event.code === 'KeyY' || event.key.toLowerCase() === 'y';
    if (isZ && !event.shiftKey) {
      return { type: 'undo' };
    }
    if (isY && !event.shiftKey) {
      return { type: 'redo' };
    }
    return null;
  }

  // Whole-cube view rotation (Arrow keys without Ctrl/Alt)
  if (!event.altKey && !event.shiftKey) {
    if (event.code === 'ArrowLeft' || event.key === 'ArrowLeft') {
      return { type: 'view', view: resolveViewTurn('left') };
    }
    if (event.code === 'ArrowRight' || event.key === 'ArrowRight') {
      return { type: 'view', view: resolveViewTurn('right') };
    }
    if (event.code === 'ArrowUp' || event.key === 'ArrowUp') {
      return { type: 'view', view: resolveViewTurn('up') };
    }
    if (event.code === 'ArrowDown' || event.key === 'ArrowDown') {
      return { type: 'view', view: resolveViewTurn('down') };
    }
    if (event.code === 'Space' || event.key === ' ') {
      return { type: 'scramble' };
    }
  }

  // Grid key moves: prefer physical key code (handles Alt/Shift layout quirks reliably)
  const gridKey = extractGridKey(event);
  if (!gridKey) return null;

  const move = resolveGridKeyMove(gridKey, {
    shift: event.shiftKey,
    alt: event.altKey,
  });

  return move ? { type: 'move', move } : null;
}

/**
 * Applies a 90-degree screen-space whole-cube viewing rotation to the current view matrix.
 * Never mutates underlying puzzle state.
 */
export function applyViewTurn(currentView: IntMat3, view: ViewTurn): IntMat3 {
  const screenRot = makeAxisRotation90(view.axis, view.turns);
  return matMul(screenRot, currentView);
}

/**
 * Projects a screen-relative move (relative to the currently visible front face)
 * into an exact canonical puzzle-space CubeMove using the inverse (transpose)
 * of the viewing orientation matrix V.
 *
 * Algebra: R_screen * V * p = V * R_puzzle * p
 * where v_puzzle = V^T * a_screen = s * e_axis,
 * puzzle layers = s * screen layers, puzzle turns = s * screen turns.
 */
export function projectScreenMoveToCube(
  screenMove: ScreenMove,
  viewRot: IntMat3,
): CubeMove {
  const aScreen = axisUnitVector(screenMove.axis);
  const vPuzzle = matVecMul(matTranspose(viewRot), aScreen);
  const { axis, sign } = decomposeSignedUnitVector(vPuzzle);

  const puzzleLayers = screenMove.layers.map(
    (layer) => (layer * sign) as IntCoord,
  );
  const puzzleTurns: QuarterTurn = (screenMove.turns * sign) as QuarterTurn;

  return normalizeMove({
    axis,
    layers: puzzleLayers,
    turns: puzzleTurns,
  });
}

export interface GuideCellDescriptor {
  readonly key: GridKey;
  readonly move: ScreenMove | null;
  readonly assigned: boolean;
  readonly shortHint: string;
}

/**
 * Produces live descriptors for all 9 cells in the miniature QWE/ASD/ZXC guide
 * for the currently held Shift/Alt modifiers.
 */
export function getGuideCellDescriptors(
  modifiers: ModifierState,
): readonly GuideCellDescriptor[] {
  const flatKeys: readonly GridKey[] = ['Q', 'W', 'E', 'A', 'S', 'D', 'Z', 'X', 'C'];
  return flatKeys.map((key) => {
    const move = resolveGridKeyMove(key, modifiers);
    if (!move) {
      return {
        key,
        move: null,
        assigned: false,
        shortHint: 'Unassigned',
      };
    }

    let shortHint = '';
    if (move.axis === 'y') {
      if (move.isWide) {
        shortHint = move.layers.includes(1) ? 'Top 2' : 'Bot 2';
      } else {
        shortHint = move.layers[0] === 1 ? 'Top' : move.layers[0] === 0 ? 'Mid' : 'Bot';
      }
    } else if (move.axis === 'x') {
      if (move.isWide) {
        shortHint = move.layers.includes(-1) ? 'L+M' : 'R+M';
      } else {
        shortHint = move.layers[0] === -1 ? 'Left' : move.layers[0] === 0 ? 'Mid' : 'Right';
      }
    } else {
      shortHint = move.isWide ? 'Front 2' : 'Front';
    }

    return {
      key,
      move,
      assigned: true,
      shortHint,
    };
  });
}
