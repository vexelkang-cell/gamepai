import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeThinLensImage,
  criticalAngleDeg,
  isWhiteLightColor,
  reflectRay,
  refractRay,
  spectralRefractiveIndex,
} from './physics';
import { buildExperimentPresets } from './presets';
import { traceScene } from './rayTracer';
import { createDefaultItem } from './catalog';
import { degToRad } from './vec2';

test('Law of reflection: angle of incidence equals angle of reflection', () => {
  const dir = { x: Math.cos(degToRad(35)), y: Math.sin(degToRad(35)) };
  const normal = { x: 0, y: -1 };
  const res = reflectRay(dir, normal);
  assert.ok(Math.abs(res.angleInDeg - res.angleOutDeg) < 1e-6);
  assert.ok(Math.abs(res.angleInDeg - 55) < 1e-4);
  assert.ok(res.direction.y < 0);
});

test('Snell law: n1 sin(theta1) = n2 sin(theta2) from air to water', () => {
  const theta1 = degToRad(40);
  const dir = { x: Math.sin(theta1), y: Math.cos(theta1) };
  const normal = { x: 0, y: -1 };
  const n1 = 1.0;
  const n2 = 1.333;
  const res = refractRay(dir, normal, n1, n2);
  assert.equal(res.isTIR, false);
  const lhs = n1 * Math.sin(degToRad(res.angleInDeg));
  const rhs = n2 * Math.sin(degToRad(res.angleOutDeg));
  assert.ok(Math.abs(lhs - rhs) < 1e-6, `Expected ${lhs} ≈ ${rhs}`);
  assert.ok(res.angleOutDeg < res.angleInDeg, 'Light bends toward normal entering denser medium');
});

test('Total Internal Reflection triggers beyond critical angle', () => {
  const n1 = 1.5;
  const n2 = 1.0;
  const crit = criticalAngleDeg(n1, n2)!;
  assert.ok(crit > 41 && crit < 42.5);

  // Angle greater than critical angle (55°)
  const theta = degToRad(55);
  const dir = { x: Math.sin(theta), y: -Math.cos(theta) };
  const res = refractRay(dir, { x: 0, y: 1 }, n1, n2);
  assert.equal(res.isTIR, true);
  assert.ok(Math.abs(res.angleInDeg - res.angleOutDeg) < 1e-6);
});

test('Thin lens equation 1/f = 1/s + 1/s′ produces accurate real and virtual images', () => {
  // Real inverted image: f=100, s=200 => s'=200, M=-1
  const realImg = computeThinLensImage(100, 200)!;
  assert.ok(Math.abs(realImg.sPrime - 200) < 1e-6);
  assert.ok(Math.abs(realImg.magnification - -1) < 1e-6);
  assert.equal(realImg.isReal, true);
  assert.equal(realImg.isInverted, true);

  // Virtual upright magnified image: f=100, s=50 => s'=-100, M=+2
  const virtImg = computeThinLensImage(100, 50)!;
  assert.ok(Math.abs(virtImg.sPrime - -100) < 1e-6);
  assert.ok(Math.abs(virtImg.magnification - 2) < 1e-6);
  assert.equal(virtImg.isReal, false);
  assert.equal(virtImg.isInverted, false);
});

test('Cauchy dispersion separates white light so violet bends more than red', () => {
  assert.equal(isWhiteLightColor('#ffffff'), true);
  assert.equal(isWhiteLightColor('#ff3b4e'), false);

  const nRed = spectralRefractiveIndex(1.6, 0.08, 680);
  const nViolet = spectralRefractiveIndex(1.6, 0.08, 410);
  assert.ok(nViolet > nRed, 'Violet refractive index must exceed red');
});

