import { useCallback, useEffect, useRef, useState } from 'react';
import {
  GridKey,
  ModifierState,
  ScreenMove,
  ViewDirection,
  applyViewTurn,
  extractGridKey,
  projectScreenMoveToCube,
  resolveGridKeyMove,
  resolveKeyboardEvent,
  resolveViewTurn,
} from './engine/controls';
import {
  ControlMode,
  GRID_KEY_FRONT_COORD,
  ManualPendingSelection,
  handleManualAltChange,
  stepManualInput,
} from './engine/manualControls';
import { isCubeSolved } from './engine/cube';
import { IDENTITY_MAT3 } from './engine/math';
import {
  GameMode,
  GameSession,
  GameSettings,
  ROTATION_SPEED_MS,
  applyPlayerMove,
  applyViewRotationToSession,
  clearPersonalBestsForMode,
  getCurrentElapsedMs,
  hasActiveProgress,
  loadSessionFromStorage,
  needsConfirmForControlModeSwitch,
  pauseSessionTimer,
  redoPlayerMove,
  resetToSolved,
  resumeSessionTimer,
  saveSessionToStorage,
  startNewScramble,
  switchControlMode,
  switchGameMode,
  undoPlayerMove,
} from './engine/gameSession';
import { soundFx } from './engine/audio';
import { CubeScene } from './renderer/CubeScene';
import {
  CubeSurfaceHit,
  FACE_ROTATE_THRESHOLDS,
  FaceTangentProjection,
  Vec2,
  buildViewTurnsFromSnap,
  resolveMouseFaceRotation,
  resolveMouseLayerDrag,
  resolveShiftViewDrag,
  wrapAngleDelta,
} from './engine/mouseControls';
import { TitleOverlay } from './components/TitleOverlay';
import { TopHud } from './components/TopHud';
import { KeyboardGuide } from './components/KeyboardGuide';
import { TutorialBanner, getTutorialSteps } from './components/TutorialBanner';
import { HelpModal } from './components/HelpModal';
import { SettingsModal } from './components/SettingsModal';
import { PauseModal } from './components/PauseModal';
import { ConfirmModal } from './components/ConfirmModal';
import { SolvedModal } from './components/SolvedModal';
import { DragIndicator, DragIndicatorState } from './components/DragIndicator';

type ScreenPhase = 'title' | 'playing';
type ActiveModal = 'none' | 'help' | 'settings' | 'pause' | 'solved';

interface PendingConfirm {
  title: string;
  message: string;
  confirmLabel: string;
  action: () => void;
}

type ActiveMouseDrag =
  | {
      kind: 'layer';
      pointerId: number;
      startX: number;
      startY: number;
      hit: CubeSurfaceHit;
      tangents: FaceTangentProjection;
      wide: boolean;
      resolvedMove: ScreenMove | null;
      canCommit: boolean;
    }
  | {
      kind: 'face';
      pointerId: number;
      startX: number;
      startY: number;
      hit: CubeSurfaceHit;
      center2D: Vec2;
      wide: boolean;
      lastX: number;
      lastY: number;
      lastAngle: number | null;
      accumAngle: number;
      arcTravelPx: number;
      resolvedMove: ScreenMove | null;
      canCommit: boolean;
    }
  | {
      kind: 'view';
      pointerId: number;
      startX: number;
      startY: number;
      lockedAxis: 'horizontal' | 'vertical' | null;
      snapDirection: ViewDirection | null;
      snapSteps: 0 | 1 | 2;
    };

function getInitialPhase(): ScreenPhase {
  if (typeof window === 'undefined') return 'title';
  const params = new URLSearchParams(window.location.search);
  return params.get('autostart') === '1' ? 'playing' : 'title';
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  return false;
}

