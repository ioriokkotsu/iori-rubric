import React from 'react';
import { Compass, RotateCcw, RotateCw, Ban } from 'lucide-react';
import { Vec2 } from '../engine/mouseControls';
import { ViewDirection } from '../engine/controls';

export type DragIndicatorState =
  | {
      readonly kind: 'layer';
      readonly x: number;
      readonly y: number;
      readonly arrowDir2D: Vec2;
      readonly label: string;
      readonly isWide: boolean;
      readonly canCommit: boolean;
      readonly angle: number;
    }
  | {
      readonly kind: 'face';
      readonly x: number;
      readonly y: number;
      readonly clockwise: boolean;
      readonly label: string;
      readonly isWide: boolean;
      readonly canCommit: boolean;
      readonly angle: number;
    }
  | {
      readonly kind: 'view';
      readonly x: number;
      readonly y: number;
      readonly snapDirection: ViewDirection | null;
      readonly snapSteps: 0 | 1 | 2;
    }
  | {
      readonly kind: 'invalid';
      readonly x: number;
      readonly y: number;
      readonly message: string;
    };

export interface DragIndicatorHandle {
  update(indicator: DragIndicatorState | null): void;
}

export const DragIndicator = React.forwardRef<DragIndicatorHandle>(function DragIndicator(_, ref) {
  const [indicator, update] = React.useState<DragIndicatorState | null>(null);
  React.useImperativeHandle(ref, () => ({ update }), []);
  if (!indicator) return null;

  const left = Math.max(12, Math.min(indicator.x + 16, window.innerWidth - 213));
  const top = Math.max(12, Math.min(indicator.y - 55, window.innerHeight - 52));

  if (indicator.kind === 'invalid') {
    return (
      <div
        className="fixed z-30 pointer-events-none inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#161a24]/95 border border-[#f59e0b]/40 text-[#fcd34d] text-[11px] font-medium shadow-lg"
        style={{ left, top }}
        data-testid="mouse-drag-indicator"
      >
        <Ban className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{indicator.message}</span>
      </div>
    );
  }

  if (indicator.kind === 'view') {
    const label = indicator.snapDirection
      ? `View ${indicator.snapDirection} ${indicator.snapSteps * 90}°`
      : 'Rotate view';
    return (
      <div
        className={`fixed z-30 pointer-events-none inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#161a24]/95 border text-[11px] font-medium shadow-lg ${
          indicator.snapDirection
            ? 'border-[#60a5fa]/70 text-[#eef5ff]'
            : 'border-white/15 text-[#a7b3c9]'
        }`}
        style={{ left, top }}
        data-testid="mouse-drag-indicator"
      >
        <Compass className="w-3.5 h-3.5 text-[#60a5fa] shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </div>
    );
  }

  if (indicator.kind === 'face') {
    const accent = indicator.isWide
      ? indicator.canCommit
        ? 'border-[#f59e0b]/80 text-[#fef3c7]'
        : 'border-[#f59e0b]/40 text-[#fcd34d]/80'
      : indicator.canCommit
      ? 'border-[#38bdf8]/80 text-[#eef5ff]'
      : 'border-[#38bdf8]/40 text-[#bae6fd]/80';

    return (
      <div
        className={`fixed z-30 pointer-events-none inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#141822]/95 border text-[11px] font-medium shadow-lg ${accent}`}
        style={{ left, top }}
        data-testid="mouse-drag-indicator"
      >
        {indicator.clockwise ? (
          <RotateCw
            className={`w-3.5 h-3.5 shrink-0 ${indicator.isWide ? 'text-[#fbbf24]' : 'text-[#38bdf8]'}`}
            aria-hidden="true"
          />
        ) : (
          <RotateCcw
            className={`w-3.5 h-3.5 shrink-0 ${indicator.isWide ? 'text-[#fbbf24]' : 'text-[#38bdf8]'}`}
            aria-hidden="true"
          />
        )}
        <span>{indicator.label}</span>
        <span className="font-mono tabular-nums">{Math.floor(indicator.angle * 180 / Math.PI)}°</span>
      </div>
    );
  }

  // Layer directional arrow rotated to the exact projected 2D screen drag direction
  const angleDeg = (Math.atan2(indicator.arrowDir2D.y, indicator.arrowDir2D.x) * 180) / Math.PI;
  const accent = indicator.isWide
    ? indicator.canCommit
      ? 'border-[#f59e0b]/80 text-[#fef3c7]'
      : 'border-[#f59e0b]/40 text-[#fcd34d]/80'
    : indicator.canCommit
    ? 'border-[#38bdf8]/80 text-[#eef5ff]'
    : 'border-[#38bdf8]/40 text-[#bae6fd]/80';

  return (
    <div
      className={`fixed z-30 pointer-events-none inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#141822]/95 border text-[11px] font-medium shadow-lg ${accent}`}
      style={{ left, top }}
      data-testid="mouse-drag-indicator"
    >
      <svg
        width="16"
        height="16"
        viewBox="0 0 16 16"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
        style={{ transform: `rotate(${angleDeg}deg)` }}
      >
        <path
          d="M2.5 8H13M13 8L9 4M13 8L9 12"
          stroke={indicator.isWide ? '#fbbf24' : '#38bdf8'}
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span>{indicator.label}</span>
        <span className="font-mono tabular-nums">{Math.floor(indicator.angle * 180 / Math.PI)}°</span>
      {indicator.isWide && (
        <span className="font-mono text-[10px] font-bold text-[#fbbf24]">2×</span>
      )}
    </div>
  );
});
