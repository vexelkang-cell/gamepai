import { Play, Layers, Settings } from 'lucide-react';
import { getLevelById } from '../game/levels';
import { formatTime } from '../game/storage';
import type { SaveData } from '../game/types';

interface TitleOverlayProps {
  selectedLevelId: number;
  saveData: SaveData;
  onStart: () => void;
  onOpenLevels: () => void;
  onOpenSettings: () => void;
}

export function TitleOverlay({
  selectedLevelId,
  saveData,
  onStart,
  onOpenLevels,
  onOpenSettings,
}: TitleOverlayProps) {
  const level = getLevelById(selectedLevelId);
  const progress = saveData.levels[selectedLevelId];

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col items-center justify-between px-4 py-6 sm:py-10">
      {/* Upper calm sky scrim for crisp title contrast */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-72"
        style={{
          background:
            'linear-gradient(to bottom, rgba(12, 74, 110, 0.72) 0%, rgba(12, 74, 110, 0.25) 60%, rgba(12, 74, 110, 0) 100%)',
        }}
      />

      {/* Custom SVG Championship Title Lockup */}
      <div className="relative flex flex-col items-center text-center pt-2 sm:pt-4">
        <svg
          viewBox="0 0 640 164"
          className="w-[min(92vw,580px)] h-auto drop-shadow-[0_8px_18px_rgba(2,6,23,0.55)]"
          role="img"
          aria-label="Ninja Warrior: Water Challenge"
        >
          {/* Red athletic ribbon backing behind subtitle */}
          <polygon points="104,116 536,116 520,152 120,152" fill="#dc2626" />
          <polygon points="104,116 536,116 532,122 108,122" fill="#facc15" />

          {/* Main title with dark crisp outline */}
          <text
            x="320"
            y="84"
            textAnchor="middle"
            fontFamily="Barlow Condensed, sans-serif"
            fontWeight="800"
            fontStyle="italic"
            fontSize="82"
            letterSpacing="2"
            fill="#ffffff"
            stroke="#0f172a"
            strokeWidth="12"
            paintOrder="stroke fill"
          >
            NINJA WARRIOR
          </text>

          {/* Subtle stylized ninja headband slash */}
          <path d="M56,96 L584,96" stroke="#facc15" strokeWidth="5" strokeLinecap="round" />

          {/* Subtitle */}
          <text
            x="320"
            y="142"
            textAnchor="middle"
            fontFamily="Barlow Condensed, sans-serif"
            fontWeight="800"
            fontSize="30"
            letterSpacing="6"
            fill="#fef9c3"
          >
            WATER CHALLENGE
          </text>
        </svg>

        <div className="mt-2 flex items-center gap-2 text-sm font-semibold text-white hud-text-shadow">
          <span>Level {level.id}: {level.name}</span>
          {progress?.bestTime !== null && progress?.bestTime !== undefined && (
            <>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums text-amber-200">
                Rekor {formatTime(progress.bestTime)}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Bottom Primary Action Cluster */}
      <div className="pointer-events-auto relative flex flex-col items-center gap-3 pb-1 sm:pb-2 w-full max-w-md">
        <button
          type="button"
          data-start="true"
          onClick={onStart}
          className="btn-athletic w-full sm:w-auto min-w-[260px] flex items-center justify-center gap-2.5 rounded-xl bg-red-600 hover:bg-red-500 active:bg-red-700 border-2 border-amber-300 px-8 py-4 font-display text-2xl sm:text-3xl font-extrabold tracking-wide text-white shadow-[0_8px_24px_rgba(220,38,38,0.5)] cursor-pointer whitespace-nowrap"
        >
          <Play className="w-6 h-6 fill-current" />
          <span>MULAI BERMAIN</span>
        </button>

        <div className="flex items-center justify-center gap-3 w-full">
          <button
            type="button"
            onClick={onOpenLevels}
            className="btn-athletic flex-1 sm:flex-initial min-w-[144px] flex items-center justify-center gap-2 rounded-lg hud-panel hover:bg-slate-800/95 px-5 py-2.5 text-sm font-bold text-white cursor-pointer whitespace-nowrap"
          >
            <Layers className="w-4 h-4 text-sky-300" />
            <span>PILIH LEVEL</span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="btn-athletic flex-1 sm:flex-initial min-w-[144px] flex items-center justify-center gap-2 rounded-lg hud-panel hover:bg-slate-800/95 px-5 py-2.5 text-sm font-bold text-white cursor-pointer whitespace-nowrap"
          >
            <Settings className="w-4 h-4 text-amber-300" />
            <span>PENGATURAN</span>
          </button>
        </div>

        {/* Clean borderless inline control hint */}
        <p className="mt-1 text-xs font-medium text-white/95 hud-text-shadow text-center">
          WASD / Panah Gerak · Space Lompat · Shift Lari · E Pegangan · P Pause
        </p>
      </div>
    </div>
  );
}
