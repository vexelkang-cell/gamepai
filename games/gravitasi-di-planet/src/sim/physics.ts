import {
  OBJECT_MAP,
  PLANET_MAP,
  WORLD_HEIGHT_METERS,
  type ChallengeDef,
  type MaterialType,
  type ObjectDef,
  type PlanetId,
} from './data';

export interface SimBody {
  uid: number;
  defId: string;
  x: number; // meters from chamber left edge (0..chamberWidthM)
  y: number; // meters ABOVE ground (0 = on ground, grows upward)
  vx: number; // m/s (positive right)
  vy: number; // m/s (positive upward)
  angle: number; // radians
  omega: number; // rad/s
  radius: number; // effective collision radius in meters
  halfW: number; // half width in meters
  halfH: number; // half height in meters
  isDragging: boolean;
  isFrozen: boolean; // held at drop bar before synchronized drop
  // Squash & stretch visual state
  scaleX: number;
  scaleY: number;
  crackLevel: number; // 0..2 subtle glass crack mark after heavy hit
  // Telemetry
  dropStartHeight: number;
  fallTime: number;
  measuring: boolean;
  hasLanded: boolean;
  firstLandTime: number | null;
  impactSpeed: number;
  lastImpactSpeed: number;
  bounceCount: number;
  maxBounceHeight: number;
  thrown: boolean;
  trail: Array<{ x: number; y: number }>;
}

export interface ImpactEvent {
  type: 'floor' | 'wall' | 'body';
  x: number;
  y: number;
  speed: number;
  mass: number;
  material: MaterialType;
  bodyUid: number;
}

export interface SimConfig {
  planetId: PlanetId;
  chamberWidthMeters: number;
  chamberHeightMeters: number;
  airResistance: boolean;
}

export interface DragSample {
  x: number;
  y: number;
  t: number; // seconds
}

const SUBSTEPS = 4;
const MAX_DT = 0.05;
const AIR_DENSITY_BASE = 0.04; // tuned so light objects noticeably lag when drag is enabled
const MAX_SPEED = 45;
const SLEEP_VY = 0.28;
const SLEEP_VX = 0.06;

let nextBodyUid = 1;

export function createBody(
  defId: string,
  x: number,
  y: number,
  options?: { frozen?: boolean }
): SimBody {
  const def = OBJECT_MAP[defId];
  if (!def) {
    throw new Error(`Unknown object definition: ${defId}`);
  }
  const halfW = def.width / 2;
  const halfH = def.height / 2;
  const radius =
    def.shape === 'circle' || def.shape === 'coin'
      ? Math.max(halfW, halfH)
      : Math.sqrt(halfW * halfW + halfH * halfH) * 0.72;

  return {
    uid: nextBodyUid++,
    defId,
    x,
    y: Math.max(halfH, y),
    vx: 0,
    vy: 0,
    angle: 0,
    omega: 0,
    radius,
    halfW,
    halfH,
    isDragging: false,
    isFrozen: options?.frozen ?? false,
    scaleX: 1,
    scaleY: 1,
    crackLevel: 0,
    dropStartHeight: Math.max(0, y - halfH),
    fallTime: 0,
    measuring: !options?.frozen,
    hasLanded: false,
    firstLandTime: null,
    impactSpeed: 0,
    lastImpactSpeed: 0,
    bounceCount: 0,
    maxBounceHeight: 0,
    thrown: false,
    trail: [],
  };
}

export function resetBodyIdCounter(): void {
  nextBodyUid = 1;
}

/** Vertical clearance from the ground to the bottom of the body (meters). */
export function getBottomClearance(body: SimBody): number {
  return Math.max(0, body.y - body.halfH);
}

/** Analytical free-fall time in vacuum: t = sqrt(2h / g). */
export function analyticalFallTime(heightMeters: number, gravity: number): number {
  if (heightMeters <= 0 || gravity <= 0) return 0;
  return Math.sqrt((2 * heightMeters) / gravity);
}

/** Analytical impact speed in vacuum: v = sqrt(2gh). */
export function analyticalImpactSpeed(heightMeters: number, gravity: number): number {
  if (heightMeters <= 0 || gravity <= 0) return 0;
  return Math.sqrt(2 * gravity * heightMeters);
}

