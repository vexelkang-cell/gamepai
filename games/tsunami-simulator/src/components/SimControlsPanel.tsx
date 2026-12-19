import React from 'react';
import { X } from 'lucide-react';
import { INTENSITY_PRESETS, IntensityPreset, SimParams } from '../sim/types';

interface SimControlsPanelProps {
  params: SimParams;
  onChangeParams: (next: SimParams) => void;
  onClose: () => void;
  waveRunning: boolean;
}

const PRESET_OPTIONS: Array<{ key: IntensityPreset; label: string; desc: string }> = [
  { key: 'kecil', label: 'Kecil', desc: '4.5m' },
  { key: 'sedang', label: 'Sedang', desc: '8.5m' },
  { key: 'besar', label: 'Besar', desc: '13.5m' },
  { key: 'ekstrem', label: 'Ekstrem', desc: '19.5m' },
];

export const SimControlsPanel: React.FC<SimControlsPanelProps> = ({
  params,
  onChangeParams,
  onClose,
  waveRunning,
}) => {
  const selectPreset = (preset: IntensityPreset) => {
    onChangeParams({
      ...INTENSITY_PRESETS[preset],
      simSpeed: params.simSpeed,
    });
  };

  return (
    <div
      className="bg-[#0c1d2e] border border-sky-200/20 rounded-t-2xl md:rounded-2xl shadow-xl text-slate-100 p-4 md:p-5 w-full md:w-[340px]"
      role="region"
      aria-label="Pengaturan Simulasi"
    >
      <div className="flex items-center justify-between mb-3.5 pb-2.5 border-b border-sky-200/15">
        <h2 className="font-display text-lg font-bold tracking-wide text-white">
          Pengaturan Gelombang
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup Pengaturan"
          className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Intensity Presets */}
      <div className="mb-4">
        <span className="block text-xs font-medium text-sky-200/80 mb-2">
          Intensitas Tsunami
        </span>
        <div className="grid grid-cols-4 gap-1.5 bg-[#07131f] p-1 rounded-xl">
          {PRESET_OPTIONS.map((opt) => {
            const active = params.intensity === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => selectPreset(opt.key)}
                className={`min-h-[42px] px-1.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex flex-col items-center justify-center leading-tight whitespace-nowrap ${
                  active
                    ? opt.key === 'ekstrem'
                      ? 'bg-red-600 text-white shadow-sm'
                      : opt.key === 'besar'
                        ? 'bg-amber-500 text-slate-950 shadow-sm'
                        : 'bg-cyan-500 text-slate-950 shadow-sm'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                <span>{opt.label}</span>
                <span className={`text-[10px] font-mono tabular-nums ${active ? 'opacity-90' : 'opacity-55'}`}>
                  {opt.desc}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Sliders */}
      <div className="space-y-3.5">
        <div>
          <div className="flex items-center justify-between text-xs mb-1.5">
            <label htmlFor="slider-height" className="font-medium text-slate-200">
              Ketinggian Gelombang
            </label>
            <span className="font-mono tabular-nums font-semibold text-cyan-300">
              {params.waveHeightM.toFixed(1)} m
            </span>
          </div>
          <input
            id="slider-height"
            type="range"
            min={2}
            max={22}
            step={0.5}
            value={params.waveHeightM}
            onChange={(e) =>
              onChangeParams({ ...params, waveHeightM: parseFloat(e.target.value) })
            }
            className="tsunami-slider"
          />
        </div>

        <div>
          <div className="flex items-center justify-between text-xs mb-1.5">
            <label htmlFor="slider-speed" className="font-medium text-slate-200">
              Kecepatan Gelombang
            </label>
            <span className="font-mono tabular-nums font-semibold text-cyan-300">
              {Math.round(params.waveSpeedMs)} m/s
            </span>
          </div>
          <input
            id="slider-speed"
            type="range"
            min={12}
            max={55}
            step={1}
            value={params.waveSpeedMs}
            onChange={(e) =>
              onChangeParams({ ...params, waveSpeedMs: parseFloat(e.target.value) })
            }
            className="tsunami-slider"
          />
        </div>

        <div>
          <div className="flex items-center justify-between text-xs mb-1.5">
            <label htmlFor="slider-duration" className="font-medium text-slate-200">
              Durasi Gelombang
            </label>
            <span className="font-mono tabular-nums font-semibold text-cyan-300">
              {params.waveDurationS.toFixed(0)} dtk
            </span>
          </div>
          <input
            id="slider-duration"
            type="range"
            min={4}
            max={18}
            step={1}
            value={params.waveDurationS}
            onChange={(e) =>
              onChangeParams({ ...params, waveDurationS: parseFloat(e.target.value) })
            }
            className="tsunami-slider"
          />
        </div>

        <div className="pt-2 border-t border-sky-200/10">
          <div className="flex items-center justify-between text-xs mb-1.5">
            <label htmlFor="slider-simspeed" className="font-medium text-slate-200">
              Kecepatan Simulasi
            </label>
            <span className="font-mono tabular-nums font-semibold text-amber-300">
              {params.simSpeed.toFixed(2)}×
            </span>
          </div>
          <input
            id="slider-simspeed"
            type="range"
            min={0.25}
            max={2.0}
            step={0.25}
            value={params.simSpeed}
            onChange={(e) =>
              onChangeParams({ ...params, simSpeed: parseFloat(e.target.value) })
            }
            className="tsunami-slider"
          />
        </div>
      </div>

      {waveRunning && (
        <p className="mt-3 text-[11px] text-sky-200/70 leading-snug">
          Perubahan parameter gelombang berlaku penuh pada peluncuran gelombang berikutnya atau setelah Reset.
        </p>
      )}
    </div>
  );
};
