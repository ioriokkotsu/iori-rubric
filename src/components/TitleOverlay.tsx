import React from 'react';
import { Play, BookOpen } from 'lucide-react';

interface TitleOverlayProps {
  onStartPlay: () => void;
  onStartTutorial: () => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  onStartPlay,
  onStartTutorial,
}) => {
  return (
    <div
      className="fixed inset-0 z-30 flex flex-col justify-between pointer-events-none px-6 py-7 sm:px-10 sm:py-9"
      role="region"
      aria-label="Welcome to IoriRubric"
    >
      {/* Top-left refined bespoke SVG emblem + brand lockup */}
      <div className="flex items-center gap-3.5 pointer-events-auto self-start">
        <svg
          width="36"
          height="36"
          viewBox="0 0 36 36"
          fill="none"
          aria-hidden="true"
          className="shrink-0"
        >
          <rect x="2" y="2" width="32" height="32" rx="7" fill="#151821" stroke="#2c3345" strokeWidth="1.5" />
          <rect x="6.5" y="6.5" width="6.5" height="6.5" rx="1.4" fill="#f4f6fa" />
          <rect x="14.75" y="6.5" width="6.5" height="6.5" rx="1.4" fill="#20a85b" />
          <rect x="23" y="6.5" width="6.5" height="6.5" rx="1.4" fill="#2667d4" />
          <rect x="6.5" y="14.75" width="6.5" height="6.5" rx="1.4" fill="#ec7424" />
          <rect x="14.75" y="14.75" width="6.5" height="6.5" rx="1.4" fill="#f2c938" />
          <rect x="23" y="14.75" width="6.5" height="6.5" rx="1.4" fill="#d93838" />
          <rect x="6.5" y="23" width="6.5" height="6.5" rx="1.4" fill="#20a85b" />
          <rect x="14.75" y="23" width="6.5" height="6.5" rx="1.4" fill="#f4f6fa" />
          <rect x="23" y="23" width="6.5" height="6.5" rx="1.4" fill="#ec7424" />
        </svg>
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#f4f6fa] leading-none">
            IoriRubric
          </h1>
          <p className="text-xs sm:text-sm text-[#94a0b8] mt-1">
            3×3×3 keyboard twisty cube
          </p>
        </div>
      </div>

      {/* Bottom negative-space action band (keeps center 3D cube 100% unobstructed) */}
      <div className="flex flex-col items-center gap-4 pb-2 pointer-events-auto">
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onStartPlay();
            }}
            className="inline-flex items-center gap-2.5 px-7 py-3 rounded-xl bg-[#f4f6fa] text-[#0d0f14] font-semibold text-sm sm:text-base tracking-tight hover:bg-white active:scale-[0.98] transition-all cursor-pointer shadow-lg shadow-black/40 whitespace-nowrap"
          >
            <Play className="w-4 h-4 fill-current" aria-hidden="true" />
            Play Cube
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onStartTutorial();
            }}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#181c26] text-[#dde3ef] border border-white/10 font-medium text-sm sm:text-base hover:bg-[#212736] hover:border-white/20 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap"
          >
            <BookOpen className="w-4 h-4 text-[#60a5fa]" aria-hidden="true" />
            Guided Tutorial
          </button>
        </div>

        <p className="text-xs text-[#8592ab] text-center tracking-wide">
          QWE / ASD / ZXC Turn · Shift Columns · Alt Wide · Arrows View · Space Scramble
        </p>
      </div>
    </div>
  );
};
