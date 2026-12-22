import { X, Lock, Star } from 'lucide-react';
import { LEVELS } from '../game/levels';
import { ProgressMap } from '../game/storage';
import { VEHICLES } from '../game/vehicles';
import { VehicleIcon } from './GameIcons';

interface LevelSelectModalProps {
  currentLevelId: number;
  progress: ProgressMap;
  onSelect: (levelId: number) => void;
  onClose: () => void;
}

export function LevelSelectModal({
  currentLevelId,
  progress,
  onSelect,
  onClose,
}: LevelSelectModalProps) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Pilih Level"
        className="w-full max-w-md max-h-[88vh] flex flex-col rounded-2xl bg-[#18222C] border border-[#334454] shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#2A3846]">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#F8FAFC] tracking-wide">
              PILIH LEVEL
            </h2>
            <p className="text-xs text-[#9FB3C8]">
              20 tantangan konstruksi jembatan bertahap
            </p>
          </div>
          <button
            type="button"
            aria-label="Tutup pilih level"
            onClick={onClose}
            className="w-10 h-10 flex items-center justify-center rounded-lg bg-[#243240] hover:bg-[#334454] text-[#F8FAFC] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 grid grid-cols-2 sm:grid-cols-2 gap-2.5">
          {LEVELS.map((level) => {
            const prog = progress[level.id];
            const unlocked = prog?.unlocked ?? level.id === 1;
            const isCurrent = level.id === currentLevelId;
            const vehicle = VEHICLES[level.vehicle];

            return (
              <button
                key={level.id}
                type="button"
                disabled={!unlocked}
                onClick={() => onSelect(level.id)}
                className={`flex flex-col items-start p-3 rounded-xl border text-left transition-colors min-h-[88px] ${
                  !unlocked
                    ? 'bg-[#131B24] border-[#222F3C] text-[#5B6E80] cursor-not-allowed opacity-70'
                    : isCurrent
                      ? 'bg-[#263544] border-[#F59E0B] text-[#F8FAFC] cursor-pointer'
                      : 'bg-[#1E2A36] hover:bg-[#273645] border-[#304252] text-[#F8FAFC] cursor-pointer'
                }`}
              >
                <div className="w-full flex items-center justify-between mb-1">
                  <span className="font-display font-bold text-lg leading-none tabular-nums">
                    #{level.id}
                  </span>
                  {unlocked ? (
                    <div className="flex items-center gap-0.5" aria-label={`${prog?.stars ?? 0} dari 3 bintang`}>
                      {[1, 2, 3].map((s) => (
                        <Star
                          key={s}
                          className={`w-3.5 h-3.5 ${
                            s <= (prog?.stars ?? 0)
                              ? 'text-[#F59E0B] fill-[#F59E0B]'
                              : 'text-[#3B4C5D]'
                          }`}
                        />
                      ))}
                    </div>
                  ) : (
                    <Lock className="w-4 h-4 text-[#5B6E80]" />
                  )}
                </div>
                <span className="text-xs font-semibold truncate w-full mb-1.5">
                  {level.title}
                </span>
                <div className="flex items-center gap-1.5 text-[11px] text-[#9FB3C8] mt-auto">
                  <VehicleIcon id={level.vehicle} className="w-5 h-3.5 shrink-0" />
                  <span className="truncate">{vehicle.name} · {level.spanUnits}u</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
