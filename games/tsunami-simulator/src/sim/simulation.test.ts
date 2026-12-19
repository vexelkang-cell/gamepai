import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultEntities, createEntity, getTerrainHeight } from './terrain';
import {
  computeTelemetry,
  createParticlePool,
  resetRng,
  stepEntitiesAndParticles,
} from './physics';
import { INTENSITY_PRESETS, SimParams } from './types';
import {
  createWaterState,
  measureWaveMetrics,
  resetWaterState,
  stepWater,
  triggerTsunami,
} from './water';

test('terrain transitions smoothly from ocean seabed to beach and hills', () => {
  assert.ok(getTerrainHeight(200) < -90, 'far ocean floor should be deep');
  assert.ok(Math.abs(getTerrainHeight(1015)) < 4, 'shoreline x=1015 should be near sea level 0');
  assert.ok(getTerrainHeight(1350) > 15, 'coastal town should sit above sea level');
  assert.ok(getTerrainHeight(1675) < -10, 'canal bed under bridge should sit below sea level');
  assert.ok(getTerrainHeight(2500) > 80, 'far right hillside should rise high');
});

test('shallow-water solver stays finite and stable across all intensity presets', () => {
  const presets = Object.keys(INTENSITY_PRESETS) as Array<keyof typeof INTENSITY_PRESETS>;
  for (const preset of presets) {
    const water = createWaterState();
    const params: SimParams = { ...INTENSITY_PRESETS[preset], simSpeed: 1 };
    triggerTsunami(water, params);

    for (let step = 0; step < 900; step++) {
      stepWater(water, 1 / 60);
    }

    for (let i = 0; i < water.n; i++) {
      assert.ok(Number.isFinite(water.depth[i]), `${preset}: depth[${i}] finite`);
      assert.ok(water.depth[i] >= 0, `${preset}: depth[${i}] non-negative`);
      assert.ok(Number.isFinite(water.vel[i]), `${preset}: vel[${i}] finite`);
    }
  }
});

test('tsunami drawback precedes crest, floods inland, and larger intensity floods deeper', () => {
  const runPreset = (preset: 'kecil' | 'ekstrem') => {
    const water = createWaterState();
    triggerTsunami(water, { ...INTENSITY_PRESETS[preset], simSpeed: 1 });

    // Early drawback check
    for (let s = 0; s < 40; s++) stepWater(water, 1 / 60);
    assert.equal(water.phase, 'drawback');

    // Run until peak flooding (~14 seconds)
    let maxFlood = 0;
    let maxWave = 0;
    for (let s = 0; s < 840; s++) {
      stepWater(water, 1 / 60);
      const m = measureWaveMetrics(water);
      if (m.floodDepthM > maxFlood) maxFlood = m.floodDepthM;
      if (m.maxWaveHeightM > maxWave) maxWave = m.maxWaveHeightM;
    }
    return { maxFlood, maxWave, water };
  };

  const small = runPreset('kecil');
  const extreme = runPreset('ekstrem');

  assert.ok(extreme.maxWave > small.maxWave + 3, 'extreme wave must be significantly taller than small');
  assert.ok(extreme.maxFlood > 1.5, 'extreme tsunami must noticeably flood inland');
  assert.ok(extreme.maxFlood > small.maxFlood, 'extreme flood depth must exceed small flood depth');

  // Verify recession occurs after pulse ends
  const endFlood = measureWaveMetrics(extreme.water).floodDepthM;
  for (let s = 0; s < 1400; s++) stepWater(extreme.water, 1 / 60);
  const laterFlood = measureWaveMetrics(extreme.water).floodDepthM;
  assert.ok(laterFlood < Math.max(endFlood, extreme.maxFlood), 'water should recede over time after wave pulse ends');
});

test('seawall reduces downstream inland flooding compared to unprotected beach', () => {
  const simulate = (withSeawall: boolean) => {
    resetRng(42);
    const water = createWaterState();
    const entities = [createEntity('house_small', 1240, 0)];
    if (withSeawall) {
      entities.push(createEntity('seawall', 1110, 0));
      entities.push(createEntity('seawall', 1138, 0));
    }
    const pool = createParticlePool();
    triggerTsunami(water, { ...INTENSITY_PRESETS.sedang, simSpeed: 1 });

    let maxBehindWall = 0;
    for (let s = 0; s < 650; s++) {
      stepEntitiesAndParticles(water, entities, [], pool, 1 / 60);
      stepWater(water, 1 / 60);
      const cellIdx = Math.floor(1240 / water.dx);
      if (water.depth[cellIdx] > maxBehindWall) maxBehindWall = water.depth[cellIdx];
    }
    return maxBehindWall;
  };

  const unprotected = simulate(false);
  const protectedDepth = simulate(true);
  assert.ok(unprotected > 10, 'unprotected town must experience flood');
  assert.ok(protectedDepth < unprotected, 'seawall must reduce peak flood behind it');
});

test('extreme wave damages buildings, detaches roofs, moves vehicles, and reset restores state', () => {
  resetRng(99);
  const water = createWaterState();
  const entities = createDefaultEntities();
  const pool = createParticlePool();
  const debris: ReturnType<typeof createDefaultEntities> extends never ? never : Array<any> = [];

  const boatBefore = entities.find((e) => e.kind === 'boat')!;
  const boatInitialX = boatBefore.x;

  triggerTsunami(water, { ...INTENSITY_PRESETS.ekstrem, simSpeed: 1 });
  for (let s = 0; s < 900; s++) {
    stepEntitiesAndParticles(water, entities, debris, pool, 1 / 60);
    stepWater(water, 1 / 60);
  }

  const tel = computeTelemetry(water, entities, 15);
  assert.ok(tel.damagedBuildings >= 1, `expected >=1 damaged building, got ${tel.damagedBuildings}`);
  assert.ok(tel.washedAwayObjects >= 1, `expected >=1 washed away object, got ${tel.washedAwayObjects}`);
  assert.ok(Math.abs(boatBefore.x - boatInitialX) > 40, 'boat should be pushed significantly by tsunami');

  // Verify clean water reset
  resetWaterState(water);
  const calmMetrics = measureWaveMetrics(water);
  assert.equal(water.phase, 'idle');
  assert.ok(calmMetrics.floodDepthM < 0.05, 'reset must clear inland floodwater');
});
