import { CheckCircle2, X } from 'lucide-react';
import { LESSONS } from '../game/lessons';
import type { LessonId, LessonProgressRecord } from '../game/types';

interface LessonDrawerProps {
  open: boolean;
  currentLessonId: LessonId;
  progress: Partial<Record<LessonId, LessonProgressRecord>>;
  onSelect: (id: LessonId) => void;
  onClose: () => void;
}

export function LessonDrawer({
  open,
  currentLessonId,
  progress,
  onSelect,
  onClose,
}: LessonDrawerProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-6 bg-slate-950/75"
      role="dialog"
      aria-modal="true"
      aria-label="Menu Mode Latihan Mengemudi"
    >
      <div className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-xl bg-slate-900 border border-slate-600/50 text-slate-100 overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-700/80">
          <div>
            <h2 className="font-display text-lg font-bold tracking-wide text-amber-400">
              Kurikulum Vexel Drive School
            </h2>
            <p className="text-xs text-slate-400">
              Pilih latihan bertahap dari dasar hingga mahir atau jelajah bebas.
            </p>
          </div>
          <button
            type="button"
            aria-label="Tutup menu latihan"
            onClick={onClose}
            className="w-9 h-9 rounded-lg hover:bg-slate-800 flex items-center justify-center text-slate-300 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {LESSONS.map((lesson) => {
            const rec = progress[lesson.id];
            const active = currentLessonId === lesson.id;
            return (
              <button
                key={lesson.id}
                type="button"
                onClick={() => {
                  onSelect(lesson.id);
                  onClose();
                }}
                className={`text-left p-3.5 rounded-lg border transition-colors cursor-pointer flex flex-col justify-between gap-2 ${
                  active
                    ? 'bg-amber-500/15 border-amber-400/75'
                    : 'bg-slate-800/65 hover:bg-slate-800 border-slate-700/80'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-amber-400">
                    <span>{lesson.code}</span>
                    {rec?.completed && (
                      <span className="flex items-center gap-1 text-emerald-400 font-mono-num">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {rec.bestScore}
                      </span>
                    )}
                  </div>
                  <h3 className="font-display text-sm font-bold text-slate-100 mt-0.5">
                    {lesson.title}
                  </h3>
                  <p className="text-xs text-slate-300/85 mt-1 leading-relaxed">
                    {lesson.description}
                  </p>
                </div>
                <div className="text-[11px] text-slate-400 flex items-center justify-between">
                  <span>Batas {lesson.speedLimitKmh} km/j</span>
                  <span className="text-amber-300 font-medium">
                    {active ? 'Aktif' : 'Mulai'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
