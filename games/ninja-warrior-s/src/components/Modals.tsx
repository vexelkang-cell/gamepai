import {
  Award,
  Check,
  ChevronRight,
  Lock,
  Play,
  RotateCcw,
  Settings,
  Trophy,
  Waves,
  X,
} from 'lucide-react';
import { LEVELS } from '../game/levels';
import { formatTime, getMedalLabel } from '../game/storage';
import type { CameraMode, GameSettings, HudSnapshot, MedalType, SaveData } from '../game/types';

function MedalBadge({ medal, size = 'sm' }: { medal: MedalType; size?: 'sm' | 'lg' }) {
  const palette =
    medal === 'gold'
      ? { bg: 'bg-amber-400', border: 'border-amber-200', text: 'text-slate-950' }
      : medal === 'silver'
      ? { bg: 'bg-slate-200', border: 'border-white', text: 'text-slate-900' }
      : medal === 'bronze'
      ? { bg: 'bg-orange-500', border: 'border-orange-200', text: 'text-white' }
      : { bg: 'bg-slate-700', border: 'border-slate-500', text: 'text-slate-300' };

  const cls = size === 'lg' ? 'w-16 h-16' : 'w-8 h-8';
  const iconCls = size === 'lg' ? 'w-9 h-9' : 'w-4 h-4';
  return (
    <div
      className={`${cls} ${palette.bg} ${palette.border} ${palette.text} rounded-full border-2 flex items-center justify-center shadow-md shrink-0`}
    >
      <Award className={iconCls} />
    </div>
  );
}

