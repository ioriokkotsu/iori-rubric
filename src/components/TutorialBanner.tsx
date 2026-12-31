import React from 'react';
import { Check, ChevronRight, X } from 'lucide-react';
import { ControlMode } from '../engine/manualControls';

export interface TutorialStepDef {
  readonly id: 'horizontal' | 'vertical' | 'front' | 'wide' | 'view';
  readonly title: string;
  readonly prompt: string;
  readonly keysHint: string;
  readonly mouseHint: string;
}

export const CLASSIC_TUTORIAL_STEPS: readonly TutorialStepDef[] = [
  {
    id: 'horizontal',
    title: 'Horizontal Rows',
    prompt: 'Slide the upper, middle, or bottom row left and right.',
    keysHint: 'Keys: Q / E (top), A / D (middle), or Z / C (bottom)',
    mouseHint: 'Drag a piece horizontally with a mouse or one finger.',
  },
  {
    id: 'vertical',
    title: 'Vertical Columns',
    prompt: 'Move columns up or down. Hold Shift for left and right columns.',
    keysHint: 'Keys: W / X (middle) or Shift + Q / Z / E / C',
    mouseHint: 'Drag a column up or down with a mouse or one finger.',
  },
  {
    id: 'front',
    title: 'Front Face',
    prompt: 'Spin the visible front face clockwise or anticlockwise.',
    keysHint: 'Keys: S (clockwise) or Shift + S (anticlockwise)',
    mouseHint: 'Right-drag around the center, or swipe the front row of the top face.',
  },
  {
    id: 'wide',
    title: 'Wide Two-Layer Turns',
    prompt: 'Hold Alt (or tap the Wide button below) to move two adjacent layers at once.',
    keysHint: 'Keys: Alt + Q / E / Z / C / S or Alt + Shift + Q / Z / E / C / S',
    mouseHint: 'Tap Wide or hold Alt, then drag an outer layer.',
  },
  {
    id: 'view',
    title: 'Whole-Cube View',
    prompt: 'Rotate the whole cube 90° without altering puzzle state or moves.',
    keysHint: 'Keys: Arrow Keys (or use the View compass)',
    mouseHint: 'Drag with two fingers or Shift + left mouse to change the view.',
  },
];

export const MANUAL_TUTORIAL_STEPS: readonly TutorialStepDef[] = [
  {
    id: 'horizontal',
    title: 'Horizontal Rows (Two Keys)',
    prompt: 'Press a starting edge key, then the opposite edge key to pull that row across.',
    keysHint: 'Keys: Q → E (top right), A → D (mid right), or Z → C (bot right)',
    mouseHint: 'Drag a piece horizontally with a mouse or one finger.',
  },
  {
    id: 'vertical',
    title: 'Vertical Columns (No Shift)',
    prompt: 'Select a top or bottom key and move vertically toward its opposite key.',
    keysHint: 'Keys: Q → Z (left down), W → X (mid down), or E → C (right down)',
    mouseHint: 'Drag a column up or down with a mouse or one finger.',
  },
  {
    id: 'front',
    title: 'Front Face Rotation',
    prompt: 'Start from center S, then tap E for clockwise or Q for anticlockwise.',
    keysHint: 'Keys: S → E (clockwise) or S → Q (anticlockwise)',
    mouseHint: 'Right-drag around the center, or swipe the front row of the top face.',
  },
  {
    id: 'wide',
    title: 'Wide Two-Layer Turns',
    prompt: 'Hold Alt throughout both keys (or toggle the on-screen Wide button) for two layers.',
    keysHint: 'Keys: Alt + Q → E, Alt + Q → Z, or Alt + S → E (Esc cancels)',
    mouseHint: 'Tap Wide or hold Alt, then drag an outer layer.',
  },
  {
    id: 'view',
    title: 'Whole-Cube View',
    prompt: 'Rotate the whole cube 90° without altering puzzle state or starting the timer.',
    keysHint: 'Keys: Arrow Keys (or use the View compass)',
    mouseHint: 'Drag with two fingers or Shift + left mouse to change the view.',
  },
];

export function getTutorialSteps(controlMode: ControlMode): readonly TutorialStepDef[] {
  return controlMode === 'manual' ? MANUAL_TUTORIAL_STEPS : CLASSIC_TUTORIAL_STEPS;
}

interface TutorialBannerProps {
  controlMode: ControlMode;
  stepIndex: number;
  completedStep: boolean;
  onNext: () => void;
  onClose: () => void;
}

export const TutorialBanner: React.FC<TutorialBannerProps> = ({
  controlMode,
  stepIndex,
  completedStep,
  onNext,
  onClose,
}) => {
  const steps = getTutorialSteps(controlMode);
  const step = steps[stepIndex];
  if (!step) return null;
  const isLast = stepIndex === steps.length - 1;
  const modeLabel = controlMode === 'manual' ? 'Manual Tutorial' : 'Classic Tutorial';

  return (
    <aside
      className="fixed top-[88px] sm:top-[76px] left-3 right-3 sm:right-auto sm:left-6 z-20 sm:w-[330px] rounded-xl bg-[#151924]/95 border border-white/12 p-4 shadow-xl shadow-black/40"
      aria-label="Interactive tutorial"
      data-testid="tutorial-banner"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-[11px] font-medium text-[#60a5fa]">
            {modeLabel} · Step {stepIndex + 1} of {steps.length}
          </p>
          <h2 className="text-sm font-semibold text-[#f4f6fa] mt-0.5">
            {step.title}
          </h2>
        </div>

        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onClose();
          }}
          aria-label="Close tutorial"
          className="w-7 h-7 rounded-md inline-flex items-center justify-center text-[#8e9ab2] hover:text-white hover:bg-white/8 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      <p className="text-xs text-[#b7c2d6] mt-2 leading-relaxed">
        {step.prompt}
      </p>

      <p className="text-[11px] font-mono text-[#dde4f0] bg-[#1c2231] border border-white/8 rounded-lg px-2.5 py-1.5 mt-2.5">
        {step.keysHint}
      </p>

      <p
        className="text-[11px] text-[#a5b4cc] bg-[#18202f] border border-white/6 rounded-lg px-2.5 py-1.5 mt-1.5"
        data-testid="tutorial-mouse-hint"
      >
        {step.mouseHint}
      </p>

      <div className="flex items-center justify-between mt-3">
        <span
          className={`text-xs font-medium inline-flex items-center gap-1.5 ${
            completedStep ? 'text-[#34d399]' : 'text-[#7f8ca4]'
          }`}
        >
          {completedStep ? (
            <>
              <Check className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Nice move!</span>
            </>
          ) : (
            <span>Perform the move to continue</span>
          )}
        </span>

        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onNext();
          }}
          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
            completedStep
              ? 'bg-[#2563eb] text-white hover:bg-[#3b82f6]'
              : 'text-[#9aa6be] hover:text-white hover:bg-white/6'
          }`}
        >
          <span>{isLast ? 'Finish' : completedStep ? 'Next' : 'Skip'}</span>
          <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
};
