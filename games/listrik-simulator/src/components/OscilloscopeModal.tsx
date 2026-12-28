import { Pause, Play, Radio, X } from 'lucide-react';
import { ProbeState, ScopeSettings, SimSnapshot, ToolMode } from '../sim/types';
import { formatCurrent, formatPower, formatVoltage } from '../sim/units';

interface OscilloscopeModalProps {
  open: boolean;
  snapshot: SimSnapshot;
  scope: ScopeSettings;
  activeTool: ToolMode;
  probeA: ProbeState;
  probeB: ProbeState;
  onChangeScope: (patch: Partial<ScopeSettings>) => void;
  onSetTool: (tool: ToolMode) => void;
  onClose: () => void;
}

export function OscilloscopeModal({
  open,
  snapshot,
  scope,
  activeTool,
  probeA,
  probeB,
  onChangeScope,
  onSetTool,
  onClose,
}: OscilloscopeModalProps) {
  if (!open) return null;

  const samples = snapshot.history;
  const W = 520;
  const H = 200;
  const midY = H / 2;

  const buildPath = (key: 'chA' | 'chB', vPerDiv: number, coupling: 'DC' | 'AC') => {
    if (samples.length < 2) return '';
    const mean =
      coupling === 'AC'
        ? samples.reduce((s, p) => s + p[key], 0) / samples.length
        : 0;
    const totalDivY = 8; // ±4 div
    const scaleY = H / (vPerDiv * totalDivY);
    const stepX = W / Math.max(1, samples.length - 1);
    let d = '';
    for (let i = 0; i < samples.length; i++) {
      const val = samples[i][key] - mean;
      const x = i * stepX;
      const y = Math.max(4, Math.min(H - 4, midY - val * scaleY));
      d += `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)} `;
    }
    return d;
  };

  const rms = (key: 'chA' | 'chB') => {
    if (samples.length === 0) return 0;
    const sq = samples.reduce((s, p) => s + p[key] * p[key], 0) / samples.length;
    return Math.sqrt(sq);
  };

  const peak = (key: 'chA' | 'chB') =>
    samples.reduce((m, p) => Math.max(m, Math.abs(p[key])), 0);

  return (
    <div
      role="dialog"
      aria-label="Osiloskop & Alat Ukur Virtual"
      className="fixed left-2 right-2 bottom-[60px] z-40 bg-slate-950/98 border border-slate-700 rounded-xl shadow-2xl overflow-hidden md:left-auto md:right-3 md:bottom-[64px] md:w-[540px]"
    >
      <div className="flex items-center justify-between px-3 py-2 bg-slate-900 border-b border-slate-800">
        <div className="flex items-center gap-2 text-xs font-semibold text-white">
          <Radio className="w-4 h-4 text-sky-400" />
          <span>Osiloskop 2-Channel</span>
          <span className="text-[10px] font-mono text-slate-400">
            · {snapshot.hasAC ? `${snapshot.dominantFrequency} Hz AC` : 'DC'}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onChangeScope({ paused: !scope.paused })}
            className="h-7 px-2 rounded bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-200 flex items-center gap-1 cursor-pointer"
          >
            {scope.paused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
            <span>{scope.paused ? 'Resume' : 'Hold'}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup osiloskop"
            className="w-7 h-7 rounded flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Graticule SVG Screen */}
      <div className="p-2.5 bg-slate-950">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full h-[170px] sm:h-[195px] rounded-lg bg-[#050b14] border border-slate-800"
        >
          {/* Grid */}
          {Array.from({ length: 9 }).map((_, i) => (
            <line
              key={`v${i}`}
              x1={(i * W) / 8}
              y1={0}
              x2={(i * W) / 8}
              y2={H}
              stroke={i === 4 ? '#334155' : '#1e293b'}
              strokeWidth={i === 4 ? 1.2 : 0.8}
            />
          ))}
          {Array.from({ length: 9 }).map((_, i) => (
            <line
              key={`h${i}`}
              x1={0}
              y1={(i * H) / 8}
              x2={W}
              y2={(i * H) / 8}
              stroke={i === 4 ? '#334155' : '#1e293b'}
              strokeWidth={i === 4 ? 1.2 : 0.8}
            />
          ))}
          {/* Trigger line */}
          <line
            x1={0}
            y1={midY - (scope.triggerLevel / (scope.voltScaleA * 4)) * (H / 2)}
            x2={W}
            y2={midY - (scope.triggerLevel / (scope.voltScaleA * 4)) * (H / 2)}
            stroke="#64748b"
            strokeDasharray="4 4"
            strokeWidth={0.8}
          />
          {scope.showChA && (
            <path
              d={buildPath('chA', scope.voltScaleA, scope.couplingA)}
              fill="none"
              stroke="#38bdf8"
              strokeWidth={2}
              strokeLinejoin="round"
            />
          )}
          {scope.showChB && (
            <path
              d={buildPath('chB', scope.voltScaleB, scope.couplingB)}
              fill="none"
              stroke="#fbbf24"
              strokeWidth={2}
              strokeLinejoin="round"
            />
          )}
        </svg>

        {/* Live Telemetry Row */}
        <div className="grid grid-cols-4 gap-2 mt-2 font-mono tabular-nums text-[10px]">
          <div className="bg-slate-900 rounded p-1.5 border border-slate-800">
            <div className="text-sky-400">Ch A RMS / Pk</div>
            <div className="text-white font-semibold">{formatVoltage(rms('chA'))}</div>
            <div className="text-slate-400">{peak('chA').toFixed(1)} Vpk</div>
          </div>
          <div className="bg-slate-900 rounded p-1.5 border border-slate-800">
            <div className="text-amber-400">Ch B RMS / Pk</div>
            <div className="text-white font-semibold">{formatVoltage(rms('chB'))}</div>
            <div className="text-slate-400">{peak('chB').toFixed(1)} Vpk</div>
          </div>
          <div className="bg-slate-900 rounded p-1.5 border border-slate-800">
            <div className="text-emerald-400">Daya Total</div>
            <div className="text-white font-semibold">{formatPower(snapshot.totalPower)}</div>
            <div className="text-slate-400">PF {snapshot.powerFactor.toFixed(2)}</div>
          </div>
          <div className="bg-slate-900 rounded p-1.5 border border-slate-800">
            <div className="text-slate-400">Arus Puncak</div>
            <div className="text-white font-semibold">{formatCurrent(snapshot.totalCurrent)}</div>
            <div className="text-slate-400">{snapshot.totalEnergy.toFixed(2)} J</div>
          </div>
        </div>

        {/* Probe & Scale Controls */}
        <div className="flex flex-wrap items-center gap-1.5 mt-2 text-[11px]">
          <button
            type="button"
            onClick={() => onSetTool(activeTool === 'probe_a' ? 'select' : 'probe_a')}
            className={`px-2 py-1 rounded font-medium cursor-pointer ${
              activeTool === 'probe_a'
                ? 'bg-sky-500 text-slate-950'
                : 'bg-slate-800 text-sky-300 border border-sky-500/40'
            }`}
          >
            Probe A {probeA.compId ? '(Aktif)' : ''}
          </button>
          <button
            type="button"
            onClick={() => onSetTool(activeTool === 'probe_b' ? 'select' : 'probe_b')}
            className={`px-2 py-1 rounded font-medium cursor-pointer ${
              activeTool === 'probe_b'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-800 text-amber-300 border border-amber-500/40'
            }`}
          >
            Probe B {probeB.compId ? '(Aktif)' : ''}
          </button>
          <select
            aria-label="Skala Tegangan Channel A"
            value={scope.voltScaleA}
            onChange={(e) => onChangeScope({ voltScaleA: Number(e.target.value) })}
            className="h-7 px-1.5 rounded bg-slate-800 border border-slate-700 text-sky-300 font-mono text-[10px]"
          >
            {[1, 2, 5, 10, 20, 50, 100].map((v) => (
              <option key={v} value={v}>A: {v}V/div</option>
            ))}
          </select>
          <select
            aria-label="Skala Tegangan Channel B"
            value={scope.voltScaleB}
            onChange={(e) => onChangeScope({ voltScaleB: Number(e.target.value) })}
            className="h-7 px-1.5 rounded bg-slate-800 border border-slate-700 text-amber-300 font-mono text-[10px]"
          >
            {[1, 2, 5, 10, 20, 50, 100].map((v) => (
              <option key={v} value={v}>B: {v}V/div</option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => onChangeScope({ couplingA: scope.couplingA === 'DC' ? 'AC' : 'DC' })}
            className="px-2 py-1 rounded bg-slate-800 text-slate-200 font-mono text-[10px] cursor-pointer"
          >
            A:{scope.couplingA}
          </button>
          <button
            type="button"
            onClick={() => onChangeScope({ couplingB: scope.couplingB === 'DC' ? 'AC' : 'DC' })}
            className="px-2 py-1 rounded bg-slate-800 text-slate-200 font-mono text-[10px] cursor-pointer"
          >
            B:{scope.couplingB}
          </button>
        </div>
      </div>
    </div>
  );
}
