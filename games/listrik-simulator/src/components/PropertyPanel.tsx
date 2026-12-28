import { Copy, RotateCw, Trash2, X } from 'lucide-react';
import {
  CircuitComponent,
  ComponentRuntime,
  IEC_WIRE_COLORS,
  MultimeterMode,
  WaveformType,
  Wire,
} from '../sim/types';
import {
  AC_SOURCE_TYPES,
  CAP_TYPES,
  getCatalogEntry,
  IND_TYPES,
  LAMP_TYPES,
  MOTOR_TYPES,
  RESISTOR_TYPES,
  SOURCE_TYPES,
  SWITCH_TYPES,
} from '../sim/catalog';
import {
  AC_FREQ_PRESETS,
  AC_VOLTAGE_PRESETS,
  CAPACITOR_PRESETS,
  formatCapacitance,
  formatCurrent,
  formatInductance,
  formatPower,
  formatResistance,
  formatVoltage,
  getResistorColorBands,
  INDUCTOR_PRESETS,
  RESISTOR_PRESETS,
} from '../sim/units';

interface PropertyPanelProps {
  component?: CircuitComponent | null;
  wire?: Wire | null;
  runtime?: ComponentRuntime;
  onUpdateParam: (id: string, patch: Partial<CircuitComponent['params']>) => void;
  onRotate: (id: string) => void;
  onDuplicate: (id: string) => void;
  onDeleteComp: (id: string) => void;
  onUpdateWire: (id: string, patch: Partial<Wire>) => void;
  onDeleteWire: (id: string) => void;
  onClose: () => void;
}

