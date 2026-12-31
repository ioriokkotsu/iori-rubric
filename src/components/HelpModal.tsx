import React, { useState } from 'react';
import { X, AlertTriangle } from 'lucide-react';
import { GridKey, ModifierState, ScreenMove } from '../engine/controls';
import { ControlMode, resolveManualSequence } from '../engine/manualControls';

interface HelpModalProps {
  controlMode: ControlMode;
  onClose: () => void;
  onExecuteShortcut: (key: GridKey, modifiers: ModifierState) => void;
  onExecuteScreenMove: (move: ScreenMove) => void;
}

interface ClassicShortcutRow {
  keys: string;
  action: string;
  trigger?: { key: GridKey; shift: boolean; alt: boolean };
}

interface ManualShortcutRow {
  keys: string;
  action: string;
  manualTrigger?: { start: GridKey; end: GridKey; wide: boolean };
}

const CLASSIC_SECTIONS: Array<{ title: string; rows: ClassicShortcutRow[] }> = [
  {
    title: 'Horizontal Rows',
    rows: [
      { keys: 'Q / E', action: 'Upper row right / left' },
      { keys: 'A / D', action: 'Middle row right / left' },
      { keys: 'Z / C', action: 'Bottom row right / left' },
    ],
  },
  {
    title: 'Vertical Columns',
    rows: [
      { keys: 'W / X', action: 'Middle column down / up' },
      { keys: 'Shift + Q / Z', action: 'Left column down / up' },
      { keys: 'Shift + W / X', action: 'Middle column down / up' },
      { keys: 'Shift + E / C', action: 'Right column down / up' },
    ],
  },
  {
    title: 'Front Face',
    rows: [
      { keys: 'S', action: 'Front face clockwise' },
      { keys: 'Shift + S', action: 'Front face anticlockwise' },
    ],
  },
  {
    title: 'Wide Turns (Hold Alt)',
    rows: [
      { keys: 'Alt + Q', action: 'Top two rows right', trigger: { key: 'Q', shift: false, alt: true } },
      { keys: 'Alt + E', action: 'Top two rows left', trigger: { key: 'E', shift: false, alt: true } },
      { keys: 'Alt + Z', action: 'Bottom two rows right', trigger: { key: 'Z', shift: false, alt: true } },
      { keys: 'Alt + C', action: 'Bottom two rows left', trigger: { key: 'C', shift: false, alt: true } },
      { keys: 'Alt + S', action: 'Front two layers clockwise', trigger: { key: 'S', shift: false, alt: true } },
      { keys: 'Alt + Shift + Q', action: 'Left & middle cols down', trigger: { key: 'Q', shift: true, alt: true } },
      { keys: 'Alt + Shift + Z', action: 'Left & middle cols up', trigger: { key: 'Z', shift: true, alt: true } },
      { keys: 'Alt + Shift + E', action: 'Right & middle cols down', trigger: { key: 'E', shift: true, alt: true } },
      { keys: 'Alt + Shift + C', action: 'Right & middle cols up', trigger: { key: 'C', shift: true, alt: true } },
      { keys: 'Alt + Shift + S', action: 'Front two layers anticlockwise', trigger: { key: 'S', shift: true, alt: true } },
    ],
  },
  {
    title: 'Whole-Cube View & Utility',
    rows: [
      { keys: 'Left / Right Arrow', action: 'Rotate whole cube view left / right 90°' },
      { keys: 'Up / Down Arrow', action: 'Rotate whole cube view up / down 90°' },
      { keys: 'Ctrl + Z / Ctrl + Y', action: 'Undo / Redo move' },
      { keys: 'Space', action: 'Start new scramble' },
      { keys: 'Esc', action: 'Open pause menu / close dialog' },
    ],
  },
];

