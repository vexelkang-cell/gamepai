import type {
  ClimbingWallDef,
  GiantHammerDef,
  InputState,
  LevelDef,
  PlayerSimState,
  RotatingBeamDef,
  RuntimeHazardState,
  RuntimePlatformState,
  SwingingBarDef,
} from './types';

export const PHYSICS = {
  WALK_SPEED: 7.4,
  SPRINT_SPEED: 11.4,
  ACCEL_GROUND: 46.0,
  DECEL_GROUND: 36.0,
  ACCEL_AIR: 22.0,
  DECEL_AIR: 6.0,
  JUMP_VELOCITY: 11.2,
  GRAVITY: 28.0,
  MAX_FALL_SPEED: 34.0,
  PLAYER_RADIUS: 0.42,
  PLAYER_HEIGHT: 1.85,
  COYOTE_TIME: 0.11,
  JUMP_BUFFER: 0.12,
  WATER_SPLASH_Y: -0.15,
  CLIMB_SPEED: 5.2,
  CLIMB_GRAB_RANGE: 0.95,
  BAR_GRAB_RANGE: 2.0,
  MAX_DT: 0.05,
} as const;

export interface StepEvents {
  jumped: boolean;
  landed: boolean;
  hitHazard: boolean;
  grabbedBar: boolean;
  releasedBar: boolean;
  grabbedWall: boolean;
  vaultedWall: boolean;
  splashed: boolean;
  checkpointReached: number | null;
  obstaclePassedLabel: string | null;
  finished: boolean;
  boostLaunched: boolean;
}

export function createInitialPlayerState(level: LevelDef): PlayerSimState {
  const start = level.platforms[0];
  return {
    x: start.x,
    y: start.y,
    z: start.z + 1.0,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    grounded: true,
    coyoteTimer: PHYSICS.COYOTE_TIME,
    jumpBufferTimer: 0,
    standingPlatformId: start.id,
    knockbackTimer: 0,
    invulnTimer: 0,
    grabbingBarId: null,
    barCooldown: 0,
    climbingWallId: null,
    climbStamina: 1,
    animState: 'idle',
    stridePhase: 0,
    squashX: 1,
    squashY: 1,
    canGrabHint: 'none',
    checkpointIndex: 0,
    spawnX: start.x,
    spawnY: start.y,
    spawnZ: start.z + 1.0,
    splashed: false,
    finished: false,
    falls: 0,
    passedIds: { [start.id]: true },
  };
}

export function respawnPlayerAtCheckpoint(player: PlayerSimState): void {
  player.x = player.spawnX;
  player.y = player.spawnY + 0.05;
  player.z = player.spawnZ;
  player.vx = 0;
  player.vy = 0;
  player.vz = 0;
  player.yaw = 0;
  player.grounded = true;
  player.coyoteTimer = PHYSICS.COYOTE_TIME;
  player.jumpBufferTimer = 0;
  player.knockbackTimer = 0;
  player.invulnTimer = 0.6;
  player.grabbingBarId = null;
  player.barCooldown = 0;
  player.climbingWallId = null;
  player.climbStamina = 1;
  player.animState = 'idle';
  player.squashX = 1;
  player.squashY = 1;
  player.splashed = false;
  player.finished = false;
}

export function computePlatformTransform(
  def: PlatformDefLike,
  elapsed: number
): { x: number; y: number; z: number } {
  if (!def.moveAxis || !def.moveAmp || !def.moveSpeed) {
    return { x: def.x, y: def.y, z: def.z };
  }
  const offset = Math.sin(elapsed * def.moveSpeed + (def.movePhase ?? 0)) * def.moveAmp;
  if (def.moveAxis === 'x') {
    return { x: def.x + offset, y: def.y, z: def.z };
  }
  return { x: def.x, y: def.y, z: def.z + offset };
}

type PlatformDefLike = LevelDef['platforms'][number];

export function updateRuntimePlatforms(
  platforms: RuntimePlatformState[],
  elapsed: number
): void {
  for (const p of platforms) {
    const next = computePlatformTransform(p.def, elapsed);
    p.dx = next.x - p.x;
    p.dy = next.y - p.y;
    p.dz = next.z - p.z;
    p.x = next.x;
    p.y = next.y;
    p.z = next.z;
  }
}

