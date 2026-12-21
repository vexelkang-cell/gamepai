import {
  AIR_DRAG,
  BALL_RADIUS,
  CameraConfig,
  GRAVITY,
  HALF_TABLE_WIDTH,
  MAGNUS_LATERAL,
  MAGNUS_VERTICAL,
  NET_HEIGHT,
  NET_OVERHANG,
  NET_Z,
  PlayerSide,
  ProjectedPoint,
  SPIN_DECAY_AIR,
  TABLE_LENGTH,
  TABLE_RESTITUTION,
  BallState,
} from './types';

export interface PhysicsEvent {
  type: 'bounce_table' | 'net_hit' | 'out' | 'double_bounce' | 'wrong_serve_bounce' | 'missed_serve';
  side?: PlayerSide;
  x: number;
  y: number;
  z: number;
  intensity: number;
}

export function createInitialBall(): BallState {
  return {
    x: 0,
    y: 0.24,
    z: 0.12,
    vx: 0,
    vy: 0,
    vz: 0,
    spinX: 0,
    spinY: 0,
    rotX: 0,
    rotY: 0,
    rotZ: 0,
    active: false,
    isServe: false,
    serveType: 'normal',
    lastHitter: null,
    lastShotType: 'normal',
    lastShotSpeedKmh: 0,
    bouncesPlayerSide: 0,
    bouncesAiSide: 0,
    touchedNet: false,
    bouncesSinceHit: 0,
    lastBounce: null,
  };
}

/**
 * Compute camera parameters tailored for both mobile portrait and wide desktop viewports.
 * Player stands at z = 0 looking toward z = +2.74 (AI side).
 */
export function buildCameraConfig(viewportW: number, viewportH: number): CameraConfig {
  const aspect = viewportW / Math.max(1, viewportH);
  const isPortrait = aspect < 1.05;

  // Portrait phones use a higher, steeper camera and a taller screen projection.
  // This makes the table occupy the vertical play area instead of appearing as a
  // small island in the middle, while keeping the horizontal paddle control scale.
  const camX = 0;
  const camY = isPortrait ? 1.6 : 1.32;
  const camZ = isPortrait ? -0.3 : -1.68;
  const pitchRad = isPortrait ? 1.25 : 0.46;
  const verticalScale = isPortrait ? 1.1 : 1;

  const baseSpan = isPortrait
    ? viewportW * 0.92
    : Math.min(viewportW * 0.88, viewportH * 1.28);

  return {
    camX,
    camY,
    camZ,
    fovScale: baseSpan,
    centerX: viewportW * 0.5,
    centerY: viewportH * (isPortrait ? 0.70 : 0.49),
    verticalScale,
    pitchSin: Math.sin(pitchRad),
    pitchCos: Math.cos(pitchRad),
    viewportW,
    viewportH,
  };
}

/**
 * Pseudo-3D perspective projection from table world space (meters) to Canvas 2D CSS pixels.
 */
export function project3D(x: number, y: number, z: number, cam: CameraConfig): ProjectedPoint {
  const dx = x - cam.camX;
  const dy = y - cam.camY;
  const dz = z - cam.camZ;

  // Rotate camera downward around X axis (looking toward +z, -y)
  const relY = dy * cam.pitchCos + dz * cam.pitchSin;
  const depth = -dy * cam.pitchSin + dz * cam.pitchCos;

  if (depth <= 0.15) {
    return { x: cam.centerX, y: cam.centerY, scale: 0, depth, visible: false };
  }

  const scale = cam.fovScale / depth;
  return {
    x: cam.centerX + dx * scale,
    y: cam.centerY - relY * scale * cam.verticalScale,
    scale,
    depth,
    visible: true,
  };
}

/**
 * Inverse mapping from a screen pointer position to the player's hitting plane (x, y) at a given z depth.
 */
