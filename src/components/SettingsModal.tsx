import React from 'react';
import { X, Trash2 } from 'lucide-react';
import { GameSettings, PersonalBests, RotationSpeed, formatTimeMs } from '../engine/gameSession';

interface SettingsModalProps {
  settings: GameSettings;
  personalBests: PersonalBests;
  onChangeSettings: (next: GameSettings) => void;
  onClearRecords: () => void;
  onClose: () => void;
}

const SPEED_OPTIONS: Array<{ value: RotationSpeed; label: string }> = [
  { value: 'fast', label: 'Fast' },
  { value: 'normal', label: 'Normal' },
  { value: 'smooth', label: 'Smooth' },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  personalBests,
  onChangeSettings,
  onClearRecords,
  onClose,
}) => {
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-[#141822] border border-white/12 p-5 sm:p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-4 border-b border-white/8">
          <h2 id="settings-modal-title" className="text-lg font-semibold text-[#f4f6fa]">
            Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[#9aa6be] hover:text-white hover:bg-white/8 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-5 mt-5">
          {/* Rotation Speed */}
          <div>
            <label className="block text-xs font-medium text-[#cfd7e6] mb-2">
              Rotation Speed
            </label>
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#1a1f2c] border border-white/8">
              {SPEED_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={settings.rotationSpeed === opt.value}
                  onClick={() =>
                    onChangeSettings({ ...settings, rotationSpeed: opt.value })
                  }
                  className={`py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                    settings.rotationSpeed === opt.value
                      ? 'bg-[#2a3347] text-white'
                      : 'text-[#8e9ab2] hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Toggle Rows */}
          <div className="space-y-3">
            <label className="flex items-center justify-between gap-4 cursor-pointer">
              <div>
                <span className="block text-sm font-medium text-[#eef1f6]">
                  Reduced Motion
                </span>
                <span className="block text-xs text-[#8a96ae]">
                  Snap layer turns cleanly without sweeping animations
                </span>
              </div>
              <input
                type="checkbox"
                checked={settings.reducedMotion}
                onChange={(e) =>
                  onChangeSettings({ ...settings, reducedMotion: e.target.checked })
                }
                className="w-4 h-4 accent-[#3b82f6] cursor-pointer shrink-0"
              />
            </label>

            <label className="flex items-center justify-between gap-4 cursor-pointer">
              <div>
                <span className="block text-sm font-medium text-[#eef1f6]">
                  Show Control Guide
                </span>
                <span className="block text-xs text-[#8a96ae]">
                  Display the miniature QWE/ASD/ZXC keypad below the cube
                </span>
              </div>
              <input
                type="checkbox"
                checked={settings.showControlGuide}
                onChange={(e) =>
                  onChangeSettings({ ...settings, showControlGuide: e.target.checked })
                }
                className="w-4 h-4 accent-[#3b82f6] cursor-pointer shrink-0"
              />
            </label>

            <label className="flex items-center justify-between gap-4 cursor-pointer">
              <div>
                <span className="block text-sm font-medium text-[#eef1f6]">
                  Sound Effects
                </span>
                <span className="block text-xs text-[#8a96ae]">
                  Subtle procedural turn clicks and solve chime (muted by default)
                </span>
              </div>
              <input
                type="checkbox"
                checked={settings.soundEnabled}
                onChange={(e) =>
                  onChangeSettings({ ...settings, soundEnabled: e.target.checked })
                }
                className="w-4 h-4 accent-[#3b82f6] cursor-pointer shrink-0"
              />
            </label>
          </div>

          {/* Personal Bests Summary & Clear */}
          <div className="pt-4 border-t border-white/8 flex items-center justify-between gap-3">
            <div className="text-xs text-[#8f9bb3]">
              <p className="font-medium text-[#cfd7e6]">Timed Personal Bests</p>
              <p className="mt-0.5 tabular-nums">
                {personalBests.bestTimeMs !== null
                  ? `${formatTimeMs(personalBests.bestTimeMs)} · ${personalBests.lowestMoves} moves (${personalBests.timedSolvesCount} unassisted)`
                  : 'No unassisted timed solves recorded yet'}
              </p>
            </div>
            {personalBests.bestTimeMs !== null && (
              <button
                type="button"
                onClick={onClearRecords}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-[#f87171] bg-[#2a171c] border border-[#f87171]/25 hover:bg-[#381d24] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                Clear
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
