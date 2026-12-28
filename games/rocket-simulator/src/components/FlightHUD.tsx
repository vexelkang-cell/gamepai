import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Compass,
  Eye,
  EyeOff,
  Flame,
  Layers,
  Minus,
  Pause,
  Plus,
  Umbrella,
} from 'lucide-react';
import { CameraMode, FlightState, RocketStats } from '../game/types';

interface FlightHUDProps {
  flight: FlightState;
  stats: RocketStats;
  cameraMode: CameraMode;
  hudHidden: boolean;
  onToggleHud: () => void;
  onCycleCamera: () => void;
  onOpenMap: () => void;
  onPause: () => void;
  onIgnite: () => void;
  onStage: () => void;
  onParachute: () => void;
  onThrottleStep: (delta: number) => void;
  onSteerHold: (val: number) => void;
  onThrottleHold: (val: number) => void;
  onRestart: () => void;
}

const CAM_LABELS: Record<CameraMode, string> = {
  chase: 'Chase',
  side: 'Samping',
  launch: 'Landasan',
  cockpit: 'Kokpit',
  free: 'Bebas',
  earth: 'Bumi',
};

export function FlightHUD({
  flight,
  stats,
  cameraMode,
  hudHidden,
  onToggleHud,
  onCycleCamera,
  onOpenMap,
  onPause,
  onIgnite,
  onStage,
  onParachute,
  onThrottleStep,
  onSteerHold,
  onThrottleHold,
  onRestart,
}: FlightHUDProps) {
  const canStage = flight.currentStageIndex < stats.stages.length - 1;
  const altKm = flight.altitude >= 1000 ? `${(flight.altitude / 1000).toFixed(2)} km` : `${Math.round(flight.altitude)} m`;
  const fuelPct = Math.round(flight.fuelRatio * 100);
  const activeFuelPct = Math.round(flight.activeFuelRatio * 100);
  const atmoPct = Math.round(flight.atmoDensity * 100);

  if (hudHidden) {
    return (
      <div className="fixed inset-0 z-20 pointer-events-none flex items-start justify-end p-3">
        <button
          type="button"
          onClick={onToggleHud}
          className="hud-panel-subtle p-2.5 rounded-lg text-slate-200 hover:text-white pointer-events-auto cursor-pointer min-w-[42px] min-h-[42px] flex items-center justify-center"
          aria-label="Tampilkan HUD"
        >
          <Eye className="w-4 h-4" />
        </button>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-2.5 sm:p-4">
      {/* TOP BAR: Compact telemetry left + small utility buttons right */}
      <div className="flex items-start justify-between gap-2">
        {/* Compact telemetry corner readout */}
        <div className="hud-panel-subtle rounded-lg px-3 py-2 text-[11px] sm:text-xs pointer-events-auto min-w-[160px] sm:min-w-[205px]">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-slate-400">Ketinggian</span>
            <span className="font-mono-num font-semibold text-base sm:text-lg text-white leading-none">
              {altKm}
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-3 mt-1">
            <span className="text-slate-400">Kecepatan</span>
            <span className="font-mono-num text-sky-300 font-medium">
              {Math.round(flight.speed)} m/s
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-3 mt-0.5">
            <span className="text-slate-400">Percepatan</span>
            <span className="font-mono-num text-slate-200">
              {flight.accel.toFixed(1)} m/s²
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-3 mt-0.5">
            <span className="text-slate-400">Kemiringan</span>
            <span
              className={`font-mono-num ${
                Math.abs(flight.tiltDeg) > 45 && flight.atmoDensity > 0.2
                  ? 'text-amber-300 font-semibold'
                  : 'text-slate-200'
              }`}
            >
              {flight.tiltDeg.toFixed(0)}°
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-3 mt-0.5">
            <span className="text-slate-400">Atmosfer</span>
            <span className="font-mono-num text-slate-200">{atmoPct}%</span>
          </div>
          <div className="flex items-baseline justify-between gap-3 mt-0.5">
            <span className="text-slate-400">Status</span>
            <span className="text-sky-200 font-medium">{flight.orbitStatus}</span>
          </div>

          {/* Fuel bar */}
          <div className="mt-2">
            <div className="flex justify-between text-[10px] mb-0.5">
              <span className={flight.lowFuelWarning ? 'text-rose-300 font-semibold' : 'text-slate-400'}>
                B. Bakar T{flight.currentStageIndex + 1}
              </span>
              <span className="font-mono-num text-slate-200">
                {activeFuelPct}% ({fuelPct}%)
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
              <div
                className={`h-full transition-all duration-100 ${
                  flight.lowFuelWarning ? 'bg-rose-500' : 'bg-orange-400'
                }`}
                style={{ width: `${activeFuelPct}%` }}
              />
            </div>
          </div>
        </div>

        {/* Center transient warning / flight cue */}
        {(flight.insufficientThrust || flight.stabilityWarning || flight.lowFuelWarning) && (
          <div className="hidden md:block hud-panel rounded-lg px-3 py-1.5 text-xs font-medium text-amber-200 border-amber-400/50 max-w-xs text-center">
            {flight.insufficientThrust
              ? 'Dorongan tidak cukup! (TWR < 1.0)'
              : flight.stabilityWarning
                ? 'Kemiringan terlalu jauh di atmosfer!'
                : 'Bahan bakar hampir habis!'}
          </div>
        )}

        {/* Top-right compact utility buttons */}
        <div className="flex flex-wrap items-center justify-end gap-1.5 pointer-events-auto">
          <button
            type="button"
            onClick={onStage}
            disabled={!canStage}
            className={`px-2.5 py-2 rounded-lg text-[11px] font-display font-semibold flex items-center gap-1 transition-colors min-w-[42px] min-h-[42px] ${
              canStage
                ? 'hud-panel text-amber-300 hover:border-amber-400 cursor-pointer'
                : 'hud-panel-subtle text-slate-500 opacity-50 cursor-not-allowed'
            }`}
            aria-label="Pisah tahap roket"
            title="Pisah Tahap (X)"
          >
            <Layers className="w-4 h-4" />
            <span className="hidden sm:inline">TAHAP</span>
          </button>

          {stats.hasParachute && (
            <button
              type="button"
              onClick={onParachute}
              className={`px-2.5 py-2 rounded-lg text-[11px] font-display font-semibold flex items-center gap-1 transition-colors min-w-[42px] min-h-[42px] cursor-pointer ${
                flight.parachuteDeployed
                  ? 'bg-orange-500 text-slate-950'
                  : 'hud-panel text-slate-200 hover:border-sky-400'
              }`}
              aria-label="Buka atau tutup parasut"
              title="Parasut (P)"
            >
              <Umbrella className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={onCycleCamera}
            className="hud-panel px-2.5 py-2 rounded-lg text-[11px] font-medium text-slate-200 hover:border-sky-400 flex items-center gap-1 cursor-pointer min-w-[42px] min-h-[42px]"
            aria-label="Ganti sudut kamera"
            title="Kamera (C)"
          >
            <Camera className="w-4 h-4 text-sky-400" />
            <span className="hidden sm:inline">{CAM_LABELS[cameraMode]}</span>
          </button>

          <button
            type="button"
            onClick={onOpenMap}
            className="hud-panel px-2.5 py-2 rounded-lg text-[11px] font-medium text-slate-200 hover:border-sky-400 flex items-center gap-1 cursor-pointer min-w-[42px] min-h-[42px]"
            aria-label="Buka peta lintasan orbit"
          >
            <Compass className="w-4 h-4 text-sky-400" />
            <span className="hidden sm:inline">PETA</span>
          </button>

          <button
            type="button"
            onClick={onToggleHud}
            className="hud-panel-subtle p-2 rounded-lg text-slate-300 hover:text-white cursor-pointer min-w-[42px] min-h-[42px] flex items-center justify-center"
            aria-label="Sembunyikan HUD sementara"
          >
            <EyeOff className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onPause}
            className="hud-panel p-2 rounded-lg text-slate-200 hover:border-sky-400 cursor-pointer min-w-[42px] min-h-[42px] flex items-center justify-center"
            aria-label="Jeda simulasi"
            title="Jeda (Esc)"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* BOTTOM CORNERS: Small thumb-friendly controls */}
      <div className="flex items-end justify-between gap-2">
        {/* Left bottom: Steering pad (44x44px touch buttons) */}
        <div className="flex items-center gap-2 pointer-events-auto">
          <button
            type="button"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              onSteerHold(-1);
            }}
            onPointerUp={() => onSteerHold(0)}
            onPointerCancel={() => onSteerHold(0)}
            className="hud-panel w-12 h-12 rounded-xl flex items-center justify-center text-white active:bg-sky-500 active:text-slate-950 transition-colors cursor-pointer"
            aria-label="Belok kiri"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
          <button
            type="button"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              onSteerHold(1);
            }}
            onPointerUp={() => onSteerHold(0)}
            onPointerCancel={() => onSteerHold(0)}
            className="hud-panel w-12 h-12 rounded-xl flex items-center justify-center text-white active:bg-sky-500 active:text-slate-950 transition-colors cursor-pointer"
            aria-label="Belok kanan"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
        </div>

        {/* Center quiet status line / keyboard hints on desktop */}
        <div className="hidden lg:flex flex-col items-center gap-1 text-center max-w-md hud-panel-subtle px-3.5 py-1.5 rounded-lg">
          <div className="text-[11px] text-slate-100">
            {flight.insufficientThrust ? (
              <button
                type="button"
                onClick={onRestart}
                className="underline text-amber-300 pointer-events-auto cursor-pointer"
              >
                {flight.statusMessage} (Mulai ulang)
              </button>
            ) : (
              flight.statusMessage
            )}
          </div>
          <div className="text-[10px] text-slate-300">
            A/D Kemudi · Shift/Ctrl Throttle · Spasi Mesin · X Tahap · C Kamera · Esc Jeda
          </div>
        </div>

        {/* Right bottom: Compact Throttle - / + & Ignite */}
        <div className="flex items-end gap-2 pointer-events-auto">
          <div className="flex flex-col items-center gap-1">
            <div className="font-mono-num text-[11px] text-white hud-panel-subtle px-2 py-0.5 rounded">
              {Math.round(flight.throttle * 100)}%
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onThrottleStep(-0.15)}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  onThrottleHold(-1);
                }}
                onPointerUp={() => onThrottleHold(0)}
                onPointerCancel={() => onThrottleHold(0)}
                className="hud-panel w-11 h-11 rounded-xl flex items-center justify-center text-white active:bg-sky-500 active:text-slate-950 cursor-pointer"
                aria-label="Kurangi throttle"
              >
                <Minus className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => onThrottleStep(0.15)}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  onThrottleHold(1);
                }}
                onPointerUp={() => onThrottleHold(0)}
                onPointerCancel={() => onThrottleHold(0)}
                className="hud-panel w-11 h-11 rounded-xl flex items-center justify-center text-white active:bg-sky-500 active:text-slate-950 cursor-pointer"
                aria-label="Tambah throttle"
              >
                <Plus className="w-5 h-5" />
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={onIgnite}
            className={`w-14 h-14 rounded-full font-display font-bold text-[10px] flex flex-col items-center justify-center transition-colors cursor-pointer border-2 ${
              flight.engineOn
                ? 'bg-orange-500 border-orange-200 text-slate-950'
                : 'hud-panel border-sky-400/70 text-sky-300 hover:bg-sky-500/20'
            }`}
            aria-label={flight.engineOn ? 'Matikan mesin' : 'Nyalakan mesin'}
          >
            <Flame className="w-5 h-5" />
            <span>{flight.engineOn ? 'MATI' : 'NYALA'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
