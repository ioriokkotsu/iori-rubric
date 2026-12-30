import { useCallback, useEffect, useRef, useState } from 'react';
import {
  GridKey,
  ModifierState,
  ScreenMove,
  ViewDirection,
  applyViewTurn,
  projectScreenMoveToCube,
  resolveGridKeyMove,
  resolveKeyboardEvent,
  resolveViewTurn,
} from './engine/controls';
import { isCubeSolved } from './engine/cube';
import { IDENTITY_MAT3 } from './engine/math';
import {
  DEFAULT_PERSONAL_BESTS,
  GameMode,
  GameSession,
  GameSettings,
  ROTATION_SPEED_MS,
  applyPlayerMove,
  applyViewRotationToSession,
  getCurrentElapsedMs,
  hasActiveProgress,
  loadSessionFromStorage,
  redoPlayerMove,
  resetToSolved,
  saveSessionToStorage,
  startNewScramble,
  switchGameMode,
  undoPlayerMove,
} from './engine/gameSession';
import { soundFx } from './engine/audio';
import { CubeScene } from './renderer/CubeScene';
import { TitleOverlay } from './components/TitleOverlay';
import { TopHud } from './components/TopHud';
import { KeyboardGuide } from './components/KeyboardGuide';
import { TUTORIAL_STEPS, TutorialBanner } from './components/TutorialBanner';
import { HelpModal } from './components/HelpModal';
import { SettingsModal } from './components/SettingsModal';
import { ConfirmModal } from './components/ConfirmModal';
import { SolvedModal } from './components/SolvedModal';

