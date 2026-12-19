import test from 'node:test';
import assert from 'node:assert/strict';
import { CHALLENGES, OBJECT_DEFS, PLANETS, PLANET_MAP } from './data';
import {
  analyticalFallTime,
  analyticalImpactSpeed,
  computeThrowVelocity,
  createBody,
  evaluateChallengeProgress,
  resetBodyIdCounter,
  stepSimulation,
  type SimConfig,
} from './physics';

test('all 6 planets exist with exact requested gravity constants', () => {
  assert.equal(PLANETS.length, 6);
  assert.equal(PLANET_MAP.earth.gravity, 9.81);
  assert.equal(PLANET_MAP.venus.gravity, 8.87);
  assert.equal(PLANET_MAP.mercury.gravity, 3.70);
  assert.equal(PLANET_MAP.mars.gravity, 3.71);
  assert.equal(PLANET_MAP.jupiter.gravity, 24.79);
  assert.equal(PLANET_MAP.moon.gravity, 1.62);
});

test('at least 20 distinct physics objects are defined with valid properties', () => {
  assert.ok(OBJECT_DEFS.length >= 20, `Expected >=20 objects, got ${OBJECT_DEFS.length}`);
  const ids = new Set(OBJECT_DEFS.map((o) => o.id));
  assert.equal(ids.size, OBJECT_DEFS.length, 'Object IDs must be unique');
  for (const def of OBJECT_DEFS) {
    assert.ok(def.mass > 0, `${def.id} mass must be > 0`);
    assert.ok(def.restitution >= 0 && def.restitution <= 1, `${def.id} restitution out of range`);
    assert.ok(def.width > 0 && def.height > 0, `${def.id} size must be positive`);
  }
});

test('free-fall on Earth matches analytical s = 1/2 g t^2 and v = g t', () => {
  resetBodyIdCounter();
  const body = createBody('iron_ball', 3, 5 + 0.31);
  const config: SimConfig = {
    planetId: 'earth',
    chamberWidthMeters: 8,
    chamberHeightMeters: 10.5,
    airResistance: false,
  };

  for (let i = 0; i < 120; i++) {
    stepSimulation([body], 1 / 60, config, 1);
    if (body.hasLanded) break;
  }

  const expectedT = analyticalFallTime(5, 9.81);
  const expectedV = analyticalImpactSpeed(5, 9.81);
  assert.equal(body.hasLanded, true);
  assert.ok(
    Math.abs((body.firstLandTime ?? 0) - expectedT) < 0.06,
    `Expected t≈${expectedT.toFixed(3)}, got ${body.firstLandTime?.toFixed(3)}`
  );
  assert.ok(
    Math.abs(body.impactSpeed - expectedV) < 0.45,
    `Expected v≈${expectedV.toFixed(3)}, got ${body.impactSpeed.toFixed(3)}`
  );
});

test('compare gravity race: Jupiter lands before Earth, Earth before Mars, Mars before Moon', () => {
  const dropFromSix = (planetId: SimConfig['planetId']) => {
    const b = createBody('basketball', 2, 6.36);
    const cfg: SimConfig = {
      planetId,
      chamberWidthMeters: 6,
      chamberHeightMeters: 10.5,
      airResistance: false,
    };
    for (let i = 0; i < 360; i++) {
      stepSimulation([b], 1 / 60, cfg, 1);
      if (b.hasLanded) break;
    }
    return b.firstLandTime ?? Infinity;
  };

  const tJupiter = dropFromSix('jupiter');
  const tEarth = dropFromSix('earth');
  const tMars = dropFromSix('mars');
  const tMoon = dropFromSix('moon');

  assert.ok(tJupiter < tEarth, `Jupiter (${tJupiter}) should be faster than Earth (${tEarth})`);
  assert.ok(tEarth < tMars, `Earth (${tEarth}) should be faster than Mars (${tMars})`);
  assert.ok(tMars < tMoon, `Mars (${tMars}) should be faster than Moon (${tMoon})`);
});

test('basketball bounces significantly higher than bowling ball', () => {
  const simulateBounce = (defId: string) => {
    const b = createBody(defId, 3, 5.5);
    const cfg: SimConfig = {
      planetId: 'earth',
      chamberWidthMeters: 8,
      chamberHeightMeters: 10.5,
      airResistance: false,
    };
    for (let i = 0; i < 160; i++) {
      stepSimulation([b], 1 / 60, cfg, 1);
    }
    return b.maxBounceHeight;
  };

  const basketBounce = simulateBounce('basketball');
  const bowlingBounce = simulateBounce('bowling');
  assert.ok(basketBounce > bowlingBounce * 3, `Expected basketball (${basketBounce}) >> bowling (${bowlingBounce})`);
});

test('mass-accurate collision transfers higher velocity to lighter tennis ball', () => {
  const heavy = createBody('iron_ball', 2.0, 2.0);
  const light = createBody('tennis', 2.6, 2.0);
  heavy.vx = 6.0;
  light.vx = 0;

  const cfg: SimConfig = {
    planetId: 'moon',
    chamberWidthMeters: 10,
    chamberHeightMeters: 10.5,
    airResistance: false,
  };
  for (let i = 0; i < 4; i++) {
    stepSimulation([heavy, light], 1 / 60, cfg, 1);
  }

  assert.ok(light.vx > heavy.vx, `Light ball vx (${light.vx}) should exceed heavy ball vx (${heavy.vx})`);
});

test('objects never tunnel out of chamber even on Jupiter with max dt', () => {
  const boulder = createBody('boulder', 0.5, 9.5);
  boulder.vx = -25;
  boulder.vy = -30;
  const cfg: SimConfig = {
    planetId: 'jupiter',
    chamberWidthMeters: 6,
    chamberHeightMeters: 10.5,
    airResistance: false,
  };

  for (let i = 0; i < 120; i++) {
    stepSimulation([boulder], 0.05, cfg, 1);
    assert.ok(boulder.y >= 0.2, `Body tunneled below ground: y=${boulder.y}`);
    assert.ok(boulder.x >= 0.1 && boulder.x <= 6, `Body escaped walls: x=${boulder.x}`);
  }
});

test('computeThrowVelocity calculates capped flick vector accurately', () => {
  const vel = computeThrowVelocity([
    { x: 1.0, y: 2.0, t: 0.0 },
    { x: 1.5, y: 2.4, t: 0.05 },
  ]);
  assert.ok(vel.vx > 8 && vel.vx <= 18);
  assert.ok(vel.vy > 6 && vel.vy <= 18);
});

test('challenge evaluator marks bounce master complete after target bounces', () => {
  const bounceChallenge = CHALLENGES[0];
  const ball = createBody('tennis', 3, 7.2);
  ball.dropStartHeight = 7.0;
  ball.bounceCount = 4;
  const result = evaluateChallengeProgress(bounceChallenge, [ball], 8);
  assert.equal(result.complete, true);
});
