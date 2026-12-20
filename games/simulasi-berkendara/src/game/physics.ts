import type {
  CircleCollider,
  ControlInputs,
  GearMode,
  ParkingAccuracy,
  ParkingBay,
  RectCollider,
  VehicleState,
} from './types';
import { WORLD_HALF_EXTENT, groundHeightAt, isPointOnRoad, roadSlopeAlong } from './worldData';

export const CAR_RADIUS = 1.05; // collision proxy radius around center
export const CAR_HALF_LENGTH = 2.15;
export const CAR_HALF_WIDTH = 0.92;
export const WHEELBASE = 2.68; // meters between front & rear axles
export const MAX_STEER_ANGLE = 0.56; // ~32 degrees
export const MAX_FORWARD_SPEED = 25.0; // ~90 km/h
export const MAX_REVERSE_SPEED = 7.5; // ~27 km/h

export function createInitialVehicleState(
  x = 3.0,
  z = 46.0,
  heading = 0,
  engineOn = false,
  gear: GearMode = 'P',
  handbrake = true
): VehicleState {
  const y = groundHeightAt(x, z);
  return {
    x,
    y,
    z,
    heading,
    speed: 0,
    steerAngle: 0,
    wheelRotation: 0,
    rpm: engineOn ? 850 : 0,
    fuel: 86,
    gear,
    engineOn,
    handbrake,
    signal: 'off',
    headlights: false,
    braking: false,
    pitch: 0,
    roll: 0,
    bumpOffset: 0,
    roadSlope: roadSlopeAlong(x, z, heading),
    lastImpactSpeed: 0,
    distanceTraveled: 0,
    rearDistance: 12,
    frontDistance: 12,
  };
}

