import { useState } from 'react';
import { GraduationCap, Play, X } from 'lucide-react';
import { LEARNING_LESSONS, LEARNING_MODES } from '../sim/learning';
import { CIRCUIT_EXAMPLES } from '../sim/examples';
import { CircuitExample, LabMode } from '../sim/types';

interface LearningModalProps {
  open: boolean;
  activeMode: LabMode;
  onSelectMode: (mode: LabMode) => void;
  onOpenExample: (ex: CircuitExample, autoRun: boolean) => void;
  onClose: () => void;
}

export function LearningModal({
  open,
  activeMode,
  onSelectMode,
  onOpenExample,
  onClose,
}: LearningModalProps) {
  const [selectedMode, setSelectedMode] = useState<LabMode>(activeMode);

  if (!open) return null;

  const lessons = LEARNING_LESSONS.filter((l) => l.mode === selectedMode);

  return (
    <div
      role="dialog"
      aria-label="Mode Belajar Interaktif"
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[86vh] bg-slate-900 border border-slate-700 rounded-xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <GraduationCap className="w-4 h-4 text-emerald-400" />
            <span>Mode Belajar VEXEL Lab</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup mode belajar"
            className="w-8 h-8 rounded flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 grid grid-cols-2 sm:grid-cols-3 gap-2 border-b border-slate-800 shrink-0">
          {LEARNING_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                setSelectedMode(m.id);
                onSelectMode(m.id);
              }}
              className={`p-2.5 rounded-lg text-left border transition-colors cursor-pointer ${
                selectedMode === m.id
                  ? 'bg-emerald-600/20 border-emerald-500 text-white'
                  : 'bg-slate-800/70 border-slate-700 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <div className="text-xs font-semibold">{m.title}</div>
              <div className="text-[10px] text-slate-400 mt-0.5 leading-snug">{m.description}</div>
            </button>
          ))}
        </div>

        <div className="p-4 overflow-y-auto lab-scroll space-y-3">
          {selectedMode === 'free' ? (
            <div className="text-center py-6 space-y-2">
              <p className="text-sm font-medium text-white">Mode Free Build Aktif</p>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                Rakit rangkaian Anda sendiri secara bebas. Buka menu Komponen untuk mengambil bagian listrik, lalu tarik dari titik terminal ke terminal lainnya untuk menyambungkan kabel.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-2 h-9 px-4 rounded-md bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold cursor-pointer"
              >
                Mulai Merakit
              </button>
            </div>
          ) : (
            lessons.map((l) => {
              const ex = l.exampleId
                ? CIRCUIT_EXAMPLES.find((e) => e.id === l.exampleId)
                : undefined;
              return (
                <div key={l.id} className="p-3 rounded-lg bg-slate-800/70 border border-slate-700 space-y-2">
                  <div>
                    <div className="text-xs font-semibold text-white">{l.title}</div>
                    <div className="text-[11px] text-emerald-300 mt-0.5">Target: {l.goal}</div>
                  </div>
                  <ol className="list-decimal list-inside text-[11px] text-slate-300 space-y-1 leading-relaxed">
                    {l.steps.map((s, idx) => (
                      <li key={idx}>{s}</li>
                    ))}
                  </ol>
                  <div className="text-[10px] text-amber-300/90">Petunjuk: {l.hint}</div>
                  {ex && (
                    <button
                      type="button"
                      onClick={() => { onOpenExample(ex, true); onClose(); }}
                      className="h-8 px-3 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Buka & Praktikkan</span>
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
