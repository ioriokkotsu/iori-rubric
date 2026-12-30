import React from 'react';
import { X, AlertTriangle } from 'lucide-react';
import { GridKey, ModifierState } from '../engine/controls';

interface HelpModalProps {
  onClose: () => void;
  onExecuteShortcut: (key: GridKey, modifiers: ModifierState) => void;
}

interface ShortcutRow {
  keys: string;
  action: string;
  trigger?: { key: GridKey; shift: boolean; alt: boolean };
}

const SECTIONS: Array<{ title: string; rows: ShortcutRow[] }> = [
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
    ],
  },
];

export const HelpModal: React.FC<HelpModalProps> = ({
  onClose,
  onExecuteShortcut,
}) => {
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="help-modal-title"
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
              All turns are relative to the currently visible front face. Arrow keys rotate the view only.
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

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mt-5">
          {SECTIONS.map((section) => (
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
                      <span className="text-xs text-[#a5b0c6] truncate">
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

        {/* Explicit Windows Alt / Alt+Shift Compatibility Note */}
        <div className="mt-5 rounded-xl bg-[#1b1c22] border border-[#f59e0b]/25 p-3.5 flex items-start gap-3">
          <AlertTriangle className="w-4 h-4 text-[#f59e0b] shrink-0 mt-0.5" aria-hidden="true" />
          <div className="text-xs text-[#b7c1d4] leading-relaxed">
            <p className="font-medium text-[#f4f6fa]">
              Windows Alt &amp; Alt+Shift Compatibility
            </p>
            <p className="mt-1">
              On Windows, the browser or OS may intercept <span className="font-mono text-[#eef1f6]">Alt</span> (menu focus) or{' '}
              <span className="font-mono text-[#eef1f6]">Alt+Shift</span> (keyboard layout switch) before the page receives the key.
              IoriRubric preserves the exact approved shortcuts and provides equivalent on-screen{' '}
              <span className="font-mono text-[#f59e0b]">Alt</span> and <span className="font-mono text-[#60a5fa]">Shift</span>{' '}
              buttons in the control guide (plus the direct <span className="text-[#f59e0b]">Run</span> buttons above).
              Unassigned combos (like Alt+A/D/W/X) intentionally do nothing.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
