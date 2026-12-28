import { useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Play,
  Rocket,
  RotateCcw,
  Trash2,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from 'lucide-react';
import { MISSIONS } from '../game/catalog';
import {
  CameraMode,
  FlightState,
  GameSettings,
  GraphicsQuality,
  RocketDesign,
} from '../game/types';

/* === HANGGAR SAYA === */
interface HangarModalProps {
  designs: RocketDesign[];
  activeDesignId: string;
  onLoad: (id: string) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
  onSaveNew: (name: string) => void;
  onClose: () => void;
}

export function HangarModal({
  designs,
  activeDesignId,
  onLoad,
  onDuplicate,
  onDelete,
  onSaveNew,
  onClose,
}: HangarModalProps) {
  const [newName, setNewName] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-slate-950/75">
      <div className="hud-panel rounded-2xl w-full max-w-[540px] max-h-[85vh] flex flex-col p-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-display font-bold text-xl text-white">Hanggar Saya</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
            aria-label="Tutup hanggar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Save current as new copy */}
        <form
          className="flex gap-2 mb-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!newName.trim()) return;
            onSaveNew(newName.trim());
            setNewName('');
          }}
        >
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Simpan desain aktif sebagai..."
            maxLength={32}
            className="flex-1 bg-slate-900/90 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-400"
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-sm cursor-pointer whitespace-nowrap"
          >
            Simpan Baru
          </button>
        </form>

        <div className="overflow-y-auto thin-scroll space-y-2 pr-1">
          {designs.map((d) => {
            const isActive = d.id === activeDesignId;
            return (
              <div
                key={d.id}
                className={`rounded-xl border p-3 flex items-center justify-between gap-3 ${
                  isActive ? 'border-sky-400/70 bg-sky-500/10' : 'border-slate-700/80 bg-slate-900/70'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-3 h-3 rounded-sm border border-white/30 shrink-0"
                      style={{ backgroundColor: d.primaryColor }}
                    />
                    <span
                      className="w-3 h-3 rounded-sm border border-white/30 shrink-0"
                      style={{ backgroundColor: d.accentColor }}
                    />
                    <span className="font-display font-semibold text-white truncate">{d.name}</span>
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    {d.parts.length} komponen {isActive ? '· Aktif' : ''}
                  </div>
                </div>

                {confirmDeleteId === d.id ? (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        onDelete(d.id);
                        setConfirmDeleteId(null);
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer"
                    >
                      Hapus
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-800 text-slate-200 text-xs cursor-pointer"
                    >
                      Batal
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onLoad(d.id)}
                      className="px-3 py-1.5 rounded-lg bg-sky-500/20 border border-sky-400/50 text-sky-200 hover:bg-sky-500 hover:text-slate-950 text-xs font-semibold cursor-pointer"
                    >
                      Muat
                    </button>
                    <button
                      type="button"
                      onClick={() => onDuplicate(d.id)}
                      className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                      aria-label={`Duplikasi ${d.name}`}
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    {designs.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(d.id)}
                        className="p-2 rounded-lg bg-slate-800 hover:bg-rose-900/70 text-rose-300 cursor-pointer"
                        aria-label={`Hapus ${d.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* === MISI ANTARIKSA === */
export function MissionsModal({
  completedIds,
  onClose,
}: {
  completedIds: string[];
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-slate-950/75">
      <div className="hud-panel rounded-2xl w-full max-w-[540px] max-h-[85vh] flex flex-col p-5">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="font-display font-bold text-xl text-white">Misi Antariksa</h2>
            <p className="text-xs text-slate-400">
              {completedIds.length} dari {MISSIONS.length} misi selesai · Mode Sandbox selalu terbuka.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
            aria-label="Tutup misi"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto thin-scroll space-y-2 pr-1">
          {MISSIONS.map((m) => {
            const done = completedIds.includes(m.id);
            return (
              <div
                key={m.id}
                className={`rounded-xl border p-3.5 flex items-start justify-between gap-3 ${
                  done
                    ? 'border-emerald-400/50 bg-emerald-500/10'
                    : 'border-slate-700/80 bg-slate-900/70'
                }`}
              >
                <div>
                  <div className="text-sm font-display font-semibold text-white">
                    {m.order}. {m.title}
                  </div>
                  <p className="text-xs text-slate-300 mt-0.5 leading-snug">{m.description}</p>
                  <div className="text-[11px] text-sky-300 mt-1">Hadiah: {m.rewardText}</div>
                </div>
                {done ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <span className="text-[11px] text-slate-400 shrink-0 mt-0.5">Belum</span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* === PANDUAN === */
export function GuideModal({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-slate-950/75">
      <div className="hud-panel rounded-2xl w-full max-w-[560px] max-h-[85vh] flex flex-col p-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-display font-bold text-xl text-white">Panduan Penerbangan</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
            aria-label="Tutup panduan"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto thin-scroll space-y-4 text-sm text-slate-200 pr-1 leading-relaxed">
          <div>
            <h3 className="font-display font-semibold text-sky-300 mb-1">1. Perakitan & Fisika</h3>
            <p className="text-xs text-slate-300">
              Susun roket dari bawah ke atas: Mesin, Tangki Bahan Bakar, Sirip, Pemisah Tahap, Muatan, lalu Hidung (Nose Cone).
              Jika TWR kurang dari 1.0, roket tidak akan mampu lepas landas. Gunakan tombol <strong>Uji Roket</strong> sebelum meluncur.
            </p>
          </div>
          <div>
            <h3 className="font-display font-semibold text-sky-300 mb-1">2. Kontrol Penerbangan</h3>
            <ul className="text-xs text-slate-300 space-y-1">
              <li>• <strong>Spasi / NYALA</strong>: Menyalakan atau mematikan mesin.</li>
              <li>• <strong>A / D atau Panah Kiri/Kanan</strong>: Mengatur arah & kemiringan roket.</li>
              <li>• <strong>Shift / Ctrl atau W / S atau + / −</strong>: Mengatur throttle mesin.</li>
              <li>• <strong>X / TAHAP</strong>: Memisahkan tahap bawah saat bahan bakar habis.</li>
              <li>• <strong>P / Parasut</strong>: Mengembangkan parasut di dalam atmosfer.</li>
              <li>• <strong>C / CAM</strong>: Mengganti 6 mode kamera sinematik & bebas.</li>
              <li>• <strong>Esc / Jeda</strong>: Menjeda simulasi.</li>
            </ul>
          </div>
          <div>
            <h3 className="font-display font-semibold text-sky-300 mb-1">3. Cara Mencapai Orbit</h3>
            <p className="text-xs text-slate-300">
              Meluncur lurus ke atas hingga melewati 5 km, lalu miringkan roket perlahan ke kanan (gravity turn). Pisahkan tahap 1 saat habis, nyalakan mesin vakum tahap 2, dan kejar kecepatan horizontal sekitar <strong>840 m/s</strong> di ketinggian di atas 55 km! Buka <strong>PETA</strong> untuk memantau lintasan elips.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

/* === PENGATURAN === */
export function SettingsModal({
  settings,
  onChange,
  onClose,
}: {
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-slate-950/75">
      <div className="hud-panel rounded-2xl w-full max-w-[440px] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display font-bold text-xl text-white">Pengaturan</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
            aria-label="Tutup pengaturan"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Graphics Quality */}
        <div>
          <label className="text-xs text-slate-300 block mb-1.5">Kualitas Grafis</label>
          <div className="grid grid-cols-3 gap-2">
            {(['rendah', 'sedang', 'tinggi'] as GraphicsQuality[]).map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => onChange({ ...settings, graphics: q })}
                className={`py-2 rounded-lg text-xs font-medium capitalize border cursor-pointer ${
                  settings.graphics === q
                    ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold'
                    : 'bg-slate-900 text-slate-300 border-slate-700'
                }`}
              >
                {q}
              </button>
            ))}
          </div>
        </div>

        {/* Sound Toggle & Volume */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-300">Suara & Efek Mesin</span>
            <button
              type="button"
              onClick={() => onChange({ ...settings, soundEnabled: !settings.soundEnabled })}
              className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white flex items-center gap-1.5 cursor-pointer"
            >
              {settings.soundEnabled ? (
                <>
                  <Volume2 className="w-4 h-4 text-sky-400" /> Aktif
                </>
              ) : (
                <>
                  <VolumeX className="w-4 h-4 text-slate-400" /> Bisu
                </>
              )}
            </button>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-400 w-16">Volume</span>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={settings.volume}
              onChange={(e) => onChange({ ...settings, volume: Number(e.target.value) })}
              className="rb-slider flex-1"
              aria-label="Volume suara"
            />
            <span className="font-mono-num text-xs text-white w-9 text-right">
              {Math.round(settings.volume * 100)}%
            </span>
          </div>
        </div>

        {/* Control Sensitivity */}
        <div className="flex items-center gap-3">
          <span className="text-xs text-slate-300 w-24">Sensitivitas</span>
          <input
            type="range"
            min="0.5"
            max="2"
            step="0.1"
            value={settings.controlSensitivity}
            onChange={(e) =>
              onChange({ ...settings, controlSensitivity: Number(e.target.value) })
            }
            className="rb-slider flex-1"
            aria-label="Sensitivitas kemudi"
          />
          <span className="font-mono-num text-xs text-white w-9 text-right">
            {settings.controlSensitivity.toFixed(1)}x
          </span>
        </div>

        {/* Default Camera */}
        <div>
          <label className="text-xs text-slate-300 block mb-1.5">Kamera Default</label>
          <select
            value={settings.defaultCamera}
            onChange={(e) =>
              onChange({ ...settings, defaultCamera: e.target.value as CameraMode })
            }
            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-400"
          >
            <option value="chase">Chase Cam (Belakang)</option>
            <option value="side">Side View (Samping)</option>
            <option value="launch">Launch Cam (Landasan)</option>
            <option value="cockpit">Cockpit Cam (Atas)</option>
            <option value="free">Free Cam (Bebas Putar)</option>
            <option value="earth">Earth View (Bumi)</option>
          </select>
        </div>
      </div>
    </div>
  );
}

/* === PAUSE MODAL === */
export function PauseModal({
  onResume,
  onRestart,
  onBuilder,
  onTitle,
}: {
  onResume: () => void;
  onRestart: () => void;
  onBuilder: () => void;
  onTitle: () => void;
}) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-slate-950/75">
      <div className="hud-panel rounded-2xl w-full max-w-[340px] p-6 text-center space-y-3">
        <h2 className="font-display font-bold text-2xl text-white mb-2">Simulasi Dijeda</h2>
        <button
          type="button"
          onClick={onResume}
          className="w-full py-3 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
        >
          <Play className="w-4 h-4" /> Lanjutkan
        </button>
        <button
          type="button"
          onClick={onRestart}
          className="w-full py-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-medium text-sm flex items-center justify-center gap-2 cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" /> Mulai Ulang Penerbangan
        </button>
        <button
          type="button"
          onClick={onBuilder}
          className="w-full py-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 font-medium text-sm flex items-center justify-center gap-2 cursor-pointer"
        >
          <Wrench className="w-4 h-4" /> Kembali ke Bengkel
        </button>
        <button
          type="button"
          onClick={onTitle}
          className="w-full py-2.5 rounded-lg text-slate-400 hover:text-white text-sm cursor-pointer"
        >
          Menu Utama
        </button>
      </div>
    </div>
  );
}

/* === RESULT / CRASH / LANDING MODAL === */
export function ResultModal({
  flight,
  onRestart,
  onBuilder,
  onTitle,
}: {
  flight: FlightState;
  onRestart: () => void;
  onBuilder: () => void;
  onTitle: () => void;
}) {
  const isSuccess = flight.landed;
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-slate-950/75">
      <div className="hud-panel rounded-2xl w-full max-w-[390px] p-6 text-center space-y-4">
        <div className="flex justify-center">
          <div
            className={`w-12 h-12 rounded-full flex items-center justify-center ${
              isSuccess ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'
            }`}
          >
            <Rocket className="w-6 h-6" />
          </div>
        </div>
        <div>
          <h2 className="font-display font-bold text-2xl text-white">
            {isSuccess ? 'Pendaratan Sukses!' : 'Penerbangan Berakhir'}
          </h2>
          <p className="text-xs text-slate-300 mt-1">
            {flight.failReason ?? flight.statusMessage}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2 text-xs">
          <div className="bg-slate-900/80 rounded-lg p-2.5 border border-slate-800">
            <div className="text-slate-400 text-[10px]">Puncak</div>
            <div className="font-mono-num text-white font-semibold">
              {flight.maxAltitude >= 1000
                ? `${(flight.maxAltitude / 1000).toFixed(1)} km`
                : `${Math.round(flight.maxAltitude)} m`}
            </div>
          </div>
          <div className="bg-slate-900/80 rounded-lg p-2.5 border border-slate-800">
            <div className="text-slate-400 text-[10px]">Kec. Maks</div>
            <div className="font-mono-num text-sky-300 font-semibold">
              {Math.round(flight.maxSpeed)} m/s
            </div>
          </div>
          <div className="bg-slate-900/80 rounded-lg p-2.5 border border-slate-800">
            <div className="text-slate-400 text-[10px]">Status</div>
            <div className="text-white font-medium truncate">{flight.orbitStatus}</div>
          </div>
        </div>

        <div className="space-y-2 pt-1">
          <button
            type="button"
            data-start="true"
            onClick={onRestart}
            className="w-full py-3 rounded-lg bg-orange-500 hover:bg-orange-400 text-slate-950 font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" /> Coba Lagi
          </button>
          <button
            type="button"
            onClick={onBuilder}
            className="w-full py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 font-medium text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <Wrench className="w-4 h-4" /> Perbaiki di Bengkel
          </button>
          <button
            type="button"
            onClick={onTitle}
            className="w-full py-2 text-slate-400 hover:text-white text-xs cursor-pointer"
          >
            Menu Utama
          </button>
        </div>
      </div>
    </div>
  );
}
