import { Camera, Flag, Pause, Volume2, VolumeX } from 'lucide-react';
import { getLevelById } from '../game/levels';
import { formatTime } from '../game/storage';
import type { HudSnapshot } from '../game/types';

interface PlayingHudProps {
  hud: HudSnapshot;
  muted: boolean;
  onPause: () => void;
  onToggleMute: () => void;
  onCycleCamera: () => void;
}

export function PlayingHud({
  hud,
  muted,
  onPause,
  onToggleMute,
  onCycleCamera,
}: PlayingHudProps) {
  const level = getLevelById(hud.levelId);
  const progressPct = Math.round(hud.progress * 100);

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-3 sm:p-4">
      {/* Top Perimeter Bar */}
      <div className="flex items-start justify-between gap-2 sm:gap-4 w-full">
        {/* Top-Left: Timer & Level Readout */}
        <div
          className="flex flex-col px-3 py-1.5 sm:px-4 sm:py-2 rounded-xl border border-white/25"
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.78)' }}
        >
          <span className="text-[11px] font-bold uppercase tracking-wider text-sky-300 leading-none">
            Lv.{level.id} · {level.difficulty}
          </span>
          <span
            data-testid="hud-timer"
            className="font-display text-2xl sm:text-3xl font-extrabold text-white tabular-nums leading-tight"
          >
            {formatTime(hud.elapsed)}
          </span>
        </div>

        {/* Top-Center: Progress Bar & Checkpoint Markers */}
        <div
          className="hidden sm:flex flex-col items-center gap-1.5 px-4 py-2 rounded-xl border border-white/25 w-[min(42vw,360px)]"
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.78)' }}
        >
          <div className="flex items-center justify-between w-full text-xs font-bold text-slate-200">
            <span className="flex items-center gap-1">
              <Flag className="w-3.5 h-3.5 text-emerald-400" />
              CP {hud.checkpointIndex}/{hud.totalCheckpoints}
            </span>
            <span data-testid="hud-progress" className="tabular-nums text-amber-300">
              {progressPct}%
            </span>
          </div>
          <div className="relative w-full h-2.5 rounded-full bg-slate-700/90 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-sky-400 via-emerald-400 to-amber-300 transition-[width] duration-150"
              style={{ width: `${Math.max(3, progressPct)}%` }}
            />
            {Array.from({ length: hud.totalCheckpoints }).map((_, idx) => {
              const cpNum = idx + 1;
              const pos = ((cpNum) / (hud.totalCheckpoints + 1)) * 100;
              const reached = hud.checkpointIndex >= cpNum;
              return (
                <span
                  key={cpNum}
                  className="absolute top-0 bottom-0 w-1"
                  style={{
                    left: `${pos}%`,
                    backgroundColor: reached ? '#4ade80' : '#f8fafc',
                  }}
                />
              );
            })}
          </div>
        </div>

        {/* Top-Right: Utility Icon Buttons */}
        <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            tabIndex={-1}
            aria-label={muted ? 'Aktifkan Suara' : 'Matikan Suara'}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            className="btn-athletic w-10 h-10 sm:w-11 sm:h-11 rounded-xl border border-white/25 flex items-center justify-center text-white cursor-pointer"
            style={{ backgroundColor: 'rgba(15, 23, 42, 0.78)' }}
          >
            {muted ? <VolumeX className="w-5 h-5 text-red-400" /> : <Volume2 className="w-5 h-5" />}
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Ubah Kamera"
            onClick={(e) => {
              e.currentTarget.blur();
              onCycleCamera();
            }}
            className="btn-athletic hidden sm:flex w-11 h-11 rounded-xl border border-white/25 items-center justify-center text-white cursor-pointer"
            style={{ backgroundColor: 'rgba(15, 23, 42, 0.78)' }}
          >
            <Camera className="w-5 h-5 text-sky-300" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Pause"
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            className="btn-athletic w-10 h-10 sm:w-11 sm:h-11 rounded-xl border border-amber-300/60 flex items-center justify-center text-amber-200 cursor-pointer"
            style={{ backgroundColor: 'rgba(15, 23, 42, 0.86)' }}
          >
            <Pause className="w-5 h-5 fill-current" />
          </button>
        </div>
      </div>

      {/* Compact mobile progress strip directly below top bar */}
      <div className="sm:hidden absolute top-[68px] left-3 right-3 flex items-center gap-2">
        <div
          className="flex-1 h-2 rounded-full overflow-hidden border border-white/25"
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.72)' }}
        >
          <div
            className="h-full bg-emerald-400 transition-[width] duration-150"
            style={{ width: `${Math.max(4, progressPct)}%` }}
          />
        </div>
        <span className="text-[11px] font-bold text-white hud-text-shadow tabular-nums whitespace-nowrap">
          CP {hud.checkpointIndex}/{hud.totalCheckpoints} · {progressPct}%
        </span>
      </div>

      {/* Grab Contextual Hint Prompt */}
      {hud.canGrabHint !== 'none' && !hud.isGrabbing && (
        <div className="self-center mt-auto mb-24 sm:mb-8">
          <div
            className="px-4 py-1.5 rounded-lg border border-amber-300 text-amber-200 font-display text-lg font-bold tracking-wide hud-text-shadow"
            style={{ backgroundColor: 'rgba(15, 23, 42, 0.85)' }}
          >
            {hud.canGrabHint === 'bar'
              ? 'Tahan E / PEGANG untuk Bergelantung'
              : 'Tahan E / PEGANG + Atas untuk Memanjat'}
          </div>
        </div>
      )}

      {/* Brief Obstacle / Checkpoint Banner */}
      {hud.bannerText && (
        <div
          key={hud.bannerId}
          className="pointer-events-none fixed top-24 sm:top-22 left-1/2 -translate-x-1/2 text-center"
        >
          <div
            className="px-4 py-1 rounded-lg border border-amber-300/75 font-display text-lg sm:text-xl font-extrabold tracking-wide text-amber-200 whitespace-nowrap shadow-lg"
            style={{ backgroundColor: 'rgba(15, 23, 42, 0.84)' }}
          >
            {hud.bannerText}
          </div>
        </div>
      )}

      {/* Quiet Desktop Bottom Hint */}
      <div className="hidden lg:flex self-center text-xs font-medium text-white/90 hud-text-shadow pb-1">
        WASD / Panah Gerak · Space Lompat · Shift Lari · E Pegangan · C Kamera · R Ulang CP
      </div>
    </div>
  );
}