export function LevelSelectModal({
  saveData,
  selectedLevelId,
  onSelect,
  onClose,
}: {
  saveData: SaveData;
  selectedLevelId: number;
  onSelect: (levelId: number) => void;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-slate-950/65">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Pilih Level"
        className="hud-panel w-full max-w-2xl rounded-2xl p-5 sm:p-6 max-h-[88vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between border-b border-white/15 pb-3 mb-4">
          <h2 className="font-display text-3xl font-extrabold tracking-wide text-white">
            PILIH LEVEL
          </h2>
          <button
            type="button"
            aria-label="Tutup Pilih Level"
            onClick={onClose}
            className="btn-athletic w-9 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3">
          {LEVELS.map((lvl) => {
            const p = saveData.levels[lvl.id];
            const unlocked = lvl.id === 1 ? true : Boolean(p?.unlocked);
            const active = lvl.id === selectedLevelId;
            return (
              <button
                key={lvl.id}
                type="button"
                disabled={!unlocked}
                onClick={() => unlocked && onSelect(lvl.id)}
                className={`btn-athletic w-full text-left rounded-xl p-4 border-2 flex items-center justify-between gap-4 ${
                  unlocked
                    ? active
                      ? 'bg-sky-900/75 border-amber-300 cursor-pointer'
                      : 'bg-slate-800/80 border-white/15 hover:border-sky-400 cursor-pointer'
                    : 'bg-slate-900/60 border-white/10 opacity-60 cursor-not-allowed'
                }`}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  {unlocked ? (
                    <MedalBadge medal={p?.medal ?? 'none'} />
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-slate-800 border border-slate-600 flex items-center justify-center shrink-0">
                      <Lock className="w-4 h-4 text-slate-400" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-display text-2xl font-bold text-white leading-none">
                        Level {lvl.id}: {lvl.name}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 mt-1 line-clamp-2">
                      {lvl.subtitle}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-300 mt-1.5">
                      <span className="font-semibold text-amber-300">{lvl.difficulty}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">Emas ≤ {lvl.goldTime}d</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        Rekor: {p?.bestTime !== null && p?.bestTime !== undefined ? formatTime(p.bestTime) : '-'}
                      </span>
                    </div>
                  </div>
                </div>
                {unlocked && (
                  <ChevronRight className="w-5 h-5 text-amber-300 shrink-0" />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function SettingsModal({
  settings,
  onChange,
  onResetProgress,
  onClose,
}: {
  settings: GameSettings;
  onChange: (partial: Partial<GameSettings>) => void;
  onResetProgress: () => void;
  onClose: () => void;
}) {
  const camModes: Array<{ id: CameraMode; label: string }> = [
    { id: 'normal', label: 'Normal' },
    { id: 'close', label: 'Dekat' },
    { id: 'high', label: 'Tinggi' },
  ];

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-slate-950/65">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Pengaturan"
        className="hud-panel w-full max-w-md rounded-2xl p-5 sm:p-6"
      >
        <div className="flex items-center justify-between border-b border-white/15 pb-3 mb-4">
          <h2 className="font-display text-3xl font-extrabold tracking-wide text-white flex items-center gap-2">
            <Settings className="w-6 h-6 text-amber-300" />
            PENGATURAN
          </h2>
          <button
            type="button"
            aria-label="Tutup Pengaturan"
            onClick={onClose}
            className="btn-athletic w-9 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-4">
          {/* SFX Toggle & Volume */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-sm font-semibold text-white">Efek Suara (SFX)</label>
              <button
                type="button"
                onClick={() => onChange({ sfxEnabled: !settings.sfxEnabled })}
                className={`px-3 py-1 rounded-md text-xs font-bold cursor-pointer ${
                  settings.sfxEnabled ? 'bg-emerald-600 text-white' : 'bg-slate-700 text-slate-300'
                }`}
              >
                {settings.sfxEnabled ? 'AKTIF' : 'MATI'}
              </button>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.sfxVolume}
              aria-label="Volume Efek Suara"
              onChange={(e) => onChange({ sfxVolume: Number(e.target.value) })}
              className="w-full accent-emerald-400"
            />
          </div>

          {/* Music Toggle & Volume */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-sm font-semibold text-white">Musik Latar</label>
              <button
                type="button"
                onClick={() => onChange({ musicEnabled: !settings.musicEnabled })}
                className={`px-3 py-1 rounded-md text-xs font-bold cursor-pointer ${
                  settings.musicEnabled ? 'bg-sky-600 text-white' : 'bg-slate-700 text-slate-300'
                }`}
              >
                {settings.musicEnabled ? 'AKTIF' : 'MATI'}
              </button>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.musicVolume}
              aria-label="Volume Musik Latar"
              onChange={(e) => onChange({ musicVolume: Number(e.target.value) })}
              className="w-full accent-sky-400"
            />
          </div>

          {/* Camera mode */}
          <div className="space-y-2">
            <span className="text-sm font-semibold text-white block">Sudut Kamera</span>
            <div className="grid grid-cols-3 gap-2">
              {camModes.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onChange({ cameraMode: m.id })}
                  className={`py-2 rounded-lg text-xs font-bold border cursor-pointer ${
                    settings.cameraMode === m.id
                      ? 'bg-amber-400 text-slate-950 border-amber-200'
                      : 'bg-slate-800 text-slate-200 border-white/15 hover:bg-slate-700'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* Joystick sensitivity */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-sm">
              <label className="font-semibold text-white">Sensitivitas Joystick</label>
              <span className="tabular-nums text-amber-300 font-bold">
                {Math.round(settings.sensitivity * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.6}
              max={1.6}
              step={0.1}
              value={settings.sensitivity}
              aria-label="Sensitivitas Joystick"
              onChange={(e) => onChange({ sensitivity: Number(e.target.value) })}
              className="w-full accent-amber-400"
            />
          </div>

          <div className="pt-2 border-t border-white/15 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onResetProgress}
              className="btn-athletic text-xs font-bold text-red-300 hover:text-red-200 px-3 py-2 rounded-lg border border-red-400/40 bg-red-950/40 cursor-pointer"
            >
              Reset Rekor
            </button>
            <button
              type="button"
              onClick={onClose}
              className="btn-athletic flex items-center gap-1.5 bg-sky-600 hover:bg-sky-500 text-white font-bold text-sm px-5 py-2 rounded-lg cursor-pointer"
            >
              <Check className="w-4 h-4" />
              Selesai
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function PauseModal({
  hud,
  onResume,
  onRestartCheckpoint,
  onRestartLevel,
  onOpenSettings,
  onOpenLevels,
  onTitle,
}: {
  hud: HudSnapshot;
  onResume: () => void;
  onRestartCheckpoint: () => void;
  onRestartLevel: () => void;
  onOpenSettings: () => void;
  onOpenLevels: () => void;
  onTitle: () => void;
}) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-slate-950/65">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Game Dijeda"
        className="hud-panel w-full max-w-sm rounded-2xl p-6 text-center"
      >
        <h2 className="font-display text-4xl font-extrabold text-white tracking-wide">
          JEDA
        </h2>
        <p className="text-xs text-slate-300 mt-1 tabular-nums">
          Level {hud.levelId} · Waktu {formatTime(hud.elapsed)} · {Math.round(hud.progress * 100)}%
        </p>

        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="btn-athletic w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 font-display text-2xl font-bold text-white flex items-center justify-center gap-2 cursor-pointer"
          >
            <Play className="w-5 h-5 fill-current" />
            LANJUTKAN
          </button>
          <button
            type="button"
            onClick={onRestartCheckpoint}
            className="btn-athletic w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/15 font-bold text-sm text-white cursor-pointer"
          >
            Ulang dari Checkpoint
          </button>
          <button
            type="button"
            onClick={onRestartLevel}
            className="btn-athletic w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/15 font-bold text-sm text-white cursor-pointer"
          >
            Ulangi Level dari Awal
          </button>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onOpenLevels}
              className="btn-athletic py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/15 font-bold text-xs text-sky-300 cursor-pointer"
            >
              Pilih Level
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="btn-athletic py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/15 font-bold text-xs text-amber-300 cursor-pointer"
            >
              Pengaturan
            </button>
          </div>
          <button
            type="button"
            onClick={onTitle}
            className="btn-athletic w-full py-2 rounded-lg text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
          >
            Kembali ke Menu Utama
          </button>
        </div>
      </div>
    </div>
  );
}

export function SplashModal({
  hud,
  onRetryCheckpoint,
  onRestartLevel,
  onTitle,
}: {
  hud: HudSnapshot;
  onRetryCheckpoint: () => void;
  onRestartLevel: () => void;
  onTitle: () => void;
}) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-sky-950/55">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Tercebur ke Air"
        className="hud-panel w-full max-w-sm rounded-2xl p-6 text-center border-2 border-sky-400/70"
      >
        <div className="mx-auto w-14 h-14 rounded-full bg-sky-500/25 border-2 border-sky-300 flex items-center justify-center mb-3">
          <Waves className="w-8 h-8 text-sky-300" />
        </div>
        <h2 className="font-display text-4xl font-extrabold text-white tracking-wide">
          TERCEBUR!
        </h2>
        <p className="text-sm text-sky-100 mt-1">
          Jangan menyerah, tetap jaga keseimbangan!
        </p>

        <div className="grid grid-cols-3 gap-2 my-5 bg-slate-900/75 rounded-xl p-3 border border-white/10">
          <div>
            <span className="block text-[10px] font-bold text-slate-400 uppercase">Progres</span>
            <span className="font-display text-2xl font-bold text-sky-300 tabular-nums">
              {Math.round(hud.progress * 100)}%
            </span>
          </div>
          <div>
            <span className="block text-[10px] font-bold text-slate-400 uppercase">Waktu</span>
            <span className="font-display text-2xl font-bold text-white tabular-nums">
              {formatTime(hud.elapsed)}
            </span>
          </div>
          <div>
            <span className="block text-[10px] font-bold text-slate-400 uppercase">Jatuh</span>
            <span className="font-display text-2xl font-bold text-amber-300 tabular-nums">
              {hud.falls}x
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            data-start="true"
            onClick={onRetryCheckpoint}
            className="btn-athletic w-full py-3.5 rounded-xl bg-red-600 hover:bg-red-500 border-2 border-amber-300 font-display text-2xl font-extrabold text-white flex items-center justify-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-5 h-5" />
            COBA LAGI
          </button>
          <button
            type="button"
            onClick={onRestartLevel}
            className="btn-athletic w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/15 font-bold text-sm text-white cursor-pointer"
          >
            Ulang dari Start
          </button>
          <button
            type="button"
            onClick={onTitle}
            className="btn-athletic w-full py-1.5 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
          >
            Menu Utama
          </button>
        </div>
      </div>
    </div>
  );
}

const CONFETTI_COLORS = ['#facc15', '#ef4444', '#22c55e', '#38bdf8', '#ec4899', '#f97316'];

export function VictoryModal({
  hud,
  onNextLevel,
  onReplay,
  onOpenLevels,
  onTitle,
}: {
  hud: HudSnapshot;
  onNextLevel: () => void;
  onReplay: () => void;
  onOpenLevels: () => void;
  onTitle: () => void;
}) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-slate-950/60 overflow-hidden">
      {/* Confetti Celebration Layer */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        {Array.from({ length: 36 }).map((_, i) => {
          const left = `${(i * 19 + 7) % 100}%`;
          const color = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
          const delay = `${((i * 13) % 24) * 0.12}s`;
          const dur = `${2.6 + (i % 5) * 0.35}s`;
          const drift = `${((i % 2 === 0 ? 1 : -1) * (25 + (i % 4) * 18))}px`;
          const spin = `${360 + (i % 4) * 180}deg`;
          return (
            <span
              key={i}
              className="confetti-piece absolute top-0 w-2.5 h-4 rounded-sm"
              style={
                {
                  left,
                  backgroundColor: color,
                  '--delay': delay,
                  '--dur': dur,
                  '--drift-x': drift,
                  '--spin': spin,
                } as React.CSSProperties
              }
            />
          );
        })}
      </div>

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Menang"
        className="relative hud-panel w-full max-w-md rounded-2xl p-6 text-center border-2 border-amber-300"
      >
        <div className="flex flex-col items-center">
          <MedalBadge medal={hud.medal} size="lg" />
          <h2 className="mt-3 font-display text-4xl sm:text-5xl font-extrabold text-amber-300 tracking-wide leading-none flex items-center gap-2">
            <Trophy className="w-8 h-8" />
            FINISH!
          </h2>
          <p className="mt-1 text-sm font-bold text-white">
            Medali {getMedalLabel(hud.medal)}
            {hud.isNewRecord && ' · Rekor Terbaik Baru!'}
          </p>
          {hud.nextLevelUnlocked && (
            <p className="text-xs font-semibold text-emerald-300 mt-1">
              Level {hud.levelId + 1} telah terbuka!
            </p>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2 my-5 bg-slate-900/75 rounded-xl p-3 border border-white/10">
          <div>
            <span className="block text-[10px] font-bold text-slate-400 uppercase">Waktu</span>
            <span className="font-display text-2xl font-bold text-white tabular-nums">
              {formatTime(hud.elapsed)}
            </span>
          </div>
          <div>
            <span className="block text-[10px] font-bold text-slate-400 uppercase">Rekor</span>
            <span className="font-display text-2xl font-bold text-amber-300 tabular-nums">
              {hud.bestTime !== null ? formatTime(hud.bestTime) : formatTime(hud.elapsed)}
            </span>
          </div>
          <div>
            <span className="block text-[10px] font-bold text-slate-400 uppercase">Jatuh</span>
            <span className="font-display text-2xl font-bold text-sky-300 tabular-nums">
              {hud.falls}x
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          {hud.hasNextLevel ? (
            <button
              type="button"
              data-start="true"
              onClick={onNextLevel}
              className="btn-athletic w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 border-2 border-amber-300 font-display text-2xl font-extrabold text-white flex items-center justify-center gap-2 cursor-pointer"
            >
              <Play className="w-5 h-5 fill-current" />
              LEVEL BERIKUTNYA
            </button>
          ) : (
            <button
              type="button"
              data-start="true"
              onClick={onReplay}
              className="btn-athletic w-full py-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 border-2 border-white font-display text-2xl font-extrabold text-slate-950 flex items-center justify-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-5 h-5" />
              MAIN LAGI
            </button>
          )}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onReplay}
              className="btn-athletic py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/15 font-bold text-xs text-white cursor-pointer"
            >
              Ulangi Level
            </button>
            <button
              type="button"
              onClick={onOpenLevels}
              className="btn-athletic py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/15 font-bold text-xs text-sky-300 cursor-pointer"
            >
              Pilih Level
            </button>
          </div>
          <button
            type="button"
            onClick={onTitle}
            className="btn-athletic w-full py-1.5 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
          >
            Menu Utama
          </button>
        </div>
      </div>
    </div>
  );
}
