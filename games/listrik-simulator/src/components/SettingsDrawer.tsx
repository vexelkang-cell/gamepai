import {
  BarChart3,
  BookOpen,
  Download,
  GraduationCap,
  Radio,
  ShieldAlert,
  X,
} from 'lucide-react';
import { IEC_WIRE_COLORS, SimSettings } from '../sim/types';

interface SettingsDrawerProps {
  open: boolean;
  settings: SimSettings;
  onUpdateSettings: (patch: Partial<SimSettings>) => void;
  onOpenExamples: () => void;
  onOpenLearning: () => void;
  onOpenScope: () => void;
  onOpenAnalysis: () => void;
  onExportPNG: () => void;
  onClose: () => void;
}

export function SettingsDrawer({
  open,
  settings,
  onUpdateSettings,
  onOpenExamples,
  onOpenLearning,
  onOpenScope,
  onOpenAnalysis,
  onExportPNG,
  onClose,
}: SettingsDrawerProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-label="Menu Lainnya dan Pengaturan"
      className="fixed left-0 right-0 bottom-[52px] z-40 bg-slate-900/98 backdrop-blur-md border-t border-slate-700 shadow-2xl p-3 text-slate-100 max-h-[66vh] overflow-y-auto lab-scroll md:left-auto md:right-3 md:bottom-[64px] md:w-[340px] md:rounded-xl md:border"
    >
      <div className="flex items-center justify-between pb-2 border-b border-slate-800">
        <span className="text-xs font-semibold text-white">Alat & Pengaturan Lab</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup pengaturan"
          className="w-7 h-7 rounded flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Quick lab actions */}
      <div className="grid grid-cols-2 gap-1.5 py-2.5 border-b border-slate-800">
        <ActionTile icon={<BookOpen className="w-4 h-4 text-sky-400" />} label="20 Contoh Rangkaian" onClick={() => { onOpenExamples(); onClose(); }} />
        <ActionTile icon={<GraduationCap className="w-4 h-4 text-emerald-400" />} label="Mode Belajar" onClick={() => { onOpenLearning(); onClose(); }} />
        <ActionTile icon={<Radio className="w-4 h-4 text-amber-400" />} label="Osiloskop 2-Ch" onClick={() => { onOpenScope(); onClose(); }} />
        <ActionTile icon={<BarChart3 className="w-4 h-4 text-purple-400" />} label="Grafik & Analisis" onClick={() => { onOpenAnalysis(); onClose(); }} />
      </div>

      {/* Visual & Solver settings */}
      <div className="py-2.5 space-y-3 text-xs">
        <div>
          <div className="text-[11px] text-slate-400 mb-1">Tampilan Simbol</div>
          <div className="grid grid-cols-2 gap-1.5">
            <ToggleBtn active={settings.viewMode === 'schematic'} onClick={() => onUpdateSettings({ viewMode: 'schematic' })}>
              Schematic (IEC)
            </ToggleBtn>
            <ToggleBtn active={settings.viewMode === 'component'} onClick={() => onUpdateSettings({ viewMode: 'component' })}>
              Component View
            </ToggleBtn>
          </div>
        </div>

        <div>
          <div className="text-[11px] text-slate-400 mb-1">Animasi Aliran Arus</div>
          <div className="grid grid-cols-2 gap-1.5">
            <ToggleBtn active={settings.flowMode === 'conventional'} onClick={() => onUpdateSettings({ flowMode: 'conventional' })}>
              Konvensional (+ → −)
            </ToggleBtn>
            <ToggleBtn active={settings.flowMode === 'electron'} onClick={() => onUpdateSettings({ flowMode: 'electron' })}>
              Elektron (− → +)
            </ToggleBtn>
          </div>
        </div>

        <div>
          <div className="text-[11px] text-slate-400 mb-1">Bentuk Jalur Kabel</div>
          <div className="grid grid-cols-2 gap-1.5">
            <ToggleBtn active={settings.wireStyle === 'orthogonal'} onClick={() => onUpdateSettings({ wireStyle: 'orthogonal' })}>
              Siku 90°
            </ToggleBtn>
            <ToggleBtn active={settings.wireStyle === 'straight'} onClick={() => onUpdateSettings({ wireStyle: 'straight' })}>
              Lurus
            </ToggleBtn>
          </div>
        </div>

        <div>
          <div className="text-[11px] text-slate-400 mb-1">Warna Kabel Default (IEC)</div>
          <div className="grid grid-cols-3 gap-1">
            {IEC_WIRE_COLORS.slice(0, 6).map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => onUpdateSettings({ wireColor: c.hex })}
                className={`h-7 rounded border flex items-center gap-1.5 px-1.5 text-[10px] cursor-pointer ${
                  settings.wireColor === c.hex
                    ? 'border-sky-400 bg-slate-800 text-white'
                    : 'border-slate-700 text-slate-300'
                }`}
              >
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: c.hex }} />
                <span className="truncate">{c.label.split(' ')[0]}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <CheckRow label="Snap to Grid" checked={settings.snapToGrid} onChange={(v) => onUpdateSettings({ snapToGrid: v })} />
          <CheckRow label="Tampilkan Label Komponen" checked={settings.showLabels} onChange={(v) => onUpdateSettings({ showLabels: v })} />
          <CheckRow label="Tampilkan Nilai & Bacaan" checked={settings.showValues} onChange={(v) => onUpdateSettings({ showValues: v })} />
          <CheckRow label="Tampilkan Tegangan Node" checked={settings.showNodeVoltages} onChange={(v) => onUpdateSettings({ showNodeVoltages: v })} />
        </div>

        <div>
          <div className="flex justify-between text-[11px] mb-1">
            <span className="text-slate-400">Kecepatan Simulasi</span>
            <span className="font-mono text-sky-300">{settings.simSpeed.toFixed(1)}×</span>
          </div>
          <input
            type="range"
            min={0.2}
            max={3}
            step={0.2}
            value={settings.simSpeed}
            onChange={(e) => onUpdateSettings({ simSpeed: Number(e.target.value) })}
            className="w-full accent-sky-500"
          />
        </div>

        <button
          type="button"
          onClick={() => { onExportPNG(); onClose(); }}
          className="w-full h-8 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Ekspor Gambar PNG</span>
        </button>

        {/* Educational Safety Notice */}
        <div className="p-2 rounded-lg bg-amber-500/10 border border-amber-500/25 text-[10px] text-amber-200/90 flex gap-2 leading-relaxed">
          <ShieldAlert className="w-4 h-4 shrink-0 text-amber-400 mt-0.5" />
          <span>
            Simulator edukasi saja — bukan alat sertifikasi instalasi. Jangan pernah menguji atau menyentuh jaringan listrik PLN bertegangan nyata.
          </span>
        </div>
      </div>
    </div>
  );
}

function ActionTile({ icon, label, onClick }: { icon: React.ReactNode; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="p-2 rounded-lg bg-slate-800 hover:bg-slate-750 border border-slate-700/80 flex items-center gap-2 text-left text-[11px] font-medium text-slate-200 cursor-pointer"
    >
      {icon}
      <span className="truncate">{label}</span>
    </button>
  );
}

function ToggleBtn({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`h-8 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
        active ? 'bg-sky-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
      }`}
    >
      {children}
    </button>
  );
}

function CheckRow({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center justify-between text-[11px] text-slate-300 cursor-pointer py-0.5">
      <span>{label}</span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="w-4 h-4 accent-sky-500 rounded"
      />
    </label>
  );
}