export function computeSwingingBarState(def: SwingingBarDef, elapsed: number, prev?: RuntimeHazardState): RuntimeHazardState {
  const angle = Math.sin(elapsed * def.speed + def.phase) * def.maxAngle;
  const angularVel = Math.cos(elapsed * def.speed + def.phase) * def.maxAngle * def.speed;
  let worldX = def.x;
  let worldY = def.pivotY - Math.cos(angle) * def.ropeLength;
  let worldZ = def.z;
  if (def.axis === 'z') {
    worldZ = def.z + Math.sin(angle) * def.ropeLength;
  } else {
    worldX = def.x + Math.sin(angle) * def.ropeLength;
  }
  const vx = def.axis === 'x' ? Math.cos(angle) * def.ropeLength * angularVel : 0;
  const vz = def.axis === 'z' ? Math.cos(angle) * def.ropeLength * angularVel : 0;
  const vy = Math.sin(angle) * def.ropeLength * angularVel;
  if (prev) {
    prev.angle = angle;
    prev.angularVel = angularVel;
    prev.worldX = worldX;
    prev.worldY = worldY;
    prev.worldZ = worldZ;
    prev.vx = vx;
    prev.vy = vy;
    prev.vz = vz;
    return prev;
  }
  return { id: def.id, angle, angularVel, worldX, worldY, worldZ, vx, vy, vz };
}

export function computeHammerState(def: GiantHammerDef, elapsed: number, prev?: RuntimeHazardState): RuntimeHazardState {
  const angle = Math.sin(elapsed * def.speed + def.phase) * def.maxAngle;
  const angularVel = Math.cos(elapsed * def.speed + def.phase) * def.maxAngle * def.speed;
  const worldX = def.x + Math.sin(angle) * def.armLength;
  const worldY = def.pivotY - Math.cos(angle) * def.armLength;
  const worldZ = def.z;
  const vx = Math.cos(angle) * def.armLength * angularVel;
  const vy = Math.sin(angle) * def.armLength * angularVel;
  if (prev) {
    prev.angle = angle;
    prev.angularVel = angularVel;
    prev.worldX = worldX;
    prev.worldY = worldY;
    prev.worldZ = worldZ;
    prev.vx = vx;
    prev.vy = vy;
    prev.vz = 0;
    return prev;
  }
  return { id: def.id, angle, angularVel, worldX, worldY, worldZ, vx, vy, vz: 0 };
}

export function computeCourseProgress(playerZ: number, startZ: number, finishZ: number): number {
  const span = Math.max(1, startZ - finishZ);
  return Math.max(0, Math.min(1, (startZ - playerZ) / span));
}

export function findHighestSupportBelow(
  x: number,
  z: number,
  yFoot: number,
  platforms: RuntimePlatformState[],
  radius = PHYSICS.PLAYER_RADIUS
): RuntimePlatformState | null {
  let best: RuntimePlatformState | null = null;
  let bestY = -Infinity;
  const margin = radius * 0.65;

  for (const p of platforms) {
    const halfW = p.def.width * 0.5 + margin;
    const halfD = p.def.depth * 0.5 + margin;
    if (p.def.shape === 'cyl') {
      const dx = x - p.x;
      const dz = z - p.z;
      const r = Math.min(p.def.width, p.def.depth) * 0.5 + margin;
      if (dx * dx + dz * dz > r * r) continue;
    } else if (Math.abs(x - p.x) > halfW || Math.abs(z - p.z) > halfD) {
      continue;
    }
    if (p.y <= yFoot + 0.55 && p.y > bestY) {
      bestY = p.y;
      best = p;
    }
  }
  return best;
}

export function isPointNearClimbingWall(
  x: number,
  y: number,
  z: number,
  wall: ClimbingWallDef
): boolean {
  const withinX = Math.abs(x - wall.x) <= wall.width * 0.5 + 0.25;
  const withinY = y >= wall.baseY - 0.6 && y <= wall.topY + 0.4;
  const frontDist = z - wall.z;
  return withinX && withinY && frontDist >= -0.35 && frontDist <= PHYSICS.CLIMB_GRAB_RANGE;
}