type ScreenPhase = 'title' | 'playing';
type ActiveModal = 'none' | 'help' | 'settings' | 'solved';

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

  // Live visual feedback states for the 3x3 keyboard guide
  const [physicalMods, setPhysicalMods] = useState<ModifierState>({ shift: false, alt: false });
  const [touchMods, setTouchMods] = useState<ModifierState>({ shift: false, alt: false });
  const [activeKey, setActiveKey] = useState<GridKey | null>(null);
  const [activeViewDir, setActiveViewDir] = useState<ViewDirection | null>(null);

  // Throttled timer display (10Hz only while timer is running)
  const [displayElapsedMs, setDisplayElapsedMs] = useState<number>(session.elapsedMs);

  // Stable refs so WebGL scene mounts once and keyboard listeners always see latest state
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<CubeScene | null>(null);
  const sessionRef = useRef<GameSession>(session);
  const phaseRef = useRef<ScreenPhase>(phase);
  const activeModalRef = useRef<ActiveModal>(activeModal);
  const pendingConfirmRef = useRef<PendingConfirm | null>(pendingConfirm);
  const touchModsRef = useRef<ModifierState>(touchMods);
  const tutorialOpenRef = useRef<boolean>(tutorialOpen);
  const tutorialStepRef = useRef<number>(tutorialStep);
  const activeKeyTimerRef = useRef<number>(0);
  const activeViewTimerRef = useRef<number>(0);

  sessionRef.current = session;
  phaseRef.current = phase;
  activeModalRef.current = activeModal;
  pendingConfirmRef.current = pendingConfirm;
  touchModsRef.current = touchMods;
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
    } else {
      document.body.dataset.state = 'playing';
    }
  }, [phase, activeModal]);

  // Keep procedural audio mute state synchronized
  useEffect(() => {
    soundFx.setEnabled(session.settings.soundEnabled);
  }, [session.settings.soundEnabled]);

  // Persist settings, personal bests, tutorial completion, and practice progress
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
      const stepDef = TUTORIAL_STEPS[tutorialStepRef.current];
      if (stepDef && stepDef.id === category) {
        setTutorialStepDone(true);
      }
    },
    [],
  );

  const executeScreenMove = useCallback(
    (screenMove: ScreenMove) => {
      const current = sessionRef.current;
      const now = performance.now();
      const cubeMove = projectScreenMoveToCube(screenMove, current.viewRot);
      const next = applyPlayerMove(current, cubeMove, now);

      sessionRef.current = next;
      setSession(next);
      flashGridKey(screenMove.key);
      sceneRef.current?.enqueueMove(cubeMove, current.cube, next.cube, screenMove);
      soundFx.playTurn(screenMove.isWide);
      checkTutorialProgress(screenMove.category);

      if (next.lastSolveResult) {
        sceneRef.current?.triggerSolvedPulse();
        soundFx.playSolved();
        setActiveModal('solved');
      }
    },
    [flashGridKey, checkTutorialProgress],
  );

  const executeViewDirection = useCallback(
    (dir: ViewDirection) => {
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
    [flashViewDir, checkTutorialProgress],
  );

  const executeResetView = useCallback(() => {
    const current = sessionRef.current;
    const next = applyViewRotationToSession(current, IDENTITY_MAT3);
    sessionRef.current = next;
    setSession(next);
    sceneRef.current?.enqueueViewTurn(IDENTITY_MAT3);
    soundFx.playViewRotate();
  }, []);

  const executeUndo = useCallback(() => {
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
  }, []);

  const executeRedo = useCallback(() => {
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
  }, []);

  const performScrambleNow = useCallback(() => {
    const current = sessionRef.current;
    const { session: next } = startNewScramble(current, 20);
    sessionRef.current = next;
    setSession(next);
    setActiveModal('none');
    setDisplayElapsedMs(0);
    sceneRef.current?.syncImmediate(next.cube, next.viewRot);
    soundFx.playTurn(true);
  }, []);

  const requestNewScramble = useCallback(() => {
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
  }, [performScrambleNow]);

  const performResetCubeNow = useCallback(() => {
    const next = resetToSolved(sessionRef.current);
    sessionRef.current = next;
    setSession(next);
    setActiveModal('none');
    setDisplayElapsedMs(0);
    sceneRef.current?.syncImmediate(next.cube, next.viewRot);
    soundFx.playUndo();
  }, []);

  const requestResetCube = useCallback(() => {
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
  }, [performResetCubeNow]);

  const performSwitchMode = useCallback((nextMode: GameMode) => {
    const current = sessionRef.current;
    if (current.mode === nextMode) return;
    const { session: next } = switchGameMode(current, nextMode);
    sessionRef.current = next;
    setSession(next);
    setActiveModal('none');
    setDisplayElapsedMs(0);
    sceneRef.current?.syncImmediate(next.cube, next.viewRot);
  }, []);

  const requestSwitchMode = useCallback(
    (nextMode: GameMode) => {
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
    [performSwitchMode],
  );

  const handleStartPlay = useCallback(() => {
    setPhase('playing');
    document.body.dataset.state = 'playing';
  }, []);

  const handleStartTutorial = useCallback(() => {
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
  }, []);

  const handleTutorialNext = useCallback(() => {
    if (tutorialStepRef.current >= TUTORIAL_STEPS.length - 1) {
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

  const handleClearRecords = useCallback(() => {
    setSession((prev) => ({ ...prev, personalBests: DEFAULT_PERSONAL_BESTS }));
  }, []);

  const handleTriggerGridKeyFromUI = useCallback(
    (key: GridKey) => {
      const mods: ModifierState = {
        shift: physicalMods.shift || touchModsRef.current.shift,
        alt: physicalMods.alt || touchModsRef.current.alt,
      };
      const move = resolveGridKeyMove(key, mods);
      if (move) {
        executeScreenMove(move);
      }
    },
    [physicalMods.shift, physicalMods.alt, executeScreenMove],
  );

  const handleExecuteShortcutFromHelp = useCallback(
    (key: GridKey, mods: ModifierState) => {
      const move = resolveGridKeyMove(key, mods);
      if (move) {
        setActiveModal('none');
        executeScreenMove(move);
      }
    },
    [executeScreenMove],
  );

  // Global keyboard handler (supports both left/right modifiers, never hijacks inputs or unrelated OS/browser shortcuts)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableTarget(e.target)) return;

      // Track live Shift / Alt held state
      if (e.key === 'Shift' || e.shiftKey) {
        setPhysicalMods((prev) => (prev.shift ? prev : { ...prev, shift: true }));
      }
      if (e.key === 'Alt' || e.altKey) {
        setPhysicalMods((prev) => (prev.alt ? prev : { ...prev, alt: true }));
      }

      // Title screen start handshake: Enter or Space enters gameplay
      if (phaseRef.current === 'title') {
        if (e.code === 'Enter' || e.code === 'Space' || e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleStartPlay();
        }
        return;
      }

      // Escape dismisses confirmation or modal cleanly
      if (e.key === 'Escape') {
        if (pendingConfirmRef.current) {
          e.preventDefault();
          setPendingConfirm(null);
          return;
        }
        if (activeModalRef.current !== 'none') {
          e.preventDefault();
          setActiveModal('none');
          return;
        }
        return;
      }

      // Ignore cube shortcuts while a dialog is open
      if (pendingConfirmRef.current || activeModalRef.current !== 'none') {
        return;
      }

      if (e.repeat) {
        // Prevent accidental repeat turns while holding keys; still suppress default for handled keys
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
        setPhysicalMods((prev) => (prev.shift !== e.shiftKey ? { ...prev, shift: e.shiftKey } : prev));
      }
      if (e.key === 'Alt' || !e.altKey) {
        setPhysicalMods((prev) => (prev.alt !== e.altKey ? { ...prev, alt: e.altKey } : prev));
      }
    };

    const clearHeldModifiers = () => {
      setPhysicalMods({ shift: false, alt: false });
    };

    const onVisibilityChange = () => {
      if (document.hidden) clearHeldModifiers();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearHeldModifiers);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearHeldModifiers);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [
    handleStartPlay,
    executeScreenMove,
    executeViewDirection,
    executeUndo,
    executeRedo,
    requestNewScramble,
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
          onStartPlay={handleStartPlay}
          onStartTutorial={handleStartTutorial}
        />
      ) : (
        <>
          <TopHud
            mode={session.mode}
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
            onOpenHelp={() => setActiveModal('help')}
            onOpenSettings={() => setActiveModal('settings')}
          />

          {tutorialOpen && (
            <TutorialBanner
              stepIndex={tutorialStep}
              completedStep={tutorialStepDone}
              onNext={handleTutorialNext}
              onClose={() => setTutorialOpen(false)}
            />
          )}

          <KeyboardGuide
            visible={session.settings.showControlGuide}
            effectiveModifiers={effectiveModifiers}
            touchModifiers={touchMods}
            activeKey={activeKey}
            activeViewDir={activeViewDir}
            canUndo={session.undoStack.length > 0}
            canRedo={session.redoStack.length > 0}
            onTriggerGridKey={handleTriggerGridKeyFromUI}
            onHoverMove={(move) => sceneRef.current?.setPreviewHighlight(move)}
            onToggleTouchShift={() =>
              setTouchMods((prev) => ({ ...prev, shift: !prev.shift }))
            }
            onToggleTouchAlt={() =>
              setTouchMods((prev) => ({ ...prev, alt: !prev.alt }))
            }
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

      {/* Modals */}
      {activeModal === 'help' && (
        <HelpModal
          onClose={() => setActiveModal('none')}
          onExecuteShortcut={handleExecuteShortcutFromHelp}
        />
      )}

      {activeModal === 'settings' && (
        <SettingsModal
          settings={session.settings}
          personalBests={session.personalBests}
          onChangeSettings={handleUpdateSettings}
          onClearRecords={handleClearRecords}
          onClose={() => setActiveModal('none')}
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