export function normalizeAngle(rad: number): number {
  let a = rad % (Math.PI * 2);
  if (a > Math.PI) a -= Math.PI * 2;
  if (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function nextGear(current: GearMode, speedMs: number): GearMode {
  const order: GearMode[] = ['P', 'R', 'N', 'D'];
  const idx = order.indexOf(current);
  // Require near-stop before shifting into P or R from moving forward
  if (Math.abs(speedMs) > 1.8) {
    if (current === 'D') return 'N';
    if (current === 'N') return 'D';
    return current;
  }
  return order[(idx + 1) % order.length];
}

export function canShiftToGear(target: GearMode, speedMs: number): boolean {
  if (target === 'P' || target === 'R') {
    return Math.abs(speedMs) <= 2.2;
  }
  return true;
}

export interface PhysicsStepResult {
  collided: boolean;
  impactSpeed: number;
  offRoad: boolean;
  colliderKind?: string;
}

/**
 * Step vehicle physics deterministically with realistic acceleration,
 * inertia, braking, steering radius, transmission rules, hill gravity,
 * tire friction, suspension pitch/roll, and collision response.
 */
export function stepVehiclePhysics(
  state: VehicleState,
  inputs: ControlInputs,
  dt: number,
  rectColliders: RectCollider[],
  circleColliders: CircleCollider[],
  dynamicVehicles: Array<{ x: number; z: number; radius: number }>,
  steerSensitivity = 1.0,
  elapsedTime = 0
): PhysicsStepResult {
  const clampedDt = Math.min(Math.max(dt, 0.001), 0.05);
  state.lastImpactSpeed = 0;

  // Steering input (-1 right, +1 left)
  const steerTargetInput = (inputs.steerLeft - inputs.steerRight) * Math.max(0.6, Math.min(1.5, steerSensitivity));
  const steerTargetAngle = Math.max(-MAX_STEER_ANGLE, Math.min(MAX_STEER_ANGLE, steerTargetInput * MAX_STEER_ANGLE));
  const steerRate = Math.abs(steerTargetAngle) > Math.abs(state.steerAngle) ? 2.6 : 3.8;
  const maxStep = steerRate * clampedDt;
  if (state.steerAngle < steerTargetAngle) {
    state.steerAngle = Math.min(steerTargetAngle, state.steerAngle + maxStep);
  } else {
    state.steerAngle = Math.max(steerTargetAngle, state.steerAngle - maxStep);
  }

  // Slight self-centering when moving and no steer input
  if (Math.abs(steerTargetInput) < 0.05 && Math.abs(state.speed) > 0.5) {
    const returnRate = (1.5 + Math.min(2.5, Math.abs(state.speed) * 0.15)) * clampedDt;
    if (Math.abs(state.steerAngle) <= returnRate) {
      state.steerAngle = 0;
    } else {
      state.steerAngle -= Math.sign(state.steerAngle) * returnRate;
    }
  }

  const offRoad = !isPointOnRoad(state.x, state.z);
  const surfaceDrag = offRoad ? 0.55 : 0.16;
  const prevSpeed = state.speed;
  const slope = roadSlopeAlong(state.x, state.z, state.heading);
  state.roadSlope = slope;

  const isHandbrakeActive = state.handbrake || inputs.handbrake;
  const brakeInput = inputs.brake;
  const throttleInput = state.engineOn && state.fuel > 0 ? inputs.throttle : 0;

  let accel = 0;
  // Gravity component along car forward axis (+slope = uphill, pulls backward)
  accel -= Math.sin(slope) * 6.2;

  if (state.gear === 'P') {
    // Transmission Park mechanically locks wheels
    if (Math.abs(state.speed) > 0.01) {
      const lockDecel = 14.0 * clampedDt;
      state.speed = Math.abs(state.speed) <= lockDecel ? 0 : state.speed - Math.sign(state.speed) * lockDecel;
    } else {
      state.speed = 0;
    }
    accel = 0;
  } else {
    // Drive / Reverse / Neutral engine torque
    if (state.gear === 'D' && state.engineOn && state.fuel > 0) {
      if (state.speed >= -0.3) {
        // Progressive torque curve: responsive off-the-line, tapers at higher speeds
        const speedRatio = Math.max(0, state.speed) / MAX_FORWARD_SPEED;
        const driveAccel = 5.8 * (1 - 0.58 * speedRatio) * throttleInput;
        // Gentle automatic transmission creep when D is engaged and brake not pressed
        const creep = throttleInput < 0.05 && brakeInput < 0.1 && !isHandbrakeActive && state.speed < 1.8 ? 0.75 : 0;
        accel += driveAccel + creep;
      } else {
        // Moving backwards while in D: gentle engine braking forward
        accel += throttleInput * 5.2;
      }
    } else if (state.gear === 'R' && state.engineOn && state.fuel > 0) {
      if (state.speed <= 0.3) {
        const revRatio = Math.max(0, -state.speed) / MAX_REVERSE_SPEED;
        const revAccel = 3.8 * (1 - 0.52 * revRatio) * throttleInput;
        const creep = throttleInput < 0.05 && brakeInput < 0.1 && !isHandbrakeActive && state.speed > -1.3 ? 0.5 : 0;
        accel -= revAccel + creep;
      } else {
        accel -= throttleInput * 4.8;
      }
    }

    // Apply aerodynamic + rolling friction
    const aeroDrag = state.speed * Math.abs(state.speed) * 0.0045;
    accel -= state.speed * surfaceDrag + aeroDrag;

    // Integrate engine + drag acceleration
    state.speed += accel * clampedDt;

    // Apply braking force smoothly (natural deceleration)
    const totalBrakeDecel = brakeInput * 9.5 + (isHandbrakeActive ? 11.5 : 0);
    if (totalBrakeDecel > 0) {
      const dec = totalBrakeDecel * clampedDt;
      if (Math.abs(state.speed) <= dec) {
        state.speed = 0;
      } else {
        state.speed -= Math.sign(state.speed) * dec;
      }
    }

    // Prevent D from rolling backwards uncontrollably from idle, or R going forward
    if (state.gear === 'D' && state.speed < -0.5 && slope < 0.02) {
      state.speed = Math.max(-0.5, state.speed + 4.0 * clampedDt);
    }
    if (state.gear === 'R' && state.speed > 0.5 && slope > -0.02) {
      state.speed = Math.min(0.5, state.speed - 4.0 * clampedDt);
    }

    // Clamp max speeds
    state.speed = Math.max(-MAX_REVERSE_SPEED, Math.min(MAX_FORWARD_SPEED, state.speed));
  }

  state.braking = brakeInput > 0.1 || isHandbrakeActive;

  // Bicycle model steering kinematics (turning radius depends on steering angle & wheelbase)
  if (Math.abs(state.speed) > 0.02) {
    // Reduce effective steer angle slightly at high speed for stability
    const speedFactor = 1 / (1 + Math.abs(state.speed) * 0.028);
    const effectiveSteer = state.steerAngle * (0.5 + 0.5 * speedFactor);
    const angularVel = (state.speed / WHEELBASE) * Math.tan(effectiveSteer);
    state.heading = normalizeAngle(state.heading + angularVel * clampedDt);
  }

  // Forward displacement (-sin(h), -cos(h))
  const forwardX = -Math.sin(state.heading);
  const forwardZ = -Math.cos(state.heading);
  const prevX = state.x;
  const prevZ = state.z;
  state.x += forwardX * state.speed * clampedDt;
  state.z += forwardZ * state.speed * clampedDt;

  // Soft outer world boundary clamp
  const maxBound = WORLD_HALF_EXTENT - 18;
  let collided = false;
  let impactSpeed = 0;
  let colliderKind: string | undefined;

  if (Math.abs(state.x) > maxBound) {
    state.x = Math.sign(state.x) * maxBound;
    if (Math.abs(state.speed) > 0.5) {
      collided = true;
      impactSpeed = Math.abs(state.speed);
      colliderKind = 'barrier';
    }
    state.speed *= -0.15;
  }
  if (Math.abs(state.z) > maxBound) {
    state.z = Math.sign(state.z) * maxBound;
    if (Math.abs(state.speed) > 0.5) {
      collided = true;
      impactSpeed = Math.abs(state.speed);
      colliderKind = 'barrier';
    }
    state.speed *= -0.15;
  }

  // Two-point front/rear bumper circle collision proxies for realistic car length response
  const probeOffsets = [-1.15, 1.15];

  for (const rect of rectColliders) {
    for (const offset of probeOffsets) {
      const px = state.x + forwardX * offset;
      const pz = state.z + forwardZ * offset;
      const closestX = Math.max(rect.x - rect.halfW, Math.min(px, rect.x + rect.halfW));
      const closestZ = Math.max(rect.z - rect.halfD, Math.min(pz, rect.z + rect.halfD));
      const dx = px - closestX;
      const dz = pz - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < CAR_RADIUS * CAR_RADIUS) {
        const dist = Math.sqrt(distSq) || 0.001;
        const pen = CAR_RADIUS - dist;
        state.x += (dx / dist) * pen;
        state.z += (dz / dist) * pen;
        const spd = Math.abs(state.speed);
        if (spd > 0.45 && spd > impactSpeed) {
          collided = true;
          impactSpeed = spd;
          colliderKind = rect.kind;
        }
        state.speed *= -0.18;
      }
    }
  }

  for (const circle of circleColliders) {
    const minDist = CAR_RADIUS + circle.radius;
    for (const offset of probeOffsets) {
      const px = state.x + forwardX * offset;
      const pz = state.z + forwardZ * offset;
      const dx = px - circle.x;
      const dz = pz - circle.z;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist) {
        const dist = Math.sqrt(distSq) || 0.001;
        const pen = minDist - dist;
        state.x += (dx / dist) * pen;
        state.z += (dz / dist) * pen;
        const spd = Math.abs(state.speed);
        if (spd > 0.45 && spd > impactSpeed) {
          collided = true;
          impactSpeed = spd;
          colliderKind = circle.kind;
        }
        state.speed *= -0.18;
      }
    }
  }

  for (const v of dynamicVehicles) {
    const minDist = CAR_RADIUS + v.radius;
    for (const offset of probeOffsets) {
      const px = state.x + forwardX * offset;
      const pz = state.z + forwardZ * offset;
      const dx = px - v.x;
      const dz = pz - v.z;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist) {
        const dist = Math.sqrt(distSq) || 0.001;
        const pen = minDist - dist;
        state.x += (dx / dist) * pen;
        state.z += (dz / dist) * pen;
        const spd = Math.abs(state.speed);
        if (spd > 0.4 && spd > impactSpeed) {
          collided = true;
          impactSpeed = spd;
          colliderKind = 'traffic';
        }
        state.speed *= -0.15;
      }
    }
  }

  // Update ground height & distance traveled
  state.y = groundHeightAt(state.x, state.z);
  state.distanceTraveled += Math.hypot(state.x - prevX, state.z - prevZ);
  state.wheelRotation += (state.speed / 0.34) * clampedDt;

  // Engine RPM simulation (automatic transmission virtual gears)
  if (!state.engineOn || state.fuel <= 0) {
    state.rpm = Math.max(0, state.rpm - 1800 * clampedDt);
  } else {
    const absSpd = Math.abs(state.speed);
    let targetRpm = 850;
    if (state.gear === 'P' || state.gear === 'N') {
      targetRpm = 850 + throttleInput * 3400;
    } else if (state.gear === 'R') {
      targetRpm = 900 + absSpd * 340 + throttleInput * 750;
    } else {
      // Simulate 4-speed auto shifts
      const kmh = absSpd * 3.6;
      if (kmh < 22) targetRpm = 950 + (kmh / 22) * 2600 + throttleInput * 650;
      else if (kmh < 45) targetRpm = 1400 + ((kmh - 22) / 23) * 2400 + throttleInput * 600;
      else if (kmh < 70) targetRpm = 1700 + ((kmh - 45) / 25) * 2300 + throttleInput * 500;
      else targetRpm = 2200 + ((kmh - 70) / 30) * 2600 + throttleInput * 450;
    }
    targetRpm = Math.min(6200, targetRpm);
    state.rpm += (targetRpm - state.rpm) * Math.min(1, clampedDt * 8);
    // Gentle fuel usage
    state.fuel = Math.max(0, state.fuel - (0.002 + throttleInput * 0.012) * clampedDt);
  }

  // Suspension pitch (squat under accel, dive under brake) + roll (cornering)
  const longAccel = (state.speed - prevSpeed) / clampedDt;
  const targetPitch = slope + Math.max(-0.045, Math.min(0.045, longAccel * 0.0065));
  const targetRoll = Math.max(-0.055, Math.min(0.055, -state.steerAngle * state.speed * 0.009));
  state.pitch += (targetPitch - state.pitch) * Math.min(1, clampedDt * 8.5);
  state.roll += (targetRoll - state.roll) * Math.min(1, clampedDt * 8.5);

  // Subtle road vibration & bump effect
  const bumpAmp = (offRoad ? 0.032 : 0.006) * Math.min(1, Math.abs(state.speed) / 6);
  const targetBump =
    Math.sin(elapsedTime * 19 + state.x * 0.7) * bumpAmp +
    Math.cos(elapsedTime * 31 + state.z * 0.9) * bumpAmp * 0.5;
  state.bumpOffset += (targetBump - state.bumpOffset) * Math.min(1, clampedDt * 18);

  // Compute approximate front & rear sensor distances (for reverse camera parking guide)
  state.rearDistance = computeSensorDistance(
    state.x,
    state.z,
    state.heading + Math.PI,
    CAR_HALF_LENGTH,
    rectColliders,
    circleColliders,
    dynamicVehicles
  );
  state.frontDistance = computeSensorDistance(
    state.x,
    state.z,
    state.heading,
    CAR_HALF_LENGTH,
    rectColliders,
    circleColliders,
    dynamicVehicles
  );

  if (collided) {
    state.lastImpactSpeed = impactSpeed;
  }

  return { collided, impactSpeed, offRoad, colliderKind };
}

