import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeEclipse,
  computeEarthShadowRadii,
  computeMoonPosition,
  computeMoonShadowRadii,
  SIM_CONSTANTS,
} from './eclipseMath';

test('solar eclipse at phase 0 aligns Moon between Sun and Earth for Gerhana Total', () => {
  const result = analyzeEclipse('solar', 0);
  assert.equal(result.status, 'Gerhana Total');
  assert.ok(result.totality > 0.9, `expected totality > 0.9, got ${result.totality}`);
  assert.equal(result.coverage, 1);
  assert.ok(result.moonPos.x < 0, 'Moon must be on Sun-facing side (-X)');
  assert.ok(Math.abs(result.moonPos.y) < 1e-6);
  assert.ok(Math.abs(result.moonPos.z) < 1e-6);
});

test('solar eclipse transitions cleanly through partial, penumbra, and outside alignment', () => {
  const partial = analyzeEclipse('solar', 0.14);
  assert.equal(partial.status, 'Fase Sebagian');
  assert.equal(partial.totality, 0);

  const penumbra = analyzeEclipse('solar', 0.42);
  assert.equal(penumbra.status, 'Fase Penumbra');

  const outside = analyzeEclipse('solar', 0.95);
  assert.equal(outside.status, 'Di Luar Garis Gerhana');
  assert.equal(outside.coverage, 0);
});

test('lunar eclipse at phase 0 places Moon inside Earth umbra for Gerhana Total', () => {
  const result = analyzeEclipse('lunar', 0);
  assert.equal(result.status, 'Gerhana Total');
  assert.ok(result.totality > 0.9);
  assert.ok(result.moonPos.x > 0, 'Moon must be behind Earth (+X)');
  const { umbraRadius } = computeEarthShadowRadii(result.moonPos.x);
  assert.ok(umbraRadius > SIM_CONSTANTS.R_MOON, 'Earth umbra must exceed Moon radius at lunar orbit');
});

test('lunar eclipse transitions symmetrically on positive and negative phases', () => {
  const negPartial = analyzeEclipse('lunar', -0.32);
  const posPartial = analyzeEclipse('lunar', 0.32);
  assert.equal(negPartial.status, 'Fase Sebagian');
  assert.equal(posPartial.status, 'Fase Sebagian');

  const penumbra = analyzeEclipse('lunar', 0.62);
  assert.equal(penumbra.status, 'Fase Penumbra');

  const outside = analyzeEclipse('lunar', -1);
  assert.equal(outside.status, 'Di Luar Garis Gerhana');
});

test('Moon shadow cone reaches Earth surface during solar eclipse', () => {
  const { pos } = computeMoonPosition('solar', 0);
  const moonSunDist = Math.abs(pos.x - SIM_CONSTANTS.SUN_X);
  const distMoonToEarthSurface = Math.abs(-SIM_CONSTANTS.R_EARTH - pos.x);
  const { umbraRadius, penumbraRadius } = computeMoonShadowRadii(distMoonToEarthSurface, moonSunDist);
  assert.ok(umbraRadius > 0, 'Moon umbra must reach Earth sunlit surface for total eclipse');
  assert.ok(penumbraRadius > umbraRadius);
});
