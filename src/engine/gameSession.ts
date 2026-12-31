import {
  CubeMove,
  CubeState,
  applyMove,
  applyMoves,
  createSolvedCube,
  generateScramble,
  invertMove,
  isCubeSolved,
  validateCubeIntegrity,
} from './cube';
import { CubeStyleId, readCubeStyle } from './cubeStyles';
import { ControlMode } from './manualControls';
import { IDENTITY_MAT3, IntMat3, isValidRotationMat3 } from './math';

export type GameMode = 'practice' | 'timed';
export type RotationSpeed = 'fast' | 'normal' | 'smooth';
export type TimerStatus = 'idle' | 'ready' | 'running' | 'paused' | 'solved';

export interface GameSettings {
  readonly cubeStyle: CubeStyleId;
  readonly rotationSpeed: RotationSpeed;
  readonly reducedMotion: boolean;
  readonly showControlGuide: boolean;
  readonly soundEnabled: boolean;
}

export interface PersonalBests {
  readonly bestTimeMs: number | null;
  readonly lowestMoves: number | null;
  readonly timedSolvesCount: number;
}

export type RecordsByControlMode = Readonly<Record<ControlMode, PersonalBests>>;

export interface SolveResult {
  readonly mode: GameMode;
  readonly controlMode: ControlMode;
  readonly elapsedMs: number;
  readonly moves: number;
  readonly assisted: boolean;
  readonly isNewBestTime: boolean;
  readonly isNewLowestMoves: boolean;
}

export interface GameSession {
  readonly mode: GameMode;
  readonly controlMode: ControlMode;
  readonly cube: CubeState;
  readonly viewRot: IntMat3;
  readonly undoStack: readonly CubeMove[];
  readonly redoStack: readonly CubeMove[];
  readonly moveCount: number;
  readonly isScrambledSession: boolean;
  readonly assisted: boolean;
  readonly timerStatus: TimerStatus;
  readonly timerStartedAtMs: number | null;
  readonly elapsedMs: number;
  readonly lastSolveResult: SolveResult | null;
  /** Separate personal bests for Classic Mode and Manual Mode. */
  readonly recordsByMode: RecordsByControlMode;
  /** Convenience mirror of recordsByMode[controlMode]. */
  readonly personalBests: PersonalBests;
  readonly settings: GameSettings;
  readonly tutorialCompleted: boolean;
}

export const DEFAULT_SETTINGS: GameSettings = {
  cubeStyle: 'original',
  rotationSpeed: 'normal',
  reducedMotion: false,
  showControlGuide: true,
  soundEnabled: false, // Muted by default per specification
};

export const DEFAULT_PERSONAL_BESTS: PersonalBests = {
  bestTimeMs: null,
  lowestMoves: null,
  timedSolvesCount: 0,
};

export const DEFAULT_RECORDS_BY_MODE: RecordsByControlMode = {
  classic: DEFAULT_PERSONAL_BESTS,
  manual: DEFAULT_PERSONAL_BESTS,
};

export const ROTATION_SPEED_MS: Readonly<Record<RotationSpeed, number>> = {
  fast: 115,
  normal: 185,
  smooth: 270,
};

export function createInitialSession(
  overrides?: Partial<
    Pick<
      GameSession,
      'controlMode' | 'settings' | 'personalBests' | 'recordsByMode' | 'tutorialCompleted'
    >
  >,
): GameSession {
  const controlMode: ControlMode = overrides?.controlMode ?? 'classic';
  const recordsByMode: RecordsByControlMode = overrides?.recordsByMode
    ? overrides.recordsByMode
    : overrides?.personalBests
    ? {
        ...DEFAULT_RECORDS_BY_MODE,
        [controlMode]: overrides.personalBests,
      }
    : DEFAULT_RECORDS_BY_MODE;

  return {
    mode: 'practice',
    controlMode,
    cube: createSolvedCube(),
    viewRot: IDENTITY_MAT3,
    undoStack: [],
    redoStack: [],
    moveCount: 0,
    isScrambledSession: false,
    assisted: false,
    timerStatus: 'idle',
    timerStartedAtMs: null,
    elapsedMs: 0,
    lastSolveResult: null,
    recordsByMode,
    personalBests: recordsByMode[controlMode],
    settings: overrides?.settings ?? DEFAULT_SETTINGS,
    tutorialCompleted: overrides?.tutorialCompleted ?? false,
  };
}

