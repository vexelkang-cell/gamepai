import { HALF_TABLE_WIDTH, ShotType, SwipeSample, TABLE_LENGTH } from './types';
import { solveBallisticShot, solveServeVelocity } from './physics';

export interface GestureAnalysis {
  shotType: ShotType;
  dirX: number;
  dirY: number;
  speed: number;
  length: number;
  durationMs: number;
  angleRad: number;
  isSwipe: boolean;
  straightness: number;
}

export interface ShotLaunchParams {
  shotType: ShotType;
  vx: number;
  vy: number;
  vz: number;
  spinX: number;
  spinY: number;
  speedKmh: number;
  isServe: boolean;
}

/**
 * Analyze a recent sequence of pointer samples to classify the player's pingpong stroke.
 * Distinguishes:
 * - SMASH: very fast, short/direct upward punch
 * - TOPSPIN: controlled, sweeping/brushing upward stroke
 * - BACKSPIN: downward chop/slice stroke
 * - SIDESPIN KIRI / KANAN: dominant lateral sweep
 * - NORMAL: gentle tap/positioning contact
 */
export function analyzeGesture(samples: SwipeSample[]): GestureAnalysis {
  if (samples.length < 2) {
    return {
      shotType: 'normal',
      dirX: 0,
      dirY: -1,
      speed: 0,
      length: 0,
      durationMs: 0,
      angleRad: -Math.PI / 2,
      isSwipe: false,
      straightness: 1,
    };
  }

  // Focus on the most recent 180ms stroke window so slow repositioning before a flick
  // doesn't dilute swipe speed or corrupt the detected angle.
  const latest = samples[samples.length - 1];
  const windowMs = 190;
  let startIdx = samples.length - 2;
  while (startIdx > 0 && latest.t - samples[startIdx].t < windowMs) {
    startIdx -= 1;
  }

  const windowSamples = samples.slice(startIdx);
  const first = windowSamples[0];
  const dx = latest.x - first.x;
  const dy = latest.y - first.y;
  const displacement = Math.hypot(dx, dy);

  let length = 0;
  let peakSegmentSpeed = 0;
  for (let i = 1; i < windowSamples.length; i++) {
    const a = windowSamples[i - 1];
    const b = windowSamples[i];
    const segDist = Math.hypot(b.x - a.x, b.y - a.y);
    const segDt = Math.max(0.008, (b.t - a.t) / 1000);
    length += segDist;
    const segSpeed = segDist / segDt;
    if (segSpeed > peakSegmentSpeed) {
      peakSegmentSpeed = segSpeed;
    }
  }

  const durationMs = Math.max(8, latest.t - first.t);
  const avgSpeed = length / (durationMs / 1000);
  // Blend peak and average speed for responsive yet non-jittery classification
  const speed = avgSpeed * 0.6 + peakSegmentSpeed * 0.4;
  const straightness = length > 0.001 ? Math.min(1, displacement / length) : 1;

  if (displacement < 16 || speed < 170) {
    return {
      shotType: 'normal',
      dirX: displacement > 1 ? dx / displacement : 0,
      dirY: displacement > 1 ? dy / displacement : -1,
      speed,
      length,
      durationMs,
      angleRad: displacement > 1 ? Math.atan2(dy, dx) : -Math.PI / 2,
      isSwipe: false,
      straightness,
    };
  }

  const dirX = dx / displacement;
  const dirY = dy / displacement;
  const angleRad = Math.atan2(dy, dx);
  const absX = Math.abs(dirX);
  const absY = Math.abs(dirY);

  let shotType: ShotType = 'normal';

  // Downward chop -> BACKSPIN
  if (dirY > 0.42 && absY >= absX * 0.72) {
    shotType = 'backspin';
  }
  // Dominant lateral swipe -> SIDESPIN KIRI / KANAN
  else if (absX > 0.62 && absX > absY * 1.15 && speed >= 260) {
    shotType = dirX < 0 ? 'sidespin_left' : 'sidespin_right';
  }
  // Upward swipe -> differentiate SMASH (fast & punchy/direct) vs TOPSPIN (controlled/brushing)
  else if (dirY < -0.35) {
    const isFastSmash =
      speed >= 980 &&
      straightness >= 0.86 &&
      displacement >= 32 &&
      displacement <= 240 &&
      absY >= 0.6;

    if (isFastSmash) {
      shotType = 'smash';
    } else if (speed >= 260 && (displacement >= 34 || straightness < 0.94)) {
      // Check if strong diagonal brushing -> allow slight sidespin mix later
      shotType = 'topspin';
    } else {
      shotType = 'normal';
    }
  } else {
    shotType = 'normal';
  }

  return {
    shotType,
    dirX,
    dirY,
    speed,
    length,
    durationMs,
    angleRad,
    isSwipe: true,
    straightness,
  };
}

/**
 * Convert a player gesture + ball contact position into physical 3D velocity & spin vectors.
 */