export function screenToWorldPlane(
  screenX: number,
  screenY: number,
  planeZ: number,
  cam: CameraConfig
): { x: number; y: number } {
  const nx = (screenX - cam.centerX) / cam.fovScale;
  const ny = (cam.centerY - screenY) / (cam.fovScale * cam.verticalScale);
  const dz = planeZ - cam.camZ;

  // Solve:
  // relY = dy * cos + dz * sin
  // depth = -dy * sin + dz * cos
  // ny = relY / depth
  const denom = cam.pitchCos + ny * cam.pitchSin;
  const dy =
    Math.abs(denom) > 0.001
      ? (ny * dz * cam.pitchCos - dz * cam.pitchSin) / denom
      : 0;
  const depth = -dy * cam.pitchSin + dz * cam.pitchCos;
  const dx = nx * Math.max(0.4, depth);

  return {
    x: cam.camX + dx,
    y: cam.camY + dy,
  };
}

export function isInsideTable(x: number, z: number, margin = 0.03): boolean {
  return (
    Math.abs(x) <= HALF_TABLE_WIDTH + margin &&
    z >= -margin &&
    z <= TABLE_LENGTH + margin
  );
}

/**
 * Advance ball physics by dt seconds (expects small substeps like <= 1/120s for accuracy).
 */
