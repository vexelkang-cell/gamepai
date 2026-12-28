import { useState } from 'react';
import { BookOpen, Play, RotateCcw, X } from 'lucide-react';
import { CIRCUIT_EXAMPLES } from '../sim/examples';
import { CircuitExample } from '../sim/types';

interface ExamplesModalProps {
  open: boolean;
  onClose: () => void;
  onOpenExample: (ex: CircuitExample, autoRun: boolean) => void;
  onResetCurrent: () => void;
}

const EXAMPLE_CATEGORIES = [
  'Semua',
  'Dasar DC',
  'Seri & Paralel',
  'Kapasitor & Induktor',
  'Semikonduktor',
  'AC & Instalasi',
  'Motor & Kontrol',
] as const;

export function ExamplesModal({ open, onClose, onOpenExample, onResetCurrent }: ExamplesModalProps) {
  const [cat, setCat] = useState<string>('Semua');
  const [explainId, setExplainId] = useState<string | null>(null);

  if (!open) return null;

  const list =
    cat === 'Semua'
      ? CIRCUIT_EXAMPLES
      : CIRCUIT_EXAMPLES.filter((e) => e.category === cat);

  return (
    <div
      role="dialog"
      aria-label="Perpustakaan 20 Contoh Rangkaian"
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[88vh] bg-slate-900 border border-slate-700 rounded-xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <BookOpen className="w-4 h-4 text-sky-400" />
            <span>Contoh Rangkaian ({CIRCUIT_EXAMPLES.length})</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onResetCurrent}
              className="h-7 px-2.5 rounded bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup contoh rangkaian"
              className="w-8 h-8 rounded flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex gap-1.5 px-4 py-2 overflow-x-auto lab-scroll border-b border-slate-800 shrink-0">
          {EXAMPLE_CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCat(c)}
              className={`px-2.5 py-1 rounded text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                cat === c ? 'bg-sky-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {c}
            </button>
          ))}
        </div>

        <div className="p-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5 overflow-y-auto lab-scroll">
          {list.map((ex) => {
            const expanded = explainId === ex.id;
            return (
              <div
                key={ex.id}
                className="p-3 rounded-lg bg-slate-800/70 border border-slate-700/80 flex flex-col gap-2"
              >
                <div>
                  <div className="text-xs font-semibold text-white">{ex.title}</div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    {ex.category} · {ex.difficulty} · {ex.circuit.components.length} komponen
                  </div>
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">{ex.summary}</p>
                {expanded && (
                  <div className="p-2 rounded bg-slate-900/90 border border-slate-700/70 space-y-1.5 text-[11px] text-slate-300 leading-relaxed">
                    <p>{ex.explanation}</p>
                    <div className="font-mono text-[10px] text-sky-300">
                      {ex.formulas.join('   ·   ')}
                    </div>
                  </div>
                )}
                <div className="flex items-center gap-1.5 pt-1 mt-auto">
                  <button
                    type="button"
                    onClick={() => { onOpenExample(ex, false); onClose(); }}
                    className="flex-1 h-7 rounded bg-slate-700 hover:bg-slate-600 text-white text-[11px] font-medium cursor-pointer"
                  >
                    Buka
                  </button>
                  <button
                    type="button"
                    onClick={() => { onOpenExample(ex, true); onClose(); }}
                    className="flex-1 h-7 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-medium flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Play className="w-3 h-3" />
                    <span>Jalankan</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setExplainId(expanded ? null : ex.id)}
                    className="h-7 px-2.5 rounded border border-slate-600 text-slate-200 hover:bg-slate-700 text-[11px] cursor-pointer"
                  >
                    {expanded ? 'Tutup' : 'Jelaskan'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