/**
 * Computes live elapsed solve time in milliseconds, accounting for paused time.
 */
export function getCurrentElapsedMs(session: GameSession, nowMs: number): number {
  if (session.timerStatus === 'running' && session.timerStartedAtMs !== null) {
    return Math.max(0, session.elapsedMs + (nowMs - session.timerStartedAtMs));
  }
  return session.elapsedMs;
}

/**
 * Returns true if the player has an active solve in progress that would be
 * lost by scrambling, resetting, or switching gameplay modes.
 */
export function hasActiveProgress(session: GameSession): boolean {
  if (session.timerStatus === 'running' || session.timerStatus === 'paused') return true;
  if (session.moveCount > 0 && !isCubeSolved(session.cube)) return true;
  return false;
}

/**
 * Returns true if switching control mode (Classic <-> Manual) would contaminate
 * an active Timed Mode solve attempt and therefore requires confirmation.
 */
export function needsConfirmForControlModeSwitch(session: GameSession): boolean {
  if (session.mode !== 'timed') return false;
  if (session.timerStatus === 'running' || session.timerStatus === 'paused') return true;
  if (session.moveCount > 0 && !isCubeSolved(session.cube)) return true;
  return false;
}

export function pauseSessionTimer(session: GameSession, nowMs: number): GameSession {
  if (session.timerStatus !== 'running' || session.timerStartedAtMs === null) {
    return session;
  }
  return {
    ...session,
    timerStatus: 'paused',
    elapsedMs: getCurrentElapsedMs(session, nowMs),
    timerStartedAtMs: null,
  };
}

export function resumeSessionTimer(session: GameSession, nowMs: number): GameSession {
  if (session.timerStatus !== 'paused') {
    return session;
  }
  return {
    ...session,
    timerStatus: 'running',
    timerStartedAtMs: nowMs,
  };
}

export function startNewScramble(
  session: GameSession,
  scrambleLength = 20,
  rng: () => number = Math.random,
): { session: GameSession; scrambleMoves: CubeMove[] } {
  const { moves, state } = generateScramble(scrambleLength, rng);
  return {
    scrambleMoves: moves,
    session: {
      ...session,
      cube: state,
      undoStack: [],
      redoStack: [],
      moveCount: 0,
      isScrambledSession: true,
      assisted: false,
      timerStatus: session.mode === 'timed' ? 'ready' : 'idle',
      timerStartedAtMs: null,
      elapsedMs: 0,
      lastSolveResult: null,
    },
  };
}

export function resetToSolved(session: GameSession): GameSession {
  return {
    ...session,
    cube: createSolvedCube(),
    undoStack: [],
    redoStack: [],
    moveCount: 0,
    isScrambledSession: false,
    assisted: false,
    timerStatus: 'idle',
    timerStartedAtMs: null,
    elapsedMs: 0,
    lastSolveResult: null,
  };
}

export function switchGameMode(
  session: GameSession,
  nextMode: GameMode,
  rng: () => number = Math.random,
): { session: GameSession; scrambleMoves: CubeMove[] } {
  if (nextMode === session.mode) {
    return { session, scrambleMoves: [] };
  }
  if (nextMode === 'timed') {
    const base: GameSession = { ...session, mode: 'timed' };
    return startNewScramble(base, 20, rng);
  }
  return {
    scrambleMoves: [],
    session: {
      ...session,
      mode: 'practice',
      timerStatus: 'idle',
      timerStartedAtMs: null,
      elapsedMs: 0,
      assisted: false,
      lastSolveResult: null,
    },
  };
}