/** Effective half-height accounting softly for rotation on boxes/capsules. */
function effectiveSupportHalfHeight(body: SimBody, def: ObjectDef): number {
  if (def.shape === 'circle' || def.shape === 'coin') {
    return body.halfH;
  }
  const c = Math.abs(Math.cos(body.angle));
  const s = Math.abs(Math.sin(body.angle));
  return body.halfW * s + body.halfH * c;
}

/** Effective half-width accounting softly for rotation. */
function effectiveSupportHalfWidth(body: SimBody, def: ObjectDef): number {
  if (def.shape === 'circle' || def.shape === 'coin') {
    return body.halfW;
  }
  const c = Math.abs(Math.cos(body.angle));
  const s = Math.abs(Math.sin(body.angle));
  return body.halfW * c + body.halfH * s;
}

/** Estimate throw velocity (m/s) from recent pointer drag samples. */
export function computeThrowVelocity(samples: DragSample[]): { vx: number; vy: number } {
  if (samples.length < 2) return { vx: 0, vy: 0 };
  const latest = samples[samples.length - 1];
  // Use samples from the last 0.09 seconds for crisp, natural flicks
  let oldest = samples[0];
  for (let i = samples.length - 2; i >= 0; i--) {
    if (latest.t - samples[i].t <= 0.09) {
      oldest = samples[i];
    } else {
      break;
    }
  }
  const dt = latest.t - oldest.t;
  if (dt < 0.008) return { vx: 0, vy: 0 };

  const rawVx = (latest.x - oldest.x) / dt;
  const rawVy = (latest.y - oldest.y) / dt;
  const maxThrow = 18;
  return {
    vx: Math.max(-maxThrow, Math.min(maxThrow, rawVx * 0.92)),
    vy: Math.max(-maxThrow, Math.min(maxThrow, rawVy * 0.92)),
  };
}

