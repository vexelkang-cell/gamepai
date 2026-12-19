import { Check, Compass, X } from 'lucide-react';
import type { AnalysisFlags } from '../optics/types';

interface AnalysisMenuProps {
  open: boolean;
  flags: AnalysisFlags;
  onToggle: (key: keyof AnalysisFlags) => void;
  onClose: () => void;
}

const ITEMS: { key: keyof AnalysisFlags; label: string; desc: string }[] = [
  { key: 'showNormals', label: 'Garis Normal', desc: 'Garis tegak lurus permukaan pantul/bias' },
  { key: 'showAngles', label: 'Sudut Datang / Pantul / Bias', desc: 'Tampilkan θᵢ, θᵣ, θₜ pada titik temu' },
  { key: 'showFocalPoints', label: 'Titik Fokus (F / F′)', desc: 'Fokus nyata & maya cermin/lensa' },
  { key: 'showPrincipalAxis', label: 'Sumbu Utama', desc: 'Garis sumbu optik lensa & cermin lengkung' },
  { key: 'showDistances', label: 'Jarak Benda & Bayangan', desc: 'Label s dan s′ (rumus lensa tipis)' },
  { key: 'showProtractor', label: 'Busur Virtual', desc: 'Pengukur sudut 360° yang bisa digeser' },
  { key: 'showPulses', label: 'Animasi Titik Cahaya', desc: 'Titik foton bergerak di sepanjang sinar' },
  { key: 'showGrid', label: 'Grid Panduan', desc: 'Garis kotak skala bidang kerja' },
];

export function AnalysisMenu({ open, flags, onToggle, onClose }: AnalysisMenuProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="analysis-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-sm bg-[#101827] border-t sm:border border-slate-700/80 rounded-t-2xl sm:rounded-2xl overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <Compass className="w-4 h-4 text-sky-400" />
            <h2 id="analysis-title" className="text-sm font-semibold text-slate-100">
              Alat Analisis Cahaya
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup alat analisis"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-100 hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-2 max-h-[65vh] overflow-y-auto lab-scroll">
          {ITEMS.map((item) => {
            const active = flags[item.key];
            return (
              <button
                key={item.key}
                type="button"
                role="switch"
                aria-checked={active}
                onClick={() => onToggle(item.key)}
                className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl hover:bg-slate-800/70 text-left transition-colors min-h-[48px]"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-100">{item.label}</div>
                  <div className="text-[11px] text-slate-400">{item.desc}</div>
                </div>
                <div
                  className={`w-6 h-6 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                    active
                      ? 'bg-sky-500 border-sky-400 text-slate-950'
                      : 'bg-slate-900 border-slate-700 text-transparent'
                  }`}
                >
                  <Check className="w-3.5 h-3.5 stroke-[2.8]" />
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
