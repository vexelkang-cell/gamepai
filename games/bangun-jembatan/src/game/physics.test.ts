import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, createInitialBlueprint, getSpanGeometry } from './levels';
import { DECK_Y, UNIT_PX } from './materials';
import {
  buildTestTrussBlueprint,
  calculateBlueprintCost,
  calculateStars,
  canPlaceBeam,
  createSimulation,
  stepSimulation,
} from './physics';

test('inventory and max length rules reject invalid placements', () => {
  const level = LEVELS[0];
  const bp = createInitialBlueprint(level);
  const tooLong = canPlaceBeam(bp, level, 'steel_short', 0, 0, 180, 0);
  assert.equal(tooLong.ok, false);

  const valid = canPlaceBeam(bp, level, 'steel_short', 0, 0, UNIT_PX, 0);
  assert.equal(valid.ok, true);
});

test('star rating awards 3, 2, 1, or 0 based on outcome, budget, and damage', () => {
  const level = LEVELS[0];
  assert.equal(calculateStars('failed', 100, level, 0), 0);
  assert.equal(calculateStars('success', level.threeStarBudget, level, 0), 3);
  assert.equal(calculateStars('success', level.twoStarBudget, level, 15), 2);
  assert.equal(calculateStars('success', level.budget, level, 40), 1);
});

test('Level 1 reinforced truss carries bicycle safely to victory', () => {
  const level = LEVELS[0];
  const bp = buildTestTrussBlueprint(level, true);
  const sim = createSimulation(bp, level);

  for (let i = 0; i < 600; i++) {
    stepSimulation(sim, level, 1 / 60);
    if (sim.outcome !== 'none' && sim.outcomeDelay <= 0) break;
  }

  assert.equal(sim.outcome, 'success', `Expected success, got ${sim.outcome} (${sim.failReason}), broken=${sim.brokenCount}, maxStress=${sim.peakStressGlobal.toFixed(2)}`);
  assert.ok(sim.maxLoadKg > 0, 'Bridge must register vehicle load');
  assert.equal(sim.brokenCount, 0, 'Well-braced truss should not break');
});

test('Unbraced road deck collapses under heavy car (Level 6)', () => {
  const level = LEVELS[5]; // car_large, 5 units
  const bp = buildTestTrussBlueprint(level, false); // road deck only, NO support truss!
  const sim = createSimulation(bp, level);

  for (let i = 0; i < 600; i++) {
    stepSimulation(sim, level, 1 / 60);
    if (sim.outcome === 'failed') break;
  }

  assert.equal(sim.outcome, 'failed', 'Unbraced road deck must fail under large car');
  assert.ok(sim.brokenCount > 0 || sim.vehicles[0].fell, 'Expected broken beams or vehicle falling');
});

test('Level 3 reinforced Warren-style truss holds small car', () => {
  const level = LEVELS[2]; // car_small, 5 units
  const bp = buildTestTrussBlueprint(level, true);
  const sim = createSimulation(bp, level);

  for (let i = 0; i < 700; i++) {
    stepSimulation(sim, level, 1 / 60);
    if (sim.outcome !== 'none' && sim.outcomeDelay <= 0) break;
  }

  assert.equal(sim.outcome, 'success', `Expected Level 3 success, got ${sim.outcome} (${sim.failReason}), broken=${sim.brokenCount}, maxStress=${sim.peakStressGlobal.toFixed(2)}`);
  assert.ok(calculateBlueprintCost(bp.beams) > 0);
});

test('Cables go slack in compression (zero compressive force)', () => {
  const level = LEVELS[6];
  const { leftX } = getSpanGeometry(level);
  const bp = {
    nodes: [
      { id: 1, x: leftX, y: DECK_Y, fixed: true, anchorKind: 'deck' as const },
      { id: 2, x: leftX + 2 * UNIT_PX, y: DECK_Y - UNIT_PX, fixed: false },
    ],
    beams: [
      { id: 1, a: 1, b: 2, material: 'cable' as const },
    ],
  };
  const sim = createSimulation(bp, level);
  // Push free node slightly closer to fixed node (compression)
  sim.nodes[1].x -= 10;
  sim.nodes[1].prevX = sim.nodes[1].x;
  stepSimulation(sim, level, 1 / 60);
  assert.ok(sim.beams[0].force >= 0, 'Cable must never sustain negative (compressive) force');
});