export function stepBallPhysics(
  ball: BallState,
  dt: number,
  elapsedTime: number
): PhysicsEvent[] {
  const events: PhysicsEvent[] = [];
  if (!ball.active) return events;

  const prevX = ball.x;
  const prevY = ball.y;
  const prevZ = ball.z;

  // Air drag + Magnus forces from spin
  const drag = Math.max(0, 1 - AIR_DRAG * dt);
  ball.vx *= drag;
  ball.vz *= drag;
  ball.vy *= Math.max(0, 1 - AIR_DRAG * 0.55 * dt);

  // Lateral Magnus acceleration: sidespin curves ball sideways relative to forward speed
  const speedZ = Math.abs(ball.vz);
  const lateralAccel = ball.spinX * MAGNUS_LATERAL * (0.65 + speedZ * 0.22);
  ball.vx += lateralAccel * dt;

  // Vertical Magnus acceleration: topspin pulls ball downward (-y), backspin floats (+y)
  const vertMagnus = -ball.spinY * MAGNUS_VERTICAL * (0.55 + speedZ * 0.28);
  ball.vy += (vertMagnus - GRAVITY) * dt;

  // Gradual spin decay in air
  const spinKeep = Math.max(0, 1 - SPIN_DECAY_AIR * dt);
  ball.spinX *= spinKeep;
  ball.spinY *= spinKeep;

  // Integrate position
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;

  // Update visual spin seam rotation
  ball.rotX += (ball.vz * 4.5 + ball.spinY * 2.2) * dt;
  ball.rotY += (ball.spinX * 2.4 + ball.vx * 2.5) * dt;
  ball.rotZ += (ball.spinX * 1.4 - ball.spinY * 0.6) * dt;

  // Net collision check when crossing NET_Z plane
  const crossedNetForward = prevZ < NET_Z && ball.z >= NET_Z;
  const crossedNetBackward = prevZ > NET_Z && ball.z <= NET_Z;
  if (crossedNetForward || crossedNetBackward) {
    const t = (NET_Z - prevZ) / (ball.z - prevZ || 0.0001);
    const crossX = prevX + (ball.x - prevX) * t;
    const crossY = prevY + (ball.y - prevY) * t;

    const netSpan = HALF_TABLE_WIDTH + NET_OVERHANG;
    const ballBottom = crossY - BALL_RADIUS;
    if (Math.abs(crossX) <= netSpan && ballBottom < NET_HEIGHT && crossY > -0.05) {
      ball.touchedNet = true;
      const netCordThreshold = NET_HEIGHT - 0.032;
      const speed = Math.hypot(ball.vx, ball.vy, ball.vz);

      if (crossY >= netCordThreshold && ball.vy > -2.5) {
        // Grazing the top net cord — pop slightly and lose some forward pace!
        ball.vz *= 0.62;
        ball.vx *= 0.85;
        ball.vy = Math.max(ball.vy * 0.45, 0.92);
        ball.y = NET_HEIGHT + BALL_RADIUS + 0.006;
        events.push({
          type: 'net_hit',
          x: crossX,
          y: NET_HEIGHT,
          z: NET_Z,
          intensity: Math.min(1, speed / 7),
        });
      } else {
        // Blocked firmly by the net mesh — rebounds back toward hitter
        ball.z = crossedNetForward ? NET_Z - BALL_RADIUS - 0.01 : NET_Z + BALL_RADIUS + 0.01;
        ball.vz = -ball.vz * 0.22;
        ball.vx *= 0.4;
        ball.vy = Math.max(0.35, ball.vy * 0.3);
        events.push({
          type: 'net_hit',
          x: crossX,
          y: Math.max(0.02, crossY),
          z: NET_Z,
          intensity: Math.min(1, speed / 5.5),
        });
      }
    }
  }

  // Table surface bounce check
  if (prevY >= BALL_RADIUS && ball.y < BALL_RADIUS && ball.vy < 0) {
    const t = (prevY - BALL_RADIUS) / (prevY - ball.y || 0.0001);
    const bounceX = prevX + (ball.x - prevX) * t;
    const bounceZ = prevZ + (ball.z - prevZ) * t;

    if (isInsideTable(bounceX, bounceZ)) {
      const side: PlayerSide = bounceZ < NET_Z ? 'player' : 'ai';
      ball.y = BALL_RADIUS;

      const impactSpeed = Math.abs(ball.vy);
      // Spin influences vertical restitution & forward/lateral kick on table contact!
      const travelDir = ball.vz >= 0 ? 1 : -1;
      const effectiveSpinY = ball.spinY;

      // Topspin kicks forward and stays lower; backspin brakes dramatically & pops higher
      const preBounceVz = ball.vz;
      const forwardKick = effectiveSpinY * 0.145 * travelDir;
      ball.vz += forwardKick;

      // Heavy backspin checks sharply after bounce without stalling completely dead mid-table
      if (effectiveSpinY < -4 && ball.vz * travelDir < 0.88) {
        const minForward = Math.max(0.82, Math.abs(preBounceVz) * 0.36);
        ball.vz = travelDir * Math.max(Math.abs(ball.vz) * 0.55, minForward);
      }

      // Sidespin kicks sharply sideways after touching the table
      ball.vx += ball.spinX * 0.165;

      // Adjust bounce height: topspin = low fast skid, backspin = slightly floatier check
      const bounceMod = Math.max(0.76, Math.min(1.06, 1 - effectiveSpinY * 0.014));
      ball.vy = impactSpeed * TABLE_RESTITUTION * bounceMod;

      // Some spin converts into velocity on bounce
      ball.spinX *= 0.62;
      ball.spinY *= 0.58;

      ball.bouncesSinceHit += 1;
      if (side === 'player') {
        ball.bouncesPlayerSide += 1;
      } else {
        ball.bouncesAiSide += 1;
      }
      ball.lastBounce = { x: bounceX, z: bounceZ, time: elapsedTime, side };

      events.push({
        type: 'bounce_table',
        side,
        x: bounceX,
        y: 0,
        z: bounceZ,
        intensity: Math.min(1, impactSpeed / 5.5),
      });

      // Check serve legality: first bounce MUST be on server's own side
      if (ball.isServe && ball.lastHitter) {
        if (ball.bouncesSinceHit === 1 && side !== ball.lastHitter) {
          events.push({
            type: 'wrong_serve_bounce',
            side,
            x: bounceX,
            y: 0,
            z: bounceZ,
            intensity: 0.7,
          });
          return events;
        }
        if (ball.lastHitter === 'player' && ball.bouncesPlayerSide > 1) {
          events.push({
            type: 'double_bounce',
            side: 'player',
            x: bounceX,
            y: 0,
            z: bounceZ,
            intensity: 0.7,
          });
          return events;
        }
        if (ball.lastHitter === 'ai' && ball.bouncesAiSide > 1) {
          events.push({
            type: 'double_bounce',
            side: 'ai',
            x: bounceX,
            y: 0,
            z: bounceZ,
            intensity: 0.7,
          });
          return events;
        }
        if (ball.bouncesPlayerSide >= 1 && ball.bouncesAiSide >= 1) {
          // Legal serve completed! Now it's a normal rally bounce check
          if (side === 'ai' && ball.bouncesAiSide >= 2) {
            events.push({
              type: 'double_bounce',
              side: 'ai',
              x: bounceX,
              y: 0,
              z: bounceZ,
              intensity: 0.8,
            });
            return events;
          }
          if (side === 'player' && ball.bouncesPlayerSide >= 2) {
            events.push({
              type: 'double_bounce',
              side: 'player',
              x: bounceX,
              y: 0,
              z: bounceZ,
              intensity: 0.8,
            });
            return events;
          }
        }
      } else {
        // Normal rally double bounce check
        if (side === 'player' && ball.bouncesPlayerSide >= 2) {
          events.push({
            type: 'double_bounce',
            side: 'player',
            x: bounceX,
            y: 0,
            z: bounceZ,
            intensity: 0.85,
          });
          return events;
        }
        if (side === 'ai' && ball.bouncesAiSide >= 2) {
          events.push({
            type: 'double_bounce',
            side: 'ai',
            x: bounceX,
            y: 0,
            z: bounceZ,
            intensity: 0.85,
          });
          return events;
        }
      }
    }
  }

  // Out of bounds / floor drop check
  if (
    ball.y < -0.58 ||
    Math.abs(ball.x) > 2.35 ||
    ball.z < -1.35 ||
    ball.z > TABLE_LENGTH + 1.35
  ) {
    events.push({
      type: 'out',
      x: ball.x,
      y: ball.y,
      z: ball.z,
      intensity: 0.6,
    });
  }

  return events;
}

