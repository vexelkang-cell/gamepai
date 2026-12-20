import type { LessonEvaluation } from '../game/types';

interface PauseModalProps {
  lessonTitle: string;
  onResume: () => void;
  onRestart: () => void;
  onOpenLessons: () => void;
  onReturnTitle: () => void;
}

export function PauseModal({
  lessonTitle,
  onResume,
  onRestart,
  onOpenLessons,
  onReturnTitle,
}: PauseModalProps) {
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-slate-950/75"
      role="dialog"
      aria-modal="true"
      aria-label="Permainan Dijeda"
    >
      <div className="w-full max-w-sm rounded-xl bg-slate-900 border border-slate-600/50 p-6 text-center shadow-2xl">
        <h2 className="font-display text-2xl font-bold text-slate-100">Jeda</h2>
        <p className="text-xs text-slate-400 mt-1 mb-5">{lessonTitle}</p>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full py-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-sm tracking-wide cursor-pointer"
          >
            Lanjutkan
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="w-full py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600/60 text-slate-100 font-semibold text-sm cursor-pointer"
          >
            Ulangi Latihan
          </button>
          <button
            type="button"
            onClick={onOpenLessons}
            className="w-full py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600/60 text-slate-100 font-semibold text-sm cursor-pointer"
          >
            Pilih Latihan Lain
          </button>
          <button
            type="button"
            onClick={onReturnTitle}
            className="w-full py-2.5 rounded-lg hover:bg-slate-800/70 text-slate-300 font-medium text-sm cursor-pointer"
          >
            Kembali ke Judul
          </button>
        </div>
      </div>
    </div>
  );
}

interface EvaluationModalProps {
  evaluation: LessonEvaluation;
  hasNext: boolean;
  onRetry: () => void;
  onNext: () => void;
  onFreeDrive: () => void;
}

export function EvaluationModal({
  evaluation,
  hasNext,
  onRetry,
  onNext,
  onFreeDrive,
}: EvaluationModalProps) {
  const rows: Array<{ label: string; value: number }> = [
    { label: 'Lampu Sein', value: evaluation.breakdown.signals },
    { label: 'Kepatuhan Rambu', value: evaluation.breakdown.signs },
    { label: 'Kontrol Kecepatan', value: evaluation.breakdown.speed },
    { label: 'Pengereman', value: evaluation.breakdown.braking },
    { label: 'Keselamatan / Tabrakan', value: evaluation.breakdown.safety },
  ];
  if (evaluation.breakdown.parking !== null) {
    rows.unshift({ label: 'Ketepatan Parkir', value: evaluation.breakdown.parking });
  }

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-slate-950/80"
      role="dialog"
      aria-modal="true"
      aria-label="Hasil Evaluasi Latihan"
    >
      <div className="w-full max-w-md rounded-xl bg-slate-900 border border-slate-600/50 p-5 sm:p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-amber-400">{evaluation.title}</p>
            <h2 className="font-display text-2xl font-bold text-slate-100 mt-0.5">
              {evaluation.passed ? 'Latihan Berhasil!' : 'Perlu Latihan Ulang'}
            </h2>
          </div>
          <div
            className={`w-14 h-14 rounded-xl flex flex-col items-center justify-center font-display font-bold border ${
              evaluation.passed
                ? 'bg-emerald-500/15 border-emerald-400/60 text-emerald-300'
                : 'bg-red-500/15 border-red-400/60 text-red-300'
            }`}
          >
            <span className="text-2xl leading-none">{evaluation.grade}</span>
            <span className="text-[10px] font-mono-num">{evaluation.totalScore}</span>
          </div>
        </div>

        <p className="text-sm text-slate-200 mt-3 leading-relaxed">{evaluation.instructorNote}</p>

        {/* Key metrics */}
        <div className="grid grid-cols-3 gap-2 my-4 text-center">
          <div className="py-2 rounded-lg bg-slate-800/80">
            <div className="text-[10px] text-slate-400">Skor</div>
            <div className="font-display text-lg font-bold font-mono-num text-amber-400">
              {evaluation.totalScore}
            </div>
          </div>
          <div className="py-2 rounded-lg bg-slate-800/80">
            <div className="text-[10px] text-slate-400">Waktu</div>
            <div className="font-display text-lg font-bold font-mono-num text-slate-100">
              {evaluation.durationSec}d
            </div>
          </div>
          <div className="py-2 rounded-lg bg-slate-800/80">
            <div className="text-[10px] text-slate-400">Tabrakan</div>
            <div className="font-display text-lg font-bold font-mono-num text-slate-100">
              {evaluation.collisions}
            </div>
          </div>
        </div>

        {/* Breakdown bars */}
        <div className="space-y-2 mb-4">
          {rows.map((r) => (
            <div key={r.label} className="text-xs">
              <div className="flex justify-between text-slate-300 mb-0.5">
                <span>{r.label}</span>
                <span className="font-mono-num font-semibold">{r.value}</span>
              </div>
              <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className={`h-full ${
                    r.value >= 80 ? 'bg-emerald-500' : r.value >= 60 ? 'bg-amber-500' : 'bg-red-500'
                  }`}
                  style={{ width: `${r.value}%` }}
                />
              </div>
            </div>
          ))}
        </div>

        {evaluation.tips.length > 0 && (
          <div className="rounded-lg bg-slate-800/55 border border-slate-700/70 p-3 mb-4 text-xs text-slate-300 space-y-1">
            <div className="font-semibold text-amber-300">Catatan Instruktur:</div>
            {evaluation.tips.map((tip, i) => (
              <p key={i}>• {tip}</p>
            ))}
          </div>
        )}

        <div className="flex flex-col gap-2">
          {hasNext && (
            <button
              type="button"
              data-start="true"
              onClick={onNext}
              className="w-full py-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-sm tracking-wide cursor-pointer"
            >
              Latihan Berikutnya
            </button>
          )}
          <button
            type="button"
            data-start={!hasNext ? 'true' : undefined}
            onClick={onRetry}
            className="w-full py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600/60 text-slate-100 font-semibold text-sm cursor-pointer"
          >
            Ulangi Latihan
          </button>
          <button
            type="button"
            onClick={onFreeDrive}
            className="w-full py-2 rounded-lg hover:bg-slate-800/70 text-slate-300 font-medium text-xs cursor-pointer"
          >
            Kembali ke Jelajah Bebas
          </button>
        </div>
      </div>
    </div>
  );
}