export function stepPlayerSimulation(
  player: PlayerSimState,
  input: InputState,
  dtRaw: number,
  level: LevelDef,
  platforms: RuntimePlatformState[],
  swingingStates: RuntimeHazardState[],
  hammerStates: RuntimeHazardState[],
  elapsed: number,
  cameraYaw = 0
): StepEvents {
  const dt = Math.min(PHYSICS.MAX_DT, Math.max(0.0001, dtRaw));
  const events: StepEvents = {
    jumped: false,
    landed: false,
    hitHazard: false,
    grabbedBar: false,
    releasedBar: false,
    grabbedWall: false,
    vaultedWall: false,
    splashed: false,
    checkpointReached: null,
    obstaclePassedLabel: null,
    finished: false,
    boostLaunched: false,
  };

  if (player.splashed || player.finished) {
    return events;
  }

  // Timers
  player.invulnTimer = Math.max(0, player.invulnTimer - dt);
  player.knockbackTimer = Math.max(0, player.knockbackTimer - dt);
  player.barCooldown = Math.max(0, player.barCooldown - dt);
  if (input.jumpJustPressed) {
    player.jumpBufferTimer = PHYSICS.JUMP_BUFFER;
  } else {
    player.jumpBufferTimer = Math.max(0, player.jumpBufferTimer - dt);
  }

  // Smooth squash-and-stretch recovery
  const squashRate = 1 - Math.exp(-14 * dt);
  player.squashX += (1 - player.squashX) * squashRate;
  player.squashY += (1 - player.squashY) * squashRate;

  // Input direction relative to camera yaw (default camera looks along -Z)
  const sinY = Math.sin(cameraYaw);
  const cosY = Math.cos(cameraYaw);
  let inX = input.moveX * cosY - input.moveY * sinY;
  let inZ = -input.moveX * sinY - input.moveY * cosY;
  const inMag = Math.hypot(inX, inZ);
  if (inMag > 1) {
    inX /= inMag;
    inZ /= inMag;
  }

  // Detect nearby grab hints
  player.canGrabHint = 'none';
  let nearBar: RuntimeHazardState | null = null;
  let nearBarDef: SwingingBarDef | null = null;
  if (player.barCooldown <= 0) {
    for (let i = 0; i < level.swingingBars.length; i++) {
      const def = level.swingingBars[i];
      const st = swingingStates[i];
      if (!st) continue;
      const distX = Math.abs(player.x - st.worldX);
      const distY = Math.abs(player.y + 1.4 - st.worldY);
      const distZ = Math.abs(player.z - st.worldZ);
      if (distX <= def.barWidth * 0.55 + 0.65 && distY <= PHYSICS.BAR_GRAB_RANGE && distZ <= 1.9) {
        nearBar = st;
        nearBarDef = def;
        player.canGrabHint = 'bar';
        break;
      }
    }
  }

  let nearWall: ClimbingWallDef | null = null;
  if (player.canGrabHint === 'none') {
    for (const wall of level.climbingWalls) {
      if (isPointNearClimbingWall(player.x, player.y, player.z, wall)) {
        nearWall = wall;
        player.canGrabHint = 'wall';
        break;
      }
    }
  }

  // ===== GRABBING SWINGING BAR =====
  if (player.grabbingBarId) {
    const idx = level.swingingBars.findIndex((b) => b.id === player.grabbingBarId);
    const barState = idx >= 0 ? swingingStates[idx] : null;
    if (!barState) {
      player.grabbingBarId = null;
    } else {
      // Follow swinging bar
      player.x = Math.max(
        level.swingingBars[idx].x - level.swingingBars[idx].barWidth * 0.42,
        Math.min(
          level.swingingBars[idx].x + level.swingingBars[idx].barWidth * 0.42,
          player.x + inX * 2.5 * dt
        )
      );
      player.y = barState.worldY - 1.55;
      player.z = barState.worldZ;
      player.vx = barState.vx;
      player.vy = 0;
      player.vz = barState.vz;
      player.yaw = 0;
      player.grounded = false;
      player.animState = 'grab';

      if (input.jumpJustPressed || !input.grab) {
        player.grabbingBarId = null;
        player.barCooldown = 0.45;
        player.vy = input.jumpJustPressed ? 9.8 : 6.2;
        player.vz = Math.min(barState.vz - 4.2, -7.8);
        player.vx = barState.vx * 0.6 + inX * 3.0;
        player.jumpBufferTimer = 0;
        player.squashX = 0.85;
        player.squashY = 1.18;
        events.releasedBar = true;
        if (input.jumpJustPressed) events.jumped = true;
      }
      return events;
    }
  }

  // Latch onto swinging bar
  if (nearBar && nearBarDef && input.grab && player.barCooldown <= 0 && !player.climbingWallId) {
    player.grabbingBarId = nearBarDef.id;
    player.grounded = false;
    player.coyoteTimer = 0;
    events.grabbedBar = true;
    return events;
  }

  // ===== CLIMBING WALL =====
  if (player.climbingWallId) {
    const wall = level.climbingWalls.find((w) => w.id === player.climbingWallId);
    if (!wall) {
      player.climbingWallId = null;
    } else {
      player.grounded = false;
      player.vx = 0;
      player.vy = 0;
      player.vz = 0;
      player.yaw = 0;
      player.z = wall.z + 0.42;
      player.x = Math.max(
        wall.x - wall.width * 0.46,
        Math.min(wall.x + wall.width * 0.46, player.x + input.moveX * 3.4 * dt)
      );

      const wantsUp = input.moveY > 0.1 || input.jumpHeld;
      const wantsDown = input.moveY < -0.25;
      if (wantsUp) {
        player.y += PHYSICS.CLIMB_SPEED * dt;
        player.stridePhase += dt * 9.5;
      } else if (wantsDown) {
        player.y -= PHYSICS.CLIMB_SPEED * 0.75 * dt;
        player.stridePhase += dt * 7.0;
      }

      player.animState = 'climb';

      // Reached top -> auto vault onto deck!
      if (player.y >= wall.topY - 0.15) {
        player.climbingWallId = null;
        player.y = wall.topY + 0.1;
        player.z = wall.z - 1.2;
        player.vy = 4.6;
        player.vz = -5.6;
        player.squashX = 0.88;
        player.squashY = 1.14;
        events.vaultedWall = true;
        return events;
      }

      // Drop off if player lets go of grab and isn't pushing forward
      if (!input.grab && input.moveY <= 0.15) {
        player.climbingWallId = null;
        player.vy = 0;
      } else if (input.jumpJustPressed && !input.grab) {
        player.climbingWallId = null;
        player.vy = 8.4;
        player.vz = 4.2;
        events.jumped = true;
      }
      if (player.y < wall.baseY - 0.8) {
        player.climbingWallId = null;
      }
      return events;
    }
  }

  // Latch onto climbing wall (via grab button OR pressing forward into wall while airborne)
  if (nearWall && (input.grab || (!player.grounded && input.moveY > 0.35))) {
    player.climbingWallId = nearWall.id;
    player.grounded = false;
    player.vx = 0;
    player.vy = 0;
    player.vz = 0;
    events.grabbedWall = true;
    return events;
  }

  // ===== STANDARD LOCOMOTION & PLATFORM CARRY =====
  let standingPlatform: RuntimePlatformState | null = null;
  if (player.grounded && player.standingPlatformId) {
    standingPlatform = platforms.find((p) => p.def.id === player.standingPlatformId) ?? null;
    if (standingPlatform) {
      player.x += standingPlatform.dx;
      player.y += standingPlatform.dy;
      player.z += standingPlatform.dz;
    }
  }

  const maxSpeed = input.sprint ? PHYSICS.SPRINT_SPEED : PHYSICS.WALK_SPEED;
  const accel = player.grounded ? PHYSICS.ACCEL_GROUND : PHYSICS.ACCEL_AIR;
  const decel = player.grounded ? PHYSICS.DECEL_GROUND : PHYSICS.DECEL_AIR;

  if (player.knockbackTimer <= 0) {
    if (inMag > 0.08) {
      const targetVx = inX * maxSpeed;
      const targetVz = inZ * maxSpeed;
      const rate = Math.min(1, accel * dt / Math.max(1, maxSpeed));
      player.vx += (targetVx - player.vx) * Math.min(1, rate * 1.35);
      player.vz += (targetVz - player.vz) * Math.min(1, rate * 1.35);

      // Smoothly turn ninja to face movement direction (0 = -Z)
      const targetYaw = Math.atan2(-inX, -inZ);
      let diff = targetYaw - player.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      player.yaw += diff * (1 - Math.exp(-14 * dt));
    } else {
      const speed = Math.hypot(player.vx, player.vz);
      if (speed > 0.01) {
        const drop = decel * dt;
        const nextSpeed = Math.max(0, speed - drop);
        const factor = nextSpeed / speed;
        player.vx *= factor;
        player.vz *= factor;
      } else {
        player.vx = 0;
        player.vz = 0;
      }
    }
  }

  // Coyote time
  if (player.grounded) {
    player.coyoteTimer = PHYSICS.COYOTE_TIME;
  } else {
    player.coyoteTimer = Math.max(0, player.coyoteTimer - dt);
  }

  // Jump execution (buffered + coyote time)
  if (player.jumpBufferTimer > 0 && player.coyoteTimer > 0) {
    let jumpVel = PHYSICS.JUMP_VELOCITY;
    if (standingPlatform && standingPlatform.def.kind === 'final_jump') {
      jumpVel += standingPlatform.def.boostUp ?? 1.4;
      player.vz -= standingPlatform.def.boostSpeed ?? 1.8;
      events.boostLaunched = true;
    }
    player.vy = jumpVel;
    player.grounded = false;
    player.standingPlatformId = null;
    player.coyoteTimer = 0;
    player.jumpBufferTimer = 0;
    player.squashX = 0.84;
    player.squashY = 1.2;
    events.jumped = true;
  }

  // Variable jump height cut
  if (input.jumpJustReleased && player.vy > 3.2) {
    player.vy *= 0.52;
  }

  // Gravity
  player.vy = Math.max(-PHYSICS.MAX_FALL_SPEED, player.vy - PHYSICS.GRAVITY * dt);

  // Integrate position
  const prevY = player.y;
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  player.z += player.vz * dt;

  // Prevent walking through front face of climbing walls without climbing
  for (const wall of level.climbingWalls) {
    const withinX = Math.abs(player.x - wall.x) <= wall.width * 0.5 + 0.1;
    const withinY = player.y < wall.topY - 0.15 && player.y + PHYSICS.PLAYER_HEIGHT > wall.baseY;
    if (withinX && withinY && player.z < wall.z + 0.42 && player.z > wall.z - wall.thickness - 0.4) {
      player.z = wall.z + 0.42;
      if (player.vz < 0) player.vz = 0;
    }
  }

  // Platform vertical landing & grounding check
  const wasGrounded = player.grounded;
  let newStanding: RuntimePlatformState | null = null;
  if (player.vy <= 0.1) {
    const margin = PHYSICS.PLAYER_RADIUS * 0.62;
    let bestTop = -Infinity;
    for (const p of platforms) {
      if (p.def.shape === 'cyl') {
        const dx = player.x - p.x;
        const dz = player.z - p.z;
        const r = Math.min(p.def.width, p.def.depth) * 0.5 + margin;
        if (dx * dx + dz * dz > r * r) continue;
      } else {
        const halfW = p.def.width * 0.5 + margin;
        const halfD = p.def.depth * 0.5 + margin;
        if (Math.abs(player.x - p.x) > halfW || Math.abs(player.z - p.z) > halfD) continue;
      }
      // Landing window: feet crossed top or hovering just above grounded deck
      const top = p.y;
      if (prevY >= top - 0.42 && player.y <= top + (wasGrounded ? 0.35 : 0.08)) {
        if (top > bestTop) {
          bestTop = top;
          newStanding = p;
        }
      }
    }
  }

  if (newStanding) {
    player.y = newStanding.y;
    if (!wasGrounded && player.vy < -3.5) {
      events.landed = true;
      player.squashX = 1.2;
      player.squashY = 0.8;
    }
    player.vy = 0;
    player.grounded = true;
    player.standingPlatformId = newStanding.def.id;

    // Checkpoint trigger
    if (
      newStanding.def.kind === 'checkpoint' &&
      typeof newStanding.def.checkpointIndex === 'number' &&
      newStanding.def.checkpointIndex > player.checkpointIndex
    ) {
      player.checkpointIndex = newStanding.def.checkpointIndex;
      player.spawnX = newStanding.x;
      player.spawnY = newStanding.y;
      player.spawnZ = newStanding.z;
      events.checkpointReached = newStanding.def.checkpointIndex;
    }

    // Obstacle first-pass celebration label
    if (newStanding.def.label && !player.passedIds[newStanding.def.id]) {
      player.passedIds[newStanding.def.id] = true;
      if (newStanding.def.kind !== 'start' && newStanding.def.kind !== 'finish') {
        events.obstaclePassedLabel = newStanding.def.label;
      }
    }

    // Finish trigger
    if (newStanding.def.kind === 'finish' && player.z <= newStanding.z + 2.6) {
      player.finished = true;
      player.animState = 'win';
      events.finished = true;
      return events;
    }
  } else {
    player.grounded = false;
    player.standingPlatformId = null;
  }

  // ===== HAZARD COLLISIONS: ROTATING BEAMS =====
  if (player.invulnTimer <= 0) {
    for (const beam of level.rotatingBeams) {
      checkRotatingBeamCollision(player, beam, elapsed, events);
    }
    for (let i = 0; i < level.giantHammers.length; i++) {
      const hammerDef = level.giantHammers[i];
      const hammerState = hammerStates[i];
      if (hammerState) {
        checkGiantHammerCollision(player, hammerDef, hammerState, events);
      }
    }
  }

  // Fallback finish crossing check (in case jumping through the buzzer arch)
  if (player.z <= level.finishZ && player.y >= 1.2) {
    const finishPad = platforms.find((p) => p.def.kind === 'finish');
    if (finishPad && Math.abs(player.x - finishPad.x) <= finishPad.def.width * 0.52) {
      player.finished = true;
      player.animState = 'win';
      events.finished = true;
      return events;
    }
  }

  // ===== WATER SPLASH CHECK =====
  if (player.y < PHYSICS.WATER_SPLASH_Y) {
    player.splashed = true;
    player.falls += 1;
    player.animState = 'splash';
    events.splashed = true;
    return events;
  }

  // Animation state & stride phase synced to horizontal distance
  const hSpeed = Math.hypot(player.vx, player.vz);
  if (!player.grounded) {
    player.animState = player.vy >= 0 ? 'jump' : 'fall';
  } else if (hSpeed > 8.6) {
    player.animState = 'sprint';
    player.stridePhase += hSpeed * dt * 1.32;
  } else if (hSpeed > 0.5) {
    player.animState = 'walk';
    player.stridePhase += hSpeed * dt * 1.48;
  } else {
    player.animState = 'idle';
  }

  return events;
}

