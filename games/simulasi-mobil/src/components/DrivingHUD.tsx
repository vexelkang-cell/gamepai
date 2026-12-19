import { useRef, type PointerEvent as ReactPointerEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Camera,
  Check,
  Lightbulb,
  Pause,
  Power,
  Settings,
  Volume2,
  VolumeX,
  AlertTriangle,
} from 'lucide-react';
import type {
  ButtonScale,
  CameraMode,
  ControlInputs,
  GearMode,
  HudSnapshot,
  SignalMode,
} from '../game/types';

interface DrivingHUDProps {
  snap: HudSnapshot;
  buttonScale: ButtonScale;
  audioEnabled: boolean;
  onSetTouch: (field: keyof ControlInputs, value: number | boolean) => void;
  onToggleEngine: () => void;
  onSetGear: (gear: GearMode) => void;
  onToggleHandbrake: () => void;
  onSetSignal: (mode: SignalMode) => void;
  onToggleHeadlights: () => void;
  onCycleCamera: () => void;
  onToggleAudio: () => void;
  onOpenLessons: () => void;
  onOpenSettings: () => void;
  onPause: () => void;
  onHornPulse: (down: boolean) => void;
}

const SCALE_STYLES: Record<ButtonScale, { steer: string; pedal: string; horn: string }> = {
  small: {
    steer: 'w-14 h-14 sm:w-16 sm:h-16',
    pedal: 'w-14 h-20 sm:w-16 sm:h-24',
    horn: 'w-11 h-11',
  },
  medium: {
    steer: 'w-16 h-16 sm:w-20 sm:h-20',
    pedal: 'w-16 h-24 sm:w-20 sm:h-28',
    horn: 'w-12 h-12',
  },
  large: {
    steer: 'w-20 h-20 sm:w-24 sm:h-24',
    pedal: 'w-20 h-28 sm:w-24 sm:h-32',
    horn: 'w-14 h-14',
  },
};

function HoldButton({
  className,
  ariaLabel,
  onPress,
  onRelease,
  children,
}: {
  className: string;
  ariaLabel: string;
  onPress: () => void;
  onRelease: () => void;
  children: React.ReactNode;
}) {
  const activeRef = useRef(false);

  const down = (e: ReactPointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture failures
    }
    activeRef.current = true;
    onPress();
  };

  const up = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (!activeRef.current) return;
    activeRef.current = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore release failures
    }
    onRelease();
  };

  return (
    <button
      type="button"
      aria-label={ariaLabel}
      tabIndex={-1}
      onPointerDown={down}
      onPointerUp={up}
      onPointerCancel={up}
      onContextMenu={(e) => e.preventDefault()}
      className={`touch-control select-none cursor-pointer transition-transform active:scale-95 flex flex-col items-center justify-center ${className}`}
    >
      {children}
    </button>
  );
}

const CAMERA_LABEL: Record<CameraMode, string> = {
  cockpit: 'Kabin',
  dashboard: 'Dasbor',
  rear: 'Belakang',
  exterior: 'Luar',
};

