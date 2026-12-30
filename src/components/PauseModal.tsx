import React from 'react';
import { Keyboard, Play, Shuffle, SlidersHorizontal, Home } from 'lucide-react';
import { ControlMode } from '../engine/manualControls';

interface PauseModalProps {
  controlMode: ControlMode;
  onResume: () => void;
  onNewScramble: () => void;
  onOpenHelp: () => void;
  onOpenSettings: () => void;
  onReturnToTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  controlMode,
  onResume,
  onNewScramble,
  onOpenHelp,
  onOpenSettings,
  onReturnToTitle,
}) => {
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-modal-title"
      data-testid="pause-modal"
      onClick={onResume}
    >
      <div
        className="w-full max-w-xs rounded-2xl bg-[#141822] border border-white/12 p-5 sm:p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="text-center">
          <p className="text-xs font-medium text-[#60a5fa]">
            {controlMode === 'manual' ? 'Manual Mode' : 'Classic Mode'}
          </p>
          <h2
            id="pause-modal-title"
            className="text-xl font-bold text-[#f4f6fa] tracking-tight mt-0.5"
          >
            Paused
          </h2>
        </div>

        <div className="flex flex-col gap-2 mt-5">
          <button
            type="button"
            onClick={onResume}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#f4f6fa] text-[#0d0f14] font-semibold text-sm hover:bg-white transition-colors cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" aria-hidden="true" />
            Resume
          </button>

          <button
            type="button"
            onClick={onNewScramble}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#1c2231] text-[#dce2ee] border border-white/10 text-sm font-medium hover:bg-[#252d40] transition-colors cursor-pointer"
          >
            <Shuffle className="w-4 h-4 text-[#60a5fa]" aria-hidden="true" />
            New Scramble
          </button>

          <button
            type="button"
            onClick={onOpenHelp}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#1a1f2c] text-[#cfd7e6] border border-white/8 text-sm font-medium hover:bg-[#23293a] transition-colors cursor-pointer"
          >
            <Keyboard className="w-4 h-4" aria-hidden="true" />
            Controls Reference
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#1a1f2c] text-[#cfd7e6] border border-white/8 text-sm font-medium hover:bg-[#23293a] transition-colors cursor-pointer"
          >
            <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
            Settings
          </button>

          <button
            type="button"
            onClick={onReturnToTitle}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-[#9aa6be] hover:text-white hover:bg-white/6 text-xs font-medium transition-colors cursor-pointer mt-1"
          >
            <Home className="w-3.5 h-3.5" aria-hidden="true" />
            Title Screen
          </button>
        </div>
      </div>
    </div>
  );
};