/** Step simulation forward by dt seconds, returning impact events for VFX/audio. */
export function stepSimulation(
  bodies: SimBody[],
  rawDt: number,
  config: SimConfig,
  timeScale = 1
): ImpactEvent[] {
  const clampedDt = Math.min(Math.max(rawDt, 0), MAX_DT) * timeScale;
  if (clampedDt <= 0) return [];

  const planet = PLANET_MAP[config.planetId];
  const g = planet.gravity;
  const airDensity = config.airResistance ? planet.atmosphereDensity * AIR_DENSITY_BASE : 0;
  const dt = clampedDt / SUBSTEPS;
  const events: ImpactEvent[] = [];

  for (let step = 0; step < SUBSTEPS; step++) {
    // 1. Integrate forces & positions
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      const def = OBJECT_MAP[b.defId];
      if (!def) continue;

      // Smoothly relax squash & stretch back to (1, 1)
      const relax = 1 - Math.exp(-16 * dt);
      b.scaleX += (1 - b.scaleX) * relax;
      b.scaleY += (1 - b.scaleY) * relax;

      if (b.isDragging || b.isFrozen) continue;

      // Advance fall stopwatch while before first landing
      if (b.measuring && !b.hasLanded) {
        b.fallTime += dt;
      }

      // Gravity (a = g downward => negative vy)
      let ay = -g;
      let ax = 0;

      // Optional quadratic aerodynamic drag (shows terminal velocity & Galileo contrast)
      if (airDensity > 0) {
        const speed = Math.hypot(b.vx, b.vy);
        if (speed > 0.001) {
          const area = Math.max(def.width, def.height);
          const dragMag = (airDensity * def.dragCoeff * area * speed * speed) / Math.max(0.015, def.mass);
          // Clamp drag deceleration so light objects never reverse direction
          const clampedDrag = Math.min(dragMag, speed / dt);
          ax -= (b.vx / speed) * clampedDrag;
          ay -= (b.vy / speed) * clampedDrag;
        }
      }

      b.vx += ax * dt;
      b.vy += ay * dt;

      // Clamp maximum speed for stability
      const totalSpeed = Math.hypot(b.vx, b.vy);
      if (totalSpeed > MAX_SPEED) {
        const s = MAX_SPEED / totalSpeed;
        b.vx *= s;
        b.vy *= s;
      }

      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.angle += b.omega * dt;

      // Gentle air damping on rotation
      b.omega *= Math.max(0, 1 - 0.35 * dt);

      // Floor collision
      const supportH = effectiveSupportHalfHeight(b, def);
      if (b.y - supportH <= 0) {
        const impactVy = -b.vy;
        b.y = supportH;

        if (impactVy > SLEEP_VY) {
          // Record first landing telemetry
          if (!b.hasLanded) {
            b.hasLanded = true;
            b.firstLandTime = b.fallTime;
            b.impactSpeed = Math.hypot(b.vx, impactVy);
            b.measuring = false;
          }
          b.lastImpactSpeed = impactVy;

          // Rebound based on restitution
          const bounceVy = impactVy * def.restitution;
          if (bounceVy > SLEEP_VY) {
            b.vy = bounceVy;
            b.bounceCount += 1;
            const squashAmount = Math.min(0.28, impactVy * 0.022 * (0.4 + def.restitution));
            b.scaleX = 1 + squashAmount;
            b.scaleY = 1 - squashAmount;
          } else {
            b.vy = 0;
          }

          // Glass crack visual on high-speed impact
          if (def.material === 'glass' && impactVy > 8.5) {
            b.crackLevel = Math.min(2, impactVy > 14 ? 2 : 1);
          }

          // Surface friction & spin coupling
          const frictionFactor = Math.max(0, 1 - def.friction * 0.22);
          b.vx *= frictionFactor;
          if (def.shape === 'circle' || def.shape === 'coin') {
            b.omega = b.vx / Math.max(0.15, b.radius);
          } else {
            b.omega *= 0.65;
            // Gently level flat objects onto a resting face
            const snap = Math.round(b.angle / (Math.PI / 2)) * (Math.PI / 2);
            b.angle += (snap - b.angle) * 0.32;
          }

          if (impactVy > 0.85) {
            events.push({
              type: 'floor',
              x: b.x,
              y: 0,
              speed: impactVy,
              mass: def.mass,
              material: def.material,
              bodyUid: b.uid,
            });
          }
        } else {
          // Resting on ground
          if (!b.hasLanded && Math.abs(b.vy) >= 0) {
            b.hasLanded = true;
            b.firstLandTime = b.fallTime;
            b.impactSpeed = Math.hypot(b.vx, impactVy);
            b.measuring = false;
          }
          b.vy = 0;
          // Rolling / sliding friction
          const rollingDrag = def.shape === 'car' ? 0.55 : def.shape === 'circle' ? 1.15 : 4.2;
          const damp = Math.exp(-rollingDrag * def.friction * dt);
          b.vx *= damp;
          if (Math.abs(b.vx) < SLEEP_VX) {
            b.vx = 0;
            b.omega = 0;
          } else if (def.shape === 'circle' || def.shape === 'coin' || def.shape === 'car') {
            b.omega = b.vx / Math.max(0.15, b.radius);
          }
          if (def.shape !== 'circle' && def.shape !== 'coin') {
            const snap = Math.round(b.angle / (Math.PI / 2)) * (Math.PI / 2);
            b.angle += (snap - b.angle) * Math.min(1, 10 * dt);
          }
        }
      }

      // Track peak bounce height after landing
      if (b.hasLanded && b.bounceCount > 0) {
        const h = Math.max(0, b.y - supportH);
        if (h > b.maxBounceHeight) {
          b.maxBounceHeight = h;
        }
      }

      // Left / right chamber wall collisions
      const supportW = effectiveSupportHalfWidth(b, def);
      if (b.x - supportW < 0) {
        b.x = supportW;
        const speed = Math.abs(b.vx);
        if (speed > 0.3) {
          b.vx = speed * Math.max(0.25, def.restitution * 0.78);
          b.omega *= -0.7;
          events.push({
            type: 'wall',
            x: 0,
            y: b.y,
            speed,
            mass: def.mass,
            material: def.material,
            bodyUid: b.uid,
          });
        } else {
          b.vx = 0;
        }
      } else if (b.x + supportW > config.chamberWidthMeters) {
        b.x = config.chamberWidthMeters - supportW;
        const speed = Math.abs(b.vx);
        if (speed > 0.3) {
          b.vx = -speed * Math.max(0.25, def.restitution * 0.78);
          b.omega *= -0.7;
          events.push({
            type: 'wall',
            x: config.chamberWidthMeters,
            y: b.y,
            speed,
            mass: def.mass,
            material: def.material,
            bodyUid: b.uid,
          });
        } else {
          b.vx = 0;
        }
      }

      // Ceiling safety clamp
      const topLimit = Math.max(WORLD_HEIGHT_METERS * 1.12, config.chamberHeightMeters);
      if (b.y + supportH > topLimit) {
        b.y = topLimit - supportH;
        if (b.vy > 0) {
          b.vy = -b.vy * 0.35;
        }
      }
    }

    // 2. Body-to-body impulse collisions (mass-accurate)
    for (let i = 0; i < bodies.length; i++) {
      const a = bodies[i];
      if (a.isFrozen) continue;
      const defA = OBJECT_MAP[a.defId];
      if (!defA) continue;

      for (let j = i + 1; j < bodies.length; j++) {
        const b = bodies[j];
        if (b.isFrozen) continue;
        const defB = OBJECT_MAP[b.defId];
        if (!defB) continue;

        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const radiusFactorA = defA.shape === 'circle' || defA.shape === 'coin' ? 1.0 : 0.86;
        const radiusFactorB = defB.shape === 'circle' || defB.shape === 'coin' ? 1.0 : 0.86;
        const minDist = a.radius * radiusFactorA + b.radius * radiusFactorB;
        const distSq = dx * dx + dy * dy;

        if (distSq >= minDist * minDist) continue;

        let dist = Math.sqrt(distSq);
        let nx = 1;
        let ny = 0;
        if (dist > 0.0001) {
          nx = dx / dist;
          ny = dy / dist;
        } else {
          dist = 0.0001;
          nx = (i % 2 === 0 ? 1 : -1) * 0.707;
          ny = 0.707;
        }

        const invMassA = a.isDragging ? 0 : 1 / defA.mass;
        const invMassB = b.isDragging ? 0 : 1 / defB.mass;
        const invMassSum = invMassA + invMassB;
        if (invMassSum <= 0) continue;

        // Positional separation weighted by inverse mass
        const overlap = minDist - dist;
        const corr = (overlap / invMassSum) * 0.82;
        if (!a.isDragging) {
          a.x -= nx * corr * invMassA;
          a.y -= ny * corr * invMassA;
        }
        if (!b.isDragging) {
          b.x += nx * corr * invMassB;
          b.y += ny * corr * invMassB;
        }

        // Relative velocity along normal
        const rvx = b.vx - a.vx;
        const rvy = b.vy - a.vy;
        const velAlongNormal = rvx * nx + rvy * ny;
        if (velAlongNormal > 0) continue;

        const e = Math.min(defA.restitution, defB.restitution);
        const impulseMag = (-(1 + e) * velAlongNormal) / invMassSum;

        const ix = impulseMag * nx;
        const iy = impulseMag * ny;
        if (!a.isDragging) {
          a.vx -= ix * invMassA;
          a.vy -= iy * invMassA;
        }
        if (!b.isDragging) {
          b.vx += ix * invMassB;
          b.vy += iy * invMassB;
        }

        // Tangential spin coupling
        const tx = -ny;
        const ty = nx;
        const vt = rvx * tx + rvy * ty;
        if (!a.isDragging) a.omega -= vt * 0.14;
        if (!b.isDragging) b.omega += vt * 0.14;

        const hitSpeed = Math.abs(velAlongNormal);
        if (hitSpeed > 1.4 && step === 0) {
          events.push({
            type: 'body',
            x: a.x + nx * (a.radius * 0.85),
            y: a.y + ny * (a.radius * 0.85),
            speed: hitSpeed,
            mass: Math.max(defA.mass, defB.mass),
            material: defA.mass >= defB.mass ? defA.material : defB.material,
            bodyUid: a.uid,
          });
        }
      }
    }
  }

  // Update light motion trails once per frame (outside substeps)
  for (let i = 0; i < bodies.length; i++) {
    const b = bodies[i];
    const speed = Math.hypot(b.vx, b.vy);
    if (!b.isDragging && !b.isFrozen && speed > 3.2) {
      b.trail.push({ x: b.x, y: b.y });
      if (b.trail.length > 9) b.trail.shift();
    } else if (b.trail.length > 0) {
      b.trail.shift();
    }
  }

  return events;
}