export function DrivingHUD({
  snap,
  buttonScale,
  audioEnabled,
  onSetTouch,
  onToggleEngine,
  onSetGear,
  onToggleHandbrake,
  onSetSignal,
  onToggleHeadlights,
  onCycleCamera,
  onToggleAudio,
  onOpenLessons,
  onOpenSettings,
  onPause,
  onHornPulse,
}: DrivingHUDProps) {
  const sizes = SCALE_STYLES[buttonScale];
  const leftLit = (snap.signal === 'left' || snap.signal === 'hazard') && snap.blinkOn;
  const rightLit = (snap.signal === 'right' || snap.signal === 'hazard') && snap.blinkOn;
  const rpmPct = Math.min(100, Math.round((snap.rpm / 6200) * 100));
  const overspeed = snap.speedKmh > snap.speedLimitKmh + 5;

  const toneStyle =
    snap.instructorTone === 'alert'
      ? 'bg-red-950/88 border-red-500/60 text-red-100'
      : snap.instructorTone === 'warn'
        ? 'bg-amber-950/88 border-amber-500/60 text-amber-100'
        : snap.instructorTone === 'good'
          ? 'bg-emerald-950/86 border-emerald-500/50 text-emerald-100'
          : 'bg-slate-950/76 border-slate-500/35 text-slate-100';

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between">
      {/* TOP BAR: Compact speedometer, transmission, indicators & quick menu */}
      <div className="safe-top safe-x flex flex-col gap-1.5">
        <div className="flex items-start justify-between gap-1.5 sm:gap-2">
          {/* Speedometer + Gear Cluster */}
          <div className="pointer-events-auto flex items-center gap-2 sm:gap-2.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-slate-950/80 border border-slate-500/35 shrink-0">
            <div className="flex flex-col leading-none">
              <div className="flex items-baseline gap-0.5 sm:gap-1">
                <span
                  data-testid="hud-speed"
                  className={`font-display text-xl sm:text-3xl font-bold font-mono-num ${
                    overspeed ? 'text-red-400' : 'text-amber-400'
                  }`}
                >
                  {snap.speedKmh}
                </span>
                <span className="text-[9px] sm:text-[10px] font-semibold text-slate-300">km/j</span>
              </div>
              <div className="w-12 sm:w-16 h-1 bg-slate-800 rounded-full overflow-hidden mt-1">
                <div
                  className={`h-full transition-all duration-100 ${
                    rpmPct > 80 ? 'bg-red-500' : 'bg-sky-400'
                  }`}
                  style={{ width: `${rpmPct}%` }}
                />
              </div>
            </div>

            <div className="h-7 sm:h-8 w-px bg-slate-700/80" />

            {/* Live Gear Display */}
            <div className="flex flex-col items-center leading-none">
              <span
                data-testid="hud-gear"
                className={`font-display text-lg sm:text-xl font-bold ${
                  snap.gear === 'R'
                    ? 'text-orange-400'
                    : snap.gear === 'P'
                      ? 'text-red-400'
                      : snap.gear === 'D'
                        ? 'text-emerald-400'
                        : 'text-slate-200'
                }`}
              >
                {snap.gear}
              </span>
              <span className="text-[9px] text-slate-400 mt-0.5 font-mono-num whitespace-nowrap">
                Maks {snap.speedLimitKmh}
              </span>
            </div>

            <div className="h-8 w-px bg-slate-700/80 hidden sm:block" />

            {/* Fuel & Lights readout */}
            <div className="hidden sm:flex flex-col gap-1 leading-none text-[10px] text-slate-300 font-mono-num whitespace-nowrap">
              <span>BBM {snap.fuel}%</span>
              <span>{snap.engineOn ? 'Mesin ON' : 'Mesin OFF'}</span>
            </div>

            {/* Blinkers indicator */}
            <div className="hidden xs:flex sm:flex items-center gap-0.5 ml-0.5">
              <ArrowLeft
                className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${leftLit ? 'text-emerald-400' : 'text-slate-600'}`}
                aria-hidden="true"
              />
              <ArrowRight
                className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${rightLit ? 'text-emerald-400' : 'text-slate-600'}`}
                aria-hidden="true"
              />
            </div>
          </div>

          {/* Right Quick Actions (compact square buttons) */}
          <div className="pointer-events-auto flex items-center gap-1 sm:gap-1.5 shrink-0">
            <button
              type="button"
              tabIndex={-1}
              aria-label="Pilih Latihan"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenLessons();
              }}
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-slate-950/80 hover:bg-slate-800/90 border border-slate-500/35 text-slate-100 flex items-center justify-center cursor-pointer"
            >
              <BookOpen className="w-4 h-4" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label={`Ganti kamera: ${CAMERA_LABEL[snap.cameraMode]}`}
              onClick={(e) => {
                e.currentTarget.blur();
                onCycleCamera();
              }}
              className="w-9 h-9 sm:w-auto sm:h-10 sm:px-2.5 rounded-lg bg-slate-950/80 hover:bg-slate-800/90 border border-slate-500/35 text-slate-100 flex items-center justify-center gap-1 text-[11px] font-medium cursor-pointer whitespace-nowrap"
            >
              <Camera className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{CAMERA_LABEL[snap.cameraMode]}</span>
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label={audioEnabled ? 'Matikan suara' : 'Nyalakan suara'}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleAudio();
              }}
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-slate-950/80 hover:bg-slate-800/90 border border-slate-500/35 text-slate-100 flex items-center justify-center cursor-pointer"
            >
              {audioEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label="Pengaturan"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenSettings();
              }}
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-slate-950/80 hover:bg-slate-800/90 border border-slate-500/35 text-slate-100 flex items-center justify-center cursor-pointer"
            >
              <Settings className="w-4 h-4" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label="Jeda"
              onClick={(e) => {
                e.currentTarget.blur();
                onPause();
              }}
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-slate-950/80 hover:bg-slate-800/90 border border-slate-500/35 text-slate-100 flex items-center justify-center cursor-pointer"
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Virtual Instructor Banner + Active Lesson Objective */}
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-1.5">
          <div
            className={`max-w-[340px] sm:max-w-md px-2.5 py-1.5 rounded-md border text-[11px] sm:text-xs font-medium leading-snug ${toneStyle}`}
            role="status"
            aria-live="polite"
          >
            {snap.instructorMessage}
            {snap.redLightAhead && (
              <span className="ml-2 font-bold text-red-300">· LAMPU MERAH</span>
            )}
          </div>

          {snap.objectives.length > 0 && (
            <div className="self-start sm:self-end px-2.5 py-1.5 rounded-md bg-slate-950/72 border border-slate-500/30 text-[11px] max-w-[260px]">
              <div className="flex items-center justify-between gap-3 text-amber-400 font-semibold text-[10px] mb-1">
                <span>{snap.lessonTitle}</span>
                {snap.targetDistanceM !== null && (
                  <span className="font-mono-num text-slate-200">{snap.targetDistanceM} m</span>
                )}
              </div>
              <ul className="space-y-0.5">
                {snap.objectives.slice(0, 4).map((obj) => (
                  <li
                    key={obj.id}
                    className={`flex items-center gap-1.5 ${
                      obj.done ? 'text-emerald-400 line-through opacity-80' : 'text-slate-100'
                    }`}
                  >
                    <Check className={`w-3 h-3 shrink-0 ${obj.done ? 'opacity-100' : 'opacity-25'}`} />
                    <span className="truncate">{obj.label}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      {/* REVERSE BACKUP CAMERA GUIDE OVERLAY (Only in R or Rear camera) */}
      {(snap.gear === 'R' || snap.cameraMode === 'rear') && (
        <div className="mx-auto mb-auto mt-6 flex flex-col items-center pointer-events-none">
          <div className="px-3 py-1 rounded bg-slate-950/82 border border-amber-400/50 text-xs font-mono-num flex items-center gap-2">
            <span className="text-amber-300 font-semibold">SENSOR MUNDUR</span>
            <span
              className={
                snap.rearDistanceM < 1.5
                  ? 'text-red-400 font-bold'
                  : snap.rearDistanceM < 3.0
                    ? 'text-amber-300 font-bold'
                    : 'text-emerald-400'
              }
            >
              {snap.rearDistanceM.toFixed(1)} m
            </span>
          </div>
          {snap.cameraMode === 'rear' && (
            <svg
              viewBox="0 0 320 120"
              className="w-[260px] sm:w-[340px] h-auto mt-2 opacity-85"
              aria-hidden="true"
            >
              <line x1="65" y1="115" x2="105" y2="20" stroke="#22c55e" strokeWidth="3" strokeDasharray="8 6" />
              <line x1="255" y1="115" x2="215" y2="20" stroke="#22c55e" strokeWidth="3" strokeDasharray="8 6" />
              <line x1="90" y1="88" x2="230" y2="88" stroke="#f59e0b" strokeWidth="2.5" />
              <line x1="74" y1="110" x2="246" y2="110" stroke="#ef4444" strokeWidth="3" />
            </svg>
          )}
        </div>
      )}

      {/* PARKING ACCURACY LIVE INDICATOR */}
      {snap.parkingPreview && snap.parkingPreview.positionOffsetM < 8 && (
        <div className="mx-auto mb-1 px-3 py-1 rounded bg-slate-950/80 border border-emerald-500/45 text-[11px] font-mono-num text-emerald-200 flex items-center gap-2">
          <span>{snap.parkingPreview.inBay ? 'Dalam Kotak' : 'Mendekati'}</span>
          <span>·</span>
          <span>Sudut {snap.parkingPreview.angleOffsetDeg}°</span>
          <span>·</span>
          <span>Skor {snap.parkingPreview.score}</span>
        </div>
      )}

      {/* BOTTOM CONTROLS: Semi-transparent ergonomic portrait & desktop touch layout */}
      <div className="safe-bottom safe-x flex flex-col gap-1.5">
        {/* Compact Switch Row: Signals, Hazard, Lights, Handbrake, Engine (+ mobile Gear selector) */}
        <div className="pointer-events-auto flex items-center justify-center flex-wrap gap-1 sm:gap-1.5 sm:translate-y-4">
          {/* Gear Shifter on mobile stacked neatly in utility strip */}
          <div className="flex sm:hidden items-center bg-slate-950/80 border border-slate-400/35 rounded-md p-0.5 gap-0.5 mr-1">
            {(['P', 'R', 'N', 'D'] as GearMode[]).map((g) => {
              const active = snap.gear === g;
              return (
                <button
                  key={g}
                  type="button"
                  tabIndex={-1}
                  aria-label={`Transmisi ${g}`}
                  aria-pressed={active}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onSetGear(g);
                  }}
                  className={`w-7 h-7 rounded font-display font-bold text-xs cursor-pointer transition-colors ${
                    active
                      ? g === 'R'
                        ? 'bg-orange-500 text-slate-950'
                        : g === 'P'
                          ? 'bg-red-500 text-white'
                          : g === 'D'
                            ? 'bg-emerald-500 text-slate-950'
                            : 'bg-slate-200 text-slate-950'
                      : 'text-slate-300'
                  }`}
                >
                  {g}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Sein kiri"
            aria-pressed={snap.signal === 'left'}
            onClick={(e) => {
              e.currentTarget.blur();
              onSetSignal(snap.signal === 'left' ? 'off' : 'left');
            }}
            className={`h-8 sm:h-9 px-2 sm:px-2.5 rounded-md border text-[10px] sm:text-[11px] font-semibold flex items-center gap-0.5 cursor-pointer ${
              snap.signal === 'left'
                ? 'bg-emerald-600/85 border-emerald-300 text-white'
                : 'bg-slate-950/72 border-slate-400/35 text-slate-200 hover:bg-slate-800/80'
            }`}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sein</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Lampu hazard"
            aria-pressed={snap.signal === 'hazard'}
            onClick={(e) => {
              e.currentTarget.blur();
              onSetSignal(snap.signal === 'hazard' ? 'off' : 'hazard');
            }}
            className={`h-8 sm:h-9 px-2 sm:px-2.5 rounded-md border text-[10px] sm:text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${
              snap.signal === 'hazard'
                ? 'bg-amber-600/90 border-amber-300 text-white'
                : 'bg-slate-950/72 border-slate-400/35 text-slate-200 hover:bg-slate-800/80'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Hazard</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Sein kanan"
            aria-pressed={snap.signal === 'right'}
            onClick={(e) => {
              e.currentTarget.blur();
              onSetSignal(snap.signal === 'right' ? 'off' : 'right');
            }}
            className={`h-8 sm:h-9 px-2 sm:px-2.5 rounded-md border text-[10px] sm:text-[11px] font-semibold flex items-center gap-0.5 cursor-pointer ${
              snap.signal === 'right'
                ? 'bg-emerald-600/85 border-emerald-300 text-white'
                : 'bg-slate-950/72 border-slate-400/35 text-slate-200 hover:bg-slate-800/80'
            }`}
          >
            <span className="hidden sm:inline">Sein</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Lampu utama"
            aria-pressed={snap.headlights}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleHeadlights();
            }}
            className={`h-8 sm:h-9 px-2 sm:px-2.5 rounded-md border text-[10px] sm:text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${
              snap.headlights
                ? 'bg-sky-600/85 border-sky-300 text-white'
                : 'bg-slate-950/72 border-slate-400/35 text-slate-200 hover:bg-slate-800/80'
            }`}
          >
            <Lightbulb className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Lampu</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label={snap.handbrake ? 'Lepas rem tangan' : 'Aktifkan rem tangan'}
            aria-pressed={snap.handbrake}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleHandbrake();
            }}
            className={`h-8 sm:h-9 px-2 sm:px-2.5 rounded-md border text-[10px] sm:text-[11px] font-bold cursor-pointer whitespace-nowrap ${
              snap.handbrake
                ? 'bg-red-600/90 border-red-300 text-white'
                : 'bg-slate-950/72 border-slate-400/35 text-slate-200 hover:bg-slate-800/80'
            }`}
          >
            P-REM
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label={snap.engineOn ? 'Matikan mesin' : 'Nyalakan mesin'}
            aria-pressed={snap.engineOn}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleEngine();
            }}
            className={`h-8 sm:h-9 px-2 sm:px-2.5 rounded-md border text-[10px] sm:text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap ${
              snap.engineOn
                ? 'bg-emerald-700/85 border-emerald-400 text-white'
                : 'bg-amber-600/90 border-amber-300 text-slate-950'
            }`}
          >
            <Power className="w-3.5 h-3.5" />
            <span>{snap.engineOn ? 'ON' : 'START'}</span>
          </button>
        </div>

        {/* Main Thumb Control Row: Left Steering | Center Desktop Gear | Right Pedals & Horn */}
        <div className="flex items-end justify-between gap-2 pb-1">
          {/* LEFT: Steering Left / Right */}
          <div className="pointer-events-auto flex items-end gap-1.5 sm:gap-2">
            <HoldButton
              ariaLabel="Belok kiri"
              className={`${sizes.steer} rounded-full bg-slate-950/62 border-2 border-slate-300/45 text-slate-100 active:bg-amber-500/75 active:text-slate-950`}
              onPress={() => onSetTouch('steerLeft', 1)}
              onRelease={() => onSetTouch('steerLeft', 0)}
            >
              <ArrowLeft className="w-6 h-6 sm:w-7 sm:h-7" />
              <span className="text-[9px] font-semibold">KIRI</span>
            </HoldButton>
            <HoldButton
              ariaLabel="Belok kanan"
              className={`${sizes.steer} rounded-full bg-slate-950/62 border-2 border-slate-300/45 text-slate-100 active:bg-amber-500/75 active:text-slate-950`}
              onPress={() => onSetTouch('steerRight', 1)}
              onRelease={() => onSetTouch('steerRight', 0)}
            >
              <ArrowRight className="w-6 h-6 sm:w-7 sm:h-7" />
              <span className="text-[9px] font-semibold">KANAN</span>
            </HoldButton>
          </div>

          {/* CENTER: Desktop Gear Shifter (hidden on small mobile since it sits cleanly in row above) */}
          <div className="pointer-events-auto hidden sm:flex items-center bg-slate-950/78 border border-slate-400/35 rounded-lg p-1 gap-0.5 self-end mb-1">
            {(['P', 'R', 'N', 'D'] as GearMode[]).map((g) => {
              const active = snap.gear === g;
              return (
                <button
                  key={g}
                  type="button"
                  tabIndex={-1}
                  aria-label={`Transmisi ${g}`}
                  aria-pressed={active}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onSetGear(g);
                  }}
                  className={`w-10 h-11 rounded-md font-display font-bold text-sm cursor-pointer transition-colors ${
                    active
                      ? g === 'R'
                        ? 'bg-orange-500 text-slate-950'
                        : g === 'P'
                          ? 'bg-red-500 text-white'
                          : g === 'D'
                            ? 'bg-emerald-500 text-slate-950'
                            : 'bg-slate-200 text-slate-950'
                      : 'text-slate-300 hover:bg-slate-800/80'
                  }`}
                >
                  {g}
                </button>
              );
            })}
          </div>

          {/* RIGHT: Horn + Brake + Gas Pedals */}
          <div className="pointer-events-auto flex items-end gap-1.5 sm:gap-2">
            <HoldButton
              ariaLabel="Klakson"
              className={`${sizes.horn} rounded-full bg-slate-950/64 border border-amber-400/50 text-amber-300 active:bg-amber-500 active:text-slate-950 mb-1`}
              onPress={() => onHornPulse(true)}
              onRelease={() => onHornPulse(false)}
            >
              <span className="text-[10px] font-bold">TIN</span>
            </HoldButton>

            <HoldButton
              ariaLabel="Pedal rem"
              className={`${sizes.pedal} rounded-xl bg-red-950/62 border-2 border-red-400/65 text-red-100 active:bg-red-600/85`}
              onPress={() => onSetTouch('brake', 1)}
              onRelease={() => onSetTouch('brake', 0)}
            >
              <span className="font-display font-bold text-xs tracking-wider">REM</span>
            </HoldButton>

            <HoldButton
              ariaLabel={snap.gear === 'R' ? 'Gas mundur' : 'Pedal gas'}
              className={`${sizes.pedal} rounded-xl ${
                snap.gear === 'R'
                  ? 'bg-orange-950/68 border-2 border-orange-400/65 text-orange-100 active:bg-orange-500/85'
                  : 'bg-emerald-950/62 border-2 border-emerald-400/65 text-emerald-100 active:bg-emerald-500/85'
              }`}
              onPress={() => onSetTouch('throttle', 1)}
              onRelease={() => onSetTouch('throttle', 0)}
            >
              <span className="font-display font-bold text-[11px] sm:text-xs tracking-wider">
                {snap.gear === 'R' ? 'MUNDUR' : 'GAS'}
              </span>
            </HoldButton>
          </div>
        </div>
      </div>
    </div>
  );
}
