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
  selectCubeStyle,
  startNewScramble,
  switchControlMode,
  switchGameMode,
  undoPlayerMove,
} from './engine/gameSession';
import { soundFx } from './engine/audio';
import { CubeScene } from './renderer/CubeScene';
import { bindPointerControls, PointerControls } from './renderer/pointerControls';
import { CubeStyleId } from './engine/cubeStyles';
import { CubeCollection } from './components/CubeCollection';
import { TitleOverlay } from './components/TitleOverlay';
import { TopHud } from './components/TopHud';
import { KeyboardGuide } from './components/KeyboardGuide';
import { TutorialBanner, getTutorialSteps } from './components/TutorialBanner';
import { HelpModal } from './components/HelpModal';
import { SettingsModal } from './components/SettingsModal';
import { PauseModal } from './components/PauseModal';
import { ConfirmModal } from './components/ConfirmModal';
import { SolvedModal } from './components/SolvedModal';
import { DragIndicator, DragIndicatorHandle } from './components/DragIndicator';

type ScreenPhase = 'title' | 'playing';
type ActiveModal = 'none' | 'help' | 'settings' | 'collection' | 'pause' | 'solved';

interface PendingConfirm {
  title: string;
  message: string;
  confirmLabel: string;
  action: () => void;
}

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
  const indicatorRef = useRef<DragIndicatorHandle>(null);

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
  const pointers = useRef<PointerControls | null>(null);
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
    }, initial.settings.cubeStyle);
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

  const cancelDrag = useCallback(() => pointers.current?.cancel(), []);

  const openModalSafely = useCallback(
    (modal: Exclude<ActiveModal, 'none'>) => {
      cancelDrag();
      clearManualPending();
      sceneRef.current?.setHoverStickerHighlight(null);
      if (modal === 'collection') {
        const { cube, viewRot } = sessionRef.current;
        sceneRef.current?.syncImmediate(cube, viewRot);
      }
      if (modal === 'pause') {
        const paused = pauseSessionTimer(sessionRef.current, performance.now());
        if (paused !== sessionRef.current) {
          sessionRef.current = paused;
          setSession(paused);
        }
      }
      setActiveModal(modal);
    },
    [cancelDrag, clearManualPending],
  );

  const closeModalAndResume = useCallback(() => {
    setActiveModal('none');
    if (sessionRef.current.timerStatus === 'paused') {
      const resumed = resumeSessionTimer(sessionRef.current, performance.now());
      sessionRef.current = resumed;
      setSession(resumed);
    }
  }, []);

  const previewStyle = useCallback((id: CubeStyleId, degrees: number) => {
    const scene = sceneRef.current;
    if (!scene) return;
    scene.setStyle(id);
    // The preview borrows the live pivot only. It never executes a player move.
    const topRow = resolveGridKeyMove('E', { shift: false, alt: false })!;
    scene.previewTurn(projectScreenMoveToCube(topRow, sessionRef.current.viewRot), degrees * Math.PI / 180);
  }, []);

  const closeCollection = useCallback((choice?: CubeStyleId) => {
    const current = sessionRef.current;
    const id = choice ?? current.settings.cubeStyle;
    sceneRef.current?.setStyle(id);
    sceneRef.current?.syncImmediate(current.cube, current.viewRot);
    const next = selectCubeStyle(current, id);
    if (next !== current) {
      sessionRef.current = next;
      setSession(next);
    }
    if (phaseRef.current === 'playing' && !choice) setActiveModal('settings');
    else if (phaseRef.current === 'title') setActiveModal('none');
    else closeModalAndResume();
  }, [closeModalAndResume]);

  const executeScreenMove = useCallback(
    (screenMove: ScreenMove, options?: { direct?: boolean }) => {
      const current = sessionRef.current;
      const now = performance.now();
      const cubeMove = projectScreenMoveToCube(screenMove, current.viewRot);
      const next = applyPlayerMove(current, cubeMove, now);

      sessionRef.current = next;
      setSession(next);
      if (options?.direct) {
        sceneRef.current?.finishTurn({ move: cubeMove, state: next.cube });
      } else {
        flashGridKey(screenMove.key);
        sceneRef.current?.enqueueMove(cubeMove, current.cube, next.cube, screenMove);
      }
      soundFx.playTurn(screenMove.isWide);
      checkTutorialProgress(screenMove.category);

      if (next.lastSolveResult) {
        cancelDrag();
        clearManualPending();
        sceneRef.current?.triggerSolvedPulse();
        soundFx.playSolved();
        setActiveModal('solved');
      }
    },
    [flashGridKey, checkTutorialProgress, cancelDrag, clearManualPending],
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
    (dir: ViewDirection, steps: 1 | 2 = 1) => {
      clearManualPending();
      const current = sessionRef.current;
      const viewTurn = resolveViewTurn(dir);
      let nextView = applyViewTurn(current.viewRot, viewTurn);
      if (steps === 2) nextView = applyViewTurn(nextView, viewTurn);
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
    const next = { ...touchModsRef.current, alt: !touchModsRef.current.alt };
    const pending = manualPendingRef.current;
    if (pending && !handleManualAltChange(pending, physicalModsRef.current.alt || next.alt)) {
      clearManualPending();
    }
    touchModsRef.current = next;
    setTouchMods(next);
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
      if (activeModalRef.current === 'collection') {
        if (e.key === 'Escape' && !e.repeat) {
          e.preventDefault();
          closeCollection();
        }
        return;
      }
      if (isEditableTarget(e.target)) return;

      // Track live Shift / Alt held state
      if (e.key === 'Shift' || e.shiftKey) {
        setPhysicalMods((prev) => (prev.shift ? prev : { ...prev, shift: true }));
        const scene = sceneRef.current;
        if (scene && phaseRef.current === 'playing' && !pointers.current?.active) {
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
      }
      pointers.current?.modifiers(e.shiftKey, e.altKey);

      // Title screen start handshake: Enter or Space enters gameplay
      if (phaseRef.current === 'title') {
        if (e.target instanceof HTMLButtonElement) return;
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
        if (e.repeat) return;
        if (pendingConfirmRef.current) {
          setPendingConfirm(null);
          return;
        }
        if (activeModalRef.current !== 'none') {
          closeModalAndResume();
          return;
        }
        if (pointers.current?.active) {
          cancelDrag();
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
        pointers.current?.active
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
        if (!nextShift && !pointers.current?.active && sceneRef.current) {
          sceneRef.current.getCanvasElement().style.cursor = 'default';
        }
      }
      if (e.key === 'Alt' || !e.altKey) {
        const nextPhysicalAlt = e.key === 'Alt' ? false : e.altKey;
        setPhysicalMods((prev) =>
          prev.alt !== nextPhysicalAlt ? { ...prev, alt: nextPhysicalAlt } : prev,
        );
        const nextEffectiveAlt = nextPhysicalAlt || (e.key !== 'Alt' && touchModsRef.current.alt);
        // Critical Manual Mode safety: releasing Alt before finishing a wide sequence cancels it
        if (sessionRef.current.controlMode === 'manual' && manualPendingRef.current) {
          const reconciled = handleManualAltChange(manualPendingRef.current, nextEffectiveAlt);
          if (!reconciled) {
            clearManualPending();
          }
        }
      }
      pointers.current?.modifiers(e.shiftKey, e.altKey);
    };

    const clearOnFocusLoss = () => {
      setPhysicalMods({ shift: false, alt: false });
      if (pointers.current?.active) {
        cancelDrag();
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
    closeCollection,
    closeModalAndResume,
    clearManualPending,
    cancelDrag,
    openModalSafely,
    handleManualGridKeyPress,
    executeScreenMove,
    executeViewDirection,
    executeUndo,
    executeRedo,
    requestNewScramble,
  ]);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    const controls = bindPointerControls(scene, {
      session: () => sessionRef.current,
      enabled: () => phaseRef.current === 'playing' && activeModalRef.current === 'none' && !pendingConfirmRef.current,
      wide: () => touchModsRef.current.alt,
      clearSelection: clearManualPending,
      indicate: state => indicatorRef.current?.update(state),
      turn: move => executeScreenMove(move, { direct: true }),
      view: executeViewDirection,
    });
    pointers.current = controls;
    return () => {
      controls.dispose();
      pointers.current = null;
    };
  }, [clearManualPending, executeScreenMove, executeViewDirection]);

  const cubeIsSolved = isCubeSolved(session.cube);

  return (
    <main className="game-board relative w-full h-full overflow-hidden bg-[#0d0f14] select-none"
      data-phase={activeModal === 'collection' ? 'collection' : phase} data-guide={session.settings.showControlGuide}>
      {/* Isolated WebGL canvas mount — never re-renders with HUD state */}
      <div
        ref={canvasHostRef}
        className="cube-stage min-h-0 min-w-0"
        aria-label="Interactive 3D 3 by 3 by 3 cube viewport"
      />

      {activeModal === 'collection' ? (
        <CubeCollection current={session.settings.cubeStyle} onPreview={previewStyle} onClose={closeCollection} />
      ) : phase === 'title' ? (
        <TitleOverlay
          cubeStyle={session.settings.cubeStyle}
          onOpenCollection={() => openModalSafely('collection')}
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

      <DragIndicator ref={indicatorRef} />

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
          onOpenCollection={() => openModalSafely('collection')}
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
