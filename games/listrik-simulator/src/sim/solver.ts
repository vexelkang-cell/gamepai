import {
  CircuitComponent,
  ComponentRuntime,
  ProbeState,
  SimSnapshot,
  WaveformSample,
  WaveformType,
  Wire,
  WireRuntime,
} from './types';
import {
  AC_SOURCE_TYPES,
  CAP_TYPES,
  DIGITAL_GATE_TYPES,
  getCatalogEntry,
  IND_TYPES,
  LAMP_TYPES,
  MOTOR_TYPES,
  RESISTOR_TYPES,
  SOURCE_TYPES,
  SWITCH_TYPES,
} from './catalog';
import { solveLinearSystem } from './matrix';
import { validateCircuit } from './validation';

const GMIN = 1e-11;
const R_OPEN = 1e9;
const R_CLOSED = 0.02;
const R_AMMETER = 0.01;
const R_VOLTMETER = 1e7;

class UnionFind {
  parent: number[];
  constructor(n: number) {
    this.parent = Array.from({ length: n }, (_, i) => i);
  }
  find(x: number): number {
    while (this.parent[x] !== x) {
      this.parent[x] = this.parent[this.parent[x]];
      x = this.parent[x];
    }
    return x;
  }
  union(a: number, b: number) {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) this.parent[rb] = ra;
  }
}

