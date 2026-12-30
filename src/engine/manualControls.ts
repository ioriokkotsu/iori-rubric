import { GridKey, ScreenMove } from './controls';
import { IntVec3 } from './math';

export type ControlMode = 'classic' | 'manual';

export interface ManualPendingSelection {
  readonly startKey: GridKey;
  readonly wide: boolean;
}

/**
 * Maps each QWE / ASD / ZXC key to its exact screen-space front-face cubie
 * coordinate (z = +1) so the 3D cube can highlight the selected starting tile.
 */
export const GRID_KEY_FRONT_COORD: Readonly<Record<GridKey, IntVec3>> = {
  Q: [-1, 1, 1],
  W: [0, 1, 1],
  E: [1, 1, 1],
  A: [-1, 0, 1],
  S: [0, 0, 1],
  D: [1, 0, 1],
  Z: [-1, -1, 1],
  X: [0, -1, 1],
  C: [1, -1, 1],
};

const ALL_GRID_KEYS: readonly GridKey[] = ['Q', 'W', 'E', 'A', 'S', 'D', 'Z', 'X', 'C'];
const WIDE_START_KEYS: readonly GridKey[] = ['Q', 'E', 'S', 'Z', 'C'];

const SINGLE_START_ROLE_HINT: Readonly<Record<GridKey, string>> = {
  Q: 'Top / Left',
  W: 'Mid col',
  E: 'Top / Right',
  A: 'Mid row',
  S: 'Front face',
  D: 'Mid row',
  Z: 'Bot / Left',
  X: 'Mid col',
  C: 'Bot / Right',
};

const WIDE_START_ROLE_HINT: Readonly<Record<GridKey, string>> = {
  Q: 'Top 2 / L+M',
  W: 'Unassigned',
  E: 'Top 2 / R+M',
  A: 'Unassigned',
  S: 'Front 2',
  D: 'Unassigned',
  Z: 'Bot 2 / L+M',
  X: 'Unassigned',
  C: 'Bot 2 / R+M',
};

/**
 * Resolves a completed Manual Mode two-key sequence (startKey -> endKey)
 * into the exact canonical ScreenMove shared with Classic Mode.
 * Returns null for all unspecified combinations.
 */
