export type ComponentCategory =
  | 'sources'
  | 'resistors'
  | 'semiconductors'
  | 'reactive'
  | 'switches'
  | 'motors'
  | 'meters'
  | 'installation'
  | 'ac_components'
  | 'digital';

export type ComponentType =
  // A. Sumber Listrik DC & AC
  | 'battery_1_5v'
  | 'battery_3v'
  | 'battery_9v'
  | 'battery_12v'
  | 'battery_24v'
  | 'battery_48v'
  | 'battery_pack'
  | 'dc_supply'
  | 'dc_adj_supply'
  | 'solar_panel'
  | 'ac_source'
  | 'ground'
  // B. Resistor dan Beban
  | 'resistor'
  | 'var_resistor'
  | 'potentiometer'
  | 'ldr'
  | 'thermistor'
  | 'resistor_network'
  | 'lamp_incandescent'
  | 'lamp_led'
  | 'lamp_neon'
  | 'lamp_indicator'
  | 'buzzer'
  | 'heater'
  | 'load_resistor'
  | 'fan_load'
  | 'bell'
  // C. Komponen Semikonduktor
  | 'diode'
  | 'led'
  | 'zener'
  | 'schottky'
  | 'photodiode'
  | 'bridge_rectifier'
  | 'bjt_npn'
  | 'bjt_pnp'
  | 'mosfet_n'
  | 'mosfet_p'
  | 'scr'
  | 'triac'
  // D. Kapasitor dan Induktor
  | 'cap_ceramic'
  | 'cap_electrolytic'
  | 'cap_film'
  | 'cap_variable'
  | 'supercap'
  | 'inductor'
  | 'coil'
  | 'transformer'
  | 'var_inductor'
  // E. Saklar dan Pengendali
  | 'spst'
  | 'spdt'
  | 'dpst'
  | 'dpdt'
  | 'push_no'
  | 'push_nc'
  | 'toggle_switch'
  | 'relay'
  | 'fuse'
  | 'mcb'
  | 'thermal_switch'
  | 'limit_switch'
  // F. Motor dan Generator
  | 'dc_motor'
  | 'ac_motor'
  | 'generator'
  | 'dynamo'
  | 'fan_motor'
  | 'stepper_motor'
  // G. Alat Ukur
  | 'voltmeter'
  | 'ammeter'
  | 'ohmmeter'
  | 'multimeter'
  | 'wattmeter'
  | 'freq_meter'
  // H. Komponen Instalasi
  | 'ac_outlet'
  | 'ac_plug'
  | 'lamp_holder'
  | 'wall_switch'
  | 'junction_box'
  | 'terminal_block'
  | 'pe_ground'
  | 'fuse_box'
  | 'rcd'
  | 'house_lamp'
  // I. Komponen AC
  | 'ac_supply_220v'
  | 'ac_supply_110v'
  | 'ac_supply_12v'
  | 'ac_supply_24v'
  | 'ac_cap'
  // J. Komponen Digital
  | 'logic_source'
  | 'logic_clock'
  | 'logic_probe'
  | 'gate_and'
  | 'gate_or'
  | 'gate_not'
  | 'gate_nand'
  | 'gate_nor'
  | 'gate_xor'
  // Junction node helper
  | 'junction';

export type WaveformType = 'sine' | 'square' | 'triangle';
export type WireStyle = 'orthogonal' | 'straight';
export type ViewMode = 'schematic' | 'component';
export type FlowMode = 'conventional' | 'electron';
export type ToolMode = 'select' | 'wire' | 'probe_a' | 'probe_b' | 'delete';
export type MultimeterMode = 'V' | 'I' | 'R' | 'CONT';
export type LabMode =
  | 'free'
  | 'guided'
  | 'challenge'
  | 'troubleshooting'
  | 'ac_dc'
  | 'electronics';

export interface TerminalDef {
  id: string;
  label: string;
  x: number; // local offset in grid pixels (relative to center)
  y: number;
  polarity?: '+' | '-' | 'L' | 'N' | 'PE' | 'A' | 'K' | 'B' | 'C' | 'E' | 'G' | 'D' | 'S' | 'P1' | 'P2' | 'S1' | 'S2' | 'COM' | 'NO' | 'NC';
}