/**
 * Switches between Classic Mode and Manual Mode.
 * - In Practice Mode: preserves current cube state, view, moveCount, and undo/redo history.
 * - In Timed Mode: if an attempt has started (or forceNewTimedAttempt), starts a clean new
 *   scrambled Timed attempt so records are never contaminated across control modes.
 */
export function switchControlMode(
  session: GameSession,
  nextControlMode: ControlMode,
  rng: () => number = Math.random,
): { session: GameSession; scrambled: boolean } {
  if (nextControlMode === session.controlMode) {
    return { session, scrambled: false };
  }

  const updatedBase: GameSession = {
    ...session,
    controlMode: nextControlMode,
    personalBests: session.recordsByMode[nextControlMode],
  };

  if (session.mode === 'timed' && needsConfirmForControlModeSwitch(session)) {
    const { session: freshTimed } = startNewScramble(updatedBase, 20, rng);
    return { session: freshTimed, scrambled: true };
  }

  return { session: updatedBase, scrambled: false };
}

export function clearPersonalBestsForMode(
  session: GameSession,
  targetMode: ControlMode = session.controlMode,
): GameSession {
  const nextRecords: RecordsByControlMode = {
    ...session.recordsByMode,
    [targetMode]: DEFAULT_PERSONAL_BESTS,
  };
  return {
    ...session,
    recordsByMode: nextRecords,
    personalBests: nextRecords[session.controlMode],
  };
}

export function applyViewRotationToSession(
  session: GameSession,
  nextViewRot: IntMat3,
): GameSession {
  // Strictly updates viewing orientation only; never touches cube state, move count, or timer.
  return {
    ...session,
    viewRot: nextViewRot,
  };
}

function finalizeIfSolved(
  session: GameSession,
  nextCube: CubeState,
  nextMoveCount: number,
  nextAssisted: boolean,
  nextTimerStatus: TimerStatus,
  nextTimerStartedAtMs: number | null,
  accumulatedElapsedMs: number,
  nowMs: number,
): Pick<
  GameSession,
  | 'timerStatus'
  | 'timerStartedAtMs'
  | 'elapsedMs'
  | 'lastSolveResult'
  | 'recordsByMode'
  | 'personalBests'
  | 'isScrambledSession'
> {
  const solved = isCubeSolved(nextCube);
  const shouldCelebrate =
    solved &&
    nextMoveCount > 0 &&
    (session.isScrambledSession || session.mode === 'practice');

  if (!shouldCelebrate) {
    return {
      timerStatus: nextTimerStatus,
      timerStartedAtMs: nextTimerStartedAtMs,
      elapsedMs: accumulatedElapsedMs,
      lastSolveResult: null,
      recordsByMode: session.recordsByMode,
      personalBests: session.recordsByMode[session.controlMode],
      isScrambledSession: session.isScrambledSession,
    };
  }

  const finalElapsedMs =
    nextTimerStartedAtMs !== null
      ? Math.max(0, accumulatedElapsedMs + (nowMs - nextTimerStartedAtMs))
      : accumulatedElapsedMs;

  let recordsByMode = session.recordsByMode;
  let activeBest = recordsByMode[session.controlMode];
  let isNewBestTime = false;
  let isNewLowestMoves = false;

  // Record unassisted personal bests strictly in Timed Mode for the active control mode
  if (session.mode === 'timed' && session.isScrambledSession) {
    if (!nextAssisted) {
      const prevBestTime = activeBest.bestTimeMs;
      const prevLowestMoves = activeBest.lowestMoves;
      if (prevBestTime === null || finalElapsedMs < prevBestTime) {
        isNewBestTime = true;
      }
      if (prevLowestMoves === null || nextMoveCount < prevLowestMoves) {
        isNewLowestMoves = true;
      }
      activeBest = {
        bestTimeMs: isNewBestTime ? finalElapsedMs : prevBestTime,
        lowestMoves: isNewLowestMoves ? nextMoveCount : prevLowestMoves,
        timedSolvesCount: activeBest.timedSolvesCount + 1,
      };
      recordsByMode = {
        ...recordsByMode,
        [session.controlMode]: activeBest,
      };
    }
  }

  const result: SolveResult = {
    mode: session.mode,
    controlMode: session.controlMode,
    elapsedMs: finalElapsedMs,
    moves: nextMoveCount,
    assisted: session.mode === 'timed' ? nextAssisted : false,
    isNewBestTime,
    isNewLowestMoves,
  };

  return {
    timerStatus: 'solved',
    timerStartedAtMs: null,
    elapsedMs: finalElapsedMs,
    lastSolveResult: result,
    recordsByMode,
    personalBests: activeBest,
    isScrambledSession: false,
  };
}

