export const CHUNK_SIZE = 360;
export const GRID_COUNT = 5;
export const WORLD_SPAN = CHUNK_SIZE * GRID_COUNT; // 1800m toroidal world period
export const WATER_LEVEL = 0;

export interface IslandSpec {
  id: number;
  cx: number; // chunk index 0..GRID_COUNT-1
  cz: number; // chunk index 0..GRID_COUNT-1
  offsetX: number; // local offset inside chunk
  offsetZ: number;
  radius: number;
  peakHeight: number;
  ridgeAngle: number;
  secondaryRadius: number;
  secondaryOffsetX: number;
  secondaryOffsetZ: number;
  secondaryHeight: number;
  landmark: 'lighthouse' | 'windmill' | 'village' | 'arch' | 'none';
}

export interface FlightState {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
  speed: number;
  throttle: number; // 0..1
  vyBounce: number;
  bounceCooldown: number;
}

export interface JoystickVector {
  x: number; // -1..1 (roll/turn)
  y: number; // -1..1 (down/up screen delta -> pitch)
  active: boolean;
}

/**
 * Wraps a coordinate into [-span/2, span/2) relative to a center reference.
 */
export function wrapDelta(delta: number, span: number = WORLD_SPAN): number {
  const half = span * 0.5;
  let d = ((delta + half) % span + span) % span - half;
  return d;
}

/**
 * Wraps an absolute coordinate into [0, span).
 */
export function wrapCoord(value: number, span: number = WORLD_SPAN): number {
  return ((value % span) + span) % span;
}

/**
 * Deterministic pseudo-random generator for reproducible islands.
 */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates deterministic archipelago layout across the 5x5 toroidal world grid.
 */
export function createArchipelagoSpecs(seed = 2026): IslandSpec[] {
  const rand = mulberry32(seed);
  const landmarks: IslandSpec['landmark'][] = [
    'lighthouse',
    'windmill',
    'village',
    'arch',
    'none',
    'none',
  ];
  const specs: IslandSpec[] = [];
  let id = 0;

  for (let cz = 0; cz < GRID_COUNT; cz++) {
    for (let cx = 0; cx < GRID_COUNT; cx++) {
      // Leave center chunk (2,2) slightly offset so spawn vista looks toward a hero lighthouse island
      const isHero = cx === 2 && cz === 2;
      const isOpenChannel = (cx === 2 && cz === 3) || (cx === 1 && cz === 2);
      if (isOpenChannel) {
        id++;
        continue;
      }

      const offsetX = isHero ? 40 : (rand() - 0.5) * 120;
      const offsetZ = isHero ? -130 : (rand() - 0.5) * 120;
      const radius = isHero ? 98 : 55 + rand() * 58;
      const peakHeight = isHero ? 36 : 16 + rand() * 44;
      const landmark = isHero
        ? 'lighthouse'
        : landmarks[Math.floor(rand() * landmarks.length)];

      specs.push({
        id: id++,
        cx,
        cz,
        offsetX,
        offsetZ,
        radius,
        peakHeight,
        ridgeAngle: rand() * Math.PI * 2,
        secondaryRadius: radius * (0.45 + rand() * 0.3),
        secondaryOffsetX: (rand() - 0.5) * radius * 0.9,
        secondaryOffsetZ: (rand() - 0.5) * radius * 0.9,
        secondaryHeight: peakHeight * (0.45 + rand() * 0.35),
        landmark,
      });
    }
  }
  return specs;
}

/**
 * Computes exact terrain height at any world (x, z) using toroidal wrapping.
 * Returns <= 0 for seabed/ocean, > 0 for beaches, hills, and peaks.
 */
export function getTerrainHeightAt(
  x: number,
  z: number,
  specs: IslandSpec[]
): number {
  let maxH = -6;

  for (let i = 0; i < specs.length; i++) {
    const s = specs[i];
    const centerX = (s.cx + 0.5) * CHUNK_SIZE - WORLD_SPAN * 0.5 + s.offsetX;
    const centerZ = (s.cz + 0.5) * CHUNK_SIZE - WORLD_SPAN * 0.5 + s.offsetZ;

    const dx = wrapDelta(x - centerX, WORLD_SPAN);
    const dz = wrapDelta(z - centerZ, WORLD_SPAN);
    const distSq = dx * dx + dz * dz;
    const maxReach = s.radius * 1.45;
    if (distSq > maxReach * maxReach) continue;

    // Main peak with ridged low-poly undulation
    const d1 = Math.sqrt(distSq) / s.radius;
    if (d1 < 1.15) {
      const falloff = Math.max(0, 1 - d1 * d1);
      const ridge =
        0.84 +
        0.16 *
          Math.sin(dx * 0.065 * Math.cos(s.ridgeAngle) + dz * 0.065 * Math.sin(s.ridgeAngle)) *
          Math.cos(dx * 0.04 - dz * 0.05);
      const h1 = -2 + (s.peakHeight + 2) * Math.pow(falloff, 1.45) * ridge;
      if (h1 > maxH) maxH = h1;
    }

    // Secondary hill lobe
    const sdx = dx - s.secondaryOffsetX;
    const sdz = dz - s.secondaryOffsetZ;
    const d2 = Math.sqrt(sdx * sdx + sdz * sdz) / s.secondaryRadius;
    if (d2 < 1.1) {
      const f2 = Math.max(0, 1 - d2 * d2);
      const h2 = -2 + (s.secondaryHeight + 2) * Math.pow(f2, 1.4);
      if (h2 > maxH) maxH = h2;
    }
  }

  return maxH;
}

