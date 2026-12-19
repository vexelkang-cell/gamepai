import { Play, X } from 'lucide-react';
import type { ExperimentPreset } from '../optics/types';

interface ExperimentsModalProps {
  open: boolean;
  presets: ExperimentPreset[];
  activePresetId: string | null;
  onSelect: (preset: ExperimentPreset) => void;
  onClose: () => void;
}

export function ExperimentsModal({
  open,
  presets,
  activePresetId,
  onSelect,
  onClose,
}: ExperimentsModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="exp-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[85vh] bg-[#101827] border border-slate-700/80 rounded-2xl flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800 shrink-0">
          <div>
            <h2 id="exp-modal-title" className="text-lg font-semibold text-slate-100">
              Mode Eksperimen Edukasi
            </h2>
            <p className="text-xs text-slate-400">
              Pilih satu dari 10 skenario fisika optik siap pakai
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup daftar eksperimen"
            className="w-10 h-10 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-100 hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto lab-scroll p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {presets.map((preset) => {
            const isActive = activePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onSelect(preset)}
                className={`text-left p-4 rounded-xl border transition-colors flex flex-col justify-between gap-3 ${
                  isActive
                    ? 'bg-sky-950/45 border-sky-500/70'
                    : 'bg-[#141f31] border-slate-800 hover:border-slate-600'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs font-mono tabular-nums text-sky-400">
                      Eksperimen {String(preset.number).padStart(2, '0')}
                    </span>
                    <Play className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  </div>
                  <h3 className="text-sm font-semibold text-slate-100 leading-snug">
                    {preset.title}
                  </h3>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    {preset.shortDesc}
                  </p>
                </div>
                <div className="pt-2 border-t border-slate-800/80 text-[11px] font-mono text-slate-300 truncate">
                  {preset.formula}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