/**
 * Predict where the ball will cross a target z plane (used by AI and subtle shot aiming).
 */
export function predictBallAtZ(
  ball: BallState,
  targetZ: number,
  maxTime = 1.6
): { x: number; y: number; t: number; willBounce: boolean } | null {
  if (!ball.active) return null;
  if ((targetZ > ball.z && ball.vz <= 0.1) || (targetZ < ball.z && ball.vz >= -0.1)) {
    return null;
  }

  const sim: BallState = {
    ...ball,
    lastBounce: null,
  };
  const step = 1 / 60;
  let elapsed = 0;
  let willBounce = false;

  while (elapsed < maxTime) {
    const prevZ = sim.z;
    const prevY = sim.y;

    const drag = Math.max(0, 1 - AIR_DRAG * step);
    sim.vx *= drag;
    sim.vz *= drag;
    sim.vy *= Math.max(0, 1 - AIR_DRAG * 0.55 * step);

    const speedZ = Math.abs(sim.vz);
    sim.vx += sim.spinX * MAGNUS_LATERAL * (0.65 + speedZ * 0.22) * step;
    sim.vy += (-sim.spinY * MAGNUS_VERTICAL * (0.55 + speedZ * 0.28) - GRAVITY) * step;

    const spinKeep = Math.max(0, 1 - SPIN_DECAY_AIR * step);
    sim.spinX *= spinKeep;
    sim.spinY *= spinKeep;

    sim.x += sim.vx * step;
    sim.y += sim.vy * step;
    sim.z += sim.vz * step;
    elapsed += step;

    if (prevY >= BALL_RADIUS && sim.y < BALL_RADIUS && sim.vy < 0 && isInsideTable(sim.x, sim.z)) {
      willBounce = true;
      const travelDir = sim.vz >= 0 ? 1 : -1;
      sim.vz += sim.spinY * 0.088 * travelDir;
      sim.vx += sim.spinX * 0.15;
      const bounceMod = Math.max(0.84, Math.min(1.12, 1 - sim.spinY * 0.01));
      sim.vy = Math.abs(sim.vy) * TABLE_RESTITUTION * bounceMod;
      sim.y = BALL_RADIUS;
      sim.spinX *= 0.62;
      sim.spinY *= 0.58;
    }

    const crossed =
      (targetZ >= prevZ && sim.z >= targetZ) || (targetZ <= prevZ && sim.z <= targetZ);
    if (crossed) {
      return { x: sim.x, y: sim.y, t: elapsed, willBounce };
    }
    if (sim.y < -0.5) {
      break;
    }
  }

  return null;
}

/**
 * Compute initial ballistic velocity (vz, vy, vx) so a shot from start hits near target (tx, tz)
 * with specified flight time and spin effects accounted for.
 */