export function PropertyPanel({
  component,
  wire,
  runtime,
  onUpdateParam,
  onRotate,
  onDuplicate,
  onDeleteComp,
  onUpdateWire,
  onDeleteWire,
  onClose,
}: PropertyPanelProps) {
  if (!component && !wire) return null;

  if (wire) {
    return (
      <aside
        aria-label="Properti Kabel"
        className="fixed right-2 left-2 bottom-[60px] z-35 bg-slate-900/95 backdrop-blur-md border border-slate-700 rounded-xl shadow-2xl p-3 text-slate-100 md:left-auto md:right-3 md:top-14 md:bottom-auto md:w-[270px]"
      >
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800">
          <div className="text-xs font-semibold">Kabel Terpilih</div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup properti kabel"
            className="w-7 h-7 rounded flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-2.5 space-y-3">
          <div>
            <div className="text-[11px] text-slate-400 mb-1.5">Warna Standar IEC</div>
            <div className="grid grid-cols-3 gap-1.5">
              {IEC_WIRE_COLORS.map((wc) => (
                <button
                  key={wc.id}
                  type="button"
                  title={wc.label}
                  onClick={() =>
                    onUpdateWire(wire.id, {
                      color: wc.hex,
                      isPE: 'isPE' in wc ? Boolean(wc.isPE) : false,
                    })
                  }
                  className={`h-8 rounded-md border flex items-center gap-1.5 px-1.5 text-[10px] cursor-pointer ${
                    wire.color === wc.hex
                      ? 'border-sky-400 bg-slate-800 text-white'
                      : 'border-slate-700 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <span
                    className="w-3 h-3 rounded-full shrink-0 border border-white/25"
                    style={{ background: wc.hex }}
                  />
                  <span className="truncate">{wc.group}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onUpdateWire(wire.id, { style: 'orthogonal' })}
              className={`flex-1 h-8 rounded-md text-xs font-medium cursor-pointer ${
                wire.style === 'orthogonal' ? 'bg-sky-600 text-white' : 'bg-slate-800 text-slate-300'
              }`}
            >
              Siku 90°
            </button>
            <button
              type="button"
              onClick={() => onUpdateWire(wire.id, { style: 'straight' })}
              className={`flex-1 h-8 rounded-md text-xs font-medium cursor-pointer ${
                wire.style === 'straight' ? 'bg-sky-600 text-white' : 'bg-slate-800 text-slate-300'
              }`}
            >
              Lurus
            </button>
          </div>

          <button
            type="button"
            onClick={() => onDeleteWire(wire.id)}
            className="w-full h-8 rounded-md bg-rose-600/20 hover:bg-rose-600/35 border border-rose-500/40 text-rose-300 text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Hapus Kabel</span>
          </button>
        </div>
      </aside>
    );
  }

  const c = component!;
  const entry = getCatalogEntry(c.type);
  const p = c.params;
  const setP = (patch: Partial<CircuitComponent['params']>) => onUpdateParam(c.id, patch);

  const isSource = SOURCE_TYPES.has(c.type);
  const isAC = AC_SOURCE_TYPES.has(c.type);
  const isRes = RESISTOR_TYPES.has(c.type) || c.type === 'potentiometer';
  const isCap = CAP_TYPES.has(c.type);
  const isInd = IND_TYPES.has(c.type);
  const isLamp = LAMP_TYPES.has(c.type);
  const isSwitch = SWITCH_TYPES.has(c.type) || c.type === 'dpst' || c.type === 'mcb' || c.type === 'rcd';
  const isMotor = MOTOR_TYPES.has(c.type);

  return (
    <aside
      aria-label={`Properti ${c.label}`}
      className="fixed right-2 left-2 bottom-[60px] z-35 bg-slate-900/96 backdrop-blur-md border border-slate-700 rounded-xl shadow-2xl text-slate-100 max-h-[50vh] flex flex-col md:left-auto md:right-3 md:top-14 md:bottom-auto md:w-[290px] md:max-h-[calc(100vh-130px)]"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2 px-3 py-2.5 border-b border-slate-800 shrink-0">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-white truncate">
            {c.label} · {entry.name}
          </div>
          {entry.iecCode && (
            <div className="text-[10px] text-slate-400 font-mono mt-0.5">{entry.iecCode}</div>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup panel properti"
          className="w-7 h-7 rounded flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Live electrical telemetry */}
      {runtime && (
        <div className="grid grid-cols-3 gap-1 px-3 py-2 bg-slate-950/60 border-b border-slate-800 font-mono tabular-nums shrink-0">
          <div>
            <div className="text-[9px] text-slate-400">Tegangan</div>
            <div className="text-[11px] font-semibold text-sky-300">{formatVoltage(runtime.voltage)}</div>
          </div>
          <div>
            <div className="text-[9px] text-slate-400">Arus</div>
            <div className="text-[11px] font-semibold text-amber-300">{formatCurrent(runtime.current)}</div>
          </div>
          <div>
            <div className="text-[9px] text-slate-400">Daya</div>
            <div className="text-[11px] font-semibold text-emerald-300">{formatPower(runtime.power)}</div>
          </div>
        </div>
      )}

      {/* Parameters */}
      <div className="p-3 space-y-3 overflow-y-auto lab-scroll text-xs">
        {/* Source Voltage & AC controls */}
        {isSource && c.type !== 'generator' && c.type !== 'dynamo' && (
          <>
            <div className="flex items-center justify-between">
              <span className="text-slate-300">Status Sumber</span>
              <button
                type="button"
                onClick={() => setP({ enabled: p.enabled === false ? true : false })}
                className={`px-3 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                  p.enabled !== false ? 'bg-emerald-600 text-white' : 'bg-slate-700 text-slate-300'
                }`}
              >
                {p.enabled !== false ? 'AKTIF' : 'NONAKTIF'}
              </button>
            </div>
            <div>
              <div className="flex justify-between text-[11px] mb-1">
                <span className="text-slate-300">{isAC ? 'Tegangan RMS (V)' : 'Tegangan DC (V)'}</span>
                <span className="font-mono text-sky-300">{p.voltage ?? 9} V</span>
              </div>
              <input
                type="range"
                min={isAC ? 1 : 0}
                max={isAC ? 240 : 48}
                step={0.5}
                value={p.voltage ?? 9}
                onChange={(e) => setP({ voltage: Number(e.target.value) })}
                className="w-full accent-sky-500"
              />
              {isAC && (
                <>
                  <div className="text-[10px] font-mono text-slate-400 mt-1">
                    Vpeak = {((p.voltage ?? 12) * Math.SQRT2).toFixed(1)} V
                  </div>
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {AC_VOLTAGE_PRESETS.map((v) => (
                      <PresetBtn key={v} active={p.voltage === v} onClick={() => setP({ voltage: v })}>
                        {v}V
                      </PresetBtn>
                    ))}
                  </div>
                </>
              )}
            </div>
          </>
        )}

        {isAC && (
          <>
            <div>
              <div className="flex justify-between text-[11px] mb-1">
                <span className="text-slate-300">Frekuensi</span>
                <span className="font-mono text-sky-300">{p.frequency ?? 50} Hz</span>
              </div>
              <div className="flex flex-wrap gap-1">
                {AC_FREQ_PRESETS.map((f) => (
                  <PresetBtn key={f} active={p.frequency === f} onClick={() => setP({ frequency: f })}>
                    {f}Hz
                  </PresetBtn>
                ))}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-300 mb-1">Bentuk Gelombang</div>
              <div className="grid grid-cols-3 gap-1">
                {(['sine', 'square', 'triangle'] as WaveformType[]).map((wf) => (
                  <PresetBtn key={wf} active={(p.waveform ?? 'sine') === wf} onClick={() => setP({ waveform: wf })}>
                    {wf === 'sine' ? 'Sinus' : wf === 'square' ? 'Kotak' : 'Segitiga'}
                  </PresetBtn>
                ))}
              </div>
            </div>
            <div>
              <div className="flex justify-between text-[11px] mb-1">
                <span className="text-slate-300">Fase (°)</span>
                <span className="font-mono text-sky-300">{p.phaseDeg ?? 0}°</span>
              </div>
              <input
                type="range"
                min={-180}
                max={180}
                step={15}
                value={p.phaseDeg ?? 0}
                onChange={(e) => setP({ phaseDeg: Number(e.target.value) })}
                className="w-full accent-sky-500"
              />
            </div>
          </>
        )}

        {/* Solar / LDR / Photodiode light */}
        {(c.type === 'solar_panel' || c.type === 'ldr' || c.type === 'photodiode') && (
          <div>
            <div className="flex justify-between text-[11px] mb-1">
              <span className="text-slate-300">Intensitas Cahaya</span>
              <span className="font-mono text-amber-300">{Math.round(p.lightIntensity ?? 60)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={p.lightIntensity ?? 60}
              onChange={(e) => setP({ lightIntensity: Number(e.target.value) })}
              className="w-full accent-amber-500"
            />
          </div>
        )}

        {/* Thermistor / Thermal switch temperature */}
        {(c.type === 'thermistor' || c.type === 'thermal_switch') && (
          <div>
            <div className="flex justify-between text-[11px] mb-1">
              <span className="text-slate-300">Temperatur</span>
              <span className="font-mono text-amber-300">{Math.round(p.temperature ?? 25)}°C</span>
            </div>
            <input
              type="range"
              min={0}
              max={120}
              step={1}
              value={p.temperature ?? 25}
              onChange={(e) => setP({ temperature: Number(e.target.value) })}
              className="w-full accent-amber-500"
            />
          </div>
        )}

        {/* Resistor value + color bands */}
        {isRes && (
          <div>
            <div className="flex justify-between text-[11px] mb-1">
              <span className="text-slate-300">Resistansi</span>
              <span className="font-mono text-sky-300">{formatResistance(p.resistance ?? 1000)}</span>
            </div>
            {/* Live resistor color band bar */}
            <div className="h-5 rounded bg-amber-100 border border-amber-700/40 flex items-center justify-center gap-2 mb-2 px-4">
              {getResistorColorBands(p.resistance ?? 1000).map((col, idx) => (
                <span key={idx} className="w-2.5 h-full block" style={{ backgroundColor: col }} />
              ))}
            </div>
            <input
              type="number"
              min={1}
              max={10000000}
              value={p.resistance ?? 1000}
              onChange={(e) => setP({ resistance: Math.max(1, Number(e.target.value) || 1) })}
              className="w-full h-8 px-2.5 rounded bg-slate-800 border border-slate-700 text-xs font-mono text-white mb-1.5"
            />
            <div className="flex flex-wrap gap-1">
              {RESISTOR_PRESETS.map((r) => (
                <PresetBtn key={r} active={p.resistance === r} onClick={() => setP({ resistance: r })}>
                  {formatResistance(r).replace(' Ω', 'Ω').replace(' ', '')}
                </PresetBtn>
              ))}
            </div>
          </div>
        )}

        {/* Potentiometer / Var slider */}
        {(c.type === 'potentiometer' || c.type === 'var_resistor' || c.type === 'cap_variable' || c.type === 'var_inductor') && (
          <div>
            <div className="flex justify-between text-[11px] mb-1">
              <span className="text-slate-300">Posisi Wiper</span>
              <span className="font-mono text-sky-300">{Math.round((p.wiper ?? 0.5) * 100)}%</span>
            </div>
            <input
              type="range"
              min={0.05}
              max={0.95}
              step={0.05}
              value={p.wiper ?? 0.5}
              onChange={(e) => setP({ wiper: Number(e.target.value) })}
              className="w-full accent-sky-500"
            />
          </div>
        )}

        {/* Capacitor */}
        {isCap && (
          <div>
            <div className="flex justify-between text-[11px] mb-1">
              <span className="text-slate-300">Kapasitansi</span>
              <span className="font-mono text-sky-300">{formatCapacitance(p.capacitance ?? 100e-6)}</span>
            </div>
            <div className="flex flex-wrap gap-1">
              {CAPACITOR_PRESETS.map((cap) => (
                <PresetBtn key={cap} active={p.capacitance === cap} onClick={() => setP({ capacitance: cap })}>
                  {formatCapacitance(cap).replace(' ', '')}
                </PresetBtn>
              ))}
            </div>
            {runtime?.capCharge !== undefined && (
              <div className="text-[10px] font-mono text-slate-400 mt-1.5">
                Q = {(runtime.capCharge * 1000).toFixed(3)} mC · E = {(runtime.energy * 1000).toFixed(2)} mJ
              </div>
            )}
          </div>
        )}

        {/* Inductor */}
        {isInd && (
          <div>
            <div className="flex justify-between text-[11px] mb-1">
              <span className="text-slate-300">Induktansi</span>
              <span className="font-mono text-sky-300">{formatInductance(p.inductance ?? 0.1)}</span>
            </div>
            <div className="flex flex-wrap gap-1">
              {INDUCTOR_PRESETS.map((ind) => (
                <PresetBtn key={ind} active={p.inductance === ind} onClick={() => setP({ inductance: ind })}>
                  {formatInductance(ind).replace(' ', '')}
                </PresetBtn>
              ))}
            </div>
          </div>
        )}

        {/* Transformer turns */}
        {c.type === 'transformer' && (
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] text-slate-400">Lilitan Primer (Np)</label>
              <input
                type="number"
                min={1}
                value={p.primaryTurns ?? 220}
                onChange={(e) => setP({ primaryTurns: Math.max(1, Number(e.target.value) || 1) })}
                className="w-full h-8 px-2 mt-0.5 rounded bg-slate-800 border border-slate-700 font-mono text-xs"
              />
            </div>
            <div>
              <label className="text-[10px] text-slate-400">Lilitan Sekunder (Ns)</label>
              <input
                type="number"
                min={1}
                value={p.secondaryTurns ?? 12}
                onChange={(e) => setP({ secondaryTurns: Math.max(1, Number(e.target.value) || 1) })}
                className="w-full h-8 px-2 mt-0.5 rounded bg-slate-800 border border-slate-700 font-mono text-xs"
              />
            </div>
          </div>
        )}

        {/* LED color */}
        {c.type === 'led' && (
          <div>
            <div className="text-[11px] text-slate-300 mb-1">Warna LED</div>
            <div className="flex gap-1.5">
              {['#ef4444', '#22c55e', '#3b82f6', '#eab308', '#f8fafc'].map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => setP({ ledColor: col })}
                  className={`w-7 h-7 rounded-full border-2 cursor-pointer ${
                    p.ledColor === col ? 'border-white scale-110' : 'border-slate-600'
                  }`}
                  style={{ backgroundColor: col }}
                />
              ))}
            </div>
          </div>
        )}

        {/* Lamp resistance / rated voltage */}
        {isLamp && (
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] text-slate-400">Tegangan Rating (V)</label>
              <input
                type="number"
                min={1}
                value={p.ratedVoltage ?? 9}
                onChange={(e) => setP({ ratedVoltage: Math.max(1, Number(e.target.value) || 1) })}
                className="w-full h-8 px-2 mt-0.5 rounded bg-slate-800 border border-slate-700 font-mono text-xs"
              />
            </div>
            <div>
              <label className="text-[10px] text-slate-400">Resistansi (Ω)</label>
              <input
                type="number"
                min={1}
                value={p.resistance ?? 18}
                onChange={(e) => setP({ resistance: Math.max(1, Number(e.target.value) || 1) })}
                className="w-full h-8 px-2 mt-0.5 rounded bg-slate-800 border border-slate-700 font-mono text-xs"
              />
            </div>
          </div>
        )}

        {/* Switches & Logic source toggles */}
        {isSwitch && (
          <button
            type="button"
            onClick={() => setP({ closed: !(p.closed ?? false), tripped: false })}
            className={`w-full h-9 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
              p.closed ? 'bg-emerald-600 text-white' : 'bg-slate-700 text-slate-200'
            }`}
          >
            {p.closed ? 'Saklar TERTUTUP (ON)' : 'Saklar TERBUKA (OFF)'}
          </button>
        )}

        {(c.type === 'spdt' || c.type === 'dpdt') && (
          <button
            type="button"
            onClick={() => setP({ position: (p.position ?? 0) === 0 ? 1 : 0 })}
            className="w-full h-9 rounded-md bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold cursor-pointer"
          >
            Ubah Posisi → {(p.position ?? 0) === 0 ? 'Jalur 2' : 'Jalur 1'}
          </button>
        )}

        {(c.type === 'fuse' || c.type === 'fuse_box') && (
          <div className="space-y-1.5">
            <div className="flex justify-between text-[11px]">
              <span className="text-slate-300">Rating Sekring (A)</span>
              <span className="font-mono text-sky-300">{p.fuseRating ?? 1} A</span>
            </div>
            <input
              type="range"
              min={0.5}
              max={20}
              step={0.5}
              value={p.fuseRating ?? 1}
              onChange={(e) => setP({ fuseRating: Number(e.target.value), blown: false })}
              className="w-full accent-sky-500"
            />
          </div>
        )}

        {c.type === 'logic_source' && (
          <button
            type="button"
            onClick={() => setP({ logicState: (p.logicState ?? 0) === 1 ? 0 : 1 })}
            className={`w-full h-9 rounded-md text-xs font-semibold cursor-pointer ${
              (p.logicState ?? 0) === 1 ? 'bg-emerald-600 text-white' : 'bg-slate-700 text-slate-200'
            }`}
          >
            Logic Output: {(p.logicState ?? 0) === 1 ? 'HIGH (1 · 5V)' : 'LOW (0 · 0V)'}
          </button>
        )}

        {/* Motors & Generators */}
        {isMotor && (
          <div>
            <div className="flex justify-between text-[11px] mb-1">
              <span className="text-slate-300">Beban Mekanis</span>
              <span className="font-mono text-sky-300">{Math.round(p.mechanicalLoad ?? 20)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={p.mechanicalLoad ?? 20}
              onChange={(e) => setP({ mechanicalLoad: Number(e.target.value) })}
              className="w-full accent-sky-500"
            />
            {runtime?.rpm !== undefined && (
              <div className="text-[10px] font-mono text-slate-400 mt-1">
                Kecepatan: {Math.round(runtime.rpm)} RPM · Torsi: {(runtime.torque ?? 0).toFixed(3)} Nm
              </div>
            )}
          </div>
        )}

        {(c.type === 'generator' || c.type === 'dynamo') && (
          <div>
            <div className="flex justify-between text-[11px] mb-1">
              <span className="text-slate-300">Putaran Poros (RPM)</span>
              <span className="font-mono text-emerald-300">{Math.round(p.driveRpm ?? 600)} RPM</span>
            </div>
            <input
              type="range"
              min={0}
              max={3000}
              step={100}
              value={p.driveRpm ?? 600}
              onChange={(e) => setP({ driveRpm: Number(e.target.value) })}
              className="w-full accent-emerald-500"
            />
          </div>
        )}

        {/* Multimeter Mode */}
        {c.type === 'multimeter' && (
          <div>
            <div className="text-[11px] text-slate-300 mb-1">Mode Multimeter</div>
            <div className="grid grid-cols-4 gap-1">
              {(['V', 'I', 'R', 'CONT'] as MultimeterMode[]).map((m) => (
                <PresetBtn
                  key={m}
                  active={(p.meterMode ?? 'V') === m}
                  onClick={() => setP({ meterMode: m })}
                >
                  {m}
                </PresetBtn>
              ))}
            </div>
          </div>
        )}

        {/* Actions */}
        <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-slate-800">
          <button
            type="button"
            onClick={() => onRotate(c.id)}
            className="h-8 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] flex items-center justify-center gap-1 cursor-pointer"
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span>Putar</span>
          </button>
          <button
            type="button"
            onClick={() => onDuplicate(c.id)}
            className="h-8 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] flex items-center justify-center gap-1 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>Salin</span>
          </button>
          <button
            type="button"
            onClick={() => onDeleteComp(c.id)}
            className="h-8 rounded-md bg-rose-600/20 hover:bg-rose-600/35 border border-rose-500/30 text-rose-300 text-[11px] flex items-center justify-center gap-1 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Hapus</span>
          </button>
        </div>
      </div>
    </aside>
  );
}

function PresetBtn({
  active,
  onClick,
  children,
}: {
  active?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`px-2 py-1 rounded text-[10px] font-mono transition-colors cursor-pointer ${
        active
          ? 'bg-sky-600 text-white'
          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
      }`}
    >
      {children}
    </button>
  );
}