export interface ComponentParams {
  // Sources DC
  voltage?: number; // V (DC) or Vrms (AC)
  internalResistance?: number; // Ohm
  enabled?: boolean;
  capacityAh?: number;
  lightIntensity?: number; // 0..100 for Solar / LDR / Photodiode
  temperature?: number; // °C for Thermistor / Thermal switch
  // Sources AC
  frequency?: number; // Hz
  waveform?: WaveformType;
  phaseDeg?: number; // degrees
  dcOffset?: number; // V
  // Resistors / Loads
  resistance?: number; // Ohm
  wiper?: number; // 0..1 for potentiometer / var resistor / var inductor / var cap
  powerRating?: number; // W
  ratedVoltage?: number; // V
  ratedCurrent?: number; // A
  // Capacitors / Inductors
  capacitance?: number; // Farad
  voltageRating?: number; // V
  esr?: number; // Ohm
  inductance?: number; // Henry
  // Transformer
  primaryTurns?: number;
  secondaryTurns?: number;
  efficiency?: number; // 0..1
  // Semiconductors
  forwardVoltage?: number; // V
  zenerVoltage?: number; // V
  beta?: number; // BJT hFE
  vth?: number; // MOSFET Vgs(th)
  ledColor?: string;
  // Switches / Protection
  closed?: boolean; // SPST, Push, Toggle, Wall switch
  position?: 0 | 1; // SPDT, DPDT throw
  coilVoltage?: number; // Relay rated coil V
  coilResistance?: number; // Relay coil R
  fuseRating?: number; // A
  tripCurrent?: number; // MCB / RCD threshold
  tripThreshold?: number; // Thermal switch °C
  // Motors / Generators
  mechanicalLoad?: number; // 0..100%
  driveRpm?: number; // Generator/dynamo RPM
  kv?: number; // motor/gen constant
  stepAngle?: number; // Stepper motor step
  // Meters
  meterMode?: MultimeterMode;
  // Digital
  logicState?: 0 | 1;
  // Dynamic runtime flags persisted in sim or reset
  blown?: boolean;
  tripped?: boolean;
}

export interface CircuitComponent {
  id: string;
  type: ComponentType;
  label: string; // e.g., R1, C1, D1, SW1, M1
  x: number; // world px (snapped to grid)
  y: number;
  rotation: number; // 0, 90, 180, 270
  params: ComponentParams;
}

export interface Point {
  x: number;
  y: number;
}

export interface Wire {
  id: string;
  fromCompId: string;
  fromTermId: string;
  toCompId: string;
  toTermId: string;
  color: string;
  style: WireStyle;
  waypoints?: Point[];
  isPE?: boolean;
}

export interface CircuitData {
  id: string;
  name: string;
  components: CircuitComponent[];
  wires: Wire[];
  settings?: Partial<SimSettings>;
  updatedAt?: number;
}

export interface SimSettings {
  gridSize: number;
  snapToGrid: boolean;
  viewMode: ViewMode;
  flowMode: FlowMode;
  wireStyle: WireStyle;
  wireColor: string;
  simSpeed: number; // 0.1..5
  showLabels: boolean;
  showValues: boolean;
  showNodeVoltages: boolean;
  showPolarity: boolean;
  installationMode: boolean;
}

export interface ComponentRuntime {
  nodeVoltages: Record<string, number>; // terminalId -> V
  voltage: number; // across main terminals (V)
  current: number; // through main branch (A)
  power: number; // W
  energy: number; // J
  // Reactive / dynamic states
  capVoltage?: number;
  capCharge?: number; // Coulombs
  indCurrent?: number; // A
  // Thermal / fault states
  temperature?: number; // °C
  overloadTime?: number; // s
  blown?: boolean;
  tripped?: boolean;
  // Mechanical / visual states
  brightness?: number; // 0..1.5
  rpm?: number;
  torque?: number;
  angle?: number; // rad (rotor rotation)
  coilEnergized?: boolean; // relay
  contactClosed?: boolean; // relay/mcb/fuse
  // AC / phase tracking
  vRms?: number;
  iRms?: number;
  frequency?: number;
  powerFactor?: number;
  // Digital
  logicOut?: 0 | 1;
  // Meter reading formatted
  meterValue?: number;
  meterUnit?: string;
  meterWarning?: string;
  // Flags
  reverseBiased?: boolean;
  overvoltage?: boolean;
  overcurrent?: boolean;
  overheating?: boolean;
  conducting?: boolean;
  // Secondary values (e.g. transformer)
  secondaryVoltage?: number;
  secondaryCurrent?: number;
}