function checkRotatingBeamCollision(
  player: PlayerSimState,
  beam: RotatingBeamDef,
  elapsed: number,
  events: StepEvents
): void {
  const playerBottom = player.y;
  const playerTop = player.y + PHYSICS.PLAYER_HEIGHT;
  if (playerBottom > beam.y + beam.radius + 0.08 || playerTop < beam.y - beam.radius) {
    return;
  }

  const baseAngle = elapsed * beam.speed + beam.phase;
  const step = (Math.PI * 2) / beam.arms;

  for (let i = 0; i < beam.arms; i++) {
    const a = baseAngle + i * step;
    const dirX = Math.cos(a);
    const dirZ = Math.sin(a);
    const rx = player.x - beam.x;
    const rz = player.z - beam.z;
    const along = rx * dirX + rz * dirZ;
    if (along < -0.15 || along > beam.armLength + 0.15) continue;

    // Signed perpendicular distance from beam centerline
    const perp = -rx * dirZ + rz * dirX;
    const hitDist = beam.radius + PHYSICS.PLAYER_RADIUS * 0.72;
    if (Math.abs(perp) < hitDist) {
      // Knock player outward in rotation direction!
      const sign = beam.speed >= 0 ? 1 : -1;
      const knockDirX = -dirZ * sign;
      const knockDirZ = dirX * sign;
      player.vx = knockDirX * 9.8 + (rx / Math.max(0.5, Math.hypot(rx, rz))) * 3.0;
      player.vz = knockDirZ * 9.8 + (rz / Math.max(0.5, Math.hypot(rx, rz))) * 3.0;
      player.vy = 5.4;
      player.grounded = false;
      player.standingPlatformId = null;
      player.knockbackTimer = 0.34;
      player.invulnTimer = 0.65;
      player.squashX = 1.28;
      player.squashY = 0.74;
      events.hitHazard = true;
      return;
    }
  }
}