/**
 * Applies a player puzzle move (single layer, middle slice, or wide turn).
 * Counts as 1 move, starts the timer on the first actual move in Timed Mode,
 * clears redo stack, and detects solved completion.
 */
export function applyPlayerMove(
  session: GameSession,
  move: CubeMove,
  nowMs: number,
): GameSession {
  const nextCube = applyMove(session.cube, move);
  const nextMoveCount = session.moveCount + 1;
  const nextUndoStack = [...session.undoStack, move];

  let nextTimerStatus = session.timerStatus;
  let nextTimerStartedAtMs = session.timerStartedAtMs;
  const baseElapsedMs = session.elapsedMs;

  if (session.mode === 'timed' && session.timerStatus === 'ready') {
    nextTimerStatus = 'running';
    nextTimerStartedAtMs = nowMs;
  } else if (session.mode === 'timed' && session.timerStatus === 'paused') {
    nextTimerStatus = 'running';
    nextTimerStartedAtMs = nowMs;
  }

  const completion = finalizeIfSolved(
    session,
    nextCube,
    nextMoveCount,
    session.assisted,
    nextTimerStatus,
    nextTimerStartedAtMs,
    baseElapsedMs,
    nowMs,
  );

  return {
    ...session,
    cube: nextCube,
    undoStack: nextUndoStack,
    redoStack: [],
    moveCount: nextMoveCount,
    ...completion,
  };
}

/**
 * Undoes the previous puzzle move, restoring the exact previous cube state
 * and keeping history and move counters consistent. In Timed Mode during a
 * solve, marks the solve as assisted so it is excluded from unassisted PBs.
 */
export function undoPlayerMove(
  session: GameSession,
  nowMs: number,
): { session: GameSession; inverseMove: CubeMove | null } {
  if (session.undoStack.length === 0) {
    return { session, inverseMove: null };
  }

  const lastMove = session.undoStack[session.undoStack.length - 1];
  const inverseMove = invertMove(lastMove);
  const nextCube = applyMove(session.cube, inverseMove);
  const nextUndoStack = session.undoStack.slice(0, -1);
  const nextRedoStack = [...session.redoStack, lastMove];
  const nextMoveCount = Math.max(0, session.moveCount - 1);
  const nextAssisted =
    session.assisted ||
    (session.mode === 'timed' &&
      (session.timerStatus === 'running' ||
        session.timerStatus === 'paused' ||
        session.isScrambledSession));

  const completion = finalizeIfSolved(
    session,
    nextCube,
    nextMoveCount,
    nextAssisted,
    session.timerStatus === 'solved' ? 'idle' : session.timerStatus,
    session.timerStatus === 'solved' ? null : session.timerStartedAtMs,
    session.elapsedMs,
    nowMs,
  );

  return {
    inverseMove,
    session: {
      ...session,
      cube: nextCube,
      undoStack: nextUndoStack,
      redoStack: nextRedoStack,
      moveCount: nextMoveCount,
      assisted: nextAssisted,
      ...completion,
    },
  };
}

/**
 * Redoes the most recently undone move.
 */
