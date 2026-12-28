import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialSimState,
  getSourceInstantVoltage,
  stepCircuitSimulation,
} from './solver';
import { CircuitComponent, Wire } from './types';

function makeWire(id: string, fc: string, ft: string, tc: string, tt: string): Wire {
  return { id, fromCompId: fc, fromTermId: ft, toCompId: tc, toTermId: tt, color: '#dc2626', style: 'orthogonal' };
}

test('battery + lamp lights up with correct Ohm law current', () => {
  const comps: CircuitComponent[] = [
    { id: 'b1', type: 'battery_9v', label: 'B1', x: 0, y: 0, rotation: 0, params: { voltage: 9, internalResistance: 0, enabled: true } },
    { id: 'l1', type: 'lamp_incandescent', label: 'H1', x: 100, y: 0, rotation: 0, params: { resistance: 18, ratedVoltage: 9 } },
  ];
  const wires = [
    makeWire('w1', 'b1', 'p', 'l1', 'p'),
    makeWire('w2', 'l1', 'n', 'b1', 'n'),
  ];
  const st = createInitialSimState();
  const snap = stepCircuitSimulation(comps, wires, st, { dt: 0.01, advanceTime: true });
  assert.ok(snap.lastStepOk);
  assert.ok(Math.abs(snap.components.l1.current - 0.5) < 0.02, `expected ~0.5A, got ${snap.components.l1.current}`);
  assert.ok((snap.components.l1.brightness ?? 0) > 0.9);
  assert.ok(snap.components.l1.power > 4.0);
});

test('switch open interrupts current and closed restores it', () => {
  const comps: CircuitComponent[] = [
    { id: 'b1', type: 'battery_9v', label: 'B1', x: 0, y: 0, rotation: 0, params: { voltage: 9, internalResistance: 0.1, enabled: true } },
    { id: 'sw1', type: 'spst', label: 'SW1', x: 100, y: -40, rotation: 0, params: { closed: false } },
    { id: 'r1', type: 'resistor', label: 'R1', x: 100, y: 40, rotation: 0, params: { resistance: 90 } },
  ];
  const wires = [
    makeWire('w1', 'b1', 'p', 'sw1', 'p'),
    makeWire('w2', 'sw1', 'n', 'r1', 'p'),
    makeWire('w3', 'r1', 'n', 'b1', 'n'),
  ];
  const st = createInitialSimState();
  const sOpen = stepCircuitSimulation(comps, wires, st, { dt: 0.01, advanceTime: true });
  assert.ok(Math.abs(sOpen.components.r1.current) < 1e-6);

  comps[1].params.closed = true;
  const sClosed = stepCircuitSimulation(comps, wires, st, { dt: 0.01, advanceTime: true });
  assert.ok(Math.abs(sClosed.components.r1.current - 0.1) < 0.005);
});

test('series resistors calculate total resistance accurately', () => {
  const comps: CircuitComponent[] = [
    { id: 'b1', type: 'battery_12v', label: 'B1', x: 0, y: 0, rotation: 0, params: { voltage: 12, internalResistance: 0.01, enabled: true } },
    { id: 'r1', type: 'resistor', label: 'R1', x: 100, y: -40, rotation: 0, params: { resistance: 100 } },
    { id: 'r2', type: 'resistor', label: 'R2', x: 100, y: 40, rotation: 0, params: { resistance: 200 } },
  ];
  const wires = [
    makeWire('w1', 'b1', 'p', 'r1', 'p'),
    makeWire('w2', 'r1', 'n', 'r2', 'p'),
    makeWire('w3', 'r2', 'n', 'b1', 'n'),
  ];
  const st = createInitialSimState();
  const snap = stepCircuitSimulation(comps, wires, st, { dt: 0.01, advanceTime: true });
  // I = 12 / 300 = 0.04A, V1 = 4V, V2 = 8V
  assert.ok(Math.abs(snap.components.r1.current - 0.04) < 0.001);
  assert.ok(Math.abs(snap.components.r1.voltage - 4) < 0.05);
  assert.ok(Math.abs(snap.components.r2.voltage - 8) < 0.05);
});

