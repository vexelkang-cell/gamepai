import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultDesign } from './catalog';
import {
  analyzeRocket,
  createInitialFlightState,
  EARTH_RADIUS,
  evaluateMissions,
  predictTrajectory,
  stepFlightPhysics,
} from './physics';
import { FlightInput, RocketDesign } from './types';

const IDLE_INPUT: FlightInput = {
  steer: 0,
  throttleDelta: 0,
  stageTriggered: false,
  igniteToggle: false,
  parachuteToggle: false,
};

test('default Elang Nusantara II design is Sangat Baik and ready to launch', () => {
  const design = createDefaultDesign();
  const stats = analyzeRocket(design);
  assert.ok(stats.twr > 1.2, `Expected TWR > 1.2, got ${stats.twr}`);
  assert.equal(stats.stageCount, 2);
  assert.equal(stats.hasNoseCone, true);
  assert.equal(stats.hasFins, true);
  assert.equal(stats.hasSatellite, true);
  assert.ok(stats.totalDeltaV > 1300, `Expected Δv > 1300, got ${stats.totalDeltaV}`);
  assert.equal(stats.rating, 'Sangat Baik');
});

test('underpowered heavy rocket is rated Buruk and cannot lift off', () => {
  const weak: RocketDesign = {
    id: 'weak',
    name: 'Terlalu Berat',
    updatedAt: 0,
    primaryColor: '#fff',
    accentColor: '#f00',
    parts: [
      { uid: 'e1', partId: 'engine_small' },
      { uid: 't1', partId: 'tank_l_l' },
      { uid: 'n1', partId: 'nose_round' },
    ],
  };
  const stats = analyzeRocket(weak);
  assert.ok(stats.twr < 1.0, `Expected TWR < 1.0, got ${stats.twr}`);
  assert.equal(stats.rating, 'Buruk');

  let state = createInitialFlightState(weak, stats);
  state = stepFlightPhysics(state, stats, { ...IDLE_INPUT, igniteToggle: true }, 0.05);
  for (let i = 0; i < 40; i += 1) {
    state = stepFlightPhysics(state, stats, IDLE_INPUT, 0.05);
  }
  assert.equal(state.hasLaunched, false);
  assert.equal(state.altitude, 0);
  assert.equal(state.insufficientThrust, true);
  assert.ok(state.fuelRatio < 1.0, 'Fuel should still burn while failing to lift off');
});

test('fuel depletion stops thrust and rocket eventually falls back', () => {
  const small: RocketDesign = {
    id: 'tiny',
    name: 'Uji Bahan Bakar',
    updatedAt: 0,
    primaryColor: '#fff',
    accentColor: '#0af',
    parts: [
      { uid: 'e1', partId: 'engine_med' },
      { uid: 't1', partId: 'tank_s_s' },
      { uid: 'f1', partId: 'fin_small' },
      { uid: 'n1', partId: 'nose_sharp' },
    ],
  };
  const stats = analyzeRocket(small);
  let state = createInitialFlightState(small, stats);
  state = stepFlightPhysics(state, stats, { ...IDLE_INPUT, igniteToggle: true }, 0.04);
  for (let i = 0; i < 400; i += 1) {
    state = stepFlightPhysics(state, stats, IDLE_INPUT, 0.05);
  }
  assert.equal(state.stageFuel[0], 0);
  assert.equal(state.thrustNow, 0);
  assert.ok(state.maxAltitude > 100);
});

test('stage separation reduces rocket mass and activates stage 2', () => {
  const design = createDefaultDesign();
  const stats = analyzeRocket(design);
  let state = createInitialFlightState(design, stats);
  state = stepFlightPhysics(state, stats, { ...IDLE_INPUT, igniteToggle: true }, 0.04);
  const massBefore = state.mass;
  state = stepFlightPhysics(state, stats, { ...IDLE_INPUT, stageTriggered: true }, 0.04);
  assert.equal(state.currentStageIndex, 1);
  assert.equal(state.hasSeparatedStage, true);
  assert.ok(state.mass < massBefore - 5000, `Expected big mass drop after staging`);
  assert.equal(state.separatedStages.length, 1);
});

test('steering changes rocket angle and nose cone reduces drag', () => {
  const withNose: RocketDesign = {
    id: 'a',
    name: 'Dengan Hidung',
    updatedAt: 0,
    primaryColor: '#fff',
    accentColor: '#0af',
    parts: [
      { uid: 'e1', partId: 'engine_med' },
      { uid: 't1', partId: 'tank_m_m' },
      { uid: 'f1', partId: 'fin_med' },
      { uid: 'n1', partId: 'nose_sharp' },
    ],
  };
  const noNose: RocketDesign = {
    ...withNose,
    id: 'b',
    parts: withNose.parts.filter((p) => p.partId !== 'nose_sharp'),
  };
  assert.ok(
    analyzeRocket(withNose).dragCoefficient < analyzeRocket(noNose).dragCoefficient,
    'Sharp nose cone should reduce drag coefficient',
  );

  const stats = analyzeRocket(withNose);
  let state = createInitialFlightState(withNose, stats);
  state = stepFlightPhysics(state, stats, { ...IDLE_INPUT, igniteToggle: true }, 0.04);
  for (let i = 0; i < 30; i += 1) {
    state = stepFlightPhysics(state, stats, { ...IDLE_INPUT, steer: 1 }, 0.05);
  }
  assert.ok(state.angle > 0.08, `Expected positive pitch angle after right steer, got ${state.angle}`);
});

test('orbital velocity predicts stable orbit and unlocks orbit + satellite missions', () => {
  const design = createDefaultDesign();
  const stats = analyzeRocket(design);
  const state = createInitialFlightState(design, stats);
  // Put rocket in circular 80km orbit: v = sqrt(GM/r) ≈ 840 m/s
  const r = EARTH_RADIUS + 80_000;
  const v = Math.sqrt((9.81 * EARTH_RADIUS * EARTH_RADIUS) / r);
  const orbital = stepFlightPhysics(
    {
      ...state,
      hasLaunched: true,
      time: 10,
      x: 0,
      y: r,
      vx: v,
      vy: 0,
      angle: Math.PI / 2,
    },
    stats,
    IDLE_INPUT,
    0.04,
  );
  assert.equal(orbital.orbitStatus, 'Orbit Stabil');
  const pts = predictTrajectory(orbital, 60);
  assert.ok(pts.length > 30);

  const missions = evaluateMissions(orbital, stats, []);
  assert.ok(missions.includes('misi_1'));
  assert.ok(missions.includes('misi_3'));
  assert.ok(missions.includes('misi_4'));
  assert.ok(missions.includes('misi_5'));
});
