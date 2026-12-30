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
import { IDENTITY_MAT3, IntMat3, isValidRotationMat3 } from './math';

export type GameMode = 'practice' | 'timed';
export type RotationSpeed = 'fast' | 'normal' | 'smooth';
export type TimerStatus = 'idle' | 'ready' | 'running' | 'solved';

export interface GameSettings {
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

export interface SolveResult {
  readonly mode: GameMode;
  readonly elapsedMs: number;
  readonly moves: number;
  readonly assisted: boolean;
  readonly isNewBestTime: boolean;
  readonly isNewLowestMoves: boolean;
}

export interface GameSession {
  readonly mode: GameMode;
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
  readonly personalBests: PersonalBests;
  readonly settings: GameSettings;
  readonly tutorialCompleted: boolean;
}

export const DEFAULT_SETTINGS: GameSettings = {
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

export const ROTATION_SPEED_MS: Readonly<Record<RotationSpeed, number>> = {
  fast: 115,
  normal: 185,
  smooth: 270,
};

export function createInitialSession(
  overrides?: Partial<Pick<GameSession, 'settings' | 'personalBests' | 'tutorialCompleted'>>,
): GameSession {
  return {
    mode: 'practice',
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
    personalBests: overrides?.personalBests ?? DEFAULT_PERSONAL_BESTS,
    settings: overrides?.settings ?? DEFAULT_SETTINGS,
    tutorialCompleted: overrides?.tutorialCompleted ?? false,
  };
}

/**
 * Computes live elapsed solve time in milliseconds.
 */
export function getCurrentElapsedMs(session: GameSession, nowMs: number): number {
  if (session.timerStatus === 'running' && session.timerStartedAtMs !== null) {
    return Math.max(0, nowMs - session.timerStartedAtMs);
  }
  return session.elapsedMs;
}

/**
 * Returns true if the player has an active solve in progress that would be
 * lost by scrambling, resetting, or switching modes.
 */
export function hasActiveProgress(session: GameSession): boolean {
  if (session.timerStatus === 'running') return true;
  if (session.moveCount > 0 && !isCubeSolved(session.cube)) return true;
  return false;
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
  // Switching to practice keeps cube solved/clean or starts fresh in practice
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
  nowMs: number,
): Pick<
  GameSession,
  'timerStatus' | 'timerStartedAtMs' | 'elapsedMs' | 'lastSolveResult' | 'personalBests' | 'isScrambledSession'
> {
  const solved = isCubeSolved(nextCube);
  const shouldCelebrate =
    solved &&
    nextMoveCount > 0 &&
    (session.isScrambledSession || session.mode === 'practice');

  if (!shouldCelebrate) {
    const elapsed =
      nextTimerStatus === 'running' && nextTimerStartedAtMs !== null
        ? Math.max(0, nowMs - nextTimerStartedAtMs)
        : 0;
    return {
      timerStatus: nextTimerStatus,
      timerStartedAtMs: nextTimerStartedAtMs,
      elapsedMs: elapsed,
      lastSolveResult: null,
      personalBests: session.personalBests,
      isScrambledSession: session.isScrambledSession,
    };
  }

  const finalElapsedMs =
    nextTimerStartedAtMs !== null ? Math.max(0, nowMs - nextTimerStartedAtMs) : 0;

  let personalBests = session.personalBests;
  let isNewBestTime = false;
  let isNewLowestMoves = false;

  // Record unassisted personal bests strictly in Timed Mode
  if (session.mode === 'timed' && session.isScrambledSession) {
    if (!nextAssisted) {
      const prevBestTime = personalBests.bestTimeMs;
      const prevLowestMoves = personalBests.lowestMoves;
      if (prevBestTime === null || finalElapsedMs < prevBestTime) {
        isNewBestTime = true;
      }
      if (prevLowestMoves === null || nextMoveCount < prevLowestMoves) {
        isNewLowestMoves = true;
      }
      personalBests = {
        bestTimeMs: isNewBestTime ? finalElapsedMs : prevBestTime,
        lowestMoves: isNewLowestMoves ? nextMoveCount : prevLowestMoves,
        timedSolvesCount: personalBests.timedSolvesCount + 1,
      };
    }
  }

  const result: SolveResult = {
    mode: session.mode,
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
    personalBests,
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

  if (session.mode === 'timed' && session.timerStatus === 'ready') {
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
    (session.mode === 'timed' && (session.timerStatus === 'running' || session.isScrambledSession));

  const completion = finalizeIfSolved(
    session,
    nextCube,
    nextMoveCount,
    nextAssisted,
    session.timerStatus === 'solved' ? 'idle' : session.timerStatus,
    session.timerStatus === 'solved' ? null : session.timerStartedAtMs,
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
    (session.mode === 'timed' && (session.timerStatus === 'running' || session.isScrambledSession));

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

// --- Persistence (localStorage) ---

export const STORAGE_KEY_V1 = 'iorirubric_state_v1';

export interface PersistedPayload {
  readonly version: 1;
  readonly settings: GameSettings;
  readonly personalBests: PersonalBests;
  readonly tutorialCompleted: boolean;
  readonly savedPractice: {
    readonly cube: CubeState;
    readonly viewRot: IntMat3;
    readonly undoStack: readonly CubeMove[];
    readonly redoStack: readonly CubeMove[];
    readonly moveCount: number;
    readonly isScrambledSession: boolean;
  } | null;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function serializeSessionForStorage(session: GameSession): string {
  const payload: PersistedPayload = {
    version: 1,
    settings: session.settings,
    personalBests: session.personalBests,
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
    const parsed = JSON.parse(raw) as Partial<PersistedPayload>;
    if (!parsed || parsed.version !== 1) return createInitialSession();

    const settings: GameSettings = {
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

    const personalBests: PersonalBests = {
      bestTimeMs:
        typeof parsed.personalBests?.bestTimeMs === 'number' &&
        parsed.personalBests.bestTimeMs >= 0
          ? parsed.personalBests.bestTimeMs
          : null,
      lowestMoves:
        typeof parsed.personalBests?.lowestMoves === 'number' &&
        parsed.personalBests.lowestMoves > 0
          ? parsed.personalBests.lowestMoves
          : null,
      timedSolvesCount:
        typeof parsed.personalBests?.timedSolvesCount === 'number' &&
        parsed.personalBests.timedSolvesCount >= 0
          ? parsed.personalBests.timedSolvesCount
          : 0,
    };

    const base = createInitialSession({
      settings,
      personalBests,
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
): GameSession {
  const base = createInitialSession();
  return {
    ...base,
    mode,
    cube: applyMoves(createSolvedCube(), moves),
    isScrambledSession: true,
    timerStatus: mode === 'timed' ? 'ready' : 'idle',
  };
}
