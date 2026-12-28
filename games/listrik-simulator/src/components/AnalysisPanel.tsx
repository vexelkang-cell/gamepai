import { useState } from 'react';
import { BarChart3, X } from 'lucide-react';
import { SimSnapshot } from '../sim/types';
import { formatCurrent, formatPower, formatVoltage } from '../sim/units';

interface AnalysisPanelProps {
  open: boolean;
  snapshot: SimSnapshot;
  onClose: () => void;
}

type ChartKey = 'chA' | 'totalCurrent' | 'totalPower' | 'capVoltage' | 'motorRpm';

const CHART_TABS: Array<{ key: ChartKey; label: string; color: string; unit: string }> = [
  { key: 'chA', label: 'Tegangan (V)', color: '#38bdf8', unit: 'V' },
  { key: 'totalCurrent', label: 'Arus (A)', color: '#fbbf24', unit: 'A' },
  { key: 'totalPower', label: 'Daya (W)', color: '#34d399', unit: 'W' },
  { key: 'capVoltage', label: 'Kapasitor (V)', color: '#a78bfa', unit: 'V' },
  { key: 'motorRpm', label: 'Motor RPM', color: '#f472b6', unit: 'RPM' },
];

export function AnalysisPanel({ open, snapshot, onClose }: AnalysisPanelProps) {
  const [tab, setTab] = useState<ChartKey>('chA');

  if (!open) return null;

  const active = CHART_TABS.find((t) => t.key === tab) ?? CHART_TABS[0];
  const samples = snapshot.history;
  const values = samples.map((s) => s[tab]);
  const min = values.length ? Math.min(...values, 0) : 0;
  const max = values.length ? Math.max(...values, 1) : 1;
  const span = Math.max(0.01, max - min);

  const W = 400;
  const H = 120;
  const path =
    samples.length > 1
      ? samples
          .map((s, i) => {
            const x = (i / (samples.length - 1)) * W;
            const y = H - 8 - ((s[tab] - min) / span) * (H - 16);
            return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
          })
          .join(' ')
      : '';

  return (
    <div
      role="dialog"
      aria-label="Panel Analisis Rangkaian"
      className="fixed left-2 right-2 bottom-[60px] z-40 bg-slate-900/96 backdrop-blur-md border border-slate-700 rounded-xl shadow-2xl p-3 text-slate-100 md:left-3 md:right-auto md:bottom-[64px] md:w-[420px]"
    >
      <div className="flex items-center justify-between pb-2 border-b border-slate-800">
        <div className="flex items-center gap-2 text-xs font-semibold">
          <BarChart3 className="w-4 h-4 text-emerald-400" />
          <span>Analisis & Grafik</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup panel analisis"
          className="w-7 h-7 rounded flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-4 gap-2 py-2 border-b border-slate-800 font-mono tabular-nums text-[10px]">
        <div>
          <div className="text-slate-400">Tegangan</div>
          <div className="text-sky-300 font-semibold">{formatVoltage(samples.at(-1)?.chA ?? 0)}</div>
        </div>
        <div>
          <div className="text-slate-400">Arus</div>
          <div className="text-amber-300 font-semibold">{formatCurrent(snapshot.totalCurrent)}</div>
        </div>
        <div>
          <div className="text-slate-400">Daya</div>
          <div className="text-emerald-300 font-semibold">{formatPower(snapshot.totalPower)}</div>
        </div>
        <div>
          <div className="text-slate-400">Energi</div>
          <div className="text-slate-200 font-semibold">{snapshot.totalEnergy.toFixed(2)} J</div>
        </div>
      </div>

      {/* Graph Tabs */}
      <div className="flex gap-1 overflow-x-auto lab-scroll py-2">
        {CHART_TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`px-2 py-1 rounded text-[10px] font-medium whitespace-nowrap cursor-pointer ${
              tab === t.key ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-[120px] bg-slate-950 rounded-lg border border-slate-800">
        <line x1={0} y1={H / 2} x2={W} y2={H / 2} stroke="#1e293b" />
        {path && <path d={path} fill="none" stroke={active.color} strokeWidth={2} />}
        <text x={8} y={14} fontSize={10} fill="#94a3b8" fontFamily="monospace">
          max {max.toFixed(2)} {active.unit}
        </text>
        <text x={8} y={H - 5} fontSize={10} fill="#64748b" fontFamily="monospace">
          min {min.toFixed(2)} {active.unit}
        </text>
      </svg>
    </div>
  );
}