export function resolveManualSequence(
  startKey: GridKey,
  endKey: GridKey,
  wide: boolean,
): ScreenMove | null {
  if (startKey === endKey) return null;

  const pair = `${startKey}->${endKey}`;

  if (wide) {
    switch (pair) {
      // Wide horizontal rows
      case 'Q->E':
        return {
          key: endKey, shift: false, alt: true,
          axis: 'y', layers: [0, 1], turns: 1, isWide: true,
          label: 'Top two rows right', icon: 'right', category: 'wide',
        };
      case 'E->Q':
        return {
          key: endKey, shift: false, alt: true,
          axis: 'y', layers: [0, 1], turns: -1, isWide: true,
          label: 'Top two rows left', icon: 'left', category: 'wide',
        };
      case 'Z->C':
        return {
          key: endKey, shift: false, alt: true,
          axis: 'y', layers: [-1, 0], turns: 1, isWide: true,
          label: 'Bottom two rows right', icon: 'right', category: 'wide',
        };
      case 'C->Z':
        return {
          key: endKey, shift: false, alt: true,
          axis: 'y', layers: [-1, 0], turns: -1, isWide: true,
          label: 'Bottom two rows left', icon: 'left', category: 'wide',
        };
      // Wide vertical columns
      case 'Q->Z':
        return {
          key: endKey, shift: false, alt: true,
          axis: 'x', layers: [-1, 0], turns: 1, isWide: true,
          label: 'Left & middle cols down', icon: 'down', category: 'wide',
        };
      case 'Z->Q':
        return {
          key: endKey, shift: false, alt: true,
          axis: 'x', layers: [-1, 0], turns: -1, isWide: true,
          label: 'Left & middle cols up', icon: 'up', category: 'wide',
        };
      case 'E->C':
        return {
          key: endKey, shift: false, alt: true,
          axis: 'x', layers: [0, 1], turns: 1, isWide: true,
          label: 'Right & middle cols down', icon: 'down', category: 'wide',
        };
      case 'C->E':
        return {
          key: endKey, shift: false, alt: true,
          axis: 'x', layers: [0, 1], turns: -1, isWide: true,
          label: 'Right & middle cols up', icon: 'up', category: 'wide',
        };
      // Wide front depth layers
      case 'S->E':
        return {
          key: endKey, shift: false, alt: true,
          axis: 'z', layers: [0, 1], turns: -1, isWide: true,
          label: 'Front two layers CW', icon: 'cw', category: 'wide',
        };
      case 'S->Q':
        return {
          key: endKey, shift: false, alt: true,
          axis: 'z', layers: [0, 1], turns: 1, isWide: true,
          label: 'Front two layers CCW', icon: 'ccw', category: 'wide',
        };
      default:
        return null;
    }
  }

  // Single-layer Manual Mode sequences (no Shift required)
  switch (pair) {
    // Horizontal rows
    case 'Q->E':
      return {
        key: endKey, shift: false, alt: false,
        axis: 'y', layers: [1], turns: 1, isWide: false,
        label: 'Top row right', icon: 'right', category: 'horizontal',
      };
    case 'E->Q':
      return {
        key: endKey, shift: false, alt: false,
        axis: 'y', layers: [1], turns: -1, isWide: false,
        label: 'Top row left', icon: 'left', category: 'horizontal',
      };
    case 'A->D':
      return {
        key: endKey, shift: false, alt: false,
        axis: 'y', layers: [0], turns: 1, isWide: false,
        label: 'Middle row right', icon: 'right', category: 'horizontal',
      };
    case 'D->A':
      return {
        key: endKey, shift: false, alt: false,
        axis: 'y', layers: [0], turns: -1, isWide: false,
        label: 'Middle row left', icon: 'left', category: 'horizontal',
      };
    case 'Z->C':
      return {
        key: endKey, shift: false, alt: false,
        axis: 'y', layers: [-1], turns: 1, isWide: false,
        label: 'Bottom row right', icon: 'right', category: 'horizontal',
      };
    case 'C->Z':
      return {
        key: endKey, shift: false, alt: false,
        axis: 'y', layers: [-1], turns: -1, isWide: false,
        label: 'Bottom row left', icon: 'left', category: 'horizontal',
      };
    // Vertical columns
    case 'Q->Z':
      return {
        key: endKey, shift: false, alt: false,
        axis: 'x', layers: [-1], turns: 1, isWide: false,
        label: 'Left column down', icon: 'down', category: 'vertical',
      };
    case 'Z->Q':
      return {
        key: endKey, shift: false, alt: false,
        axis: 'x', layers: [-1], turns: -1, isWide: false,
        label: 'Left column up', icon: 'up', category: 'vertical',
      };
    case 'W->X':
      return {
        key: endKey, shift: false, alt: false,
        axis: 'x', layers: [0], turns: 1, isWide: false,
        label: 'Middle column down', icon: 'down', category: 'vertical',
      };
    case 'X->W':
      return {
        key: endKey, shift: false, alt: false,
        axis: 'x', layers: [0], turns: -1, isWide: false,
        label: 'Middle column up', icon: 'up', category: 'vertical',
      };
    case 'E->C':
      return {
        key: endKey, shift: false, alt: false,
        axis: 'x', layers: [1], turns: 1, isWide: false,
        label: 'Right column down', icon: 'down', category: 'vertical',
      };
    case 'C->E':
      return {
        key: endKey, shift: false, alt: false,
        axis: 'x', layers: [1], turns: -1, isWide: false,
        label: 'Right column up', icon: 'up', category: 'vertical',
      };
    // Front face
    case 'S->E':
      return {
        key: endKey, shift: false, alt: false,
        axis: 'z', layers: [1], turns: -1, isWide: false,
        label: 'Front face CW', icon: 'cw', category: 'front',
      };
    case 'S->Q':
      return {
        key: endKey, shift: false, alt: false,
        axis: 'z', layers: [1], turns: 1, isWide: false,
        label: 'Front face CCW', icon: 'ccw', category: 'front',
      };
    default:
      return null;
  }
}

export function isValidManualStartKey(key: GridKey, wide: boolean): boolean {
  return wide ? WIDE_START_KEYS.includes(key) : true;
}

export function getValidManualDestinations(
  startKey: GridKey,
  wide: boolean,
): ReadonlyMap<GridKey, ScreenMove> {
  const destinations = new Map<GridKey, ScreenMove>();
  for (const candidate of ALL_GRID_KEYS) {
    const move = resolveManualSequence(startKey, candidate, wide);
    if (move) {
      destinations.set(candidate, move);
    }
  }
  return destinations;
}