/**
 * Maps a raw floating-joystick pointer offset to normalized [-1, 1] control axes
 * with a gentle center deadzone.
 */
export function computeJoystickAxes(
  dx: number,
  dy: number,
  maxRadius = 56,
  deadzone = 0.08
): { nx: number; ny: number; clampedDx: number; clampedDy: number } {
  const dist = Math.hypot(dx, dy);
  if (dist < 0.0001) {
    return { nx: 0, ny: 0, clampedDx: 0, clampedDy: 0 };
  }
  const scale = dist > maxRadius ? maxRadius / dist : 1;
  const clampedDx = dx * scale;
  const clampedDy = dy * scale;
  const normMag = Math.min(1, dist / maxRadius);
  if (normMag <= deadzone) {
    return { nx: 0, ny: 0, clampedDx, clampedDy };
  }
  const effectiveMag = (normMag - deadzone) / (1 - deadzone);
  const ux = dx / dist;
  const uy = dy / dist;
  return {
    nx: ux * effectiveMag,
    ny: uy * effectiveMag,
    clampedDx,
    clampedDy,
  };
}

/**
 * Advances flight kinematics with smooth banking, auto-leveling when controls are released,
 * throttle speed scaling, and gentle water/terrain bounce (no Game Over).
 */
export function stepFlightPhysics(
  state: FlightState,
  input: JoystickVector,
  dt: number,
  specs: IslandSpec[]
): { bounced: boolean; surfaceType: 'water' | 'land' | 'none' } {
  const clampedDt = Math.min(Math.max(dt, 0.001), 0.05);

  const minSpeed = 24;
  const maxSpeed = 88;
  const targetSpeed = minSpeed + (maxSpeed - minSpeed) * Math.min(1, Math.max(0, state.throttle));
  state.speed += (targetSpeed - state.speed) * (1 - Math.exp(-3.2 * clampedDt));

  const maxRoll = 0.92; // ~52 deg smooth bank
  const maxPitch = 0.68; // ~39 deg climb/dive

  if (input.active && (Math.abs(input.x) > 0.01 || Math.abs(input.y) > 0.01)) {
    const targetRoll = -input.x * maxRoll;
    // Pushing stick up (negative screen dy) climbs or pulls nose up:
    // Intuitive airplane/arcade flight: stick up = climb (+pitch) or stick down = climb?
    // For casual mobile touch joystick: dragging finger UP = fly UP (+pitch), dragging DOWN = dive (-pitch).
    const targetPitch = -input.y * maxPitch;
    const resp = 1 - Math.exp(-5.5 * clampedDt);
    state.roll += (targetRoll - state.roll) * resp;
    state.pitch += (targetPitch - state.pitch) * resp;
  } else {
    // Gentle auto-leveling when finger/keys released
    const levelRollRate = 1 - Math.exp(-2.8 * clampedDt);
    const levelPitchRate = 1 - Math.exp(-1.9 * clampedDt);
    state.roll += (0 - state.roll) * levelRollRate;
    state.pitch += (0.015 - state.pitch) * levelPitchRate; // slight positive trim glide
  }

  // Turn rate coupled smoothly with wing bank (roll)
  const turnRate = 1.35 * Math.sin(state.roll);
  state.yaw += turnRate * clampedDt;

  // Forward flight vector
  const cosPitch = Math.cos(state.pitch);
  const vx = -Math.sin(state.yaw) * cosPitch * state.speed;
  const vz = -Math.cos(state.yaw) * cosPitch * state.speed;
  const vy = Math.sin(state.pitch) * state.speed + state.vyBounce;

  state.x += vx * clampedDt;
  state.z += vz * clampedDt;
  state.y += vy * clampedDt;

  // Decay bounce impulse
  state.vyBounce *= Math.exp(-4.5 * clampedDt);
  if (state.bounceCooldown > 0) {
    state.bounceCooldown = Math.max(0, state.bounceCooldown - clampedDt);
  }

  // Soft ceiling
  if (state.y > 260) {
    state.y = 260;
    if (state.pitch > 0) state.pitch *= 0.85;
  }

  // Soft sandbox bounce on water or island terrain (never Game Over!)
  const terrainH = getTerrainHeightAt(state.x, state.z, specs);
  const floorHeight = Math.max(WATER_LEVEL, terrainH);
  const clearance = 2.0;

  let bounced = false;
  let surfaceType: 'water' | 'land' | 'none' = 'none';

  if (state.y < floorHeight + clearance) {
    state.y = floorHeight + clearance;
    state.pitch = Math.max(0.16, Math.abs(state.pitch) * 0.55);
    state.vyBounce = Math.max(state.vyBounce, 11);
    state.roll *= 0.65;
    if (state.bounceCooldown <= 0) {
      bounced = true;
      surfaceType = terrainH > WATER_LEVEL ? 'land' : 'water';
      state.bounceCooldown = 0.45;
    }
  }

  return { bounced, surfaceType };
}