const MANUAL_SECTIONS: Array<{ title: string; rows: ManualShortcutRow[] }> = [
  {
    title: 'Horizontal Rows (Sequential)',
    rows: [
      { keys: 'Q → E / E → Q', action: 'Top row right / left' },
      { keys: 'A → D / D → A', action: 'Middle row right / left' },
      { keys: 'Z → C / C → Z', action: 'Bottom row right / left' },
    ],
  },
  {
    title: 'Vertical Columns (No Shift)',
    rows: [
      { keys: 'Q → Z / Z → Q', action: 'Left column down / up' },
      { keys: 'W → X / X → W', action: 'Middle column down / up' },
      { keys: 'E → C / C → E', action: 'Right column down / up' },
    ],
  },
  {
    title: 'Front Face',
    rows: [
      { keys: 'S → E', action: 'Front face clockwise' },
      { keys: 'S → Q', action: 'Front face anticlockwise' },
    ],
  },
  {
    title: 'Wide Two-Layer Turns (Hold Alt Throughout)',
    rows: [
      { keys: 'Alt + Q → E', action: 'Top two rows right', manualTrigger: { start: 'Q', end: 'E', wide: true } },
      { keys: 'Alt + E → Q', action: 'Top two rows left', manualTrigger: { start: 'E', end: 'Q', wide: true } },
      { keys: 'Alt + Z → C', action: 'Bottom two rows right', manualTrigger: { start: 'Z', end: 'C', wide: true } },
      { keys: 'Alt + C → Z', action: 'Bottom two rows left', manualTrigger: { start: 'C', end: 'Z', wide: true } },
      { keys: 'Alt + Q → Z', action: 'Left & middle cols down', manualTrigger: { start: 'Q', end: 'Z', wide: true } },
      { keys: 'Alt + Z → Q', action: 'Left & middle cols up', manualTrigger: { start: 'Z', end: 'Q', wide: true } },
      { keys: 'Alt + E → C', action: 'Right & middle cols down', manualTrigger: { start: 'E', end: 'C', wide: true } },
      { keys: 'Alt + C → E', action: 'Right & middle cols up', manualTrigger: { start: 'C', end: 'E', wide: true } },
      { keys: 'Alt + S → E', action: 'Front two layers clockwise', manualTrigger: { start: 'S', end: 'E', wide: true } },
      { keys: 'Alt + S → Q', action: 'Front two layers anticlockwise', manualTrigger: { start: 'S', end: 'Q', wide: true } },
    ],
  },
  {
    title: 'View, Safety & Utility',
    rows: [
      { keys: 'Esc', action: 'Cancel active drag or pending selection first, or open pause menu' },
      { keys: 'Arrow Keys', action: 'Rotate whole cube view 90° (clears pending selection)' },
      { keys: 'Ctrl + Z / Ctrl + Y', action: 'Undo / Redo move' },
      { keys: 'Space', action: 'Start new scramble' },
    ],
  },
];

const MOUSE_ROWS: Array<{ keys: string; action: string }> = [
  { keys: 'One finger', action: 'Drag a layer. Release at 45° or beyond to turn, or drag back to cancel.' },
  { keys: 'Two fingers', action: 'Drag together to change the view. Any pending layer turn is cancelled.' },
  { keys: 'Wide', action: 'Tap Wide, then drag an outer layer to turn two layers together.' },
  { keys: 'Left-Drag Sticker', action: 'Turn that row or column 90° (front, top, or side faces)' },
  { keys: 'Right-Drag Face', action: 'Rotate visible face CW / CCW around its center' },
  { keys: 'Alt + Left-Drag', action: 'Wide two-layer outer turn (middle layer ignored)' },
  { keys: 'Alt + Right-Drag', action: 'Rotate visible face + adjacent inner layer' },
  { keys: 'Shift + Left-Drag', action: 'Rotate whole-cube view smoothly & snap to 90°' },
  { keys: 'Esc / Release Mod', action: 'Safely cancel an incomplete drag without turning' },
];

