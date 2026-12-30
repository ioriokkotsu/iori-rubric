import React from 'react';
import { Award, Shuffle, X } from 'lucide-react';
import { PersonalBests, SolveResult, formatTimeMs } from '../engine/gameSession';

interface SolvedModalProps {
  result: SolveResult;
  personalBests: PersonalBests;
  onNewScramble: () => void;
  onKeepExploring: () => void;
}

export const SolvedModal: React.FC<SolvedModalProps> = ({
  result,
  personalBests,
  onNewScramble,
  onKeepExploring,
}) => {
  const controlLabel = result.controlMode === 'manual' ? 'Manual Mode' : 'Classic Mode';

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="solved-modal-title"
      data-testid="solved-modal"
    >
      <div className="w-full max-w-sm rounded-2xl bg-[#141822] border border-white/14 p-6 shadow-2xl">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs font-medium text-[#34d399]">
              {result.mode === 'timed'
                ? `Timed Solve · ${controlLabel}`
                : `Cube Solved · ${controlLabel}`}
            </p>
            <h2
              id="solved-modal-title"
              className="text-xl font-bold text-[#f4f6fa] tracking-tight mt-0.5"
            >
              Clean Finish
            </h2>
          </div>
          <button
            type="button"
            onClick={onKeepExploring}
            aria-label="Close results"
            className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[#9aa6be] hover:text-white hover:bg-white/8 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Metrics */}
        <div className="grid grid-cols-2 gap-3 mt-5">
          {result.mode === 'timed' ? (
            <div className="rounded-xl bg-[#1a1f2c] border border-white/8 p-3.5">
              <span className="block text-[11px] text-[#8a96ae]">Solve Time</span>
              <span className="block font-mono tabular-nums text-2xl font-semibold text-[#f4f6fa] mt-1">
                {formatTimeMs(result.elapsedMs)}
              </span>
              {result.isNewBestTime && (
                <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-[#34d399]">
                  <Award className="w-3 h-3" aria-hidden="true" />
                  New best time
                </span>
              )}
            </div>
          ) : (
            <div className="rounded-xl bg-[#1a1f2c] border border-white/8 p-3.5">
              <span className="block text-[11px] text-[#8a96ae]">Mode</span>
              <span className="block text-lg font-semibold text-[#f4f6fa] mt-1">
                Practice
              </span>
            </div>
          )}

          <div className="rounded-xl bg-[#1a1f2c] border border-white/8 p-3.5">
            <span className="block text-[11px] text-[#8a96ae]">Moves</span>
            <span className="block font-mono tabular-nums text-2xl font-semibold text-[#f4f6fa] mt-1">
              {result.moves}
            </span>
            {result.isNewLowestMoves && (
              <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-[#60a5fa]">
                <Award className="w-3 h-3" aria-hidden="true" />
                Lowest moves
              </span>
            )}
          </div>
        </div>

        {result.mode === 'timed' && result.assisted && (
          <p className="mt-3.5 text-xs text-[#f59e0b] bg-[#2a2012] border border-[#f59e0b]/25 rounded-lg px-3 py-2">
            Assisted solve (undo/redo used) — excluded from unassisted personal bests.
          </p>
        )}

        {result.mode === 'timed' && personalBests.bestTimeMs !== null && (
          <p className="mt-3 text-xs text-[#8a96ae] tabular-nums">
            {controlLabel} best: {formatTimeMs(personalBests.bestTimeMs)} · {personalBests.lowestMoves} moves
          </p>
        )}

        <div className="flex items-center gap-2.5 mt-5">
          <button
            type="button"
            data-start="true"
            onClick={onNewScramble}
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#f4f6fa] text-[#0d0f14] font-semibold text-sm hover:bg-white transition-colors cursor-pointer"
          >
            <Shuffle className="w-4 h-4" aria-hidden="true" />
            New Scramble
          </button>
          <button
            type="button"
            onClick={onKeepExploring}
            className="px-4 py-2.5 rounded-xl bg-[#1c2231] text-[#dce2ee] border border-white/10 text-sm font-medium hover:bg-[#252d40] transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