function checkGiantHammerCollision(
  player: PlayerSimState,
  def: GiantHammerDef,
  state: RuntimeHazardState,
  events: StepEvents
): void {
  const halfW = def.headWidth * 0.5 + PHYSICS.PLAYER_RADIUS * 0.6;
  const halfH = def.headHeight * 0.5;
  const halfD = def.headDepth * 0.5 + PHYSICS.PLAYER_RADIUS * 0.6;

  const overlapX = Math.abs(player.x - state.worldX) <= halfW;
  const overlapZ = Math.abs(player.z - state.worldZ) <= halfD;
  const overlapY = player.y + PHYSICS.PLAYER_HEIGHT >= state.worldY - halfH && player.y <= state.worldY + halfH;

  if (overlapX && overlapY && overlapZ) {
    const pushSign = Math.abs(state.vx) > 0.4 ? Math.sign(state.vx) : player.x >= state.worldX ? 1 : -1;
    player.vx = pushSign * 11.8;
    player.vz = (player.z - def.z) * 1.4;
    player.vy = 5.8;
    player.grounded = false;
    player.standingPlatformId = null;
    player.knockbackTimer = 0.38;
    player.invulnTimer = 0.75;
    player.squashX = 1.3;
    player.squashY = 0.72;
    events.hitHazard = true;
  }
}