/** Check whether a Drop Challenge's objective has been achieved. */
export function evaluateChallengeProgress(
  challenge: ChallengeDef,
  bodies: SimBody[],
  chamberWidthMeters: number
): { complete: boolean; progressLabel: string; ratio: number } {
  if (bodies.length === 0) {
    return { complete: false, progressLabel: 'Jatuhkan benda untuk memulai', ratio: 0 };
  }

  if (challenge.minBounces !== undefined) {
    const best = bodies.reduce((m, b) => {
      if (challenge.targetHeightMeters && b.dropStartHeight < challenge.targetHeightMeters - 0.15) {
        return m;
      }
      return Math.max(m, b.bounceCount);
    }, 0);
    const highestDrop = bodies.reduce((m, b) => Math.max(m, b.dropStartHeight), 0);
    if (challenge.targetHeightMeters && highestDrop < challenge.targetHeightMeters - 0.15 && best === 0) {
      return {
        complete: false,
        progressLabel: `Tinggi lempar: ${highestDrop.toFixed(1)} / ${challenge.targetHeightMeters.toFixed(1)} m`,
        ratio: Math.min(0.45, highestDrop / challenge.targetHeightMeters * 0.45),
      };
    }
    return {
      complete: best >= challenge.minBounces,
      progressLabel: `Pantulan: ${best} / ${challenge.minBounces}`,
      ratio: Math.min(1, best / challenge.minBounces),
    };
  }

  if (challenge.requireSimultaneous && challenge.minObjectsLanded) {
    const landed = bodies.filter((b) => b.hasLanded).length;
    const distinctTypes = new Set(bodies.filter((b) => b.hasLanded).map((b) => b.defId)).size;
    const done = landed >= challenge.minObjectsLanded && distinctTypes >= 2;
    return {
      complete: done,
      progressLabel: `Mendarat: ${Math.min(landed, challenge.minObjectsLanded)} / ${challenge.minObjectsLanded} jenis benda`,
      ratio: Math.min(1, distinctTypes / 2),
    };
  }

  if (challenge.targetZoneXNorm !== undefined && challenge.targetZoneWidthNorm !== undefined) {
    const minX = (challenge.targetZoneXNorm - challenge.targetZoneWidthNorm / 2) * chamberWidthMeters;
    const maxX = (challenge.targetZoneXNorm + challenge.targetZoneWidthNorm / 2) * chamberWidthMeters;
    const inZone = bodies.some((b) => b.hasLanded && b.x >= minX && b.x <= maxX && Math.abs(b.vx) < 1.2);
    return {
      complete: inZone,
      progressLabel: inZone ? 'Tepat sasaran!' : 'Arahkan benda ke zona target',
      ratio: inZone ? 1 : 0.25,
    };
  }

  if (challenge.minImpactSpeed !== undefined) {
    const fastest = bodies.reduce((m, b) => Math.max(m, b.impactSpeed), 0);
    return {
      complete: fastest >= challenge.minImpactSpeed,
      progressLabel: `Kecepatan puncak: ${fastest.toFixed(1)} / ${challenge.minImpactSpeed} m/s`,
      ratio: Math.min(1, fastest / challenge.minImpactSpeed),
    };
  }

  if (challenge.minObjectsLanded !== undefined) {
    const landed = bodies.filter((b) => b.hasLanded).length;
    return {
      complete: landed >= challenge.minObjectsLanded,
      progressLabel: `Mendarat: ${landed} / ${challenge.minObjectsLanded} benda`,
      ratio: Math.min(1, landed / challenge.minObjectsLanded),
    };
  }

  return { complete: false, progressLabel: 'Dalam eksperimen', ratio: 0 };
}