export function redoPlayerMove(
  session: GameSession,
  nowMs: number,
): { session: GameSession; move: CubeMove | null } {
  if (session.redoStack.length === 0) {
    return { session, move: null };
  }

  const redoMove = session.redoStack[session.redoStack.length - 1];
  const nextCube = applyMove(session.cube, redoMove);
  const nextUndoStack = [...session.undoStack, redoMove];
  const nextRedoStack = session.redoStack.slice(0, -1);
  const nextMoveCount = session.moveCount + 1;
  const nextAssisted =
    session.assisted ||
    (session.mode === 'timed' &&
      (session.timerStatus === 'running' ||
        session.timerStatus === 'paused' ||
        session.isScrambledSession));

  let nextTimerStatus = session.timerStatus;
  let nextTimerStartedAtMs = session.timerStartedAtMs;
  if (session.mode === 'timed' && session.timerStatus === 'ready') {
    nextTimerStatus = 'running';
    nextTimerStartedAtMs = nowMs;
  }

  const completion = finalizeIfSolved(
    session,
    nextCube,
    nextMoveCount,
    nextAssisted,
    nextTimerStatus,
    nextTimerStartedAtMs,
    session.elapsedMs,
    nowMs,
  );

  return {
    move: redoMove,
    session: {
      ...session,
      cube: nextCube,
      undoStack: nextUndoStack,
      redoStack: nextRedoStack,
      moveCount: nextMoveCount,
      assisted: nextAssisted,
      ...completion,
    },
  };
}

export function selectCubeStyle(session: GameSession, cubeStyle: CubeStyleId): GameSession {
  if (cubeStyle === session.settings.cubeStyle) return session;
  return { ...session, settings: { ...session.settings, cubeStyle } };
}

export function formatTimeMs(ms: number): string {
  const clamped = Math.max(0, Math.floor(ms));
  const totalTenths = Math.floor(clamped / 100);
  const tenths = totalTenths % 10;
  const totalSeconds = Math.floor(totalTenths / 10);
  const seconds = totalSeconds % 60;
  const minutes = Math.floor(totalSeconds / 60);
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  return `${mm}:${ss}.${tenths}`;
}

// --- Persistence (localStorage with V1 -> V2 seamless Classic records migration) ---

export const STORAGE_KEY_V1 = 'iorirubric_state_v1';

interface SavedPracticeState {
  readonly cube: CubeState;
  readonly viewRot: IntMat3;
  readonly undoStack: readonly CubeMove[];
  readonly redoStack: readonly CubeMove[];
  readonly moveCount: number;
  readonly isScrambledSession: boolean;
}

export interface PersistedPayloadV2 {
  readonly version: 2;
  readonly controlMode: ControlMode;
  readonly settings: GameSettings;
  readonly recordsByMode: RecordsByControlMode;
  readonly tutorialCompleted: boolean;
  readonly savedPractice: SavedPracticeState | null;
}

