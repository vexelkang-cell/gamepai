import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  Volume2,
  VolumeX,
  Waves,
  Wrench,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { EditorPalette } from './components/EditorPalette';
import { SimControlsPanel } from './components/SimControlsPanel';
import { SimulationHandle, SimulationViewport } from './components/SimulationViewport';
import { TelemetryPanel } from './components/TelemetryPanel';
import { TitleOverlay } from './components/TitleOverlay';
import {
  AppScreen,
  EditorTool,
  INTENSITY_PRESETS,
  PHASE_LABELS,
  SimParams,
  SimTelemetry,
} from './sim/types';

type OpenDrawer = 'none' | 'settings' | 'editor' | 'telemetry';

const INITIAL_TELEMETRY: SimTelemetry = {
  phase: 'idle',
  waveHeightM: 0,
  peakWaveHeightM: 0,
  waveSpeedMs: 0,
  distanceFromShoreM: 0,
  floodDepthM: 0,
  damagedBuildings: 0,
  totalBuildings: 0,
  washedAwayObjects: 0,
  elapsedSimTime: 0,
  entityCount: 0,
};

export default function App() {
  const simRef = useRef<SimulationHandle | null>(null);

  const [screen, setScreen] = useState<AppScreen>(() => {
    if (typeof window !== 'undefined') {
      const sp = new URLSearchParams(window.location.search);
      if (sp.get('autostart') === '1') return 'playing';
    }
    return 'title';
  });
  const [isPaused, setIsPaused] = useState(false);
  const [waveRunning, setWaveRunning] = useState(false);
  const [muted, setMuted] = useState(false);
  const [openDrawer, setOpenDrawer] = useState<OpenDrawer>('none');
  const [activeTool, setActiveTool] = useState<EditorTool>('select');
  const [selectedEntity, setSelectedEntity] = useState<{ id: string; label: string } | null>(null);
  const [params, setParams] = useState<SimParams>({
    ...INTENSITY_PRESETS.sedang,
    simSpeed: 1,
  });
  const [telemetry, setTelemetry] = useState<SimTelemetry>(INITIAL_TELEMETRY);

  // Sync game state to body[data-state] for clean state machine inspection
  useEffect(() => {
    document.body.dataset.state =
      screen === 'title' ? 'title' : isPaused ? 'paused' : 'playing';
  }, [screen, isPaused]);

  const handleStartApp = useCallback(() => {
    setScreen('playing');
    setIsPaused(false);
  }, []);

  // Keyboard shortcuts: Enter/Space on title starts app; P toggles pause; R resets; M toggles mute
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.target instanceof HTMLInputElement || ev.target instanceof HTMLTextAreaElement) return;

      if (screen === 'title') {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          handleStartApp();
        }
        return;
      }

      if (ev.key === 'p' || ev.key === 'P') {
        ev.preventDefault();
        setIsPaused((prev) => !prev);
      } else if (ev.key === 'm' || ev.key === 'M') {
        ev.preventDefault();
        setMuted((prev) => {
          const next = !prev;
          simRef.current?.setMuted(next);
          return next;
        });
      } else if (ev.key === 'r' || ev.key === 'R') {
        ev.preventDefault();
        setIsPaused(false);
        simRef.current?.resetSimulation();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screen, handleStartApp]);

  const handleStartTsunami = () => {
    setIsPaused(false);
    setActiveTool('select');
    if (openDrawer === 'editor' || openDrawer === 'settings') setOpenDrawer('none');
    simRef.current?.startTsunami(params);
  };

  const handleTogglePause = () => {
    setIsPaused((prev) => !prev);
  };

  const handleReset = () => {
    setIsPaused(false);
    simRef.current?.resetSimulation();
  };

  const handleToggleDrawer = (target: OpenDrawer) => {
    setOpenDrawer((prev) => {
      const next = prev === target ? 'none' : target;
      if (next !== 'editor') {
        setActiveTool('select');
      }
      return next;
    });
  };

  const handleToggleMute = () => {
    setMuted((prev) => {
      const next = !prev;
      simRef.current?.setMuted(next);
      return next;
    });
  };

  const phaseAccent =
    telemetry.phase === 'impact' || telemetry.phase === 'flooding'
      ? 'text-red-300'
      : telemetry.phase === 'approaching' || telemetry.phase === 'drawback'
        ? 'text-amber-300'
        : 'text-cyan-300';

  return (
    <div className="relative flex flex-col w-full h-[100dvh] bg-[#0b1926] overflow-hidden">
      {/* Compact Top Bar (Playing Mode Only — keeps 80%+ canvas clear!) */}
      {screen === 'playing' && (
        <header className="relative z-20 flex items-center justify-between gap-2 px-3 md:px-4 h-12 shrink-0 bg-[#0a1824] border-b border-sky-200/15 safe-pt">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="font-display text-lg md:text-xl font-extrabold tracking-tight text-white whitespace-nowrap shrink-0">
              TSUNAMI SIMULATOR 2D
            </span>
            <span className={`hidden sm:inline text-xs font-medium whitespace-nowrap ${phaseAccent}`}>
              · {PHASE_LABELS[telemetry.phase]}
            </span>
          </div>

          {/* Compact unboxed real-time readout on top bar */}
          <div className="hidden lg:flex items-center gap-4 text-xs text-slate-300 font-mono tabular-nums whitespace-nowrap">
            <span>
              Gel: <strong className="text-cyan-300">{telemetry.waveHeightM.toFixed(1)}m</strong>
            </span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span>
              Kec: <strong className="text-cyan-300">{Math.round(telemetry.waveSpeedMs)}m/s</strong>
            </span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span>
              Genangan: <strong className="text-sky-200">{telemetry.floodDepthM.toFixed(1)}m</strong>
            </span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span>
              Rusak:{' '}
              <strong className={telemetry.damagedBuildings > 0 ? 'text-amber-300' : 'text-emerald-300'}>
                {telemetry.damagedBuildings}/{telemetry.totalBuildings}
              </strong>
            </span>
          </div>

          {/* Right compact utility icon buttons */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => handleToggleDrawer('telemetry')}
              aria-label="Data Simulasi"
              title="Data Simulasi"
              className={`min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg transition-colors cursor-pointer ${
                openDrawer === 'telemetry'
                  ? 'bg-cyan-500 text-slate-950'
                  : 'text-slate-200 hover:bg-white/10'
              }`}
            >
              <BarChart3 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={muted ? 'Nyalakan Suara' : 'Bisukan Suara'}
              title={muted ? 'Nyalakan Suara' : 'Bisukan Suara'}
              className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-slate-200 hover:bg-white/10 transition-colors cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          </div>
        </header>
      )}

      {/* Main Simulation Stage (~80-86% of viewport!) */}
      <main className="relative flex-1 min-h-0 w-full overflow-hidden">
        <SimulationViewport
          ref={simRef}
          isTitle={screen === 'title'}
          isPaused={isPaused}
          simSpeed={params.simSpeed}
          activeTool={activeTool}
          onSelectEntity={setSelectedEntity}
          onTelemetry={setTelemetry}
          onWaveActiveChange={setWaveRunning}
          onAutoSelectTool={() => setActiveTool('select')}
        />

        {/* Compact Mobile Live Strip inside top edge (does not obscure coastal town) */}
        {screen === 'playing' && (
          <div className="lg:hidden absolute top-2 left-2 right-2 z-10 flex items-center justify-between gap-2 pointer-events-none">
            <div className="flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[#0a1824]/85 text-[11px] font-mono tabular-nums text-slate-100 border border-sky-200/15">
              <span className={`font-sans font-semibold ${phaseAccent}`}>
                {PHASE_LABELS[telemetry.phase]}
              </span>
              <span aria-hidden="true" className="text-slate-500">·</span>
              <span>{telemetry.waveHeightM.toFixed(1)}m</span>
              <span aria-hidden="true" className="text-slate-500">·</span>
              <span>{telemetry.damagedBuildings} rusak</span>
            </div>

            {selectedEntity && openDrawer !== 'editor' && (
              <button
                type="button"
                onClick={() => simRef.current?.deleteSelected()}
                aria-label={`Hapus ${selectedEntity.label}`}
                className="pointer-events-auto min-h-[34px] px-2.5 rounded-lg bg-red-600/90 text-white text-xs font-semibold flex items-center gap-1 shadow-md cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Hapus</span>
              </button>
            )}
          </div>
        )}

        {/* Compact Camera Zoom Controls (bottom-left over dark seabed bedrock — never covers town or drawers) */}
        {screen === 'playing' && (
          <div className="absolute left-2.5 bottom-3 z-10 flex flex-row md:flex-col gap-1">
            <button
              type="button"
              onClick={() => simRef.current?.zoomBy(1.22)}
              aria-label="Perbesar Kamera"
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg bg-[#0a1824]/90 hover:bg-[#13293d] text-white border border-sky-200/20 shadow cursor-pointer"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => simRef.current?.zoomBy(0.82)}
              aria-label="Perkecil Kamera"
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg bg-[#0a1824]/90 hover:bg-[#13293d] text-white border border-sky-200/20 shadow cursor-pointer"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => simRef.current?.fitCamera()}
              aria-label="Pas Layar"
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg bg-[#0a1824]/90 hover:bg-[#13293d] text-white border border-sky-200/20 shadow cursor-pointer"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Collapsible Drawers (mobile bottom sheet / desktop floating side panel) */}
        {screen === 'playing' && openDrawer !== 'none' && (
          <div className="absolute inset-x-0 bottom-0 md:inset-x-auto md:right-3 md:bottom-3 z-20 flex justify-end pointer-events-auto">
            {openDrawer === 'settings' && (
              <SimControlsPanel
                params={params}
                onChangeParams={setParams}
                onClose={() => setOpenDrawer('none')}
                waveRunning={waveRunning}
              />
            )}
            {openDrawer === 'editor' && (
              <EditorPalette
                activeTool={activeTool}
                onSelectTool={setActiveTool}
                selectedLabel={selectedEntity?.label ?? null}
                onDeleteSelected={() => simRef.current?.deleteSelected()}
                onRestoreDefault={() => simRef.current?.restoreDefaultTown()}
                onClose={() => {
                  setOpenDrawer('none');
                  setActiveTool('select');
                }}
              />
            )}
            {openDrawer === 'telemetry' && (
              <TelemetryPanel
                telemetry={telemetry}
                onClose={() => setOpenDrawer('none')}
              />
            )}
          </div>
        )}

        {/* Title Screen Overlay */}
        {screen === 'title' && <TitleOverlay onStart={handleStartApp} />}
      </main>

      {/* Minimalist Bottom Control Dock (Playing Mode Only — big touch-friendly targets) */}
      {screen === 'playing' && (
        <footer className="relative z-20 shrink-0 bg-[#0a1824] border-t border-sky-200/15 px-2.5 md:px-4 py-2 safe-pb">
          <div className="flex items-center justify-between gap-2 max-w-5xl mx-auto">
            {/* Primary Tsunami Launch Action */}
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                handleStartTsunami();
              }}
              className="flex-1 md:flex-none min-h-[46px] px-4 md:px-6 rounded-xl bg-cyan-500 hover:bg-cyan-400 active:scale-[0.98] text-slate-950 font-display text-base md:text-lg font-extrabold tracking-wide flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              <Waves className="w-5 h-5 shrink-0" />
              <span>MULAI TSUNAMI</span>
            </button>

            {/* Secondary Playback Controls */}
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  handleTogglePause();
                }}
                aria-label={isPaused ? 'Lanjutkan Simulasi' : 'Pause Simulasi'}
                className={`min-h-[46px] min-w-[46px] md:px-3.5 rounded-xl font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  isPaused
                    ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                    : 'bg-white/10 text-white hover:bg-white/15'
                }`}
              >
                {isPaused ? <Play className="w-4 h-4 fill-current" /> : <Pause className="w-4 h-4" />}
                <span className="hidden md:inline">{isPaused ? 'LANJUTKAN' : 'PAUSE'}</span>
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  handleReset();
                }}
                aria-label="Reset Simulasi"
                className="min-h-[46px] min-w-[46px] md:px-3.5 rounded-xl bg-white/10 hover:bg-white/15 text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-4 h-4" />
                <span className="hidden md:inline">RESET</span>
              </button>

              <button
                type="button"
                onClick={() => handleToggleDrawer('settings')}
                aria-label="Pengaturan Gelombang"
                aria-expanded={openDrawer === 'settings'}
                className={`min-h-[46px] min-w-[46px] md:px-3.5 rounded-xl font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  openDrawer === 'settings'
                    ? 'bg-sky-400 text-slate-950'
                    : 'bg-white/10 text-white hover:bg-white/15'
                }`}
              >
                <SlidersHorizontal className="w-4 h-4" />
                <span className="hidden sm:inline">Atur</span>
              </button>

              <button
                type="button"
                onClick={() => handleToggleDrawer('editor')}
                aria-label="Editor Lingkungan"
                aria-expanded={openDrawer === 'editor'}
                className={`min-h-[46px] min-w-[46px] md:px-3.5 rounded-xl font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  openDrawer === 'editor'
                    ? 'bg-sky-400 text-slate-950'
                    : 'bg-white/10 text-white hover:bg-white/15'
                }`}
              >
                <Wrench className="w-4 h-4" />
                <span className="hidden sm:inline">Editor</span>
              </button>
            </div>
          </div>
        </footer>
      )}
    </div>
  );
}