test('parallel resistors calculate equivalent current accurately', () => {
  const comps: CircuitComponent[] = [
    { id: 'b1', type: 'battery_12v', label: 'B1', x: 0, y: 0, rotation: 0, params: { voltage: 12, internalResistance: 0.01, enabled: true } },
    { id: 'r1', type: 'resistor', label: 'R1', x: 100, y: -40, rotation: 0, params: { resistance: 100 } },
    { id: 'r2', type: 'resistor', label: 'R2', x: 100, y: 40, rotation: 0, params: { resistance: 100 } },
  ];
  const wires = [
    makeWire('w1', 'b1', 'p', 'r1', 'p'),
    makeWire('w2', 'b1', 'p', 'r2', 'p'),
    makeWire('w3', 'r1', 'n', 'b1', 'n'),
    makeWire('w4', 'r2', 'n', 'b1', 'n'),
  ];
  const st = createInitialSimState();
  const snap = stepCircuitSimulation(comps, wires, st, { dt: 0.01, advanceTime: true });
  // Each branch gets 0.12A, total 0.24A (Req = 50 Ohm)
  assert.ok(Math.abs(snap.components.r1.current - 0.12) < 0.002);
  assert.ok(Math.abs(snap.components.r2.current - 0.12) < 0.002);
  assert.ok(Math.abs(snap.components.b1.current - 0.24) < 0.004);
});

test('LED lights when forward biased and blocks when reversed', () => {
  const fwdComps: CircuitComponent[] = [
    { id: 'b1', type: 'battery_9v', label: 'B1', x: 0, y: 0, rotation: 0, params: { voltage: 9, internalResistance: 0.1, enabled: true } },
    { id: 'r1', type: 'resistor', label: 'R1', x: 80, y: -40, rotation: 0, params: { resistance: 330 } },
    { id: 'd1', type: 'led', label: 'D1', x: 80, y: 40, rotation: 0, params: { forwardVoltage: 2.0, ratedCurrent: 0.025 } },
  ];
  const fwdWires = [
    makeWire('w1', 'b1', 'p', 'r1', 'p'),
    makeWire('w2', 'r1', 'n', 'd1', 'p'),
    makeWire('w3', 'd1', 'n', 'b1', 'n'),
  ];
  const st1 = createInitialSimState();
  const sFwd = stepCircuitSimulation(fwdComps, fwdWires, st1, { dt: 0.01, advanceTime: true });
  assert.ok(sFwd.components.d1.conducting);
  assert.ok((sFwd.components.d1.brightness ?? 0) > 0.5);

  const revWires = [
    makeWire('w1', 'b1', 'p', 'r1', 'p'),
    makeWire('w2', 'r1', 'n', 'd1', 'n'), // reversed
    makeWire('w3', 'd1', 'p', 'b1', 'n'),
  ];
  const st2 = createInitialSimState();
  const sRev = stepCircuitSimulation(fwdComps, revWires, st2, { dt: 0.01, advanceTime: true });
  assert.ok(!sRev.components.d1.conducting);
  assert.equal(sRev.components.d1.brightness, 0);
  assert.ok(sRev.issues.some((i) => i.code === 'REVERSE_LED'));
});

test('RC capacitor charging follows exponential curve toward source voltage', () => {
  const comps: CircuitComponent[] = [
    { id: 'b1', type: 'battery_12v', label: 'B1', x: 0, y: 0, rotation: 0, params: { voltage: 10, internalResistance: 0.1, enabled: true } },
    { id: 'r1', type: 'resistor', label: 'R1', x: 80, y: -40, rotation: 0, params: { resistance: 1000 } },
    { id: 'c1', type: 'cap_electrolytic', label: 'C1', x: 80, y: 40, rotation: 0, params: { capacitance: 100e-6, esr: 0.1, voltageRating: 25 } },
  ];
  const wires = [
    makeWire('w1', 'b1', 'p', 'r1', 'p'),
    makeWire('w2', 'r1', 'n', 'c1', 'p'),
    makeWire('w3', 'c1', 'n', 'b1', 'n'),
  ];
  // tau = 1000 * 100e-6 = 0.1s
  const st = createInitialSimState();
  for (let i = 0; i < 10; i++) {
    stepCircuitSimulation(comps, wires, st, { dt: 0.01, advanceTime: true });
  }
  const vAtTau = st.capVoltage.c1;
  // At t = tau, expected ~6.32V (Backward Euler slightly lower ~6.14V)
  assert.ok(vAtTau > 5.5 && vAtTau < 7.0, `expected ~6.3V at t=tau, got ${vAtTau}`);
  for (let i = 0; i < 60; i++) {
    stepCircuitSimulation(comps, wires, st, { dt: 0.01, advanceTime: true });
  }
  assert.ok(st.capVoltage.c1 > 9.5, `expected near 10V after 7 tau, got ${st.capVoltage.c1}`);
});