export function computePlayerShotLaunch(
  ballPos: { x: number; y: number; z: number },
  gesture: GestureAnalysis,
  isServe: boolean
): ShotLaunchParams {
  const { shotType, dirX, speed } = gesture;
  const speedNorm = Math.max(0, Math.min(1, (speed - 180) / 1100));

  // Aim laterally based on player contact position + gentle swipe horizontal steer
  let targetX = ballPos.x * 0.35 + dirX * 0.62;
  targetX = Math.max(-HALF_TABLE_WIDTH * 1.04, Math.min(HALF_TABLE_WIDTH * 1.04, targetX));

  if (isServe) {
    let spinX = 0;
    let spinY = 0;

    if (shotType === 'backspin') {
      spinY = -9.0;
    } else if (shotType === 'topspin' || shotType === 'smash') {
      spinY = 8.5;
    } else if (shotType === 'sidespin_left') {
      spinX = -10.0;
    } else if (shotType === 'sidespin_right') {
      spinX = 10.0;
    }

    const landingTargetX = Math.max(
      -HALF_TABLE_WIDTH * 0.78,
      Math.min(HALF_TABLE_WIDTH * 0.78, ballPos.x * 0.45 + dirX * 0.52)
    );

    const v = solveServeVelocity(
      { x: ballPos.x, y: Math.max(0.24, ballPos.y), z: Math.max(0.06, ballPos.z) },
      landingTargetX,
      'player',
      spinX,
      spinY
    );
    const speedKmh = Math.round(Math.hypot(v.vx, v.vy, v.vz) * 11.2);
    const serveType: ShotType = shotType === 'smash' ? 'topspin' : shotType;

    return {
      shotType: serveType,
      vx: v.vx,
      vy: v.vy,
      vz: v.vz,
      spinX,
      spinY,
      speedKmh,
      isServe: true,
    };
  }

  let spinX = 0;
  let spinY = 0;
  let targetZ = TABLE_LENGTH * 0.74;
  let flightTime = 0.62;

  switch (shotType) {
    case 'smash': {
      // Blazing fast flat/slightly topspin kill shot deep into AI corner
      flightTime = 0.35 - speedNorm * 0.05;
      targetZ = TABLE_LENGTH * (0.80 + speedNorm * 0.14);
      spinY = 3.2;
      spinX = dirX * 2.2;
      // High-power edge risk if wildly angled
      targetX = ballPos.x * 0.22 + dirX * 0.92;
      break;
    }
    case 'topspin': {
      // Fast aggressive dipping topspin drive with heavy forward kick
      flightTime = 0.48 - speedNorm * 0.06;
      targetZ = TABLE_LENGTH * (0.78 + speedNorm * 0.11);
      spinY = 10.5 + speedNorm * 4.5;
      spinX = dirX * 3.8;
      targetX = ballPos.x * 0.28 + dirX * 0.74;
      break;
    }
    case 'backspin': {
      // Floating, biting chop that lands shorter and checks hard on bounce
      flightTime = 0.74;
      targetZ = TABLE_LENGTH * (0.59 + speedNorm * 0.12);
      spinY = -(10.0 + speedNorm * 4.2);
      spinX = dirX * 2.2;
      targetX = ballPos.x * 0.35 + dirX * 0.56;
      break;
    }
    case 'sidespin_left': {
      // Curves hard left and jumps further left after hitting table
      flightTime = 0.58 - speedNorm * 0.06;
      targetZ = TABLE_LENGTH * 0.74;
      spinX = -(11.5 + speedNorm * 4.5);
      spinY = 2.6;
      // Aim slightly right of desired landing so Magnus curves it back across table!
      targetX = Math.max(-HALF_TABLE_WIDTH * 0.75, Math.min(HALF_TABLE_WIDTH * 0.92, ballPos.x * 0.3 + 0.22));
      break;
    }
    case 'sidespin_right': {
      // Curves hard right and jumps further right after hitting table
      flightTime = 0.58 - speedNorm * 0.06;
      targetZ = TABLE_LENGTH * 0.74;
      spinX = 11.5 + speedNorm * 4.5;
      spinY = 2.6;
      targetX = Math.max(-HALF_TABLE_WIDTH * 0.92, Math.min(HALF_TABLE_WIDTH * 0.75, ballPos.x * 0.3 - 0.22));
      break;
    }
    case 'normal':
    default: {
      flightTime = 0.64 - speedNorm * 0.06;
      targetZ = TABLE_LENGTH * 0.70;
      spinY = 1.4;
      spinX = dirX * 1.4;
      targetX = ballPos.x * 0.3 + dirX * 0.45;
      break;
    }
  }

  // Clamp slightly wider than table so extreme shots can realistically clip or go slightly out
  targetX = Math.max(-HALF_TABLE_WIDTH * 1.12, Math.min(HALF_TABLE_WIDTH * 1.12, targetX));
  // Use actual contact depth (including reaching forward near the net!)
  const safeStart = {
    x: ballPos.x,
    y: Math.max(0.14, ballPos.y),
    z: Math.max(-0.24, Math.min(TABLE_LENGTH * 0.5 - 0.14, ballPos.z)),
  };

  // Scale flight time proportionally when striking a short ball close to the net
  const travelZ = Math.max(0.55, targetZ - safeStart.z);
  const distRatio = Math.max(0.42, Math.min(1.15, travelZ / (TABLE_LENGTH * 0.72)));
  const scaledFlightTime = Math.max(0.28, flightTime * Math.pow(distRatio, 0.72));

  const vel = solveBallisticShot(safeStart, { x: targetX, z: targetZ }, scaledFlightTime, spinX, spinY);

  // Scale minimum upward clearance so short net returns don't moonball out long
  const baseMinVy = shotType === 'smash' ? 0.55 : shotType === 'backspin' ? 2.25 : 1.55;
  const minVy = shotType === 'smash' ? Math.max(0.45, baseMinVy * distRatio) : Math.max(1.15, baseMinVy * distRatio);
  const vy = Math.max(minVy, vel.vy);

  const rawSpeed = Math.hypot(vel.vx, vy, vel.vz);
  const speedKmh = Math.round(
    shotType === 'smash' ? Math.max(92, Math.min(138, rawSpeed * 13.5)) : rawSpeed * 11.8
  );

  return {
    shotType,
    vx: vel.vx,
    vy,
    vz: vel.vz,
    spinX,
    spinY,
    speedKmh,
    isServe: false,
  };
}