interface LegacyPersistedPayloadV1 {
  readonly version: 1;
  readonly settings?: Partial<GameSettings>;
  readonly personalBests?: Partial<PersonalBests>;
  readonly tutorialCompleted?: boolean;
  readonly savedPractice?: SavedPracticeState | null;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function sanitizePersonalBests(raw?: Partial<PersonalBests> | null): PersonalBests {
  return {
    bestTimeMs:
      typeof raw?.bestTimeMs === 'number' && raw.bestTimeMs >= 0
        ? raw.bestTimeMs
        : null,
    lowestMoves:
      typeof raw?.lowestMoves === 'number' && raw.lowestMoves > 0
        ? raw.lowestMoves
        : null,
    timedSolvesCount:
      typeof raw?.timedSolvesCount === 'number' && raw.timedSolvesCount >= 0
        ? raw.timedSolvesCount
        : 0,
  };
}

export function serializeSessionForStorage(session: GameSession): string {
  const payload: PersistedPayloadV2 = {
    version: 2,
    controlMode: session.controlMode,
    settings: session.settings,
    recordsByMode: session.recordsByMode,
    tutorialCompleted: session.tutorialCompleted,
    savedPractice:
      session.mode === 'practice'
        ? {
            cube: session.cube,
            viewRot: session.viewRot,
            undoStack: session.undoStack,
            redoStack: session.redoStack,
            moveCount: session.moveCount,
            isScrambledSession: session.isScrambledSession,
          }
        : null,
  };
  return JSON.stringify(payload);
}

export function loadSessionFromStorage(storage: StorageLike | null): GameSession {
  if (!storage) return createInitialSession();
  try {
    const raw = storage.getItem(STORAGE_KEY_V1);
    if (!raw) return createInitialSession();
    const parsed = JSON.parse(raw) as Partial<PersistedPayloadV2> | LegacyPersistedPayloadV1;
    if (!parsed || (parsed.version !== 1 && parsed.version !== 2)) {
      return createInitialSession();
    }

    const settings: GameSettings = {
      cubeStyle: readCubeStyle(parsed.settings?.cubeStyle),
      rotationSpeed:
        parsed.settings?.rotationSpeed === 'fast' ||
        parsed.settings?.rotationSpeed === 'normal' ||
        parsed.settings?.rotationSpeed === 'smooth'
          ? parsed.settings.rotationSpeed
          : DEFAULT_SETTINGS.rotationSpeed,
      reducedMotion: Boolean(parsed.settings?.reducedMotion),
      showControlGuide:
        typeof parsed.settings?.showControlGuide === 'boolean'
          ? parsed.settings.showControlGuide
          : DEFAULT_SETTINGS.showControlGuide,
      soundEnabled: Boolean(parsed.settings?.soundEnabled),
    };

    let controlMode: ControlMode = 'classic';
    let recordsByMode: RecordsByControlMode = DEFAULT_RECORDS_BY_MODE;

    if (parsed.version === 2) {
      const p2 = parsed as Partial<PersistedPayloadV2>;
      controlMode = p2.controlMode === 'manual' ? 'manual' : 'classic';
      recordsByMode = {
        classic: sanitizePersonalBests(p2.recordsByMode?.classic),
        manual: sanitizePersonalBests(p2.recordsByMode?.manual),
      };
    } else {
      // Seamless migration of V1 Classic personal bests
      const p1 = parsed as LegacyPersistedPayloadV1;
      controlMode = 'classic';
      recordsByMode = {
        classic: sanitizePersonalBests(p1.personalBests),
        manual: DEFAULT_PERSONAL_BESTS,
      };
    }

    const base = createInitialSession({
      controlMode,
      settings,
      recordsByMode,
      tutorialCompleted: Boolean(parsed.tutorialCompleted),
    });

    if (parsed.savedPractice) {
      const sp = parsed.savedPractice;
      const cubeValid = sp.cube && validateCubeIntegrity(sp.cube).valid;
      const viewValid = sp.viewRot && isValidRotationMat3(sp.viewRot);
      if (cubeValid && viewValid) {
        return {
          ...base,
          cube: sp.cube,
          viewRot: sp.viewRot,
          undoStack: Array.isArray(sp.undoStack) ? sp.undoStack : [],
          redoStack: Array.isArray(sp.redoStack) ? sp.redoStack : [],
          moveCount: typeof sp.moveCount === 'number' && sp.moveCount >= 0 ? sp.moveCount : 0,
          isScrambledSession: Boolean(sp.isScrambledSession),
        };
      }
    }

    return base;
  } catch {
    return createInitialSession();
  }
}

export function saveSessionToStorage(
  session: GameSession,
  storage: StorageLike | null,
): void {
  if (!storage) return;
  try {
    storage.setItem(STORAGE_KEY_V1, serializeSessionForStorage(session));
  } catch {
    // Ignore storage quota / private browsing errors gracefully
  }
}

/**
 * Helper to create a deterministic cube state from a list of moves (for tests/tutorials).
 */
export function createSessionFromMoves(
  moves: readonly CubeMove[],
  mode: GameMode = 'practice',
  controlMode: ControlMode = 'classic',
): GameSession {
  const base = createInitialSession({ controlMode });
  return {
    ...base,
    mode,
    cube: applyMoves(createSolvedCube(), moves),
    isScrambledSession: true,
    timerStatus: mode === 'timed' ? 'ready' : 'idle',
  };
}