test('AC source Vpeak equals Vrms * sqrt(2) and follows sine wave', () => {
  const ac: CircuitComponent = {
    id: 'ac1',
    type: 'ac_source',
    label: 'VAC1',
    x: 0, y: 0, rotation: 0,
    params: { voltage: 12, frequency: 50, waveform: 'sine', phaseDeg: 0, dcOffset: 0, enabled: true },
  };
  // At quarter period (t = 1/(4*50) = 0.005s), sine = 1
  const vPeak = getSourceInstantVoltage(ac, 0.005);
  assert.ok(Math.abs(vPeak - 12 * Math.SQRT2) < 0.01);
  // At half period, sine = 0
  const vZero = getSourceInstantVoltage(ac, 0.01);
  assert.ok(Math.abs(vZero) < 0.01);
});

test('bridge rectifier outputs positive DC across load during both AC half-cycles', () => {
  const comps: CircuitComponent[] = [
    { id: 'ac1', type: 'ac_source', label: 'VAC1', x: 0, y: 0, rotation: 0, params: { voltage: 12, frequency: 50, waveform: 'sine', internalResistance: 0.5, enabled: true } },
    { id: 'br1', type: 'bridge_rectifier', label: 'BR1', x: 100, y: 0, rotation: 0, params: { forwardVoltage: 0.7 } },
    { id: 'r1', type: 'resistor', label: 'R1', x: 200, y: 0, rotation: 0, params: { resistance: 100 } },
  ];
  const wires = [
    makeWire('w1', 'ac1', 'p', 'br1', 'ac1'),
    makeWire('w2', 'ac1', 'n', 'br1', 'ac2'),
    makeWire('w3', 'br1', 'pos', 'r1', 'p'),
    makeWire('w4', 'r1', 'n', 'br1', 'neg'),
  ];
  const st = createInitialSimState();
  // Positive peak at t = 0.005s
  st.time = 0.005;
  const sPos = stepCircuitSimulation(comps, wires, st, { dt: 0.001, advanceTime: false });
  assert.ok(sPos.components.r1.voltage > 10, `expected >10V at +peak, got ${sPos.components.r1.voltage}`);
  // Negative peak at t = 0.015s -> still positive across R1!
  st.time = 0.015;
  const sNeg = stepCircuitSimulation(comps, wires, st, { dt: 0.001, advanceTime: false });
  assert.ok(sNeg.components.r1.voltage > 10, `expected >10V at -peak, got ${sNeg.components.r1.voltage}`);
});

test('transformer respects Vp/Vs = Np/Ns ratio', () => {
  const comps: CircuitComponent[] = [
    { id: 'ac1', type: 'ac_source', label: 'VAC1', x: 0, y: 0, rotation: 0, params: { voltage: 220, frequency: 50, waveform: 'sine', internalResistance: 0.5, enabled: true } },
    { id: 't1', type: 'transformer', label: 'T1', x: 100, y: 0, rotation: 0, params: { primaryTurns: 220, secondaryTurns: 22, efficiency: 1.0, internalResistance: 1 } },
    { id: 'r1', type: 'resistor', label: 'R1', x: 200, y: 0, rotation: 0, params: { resistance: 100 } },
  ];
  const wires = [
    makeWire('w1', 'ac1', 'p', 't1', 'p1'),
    makeWire('w2', 'ac1', 'n', 't1', 'p2'),
    makeWire('w3', 't1', 's1', 'r1', 'p'),
    makeWire('w4', 't1', 's2', 'r1', 'n'),
  ];
  const st = createInitialSimState();
  st.time = 0.005; // peak ~311V
  const snap = stepCircuitSimulation(comps, wires, st, { dt: 0.001, advanceTime: false });
  const vSec = Math.abs(snap.components.r1.voltage);
  assert.ok(vSec > 25 && vSec < 36, `expected ~31V secondary peak, got ${vSec}`);
});

