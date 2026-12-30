import React from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Compass,
  Redo2,
  RotateCcw,
  RotateCw,
  Shuffle,
  Undo2,
  X,
} from 'lucide-react';
import {
  GridKey,
  ModifierState,
  ScreenMove,
  ViewDirection,
  getGuideCellDescriptors,
} from '../engine/controls';
import {
  ControlMode,
  ManualPendingSelection,
  getManualGuideDescriptors,
} from '../engine/manualControls';

interface KeyboardGuideProps {
  visible: boolean;
  controlMode: ControlMode;
  manualPending: ManualPendingSelection | null;
  effectiveModifiers: ModifierState;
  touchModifiers: ModifierState;
  activeKey: GridKey | null;
  activeViewDir: ViewDirection | null;
  canUndo: boolean;
  canRedo: boolean;
  onTriggerGridKey: (key: GridKey) => void;
  onCancelManualPending: () => void;
  onHoverMove: (move: ScreenMove | null) => void;
  onToggleTouchShift: () => void;
  onToggleTouchAlt: () => void;
  onViewTurn: (dir: ViewDirection) => void;
  onResetView: () => void;
  onScramble: () => void;
  onResetCube: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onToggleVisible: () => void;
}

function renderMoveDirectionIcon(move: ScreenMove) {
  const wide = move.isWide;
  const colorClass = wide ? 'text-[#f59e0b]' : 'text-[#60a5fa]';

  if (move.icon === 'cw') {
    return (
      <span className={`inline-flex items-center ${colorClass}`}>
        <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
        {wide && <span className="text-[9px] font-mono font-bold ml-0.5">2</span>}
      </span>
    );
  }
  if (move.icon === 'ccw') {
    return (
      <span className={`inline-flex items-center ${colorClass}`}>
        <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
        {wide && <span className="text-[9px] font-mono font-bold ml-0.5">2</span>}
      </span>
    );
  }

  const IconComp =
    move.icon === 'right'
      ? ArrowRight
      : move.icon === 'left'
      ? ArrowLeft
      : move.icon === 'down'
      ? ArrowDown
      : ArrowUp;

  return (
    <span className={`inline-flex items-center ${colorClass}`}>
      <IconComp className="w-3.5 h-3.5" aria-hidden="true" />
      {wide && <IconComp className="w-3 h-3 -ml-1.5 opacity-80" aria-hidden="true" />}
    </span>
  );
}