export const HelpModal: React.FC<HelpModalProps> = ({
  controlMode,
  onClose,
  onExecuteShortcut,
  onExecuteScreenMove,
}) => {
  const [activeTab, setActiveTab] = useState<ControlMode>(controlMode);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="help-modal-title"
      data-testid="help-modal"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[86vh] overflow-y-auto rounded-2xl bg-[#141822] border border-white/12 p-5 sm:p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-white/8">
          <div>
            <h2 id="help-modal-title" className="text-lg font-semibold text-[#f4f6fa]">
              Keyboard Controls Reference
            </h2>
            <p className="text-xs text-[#8f9bb3] mt-1">
              {activeTab === 'manual'
                ? 'Press a starting key, then a destination key sequentially. Counts as one move; timer starts on completion.'
                : 'All turns are relative to the currently visible front face. Arrow keys rotate the view only.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close controls reference"
            className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[#9aa6be] hover:text-white hover:bg-white/8 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Classic / Manual Reference Tabs */}
        <div
          className="mt-4 inline-flex items-center p-1 rounded-xl bg-[#1a1f2c] border border-white/8"
          role="tablist"
          aria-label="Control mode reference tabs"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'classic'}
            onClick={() => setActiveTab('classic')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              activeTab === 'classic'
                ? 'bg-[#2a3347] text-white'
                : 'text-[#8e9ab2] hover:text-white'
            }`}
          >
            Classic Mode{controlMode === 'classic' ? ' (Active)' : ''}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'manual'}
            onClick={() => setActiveTab('manual')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              activeTab === 'manual'
                ? 'bg-[#2a3347] text-white'
                : 'text-[#8e9ab2] hover:text-white'
            }`}
          >
            Manual Mode{controlMode === 'manual' ? ' (Active)' : ''}
          </button>
        </div>

        {activeTab === 'classic' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mt-5">
            {CLASSIC_SECTIONS.map((section) => (
              <div key={section.title} className={section.title.startsWith('Wide') ? 'md:col-span-2' : ''}>
                <h3 className="text-xs font-semibold text-[#cfd7e6] mb-2.5">
                  {section.title}
                </h3>
                <div
                  className={
                    section.title.startsWith('Wide')
                      ? 'grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5'
                      : 'space-y-1.5'
                  }
                >
                  {section.rows.map((row) => (
                    <div
                      key={row.keys}
                      className="flex items-center justify-between gap-3 py-1.5 border-b border-white/6 last:border-b-0"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <kbd className="font-mono text-[11px] font-medium text-[#eef2f9] bg-[#1e2433] border border-white/10 rounded px-1.5 py-0.5 whitespace-nowrap shrink-0">
                          {row.keys}
                        </kbd>
                        <span className="text-xs text-[#a5b0c6] leading-snug">
                          {row.action}
                        </span>
                      </div>
                      {row.trigger && (
                        <button
                          type="button"
                          onClick={() => {
                            onExecuteShortcut(row.trigger!.key, {
                              shift: row.trigger!.shift,
                              alt: row.trigger!.alt,
                            });
                          }}
                          className="text-[11px] font-medium text-[#f59e0b] hover:text-[#fbbf24] px-2 py-0.5 rounded bg-[#2a2114] border border-[#f59e0b]/30 hover:border-[#f59e0b]/60 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                        >
                          Run
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mt-5">
            {MANUAL_SECTIONS.map((section) => (
              <div key={section.title} className={section.title.startsWith('Wide') ? 'md:col-span-2' : ''}>
                <h3 className="text-xs font-semibold text-[#cfd7e6] mb-2.5">
                  {section.title}
                </h3>
                <div
                  className={
                    section.title.startsWith('Wide')
                      ? 'grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5'
                      : 'space-y-1.5'
                  }
                >
                  {section.rows.map((row) => (
                    <div
                      key={row.keys}
                      className="flex items-center justify-between gap-3 py-1.5 border-b border-white/6 last:border-b-0"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <kbd className="font-mono text-[11px] font-medium text-[#eef2f9] bg-[#1e2433] border border-white/10 rounded px-1.5 py-0.5 whitespace-nowrap shrink-0">
                          {row.keys}
                        </kbd>
                        <span className="text-xs text-[#a5b0c6] leading-snug">
                          {row.action}
                        </span>
                      </div>
                      {row.manualTrigger && (
                        <button
                          type="button"
                          onClick={() => {
                            const move = resolveManualSequence(
                              row.manualTrigger!.start,
                              row.manualTrigger!.end,
                              row.manualTrigger!.wide,
                            );
                            if (move) onExecuteScreenMove(move);
                          }}
                          className="text-[11px] font-medium text-[#f59e0b] hover:text-[#fbbf24] px-2 py-0.5 rounded bg-[#2a2114] border border-[#f59e0b]/30 hover:border-[#f59e0b]/60 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                        >
                          Run
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Direct 3D Mouse Controls (available in both Classic & Manual modes) */}
        <div
          className="mt-5 pt-4 border-t border-white/8"
          data-testid="help-mouse-section"
        >
          <h3 className="text-xs font-semibold text-[#cfd7e6] mb-2.5">
            Mouse and touch · Classic and Manual
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5">
            {MOUSE_ROWS.map((row) => (
              <div
                key={row.keys}
                className="flex items-center gap-2 py-1.5 border-b border-white/6 last:border-b-0"
              >
                <kbd className="font-mono text-[11px] font-medium text-[#eef2f9] bg-[#1e2433] border border-white/10 rounded px-1.5 py-0.5 whitespace-nowrap shrink-0">
                  {row.keys}
                </kbd>
                <span className="text-xs text-[#a5b0c6] leading-snug">
                  {row.action}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Explicit Windows Alt / Alt+Shift Compatibility Note */}
        <div className="mt-5 rounded-xl bg-[#1b1c22] border border-[#f59e0b]/25 p-3.5 flex items-start gap-3">
          <AlertTriangle className="w-4 h-4 text-[#f59e0b] shrink-0 mt-0.5" aria-hidden="true" />
          <div className="text-xs text-[#b7c1d4] leading-relaxed">
            <p className="font-medium text-[#f4f6fa]">
              Windows Alt &amp; Browser Compatibility
            </p>
            {activeTab === 'manual' ? (
              <p className="mt-1">
                In Manual Mode, hold <span className="font-mono text-[#eef1f6]">Alt</span> through both keys for wide two-layer turns—releasing{' '}
                <span className="font-mono text-[#eef1f6]">Alt</span> early safely cancels the sequence rather than running a single-layer turn.
                If Windows intercepts <span className="font-mono text-[#eef1f6]">Alt</span> for browser menu focus, use the on-screen{' '}
                <span className="font-mono text-[#f59e0b]">Wide</span> button in the control guide or the direct{' '}
                <span className="text-[#f59e0b]">Run</span> buttons above. Unspecified key pairs do nothing.
              </p>
            ) : (
              <p className="mt-1">
                On Windows, the browser or OS may intercept <span className="font-mono text-[#eef1f6]">Alt</span> (menu focus) or{' '}
                <span className="font-mono text-[#eef1f6]">Alt+Shift</span> (keyboard layout switch) before the page receives the key.
                IoriRubric preserves the exact approved shortcuts and provides equivalent on-screen{' '}
                <span className="font-mono text-[#f59e0b]">Wide</span> and <span className="font-mono text-[#60a5fa]">Shift</span>{' '}
                buttons in the control guide (plus the direct <span className="text-[#f59e0b]">Run</span> buttons above).
                Unassigned combos (like Alt+A/D/W/X) intentionally do nothing.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