test('DC motor spins and reverses direction with reversed polarity', () => {
  const comps: CircuitComponent[] = [
    { id: 'b1', type: 'battery_12v', label: 'B1', x: 0, y: 0, rotation: 0, params: { voltage: 12, internalResistance: 0.1, enabled: true } },
    { id: 'm1', type: 'dc_motor', label: 'M1', x: 100, y: 0, rotation: 0, params: { resistance: 6, kv: 200, mechanicalLoad: 20, ratedVoltage: 12 } },
  ];
  const wFwd = [makeWire('w1', 'b1', 'p', 'm1', 'p'), makeWire('w2', 'm1', 'n', 'b1', 'n')];
  const st1 = createInitialSimState();
  let s1 = stepCircuitSimulation(comps, wFwd, st1, { dt: 0.05, advanceTime: true });
  for (let i = 0; i < 10; i++) s1 = stepCircuitSimulation(comps, wFwd, st1, { dt: 0.05, advanceTime: true });
  assert.ok((s1.components.m1.rpm ?? 0) > 500, `expected positive RPM, got ${s1.components.m1.rpm}`);

  const wRev = [makeWire('w1', 'b1', 'p', 'm1', 'n'), makeWire('w2', 'm1', 'p', 'b1', 'n')];
  const st2 = createInitialSimState();
  let s2 = stepCircuitSimulation(comps, wRev, st2, { dt: 0.05, advanceTime: true });
  for (let i = 0; i < 10; i++) s2 = stepCircuitSimulation(comps, wRev, st2, { dt: 0.05, advanceTime: true });
  assert.ok((s2.components.m1.rpm ?? 0) < -500, `expected negative RPM, got ${s2.components.m1.rpm}`);
});

test('relay energizes coil and closes secondary load circuit', () => {
  const comps: CircuitComponent[] = [
    { id: 'b1', type: 'battery_9v', label: 'B1', x: 0, y: 0, rotation: 0, params: { voltage: 9, internalResistance: 0.1, enabled: true } },
    { id: 'k1', type: 'relay', label: 'K1', x: 100, y: 0, rotation: 0, params: { coilVoltage: 5, coilResistance: 100 } },
    { id: 'b2', type: 'battery_12v', label: 'B2', x: 200, y: 0, rotation: 0, params: { voltage: 12, internalResistance: 0.1, enabled: true } },
    { id: 'l1', type: 'lamp_incandescent', label: 'H1', x: 300, y: 0, rotation: 0, params: { resistance: 24, ratedVoltage: 12 } },
  ];
  const wires = [
    makeWire('w1', 'b1', 'p', 'k1', 'c1'),
    makeWire('w2', 'b1', 'n', 'k1', 'c2'),
    makeWire('w3', 'b2', 'p', 'k1', 'com'),
    makeWire('w4', 'k1', 'no', 'l1', 'p'),
    makeWire('w5', 'l1', 'n', 'b2', 'n'),
  ];
  const st = createInitialSimState();
  stepCircuitSimulation(comps, wires, st, { dt: 0.01, advanceTime: true });
  const s2 = stepCircuitSimulation(comps, wires, st, { dt: 0.01, advanceTime: true });
  assert.ok(s2.components.k1.coilEnergized);
  assert.ok(Math.abs(s2.components.l1.current) > 0.3);
});

