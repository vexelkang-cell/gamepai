import { Star, ArrowRight, RotateCcw, Wrench, Grid } from 'lucide-react';
import { TestResultSnapshot } from '../game/types';

interface ResultModalProps {
  result: TestResultSnapshot;
  hasNextLevel: boolean;
  onNext: () => void;
  onRetry: () => void;
  onRepair: () => void;
  onOpenLevels: () => void;
}

export function ResultModal({
  result,
  hasNextLevel,
  onNext,
  onRetry,
  onRepair,
  onOpenLevels,
}: ResultModalProps) {
  const isSuccess = result.outcome === 'success';

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/68 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isSuccess ? 'Pengujian Berhasil' : 'Pengujian Gagal'}
        className="w-full max-w-sm rounded-2xl bg-[#18222C] border border-[#334454] shadow-2xl p-5 text-center"
      >
        <div
          className={`font-display text-4xl font-extrabold tracking-wide mb-1 ${
            isSuccess ? 'text-[#10B981]' : 'text-[#EF4444]'
          }`}
        >
          {isSuccess ? 'BERHASIL' : 'GAGAL'}
        </div>

        <p className="text-xs text-[#CBD5E1] mb-4">
          {isSuccess
            ? `Level ${result.levelId} selesai dilewati kendaraan dengan aman.`
            : result.failReason || 'Jembatan runtuh saat menerima beban.'}
        </p>

        {/* Stars on victory */}
        {isSuccess && (
          <div
            className="flex items-center justify-center gap-2.5 mb-5"
            aria-label={`Meraih ${result.stars} dari 3 bintang`}
          >
            {[1, 2, 3].map((s) => (
              <Star
                key={s}
                className={`w-10 h-10 transition-transform ${
                  s <= result.stars
                    ? 'text-[#F59E0B] fill-[#F59E0B] scale-105'
                    : 'text-[#334454]'
                }`}
              />
            ))}
          </div>
        )}

        {/* Metrics grid */}
        <div className="grid grid-cols-2 gap-2.5 mb-5 text-left">
          <div className="rounded-xl bg-[#101820] border border-[#253340] p-3">
            <div className="text-[10px] font-semibold text-[#9FB3C8] uppercase tracking-wider">
              Kerusakan
            </div>
            <div className="font-mono-tech text-xl font-bold text-[#F8FAFC]">
              {result.damagePercent}%
            </div>
          </div>
          <div className="rounded-xl bg-[#101820] border border-[#253340] p-3">
            <div className="text-[10px] font-semibold text-[#9FB3C8] uppercase tracking-wider">
              Beban Maks
            </div>
            <div className="font-mono-tech text-xl font-bold text-[#F8FAFC]">
              {result.maxLoadKg} kg
            </div>
          </div>
          <div className="rounded-xl bg-[#101820] border border-[#253340] p-3">
            <div className="text-[10px] font-semibold text-[#9FB3C8] uppercase tracking-wider">
              Material Dipakai
            </div>
            <div className="font-mono-tech text-xl font-bold text-[#F8FAFC]">
              {result.materialCount} btg
            </div>
          </div>
          <div className="rounded-xl bg-[#101820] border border-[#253340] p-3">
            <div className="text-[10px] font-semibold text-[#9FB3C8] uppercase tracking-wider">
              Biaya / Batas
            </div>
            <div className="font-mono-tech text-base font-bold text-[#F59E0B]">
              {result.materialCost}/{result.budget}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          {isSuccess && hasNextLevel ? (
            <button
              type="button"
              data-start="true"
              onClick={onNext}
              className="w-full flex items-center justify-center gap-2 py-3.5 min-h-[48px] rounded-xl bg-[#10B981] hover:bg-[#059669] text-[#062218] font-display font-extrabold text-xl tracking-wide cursor-pointer"
            >
              LEVEL BERIKUTNYA
              <ArrowRight className="w-5 h-5" />
            </button>
          ) : (
            <button
              type="button"
              data-start="true"
              onClick={onRepair}
              className="w-full flex items-center justify-center gap-2 py-3.5 min-h-[48px] rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#111827] font-display font-extrabold text-xl tracking-wide cursor-pointer"
            >
              <Wrench className="w-5 h-5" />
              REPAIR JEMBATAN
            </button>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onRetry}
              className="flex items-center justify-center gap-1.5 py-2.5 min-h-[44px] rounded-xl bg-[#243240] hover:bg-[#314254] text-[#F8FAFC] font-display font-bold text-base cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              {isSuccess ? 'UJI ULANG' : 'RESET'}
            </button>
            <button
              type="button"
              onClick={onOpenLevels}
              className="flex items-center justify-center gap-1.5 py-2.5 min-h-[44px] rounded-xl bg-[#243240] hover:bg-[#314254] text-[#F8FAFC] font-display font-bold text-base cursor-pointer"
            >
              <Grid className="w-4 h-4" />
              LEVEL
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