test('Prism preset disperses white beam into multiple distinct wavelengths hitting screen', () => {
  const presets = buildExperimentPresets();
  const prismPreset = presets.find((p) => p.id === 'prism-rainbow')!;
  const result = traceScene(prismPreset.items);
  const uniqueWavelengths = new Set(
    result.segments.filter((s) => s.wavelengthNm !== undefined).map((s) => s.wavelengthNm)
  );
  assert.equal(uniqueWavelengths.size, 7, 'White beam should split into 7 spectral bands');
  assert.ok(result.screenHits.length >= 3, 'Dispersed rays should hit the white screen');
});

test('Optical fiber traps laser light with multiple internal reflections', () => {
  const presets = buildExperimentPresets();
  const fiberPreset = presets.find((p) => p.id === 'optical-fiber')!;
  const result = traceScene(fiberPreset.items);
  assert.ok(
    result.segments.length >= 4,
    `Expected multi-bounce segments in fiber, got ${result.segments.length}`
  );
});

test('Concave mirror converges parallel rays toward focal side', () => {
  const presets = buildExperimentPresets();
  const concave = presets.find((p) => p.id === 'concave-mirror')!;
  const result = traceScene(concave.items);
  const reflected = result.segments.filter((s) => s.distStart > 10);
  assert.ok(reflected.length >= 5, 'Parallel rays should reflect off concave mirror');
  // Upper reflected rays should angle downward (dy > 0), lower rays upward (dy < 0)
  const upperRefl = reflected.filter((s) => s.y1 < -20);
  const lowerRefl = reflected.filter((s) => s.y1 > 20);
  assert.ok(upperRefl.some((s) => s.y2 > s.y1));
  assert.ok(lowerRefl.some((s) => s.y2 < s.y1));
});

test('All 10 presets trace cleanly without NaN coordinates', () => {
  const presets = buildExperimentPresets();
  assert.equal(presets.length, 10);
  for (const preset of presets) {
    const res = traceScene(preset.items);
    assert.ok(res.segments.length > 0, `Preset ${preset.id} produced no rays`);
    for (const seg of res.segments) {
      assert.ok(
        Number.isFinite(seg.x1) &&
          Number.isFinite(seg.y1) &&
          Number.isFinite(seg.x2) &&
          Number.isFinite(seg.y2),
        `NaN coordinate in preset ${preset.id}`
      );
    }
  }
});

test('Disabled light source emits no rays', () => {
  const laser = createDefaultItem('laser-red', 0, 0, { enabled: false });
  const res = traceScene([laser]);
  assert.equal(res.segments.length, 0);
});

test('Convex lens converges parallel rays toward focal point', () => {
  const presets = buildExperimentPresets();
  const convex = presets.find((p) => p.id === 'convex-lens')!;
  const res = traceScene(convex.items);
  // Rays exiting lens (lens center at x=-25) should bend inward toward y=0
  const exiting = res.segments.filter((s) => s.x1 > -25 && s.x2 > s.x1 + 30);
  const upper = exiting.filter((s) => s.y1 < -15);
  const lower = exiting.filter((s) => s.y1 > 15);
  assert.ok(upper.length > 0 && upper.every((s) => s.y2 > s.y1), 'Upper exiting rays must bend down');
  assert.ok(lower.length > 0 && lower.every((s) => s.y2 < s.y1), 'Lower exiting rays must bend up');
});

test('Convex mirror diverges parallel rays and creates virtual ray extensions', () => {
  const presets = buildExperimentPresets();
  const convexM = presets.find((p) => p.id === 'convex-mirror')!;
  const res = traceScene(convexM.items);
  const reflected = res.segments.filter((s) => s.distStart > 10);
  const upper = reflected.filter((s) => s.y1 < -15);
  const lower = reflected.filter((s) => s.y1 > 15);
  assert.ok(upper.some((s) => s.y2 < s.y1), 'Upper rays must diverge upward');
  assert.ok(lower.some((s) => s.y2 > s.y1), 'Lower rays must diverge downward');
  assert.ok(res.virtualSegments.length >= 5, 'Should emit dashed virtual extensions');
});
