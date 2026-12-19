import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canShiftToGear,
  createInitialVehicleState,
  evaluateParkingAccuracy,
  nextGear,
  stepVehiclePhysics,
} from './physics';
import { calculateEvaluation, getLessonById, getNextLessonId } from './lessons';
import { PARKING_BAYS, buildStaticColliders, groundHeightAt, isPointOnRoad } from './worldData';

const neutralInputs = {
  throttle: 0,
  brake: 0,
  steerLeft: 0,
  steerRight: 0,
  handbrake: false,
  horn: false,
};

test('car cannot move while transmission is in P', () => {
  const car = createInitialVehicleState(3, 46, 0, true, 'P', false);
  const { rects, circles } = buildStaticColliders();
  for (let i = 0; i < 40; i++) {
    stepVehiclePhysics(car, { ...neutralInputs, throttle: 1 }, 0.03, rects, circles, []);
  }
  assert.equal(car.speed, 0);
  assert.equal(car.z, 46);
});

test('car accelerates gradually in D and slows naturally with brake', () => {
  const car = createInitialVehicleState(3, 46, 0, true, 'D', false);
  const { rects, circles } = buildStaticColliders();
  stepVehiclePhysics(car, { ...neutralInputs, throttle: 1 }, 0.03, rects, circles, []);
  assert.ok(car.speed > 0 && car.speed < 0.5, 'acceleration must be gradual, not instant');

  for (let i = 0; i < 60; i++) {
    stepVehiclePhysics(car, { ...neutralInputs, throttle: 1 }, 0.03, rects, circles, []);
  }
  const cruisingSpeed = car.speed;
  assert.ok(cruisingSpeed > 4.0, 'car should gain substantial speed after holding gas');
  assert.ok(car.z < 46, 'car in D facing heading=0 must move North (-Z)');

  for (let i = 0; i < 20; i++) {
    stepVehiclePhysics(car, { ...neutralInputs, brake: 1 }, 0.03, rects, circles, []);
  }
  assert.ok(car.speed < cruisingSpeed, 'braking must decrease speed');
});

test('car reverses only when transmission is R', () => {
  const car = createInitialVehicleState(24, 34, 0, true, 'R', false);
  const { rects, circles } = buildStaticColliders();
  for (let i = 0; i < 40; i++) {
    stepVehiclePhysics(car, { ...neutralInputs, throttle: 1 }, 0.03, rects, circles, []);
  }
  assert.ok(car.speed < -1.0, 'speed must be negative in R');
  assert.ok(car.z > 34, 'car facing North must move South (+Z) when reversing');
});

test('steering left turns heading CCW and curves trajectory left (-X)', () => {
  const car = createInitialVehicleState(3, 46, 0, true, 'D', false);
  const { rects, circles } = buildStaticColliders();
  for (let i = 0; i < 50; i++) {
    stepVehiclePhysics(
      car,
      { ...neutralInputs, throttle: 0.7, steerLeft: 1 },
      0.03,
      rects,
      circles,
      []
    );
  }
  assert.ok(car.heading > 0.15, 'steering left increases heading angle');
  assert.ok(car.x < 3, 'car turns left toward -X');
});

test('transmission safety prevents shifting into P or R at speed', () => {
  assert.equal(canShiftToGear('P', 6.0), false);
  assert.equal(canShiftToGear('R', 5.0), false);
  assert.equal(canShiftToGear('N', 6.0), true);
  assert.equal(canShiftToGear('P', 0.4), true);
  assert.equal(nextGear('D', 5.0), 'N');
});

test('parking accuracy gives high score when centered and aligned inside bay', () => {
  const bay = PARKING_BAYS.find((b) => b.id === 'bay_straight')!;
  const perfectCar = createInitialVehicleState(bay.x, bay.z, bay.heading, true, 'P', true);
  const good = evaluateParkingAccuracy(perfectCar, bay);
  assert.equal(good.inBay, true);
  assert.ok(good.score >= 95, `expected near-perfect score, got ${good.score}`);

  const badCar = createInitialVehicleState(bay.x + 4, bay.z + 2, 0.7, true, 'P', true);
  const bad = evaluateParkingAccuracy(badCar, bay);
  assert.equal(bad.inBay, false);
  assert.ok(bad.score < 60, `expected low score when outside bay, got ${bad.score}`);
});

test('world hill ramp has elevated peak and spawn point sits on open road', () => {
  assert.equal(isPointOnRoad(3.0, 46.0), true);
  assert.ok(groundHeightAt(60, -30) > 2.2, 'east hill ramp should peak above 2.2m');
  assert.equal(groundHeightAt(3, 46), 0);
});

test('collision detection stops vehicle against parked cars', () => {
  const car = createInitialVehicleState(36.4, 41.5, 0, true, 'D', false);
  const { rects, circles } = buildStaticColliders();
  let hit = false;
  for (let i = 0; i < 80; i++) {
    const res = stepVehiclePhysics(car, { ...neutralInputs, throttle: 1 }, 0.03, rects, circles, []);
    if (res.collided) {
      hit = true;
      break;
    }
  }
  assert.equal(hit, true, 'driving into parked car must register collision');
});

test('lesson evaluation scores properly and navigates to next lesson', () => {
  const res = calculateEvaluation({
    lessonId: 'mode5_straight',
    durationSec: 25,
    collisions: 0,
    signalCompliance: 100,
    redLightViolations: 0,
    overspeedSeconds: 0,
    hardBrakeCount: 0,
    parkingScore: 96,
  });
  assert.equal(res.passed, true);
  assert.equal(res.grade, 'A');
  assert.ok(getNextLessonId('mode1_intro') === 'mode2_start');
  assert.equal(getLessonById('mode5_parallel').parkingBayId, 'bay_parallel');
});