export type ManualInputOutcome =
  | { readonly status: 'selected'; readonly pending: ManualPendingSelection }
  | { readonly status: 'resolved'; readonly move: ScreenMove; readonly pending: null }
  | { readonly status: 'cancelled'; readonly pending: null }
  | { readonly status: 'ignored'; readonly pending: null };

/**
 * Pure state transition for a sequential Manual Mode grid key press.
 * - First valid key selects the starting position.
 * - Second valid key with matching Alt state resolves exactly one ScreenMove and clears selection.
 * - Repeated key, invalid destination, or Alt state mismatch cancels the pending sequence cleanly.
 */
export function stepManualInput(
  pending: ManualPendingSelection | null,
  key: GridKey,
  wide: boolean,
): ManualInputOutcome {
  if (!pending) {
    if (!isValidManualStartKey(key, wide)) {
      return { status: 'ignored', pending: null };
    }
    return {
      status: 'selected',
      pending: { startKey: key, wide },
    };
  }

  // Require Alt state consistency throughout the two-key sequence
  if (pending.wide !== wide) {
    return { status: 'cancelled', pending: null };
  }

  const move = resolveManualSequence(pending.startKey, key, pending.wide);
  if (move) {
    return {
      status: 'resolved',
      move,
      pending: null,
    };
  }

  // Repeated key or invalid destination cancels the pending sequence cleanly
  return { status: 'cancelled', pending: null };
}

/**
 * Handles Alt modifier state transitions while a Manual sequence may be pending.
 * Releasing Alt before completing a wide sequence cancels it so a single-layer
 * turn is never silently executed; pressing Alt mid-single sequence also cancels.
 */
export function handleManualAltChange(
  pending: ManualPendingSelection | null,
  altHeld: boolean,
): ManualPendingSelection | null {
  if (!pending) return null;
  if (pending.wide !== altHeld) return null;
  return pending;
}

export type ManualCellState =
  | 'start-ready'
  | 'selected-start'
  | 'valid-destination'
  | 'dimmed'
  | 'unassigned';

export interface ManualGuideCellDescriptor {
  readonly key: GridKey;
  readonly state: ManualCellState;
  readonly move: ScreenMove | null;
  readonly shortHint: string;
  readonly isWide: boolean;
}

function getShortDestinationHint(move: ScreenMove): string {
  if (move.axis === 'y') {
    if (move.isWide) return move.layers.includes(1) ? 'Top 2' : 'Bot 2';
    return move.layers[0] === 1 ? 'Top' : move.layers[0] === 0 ? 'Mid' : 'Bot';
  }
  if (move.axis === 'x') {
    if (move.isWide) return move.layers.includes(-1) ? 'L+M' : 'R+M';
    return move.layers[0] === -1 ? 'Left' : move.layers[0] === 0 ? 'Mid' : 'Right';
  }
  return move.isWide ? 'Front 2' : 'Front';
}

export function getManualGuideDescriptors(
  pending: ManualPendingSelection | null,
  altHeld: boolean,
): readonly ManualGuideCellDescriptor[] {
  const effectiveWide = pending ? pending.wide : altHeld;

  if (!pending) {
    return ALL_GRID_KEYS.map((key) => {
      const assigned = isValidManualStartKey(key, effectiveWide);
      return {
        key,
        state: assigned ? 'start-ready' : 'unassigned',
        move: null,
        shortHint: effectiveWide ? WIDE_START_ROLE_HINT[key] : SINGLE_START_ROLE_HINT[key],
        isWide: effectiveWide && assigned,
      };
    });
  }

  const destinations = getValidManualDestinations(pending.startKey, pending.wide);
  return ALL_GRID_KEYS.map((key) => {
    if (key === pending.startKey) {
      return {
        key,
        state: 'selected-start',
        move: null,
        shortHint: 'Selected',
        isWide: pending.wide,
      };
    }

    const destMove = destinations.get(key) ?? null;
    if (destMove) {
      return {
        key,
        state: 'valid-destination',
        move: destMove,
        shortHint: getShortDestinationHint(destMove),
        isWide: destMove.isWide,
      };
    }

    return {
      key,
      state: 'dimmed',
      move: null,
      shortHint: '—',
      isWide: false,
    };
  });
}