export const KeyboardGuide: React.FC<KeyboardGuideProps> = ({
  visible,
  controlMode,
  manualPending,
  effectiveModifiers,
  touchModifiers,
  activeKey,
  activeViewDir,
  canUndo,
  canRedo,
  onTriggerGridKey,
  onCancelManualPending,
  onHoverMove,
  onToggleTouchShift,
  onToggleTouchAlt,
  onViewTurn,
  onResetView,
  onScramble,
  onResetCube,
  onUndo,
  onRedo,
  onToggleVisible,
}) => {
  const isManual = controlMode === 'manual';
  const classicDescriptors = isManual ? null : getGuideCellDescriptors(effectiveModifiers);
  const manualDescriptors = isManual
    ? getManualGuideDescriptors(manualPending, effectiveModifiers.alt)
    : null;

  const classicModifierSummary =
    effectiveModifiers.alt && effectiveModifiers.shift
      ? 'Wide Vertical (2 layers)'
      : effectiveModifiers.alt
      ? 'Wide Turn (2 layers)'
      : effectiveModifiers.shift
      ? 'Vertical Columns'
      : 'Single Layer';

  const manualPromptText = manualPending
    ? manualPending.wide
      ? `Wide ${manualPending.startKey} · Select a destination`
      : `${manualPending.startKey} · Select a destination`
    : effectiveModifiers.alt
    ? 'Wide (2 layers) · Select a starting key'
    : 'Select a starting key';

  const manualPromptTone =
    manualPending?.wide || (!manualPending && effectiveModifiers.alt)
      ? 'text-[#f59e0b]'
      : manualPending
      ? 'text-[#38bdf8]'
      : 'text-[#8c98b0]';

  return (
    <section
      className="fixed bottom-0 left-0 right-0 z-20 pointer-events-none px-2.5 pb-2.5 sm:px-5 sm:pb-4 flex flex-col items-center"
      aria-label="Cube controls and interactive keyboard guide"
    >
      {/* Compact collapse/expand handle + live Manual instruction chip when needed */}
      <div className="pointer-events-auto mb-1.5 flex items-center gap-2">
        {isManual && (
          <span
            className={`px-2.5 py-1 rounded-md bg-[#161a24]/95 border border-white/10 text-[11px] font-medium ${manualPromptTone}`}
            data-testid="manual-prompt"
            aria-live="polite"
          >
            {manualPromptText}
          </span>
        )}
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleVisible();
          }}
          aria-expanded={visible}
          aria-label={visible ? 'Hide control guide' : 'Show control guide'}
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-[#161a24] border border-white/10 text-[11px] font-medium text-[#9aa6be] hover:text-[#eef1f6] hover:bg-[#1e2331] transition-colors cursor-pointer"
        >
          {visible ? (
            <>
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Hide Guide</span>
            </>
          ) : (
            <>
              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Show Guide</span>
            </>
          )}
        </button>
      </div>

      {visible && (
        <div
          className="pointer-events-auto w-full max-w-[760px] rounded-2xl bg-[#13161f]/95 border border-white/10 shadow-2xl shadow-black/50 p-2.5 sm:p-3.5"
          data-testid="keyboard-guide-dock"
          data-control-mode={controlMode}
        >
          <div className="flex flex-col sm:flex-row items-center justify-between gap-2 sm:gap-5">
            {/* Left column: Modifiers + Session Actions */}
            <div className="w-full sm:w-[196px] flex flex-col gap-1.5 sm:gap-2 order-2 sm:order-1">
              {isManual ? (
                <div>
                  <div className="hidden sm:flex items-center justify-between mb-1.5">
                    <span
                      className={`text-[11px] font-medium ${manualPromptTone}`}
                      data-testid="modifier-mode-label"
                    >
                      {effectiveModifiers.alt || manualPending?.wide
                        ? 'Manual · Wide (2 layers)'
                        : 'Manual · Two-Key Grid'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      tabIndex={-1}
                      aria-pressed={effectiveModifiers.alt}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onToggleTouchAlt();
                      }}
                      title="Hold Alt through both keys for wide turns, or toggle here for mouse/touch or Windows Alt compatibility"
                      data-testid="touch-alt-button"
                      className={`h-8 sm:h-9 px-2.5 rounded-lg border text-xs font-medium flex items-center justify-between transition-colors cursor-pointer ${
                        effectiveModifiers.alt
                          ? 'bg-[#422a0d] border-[#f59e0b]/70 text-[#fef3c7]'
                          : 'bg-[#1a1f2c] border-white/8 text-[#9aa6be] hover:text-white hover:bg-[#222838]'
                      }`}
                    >
                      <span className="font-mono">Alt</span>
                      <span className="text-[10px] opacity-80">
                        {touchModifiers.alt ? 'On' : 'Wide'}
                      </span>
                    </button>

                    <button
                      type="button"
                      tabIndex={-1}
                      disabled={!manualPending}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onCancelManualPending();
                      }}
                      title="Cancel selected starting key (Esc)"
                      data-testid="manual-cancel-button"
                      className="h-8 sm:h-9 px-2 rounded-lg border text-[11px] font-medium flex items-center justify-between gap-1 transition-colors cursor-pointer bg-[#1a1f2c] border-white/8 text-[#cfd7e6] hover:text-white hover:bg-[#222838] disabled:opacity-35 disabled:cursor-not-allowed whitespace-nowrap"
                    >
                      <span className="inline-flex items-center gap-0.5">
                        <X className="w-3 h-3 shrink-0" aria-hidden="true" />
                        <span>Cancel</span>
                      </span>
                      <span className="font-mono text-[10px] opacity-70">Esc</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div>
                  <div className="hidden sm:flex items-center justify-between mb-1.5">
                    <span
                      className={`text-[11px] font-medium ${
                        effectiveModifiers.alt
                          ? 'text-[#f59e0b]'
                          : effectiveModifiers.shift
                          ? 'text-[#60a5fa]'
                          : 'text-[#8c98b0]'
                      }`}
                      data-testid="modifier-mode-label"
                    >
                      {classicModifierSummary}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      tabIndex={-1}
                      aria-pressed={effectiveModifiers.shift}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onToggleTouchShift();
                      }}
                      title="Hold Shift on keyboard, or click here for touch/mouse column control"
                      className={`h-8 sm:h-9 px-2.5 rounded-lg border text-xs font-medium flex items-center justify-between transition-colors cursor-pointer ${
                        effectiveModifiers.shift
                          ? 'bg-[#1d3557] border-[#60a5fa]/60 text-[#eef5ff]'
                          : 'bg-[#1a1f2c] border-white/8 text-[#9aa6be] hover:text-white hover:bg-[#222838]'
                      }`}
                    >
                      <span className="font-mono">Shift</span>
                      <span className="text-[10px] opacity-80">
                        {touchModifiers.shift ? 'On' : 'Cols'}
                      </span>
                    </button>

                    <button
                      type="button"
                      tabIndex={-1}
                      aria-pressed={effectiveModifiers.alt}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onToggleTouchAlt();
                      }}
                      title="Hold Alt on keyboard for wide turns, or click here if your OS intercepts Alt"
                      data-testid="touch-alt-button"
                      className={`h-8 sm:h-9 px-2.5 rounded-lg border text-xs font-medium flex items-center justify-between transition-colors cursor-pointer ${
                        effectiveModifiers.alt
                          ? 'bg-[#422a0d] border-[#f59e0b]/70 text-[#fef3c7]'
                          : 'bg-[#1a1f2c] border-white/8 text-[#9aa6be] hover:text-white hover:bg-[#222838]'
                      }`}
                    >
                      <span className="font-mono">Alt</span>
                      <span className="text-[10px] opacity-80">
                        {touchModifiers.alt ? 'On' : 'Wide'}
                      </span>
                    </button>
                  </div>
                </div>
              )}

              {/* Quick Actions: 4-across compact row on mobile, 2x2 grid on desktop */}
              <div className="grid grid-cols-4 sm:grid-cols-2 gap-1.5">
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onScramble();
                  }}
                  aria-label="New scramble (Space)"
                  className="h-8 sm:h-9 px-2 rounded-lg bg-[#242b3c] hover:bg-[#2d364b] text-[#f4f6fa] border border-white/10 text-[11px] sm:text-xs font-medium inline-flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Shuffle className="w-3.5 h-3.5 text-[#60a5fa] shrink-0" aria-hidden="true" />
                  <span>Scramble</span>
                </button>

                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onResetCube();
                  }}
                  aria-label="Reset cube to solved"
                  className="h-8 sm:h-9 px-2 rounded-lg bg-[#1a1f2c] hover:bg-[#23293a] text-[#cfd7e6] border border-white/8 text-[11px] sm:text-xs font-medium inline-flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Reset</span>
                </button>

                <button
                  type="button"
                  tabIndex={-1}
                  disabled={!canUndo}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onUndo();
                  }}
                  aria-label="Undo last move (Ctrl+Z)"
                  className="h-8 sm:h-9 px-2 rounded-lg bg-[#1a1f2c] hover:bg-[#23293a] disabled:opacity-35 disabled:cursor-not-allowed text-[#cfd7e6] border border-white/8 text-[11px] sm:text-xs font-medium inline-flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Undo2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Undo</span>
                </button>

                <button
                  type="button"
                  tabIndex={-1}
                  disabled={!canRedo}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onRedo();
                  }}
                  aria-label="Redo move (Ctrl+Y)"
                  className="h-8 sm:h-9 px-2 rounded-lg bg-[#1a1f2c] hover:bg-[#23293a] disabled:opacity-35 disabled:cursor-not-allowed text-[#cfd7e6] border border-white/8 text-[11px] sm:text-xs font-medium inline-flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Redo2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Redo</span>
                </button>
              </div>
            </div>

            {/* Center: Interactive 3x3 QWE / ASD / ZXC Keycap Grid */}
            <div
              className="w-full sm:w-auto grid grid-cols-3 gap-1.5 sm:gap-2 order-1 sm:order-2"
              role="group"
              aria-label="QWE ASD ZXC cube turn keypad"
              data-testid="qwe-grid"
            >
              {isManual && manualDescriptors
                ? manualDescriptors.map((cell) => {
                    const isPressed = activeKey === cell.key;
                    const isDisabled = cell.state === 'unassigned';

                    let stateClasses = '';
                    if (cell.state === 'unassigned') {
                      stateClasses =
                        'bg-[#12151d] border-white/5 opacity-30 cursor-not-allowed';
                    } else if (cell.state === 'selected-start') {
                      stateClasses = cell.isWide
                        ? 'bg-[#4f310d] border-[#f59e0b] ring-2 ring-[#f59e0b]/40 cursor-pointer'
                        : 'bg-[#19385d] border-[#38bdf8] ring-2 ring-[#38bdf8]/40 cursor-pointer';
                    } else if (cell.state === 'valid-destination') {
                      stateClasses = cell.isWide
                        ? 'bg-[#2a2114] border-[#f59e0b]/75 hover:border-[#fbbf24] hover:bg-[#382b18] cursor-pointer'
                        : 'bg-[#1a2b44] border-[#60a5fa]/75 hover:border-[#93c5fd] hover:bg-[#223859] cursor-pointer';
                    } else if (cell.state === 'dimmed') {
                      stateClasses =
                        'bg-[#131720] border-white/6 opacity-40 hover:opacity-65 cursor-pointer';
                    } else if (isPressed) {
                      stateClasses = cell.isWide
                        ? 'bg-[#52340f] border-[#f59e0b] scale-[0.96] shadow-inner cursor-pointer'
                        : 'bg-[#1e3a5f] border-[#60a5fa] scale-[0.96] shadow-inner cursor-pointer';
                    } else {
                      stateClasses = cell.isWide
                        ? 'bg-[#1c1a17] border-[#f59e0b]/35 hover:border-[#f59e0b]/70 hover:bg-[#262119] cursor-pointer'
                        : 'bg-[#1b202d] border-white/10 hover:border-[#60a5fa]/55 hover:bg-[#222839] cursor-pointer';
                    }

                    const ariaLabel =
                      cell.state === 'selected-start'
                        ? `${cell.key}: Selected starting key (press again or Esc to cancel)`
                        : cell.state === 'valid-destination' && cell.move
                        ? `${cell.key}: ${cell.move.label}`
                        : cell.state === 'unassigned'
                        ? `${cell.key}: Unassigned in wide mode`
                        : cell.state === 'dimmed'
                        ? `${cell.key}: Cancel selection`
                        : `${cell.key}: Select starting key (${cell.shortHint})`;

                    return (
                      <button
                        key={cell.key}
                        type="button"
                        tabIndex={-1}
                        disabled={isDisabled}
                        data-key={cell.key}
                        data-manual-state={cell.state}
                        aria-label={ariaLabel}
                        aria-pressed={cell.state === 'selected-start'}
                        title={ariaLabel}
                        onClick={(e) => {
                          e.currentTarget.blur();
                          if (!isDisabled) {
                            onHoverMove(null);
                            onTriggerGridKey(cell.key);
                          }
                        }}
                        onMouseEnter={() => {
                          if (cell.state === 'valid-destination' && cell.move) {
                            onHoverMove(cell.move);
                          } else {
                            onHoverMove(null);
                          }
                        }}
                        onMouseLeave={() => onHoverMove(null)}
                        className={`w-full sm:w-[90px] h-[44px] sm:h-[52px] rounded-xl border px-2 py-1 flex flex-col justify-between transition-all select-none ${stateClasses}`}
                      >
                        <div className="w-full flex items-center justify-between">
                          <span className="font-mono text-xs sm:text-sm font-semibold text-[#f4f6fa] leading-none">
                            {cell.key}
                          </span>
                          {cell.state === 'valid-destination' && cell.move ? (
                            renderMoveDirectionIcon(cell.move)
                          ) : cell.state === 'selected-start' ? (
                            <span
                              className={`w-2 h-2 rounded-full ${
                                cell.isWide ? 'bg-[#fbbf24]' : 'bg-[#38bdf8]'
                              }`}
                              aria-hidden="true"
                            />
                          ) : (
                            <span className="text-[10px] text-[#64708a]">
                              {cell.state === 'start-ready' ? '·' : '—'}
                            </span>
                          )}
                        </div>
                        <span
                          className={`text-[10px] text-left truncate w-full leading-none ${
                            cell.state === 'selected-start'
                              ? cell.isWide
                                ? 'text-[#fde68a] font-medium'
                                : 'text-[#bae6fd] font-medium'
                              : cell.state === 'valid-destination'
                              ? 'text-[#dce6f7]'
                              : 'text-[#98a4bc]'
                          }`}
                        >
                          {cell.shortHint}
                        </span>
                      </button>
                    );
                  })
                : classicDescriptors?.map((cell) => {
                    const isPressed = activeKey === cell.key;
                    const isWide = Boolean(cell.move?.isWide);

                    return (
                      <button
                        key={cell.key}
                        type="button"
                        tabIndex={-1}
                        disabled={!cell.assigned}
                        data-key={cell.key}
                        aria-label={
                          cell.move
                            ? `${cell.key}: ${cell.move.label}`
                            : `${cell.key}: Unassigned`
                        }
                        title={cell.move ? `${cell.key} — ${cell.move.label}` : 'Unassigned'}
                        onClick={(e) => {
                          e.currentTarget.blur();
                          if (cell.assigned) onTriggerGridKey(cell.key);
                        }}
                        onMouseEnter={() => onHoverMove(cell.move)}
                        onMouseLeave={() => onHoverMove(null)}
                        className={`w-full sm:w-[90px] h-[44px] sm:h-[52px] rounded-xl border px-2 py-1 flex flex-col justify-between transition-all select-none ${
                          !cell.assigned
                            ? 'bg-[#12151d] border-white/5 opacity-30 cursor-not-allowed'
                            : isPressed
                            ? isWide
                              ? 'bg-[#52340f] border-[#f59e0b] scale-[0.96] shadow-inner cursor-pointer'
                              : 'bg-[#1e3a5f] border-[#60a5fa] scale-[0.96] shadow-inner cursor-pointer'
                            : isWide
                            ? 'bg-[#1c1a17] border-[#f59e0b]/35 hover:border-[#f59e0b]/70 hover:bg-[#262119] cursor-pointer'
                            : 'bg-[#1b202d] border-white/10 hover:border-[#60a5fa]/55 hover:bg-[#222839] cursor-pointer'
                        }`}
                      >
                        <div className="w-full flex items-center justify-between">
                          <span className="font-mono text-xs sm:text-sm font-semibold text-[#f4f6fa] leading-none">
                            {cell.key}
                          </span>
                          {cell.move ? (
                            renderMoveDirectionIcon(cell.move)
                          ) : (
                            <span className="text-[10px] text-[#64708a]">—</span>
                          )}
                        </div>
                        <span className="text-[10px] text-[#98a4bc] text-left truncate w-full leading-none">
                          {cell.shortHint}
                        </span>
                      </button>
                    );
                  })}
            </div>

            {/* Right column: Whole-Cube View Compass */}
            <div className="w-full sm:w-[144px] flex sm:flex-col items-center justify-between sm:justify-center gap-2 order-3">
              <div className="flex items-center gap-1.5 text-[11px] text-[#8c98b0] shrink-0">
                <Compass className="w-3.5 h-3.5 text-[#7e8ba4]" aria-hidden="true" />
                <span className="sm:inline hidden">View (Arrows)</span>
                <span className="sm:hidden">View</span>
              </div>

              <div
                className="flex sm:grid sm:grid-cols-3 gap-1.5"
                role="group"
                aria-label="Whole-cube view rotation controls"
              >
                <div className="hidden sm:block" />
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label="Rotate view up 90 degrees (Up Arrow)"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onViewTurn('up');
                  }}
                  className={`w-9 h-8 sm:w-10 sm:h-8 rounded-lg border inline-flex items-center justify-center transition-colors cursor-pointer ${
                    activeViewDir === 'up'
                      ? 'bg-[#263854] border-[#60a5fa] text-white'
                      : 'bg-[#1a1f2c] border-white/10 text-[#cfd7e6] hover:bg-[#232a3b]'
                  }`}
                >
                  <ArrowUp className="w-4 h-4" aria-hidden="true" />
                </button>
                <div className="hidden sm:block" />

                <button
                  type="button"
                  tabIndex={-1}
                  aria-label="Rotate view left 90 degrees (Left Arrow)"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onViewTurn('left');
                  }}
                  className={`w-9 h-8 sm:w-10 sm:h-8 rounded-lg border inline-flex items-center justify-center transition-colors cursor-pointer ${
                    activeViewDir === 'left'
                      ? 'bg-[#263854] border-[#60a5fa] text-white'
                      : 'bg-[#1a1f2c] border-white/10 text-[#cfd7e6] hover:bg-[#232a3b]'
                  }`}
                >
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  tabIndex={-1}
                  aria-label="Reset viewing orientation"
                  title="Reset camera orientation"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onResetView();
                  }}
                  className="w-9 h-8 sm:w-10 sm:h-8 rounded-lg bg-[#151822] border border-white/8 text-[10px] font-mono text-[#8e9ab2] hover:text-white hover:bg-[#1f2433] transition-colors cursor-pointer"
                >
                  0°
                </button>

                <button
                  type="button"
                  tabIndex={-1}
                  aria-label="Rotate view right 90 degrees (Right Arrow)"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onViewTurn('right');
                  }}
                  className={`w-9 h-8 sm:w-10 sm:h-8 rounded-lg border inline-flex items-center justify-center transition-colors cursor-pointer ${
                    activeViewDir === 'right'
                      ? 'bg-[#263854] border-[#60a5fa] text-white'
                      : 'bg-[#1a1f2c] border-white/10 text-[#cfd7e6] hover:bg-[#232a3b]'
                  }`}
                >
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>

                <div className="hidden sm:block" />
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label="Rotate view down 90 degrees (Down Arrow)"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onViewTurn('down');
                  }}
                  className={`w-9 h-8 sm:w-10 sm:h-8 rounded-lg border inline-flex items-center justify-center transition-colors cursor-pointer ${
                    activeViewDir === 'down'
                      ? 'bg-[#263854] border-[#60a5fa] text-white'
                      : 'bg-[#1a1f2c] border-white/10 text-[#cfd7e6] hover:bg-[#232a3b]'
                  }`}
                >
                  <ArrowDown className="w-4 h-4" aria-hidden="true" />
                </button>
                <div className="hidden sm:block" />
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