export function solveBallisticShot(
  start: { x: number; y: number; z: number },
  target: { x: number; z: number },
  flightTime: number,
  spinX: number,
  spinY: number
): { vx: number; vy: number; vz: number } {
  const t = Math.max(0.28, flightTime);
  const vzBase = (target.z - start.z) / t;
  // Compensate gently for air drag so shots reliably hit target depth
  const vz = vzBase * (1 + AIR_DRAG * t * 0.48);

  const speedZ = Math.abs(vz);
  const lateralMagnus = spinX * MAGNUS_LATERAL * (0.65 + speedZ * 0.22);
  const vxBase = (target.x - start.x - 0.5 * lateralMagnus * t * t) / t;
  const vx = vxBase * (1 + AIR_DRAG * t * 0.46);

  const vertMagnus = -spinY * MAGNUS_VERTICAL * (0.55 + speedZ * 0.28);
  const effG = GRAVITY - vertMagnus;
  // Aim to touch table surface (y = BALL_RADIUS) at t
  const vy = (BALL_RADIUS - start.y + 0.5 * effG * t * t) / t;

  return { vx, vy, vz };
}

/**
 * Analytically solve a legal two-bounce table tennis serve so the ball:
 * 1) bounces on the server's half around firstBounceZ,
 * 2) rebounds cleanly over the net cord (peak >= 0.27m),
 * 3) lands squarely inside the opponent's half.
 */
export function solveServeVelocity(
  start: { x: number; y: number; z: number },
  targetX: number,
  serverSide: PlayerSide,
  spinX: number,
  spinY: number
): { vx: number; vy: number; vz: number } {
  const dir = serverSide === 'player' ? 1 : -1;
  // First bounce about 0.62m inside server's baseline; second bounce ~1.48m further on opponent side
  const firstBounceZ = serverSide === 'player' ? 0.64 : TABLE_LENGTH - 0.64;
  const secondBounceDist = 1.48;
  const secondFlightTime = 0.62;

  const speedZPost = secondBounceDist / secondFlightTime;
  const effGPost = GRAVITY + spinY * 0.58 * MAGNUS_VERTICAL * (0.55 + speedZPost * 0.28);
  const vyAfterNeeded = Math.max(2.38, 0.5 * effGPost * secondFlightTime * 1.12);

  const bounceMod = Math.max(0.84, Math.min(1.12, 1 - spinY * 0.01));
  const vyImpactNeeded = vyAfterNeeded / (TABLE_RESTITUTION * bounceMod);

  const preSpinKick = spinY * 0.088 * dir;
  const vzPre = dir * (speedZPost * 1.16) - preSpinKick * 0.8;
  const distToFirst = Math.abs(firstBounceZ - start.z);
  const t1 = Math.max(0.14, distToFirst / Math.max(1.8, Math.abs(vzPre)));

  // Pick initial vy steep enough to achieve vyImpactNeeded at first bounce
  const vyFromPos = (BALL_RADIUS - start.y + 0.5 * GRAVITY * t1 * t1) / t1;
  const vyFromImpact = -(vyImpactNeeded - GRAVITY * t1);
  const vy = Math.min(vyFromPos, vyFromImpact, -1.65);

  const totalT = t1 + secondFlightTime;
  const postSpinX = spinX * 0.62;
  const lateralKick = spinX * 0.15;
  const magPre = spinX * MAGNUS_LATERAL * (0.65 + Math.abs(vzPre) * 0.22);
  const magPost = postSpinX * MAGNUS_LATERAL * (0.65 + speedZPost * 0.22);
  // Solve x(totalT) = start.x + vx*totalT + 0.5*magPre*t1^2 + (magPre*t1 + lateralKick)*secondFlightTime + 0.5*magPost*secondFlightTime^2
  const driftX =
    0.5 * magPre * t1 * t1 +
    (magPre * t1 + lateralKick) * secondFlightTime +
    0.5 * magPost * secondFlightTime * secondFlightTime;
  const vx = (targetX - start.x - driftX) / totalT;

  return {
    vx,
    vy,
    vz: vzPre,
  };
}
