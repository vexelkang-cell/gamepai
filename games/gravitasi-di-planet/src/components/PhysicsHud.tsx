import { ChevronDown, ChevronUp, Wind } from 'lucide-react';
import { OBJECT_MAP, PLANET_MAP, type PlanetId } from '../sim/data';

export interface TelemetrySnapshot {
  selectedDefId: string | null;
  speed: number;
  height: number;
  fallTime: number;
  bounceCount: number;
  bodyCount: number;
  compareLeftTime: number | null;
  compareRightTime: number | null;
  compareLeftSpeed: number;
  compareRightSpeed: number;
  compareWinner: 'left' | 'right' | 'tie' | null;
}

interface PhysicsHudProps {
  planetId: PlanetId;
  telemetry: TelemetrySnapshot;
  collapsed: boolean;
  onToggleCollapse: () => void;
  airResistance: boolean;
  onToggleAirResistance: () => void;
  isCompare: boolean;
}

export function PhysicsHud({
  planetId,
  telemetry,
  collapsed,
  onToggleCollapse,
  airResistance,
  onToggleAirResistance,
  isCompare,
}: PhysicsHudProps) {
  if (isCompare) return null;

  const planet = PLANET_MAP[planetId];
  const objDef = telemetry.selectedDefId ? OBJECT_MAP[telemetry.selectedDefId] : null;

  if (collapsed) {
    return (
      <button
        type="button"
        onClick={onToggleCollapse}
        aria-label="Tampilkan info fisika"
        className="pointer-events-auto inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-white/15 bg-slate-900/88 text-xs font-medium text-slate-100 hover:bg-slate-800/95 transition-colors cursor-pointer min-h-[40px]"
      >
        <span className="font-mono-tabular font-semibold text-amber-300">
          g = {planet.gravity.toFixed(2).replace('.', ',')}
        </span>
        <span aria-hidden="true" className="text-slate-400">·</span>
        <span className="font-mono-tabular">{telemetry.bodyCount} benda</span>
        <ChevronDown className="w-3.5 h-3.5 text-slate-300" />
      </button>
    );
  }

  return (
    <div
      className="pointer-events-auto w-[196px] sm:w-[224px] rounded-xl border border-white/15 text-slate-100 shadow-lg overflow-hidden"
      style={{ backgroundColor: 'rgba(11, 17, 32, 0.93)' }}
    >
      <div className="flex items-center justify-between px-3 py-2 border-b border-white/10">
        <div className="min-w-0">
          <div className="text-[11px] font-medium text-slate-300 leading-none truncate">
            {planet.name} · <span className="font-mono-tabular text-amber-300">{planet.gravity.toFixed(2).replace('.', ',')} m/s²</span>
          </div>
        </div>
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label="Kecilkan info fisika"
          className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
        >
          <ChevronUp className="w-4 h-4" />
        </button>
      </div>

      <div className="px-3 py-2 space-y-1.5 text-[11px]">
        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-400">Objek</span>
          <span className="font-semibold text-white truncate max-w-[125px]">
            {objDef ? objDef.name : '—'}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-x-2.5 gap-y-1 pt-0.5">
          <div>
            <div className="text-[10px] text-slate-400 leading-tight">Massa</div>
            <div className="font-mono-tabular font-semibold text-xs text-white">
              {objDef ? `${objDef.mass < 0.1 ? objDef.mass.toFixed(3) : objDef.mass.toFixed(2)} kg` : '—'}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-slate-400 leading-tight">Kecepatan</div>
            <div className="font-mono-tabular font-semibold text-xs text-amber-300">
              {telemetry.speed.toFixed(1)} m/s
            </div>
          </div>
          <div>
            <div className="text-[10px] text-slate-400 leading-tight">Ketinggian</div>
            <div className="font-mono-tabular font-semibold text-xs text-sky-300">
              {telemetry.height.toFixed(1)} m
            </div>
          </div>
          <div>
            <div className="text-[10px] text-slate-400 leading-tight">Waktu Jatuh</div>
            <div className="font-mono-tabular font-semibold text-xs text-emerald-300">
              {telemetry.fallTime.toFixed(2)} s
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between pt-1.5 border-t border-white/10">
          <span className="text-slate-400 font-mono-tabular">
            {telemetry.bodyCount} benda · {telemetry.bounceCount} pantul
          </span>
        </div>

        {/* Toggle Air Resistance vs Pure Vacuum Gravity */}
        <button
          type="button"
          onClick={onToggleAirResistance}
          aria-pressed={airResistance}
          className={`w-full mt-1 flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
            airResistance
              ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
              : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
          }`}
        >
          <span className="inline-flex items-center gap-1.5">
            <Wind className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Hambatan Udara</span>
          </span>
          <span className="font-mono-tabular font-semibold">{airResistance ? 'ON' : 'OFF'}</span>
        </button>
      </div>
    </div>
  );
}