function computeSensorDistance(
  x: number,
  z: number,
  dirAngle: number,
  startOffset: number,
  rects: RectCollider[],
  circles: CircleCollider[],
  vehicles: Array<{ x: number; z: number; radius: number }>
): number {
  const dx = -Math.sin(dirAngle);
  const dz = -Math.cos(dirAngle);
  const maxDist = 10.0;
  const step = 0.45;
  for (let d = 0; d <= maxDist; d += step) {
    const px = x + dx * (startOffset + d);
    const pz = z + dz * (startOffset + d);
    for (const r of rects) {
      if (Math.abs(px - r.x) < r.halfW + 0.55 && Math.abs(pz - r.z) < r.halfD + 0.55) {
        return d;
      }
    }
    for (const c of circles) {
      if (Math.hypot(px - c.x, pz - c.z) < c.radius + 0.55) {
        return d;
      }
    }
    for (const v of vehicles) {
      if (Math.hypot(px - v.x, pz - v.z) < v.radius + 0.55) {
        return d;
      }
    }
  }
  return maxDist;
}

/**
 * Evaluate parking precision inside a target ParkingBay.
 */
export function evaluateParkingAccuracy(
  vehicle: VehicleState,
  bay: ParkingBay
): ParkingAccuracy {
  const dx = vehicle.x - bay.x;
  const dz = vehicle.z - bay.z;

  // Transform offset into bay local coordinates (forward = -sin(h), -cos(h); right = cos(h), -sin(h))
  const cosB = Math.cos(bay.heading);
  const sinB = Math.sin(bay.heading);
  const localRight = dx * cosB - dz * sinB;
  const localForward = -dx * sinB - dz * cosB;

  const allowedHalfW = bay.width / 2 - CAR_HALF_WIDTH + 0.45;
  const allowedHalfL = bay.length / 2 - CAR_HALF_LENGTH + 0.55;

  const inBayX = Math.abs(localRight) <= allowedHalfW + 0.35;
  const inBayZ = Math.abs(localForward) <= allowedHalfL + 0.45;
  const inBay = inBayX && inBayZ;

  // Check orientation (allow exact target heading, or 180deg only for non-reverse straight/box bays)
  let rawAngleDiff = Math.abs(normalizeAngle(vehicle.heading - bay.heading));
  if (!bay.requiresReverse) {
    rawAngleDiff = Math.min(rawAngleDiff, Math.abs(Math.PI - rawAngleDiff));
  }
  const angleOffsetDeg = (rawAngleDiff * 180) / Math.PI;
  const positionOffsetM = Math.hypot(localRight, localForward);

  const linePenalty =
    Math.max(0, Math.abs(localRight) - Math.max(0.25, bay.width / 2 - CAR_HALF_WIDTH)) * 28 +
    Math.max(0, Math.abs(localForward) - Math.max(0.3, bay.length / 2 - CAR_HALF_LENGTH)) * 22;

  const anglePenalty = Math.max(0, angleOffsetDeg - 4) * 1.4;
  const score = Math.max(0, Math.min(100, Math.round(100 - linePenalty - anglePenalty - (inBay ? 0 : 30))));

  let feedback = 'Arahkan kendaraan ke dalam kotak parkir.';
  if (inBay && angleOffsetDeg <= 10 && positionOffsetM <= 0.6) {
    feedback = 'Posisi sangat presisi! Hentikan, pindah ke P & aktifkan rem tangan.';
  } else if (inBay && angleOffsetDeg <= 16) {
    feedback = 'Sudah di dalam garis. Luruskan setir dan hentikan mobil.';
  } else if (inBay) {
    feedback = 'Sudut mobil masih miring terhadap garis parkir.';
  } else if (positionOffsetM < 6.5) {
    if (Math.abs(localRight) > allowedHalfW) {
      feedback = localRight > 0 ? 'Terlalu ke kanan dari kotak parkir.' : 'Terlalu ke kiri dari kotak parkir.';
    } else if (Math.abs(localForward) > allowedHalfL) {
      feedback = localForward > 0 ? 'Terlalu maju dari kotak parkir.' : 'Terlalu mundur dari kotak parkir.';
    }
  }

  return {
    inBay,
    positionOffsetM: Number(positionOffsetM.toFixed(2)),
    angleOffsetDeg: Math.round(angleOffsetDeg),
    linePenalty: Math.round(linePenalty),
    score,
    feedback,
  };
}
