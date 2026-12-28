import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyRadialSensitivity,
  clampJoystickAnchor,
  computeJoystickVector,
} from './joystick';

test('computeJoystickVector ignores tiny jitter inside deadzone', () => {
  const res = computeJoystickVector(2, -1, 48, 0.08);
  assert.equal(res.x, 0);
  assert.equal(res.y, 0);
  assert.equal(res.magnitude, 0);
});

test('computeJoystickVector maps forward drag (negative screen Y) to +y and clamps radius', () => {
  const res = computeJoystickVector(0, -120, 48, 0.08);
  assert.equal(Math.round(res.x * 100), 0);
  assert.equal(Math.round(res.y * 100), 100);
  assert.equal(res.knobX, 0);
  assert.equal(res.knobY, -48);
  assert.equal(res.magnitude, 1);
});

test('computeJoystickVector preserves diagonal direction accurately', () => {
  const res = computeJoystickVector(48, -48, 48, 0.08);
  assert.ok(Math.abs(res.x - res.y) < 1e-6);
  assert.ok(Math.abs(Math.hypot(res.x, res.y) - 1) < 1e-6);
  assert.ok(Math.abs(Math.hypot(res.knobX, res.knobY) - 48) < 1e-6);
});

test('clampJoystickAnchor prevents ring clipping off zone edges', () => {
  const nearCorner = clampJoystickAnchor(4, 240, 200, 250, 56);
  assert.equal(nearCorner.x, 56);
  assert.equal(nearCorner.y, 194);
});

test('applyRadialSensitivity preserves angle instead of clipping axes independently', () => {
  const scaled = applyRadialSensitivity(0.8, 0.4, 1.6);
  const origAngle = Math.atan2(0.4, 0.8);
  const newAngle = Math.atan2(scaled.y, scaled.x);
  assert.ok(Math.abs(origAngle - newAngle) < 1e-6);
  assert.ok(Math.abs(Math.hypot(scaled.x, scaled.y) - 1) < 1e-6);
});