export default function App() {
  const [session, setSession] = useState<GameSession>(() =>
    loadSessionFromStorage(typeof window !== 'undefined' ? window.localStorage : null),
  );
  const [phase, setPhase] = useState<ScreenPhase>(getInitialPhase);
  const [activeModal, setActiveModal] = useState<ActiveModal>('none');
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null);

  // Interactive tutorial state
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [tutorialStep, setTutorialStep] = useState(0);
  const [tutorialStepDone, setTutorialStepDone] = useState(false);

  // Live visual feedback states for the 3x3 keyboard guide & Manual Mode two-key sequence
  const [physicalMods, setPhysicalMods] = useState<ModifierState>({ shift: false, alt: false });
  const [touchMods, setTouchMods] = useState<ModifierState>({ shift: false, alt: false });
  const [manualPending, setManualPending] = useState<ManualPendingSelection | null>(null);
  const [activeKey, setActiveKey] = useState<GridKey | null>(null);
  const [activeViewDir, setActiveViewDir] = useState<ViewDirection | null>(null);
  const [dragIndicator, setDragIndicator] = useState<DragIndicatorState | null>(null);

  // Throttled timer display (10Hz only while timer is running)
  const [displayElapsedMs, setDisplayElapsedMs] = useState<number>(session.elapsedMs);

  // Stable refs so WebGL scene mounts once and keyboard/mouse listeners always see latest state
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<CubeScene | null>(null);
  const sessionRef = useRef<GameSession>(session);
  const phaseRef = useRef<ScreenPhase>(phase);
  const activeModalRef = useRef<ActiveModal>(activeModal);
  const pendingConfirmRef = useRef<PendingConfirm | null>(pendingConfirm);
  const physicalModsRef = useRef<ModifierState>(physicalMods);
  const touchModsRef = useRef<ModifierState>(touchMods);
  const manualPendingRef = useRef<ManualPendingSelection | null>(manualPending);
  const activeDragRef = useRef<ActiveMouseDrag | null>(null);
  const suppressContextMenuRef = useRef<boolean>(false);
  const lastHoverRaycastAtRef = useRef<number>(0);
  const tutorialOpenRef = useRef<boolean>(tutorialOpen);
  const tutorialStepRef = useRef<number>(tutorialStep);
  const activeKeyTimerRef = useRef<number>(0);
  const activeViewTimerRef = useRef<number>(0);

  sessionRef.current = session;
  phaseRef.current = phase;
  activeModalRef.current = activeModal;
  pendingConfirmRef.current = pendingConfirm;
  physicalModsRef.current = physicalMods;
  touchModsRef.current = touchMods;
  manualPendingRef.current = manualPending;
  tutorialOpenRef.current = tutorialOpen;
  tutorialStepRef.current = tutorialStep;

  const effectiveModifiers: ModifierState = {
    shift: physicalMods.shift || touchMods.shift,
    alt: physicalMods.alt || touchMods.alt,
  };

  // Mirror state machine onto document.body.dataset.state for accessibility & testing
  useEffect(() => {
    if (phase === 'title') {
      document.body.dataset.state = 'title';
    } else if (activeModal === 'solved') {
      document.body.dataset.state = 'solved';
    } else if (activeModal === 'pause') {
      document.body.dataset.state = 'paused';
    } else {
      document.body.dataset.state = 'playing';
    }
  }, [phase, activeModal]);

  // Keep procedural audio mute state synchronized
  useEffect(() => {
    soundFx.setEnabled(session.settings.soundEnabled);
  }, [session.settings.soundEnabled]);

  // Persist settings, control mode, separate records, tutorial completion, and practice progress
  useEffect(() => {
    saveSessionToStorage(session, window.localStorage);
  }, [session]);

  // Mount Three.js WebGL scene ONCE
  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;

    const initial = sessionRef.current;
    const cubeScene = new CubeScene(host, initial.cube, initial.viewRot, {
      speedMs: ROTATION_SPEED_MS[initial.settings.rotationSpeed],
      reducedMotion: initial.settings.reducedMotion,
    });
    sceneRef.current = cubeScene;

    return () => {
      cubeScene.dispose();
      sceneRef.current = null;
    };
  }, []);

  // Sync renderer speed & reduced motion options whenever settings change
  useEffect(() => {
    sceneRef.current?.setOptions({
      speedMs: ROTATION_SPEED_MS[session.settings.rotationSpeed],
      reducedMotion: session.settings.reducedMotion,
    });
  }, [session.settings.rotationSpeed, session.settings.reducedMotion]);

  // Sync Manual Mode 3D starting-position highlight on the visible front face
  useEffect(() => {
    if (phase !== 'playing' || session.controlMode !== 'manual' || !manualPending) {
      sceneRef.current?.setSelectedPositionHighlight(null, false);
      return;
    }
    sceneRef.current?.setSelectedPositionHighlight(
      GRID_KEY_FRONT_COORD[manualPending.startKey],
      manualPending.wide,
    );
  }, [phase, session.controlMode, manualPending]);

  // Update timer readout at 10Hz ONLY when Timed Mode is actively running
  useEffect(() => {
    if (session.timerStatus !== 'running') {
      setDisplayElapsedMs(session.elapsedMs);
      return;
    }
    setDisplayElapsedMs(getCurrentElapsedMs(session, performance.now()));
    const id = window.setInterval(() => {
      setDisplayElapsedMs(getCurrentElapsedMs(sessionRef.current, performance.now()));
    }, 100);
    return () => window.clearInterval(id);
  }, [session.timerStatus, session.timerStartedAtMs, session.elapsedMs]);

  const clearManualPending = useCallback(() => {
    manualPendingRef.current = null;
    setManualPending(null);
    sceneRef.current?.setSelectedPositionHighlight(null, false);
    sceneRef.current?.setPreviewHighlight(null);
  }, []);

  const flashGridKey = useCallback((key: GridKey) => {
    window.clearTimeout(activeKeyTimerRef.current);
    setActiveKey(key);
    activeKeyTimerRef.current = window.setTimeout(() => setActiveKey(null), 160);
  }, []);

  const flashViewDir = useCallback((dir: ViewDirection) => {
    window.clearTimeout(activeViewTimerRef.current);
    setActiveViewDir(dir);
    activeViewTimerRef.current = window.setTimeout(() => setActiveViewDir(null), 160);
  }, []);

  const checkTutorialProgress = useCallback(
    (category: 'horizontal' | 'vertical' | 'front' | 'wide' | 'view') => {
      if (!tutorialOpenRef.current) return;
      const steps = getTutorialSteps(sessionRef.current.controlMode);
      const stepDef = steps[tutorialStepRef.current];
      if (stepDef && stepDef.id === category) {
        setTutorialStepDone(true);
      }
    },
    [],
  );

  const cancelActiveMouseDrag = useCallback(() => {
    const drag = activeDragRef.current;
    if (!drag) return;
    activeDragRef.current = null;
    setDragIndicator(null);

    const scene = sceneRef.current;
    if (scene) {
      const canvas = scene.getCanvasElement();
      try {
        if (canvas.hasPointerCapture(drag.pointerId)) {
          canvas.releasePointerCapture(drag.pointerId);
        }
      } catch {
        // Ignore if capture already released
      }
      canvas.style.cursor = physicalModsRef.current.shift ? 'move' : 'default';
      scene.setPreviewHighlight(null);
      scene.setHoverStickerHighlight(null);
      if (drag.kind === 'view') {
        scene.setShiftViewDragPreview(null, 0);
      }
    }
  }, []);

  const openModalSafely = useCallback(
    (modal: Exclude<ActiveModal, 'none'>) => {
      cancelActiveMouseDrag();
      clearManualPending();
      sceneRef.current?.setHoverStickerHighlight(null);
      if (modal === 'pause') {
        const paused = pauseSessionTimer(sessionRef.current, performance.now());
        if (paused !== sessionRef.current) {
          sessionRef.current = paused;
          setSession(paused);
        }
      }
      setActiveModal(modal);
    },
    [cancelActiveMouseDrag, clearManualPending],
  );

  const closeModalAndResume = useCallback(() => {
    setActiveModal('none');
    if (sessionRef.current.timerStatus === 'paused') {
      const resumed = resumeSessionTimer(sessionRef.current, performance.now());
      sessionRef.current = resumed;
      setSession(resumed);
    }
  }, []);

  const executeScreenMove = useCallback(
    (screenMove: ScreenMove, options?: { flashKey?: boolean }) => {
      const current = sessionRef.current;
      const now = performance.now();
      const cubeMove = projectScreenMoveToCube(screenMove, current.viewRot);
      const next = applyPlayerMove(current, cubeMove, now);

      sessionRef.current = next;
      setSession(next);
      if (options?.flashKey !== false) {
        flashGridKey(screenMove.key);
      }
      sceneRef.current?.enqueueMove(cubeMove, current.cube, next.cube, screenMove);
      soundFx.playTurn(screenMove.isWide);
      checkTutorialProgress(screenMove.category);

      if (next.lastSolveResult) {
        cancelActiveMouseDrag();
        clearManualPending();
        sceneRef.current?.triggerSolvedPulse();
        soundFx.playSolved();
        setActiveModal('solved');
      }
    },
    [flashGridKey, checkTutorialProgress, cancelActiveMouseDrag, clearManualPending],
  );

  const handleManualGridKeyPress = useCallback(
    (key: GridKey, effectiveAlt: boolean) => {
      const outcome = stepManualInput(manualPendingRef.current, key, effectiveAlt);
      if (outcome.status === 'selected') {
        manualPendingRef.current = outcome.pending;
        setManualPending(outcome.pending);
        return;
      }
      if (outcome.status === 'resolved') {
        clearManualPending();
        executeScreenMove(outcome.move);
        return;
      }
      if (outcome.status === 'cancelled') {
        clearManualPending();
      }
    },
    [clearManualPending, executeScreenMove],
  );

  const executeViewDirection = useCallback(
    (dir: ViewDirection) => {
      clearManualPending();
      const current = sessionRef.current;
      const viewTurn = resolveViewTurn(dir);
      const nextView = applyViewTurn(current.viewRot, viewTurn);
      const next = applyViewRotationToSession(current, nextView);

      sessionRef.current = next;
      setSession(next);
      flashViewDir(dir);
      sceneRef.current?.enqueueViewTurn(nextView);
      soundFx.playViewRotate();
      checkTutorialProgress('view');
    },
    [clearManualPending, flashViewDir, checkTutorialProgress],
  );

  const executeResetView = useCallback(() => {
    clearManualPending();
    const current = sessionRef.current;
    const next = applyViewRotationToSession(current, IDENTITY_MAT3);
    sessionRef.current = next;
    setSession(next);
    sceneRef.current?.enqueueViewTurn(IDENTITY_MAT3);
    soundFx.playViewRotate();
  }, [clearManualPending]);

  const executeUndo = useCallback(() => {
    clearManualPending();
    const current = sessionRef.current;
    const { session: next, inverseMove } = undoPlayerMove(current, performance.now());
    if (!inverseMove) return;

    sessionRef.current = next;
    setSession(next);
    sceneRef.current?.enqueueMove(inverseMove, current.cube, next.cube);
    soundFx.playUndo();

    if (next.lastSolveResult) {
      sceneRef.current?.triggerSolvedPulse();
      soundFx.playSolved();
      setActiveModal('solved');
    }
  }, [clearManualPending]);

  const executeRedo = useCallback(() => {
    clearManualPending();
    const current = sessionRef.current;
    const { session: next, move } = redoPlayerMove(current, performance.now());
    if (!move) return;

    sessionRef.current = next;
    setSession(next);
    sceneRef.current?.enqueueMove(move, current.cube, next.cube);
    soundFx.playTurn(move.layers.length > 1);

    if (next.lastSolveResult) {
      sceneRef.current?.triggerSolvedPulse();
      soundFx.playSolved();
      setActiveModal('solved');
    }
  }, [clearManualPending]);

  const performScrambleNow = useCallback(() => {
    clearManualPending();
    const current = sessionRef.current;
    const { session: next } = startNewScramble(current, 20);
    sessionRef.current = next;
    setSession(next);
    setActiveModal('none');
    setDisplayElapsedMs(0);
    sceneRef.current?.syncImmediate(next.cube, next.viewRot);
    soundFx.playTurn(true);
  }, [clearManualPending]);

  const requestNewScramble = useCallback(() => {
    clearManualPending();
    if (hasActiveProgress(sessionRef.current)) {
      setPendingConfirm({
        title: 'Start a new scramble?',
        message: 'Your current solve progress will be discarded.',
        confirmLabel: 'New Scramble',
        action: () => {
          setPendingConfirm(null);
          performScrambleNow();
        },
      });
      return;
    }
    performScrambleNow();
  }, [clearManualPending, performScrambleNow]);

  const performResetCubeNow = useCallback(() => {
    clearManualPending();
    const next = resetToSolved(sessionRef.current);
    sessionRef.current = next;
    setSession(next);
    setActiveModal('none');
    setDisplayElapsedMs(0);
    sceneRef.current?.syncImmediate(next.cube, next.viewRot);
    soundFx.playUndo();
  }, [clearManualPending]);

  const requestResetCube = useCallback(() => {
    clearManualPending();
    if (hasActiveProgress(sessionRef.current)) {
      setPendingConfirm({
        title: 'Reset cube to solved?',
        message: 'Your current progress and move history will be cleared.',
        confirmLabel: 'Reset Cube',
        action: () => {
          setPendingConfirm(null);
          performResetCubeNow();
        },
      });
      return;
    }
    performResetCubeNow();
  }, [clearManualPending, performResetCubeNow]);

  const performSwitchMode = useCallback(
    (nextMode: GameMode) => {
      clearManualPending();
      const current = sessionRef.current;
      if (current.mode === nextMode) return;
      const { session: next } = switchGameMode(current, nextMode);
      sessionRef.current = next;
      setSession(next);
      setActiveModal('none');
      setDisplayElapsedMs(0);
      sceneRef.current?.syncImmediate(next.cube, next.viewRot);
    },
    [clearManualPending],
  );

  const requestSwitchMode = useCallback(
    (nextMode: GameMode) => {
      clearManualPending();
      if (sessionRef.current.mode === nextMode) return;
      if (hasActiveProgress(sessionRef.current)) {
        setPendingConfirm({
          title: `Switch to ${nextMode === 'timed' ? 'Timed' : 'Practice'} Mode?`,
          message:
            nextMode === 'timed'
              ? 'Switching to Timed Mode will discard current progress and generate a fresh scramble.'
              : 'Switching to Practice Mode will stop your current timed solve.',
          confirmLabel: 'Switch Mode',
          action: () => {
            setPendingConfirm(null);
            performSwitchMode(nextMode);
          },
        });
        return;
      }
      performSwitchMode(nextMode);
    },
    [clearManualPending, performSwitchMode],
  );

  const performSwitchControlMode = useCallback(
    (nextControlMode: ControlMode) => {
      clearManualPending();
      setTouchMods({ shift: false, alt: false });
      const current = sessionRef.current;
      if (current.controlMode === nextControlMode) return;
      const { session: next, scrambled } = switchControlMode(current, nextControlMode);
      sessionRef.current = next;
      setSession(next);
      if (tutorialOpenRef.current) {
        setTutorialStep(0);
        setTutorialStepDone(false);
      }
      if (scrambled) {
        setActiveModal('none');
        setDisplayElapsedMs(0);
        sceneRef.current?.syncImmediate(next.cube, next.viewRot);
      }
    },
    [clearManualPending],
  );

  const requestSwitchControlMode = useCallback(
    (nextControlMode: ControlMode) => {
      clearManualPending();
      if (sessionRef.current.controlMode === nextControlMode) return;
      if (needsConfirmForControlModeSwitch(sessionRef.current)) {
        const label = nextControlMode === 'manual' ? 'Manual Mode' : 'Classic Mode';
        setPendingConfirm({
          title: `Switch to ${label}?`,
          message:
            'Changing control modes during an active timed solve will start a fresh timed scramble so records stay separate and fair.',
          confirmLabel: `Switch & Scramble`,
          action: () => {
            setPendingConfirm(null);
            performSwitchControlMode(nextControlMode);
          },
        });
        return;
      }
      performSwitchControlMode(nextControlMode);
    },
    [clearManualPending, performSwitchControlMode],
  );

  const handleStartPlay = useCallback(() => {
    clearManualPending();
    setPhase('playing');
    document.body.dataset.state = 'playing';
    if (sessionRef.current.timerStatus === 'paused') {
      const resumed = resumeSessionTimer(sessionRef.current, performance.now());
      sessionRef.current = resumed;
      setSession(resumed);
    }
  }, [clearManualPending]);

  const handleStartTutorial = useCallback(() => {
    clearManualPending();
    setPhase('playing');
    document.body.dataset.state = 'playing';
    setTutorialOpen(true);
    setTutorialStep(0);
    setTutorialStepDone(false);
    // Ensure control guide is visible during tutorial
    setSession((prev) =>
      prev.settings.showControlGuide
        ? prev
        : { ...prev, settings: { ...prev.settings, showControlGuide: true } },
    );
  }, [clearManualPending]);

  const handleTutorialNext = useCallback(() => {
    const steps = getTutorialSteps(sessionRef.current.controlMode);
    if (tutorialStepRef.current >= steps.length - 1) {
      setTutorialOpen(false);
      setSession((prev) => ({ ...prev, tutorialCompleted: true }));
    } else {
      setTutorialStep((s) => s + 1);
      setTutorialStepDone(false);
    }
  }, []);

  const handleUpdateSettings = useCallback((nextSettings: GameSettings) => {
    setSession((prev) => ({ ...prev, settings: nextSettings }));
  }, []);

  const handleClearRecordsForMode = useCallback((mode: ControlMode) => {
    setSession((prev) => clearPersonalBestsForMode(prev, mode));
  }, []);

  const handleToggleTouchAlt = useCallback(() => {
    setTouchMods((prev) => {
      const nextTouchAlt = !prev.alt;
      const nextEffectiveAlt = physicalModsRef.current.alt || nextTouchAlt;
      if (sessionRef.current.controlMode === 'manual' && manualPendingRef.current) {
        const reconciled = handleManualAltChange(manualPendingRef.current, nextEffectiveAlt);
        if (!reconciled) {
          clearManualPending();
        }
      }
      return { ...prev, alt: nextTouchAlt };
    });
  }, [clearManualPending]);

  const handleTriggerGridKeyFromUI = useCallback(
    (key: GridKey) => {
      const mods: ModifierState = {
        shift: physicalModsRef.current.shift || touchModsRef.current.shift,
        alt: physicalModsRef.current.alt || touchModsRef.current.alt,
      };
      if (sessionRef.current.controlMode === 'manual') {
        handleManualGridKeyPress(key, mods.alt);
        return;
      }
      const move = resolveGridKeyMove(key, mods);
      if (move) {
        executeScreenMove(move);
      }
    },
    [handleManualGridKeyPress, executeScreenMove],
  );

  const handleExecuteShortcutFromHelp = useCallback(
    (key: GridKey, mods: ModifierState) => {
      const move = resolveGridKeyMove(key, mods);
      if (move) {
        closeModalAndResume();
        executeScreenMove(move);
      }
    },
    [closeModalAndResume, executeScreenMove],
  );

  const handleExecuteScreenMoveFromHelp = useCallback(
    (move: ScreenMove) => {
      closeModalAndResume();
      executeScreenMove(move);
    },
    [closeModalAndResume, executeScreenMove],
  );

  // Global keyboard handler supporting both Classic Mode and Manual Mode with full input safety
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableTarget(e.target)) return;

      // Track live Shift / Alt held state
      if (e.key === 'Shift' || e.shiftKey) {
        setPhysicalMods((prev) => (prev.shift ? prev : { ...prev, shift: true }));
        const scene = sceneRef.current;
        if (scene && phaseRef.current === 'playing' && !activeDragRef.current) {
          scene.setHoverStickerHighlight(null);
          scene.getCanvasElement().style.cursor = 'move';
        }
      }
      if (e.key === 'Alt' || e.altKey) {
        setPhysicalMods((prev) => (prev.alt ? prev : { ...prev, alt: true }));
        // If Alt is pressed mid-single Manual sequence, cancel the single selection safely
        if (
          sessionRef.current.controlMode === 'manual' &&
          manualPendingRef.current &&
          !manualPendingRef.current.wide
        ) {
          clearManualPending();
        }
        // If Alt is newly pressed mid-non-wide mouse drag, cancel cleanly
        if (
          activeDragRef.current &&
          (activeDragRef.current.kind === 'layer' || activeDragRef.current.kind === 'face') &&
          !activeDragRef.current.wide
        ) {
          cancelActiveMouseDrag();
        }
      }

      // Title screen start handshake: Enter or Space enters gameplay
      if (phaseRef.current === 'title') {
        if (e.code === 'Enter' || e.code === 'Space' || e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleStartPlay();
        }
        return;
      }

      // Escape priority:
      // 1. Confirmation dialog -> cancel confirm
      // 2. Active modal -> close modal (and resume paused timer)
      // 3. Active mouse drag -> cancel incomplete mouse drag cleanly
      // 4. Pending Manual sequence -> cancel pending sequence ONLY (before pause menu)
      // 5. Otherwise -> open Pause menu (and pause Timed timer if running)
      if (e.key === 'Escape') {
        e.preventDefault();
        if (pendingConfirmRef.current) {
          setPendingConfirm(null);
          return;
        }
        if (activeModalRef.current !== 'none') {
          closeModalAndResume();
          return;
        }
        if (activeDragRef.current) {
          cancelActiveMouseDrag();
          return;
        }
        if (sessionRef.current.controlMode === 'manual' && manualPendingRef.current) {
          clearManualPending();
          return;
        }
        openModalSafely('pause');
        return;
      }

      // Ignore cube shortcuts while a dialog or an active mouse drag is open
      if (
        pendingConfirmRef.current ||
        activeModalRef.current !== 'none' ||
        activeDragRef.current !== null
      ) {
        return;
      }

      const mode = sessionRef.current.controlMode;

      // Manual Mode keyboard pipeline
      if (mode === 'manual') {
        const gridKey = extractGridKey({ code: e.code, key: e.key });

        // Ignore OS key repeat strictly; still suppress defaults for handled keys
        if (e.repeat) {
          if (
            gridKey ||
            e.key.startsWith('Arrow') ||
            e.code === 'Space' ||
            ((e.ctrlKey || e.metaKey) &&
              (e.code === 'KeyZ' || e.code === 'KeyY'))
          ) {
            e.preventDefault();
          }
          return;
        }

        // Preserve Ctrl+Z / Ctrl+Y undo & redo
        if ((e.ctrlKey || e.metaKey) && !e.altKey) {
          const lower = e.key.toLowerCase();
          if (e.code === 'KeyZ' || lower === 'z') {
            e.preventDefault();
            if (e.shiftKey) {
              executeRedo();
            } else {
              executeUndo();
            }
            return;
          }
          if (e.code === 'KeyY' || lower === 'y') {
            e.preventDefault();
            executeRedo();
            return;
          }
          return;
        }

        // Preserve Arrow-key whole-cube viewing rotation (clears pending sequence)
        if (!e.altKey && !e.ctrlKey && !e.metaKey) {
          if (e.key === 'ArrowLeft') {
            e.preventDefault();
            executeViewDirection('left');
            return;
          }
          if (e.key === 'ArrowRight') {
            e.preventDefault();
            executeViewDirection('right');
            return;
          }
          if (e.key === 'ArrowUp') {
            e.preventDefault();
            executeViewDirection('up');
            return;
          }
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            executeViewDirection('down');
            return;
          }
        }

        // Preserve Space scramble
        if (
          (e.code === 'Space' || e.key === ' ') &&
          !e.altKey &&
          !e.ctrlKey &&
          !e.metaKey &&
          !e.shiftKey
        ) {
          e.preventDefault();
          requestNewScramble();
          return;
        }

        // Manual Mode sequential grid keys (no Shift allowed; Alt held for wide turns)
        if (gridKey && !e.ctrlKey && !e.metaKey) {
          if (e.shiftKey) {
            // Unspecified combination in Manual Mode -> do nothing
            return;
          }
          e.preventDefault();
          const effectiveAlt = e.altKey || touchModsRef.current.alt;
          handleManualGridKeyPress(gridKey, effectiveAlt);
          return;
        }

        return;
      }

      // Classic Mode keyboard pipeline (preserved identically)
      if (e.repeat) {
        const repeatedAction = resolveKeyboardEvent(e);
        if (repeatedAction) e.preventDefault();
        return;
      }

      const action = resolveKeyboardEvent({
        code: e.code,
        key: e.key,
        shiftKey: e.shiftKey || touchModsRef.current.shift,
        altKey: e.altKey || touchModsRef.current.alt,
        ctrlKey: e.ctrlKey,
        metaKey: e.metaKey,
      });

      if (!action) return;

      // Prevent browser defaults ONLY for handled IoriRubric shortcuts
      e.preventDefault();

      if (action.type === 'move') {
        executeScreenMove(action.move);
      } else if (action.type === 'view') {
        executeViewDirection(action.view.direction);
      } else if (action.type === 'undo') {
        executeUndo();
      } else if (action.type === 'redo') {
        executeRedo();
      } else if (action.type === 'scramble') {
        requestNewScramble();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Shift' || !e.shiftKey) {
        const nextShift = e.key === 'Shift' ? false : e.shiftKey;
        setPhysicalMods((prev) =>
          prev.shift !== nextShift ? { ...prev, shift: nextShift } : prev,
        );
        // Releasing Shift mid-view drag safely cancels and snaps back
        if (!nextShift && activeDragRef.current?.kind === 'view') {
          cancelActiveMouseDrag();
        } else if (!nextShift && !activeDragRef.current && sceneRef.current) {
          sceneRef.current.getCanvasElement().style.cursor = 'default';
        }
      }
      if (e.key === 'Alt' || !e.altKey) {
        const nextPhysicalAlt = e.key === 'Alt' ? false : e.altKey;
        setPhysicalMods((prev) =>
          prev.alt !== nextPhysicalAlt ? { ...prev, alt: nextPhysicalAlt } : prev,
        );
        const nextEffectiveAlt = nextPhysicalAlt || touchModsRef.current.alt;
        // Critical Manual Mode safety: releasing Alt before finishing a wide sequence cancels it
        if (sessionRef.current.controlMode === 'manual' && manualPendingRef.current) {
          const reconciled = handleManualAltChange(manualPendingRef.current, nextEffectiveAlt);
          if (!reconciled) {
            clearManualPending();
          }
        }
        // Critical Mouse wide-drag safety: releasing Alt before completing cancels instead of single turn
        if (
          activeDragRef.current &&
          (activeDragRef.current.kind === 'layer' || activeDragRef.current.kind === 'face') &&
          activeDragRef.current.wide &&
          !nextEffectiveAlt
        ) {
          cancelActiveMouseDrag();
        }
      }
    };

    const clearOnFocusLoss = () => {
      setPhysicalMods({ shift: false, alt: false });
      if (activeDragRef.current) {
        cancelActiveMouseDrag();
      }
      if (manualPendingRef.current) {
        clearManualPending();
      }
      sceneRef.current?.setHoverStickerHighlight(null);
    };

    const onVisibilityChange = () => {
      if (document.hidden) clearOnFocusLoss();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearOnFocusLoss);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearOnFocusLoss);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [
    handleStartPlay,
    closeModalAndResume,
    clearManualPending,
    cancelActiveMouseDrag,
    openModalSafely,
    handleManualGridKeyPress,
    executeScreenMove,
    executeViewDirection,
    executeUndo,
    executeRedo,
    requestNewScramble,
  ]);

  // Native Three.js mouse controls (left-drag layers, right-drag face rotation, Alt wide, Shift view)
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    const canvas = scene.getCanvasElement();

    const updateIdleCursorAndHover = (clientX: number, clientY: number, shiftHeld: boolean) => {
      if (
        phaseRef.current !== 'playing' ||
        activeModalRef.current !== 'none' ||
        pendingConfirmRef.current
      ) {
        scene.setHoverStickerHighlight(null);
        canvas.style.cursor = 'default';
        return;
      }

      if (shiftHeld) {
        scene.setHoverStickerHighlight(null);
        canvas.style.cursor = 'move';
        return;
      }

      const hit = scene.raycastCubeSurface(clientX, clientY);
      scene.setHoverStickerHighlight(hit);
      canvas.style.cursor = hit ? 'grab' : 'default';
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      if (
        phaseRef.current !== 'playing' ||
        activeModalRef.current !== 'none' ||
        pendingConfirmRef.current
      ) {
        return;
      }
      if (activeDragRef.current !== null) return;

      // Priority 1: Shift + Left-Click anywhere in 3D viewport -> Whole-cube view drag
      if (e.button === 0 && e.shiftKey) {
        e.preventDefault();
        clearManualPending();
        scene.setHoverStickerHighlight(null);
        try {
          canvas.setPointerCapture(e.pointerId);
        } catch {
          // Ignore synthetic pointer events without active capture
        }
        activeDragRef.current = {
          kind: 'view',
          pointerId: e.pointerId,
          startX: e.clientX,
          startY: e.clientY,
          lockedAxis: null,
          snapDirection: null,
          snapSteps: 0,
        };
        canvas.style.cursor = 'grabbing';
        setDragIndicator({
          kind: 'view',
          x: e.clientX,
          y: e.clientY,
          snapDirection: null,
          snapSteps: 0,
        });
        return;
      }

      // Priority 2: Left-Click on a sticker -> Row/Column layer drag (Alt for wide)
      if (e.button === 0 && !e.shiftKey) {
        const hit = scene.raycastCubeSurface(e.clientX, e.clientY);
        if (!hit) return;
        e.preventDefault();
        clearManualPending();
        scene.setHoverStickerHighlight(null);
        try {
          canvas.setPointerCapture(e.pointerId);
        } catch {
          // Ignore synthetic events
        }
        const tangents = scene.projectFaceTangents(hit);
        const wide = e.altKey || touchModsRef.current.alt;
        activeDragRef.current = {
          kind: 'layer',
          pointerId: e.pointerId,
          startX: e.clientX,
          startY: e.clientY,
          hit,
          tangents,
          wide,
          resolvedMove: null,
          canCommit: false,
        };
        canvas.style.cursor = 'grabbing';
        return;
      }

      // Priority 3: Right-Click on a cube face -> Angular face rotation (Alt for front two layers)
      if (e.button === 2 && !e.shiftKey) {
        const hit = scene.raycastCubeSurface(e.clientX, e.clientY);
        if (!hit) return;
        e.preventDefault();
        suppressContextMenuRef.current = true;
        clearManualPending();
        scene.setHoverStickerHighlight(null);
        try {
          canvas.setPointerCapture(e.pointerId);
        } catch {
          // Ignore synthetic events
        }
        const center2D = scene.projectFaceCenter2D(hit.faceNormal);
        const r = Math.hypot(e.clientX - center2D.x, e.clientY - center2D.y);
        const initialAngle =
          r >= FACE_ROTATE_THRESHOLDS.minRadiusPx
            ? Math.atan2(e.clientY - center2D.y, e.clientX - center2D.x)
            : null;
        const wide = e.altKey || touchModsRef.current.alt;
        activeDragRef.current = {
          kind: 'face',
          pointerId: e.pointerId,
          startX: e.clientX,
          startY: e.clientY,
          hit,
          center2D,
          wide,
          lastX: e.clientX,
          lastY: e.clientY,
          lastAngle: initialAngle,
          accumAngle: 0,
          arcTravelPx: 0,
          resolvedMove: null,
          canCommit: false,
        };
        canvas.style.cursor = 'grabbing';
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const drag = activeDragRef.current;

      if (!drag) {
        const now = performance.now();
        if (now - lastHoverRaycastAtRef.current < 28) return;
        lastHoverRaycastAtRef.current = now;
        updateIdleCursorAndHover(e.clientX, e.clientY, e.shiftKey || physicalModsRef.current.shift);
        return;
      }

      if (drag.pointerId !== e.pointerId) return;

      if (drag.kind === 'view') {
        if (!e.shiftKey) {
          cancelActiveMouseDrag();
          return;
        }
        const preview = resolveShiftViewDrag(
          { x: e.clientX - drag.startX, y: e.clientY - drag.startY },
          drag.lockedAxis,
        );
        drag.lockedAxis = preview.lockedAxis;
        drag.snapDirection = preview.snapDirection;
        drag.snapSteps = preview.snapSteps;
        if (preview.axis) {
          scene.setShiftViewDragPreview(preview.axis, preview.angleRad);
        }
        setDragIndicator({
          kind: 'view',
          x: e.clientX,
          y: e.clientY,
          snapDirection: preview.snapDirection,
          snapSteps: preview.snapSteps,
        });
        return;
      }

      // Enforce Alt consistency during layer & face drags
      const effectiveAlt = e.altKey || touchModsRef.current.alt;
      if (drag.wide !== effectiveAlt) {
        cancelActiveMouseDrag();
        return;
      }

      if (drag.kind === 'layer') {
        const res = resolveMouseLayerDrag(
          drag.hit.faceNormal,
          drag.hit.screenCoord,
          drag.tangents,
          { x: e.clientX - drag.startX, y: e.clientY - drag.startY },
          drag.wide,
        );

        if (res.status === 'ready') {
          drag.resolvedMove = res.move;
          drag.canCommit = res.canCommit;
          scene.setPreviewHighlight(res.move);
          setDragIndicator({
            kind: 'layer',
            x: e.clientX,
            y: e.clientY,
            arrowDir2D: res.arrowDir2D,
            label: res.move.label,
            isWide: res.move.isWide,
            canCommit: res.canCommit,
          });
        } else if (res.status === 'ambiguous-wide-middle') {
          drag.resolvedMove = null;
          drag.canCommit = false;
          scene.setPreviewHighlight(null);
          setDragIndicator({
            kind: 'invalid',
            x: e.clientX,
            y: e.clientY,
            message: 'Middle layer · Wide disabled',
          });
        } else {
          drag.resolvedMove = null;
          drag.canCommit = false;
          scene.setPreviewHighlight(null);
          setDragIndicator(null);
        }
        return;
      }

      if (drag.kind === 'face') {
        const stepPx = Math.hypot(e.clientX - drag.lastX, e.clientY - drag.lastY);
        drag.lastX = e.clientX;
        drag.lastY = e.clientY;
        const r = Math.hypot(e.clientX - drag.center2D.x, e.clientY - drag.center2D.y);
        if (r >= FACE_ROTATE_THRESHOLDS.minRadiusPx) {
          const currAngle = Math.atan2(e.clientY - drag.center2D.y, e.clientX - drag.center2D.x);
          if (drag.lastAngle !== null) {
            drag.accumAngle += wrapAngleDelta(currAngle - drag.lastAngle);
            drag.arcTravelPx += stepPx;
          }
          drag.lastAngle = currAngle;
        }

        const res = resolveMouseFaceRotation(
          drag.hit.faceNormal,
          drag.accumAngle,
          drag.arcTravelPx,
          drag.wide,
        );

        if (res.status === 'ready') {
          drag.resolvedMove = res.move;
          drag.canCommit = res.canCommit;
          scene.setPreviewHighlight(res.move);
          setDragIndicator({
            kind: 'face',
            x: e.clientX,
            y: e.clientY,
            clockwise: res.clockwiseOnScreen,
            label: res.move.label,
            isWide: res.move.isWide,
            canCommit: res.canCommit,
          });
        } else {
          drag.resolvedMove = null;
          drag.canCommit = false;
          scene.setPreviewHighlight(null);
          setDragIndicator(null);
        }
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      const drag = activeDragRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;

      activeDragRef.current = null;
      setDragIndicator(null);
      try {
        if (canvas.hasPointerCapture(drag.pointerId)) {
          canvas.releasePointerCapture(drag.pointerId);
        }
      } catch {
        // Ignore
      }
      scene.setPreviewHighlight(null);

      if (drag.kind === 'layer' || drag.kind === 'face') {
        const effectiveAlt = e.altKey || touchModsRef.current.alt;
        if (drag.wide === effectiveAlt && drag.canCommit && drag.resolvedMove) {
          executeScreenMove(drag.resolvedMove, { flashKey: false });
        }
        if (drag.kind === 'face') {
          window.setTimeout(() => {
            suppressContextMenuRef.current = false;
          }, 0);
        }
      } else if (drag.kind === 'view') {
        const viewTurns = e.shiftKey
          ? buildViewTurnsFromSnap(drag.snapDirection, drag.snapSteps)
          : [];
        if (viewTurns.length > 0) {
          scene.clearShiftViewDragFlag();
          let nextView = sessionRef.current.viewRot;
          for (const vt of viewTurns) {
            nextView = applyViewTurn(nextView, vt);
          }
          const next = applyViewRotationToSession(sessionRef.current, nextView);
          sessionRef.current = next;
          setSession(next);
          if (drag.snapDirection) {
            flashViewDir(drag.snapDirection);
          }
          scene.enqueueViewTurn(nextView);
          soundFx.playViewRotate();
          checkTutorialProgress('view');
        } else {
          scene.setShiftViewDragPreview(null, 0);
        }
      }

      updateIdleCursorAndHover(e.clientX, e.clientY, e.shiftKey || physicalModsRef.current.shift);
    };

    const onPointerCancel = (e: PointerEvent) => {
      if (activeDragRef.current?.pointerId === e.pointerId) {
        cancelActiveMouseDrag();
      }
    };

    const onPointerLeave = () => {
      if (!activeDragRef.current) {
        scene.setHoverStickerHighlight(null);
        canvas.style.cursor = 'default';
      }
    };

    const onContextMenu = (e: MouseEvent) => {
      // Suppress browser context menu strictly inside the cube interaction area (or right-drag finish)
      if (
        suppressContextMenuRef.current ||
        activeDragRef.current?.kind === 'face' ||
        (phaseRef.current === 'playing' &&
          activeModalRef.current === 'none' &&
          scene.raycastCubeSurface(e.clientX, e.clientY) !== null)
      ) {
        e.preventDefault();
        suppressContextMenuRef.current = false;
      }
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerCancel);
    canvas.addEventListener('pointerleave', onPointerLeave);
    canvas.addEventListener('contextmenu', onContextMenu);

    return () => {
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerCancel);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      canvas.removeEventListener('contextmenu', onContextMenu);
    };
  }, [
    clearManualPending,
    cancelActiveMouseDrag,
    executeScreenMove,
    flashViewDir,
    checkTutorialProgress,
  ]);

  const cubeIsSolved = isCubeSolved(session.cube);

  return (
    <main className="relative w-full h-full overflow-hidden bg-[#0d0f14] select-none">
      {/* Isolated WebGL canvas mount — never re-renders with HUD state */}
      <div
        ref={canvasHostRef}
        className="fixed inset-0 z-0 w-full h-full"
        aria-label="Interactive 3D 3 by 3 by 3 cube viewport"
      />

      {phase === 'title' ? (
        <TitleOverlay
          controlMode={session.controlMode}
          onSelectControlMode={requestSwitchControlMode}
          onStartPlay={handleStartPlay}
          onStartTutorial={handleStartTutorial}
        />
      ) : (
        <>
          <TopHud
            mode={session.mode}
            controlMode={session.controlMode}
            moveCount={session.moveCount}
            timerStatus={session.timerStatus}
            displayElapsedMs={displayElapsedMs}
            assisted={session.assisted}
            isSolved={cubeIsSolved}
            personalBests={session.personalBests}
            soundEnabled={session.settings.soundEnabled}
            onSelectMode={requestSwitchMode}
            onToggleSound={() =>
              handleUpdateSettings({
                ...session.settings,
                soundEnabled: !session.settings.soundEnabled,
              })
            }
            onOpenTutorial={handleStartTutorial}
            onOpenHelp={() => openModalSafely('help')}
            onOpenSettings={() => openModalSafely('settings')}
          />

          {tutorialOpen && (
            <TutorialBanner
              controlMode={session.controlMode}
              stepIndex={tutorialStep}
              completedStep={tutorialStepDone}
              onNext={handleTutorialNext}
              onClose={() => setTutorialOpen(false)}
            />
          )}

          <KeyboardGuide
            visible={session.settings.showControlGuide}
            controlMode={session.controlMode}
            manualPending={manualPending}
            effectiveModifiers={effectiveModifiers}
            touchModifiers={touchMods}
            activeKey={activeKey}
            activeViewDir={activeViewDir}
            canUndo={session.undoStack.length > 0}
            canRedo={session.redoStack.length > 0}
            onTriggerGridKey={handleTriggerGridKeyFromUI}
            onCancelManualPending={clearManualPending}
            onHoverMove={(move) => sceneRef.current?.setPreviewHighlight(move)}
            onToggleTouchShift={() =>
              setTouchMods((prev) => ({ ...prev, shift: !prev.shift }))
            }
            onToggleTouchAlt={handleToggleTouchAlt}
            onViewTurn={executeViewDirection}
            onResetView={executeResetView}
            onScramble={requestNewScramble}
            onResetCube={requestResetCube}
            onUndo={executeUndo}
            onRedo={executeRedo}
            onToggleVisible={() =>
              handleUpdateSettings({
                ...session.settings,
                showControlGuide: !session.settings.showControlGuide,
              })
            }
          />
        </>
      )}

      <DragIndicator indicator={dragIndicator} />

      {/* Modals */}
      {activeModal === 'pause' && (
        <PauseModal
          controlMode={session.controlMode}
          onResume={closeModalAndResume}
          onNewScramble={() => {
            setActiveModal('none');
            requestNewScramble();
          }}
          onOpenHelp={() => openModalSafely('help')}
          onOpenSettings={() => openModalSafely('settings')}
          onReturnToTitle={() => {
            clearManualPending();
            setActiveModal('none');
            setPhase('title');
          }}
        />
      )}

      {activeModal === 'help' && (
        <HelpModal
          controlMode={session.controlMode}
          onClose={closeModalAndResume}
          onExecuteShortcut={handleExecuteShortcutFromHelp}
          onExecuteScreenMove={handleExecuteScreenMoveFromHelp}
        />
      )}

      {activeModal === 'settings' && (
        <SettingsModal
          controlMode={session.controlMode}
          settings={session.settings}
          recordsByMode={session.recordsByMode}
          onSelectControlMode={requestSwitchControlMode}
          onChangeSettings={handleUpdateSettings}
          onClearRecordsForMode={handleClearRecordsForMode}
          onClose={closeModalAndResume}
        />
      )}

      {activeModal === 'solved' && session.lastSolveResult && (
        <SolvedModal
          result={session.lastSolveResult}
          personalBests={session.personalBests}
          onNewScramble={performScrambleNow}
          onKeepExploring={() => setActiveModal('none')}
        />
      )}

      {pendingConfirm && (
        <ConfirmModal
          title={pendingConfirm.title}
          message={pendingConfirm.message}
          confirmLabel={pendingConfirm.confirmLabel}
          onConfirm={pendingConfirm.action}
          onCancel={() => setPendingConfirm(null)}
        />
      )}
    </main>
  );
}
