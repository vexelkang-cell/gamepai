import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DIGESTIVE_STAGES,
  clamp01,
  computeBolusState,
  getStageForProgress,
} from './digestiveLogic';

test('stages cover [0, 1] continuously without gaps', () => {
  assert.equal(DIGESTIVE_STAGES.length, 6);
  assert.equal(DIGESTIVE_STAGES[0].range[0], 0);
  for (let i = 1; i < DIGESTIVE_STAGES.length; i++) {
    assert.equal(
      DIGESTIVE_STAGES[i].range[0],
      DIGESTIVE_STAGES[i - 1].range[1],
      `Stage ${i + 1} must start where stage ${i} ends`
    );
  }
  assert.equal(DIGESTIVE_STAGES[DIGESTIVE_STAGES.length - 1].range[1], 1);
});

test('getStageForProgress resolves every organ accurately', () => {
  assert.equal(getStageForProgress(-0.5).id, 'mouth');
  assert.equal(getStageForProgress(0.05).id, 'mouth');
  assert.equal(getStageForProgress(0.15).id, 'esophagus');
  assert.equal(getStageForProgress(0.3).id, 'stomach');
  assert.equal(getStageForProgress(0.55).id, 'small_intestine');
  assert.equal(getStageForProgress(0.8).id, 'large_intestine');
  assert.equal(getStageForProgress(0.96).id, 'rectum');
  assert.equal(getStageForProgress(1.5).id, 'rectum');
});

test('computeBolusState models physical breakdown, nutrient & water absorption', () => {
  const startMouth = computeBolusState(0.0);
  const endMouth = computeBolusState(0.095);
  assert.ok(endMouth.chunkScale < startMouth.chunkScale, 'Chewing shrinks food chunks');
  assert.ok(startMouth.chewIntensity > 0.5);

  const stomach = computeBolusState(0.31);
  assert.ok(stomach.churnIntensity > 0.5, 'Stomach actively churns food into chyme');
  assert.ok(stomach.roughness < 0.3, 'Chyme is moist/liquid-like');

  const smallIntestine = computeBolusState(0.55);
  assert.ok(smallIntestine.nutrientRate > 0.8, 'Small intestine peaks in nutrient absorption');
  assert.equal(smallIntestine.waterRate, 0);

  const colon = computeBolusState(0.8);
  assert.ok(colon.waterRate > 0.8, 'Large intestine peaks in water absorption');
  assert.ok(colon.roughness > 0.55, 'Stool becomes drier/firmer in colon');

  const rectum = computeBolusState(0.98);
  assert.ok(rectum.roughness > 0.8);
  assert.ok(rectum.colorHex[0] < startMouth.colorHex[0], 'Color darkens into solid waste');
});

test('clamp01 handles invalid numbers gracefully', () => {
  assert.equal(clamp01(NaN), 0);
  assert.equal(clamp01(-2), 0);
  assert.equal(clamp01(2), 1);
});
