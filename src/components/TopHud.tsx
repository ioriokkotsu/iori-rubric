import React from 'react';
import {
  BookOpen,
  Keyboard,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { GameMode, PersonalBests, TimerStatus, formatTimeMs } from '../engine/gameSession';
import { ControlMode } from '../engine/manualControls';

interface TopHudProps {
  mode: GameMode;
  controlMode: ControlMode;
  moveCount: number;
  timerStatus: TimerStatus;
  displayElapsedMs: number;
  assisted: boolean;
  isSolved: boolean;
  personalBests: PersonalBests;
  soundEnabled: boolean;
  onSelectMode: (mode: GameMode) => void;
  onToggleSound: () => void;
  onOpenTutorial: () => void;
  onOpenHelp: () => void;
  onOpenSettings: () => void;
}

export const TopHud: React.FC<TopHudProps> = ({
  mode,
  controlMode,
  moveCount,
  timerStatus,
  displayElapsedMs,
  assisted,
  isSolved,
  personalBests,
  soundEnabled,
  onSelectMode,
  onToggleSound,
  onOpenTutorial,
  onOpenHelp,
  onOpenSettings,
}) => {
  const controlLabel = controlMode === 'manual' ? 'Manual' : 'Classic';
  const bestSummary =
    personalBests.bestTimeMs !== null
      ? `${controlLabel} Best ${formatTimeMs(personalBests.bestTimeMs)}${
          personalBests.lowestMoves !== null ? ` · ${personalBests.lowestMoves} moves` : ''
        }`
      : `${controlLabel} · No timed best yet`;

  return (
    <header className="game-hud relative z-20 pointer-events-none px-3 pt-2.5 sm:px-6 sm:pt-4">
      <div className="max-w-6xl mx-auto flex flex-wrap sm:flex-nowrap items-center justify-between gap-x-2 gap-y-1.5 sm:gap-4">
        {/* Left: Brand + Gameplay Mode selector */}
        <div className="flex items-center gap-2 sm:gap-4 pointer-events-auto min-w-0">
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <svg
              width="22"
              height="22"
              viewBox="0 0 36 36"
              fill="none"
              aria-hidden="true"
              className="shrink-0 sm:w-6 sm:h-6"
            >
              <rect x="2" y="2" width="32" height="32" rx="7" fill="#151821" stroke="#2d3447" strokeWidth="1.5" />
              <rect x="6.5" y="6.5" width="6.5" height="6.5" rx="1.2" fill="#f2f4f8" />
              <rect x="14.75" y="6.5" width="6.5" height="6.5" rx="1.2" fill="#169c4f" />
              <rect x="23" y="6.5" width="6.5" height="6.5" rx="1.2" fill="#1e5bc6" />
              <rect x="6.5" y="14.75" width="6.5" height="6.5" rx="1.2" fill="#e56514" />
              <rect x="14.75" y="14.75" width="6.5" height="6.5" rx="1.2" fill="#f0c020" />
              <rect x="23" y="14.75" width="6.5" height="6.5" rx="1.2" fill="#cf2b2b" />
              <rect x="6.5" y="23" width="6.5" height="6.5" rx="1.2" fill="#169c4f" />
              <rect x="14.75" y="23" width="6.5" height="6.5" rx="1.2" fill="#f2f4f8" />
              <rect x="23" y="23" width="6.5" height="6.5" rx="1.2" fill="#e56514" />
            </svg>
            <span className="hud-brand text-sm sm:text-base font-bold tracking-tight text-[#f4f6fa] whitespace-nowrap">
              IoriRubric
            </span>
          </div>

          <div
            className="inline-flex items-center p-0.5 rounded-lg bg-[#161922] border border-white/8 shrink-0"
            role="tablist"
            aria-label="Game mode"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'practice'}
              onClick={(e) => {
                e.currentTarget.blur();
                onSelectMode('practice');
              }}
              className={`px-2 sm:px-3 py-1 sm:py-1.5 text-[11px] sm:text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'practice'
                  ? 'bg-[#262c3b] text-[#f4f6fa]'
                  : 'text-[#8e9ab2] hover:text-[#dce2ee]'
              }`}
            >
              Practice
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'timed'}
              onClick={(e) => {
                e.currentTarget.blur();
                onSelectMode('timed');
              }}
              className={`px-2 sm:px-3 py-1 sm:py-1.5 text-[11px] sm:text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'timed'
                  ? 'bg-[#262c3b] text-[#f4f6fa]'
                  : 'text-[#8e9ab2] hover:text-[#dce2ee]'
              }`}
            >
              Timed
            </button>
          </div>
        </div>

        {/* Center: Live Metrics (clean unboxed typographic hierarchy, tabular numerals) */}
        <div
          className="order-3 sm:order-2 w-full sm:w-auto flex flex-col items-center justify-center pointer-events-none select-none"
          aria-live="polite"
        >
          <div className="flex items-baseline gap-4 sm:gap-6">
            {mode === 'timed' && (
              <div className="flex items-baseline gap-1.5" data-testid="timer-readout">
                <span className="text-[11px] font-medium text-[#7e8ba4]">Time</span>
                <span
                  className={`font-mono tabular-nums text-lg sm:text-2xl font-semibold tracking-tight ${
                    timerStatus === 'solved'
                      ? 'text-[#34d399]'
                      : timerStatus === 'paused'
                      ? 'text-[#f59e0b]'
                      : timerStatus === 'running'
                      ? 'text-[#f4f6fa]'
                      : 'text-[#9aa6be]'
                  }`}
                >
                  {formatTimeMs(displayElapsedMs)}
                </span>
              </div>
            )}

            <div className="flex items-baseline gap-1.5" data-testid="moves-readout">
              <span className="text-[11px] font-medium text-[#7e8ba4]">Moves</span>
              <span className="font-mono tabular-nums text-lg sm:text-2xl font-semibold text-[#f4f6fa]">
                {moveCount}
              </span>
            </div>

            {mode === 'practice' && isSolved && (
              <span
                className="text-xs font-medium text-[#34d399]"
                data-testid="solved-indicator"
              >
                Solved
              </span>
            )}

            {mode === 'timed' && timerStatus === 'paused' && (
              <span className="text-xs font-medium text-[#f59e0b]">Paused</span>
            )}

            {mode === 'timed' && assisted && (
              <span
                className="text-xs font-medium text-[#f59e0b]"
                data-testid="assisted-indicator"
              >
                Assisted
              </span>
            )}
          </div>

          <div
            className="text-[11px] text-[#7c88a1] flex items-center gap-1.5 mt-0.5"
            data-testid="best-readout"
          >
            {mode === 'timed' && timerStatus === 'ready' ? (
              <>
                <span>First completed turn starts timer</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{bestSummary}</span>
              </>
            ) : (
              <span className="tabular-nums">{bestSummary}</span>
            )}
          </div>
        </div>

        {/* Right: Utility Icon Buttons */}
        <div className="order-2 sm:order-3 flex items-center gap-1 sm:gap-1.5 pointer-events-auto shrink-0">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenTutorial();
            }}
            aria-label="Interactive tutorial"
            title="Interactive tutorial"
            className="w-8 h-8 sm:w-9 sm:h-9 inline-flex items-center justify-center rounded-lg bg-[#161922] border border-white/8 text-[#b4bfd4] hover:text-white hover:bg-[#202533] transition-colors cursor-pointer"
          >
            <BookOpen className="w-4 h-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenHelp();
            }}
            aria-label="Keyboard controls reference"
            title="Keyboard controls reference"
            className="w-8 h-8 sm:w-9 sm:h-9 inline-flex items-center justify-center rounded-lg bg-[#161922] border border-white/8 text-[#b4bfd4] hover:text-white hover:bg-[#202533] transition-colors cursor-pointer"
          >
            <Keyboard className="w-4 h-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleSound();
            }}
            aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
            aria-pressed={soundEnabled}
            title={soundEnabled ? 'Sound on' : 'Sound muted'}
            className="w-8 h-8 sm:w-9 sm:h-9 inline-flex items-center justify-center rounded-lg bg-[#161922] border border-white/8 text-[#b4bfd4] hover:text-white hover:bg-[#202533] transition-colors cursor-pointer"
          >
            {soundEnabled ? (
              <Volume2 className="w-4 h-4 text-[#60a5fa]" aria-hidden="true" />
            ) : (
              <VolumeX className="w-4 h-4" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenSettings();
            }}
            aria-label="Game settings"
            title="Settings"
            className="w-8 h-8 sm:w-9 sm:h-9 inline-flex items-center justify-center rounded-lg bg-[#161922] border border-white/8 text-[#b4bfd4] hover:text-white hover:bg-[#202533] transition-colors cursor-pointer"
          >
            <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>
  );
};