test('fuse blows under severe overcurrent and stops current', () => {
  const comps: CircuitComponent[] = [
    { id: 'b1', type: 'battery_12v', label: 'B1', x: 0, y: 0, rotation: 0, params: { voltage: 12, internalResistance: 0.1, enabled: true } },
    { id: 'f1', type: 'fuse', label: 'F1', x: 100, y: -40, rotation: 0, params: { fuseRating: 1.0, resistance: 0.05 } },
    { id: 'r1', type: 'resistor', label: 'R1', x: 100, y: 40, rotation: 0, params: { resistance: 1.5 } },
  ];
  const wires = [
    makeWire('w1', 'b1', 'p', 'f1', 'p'),
    makeWire('w2', 'f1', 'n', 'r1', 'p'),
    makeWire('w3', 'r1', 'n', 'b1', 'n'),
  ];
  const st = createInitialSimState();
  let snap = stepCircuitSimulation(comps, wires, st, { dt: 0.05, advanceTime: true });
  assert.ok(snap.components.f1.blown, 'expected fuse to blow instantly on >4x rating');
  snap = stepCircuitSimulation(comps, wires, st, { dt: 0.05, advanceTime: true });
  assert.ok(Math.abs(snap.components.r1.current) < 1e-6);
});

test('short circuit is detected and crossing unconnected wires stay separate', () => {
  const comps: CircuitComponent[] = [
    { id: 'b1', type: 'battery_12v', label: 'B1', x: 0, y: 0, rotation: 0, params: { voltage: 12, internalResistance: 0.1, enabled: true } },
    { id: 'r1', type: 'resistor', label: 'R1', x: 120, y: 0, rotation: 0, params: { resistance: 100 } },
  ];
  const shortWires = [makeWire('w1', 'b1', 'p', 'b1', 'n')];
  const st = createInitialSimState();
  const snap = stepCircuitSimulation(comps, shortWires, st, { dt: 0.01, advanceTime: true });
  assert.ok(snap.issues.some((i) => i.code === 'SHORT_CIRCUIT'));
  // Unconnected resistor R1 gets zero current even if geometrically near wire
  assert.ok(Math.abs(snap.components.r1.current) < 1e-6);
});

test('generator outputs voltage when driven at RPM > 0', () => {
  const comps: CircuitComponent[] = [
    { id: 'g1', type: 'generator', label: 'G1', x: 0, y: 0, rotation: 0, params: { driveRpm: 1200, kv: 0.01, internalResistance: 1, enabled: true } },
    { id: 'r1', type: 'resistor', label: 'R1', x: 100, y: 0, rotation: 0, params: { resistance: 11 } },
  ];
  const wires = [makeWire('w1', 'g1', 'p', 'r1', 'p'), makeWire('w2', 'r1', 'n', 'g1', 'n')];
  const st = createInitialSimState();
  const snap = stepCircuitSimulation(comps, wires, st, { dt: 0.01, advanceTime: true });
  assert.ok(Math.abs(snap.components.r1.current - 1.0) < 0.05);
});

import { CIRCUIT_EXAMPLES } from './examples';

test('all 20 built-in circuit examples solve cleanly with finite numbers', () => {
  assert.ok(CIRCUIT_EXAMPLES.length >= 20, 'should have at least 20 examples');
  for (const ex of CIRCUIT_EXAMPLES) {
    const st = createInitialSimState();
    let snap = stepCircuitSimulation(ex.circuit.components, ex.circuit.wires, st, { dt: 0.01, advanceTime: true });
    for (let i = 0; i < 8; i++) {
      snap = stepCircuitSimulation(ex.circuit.components, ex.circuit.wires, st, { dt: 0.01, advanceTime: true });
    }
    assert.ok(snap.lastStepOk, `example ${ex.id} failed to solve: ${snap.solverError}`);
    assert.ok(Number.isFinite(snap.totalPower), `example ${ex.id} produced non-finite totalPower`);
    for (const [cid, rt] of Object.entries(snap.components)) {
      assert.ok(Number.isFinite(rt.voltage), `example ${ex.id} comp ${cid} non-finite voltage`);
      assert.ok(Number.isFinite(rt.current), `example ${ex.id} comp ${cid} non-finite current`);
    }
  }
});
