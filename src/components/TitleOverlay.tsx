import type { CubeStyleId } from '../engine/cubeStyles';
import { CollectionButton } from './CubeCollection';
import React from 'react';
import { Play, BookOpen } from 'lucide-react';
import { ControlMode } from '../engine/manualControls';

interface TitleOverlayProps {
  onOpenCollection: () => void;
  cubeStyle: CubeStyleId;
  controlMode: ControlMode;
  onSelectControlMode: (mode: ControlMode) => void;
  onStartPlay: () => void;
  onStartTutorial: () => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  controlMode,
  cubeStyle,
  onOpenCollection,
  onSelectControlMode,
  onStartPlay,
  onStartTutorial,
}) => {
  return (
    <div
      className="title-overlay z-30 flex flex-col justify-between pointer-events-none px-6 py-7 sm:px-10 sm:py-9"
      role="region"
      aria-label="Welcome to IoriRubric"
    >
      {/* Top-left refined bespoke SVG emblem + brand lockup */}
      <div className="flex items-center justify-between gap-4 w-full">
        <div className="flex items-center gap-3.5 pointer-events-auto">
          <svg
            width="36"
            height="36"
            viewBox="0 0 36 36"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect x="2" y="2" width="32" height="32" rx="7" fill="#151821" stroke="#2c3345" strokeWidth="1.5" />
            <rect x="6.5" y="6.5" width="6.5" height="6.5" rx="1.4" fill="#f2f4f8" />
            <rect x="14.75" y="6.5" width="6.5" height="6.5" rx="1.4" fill="#169c4f" />
            <rect x="23" y="6.5" width="6.5" height="6.5" rx="1.4" fill="#1e5bc6" />
            <rect x="6.5" y="14.75" width="6.5" height="6.5" rx="1.4" fill="#e56514" />
            <rect x="14.75" y="14.75" width="6.5" height="6.5" rx="1.4" fill="#f0c020" />
            <rect x="23" y="14.75" width="6.5" height="6.5" rx="1.4" fill="#cf2b2b" />
            <rect x="6.5" y="23" width="6.5" height="6.5" rx="1.4" fill="#169c4f" />
            <rect x="14.75" y="23" width="6.5" height="6.5" rx="1.4" fill="#f2f4f8" />
            <rect x="23" y="23" width="6.5" height="6.5" rx="1.4" fill="#e56514" />
          </svg>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#f4f6fa] leading-none">
              IoriRubric
            </h1>
            <p className="text-xs sm:text-sm text-[#94a0b8] mt-1">
              3×3×3 twisty cube
            </p>
          </div>
        </div>
        <CollectionButton current={cubeStyle} onClick={onOpenCollection} compact />
      </div>

      {/* Bottom negative-space action band (keeps center 3D cube 100% unobstructed) */}
      <div className="title-actions flex flex-col items-center gap-3.5 pb-1 pointer-events-auto">
        {/* Control Mode Selector: Classic vs Manual */}
        <div
          className="inline-flex items-center p-1 rounded-xl bg-[#141822]/95 border border-white/10"
          role="group"
          aria-label="Control system"
          data-testid="title-control-mode-selector"
        >
          <button
            type="button"
            aria-pressed={controlMode === 'classic'}
            onClick={(e) => {
              e.currentTarget.blur();
              onSelectControlMode('classic');
            }}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              controlMode === 'classic'
                ? 'bg-[#262d3f] text-[#f4f6fa]'
                : 'text-[#8c98b0] hover:text-[#dce2ee]'
            }`}
          >
            Classic Mode
          </button>
          <button
            type="button"
            aria-pressed={controlMode === 'manual'}
            onClick={(e) => {
              e.currentTarget.blur();
              onSelectControlMode('manual');
            }}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              controlMode === 'manual'
                ? 'bg-[#262d3f] text-[#f4f6fa]'
                : 'text-[#8c98b0] hover:text-[#dce2ee]'
            }`}
          >
            Manual Mode
          </button>
        </div>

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
          <span className="touch-hint">Drag a layer to turn · Two fingers to view</span>
          <span className="key-hint">{controlMode === 'classic'
            ? 'QWE / ASD / ZXC Turn · Shift Columns · Alt Wide · Arrows View · Space Scramble'
            : 'Two-Key Grid (Q → E, Q → Z, S → E) · Hold Alt Wide · Esc Cancel · Arrows View'}</span>
        </p>
      </div>
    </div>
  );
};
