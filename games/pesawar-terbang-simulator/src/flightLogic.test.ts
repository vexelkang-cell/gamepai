import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WORLD_SPAN,
  wrapDelta,
  wrapCoord,
  createArchipelagoSpecs,
  getTerrainHeightAt,
  computeJoystickAxes,
  stepFlightPhysics,
  type FlightState,
} from './flightLogic';

test('toroidal wrapDelta wraps coordinates symmetrically into [-span/2, span/2)', () => {
  assert.equal(wrapDelta(0, 1800), 0);
  assert.equal(wrapDelta(1800, 1800), 0);
  assert.equal(wrapDelta(1000, 1800), -800);
  assert.equal(wrapDelta(-1000, 1800), 800);
  assert.equal(wrapCoord(-10, 1800), 1790);
});

test('terrain height wraps identically across world period boundaries', () => {
  const specs = createArchipelagoSpecs(2026);
  assert.ok(specs.length >= 15, 'Should generate a rich archipelago of islands');

  const h1 = getTerrainHeightAt(40, -130, specs);
  const h2 = getTerrainHeightAt(40 + WORLD_SPAN, -130 - WORLD_SPAN * 2, specs);
  assert.ok(Math.abs(h1 - h2) < 1e-6, 'Wrapped terrain height must match exactly');
  assert.ok(h1 > 10, 'Hero island center should rise above water');
});

test('floating joystick clamps radius and applies smooth deadzone', () => {
  const dead = computeJoystickAxes(2, 2, 56, 0.08);
  assert.equal(dead.nx, 0);
  assert.equal(dead.ny, 0);

  const clamped = computeJoystickAxes(120, 0, 56, 0.08);
  assert.ok(Math.abs(clamped.clampedDx - 56) < 1e-6);
  assert.ok(Math.abs(clamped.nx - 1) < 1e-6);
  assert.equal(clamped.ny, 0);
});

test('airplane auto-levels when joystick is released and glides forward', () => {
  const specs = createArchipelagoSpecs(2026);
  const state: FlightState = {
    x: 0,
    y: 45,
    z: 100,
    yaw: 0,
    pitch: -0.3,
    roll: 0.65,
    speed: 50,
    throttle: 0.5,
    vyBounce: 0,
    bounceCooldown: 0,
  };

  for (let i = 0; i < 60; i++) {
    stepFlightPhysics(state, { x: 0, y: 0, active: false }, 0.03, specs);
  }

  assert.ok(Math.abs(state.roll) < 0.05, 'Roll should auto-level near zero');
  assert.ok(state.pitch > -0.05, 'Pitch should recover smoothly toward level flight');
  assert.ok(state.z < 50, 'Plane should continue gliding forward');
});

test('water and terrain contact triggers soft upward bounce without Game Over', () => {
  const specs = createArchipelagoSpecs(2026);
  const state: FlightState = {
    x: 0,
    y: 1.2,
    z: 200,
    yaw: 0,
    pitch: -0.45,
    roll: 0.2,
    speed: 55,
    throttle: 0.55,
    vyBounce: 0,
    bounceCooldown: 0,
  };

  const result = stepFlightPhysics(state, { x: 0, y: 0.8, active: true }, 0.016, specs);
  assert.equal(result.bounced, true);
  assert.ok(state.y >= 2.0, 'Plane must bounce smoothly above surface');
  assert.ok(state.pitch > 0, 'Pitch must deflect upward on bounce');
  assert.ok(state.vyBounce > 0, 'Upward bounce impulse must be applied');
});