export interface ValidationIssue {
  id: string;
  severity: 'error' | 'warning' | 'info';
  code:
    | 'OPEN_CIRCUIT'
    | 'SHORT_CIRCUIT'
    | 'REVERSE_LED'
    | 'REVERSE_CAP'
    | 'OVERCURRENT'
    | 'OVERVOLTAGE'
    | 'OVERHEATING'
    | 'FUSE_BLOWN'
    | 'MCB_TRIPPED'
    | 'RCD_TRIPPED'
    | 'AC_DC_MISMATCH'
    | 'FLOATING_NODE'
    | 'HIGH_VOLTAGE_AC'
    | 'OHMMETER_LIVE'
    | 'SOLVER_SINGULAR'
    | 'GROUND_FAULT';
  title: string;
  message: string;
  componentId?: string;
  wireId?: string;
}

export interface WireRuntime {
  current: number; // A (positive from from -> to)
  voltage: number; // V
  shortCircuit?: boolean;
  openCircuit?: boolean;
  fault?: boolean;
  active?: boolean;
  isPE?: boolean;
}

export interface WaveformSample {
  t: number;
  chA: number;
  chB: number;
  totalCurrent: number;
  totalPower: number;
  capVoltage: number;
  motorRpm: number;
}

export interface SimSnapshot {
  time: number;
  running: boolean;
  nodeVoltages: Record<number, number>;
  termToNode: Record<string, number>; // "compId:termId" -> nodeId
  components: Record<string, ComponentRuntime>;
  wires: Record<string, WireRuntime>;
  issues: ValidationIssue[];
  totalPower: number;
  totalCurrent: number;
  totalEnergy: number;
  hasAC: boolean;
  dominantFrequency: number;
  powerFactor: number;
  history: WaveformSample[];
  solverError?: string;
  lastStepOk: boolean;
}

export interface CatalogEntry {
  type: ComponentType;
  category: ComponentCategory;
  name: string;
  shortName: string;
  prefix: string; // e.g., R, C, D, Q, L, M, SW, F, V
  description: string;
  width: number; // visual bbox
  height: number;
  terminals: TerminalDef[];
  defaultParams: ComponentParams;
  isAC?: boolean;
  isHighVoltage?: boolean;
  iecCode?: string;
}

export interface CircuitExample {
  id: string;
  title: string;
  category: 'Dasar DC' | 'Seri & Paralel' | 'Kapasitor & Induktor' | 'Semikonduktor' | 'AC & Instalasi' | 'Motor & Kontrol';
  difficulty: 'Pemula' | 'Menengah' | 'Lanjut';
  summary: string;
  explanation: string;
  formulas: string[];
  circuit: CircuitData;
}

export interface ProbeState {
  compId: string | null;
  termId: string | null;
}

export interface ScopeSettings {
  timeScaleMs: number; // ms per division
  voltScaleA: number; // V per division
  voltScaleB: number; // V per division
  couplingA: 'DC' | 'AC';
  couplingB: 'DC' | 'AC';
  triggerLevel: number;
  paused: boolean;
  showChA: boolean;
  showChB: boolean;
}

export const IEC_WIRE_COLORS = [
  { id: 'dc_pos', label: 'DC+ (Merah)', hex: '#dc2626', group: 'DC' },
  { id: 'dc_neg', label: 'DC- (Hitam)', hex: '#0f172a', group: 'DC' },
  { id: 'ac_l', label: 'L / Fase (Cokelat)', hex: '#92400e', group: 'AC' },
  { id: 'ac_n', label: 'N / Netral (Biru)', hex: '#2563eb', group: 'AC' },
  { id: 'ac_pe', label: 'PE / Ground (Hijau-Kuning)', hex: '#16a34a', group: 'AC', isPE: true },
  { id: 'sig_amber', label: 'Sinyal (Oranye)', hex: '#d97706', group: 'Eksperimen' },
  { id: 'sig_teal', label: 'Sinyal (Teal)', hex: '#0d9488', group: 'Eksperimen' },
  { id: 'sig_purple', label: 'Sinyal (Ungu)', hex: '#7c3aed', group: 'Eksperimen' },
  { id: 'sig_slate', label: 'Sinyal (Abu)', hex: '#475569', group: 'Eksperimen' },
] as const;

export const DEFAULT_SETTINGS: SimSettings = {
  gridSize: 20,
  snapToGrid: true,
  viewMode: 'schematic',
  flowMode: 'conventional',
  wireStyle: 'orthogonal',
  wireColor: '#dc2626',
  simSpeed: 1,
  showLabels: true,
  showValues: true,
  showNodeVoltages: false,
  showPolarity: true,
  installationMode: false,
};