export function evalWaveform(type: WaveformType, phaseRad: number): number {
  const p = ((phaseRad % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  if (type === 'square') {
    return p < Math.PI ? 1 : -1;
  }
  if (type === 'triangle') {
    const t = p / (2 * Math.PI);
    if (t < 0.25) return t * 4;
    if (t < 0.75) return 2 - t * 4;
    return t * 4 - 4;
  }
  return Math.sin(phaseRad);
}

export function getEffectiveResistance(comp: CircuitComponent): number {
  const p = comp.params;
  const base = Math.max(0.01, p.resistance ?? 100);
  if (comp.type === 'var_resistor') {
    return Math.max(1, base * Math.max(0.01, p.wiper ?? 0.5));
  }
  if (comp.type === 'ldr') {
    // Dark (0%) -> ~100kΩ, Bright (100%) -> ~150Ω
    const light = Math.max(0, Math.min(100, p.lightIntensity ?? 50));
    return Math.round(150 * Math.pow(100000 / 150, 1 - light / 100));
  }
  if (comp.type === 'thermistor') {
    // NTC: higher temp -> lower resistance (Beta = 3950)
    const tC = Math.max(-40, Math.min(150, p.temperature ?? 25));
    const tK = tC + 273.15;
    const t0 = 25 + 273.15;
    return Math.max(5, base * Math.exp(3950 * (1 / tK - 1 / t0)));
  }
  return base;
}

export function getEffectiveCapacitance(comp: CircuitComponent): number {
  const base = Math.max(1e-12, comp.params.capacitance ?? 100e-6);
  if (comp.type === 'cap_variable') {
    return Math.max(1e-12, base * Math.max(0.05, comp.params.wiper ?? 0.5));
  }
  return base;
}

export function getEffectiveInductance(comp: CircuitComponent): number {
  const base = Math.max(1e-9, comp.params.inductance ?? 0.1);
  if (comp.type === 'var_inductor') {
    return Math.max(1e-9, base * Math.max(0.05, comp.params.wiper ?? 0.5));
  }
  return base;
}

export function getSourceInstantVoltage(comp: CircuitComponent, time: number): number {
  const p = comp.params;
  if (p.enabled === false) return 0;

  if (comp.type === 'solar_panel') {
    const light = Math.max(0, Math.min(100, p.lightIntensity ?? 80));
    const vMax = p.voltage ?? 12;
    return vMax * (light / 100) ** 0.7;
  }
  if (comp.type === 'generator' || comp.type === 'dynamo') {
    const rpm = Math.max(0, p.driveRpm ?? 600);
    const kv = p.kv ?? 0.01;
    return rpm * kv;
  }
  if (AC_SOURCE_TYPES.has(comp.type)) {
    const vRms = p.voltage ?? 12;
    const vPeak = vRms * Math.SQRT2;
    const freq = Math.max(0.1, p.frequency ?? 50);
    const phaseRad = ((p.phaseDeg ?? 0) * Math.PI) / 180;
    const offset = p.dcOffset ?? 0;
    const wf = p.waveform ?? 'sine';
    return offset + vPeak * evalWaveform(wf, 2 * Math.PI * freq * time + phaseRad);
  }
  if (comp.type === 'logic_source') {
    return (p.logicState ?? 0) === 1 ? (p.voltage ?? 5) : 0;
  }
  if (comp.type === 'logic_clock') {
    const f = Math.max(0.2, p.frequency ?? 2);
    return Math.floor(time * f * 2) % 2 === 0 ? (p.voltage ?? 5) : 0;
  }
  return p.voltage ?? 9;
}

export interface PersistentSimState {
  time: number;
  capVoltage: Record<string, number>;
  indCurrent: Record<string, number>;
  motorRpm: Record<string, number>;
  motorAngle: Record<string, number>;
  energy: Record<string, number>;
  overloadTime: Record<string, number>;
  blown: Record<string, boolean>;
  tripped: Record<string, boolean>;
  coilEnergized: Record<string, boolean>;
  scrLatched: Record<string, boolean>;
  // RMS running trackers
  vSqAccum: Record<string, number>;
  iSqAccum: Record<string, number>;
  rmsCount: number;
  history: WaveformSample[];
  totalEnergy: number;
  // Previous diode conducting state for faster NR convergence
  diodeStates: Record<string, number>; // 0=off, 1=fwd, -1=zener
}

export function createInitialSimState(): PersistentSimState {
  return {
    time: 0,
    capVoltage: {},
    indCurrent: {},
    motorRpm: {},
    motorAngle: {},
    energy: {},
    overloadTime: {},
    blown: {},
    tripped: {},
    coilEnergized: {},
    scrLatched: {},
    vSqAccum: {},
    iSqAccum: {},
    rmsCount: 0,
    history: [],
    totalEnergy: 0,
    diodeStates: {},
  };
}

export function resetSimState(state: PersistentSimState) {
  state.time = 0;
  state.capVoltage = {};
  state.indCurrent = {};
  state.motorRpm = {};
  state.motorAngle = {};
  state.energy = {};
  state.overloadTime = {};
  state.blown = {};
  state.tripped = {};
  state.coilEnergized = {};
  state.scrLatched = {};
  state.vSqAccum = {};
  state.iSqAccum = {};
  state.rmsCount = 0;
  state.history = [];
  state.totalEnergy = 0;
  state.diodeStates = {};
}

interface NodeGraph {
  termToNode: Record<string, number>; // "compId:termId" -> matrix node index (0..N-1), -1 = GND
  nodeCount: number;
  peNodes: Set<number>;
  floatingNodes: Set<number>;
  wireNode: Record<string, number>;
  gndRoot: number;
}

function buildNodeGraph(components: CircuitComponent[], wires: Wire[]): NodeGraph {
  const termList: string[] = [];
  const termIndex = new Map<string, number>();

  for (const c of components) {
    const entry = getCatalogEntry(c.type);
    for (const t of entry.terminals) {
      const key = `${c.id}:${t.id}`;
      termIndex.set(key, termList.length);
      termList.push(key);
    }
  }

  const uf = new UnionFind(termList.length);

  // Union internal junction boxes (all terminals shorted)
  for (const c of components) {
    if (c.type === 'junction_box') {
      const entry = getCatalogEntry(c.type);
      const firstKey = `${c.id}:${entry.terminals[0].id}`;
      const fi = termIndex.get(firstKey);
      if (fi !== undefined) {
        for (let i = 1; i < entry.terminals.length; i++) {
          const ti = termIndex.get(`${c.id}:${entry.terminals[i].id}`);
          if (ti !== undefined) uf.union(fi, ti);
        }
      }
    } else if (c.type === 'terminal_block') {
      const l1 = termIndex.get(`${c.id}:l1`);
      const l2 = termIndex.get(`${c.id}:l2`);
      const n1 = termIndex.get(`${c.id}:n1`);
      const n2 = termIndex.get(`${c.id}:n2`);
      if (l1 !== undefined && l2 !== undefined) uf.union(l1, l2);
      if (n1 !== undefined && n2 !== undefined) uf.union(n1, n2);
    }
  }

  // Union wired terminals strictly by terminal id (no false crossing connections!)
  for (const w of wires) {
    const a = termIndex.get(`${w.fromCompId}:${w.fromTermId}`);
    const b = termIndex.get(`${w.toCompId}:${w.toTermId}`);
    if (a !== undefined && b !== undefined) {
      uf.union(a, b);
    }
  }

  // Pick ground root
  let gndRoot = -1;
  const explicitGnd = components.find((c) => c.type === 'ground');
  if (explicitGnd) {
    const gi = termIndex.get(`${explicitGnd.id}:g`);
    if (gi !== undefined) gndRoot = uf.find(gi);
  }
  if (gndRoot === -1) {
    const firstSrc = components.find((c) => SOURCE_TYPES.has(c.type));
    if (firstSrc) {
      const ni = termIndex.get(`${firstSrc.id}:n`);
      if (ni !== undefined) gndRoot = uf.find(ni);
    }
  }
  if (gndRoot === -1) {
    const firstPe = components.find((c) => c.type === 'pe_ground');
    if (firstPe) {
      const pi = termIndex.get(`${firstPe.id}:pe`);
      if (pi !== undefined) gndRoot = uf.find(pi);
    }
  }
  if (gndRoot === -1 && termList.length > 0) {
    gndRoot = uf.find(0);
  }

  // Assign contiguous matrix indices (0..nodeCount-1); gndRoot -> -1
  const rootToNode = new Map<number, number>();
  let nodeCount = 0;
  for (let i = 0; i < termList.length; i++) {
    const r = uf.find(i);
    if (r === gndRoot) {
      rootToNode.set(r, -1);
    } else if (!rootToNode.has(r)) {
      rootToNode.set(r, nodeCount++);
    }
  }

  const termToNode: Record<string, number> = {};
  for (const [k, idx] of termIndex.entries()) {
    termToNode[k] = rootToNode.get(uf.find(idx)) ?? -1;
  }

  // Track PE nodes (never treated as Neutral)
  const peNodes = new Set<number>();
  for (const c of components) {
    if (c.type === 'pe_ground') {
      const node = termToNode[`${c.id}:pe`];
      if (node !== undefined) peNodes.add(node);
    }
  }
  for (const w of wires) {
    if (w.isPE) {
      const n = termToNode[`${w.fromCompId}:${w.fromTermId}`];
      if (n !== undefined && n !== -1) peNodes.add(n);
    }
  }

  // Detect floating nodes (only 1 component terminal attached to the wire/node)
  const nodeDegree = new Map<number, number>();
  for (const k of termList) {
    const n = termToNode[k];
    if (n !== -1) nodeDegree.set(n, (nodeDegree.get(n) ?? 0) + 1);
  }
  const floatingNodes = new Set<number>();
  for (const [n, deg] of nodeDegree.entries()) {
    if (deg < 2 && !peNodes.has(n)) floatingNodes.add(n);
  }

  const wireNode: Record<string, number> = {};
  for (const w of wires) {
    wireNode[w.id] = termToNode[`${w.fromCompId}:${w.fromTermId}`] ?? -1;
  }

  return { termToNode, nodeCount, peNodes, floatingNodes, wireNode, gndRoot };
}

function stampConductance(G: number[][], a: number, b: number, g: number) {
  if (!Number.isFinite(g) || g === 0) return;
  if (a >= 0) G[a][a] += g;
  if (b >= 0) G[b][b] += g;
  if (a >= 0 && b >= 0) {
    G[a][b] -= g;
    G[b][a] -= g;
  }
}

/** Stamps current source I flowing FROM a TO b */
function stampCurrentSource(Ivec: number[], a: number, b: number, curr: number) {
  if (!Number.isFinite(curr) || curr === 0) return;
  if (a >= 0) Ivec[a] -= curr;
  if (b >= 0) Ivec[b] += curr;
}

/** Stamps voltage source V (at a relative to b) with series resistance R */
function stampVoltageSource(G: number[][], Ivec: number[], a: number, b: number, v: number, r: number) {
  const rs = Math.max(0.01, r);
  const g = 1 / rs;
  stampConductance(G, a, b, g);
  // Norton current flows FROM b TO a so that when open, V_a - V_b = v
  stampCurrentSource(Ivec, b, a, v * g);
}

/** Stamps piecewise-linear diode between a (anode) and k (cathode) */
function stampDiode(
  G: number[][],
  Ivec: number[],
  a: number,
  k: number,
  vf: number,
  rOn: number,
  state: number,
  vz?: number
) {
  if (state === 1) {
    // Conducting forward: I_ak = (V_ak - vf)/rOn = g*V_ak - g*vf => RHS at a gets +g*vf, k gets -g*vf
    const g = 1 / rOn;
    stampConductance(G, a, k, g);
    stampCurrentSource(Ivec, k, a, vf * g);
  } else if (state === -1 && vz && vz > 0) {
    // Zener breakdown: I_ak = (V_ak + vz)/rZ = g*V_ak + g*vz => RHS at a gets -g*vz, k gets +g*vz
    const rZ = 2;
    const g = 1 / rZ;
    stampConductance(G, a, k, g);
    stampCurrentSource(Ivec, k, a, -vz * g);
  } else {
    stampConductance(G, a, k, 1e-7); // Reverse leakage
  }
}

export interface SolveOptions {
  dt: number; // seconds
  advanceTime: boolean;
  probeA?: ProbeState;
  probeB?: ProbeState;
}

export function stepCircuitSimulation(
  components: CircuitComponent[],
  wires: Wire[],
  state: PersistentSimState,
  opts: SolveOptions
): SimSnapshot {
  const dt = Math.max(1e-5, Math.min(0.05, opts.dt));
  const graph = buildNodeGraph(components, wires);
  const { nodeCount, termToNode } = graph;

  // Check if circuit has any energized source
  let hasAC = false;
  let dominantFrequency = 0;
  let hasLiveSource = false;
  for (const c of components) {
    if (SOURCE_TYPES.has(c.type) && c.params.enabled !== false) {
      const v = c.params.voltage ?? 0;
      if (Math.abs(v) > 0.01 || c.type === 'generator' || c.type === 'dynamo') {
        hasLiveSource = true;
      }
      if (AC_SOURCE_TYPES.has(c.type)) {
        hasAC = true;
        dominantFrequency = Math.max(dominantFrequency, c.params.frequency ?? 50);
      }
    }
    if (c.type === 'logic_source' && (c.params.logicState ?? 0) === 1) hasLiveSource = true;
    if (c.type === 'logic_clock') hasLiveSource = true;
  }

  const getNode = (compId: string, termId: string): number =>
    termToNode[`${compId}:${termId}`] ?? -1;

  // Build matrix solver function for a given instant t
  let voltages = new Array<number>(nodeCount).fill(0);
  let lastOk = true;
  let solverError: string | undefined;

  const isCompClosed = (c: CircuitComponent): boolean => {
    if (c.type === 'fuse' || c.type === 'fuse_box') {
      return !(state.blown[c.id] || c.params.blown);
    }
    if (c.type === 'mcb' || c.type === 'rcd') {
      return Boolean(c.params.closed ?? true) && !(state.tripped[c.id] || c.params.tripped);
    }
    if (c.type === 'thermal_switch') {
      const t = c.params.temperature ?? 25;
      const thr = c.params.tripThreshold ?? 70;
      return Boolean(c.params.closed ?? true) && t < thr;
    }
    if (c.type === 'push_nc') return Boolean(c.params.closed ?? true);
    if (c.type === 'toggle_switch') return Boolean(c.params.closed ?? true);
    return Boolean(c.params.closed ?? false);
  };

  // Nonlinear Newton-Raphson style fixed-point loop
  const maxIter = 12;
  const nextDiodeStates: Record<string, number> = { ...state.diodeStates };
  const transformerVsec: Record<string, number> = {};
  const transformerIsec: Record<string, number> = {};

  const solveAt = (t: number) => {
    for (let iter = 0; iter < maxIter; iter++) {
      const G: number[][] = Array.from({ length: nodeCount }, () =>
        new Array<number>(nodeCount).fill(0)
      );
      const Ivec = new Array<number>(nodeCount).fill(0);

      // Tiny bleed resistor to prevent singular matrix for floating islands
      for (let i = 0; i < nodeCount; i++) G[i][i] += GMIN;

      for (const c of components) {
        if (SOURCE_TYPES.has(c.type)) {
          const a = getNode(c.id, 'p');
          const b = getNode(c.id, 'n');
          const v = getSourceInstantVoltage(c, t);
          let r = c.params.internalResistance ?? 0.2;
          if (c.type === 'solar_panel') {
            const light = Math.max(5, c.params.lightIntensity ?? 80);
            r = Math.max(2, (c.params.internalResistance ?? 4) * (100 / light));
          }
          if (c.params.enabled === false) {
            stampConductance(G, a, b, 1 / R_OPEN);
          } else {
            stampVoltageSource(G, Ivec, a, b, v, r);
          }
        } else if (RESISTOR_TYPES.has(c.type)) {
          const a = getNode(c.id, 'p');
          const b = getNode(c.id, 'n');
          const r = getEffectiveResistance(c);
          stampConductance(G, a, b, 1 / r);
        } else if (c.type === 'potentiometer') {
          const a = getNode(c.id, 'p');
          const b = getNode(c.id, 'n');
          const w = getNode(c.id, 'w');
          const rTot = Math.max(10, c.params.resistance ?? 10000);
          const pos = Math.max(0.01, Math.min(0.99, c.params.wiper ?? 0.5));
          stampConductance(G, a, w, 1 / (rTot * pos));
          stampConductance(G, w, b, 1 / (rTot * (1 - pos)));
        } else if (LAMP_TYPES.has(c.type)) {
          const a = getNode(c.id, 'p');
          const b = getNode(c.id, 'n');
          const isBlown = state.blown[c.id] || c.params.blown;
          if (isBlown) {
            stampConductance(G, a, b, 1 / R_OPEN);
          } else if (c.type === 'lamp_led') {
            const vf = c.params.forwardVoltage ?? 3.0;
            const dState = nextDiodeStates[c.id] ?? 0;
            stampDiode(G, Ivec, a, b, vf, c.params.resistance ?? 20, dState === 1 ? 1 : 0);
          } else {
            const r = Math.max(1, c.params.resistance ?? 18);
            stampConductance(G, a, b, 1 / r);
          }
        } else if (c.type === 'buzzer' || c.type === 'bell') {
          const a = getNode(c.id, 'p');
          const b = getNode(c.id, 'n');
          stampConductance(G, a, b, 1 / Math.max(1, c.params.resistance ?? 60));
        } else if (CAP_TYPES.has(c.type)) {
          const a = getNode(c.id, 'p');
          const b = getNode(c.id, 'n');
          const cap = getEffectiveCapacitance(c);
          const esr = Math.max(0.01, c.params.esr ?? 0.2);
          const vPrev = state.capVoltage[c.id] ?? 0;
          // Backward Euler: Req = esr + dt/C, Ieq = Vprev / Req
          const rEq = esr + dt / cap;
          const gEq = 1 / rEq;
          stampConductance(G, a, b, gEq);
          stampCurrentSource(Ivec, b, a, vPrev * gEq);
        } else if (IND_TYPES.has(c.type)) {
          const a = getNode(c.id, 'p');
          const b = getNode(c.id, 'n');
          const ind = getEffectiveInductance(c);
          const rInt = Math.max(0.05, c.params.internalResistance ?? 1.0);
          const iPrev = state.indCurrent[c.id] ?? 0;
          const rEq = rInt + ind / dt;
          const gEq = 1 / rEq;
          stampConductance(G, a, b, gEq);
          // Companion current flowing from a -> b
          const iEq = ((ind / dt) * gEq) * iPrev;
          stampCurrentSource(Ivec, a, b, iEq);
        } else if (c.type === 'transformer') {
          const p1 = getNode(c.id, 'p1');
          const p2 = getNode(c.id, 'p2');
          const s1 = getNode(c.id, 's1');
          const s2 = getNode(c.id, 's2');
          const np = Math.max(1, c.params.primaryTurns ?? 220);
          const ns = Math.max(1, c.params.secondaryTurns ?? 12);
          const eff = Math.max(0.5, Math.min(1, c.params.efficiency ?? 0.92));
          const ratio = ns / np;
          const rp = Math.max(0.5, c.params.internalResistance ?? 2);
          // Magnetizing load on primary + reflected secondary current
          stampConductance(G, p1, p2, 1 / (rp + 200));
          const vP =
            iter === 0
              ? 0
              : (p1 >= 0 ? voltages[p1] : 0) - (p2 >= 0 ? voltages[p2] : 0);
          const vSec = vP * ratio * eff;
          transformerVsec[c.id] = vSec;
          stampVoltageSource(G, Ivec, s1, s2, vSec, Math.max(0.2, rp * ratio * ratio + 0.5));
          const iSecPrev = transformerIsec[c.id] ?? 0;
          stampCurrentSource(Ivec, p1, p2, iSecPrev * ratio);
        } else if (
          c.type === 'diode' ||
          c.type === 'led' ||
          c.type === 'zener' ||
          c.type === 'schottky' ||
          c.type === 'photodiode'
        ) {
          const a = getNode(c.id, 'p');
          const k = getNode(c.id, 'n');
          const vf =
            c.params.forwardVoltage ??
            (c.type === 'led' ? 2.0 : c.type === 'schottky' ? 0.3 : 0.7);
          const rOn = c.type === 'led' ? 8 : c.type === 'schottky' ? 0.8 : 1.5;
          const vz = c.type === 'zener' ? c.params.zenerVoltage ?? 5.1 : undefined;
          const dState = nextDiodeStates[c.id] ?? 0;
          stampDiode(G, Ivec, a, k, vf, rOn, dState, vz);
          if (c.type === 'photodiode') {
            const light = Math.max(0, Math.min(100, c.params.lightIntensity ?? 0));
            const iPhoto = (light / 100) * 0.005;
            stampCurrentSource(Ivec, k, a, -iPhoto);
          }
        } else if (c.type === 'bridge_rectifier') {
          const ac1 = getNode(c.id, 'ac1');
          const ac2 = getNode(c.id, 'ac2');
          const pos = getNode(c.id, 'pos');
          const neg = getNode(c.id, 'neg');
          const vf = c.params.forwardVoltage ?? 0.7;
          stampDiode(G, Ivec, ac1, pos, vf, 1.2, nextDiodeStates[`${c.id}_d1`] ?? 0);
          stampDiode(G, Ivec, ac2, pos, vf, 1.2, nextDiodeStates[`${c.id}_d2`] ?? 0);
          stampDiode(G, Ivec, neg, ac1, vf, 1.2, nextDiodeStates[`${c.id}_d3`] ?? 0);
          stampDiode(G, Ivec, neg, ac2, vf, 1.2, nextDiodeStates[`${c.id}_d4`] ?? 0);
        } else if (c.type === 'bjt_npn' || c.type === 'bjt_pnp') {
          const b = getNode(c.id, 'b');
          const col = getNode(c.id, 'c');
          const e = getNode(c.id, 'e');
          const vf = c.params.forwardVoltage ?? 0.7;
          const beta = c.params.beta ?? 100;
          const isNpn = c.type === 'bjt_npn';
          const dState = nextDiodeStates[c.id] ?? 0;
          if (isNpn) {
            stampDiode(G, Ivec, b, e, vf, 100, dState);
            if (dState === 1) {
              const vbe = (b >= 0 ? voltages[b] : 0) - (e >= 0 ? voltages[e] : 0);
              const ib = Math.max(0, (vbe - vf) / 100);
              const ic = Math.min(2, beta * ib);
              // Controlled collector-emitter path
              stampConductance(G, col, e, 1 / Math.max(2, 1 / (ic + 0.01)));
              stampCurrentSource(Ivec, col, e, ic * 0.5);
            } else {
              stampConductance(G, col, e, 1e-7);
            }
          } else {
            stampDiode(G, Ivec, e, b, vf, 100, dState);
            if (dState === 1) {
              const veb = (e >= 0 ? voltages[e] : 0) - (b >= 0 ? voltages[b] : 0);
              const ib = Math.max(0, (veb - vf) / 100);
              const ic = Math.min(2, beta * ib);
              stampConductance(G, e, col, 1 / Math.max(2, 1 / (ic + 0.01)));
              stampCurrentSource(Ivec, e, col, ic * 0.5);
            } else {
              stampConductance(G, e, col, 1e-7);
            }
          }
        } else if (c.type === 'mosfet_n' || c.type === 'mosfet_p') {
          const g = getNode(c.id, 'g');
          const d = getNode(c.id, 'd');
          const s = getNode(c.id, 's');
          stampConductance(G, g, s, 1e-7); // Insulated gate
          const vgs =
            iter === 0
              ? 0
              : (g >= 0 ? voltages[g] : 0) - (s >= 0 ? voltages[s] : 0);
          const vth = c.params.vth ?? 2.5;
          const on = c.type === 'mosfet_n' ? vgs >= vth : -vgs >= vth;
          stampConductance(G, d, s, on ? 1 / Math.max(0.1, c.params.resistance ?? 0.2) : 1e-7);
        } else if (c.type === 'scr' || c.type === 'triac') {
          const a = getNode(c.id, 'a');
          const k = getNode(c.id, 'k');
          const g = getNode(c.id, 'g');
          stampConductance(G, g, k, 1 / 1000);
          const vgk = (g >= 0 ? voltages[g] : 0) - (k >= 0 ? voltages[k] : 0);
          const vth = c.params.vth ?? 0.8;
          if (vgk >= vth) state.scrLatched[c.id] = true;
          const latched = Boolean(state.scrLatched[c.id]);
          if (c.type === 'scr') {
            stampDiode(G, Ivec, a, k, c.params.forwardVoltage ?? 1.0, 1.0, latched ? nextDiodeStates[c.id] ?? 0 : 0);
          } else {
            stampConductance(G, a, k, latched ? 1 / 1.5 : 1e-7);
          }
        } else if (SWITCH_TYPES.has(c.type) || c.type === 'fuse' || c.type === 'fuse_box' || c.type === 'mcb') {
          const a = getNode(c.id, 'p');
          const b = getNode(c.id, 'n');
          const closed = isCompClosed(c);
          const r = closed ? Math.max(R_CLOSED, c.params.resistance ?? R_CLOSED) : R_OPEN;
          stampConductance(G, a, b, 1 / r);
        } else if (c.type === 'spdt') {
          const com = getNode(c.id, 'com');
          const no = getNode(c.id, 'no');
          const nc = getNode(c.id, 'nc');
          const pos = c.params.position ?? 0;
          stampConductance(G, com, no, pos === 0 ? 1 / R_CLOSED : 1 / R_OPEN);
          stampConductance(G, com, nc, pos === 1 ? 1 / R_CLOSED : 1 / R_OPEN);
        } else if (c.type === 'dpst') {
          const closed = Boolean(c.params.closed ?? false);
          const r = closed ? R_CLOSED : R_OPEN;
          stampConductance(G, getNode(c.id, 'a1'), getNode(c.id, 'a2'), 1 / r);
          stampConductance(G, getNode(c.id, 'b1'), getNode(c.id, 'b2'), 1 / r);
        } else if (c.type === 'dpdt') {
          const pos = c.params.position ?? 0;
          stampConductance(G, getNode(c.id, 'com1'), getNode(c.id, 'no1'), pos === 0 ? 1 / R_CLOSED : 1 / R_OPEN);
          stampConductance(G, getNode(c.id, 'com1'), getNode(c.id, 'nc1'), pos === 1 ? 1 / R_CLOSED : 1 / R_OPEN);
          stampConductance(G, getNode(c.id, 'com2'), getNode(c.id, 'no2'), pos === 0 ? 1 / R_CLOSED : 1 / R_OPEN);
          stampConductance(G, getNode(c.id, 'com2'), getNode(c.id, 'nc2'), pos === 1 ? 1 / R_CLOSED : 1 / R_OPEN);
        } else if (c.type === 'relay') {
          const c1 = getNode(c.id, 'c1');
          const c2 = getNode(c.id, 'c2');
          const com = getNode(c.id, 'com');
          const no = getNode(c.id, 'no');
          const rCoil = Math.max(10, c.params.coilResistance ?? 100);
          stampConductance(G, c1, c2, 1 / rCoil);
          const energized = Boolean(state.coilEnergized[c.id]);
          stampConductance(G, com, no, energized ? 1 / R_CLOSED : 1 / R_OPEN);
        } else if (c.type === 'rcd') {
          const closed = isCompClosed(c);
          const r = closed ? R_CLOSED : R_OPEN;
          stampConductance(G, getNode(c.id, 'lin'), getNode(c.id, 'lout'), 1 / r);
          stampConductance(G, getNode(c.id, 'nin'), getNode(c.id, 'nout'), 1 / r);
        } else if (MOTOR_TYPES.has(c.type)) {
          const a = getNode(c.id, 'p');
          const b = getNode(c.id, 'n');
          const rArm = Math.max(1, c.params.resistance ?? 8);
          const loadFactor = 1 + (c.params.mechanicalLoad ?? 20) / 100;
          // Back-EMF modeled softly as increased effective resistance proportional to RPM/load
          const rpm = state.motorRpm[c.id] ?? 0;
          const kv = c.params.kv ?? 180;
          const bemf = Math.sign(rpm) * Math.min(Math.abs(c.params.ratedVoltage ?? 12) * 0.65, Math.abs(rpm) / Math.max(10, kv * 1.4));
          stampConductance(G, a, b, 1 / (rArm * (c.type === 'ac_motor' ? 1.2 : 1) * (1 / Math.max(0.6, 1.2 - loadFactor * 0.2))));
          if (c.type !== 'ac_motor' && Math.abs(bemf) > 0.05) {
            stampCurrentSource(Ivec, a, b, bemf / rArm);
          }
        } else if (c.type === 'voltmeter' || c.type === 'freq_meter') {
          stampConductance(G, getNode(c.id, 'p'), getNode(c.id, 'n'), 1 / R_VOLTMETER);
        } else if (c.type === 'ammeter') {
          stampConductance(G, getNode(c.id, 'p'), getNode(c.id, 'n'), 1 / R_AMMETER);
        } else if (c.type === 'ohmmeter') {
          stampConductance(G, getNode(c.id, 'p'), getNode(c.id, 'n'), 1 / R_VOLTMETER);
        } else if (c.type === 'multimeter') {
          const mode = c.params.meterMode ?? 'V';
          const r = mode === 'I' ? R_AMMETER : R_VOLTMETER;
          stampConductance(G, getNode(c.id, 'p'), getNode(c.id, 'n'), 1 / r);
        } else if (c.type === 'wattmeter') {
          stampConductance(G, getNode(c.id, 'in'), getNode(c.id, 'out'), 1 / R_AMMETER);
          stampConductance(G, getNode(c.id, 'in'), getNode(c.id, 'ref'), 1 / R_VOLTMETER);
        } else if (c.type === 'logic_source' || c.type === 'logic_clock') {
          const out = getNode(c.id, 'out');
          const v = getSourceInstantVoltage(c, t);
          stampVoltageSource(G, Ivec, out, -1, v, 50);
        } else if (DIGITAL_GATE_TYPES.has(c.type)) {
          const a = getNode(c.id, 'a');
          const b = getNode(c.id, 'b');
          const out = getNode(c.id, 'out');
          const va = a >= 0 ? voltages[a] : 0;
          const vb = b >= 0 ? voltages[b] : 0;
          const ia = va > 2.5 ? 1 : 0;
          const ib = vb > 2.5 ? 1 : 0;
          let y = 0;
          if (c.type === 'gate_and') y = ia & ib;
          else if (c.type === 'gate_or') y = ia | ib;
          else if (c.type === 'gate_not') y = ia ? 0 : 1;
          else if (c.type === 'gate_nand') y = (ia & ib) ? 0 : 1;
          else if (c.type === 'gate_nor') y = (ia | ib) ? 0 : 1;
          else if (c.type === 'gate_xor') y = ia ^ ib;
          stampConductance(G, a, -1, 1e-6);
          if (c.type !== 'gate_not') stampConductance(G, b, -1, 1e-6);
          stampVoltageSource(G, Ivec, out, -1, y ? 5 : 0, 50);
        } else if (c.type === 'logic_probe') {
          stampConductance(G, getNode(c.id, 'in'), -1, 1e-6);
        }
      }

      const sol = solveLinearSystem(G, Ivec);
      if (!sol) {
        lastOk = false;
        solverError = 'Matriks rangkaian singular atau tidak stabil. Pastikan ada referensi Ground.';
        break;
      }

      // Check nonlinear diode state changes
      let changed = false;
      const getV = (idx: number) => (idx >= 0 ? sol[idx] : 0);

      for (const c of components) {
        const updateDiode = (key: string, a: number, k: number, vf: number, vz?: number) => {
          const vak = getV(a) - getV(k);
          const prev = nextDiodeStates[key] ?? 0;
          let nxt = 0;
          if (vak >= vf - 0.05) nxt = 1;
          else if (vz && -vak >= vz - 0.05) nxt = -1;
          if (nxt !== prev) {
            nextDiodeStates[key] = nxt;
            changed = true;
          }
        };

        if (c.type === 'diode' || c.type === 'led' || c.type === 'zener' || c.type === 'schottky' || c.type === 'photodiode') {
          const vf = c.params.forwardVoltage ?? (c.type === 'led' ? 2.0 : c.type === 'schottky' ? 0.3 : 0.7);
          const vz = c.type === 'zener' ? c.params.zenerVoltage ?? 5.1 : undefined;
          updateDiode(c.id, getNode(c.id, 'p'), getNode(c.id, 'n'), vf, vz);
        } else if (c.type === 'lamp_led') {
          updateDiode(c.id, getNode(c.id, 'p'), getNode(c.id, 'n'), c.params.forwardVoltage ?? 3.0);
        } else if (c.type === 'bridge_rectifier') {
          const vf = c.params.forwardVoltage ?? 0.7;
          updateDiode(`${c.id}_d1`, getNode(c.id, 'ac1'), getNode(c.id, 'pos'), vf);
          updateDiode(`${c.id}_d2`, getNode(c.id, 'ac2'), getNode(c.id, 'pos'), vf);
          updateDiode(`${c.id}_d3`, getNode(c.id, 'neg'), getNode(c.id, 'ac1'), vf);
          updateDiode(`${c.id}_d4`, getNode(c.id, 'neg'), getNode(c.id, 'ac2'), vf);
        } else if (c.type === 'bjt_npn') {
          updateDiode(c.id, getNode(c.id, 'b'), getNode(c.id, 'e'), c.params.forwardVoltage ?? 0.7);
        } else if (c.type === 'bjt_pnp') {
          updateDiode(c.id, getNode(c.id, 'e'), getNode(c.id, 'b'), c.params.forwardVoltage ?? 0.7);
        } else if (c.type === 'scr' && state.scrLatched[c.id]) {
          updateDiode(c.id, getNode(c.id, 'a'), getNode(c.id, 'k'), c.params.forwardVoltage ?? 1.0);
        } else if (c.type === 'transformer') {
          const s1 = getNode(c.id, 's1');
          const s2 = getNode(c.id, 's2');
          const vS = getV(s1) - getV(s2);
          const vTarget = transformerVsec[c.id] ?? 0;
          const rp = Math.max(0.5, c.params.internalResistance ?? 2);
          const ratio = Math.max(1, c.params.secondaryTurns ?? 12) / Math.max(1, c.params.primaryTurns ?? 220);
          const rSec = Math.max(0.2, rp * ratio * ratio + 0.5);
          const iNew = (vTarget - vS) / rSec;
          if (Math.abs(iNew - (transformerIsec[c.id] ?? 0)) > 1e-3) {
            transformerIsec[c.id] = iNew;
            changed = true;
          }
        }
      }

      voltages = sol;
      if (!changed && iter >= 1) break;
    }
  };

  solveAt(state.time);
  state.diodeStates = nextDiodeStates;

  const getV = (nodeIdx: number): number => (nodeIdx >= 0 ? voltages[nodeIdx] ?? 0 : 0);

  // Extract component runtime telemetry & advance dynamic states
  const compRuntime: Record<string, ComponentRuntime> = {};
  let totalPower = 0;
  let totalCurrent = 0;
  let firstCapV = 0;
  let firstMotorRpm = 0;

  if (opts.advanceTime) {
    state.rmsCount += 1;
    if (state.rmsCount > 400) {
      state.rmsCount = 200;
      for (const k of Object.keys(state.vSqAccum)) state.vSqAccum[k] *= 0.5;
      for (const k of Object.keys(state.iSqAccum)) state.iSqAccum[k] *= 0.5;
    }
  }

  // Track branch currents into each node for accurate wire flow visualization
  const compTermCurrents: Record<string, Record<string, number>> = {};

  for (const c of components) {
    const entry = getCatalogEntry(c.type);
    const nv: Record<string, number> = {};
    for (const t of entry.terminals) {
      nv[t.id] = getV(getNode(c.id, t.id));
    }

    let v = 0;
    let i = 0;
    let p = 0;
    const rt: ComponentRuntime = {
      nodeVoltages: nv,
      voltage: 0,
      current: 0,
      power: 0,
      energy: state.energy[c.id] ?? 0,
    };

    const tCurr: Record<string, number> = {};

    if (SOURCE_TYPES.has(c.type)) {
      const vp = nv['p'] ?? 0;
      const vn = nv['n'] ?? 0;
      const vSrc = getSourceInstantVoltage(c, state.time);
      const rInt = Math.max(0.01, c.params.internalResistance ?? 0.2);
      v = vp - vn;
      i = c.params.enabled === false ? 0 : (vSrc - v) / rInt;
      p = v * i;
      tCurr['p'] = i; // exiting + terminal
      tCurr['n'] = -i;
      totalCurrent = Math.max(totalCurrent, Math.abs(i));
      if (p > 0) totalPower += p;
    } else if (RESISTOR_TYPES.has(c.type)) {
      v = (nv['p'] ?? 0) - (nv['n'] ?? 0);
      const r = getEffectiveResistance(c);
      i = v / r;
      p = v * i;
      tCurr['p'] = -i; // entering p
      tCurr['n'] = i;
      if (c.params.powerRating && p > c.params.powerRating * 1.15) {
        rt.overheating = true;
      }
      if (c.type === 'heater') {
        rt.temperature = Math.min(250, 25 + p * 8);
      }
    } else if (c.type === 'potentiometer') {
      const vp = nv['p'] ?? 0;
      const vn = nv['n'] ?? 0;
      const vw = nv['w'] ?? 0;
      const rTot = Math.max(10, c.params.resistance ?? 10000);
      const pos = Math.max(0.01, Math.min(0.99, c.params.wiper ?? 0.5));
      const i1 = (vp - vw) / (rTot * pos);
      const i2 = (vw - vn) / (rTot * (1 - pos));
      v = vp - vn;
      i = (Math.abs(i1) + Math.abs(i2)) / 2;
      p = i1 * (vp - vw) + i2 * (vw - vn);
      tCurr['p'] = -i1;
      tCurr['n'] = i2;
      tCurr['w'] = i1 - i2;
    } else if (LAMP_TYPES.has(c.type)) {
      v = (nv['p'] ?? 0) - (nv['n'] ?? 0);
      const isBlown = Boolean(state.blown[c.id] || c.params.blown);
      if (isBlown) {
        i = 0;
        p = 0;
        rt.blown = true;
        rt.brightness = 0;
      } else if (c.type === 'lamp_led') {
        const vf = c.params.forwardVoltage ?? 3.0;
        if (v >= vf) {
          i = (v - vf) / (c.params.resistance ?? 20);
          rt.conducting = true;
        } else {
          i = 0;
          if (v < -0.5) rt.reverseBiased = true;
        }
        p = Math.max(0, v * i);
        const ratedV = c.params.ratedVoltage ?? 12;
        rt.brightness = Math.min(1.5, Math.abs(v) / ratedV);
      } else {
        const r = Math.max(1, c.params.resistance ?? 18);
        i = v / r;
        p = v * i;
        const ratedV = c.params.ratedVoltage ?? 9;
        const ratio = Math.abs(v) / Math.max(1, ratedV);
        rt.brightness = Math.min(1.5, ratio > 0.08 ? ratio : 0);
        // Overvoltage burnout model
        if (ratio > 2.2 && opts.advanceTime) {
          const ot = (state.overloadTime[c.id] ?? 0) + dt;
          state.overloadTime[c.id] = ot;
          rt.overvoltage = true;
          if (ot > 0.8) {
            state.blown[c.id] = true;
            rt.blown = true;
            rt.brightness = 0;
          }
        }
      }
      tCurr['p'] = -i;
      tCurr['n'] = i;
    } else if (c.type === 'buzzer' || c.type === 'bell') {
      v = (nv['p'] ?? 0) - (nv['n'] ?? 0);
      i = v / Math.max(1, c.params.resistance ?? 60);
      p = v * i;
      rt.conducting = Math.abs(v) > (c.params.ratedVoltage ?? 5) * 0.4;
      tCurr['p'] = -i;
      tCurr['n'] = i;
    } else if (CAP_TYPES.has(c.type)) {
      const cap = getEffectiveCapacitance(c);
      const esr = Math.max(0.01, c.params.esr ?? 0.2);
      const vPrev = state.capVoltage[c.id] ?? 0;
      v = (nv['p'] ?? 0) - (nv['n'] ?? 0);
      const rEq = esr + dt / cap;
      i = (v - vPrev) / rEq;
      const vCapNew = vPrev + (i * dt) / cap;
      if (opts.advanceTime) {
        state.capVoltage[c.id] = Number.isFinite(vCapNew) ? vCapNew : vPrev;
      }
      rt.capVoltage = opts.advanceTime ? vCapNew : vPrev;
      rt.capCharge = cap * (rt.capVoltage ?? 0);
      rt.energy = 0.5 * cap * (rt.capVoltage ?? 0) ** 2;
      p = v * i;
      tCurr['p'] = -i;
      tCurr['n'] = i;
      firstCapV = rt.capVoltage ?? 0;
      if ((c.type === 'cap_electrolytic' || c.type === 'supercap') && v < -0.5) {
        rt.reverseBiased = true;
      }
      if (c.params.voltageRating && Math.abs(v) > c.params.voltageRating * 1.1) {
        rt.overvoltage = true;
      }
    } else if (IND_TYPES.has(c.type)) {
      const ind = getEffectiveInductance(c);
      const rInt = Math.max(0.05, c.params.internalResistance ?? 1.0);
      const iPrev = state.indCurrent[c.id] ?? 0;
      v = (nv['p'] ?? 0) - (nv['n'] ?? 0);
      const rEq = rInt + ind / dt;
      const iNew = (v + (ind / dt) * iPrev) / rEq;
      i = Number.isFinite(iNew) ? iNew : iPrev;
      if (opts.advanceTime) {
        state.indCurrent[c.id] = i;
      }
      rt.indCurrent = i;
      rt.energy = 0.5 * ind * i * i;
      p = v * i;
      tCurr['p'] = -i;
      tCurr['n'] = i;
    } else if (c.type === 'transformer') {
      const vp = (nv['p1'] ?? 0) - (nv['p2'] ?? 0);
      const vs = (nv['s1'] ?? 0) - (nv['s2'] ?? 0);
      const is = transformerIsec[c.id] ?? 0;
      const np = Math.max(1, c.params.primaryTurns ?? 220);
      const ns = Math.max(1, c.params.secondaryTurns ?? 12);
      const ip = vp / ((c.params.internalResistance ?? 2) + 200) + is * (ns / np);
      v = vp;
      i = ip;
      p = vp * ip;
      rt.secondaryVoltage = vs;
      rt.secondaryCurrent = is;
      tCurr['p1'] = -ip;
      tCurr['p2'] = ip;
      tCurr['s1'] = is;
      tCurr['s2'] = -is;
    } else if (
      c.type === 'diode' ||
      c.type === 'led' ||
      c.type === 'zener' ||
      c.type === 'schottky' ||
      c.type === 'photodiode'
    ) {
      v = (nv['p'] ?? 0) - (nv['n'] ?? 0);
      const vf = c.params.forwardVoltage ?? (c.type === 'led' ? 2.0 : c.type === 'schottky' ? 0.3 : 0.7);
      const rOn = c.type === 'led' ? 8 : c.type === 'schottky' ? 0.8 : 1.5;
      const dState = state.diodeStates[c.id] ?? 0;
      if (dState === 1) {
        i = Math.max(0, (v - vf) / rOn);
        rt.conducting = true;
      } else if (dState === -1 && c.type === 'zener') {
        const vz = c.params.zenerVoltage ?? 5.1;
        i = -Math.max(0, (-v - vz) / 2);
        rt.conducting = true;
      } else {
        i = v * 1e-7;
        if (v < -0.5) rt.reverseBiased = true;
      }
      if (c.type === 'led') {
        const ratedI = c.params.ratedCurrent ?? 0.025;
        rt.brightness = i > 0.0005 ? Math.min(1.5, i / (ratedI * 0.8)) : 0;
        if (i > ratedI * 2.5) rt.overcurrent = true;
      }
      p = Math.max(0, v * i);
      tCurr['p'] = -i;
      tCurr['n'] = i;
    } else if (c.type === 'bridge_rectifier') {
      const vac = (nv['ac1'] ?? 0) - (nv['ac2'] ?? 0);
      const vdc = (nv['pos'] ?? 0) - (nv['neg'] ?? 0);
      v = vdc;
      i = (Math.abs(vac) > 1.4 ? (Math.abs(vac) - 1.4 - Math.abs(vdc)) / 2.4 : 0);
      i = Math.max(0, i);
      rt.secondaryVoltage = vac;
      rt.conducting = i > 1e-4;
      p = Math.abs(vdc * i);
      tCurr['pos'] = i;
      tCurr['neg'] = -i;
    } else if (c.type === 'bjt_npn' || c.type === 'bjt_pnp') {
      const isNpn = c.type === 'bjt_npn';
      const vb = nv['b'] ?? 0;
      const vc = nv['c'] ?? 0;
      const ve = nv['e'] ?? 0;
      const vbe = isNpn ? vb - ve : ve - vb;
      const vf = c.params.forwardVoltage ?? 0.7;
      const on = vbe >= vf - 0.05;
      const ib = on ? Math.max(0, (vbe - vf) / 100) : 0;
      const ic = on ? Math.min(2, (c.params.beta ?? 100) * ib) : 0;
      v = vc - ve;
      i = ic;
      p = Math.abs(v * i);
      rt.conducting = on;
      tCurr['b'] = isNpn ? -ib : ib;
      tCurr['c'] = isNpn ? -ic : ic;
      tCurr['e'] = isNpn ? ib + ic : -(ib + ic);
    } else if (c.type === 'mosfet_n' || c.type === 'mosfet_p') {
      const vgs = (nv['g'] ?? 0) - (nv['s'] ?? 0);
      const vds = (nv['d'] ?? 0) - (nv['s'] ?? 0);
      const vth = c.params.vth ?? 2.5;
      const on = c.type === 'mosfet_n' ? vgs >= vth : -vgs >= vth;
      i = on ? vds / Math.max(0.1, c.params.resistance ?? 0.2) : 0;
      v = vds;
      p = Math.abs(v * i);
      rt.conducting = on;
      tCurr['d'] = -i;
      tCurr['s'] = i;
    } else if (c.type === 'scr' || c.type === 'triac') {
      v = (nv['a'] ?? 0) - (nv['k'] ?? 0);
      const latched = Boolean(state.scrLatched[c.id]);
      i = latched ? v / 1.5 : 0;
      p = Math.abs(v * i);
      rt.conducting = latched && Math.abs(i) > 1e-4;
      tCurr['a'] = -i;
      tCurr['k'] = i;
    } else if (SWITCH_TYPES.has(c.type) || c.type === 'fuse' || c.type === 'fuse_box' || c.type === 'mcb') {
      const closed = isCompClosed(c);
      v = (nv['p'] ?? 0) - (nv['n'] ?? 0);
      const r = closed ? Math.max(R_CLOSED, c.params.resistance ?? R_CLOSED) : R_OPEN;
      i = v / r;
      p = v * i;
      rt.contactClosed = closed;
      rt.blown = Boolean(state.blown[c.id] || c.params.blown);
      rt.tripped = Boolean(state.tripped[c.id] || c.params.tripped);
      tCurr['p'] = -i;
      tCurr['n'] = i;

      // Protection fuse & MCB thermal trip model
      if (opts.advanceTime && closed) {
        if (c.type === 'fuse' || c.type === 'fuse_box') {
          const rating = c.params.fuseRating ?? 1.0;
          if (Math.abs(i) > rating) {
            const ot = (state.overloadTime[c.id] ?? 0) + dt * (Math.abs(i) / rating);
            state.overloadTime[c.id] = ot;
            rt.overcurrent = true;
            if (ot > 1.2 || Math.abs(i) > rating * 4) {
              state.blown[c.id] = true;
              rt.blown = true;
              rt.contactClosed = false;
            }
          }
        } else if (c.type === 'mcb') {
          const rating = c.params.tripCurrent ?? 6;
          if (Math.abs(i) > rating) {
            const ot = (state.overloadTime[c.id] ?? 0) + dt * (Math.abs(i) / rating);
            state.overloadTime[c.id] = ot;
            rt.overcurrent = true;
            if (ot > 0.8 || Math.abs(i) > rating * 3) {
              state.tripped[c.id] = true;
              rt.tripped = true;
              rt.contactClosed = false;
            }
          }
        }
      }
    } else if (c.type === 'spdt') {
      const pos = c.params.position ?? 0;
      const target = pos === 0 ? 'no' : 'nc';
      v = (nv['com'] ?? 0) - (nv[target] ?? 0);
      i = v / R_CLOSED;
      rt.contactClosed = true;
      tCurr['com'] = -i;
      tCurr[target] = i;
    } else if (c.type === 'dpst') {
      const closed = Boolean(c.params.closed ?? false);
      const r = closed ? R_CLOSED : R_OPEN;
      const i1 = ((nv['a1'] ?? 0) - (nv['a2'] ?? 0)) / r;
      const i2 = ((nv['b1'] ?? 0) - (nv['b2'] ?? 0)) / r;
      v = (nv['a1'] ?? 0) - (nv['a2'] ?? 0);
      i = i1;
      rt.contactClosed = closed;
      tCurr['a1'] = -i1;
      tCurr['a2'] = i1;
      tCurr['b1'] = -i2;
      tCurr['b2'] = i2;
    } else if (c.type === 'relay') {
      const vCoil = (nv['c1'] ?? 0) - (nv['c2'] ?? 0);
      const rCoil = Math.max(10, c.params.coilResistance ?? 100);
      const iCoil = vCoil / rCoil;
      const iThreshold = ((c.params.coilVoltage ?? 5) / rCoil) * 0.65;
      const energized = Math.abs(iCoil) >= iThreshold;
      state.coilEnergized[c.id] = energized;
      rt.coilEnergized = energized;
      rt.contactClosed = energized;
      v = vCoil;
      i = iCoil;
      const iCont = ((nv['com'] ?? 0) - (nv['no'] ?? 0)) / (energized ? R_CLOSED : R_OPEN);
      p = Math.abs(vCoil * iCoil);
      tCurr['c1'] = -iCoil;
      tCurr['c2'] = iCoil;
      tCurr['com'] = -iCont;
      tCurr['no'] = iCont;
    } else if (c.type === 'rcd') {
      const closed = isCompClosed(c);
      const r = closed ? R_CLOSED : R_OPEN;
      const iL = ((nv['lin'] ?? 0) - (nv['lout'] ?? 0)) / r;
      const iN = ((nv['nin'] ?? 0) - (nv['nout'] ?? 0)) / r;
      const diff = Math.abs(iL + iN); // should be ~0 if balanced (opposite directions)
      rt.contactClosed = closed;
      rt.tripped = Boolean(state.tripped[c.id] || c.params.tripped);
      v = (nv['lin'] ?? 0) - (nv['nin'] ?? 0);
      i = iL;
      tCurr['lin'] = -iL;
      tCurr['lout'] = iL;
      tCurr['nin'] = -iN;
      tCurr['nout'] = iN;
      if (opts.advanceTime && closed && diff > (c.params.tripCurrent ?? 0.03) && Math.abs(iL) > 0.01) {
        // Only trip on real imbalance
        const imbalance = Math.abs(Math.abs(iL) - Math.abs(iN));
        if (imbalance > (c.params.tripCurrent ?? 0.03)) {
          state.tripped[c.id] = true;
          rt.tripped = true;
          rt.contactClosed = false;
        }
      }
    } else if (MOTOR_TYPES.has(c.type)) {
      v = (nv['p'] ?? 0) - (nv['n'] ?? 0);
      const rArm = Math.max(1, c.params.resistance ?? 8);
      i = v / rArm;
      p = Math.abs(v * i);
      const kv = c.params.kv ?? 180;
      const load = Math.max(0, Math.min(100, c.params.mechanicalLoad ?? 20)) / 100;
      const targetRpm =
        Math.abs(v) > 0.4
          ? (c.type === 'ac_motor'
              ? 3000 * ((c.params.frequency ?? 50) / 50) * (1 - 0.08 * load) * Math.min(1, Math.abs(v) / (c.params.ratedVoltage ?? 220))
              : v * kv * (1 - 0.55 * load))
          : 0;
      const prevRpm = state.motorRpm[c.id] ?? 0;
      const alpha = Math.min(1, dt * 6);
      const newRpm = opts.advanceTime ? prevRpm + (targetRpm - prevRpm) * alpha : prevRpm;
      const prevAng = state.motorAngle[c.id] ?? 0;
      const newAng = opts.advanceTime ? prevAng + (newRpm / 60) * 2 * Math.PI * dt : prevAng;
      if (opts.advanceTime) {
        state.motorRpm[c.id] = newRpm;
        state.motorAngle[c.id] = newAng;
      }
      rt.rpm = newRpm;
      rt.angle = newAng;
      rt.torque = Math.abs(i) * 0.08 * (1 + load * 0.5);
      firstMotorRpm = Math.abs(newRpm);
      tCurr['p'] = -i;
      tCurr['n'] = i;
    } else if (c.type === 'voltmeter') {
      v = (nv['p'] ?? 0) - (nv['n'] ?? 0);
      i = v / R_VOLTMETER;
      rt.meterValue = v;
      rt.meterUnit = 'V';
    } else if (c.type === 'ammeter') {
      v = (nv['p'] ?? 0) - (nv['n'] ?? 0);
      i = v / R_AMMETER;
      rt.meterValue = i;
      rt.meterUnit = 'A';
      tCurr['p'] = -i;
      tCurr['n'] = i;
    } else if (c.type === 'ohmmeter') {
      if (hasLiveSource) {
        rt.meterWarning = 'Matikan sumber daya!';
        rt.meterValue = NaN;
        rt.meterUnit = 'Ω';
      } else {
        rt.meterValue = measureEquivalentResistance(components, wires, getNode(c.id, 'p'), getNode(c.id, 'n'));
        rt.meterUnit = 'Ω';
      }
    } else if (c.type === 'multimeter') {
      const mode = c.params.meterMode ?? 'V';
      v = (nv['p'] ?? 0) - (nv['n'] ?? 0);
      if (mode === 'V') {
        rt.meterValue = v;
        rt.meterUnit = 'V';
      } else if (mode === 'I') {
        i = v / R_AMMETER;
        rt.meterValue = i;
        rt.meterUnit = 'A';
        tCurr['p'] = -i;
        tCurr['n'] = i;
      } else {
        if (hasLiveSource) {
          rt.meterWarning = 'Matikan sumber daya!';
          rt.meterValue = NaN;
          rt.meterUnit = mode === 'R' ? 'Ω' : 'CONT';
        } else {
          const rMeas = measureEquivalentResistance(components, wires, getNode(c.id, 'p'), getNode(c.id, 'n'));
          rt.meterValue = rMeas;
          rt.meterUnit = mode === 'R' ? 'Ω' : rMeas < 50 ? 'BEEP' : 'OPEN';
        }
      }
    } else if (c.type === 'wattmeter') {
      const iBranch = ((nv['in'] ?? 0) - (nv['out'] ?? 0)) / R_AMMETER;
      const vLoad = (nv['in'] ?? 0) - (nv['ref'] ?? 0);
      v = vLoad;
      i = iBranch;
      p = vLoad * iBranch;
      rt.meterValue = p;
      rt.meterUnit = 'W';
      tCurr['in'] = -iBranch;
      tCurr['out'] = iBranch;
    } else if (c.type === 'freq_meter') {
      v = (nv['p'] ?? 0) - (nv['n'] ?? 0);
      rt.meterValue = hasAC && Math.abs(v) > 0.1 ? dominantFrequency : 0;
      rt.meterUnit = 'Hz';
    } else if (c.type === 'logic_source' || c.type === 'logic_clock') {
      const out = getSourceInstantVoltage(c, state.time);
      rt.logicOut = out > 2.5 ? 1 : 0;
      v = nv['out'] ?? 0;
    } else if (DIGITAL_GATE_TYPES.has(c.type)) {
      const ia = (nv['a'] ?? 0) > 2.5 ? 1 : 0;
      const ib = (nv['b'] ?? 0) > 2.5 ? 1 : 0;
      let y: 0 | 1 = 0;
      if (c.type === 'gate_and') y = (ia & ib) as 0 | 1;
      else if (c.type === 'gate_or') y = (ia | ib) as 0 | 1;
      else if (c.type === 'gate_not') y = ia ? 0 : 1;
      else if (c.type === 'gate_nand') y = (ia & ib) ? 0 : 1;
      else if (c.type === 'gate_nor') y = (ia | ib) ? 0 : 1;
      else if (c.type === 'gate_xor') y = (ia ^ ib) as 0 | 1;
      rt.logicOut = y;
      v = nv['out'] ?? 0;
    } else if (c.type === 'logic_probe') {
      v = nv['in'] ?? 0;
      rt.logicOut = v > 2.5 ? 1 : 0;
    }

    // Track RMS values
    if (opts.advanceTime) {
      state.vSqAccum[c.id] = (state.vSqAccum[c.id] ?? 0) + v * v;
      state.iSqAccum[c.id] = (state.iSqAccum[c.id] ?? 0) + i * i;
      state.energy[c.id] = (state.energy[c.id] ?? 0) + Math.abs(p) * dt;
    }
    const rmsDiv = Math.max(1, state.rmsCount);
    rt.vRms = Math.sqrt((state.vSqAccum[c.id] ?? v * v) / rmsDiv);
    rt.iRms = Math.sqrt((state.iSqAccum[c.id] ?? i * i) / rmsDiv);
    rt.voltage = v;
    rt.current = i;
    rt.power = p;
    rt.energy = state.energy[c.id] ?? 0;
    rt.frequency = hasAC ? dominantFrequency : 0;

    compRuntime[c.id] = rt;
    compTermCurrents[c.id] = tCurr;
  }

  // Estimate wire currents from endpoint component terminals
  const compById = new Map<string, CircuitComponent>();
  for (const c of components) compById.set(c.id, c);
  const isHighZMeter = (c?: CircuitComponent) =>
    c &&
    (c.type === 'voltmeter' ||
      c.type === 'ohmmeter' ||
      c.type === 'freq_meter' ||
      (c.type === 'multimeter' && (c.params.meterMode ?? 'V') !== 'I'));

  const wireRuntime: Record<string, WireRuntime> = {};
  for (const w of wires) {
    const n = graph.wireNode[w.id] ?? -1;
    const v = getV(n);
    const fromC = compById.get(w.fromCompId);
    const toC = compById.get(w.toCompId);
    const fromCurr = compTermCurrents[w.fromCompId]?.[w.fromTermId];
    const toCurr = compTermCurrents[w.toCompId]?.[w.toTermId];
    let wc = 0;
    // If either end is a high-Z meter/probe or reference ground, the wire carries only that terminal's current (~0A)!
    if (
      isHighZMeter(fromC) ||
      fromC?.type === 'logic_probe' ||
      fromC?.type === 'ground' ||
      fromC?.type === 'pe_ground'
    ) {
      wc = fromCurr ?? 0;
    } else if (
      isHighZMeter(toC) ||
      toC?.type === 'logic_probe' ||
      toC?.type === 'ground' ||
      toC?.type === 'pe_ground'
    ) {
      wc = -(toCurr ?? 0);
    } else if (fromCurr !== undefined && Math.abs(fromCurr) > 1e-9) {
      wc = fromCurr;
    } else if (toCurr !== undefined && Math.abs(toCurr) > 1e-9) {
      wc = -toCurr;
    }
    // Protective earth carries zero normal current unless faulted
    const isShort = Math.abs(wc) > 8 && !w.isPE;
    wireRuntime[w.id] = {
      current: w.isPE && Math.abs(wc) < 0.01 ? 0 : wc,
      voltage: v,
      active: Math.abs(wc) > 1e-4,
      shortCircuit: isShort,
      isPE: Boolean(w.isPE),
    };
  }

  if (opts.advanceTime) {
    state.time += dt;
    state.totalEnergy += totalPower * dt;

    const getProbeV = (probe?: ProbeState): number => {
      if (!probe?.compId || !probe.termId) return 0;
      const n = termToNode[`${probe.compId}:${probe.termId}`];
      return n !== undefined ? getV(n) : 0;
    };

    // Fallback default scope signals if no probes assigned
    let chA = 0;
    let chB = 0;
    if (opts.probeA?.compId) {
      chA = getProbeV(opts.probeA);
    } else {
      const firstSrc = components.find((c) => SOURCE_TYPES.has(c.type));
      if (firstSrc) chA = compRuntime[firstSrc.id]?.voltage ?? 0;
    }
    if (opts.probeB?.compId) {
      chB = getProbeV(opts.probeB);
    } else {
      const firstLoad = components.find(
        (c) => CAP_TYPES.has(c.type) || LAMP_TYPES.has(c.type) || RESISTOR_TYPES.has(c.type)
      );
      if (firstLoad) chB = compRuntime[firstLoad.id]?.voltage ?? 0;
    }

    state.history.push({
      t: state.time,
      chA,
      chB,
      totalCurrent,
      totalPower,
      capVoltage: firstCapV,
      motorRpm: firstMotorRpm,
    });
    if (state.history.length > 260) {
      state.history.splice(0, state.history.length - 260);
    }
  }

  // Approximate power factor for AC circuits
  const hasReactive = components.some((c) => CAP_TYPES.has(c.type) || IND_TYPES.has(c.type) || c.type === 'ac_motor');
  const pf = hasAC ? (hasReactive ? 0.85 : 1.0) : 1.0;

  // Run electrical validation
  const issues = validateCircuit(components, wires, compRuntime, wireRuntime, graph.floatingNodes, hasLiveSource, solverError);

  const nodeVoltMap: Record<number, number> = { [-1]: 0 };
  for (let i = 0; i < nodeCount; i++) nodeVoltMap[i] = voltages[i] ?? 0;

  return {
    time: state.time,
    running: opts.advanceTime,
    nodeVoltages: nodeVoltMap,
    termToNode,
    components: compRuntime,
    wires: wireRuntime,
    issues,
    totalPower,
    totalCurrent,
    totalEnergy: state.totalEnergy,
    hasAC,
    dominantFrequency,
    powerFactor: pf,
    history: state.history.slice(),
    solverError,
    lastStepOk: lastOk,
  };
}

/** Measures equivalent resistance between two nodes on a de-energized circuit */
function measureEquivalentResistance(
  components: CircuitComponent[],
  wires: Wire[],
  nodeA: number,
  nodeB: number
): number {
  if (nodeA === nodeB) return 0;
  const graph = buildNodeGraph(components, wires);
  if (graph.nodeCount === 0) return Infinity;
  const G: number[][] = Array.from({ length: graph.nodeCount }, () =>
    new Array<number>(graph.nodeCount).fill(0)
  );
  const Ivec = new Array<number>(graph.nodeCount).fill(0);
  for (let i = 0; i < graph.nodeCount; i++) G[i][i] += GMIN;

  for (const c of components) {
    const a = graph.termToNode[`${c.id}:p`] ?? -1;
    const b = graph.termToNode[`${c.id}:n`] ?? -1;
    if (RESISTOR_TYPES.has(c.type) || LAMP_TYPES.has(c.type) || MOTOR_TYPES.has(c.type)) {
      stampConductance(G, a, b, 1 / getEffectiveResistance(c));
    } else if (SWITCH_TYPES.has(c.type) && c.params.closed) {
      stampConductance(G, a, b, 1 / R_CLOSED);
    }
  }
  // Inject 1A from nodeA to nodeB
  stampCurrentSource(Ivec, nodeB, nodeA, 1);
  const sol = solveLinearSystem(G, Ivec);
  if (!sol) return Infinity;
  const vA = nodeA >= 0 ? sol[nodeA] : 0;
  const vB = nodeB >= 0 ? sol[nodeB] : 0;
  const r = Math.abs(vA - vB);
  return r > 1e8 ? Infinity : r;
}
