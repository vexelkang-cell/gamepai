import { RotateCcw, X } from 'lucide-react';
import type { ButtonScale, CameraMode, UserSettings } from '../game/types';

interface SettingsDrawerProps {
  open: boolean;
  settings: UserSettings;
  cameraMode: CameraMode;
  onUpdateSettings: (next: UserSettings) => void;
  onSetCamera: (mode: CameraMode) => void;
  onResetCar: () => void;
  onClose: () => void;
}

export function SettingsDrawer({
  open,
  settings,
  cameraMode,
  onUpdateSettings,
  onSetCamera,
  onResetCar,
  onClose,
}: SettingsDrawerProps) {
  if (!open) return null;

  const cams: Array<{ id: CameraMode; label: string }> = [
    { id: 'cockpit', label: 'Kabin (POV)' },
    { id: 'dashboard', label: 'Dasbor' },
    { id: 'rear', label: 'Belakang' },
    { id: 'exterior', label: 'Luar / Parkir' },
  ];

  const scales: Array<{ id: ButtonScale; label: string }> = [
    { id: 'small', label: 'Kecil' },
    { id: 'medium', label: 'Sedang' },
    { id: 'large', label: 'Besar' },
  ];

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-6 bg-slate-950/75"
      role="dialog"
      aria-modal="true"
      aria-label="Pengaturan Simulator"
    >
      <div className="w-full max-w-md max-h-[88vh] flex flex-col rounded-xl bg-slate-900 border border-slate-600/50 text-slate-100 overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-700/80">
          <h2 className="font-display text-lg font-bold tracking-wide text-slate-100">
            Pengaturan & Kontrol
          </h2>
          <button
            type="button"
            aria-label="Tutup pengaturan"
            onClick={onClose}
            className="w-9 h-9 rounded-lg hover:bg-slate-800 flex items-center justify-center text-slate-300 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 space-y-5 text-sm">
          {/* Camera Mode */}
          <div>
            <div className="text-xs font-semibold text-slate-300 mb-2">Sudut Kamera</div>
            <div className="grid grid-cols-2 gap-1.5">
              {cams.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onSetCamera(c.id)}
                  className={`py-2 px-3 rounded-md text-xs font-semibold border cursor-pointer ${
                    cameraMode === c.id
                      ? 'bg-amber-500 border-amber-400 text-slate-950'
                      : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          {/* Touch Button Size */}
          <div>
            <div className="text-xs font-semibold text-slate-300 mb-2">Ukuran Tombol Sentuh</div>
            <div className="grid grid-cols-3 gap-1.5">
              {scales.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onUpdateSettings({ ...settings, buttonScale: s.id })}
                  className={`py-2 px-2 rounded-md text-xs font-semibold border cursor-pointer ${
                    settings.buttonScale === s.id
                      ? 'bg-amber-500 border-amber-400 text-slate-950'
                      : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          {/* Steering Sensitivity */}
          <div>
            <div className="flex items-center justify-between text-xs font-semibold text-slate-300 mb-2">
              <label htmlFor="steer-sens">Sensitivitas Setir</label>
              <span className="font-mono-num text-amber-400">
                {Math.round(settings.steerSensitivity * 100)}%
              </span>
            </div>
            <input
              id="steer-sens"
              type="range"
              min="0.7"
              max="1.4"
              step="0.05"
              value={settings.steerSensitivity}
              onChange={(e) =>
                onUpdateSettings({ ...settings, steerSensitivity: Number(e.target.value) })
              }
              className="w-full vexel-slider"
            />
          </div>

          {/* Toggle Rows */}
          <div className="space-y-2.5 pt-1 border-t border-slate-800">
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-xs text-slate-200">Audio Mesin & Efek</span>
              <input
                type="checkbox"
                checked={settings.audioEnabled}
                onChange={(e) => onUpdateSettings({ ...settings, audioEnabled: e.target.checked })}
                className="w-4 h-4 accent-amber-500"
              />
            </label>
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-xs text-slate-200">Pantulan Kaca Spion Aktif</span>
              <input
                type="checkbox"
                checked={settings.mirrorsVisible}
                onChange={(e) => onUpdateSettings({ ...settings, mirrorsVisible: e.target.checked })}
                className="w-4 h-4 accent-amber-500"
              />
            </label>
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-xs text-slate-200">Otomatis Kamera Belakang saat R</span>
              <input
                type="checkbox"
                checked={settings.autoReverseCam}
                onChange={(e) => onUpdateSettings({ ...settings, autoReverseCam: e.target.checked })}
                className="w-4 h-4 accent-amber-500"
              />
            </label>
          </div>

          {/* Desktop Shortcuts Reference */}
          <div className="pt-2 border-t border-slate-800 text-[11px] text-slate-400 space-y-1">
            <div className="font-semibold text-slate-300 mb-1">Kontrol Keyboard (Desktop)</div>
            <p>W/S atau Panah Atas/Bawah: Gas & Rem</p>
            <p>A/D atau Panah Kiri/Kanan: Belok Kiri & Kanan</p>
            <p>I: Mesin ON/OFF · E: Ganti Transmisi · Spasi: Rem Tangan</p>
            <p>Q/R: Sein Kiri/Kanan · Z: Hazard · L: Lampu · H: Klakson · C: Kamera</p>
          </div>

          <button
            type="button"
            onClick={() => {
              onResetCar();
              onClose();
            }}
            className="w-full py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600/60 text-slate-100 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Reset Posisi Mobil</span>
          </button>
        </div>
      </div>
    </div>
  );
}
