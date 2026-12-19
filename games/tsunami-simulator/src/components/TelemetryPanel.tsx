import React from 'react';
import { X } from 'lucide-react';
import { PHASE_LABELS, SimTelemetry } from '../sim/types';

interface TelemetryPanelProps {
  telemetry: SimTelemetry;
  onClose: () => void;
}

export const TelemetryPanel: React.FC<TelemetryPanelProps> = ({ telemetry, onClose }) => {
  const distText =
    telemetry.phase === 'idle'
      ? '—'
      : telemetry.distanceFromShoreM > 0.5
        ? `${telemetry.distanceFromShoreM.toFixed(0)} m`
        : telemetry.floodDepthM > 0.2
          ? 'Di Daratan'
          : '0 m';

  const metrics: Array<{ label: string; value: string; accent?: string }> = [
    {
      label: 'Ketinggian Gelombang',
      value: `${telemetry.waveHeightM.toFixed(1)} m`,
      accent: telemetry.waveHeightM > 8 ? 'text-amber-300' : 'text-cyan-300',
    },
    {
      label: 'Puncak Maksimum',
      value: `${telemetry.peakWaveHeightM.toFixed(1)} m`,
    },
    {
      label: 'Kecepatan Gelombang',
      value: `${Math.round(telemetry.waveSpeedMs)} m/s`,
      accent: 'text-cyan-300',
    },
    {
      label: 'Jarak dari Pantai',
      value: distText,
    },
    {
      label: 'Ketinggian Genangan',
      value: `${telemetry.floodDepthM.toFixed(1)} m`,
      accent: telemetry.floodDepthM > 1.5 ? 'text-red-400' : 'text-sky-200',
    },
    {
      label: 'Bangunan Rusak',
      value: `${telemetry.damagedBuildings} / ${telemetry.totalBuildings}`,
      accent: telemetry.damagedBuildings > 0 ? 'text-amber-300' : 'text-emerald-300',
    },
    {
      label: 'Objek Hanyut',
      value: `${telemetry.washedAwayObjects}`,
      accent: telemetry.washedAwayObjects > 0 ? 'text-amber-300' : 'text-slate-200',
    },
    {
      label: 'Durasi Simulasi',
      value: `${telemetry.elapsedSimTime.toFixed(1)} dtk`,
    },
  ];

  return (
    <div
      className="bg-[#0c1d2e] border border-sky-200/20 rounded-t-2xl md:rounded-2xl shadow-xl text-slate-100 p-4 w-full md:w-[300px]"
      role="region"
      aria-label="Data Real-Time Simulasi"
    >
      <div className="flex items-center justify-between mb-3 pb-2 border-b border-sky-200/15">
        <div>
          <h2 className="font-display text-lg font-bold tracking-wide text-white leading-tight">
            Data Real-Time
          </h2>
          <span className="text-[11px] font-medium text-cyan-300">
            Fase: {PHASE_LABELS[telemetry.phase]}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup Data"
          className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <dl className="divide-y divide-sky-200/10">
        {metrics.map((m) => (
          <div key={m.label} className="flex items-center justify-between py-2 gap-3">
            <dt className="text-xs text-slate-300">{m.label}</dt>
            <dd className={`font-mono text-sm font-semibold tabular-nums ${m.accent ?? 'text-white'}`}>
              {m.value}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
};
