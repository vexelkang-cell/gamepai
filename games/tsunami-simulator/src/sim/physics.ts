import { getTerrainHeight, getTerrainSlope } from './terrain';
import {
  DebrisPiece,
  ENTITY_BLUEPRINTS,
  Particle,
  SimEntity,
  SimTelemetry,
  SoundEvent,
  WORLD_WIDTH,
} from './types';
import { WaterState, measureWaveMetrics, sampleWater, syncSeawallsToWater } from './water';

const GRAVITY = 210; // Object vertical gravity in world units/s^2
const WATER_DENSITY = 0.042; // Tuned so buoyancy & drag feel crisp and weighty
const MAX_PARTICLES = 420;
const MAX_DEBRIS = 70;

export interface ParticlePool {
  items: Particle[];
  cursor: number;
}

export function createParticlePool(): ParticlePool {
  const items: Particle[] = new Array(MAX_PARTICLES);
  for (let i = 0; i < MAX_PARTICLES; i++) {
    items[i] = {
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 2,
      alpha: 1,
      life: 0,
      maxLife: 1,
      kind: 'spray',
      color: '#ffffff',
    };
  }
  return { items, cursor: 0 };
}

export function clearParticles(pool: ParticlePool): void {
  for (let i = 0; i < pool.items.length; i++) {
    pool.items[i].active = false;
  }
  pool.cursor = 0;
}

export function spawnParticle(
  pool: ParticlePool,
  x: number,
  y: number,
  vx: number,
  vy: number,
  size: number,
  life: number,
  kind: Particle['kind'],
  color: string
): void {
  const p = pool.items[pool.cursor];
  pool.cursor = (pool.cursor + 1) % pool.items.length;
  p.active = true;
  p.x = x;
  p.y = y;
  p.vx = vx;
  p.vy = vy;
  p.size = size;
  p.alpha = 1;
  p.life = 0;
  p.maxLife = life;
  p.kind = kind;
  p.color = color;
}

function getHouseRoofColors(variant: number): [string, string] {
  const palettes: Array<[string, string]> = [
    ['#c44536', '#f2e8cf'],
    ['#3d5a80', '#e0fbfc'],
    ['#d97706', '#fef3c7'],
    ['#2a9d8f', '#f1faee'],
  ];
  return palettes[variant % palettes.length];
}

function emitDebris(
  debris: DebrisPiece[],
  piece: DebrisPiece
): void {
  if (debris.length >= MAX_DEBRIS) {
    debris.shift();
  }
  debris.push(piece);
}

/** Simple deterministic pseudo-random helper for repeatable physics tests */
let prngState = 1337;
function nextRand(): number {
  prngState = (prngState * 1664525 + 1013904223) >>> 0;
  return prngState / 4294967296;
}
export function resetRng(seed = 1337): void {
  prngState = seed;
}

export interface PhysicsStepOutput {
  soundEvents: SoundEvent[];
  cameraShakeAdd: number;
}

/**
 * Advances entity physics, progressive structural damage, debris pieces, and particles.
 * Synchronizes intact seawalls back into the water solver.
 */
export function stepEntitiesAndParticles(
  water: WaterState,
  entities: SimEntity[],
  debris: DebrisPiece[],
  pool: ParticlePool,
  dt: number
): PhysicsStepOutput {
  const safeDt = Math.min(Math.max(dt, 0), 0.05);
  const soundEvents: SoundEvent[] = [];
  let cameraShakeAdd = 0;

  // Keep seawalls synchronized with water terrain barrier
  syncSeawallsToWater(water, entities);

  // Ambient breaking wave spray particles
  for (let i = 2; i < water.n - 2; i += 2) {
    const f = water.foam[i];
    const d = water.depth[i];
    const u = water.vel[i];
    if (f > 0.42 && d > 4 && Math.abs(u) > 65 && nextRand() < f * safeDt * 18) {
      const x = (i + 0.5) * water.dx;
      const y = water.baseTerrain[i] + d;
      spawnParticle(
        pool,
        x + (nextRand() - 0.5) * 14,
        y + 1,
        u * (0.45 + nextRand() * 0.45) + (nextRand() - 0.5) * 28,
        38 + nextRand() * Math.min(130, Math.abs(u) * 0.65),
        2.5 + nextRand() * 3.8,
        0.45 + nextRand() * 0.45,
        nextRand() < 0.7 ? 'spray' : 'foam',
        nextRand() < 0.55 ? '#f0f9ff' : '#bae6fd'
      );
    }
  }

  // Update each simulation entity
  for (let i = 0; i < entities.length; i++) {
    const e = entities[i];
    const bp = ENTITY_BLUEPRINTS[e.kind];

    if (e.shakeTimer > 0) e.shakeTimer = Math.max(0, e.shakeTimer - safeDt);
    if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - safeDt * 3.5);

    const wSample = sampleWater(water, e.x);
    const wLeft = sampleWater(water, e.x - e.width * 0.38);
    const wRight = sampleWater(water, e.x + e.width * 0.38);
    const localSurface = (wSample.surfaceY + wLeft.surfaceY + wRight.surfaceY) / 3;
    const localDepth = Math.max(wSample.depth, wLeft.depth * 0.7, wRight.depth * 0.7);
    const localVelX = (wSample.velX * 0.5 + wLeft.velX * 0.25 + wRight.velX * 0.25);

    // Submerged height & ratio (0..1)
    const submergedH = Math.max(0, Math.min(e.height, localSurface - e.y));
    const submergedRatio = localDepth > 0.6 ? submergedH / Math.max(1, e.height) : 0;
    e.submergedRatio = submergedRatio;

    // Hydrodynamic drag force magnitude (scales with velocity^2 and submerged area)
    const relVelX = localVelX - e.vx;
    const submergedArea = Math.max(0, submergedH) * (e.width * 0.42 + 12);
    const dragForceX =
      WATER_DENSITY * e.dragCoeff * submergedArea * relVelX * Math.abs(relVelX) * 0.042;
    const absDrag = Math.abs(dragForceX);

    // Wave pressure splash when fast water strikes tall anchored object
    if (e.anchored && submergedRatio > 0.08 && Math.abs(localVelX) > 38 && nextRand() < safeDt * 24) {
      const impactSide = localVelX > 0 ? e.x - e.width * 0.45 : e.x + e.width * 0.45;
      spawnParticle(
        pool,
        impactSide,
        Math.min(e.y + e.height, localSurface),
        -localVelX * 0.25 + (nextRand() - 0.5) * 40,
        45 + Math.min(130, Math.abs(localVelX) * 0.65) + nextRand() * 35,
        2.5 + nextRand() * 3.5,
        0.4 + nextRand() * 0.4,
        'spray',
        '#e0f2fe'
      );
    }

    // --- Progressive Structural Damage System ---
    const isStructure = e.anchored || e.kind === 'seawall' || e.kind === 'bridge';
    if (isStructure && e.damageStage !== 'collapsed' && submergedRatio > 0.05) {
      const flowSpeed = Math.abs(localVelX);
      const pressureThreshold = e.kind === 'seawall' ? 95 : e.kind === 'building' ? 52 : 28;
      if (flowSpeed > pressureThreshold || absDrag > e.anchorThreshold * 0.35) {
        const pressure = Math.max(0, flowSpeed - pressureThreshold * 0.65);
        const dps = (absDrag * 0.14 + pressure * 0.42) * Math.sqrt(Math.max(0.15, submergedRatio));
        const prevStage = e.damageStage;
        e.hp = Math.max(0, e.hp - dps * safeDt);
        e.shakeTimer = Math.max(e.shakeTimer, Math.min(0.35, dps * 0.01));

        const hpFrac = e.hp / e.maxHp;
        if (hpFrac <= 0) {
          e.damageStage = 'collapsed';
          e.hitFlash = 0.85;
          handleEntityCollapse(e, debris, pool, localVelX, soundEvents);
          cameraShakeAdd = Math.max(cameraShakeAdd, e.kind === 'building' ? 0.52 : 0.28);
        } else if (hpFrac < 0.48) {
          e.damageStage = 'damaged';
          if (prevStage !== 'damaged') {
            e.hitFlash = 0.55;
            handleEntityDamaged(e, debris, pool, localVelX, soundEvents);
            cameraShakeAdd = Math.max(cameraShakeAdd, 0.18);
          }
        } else if (hpFrac < 0.82) {
          e.damageStage = 'shaken';
          if (prevStage === 'intact') {
            soundEvents.push({ type: 'crack', intensity: 0.35 });
          }
        }
      }
    }

    // --- Anchored Objects (Buildings, Trees, Poles, Bridge, Seawall) ---
    if (e.anchored) {
      if (e.kind === 'tree_palm' || e.kind === 'tree_big') {
        // Trees sway elastically in water & wind!
        const windSway = Math.sin(water.ambientTime * 1.4 + e.swayPhase) * 0.04;
        const targetTilt = Math.max(-0.85, Math.min(0.85, (dragForceX / Math.max(20, e.anchorThreshold)) * 0.72));
        const stiffness = e.damageStage === 'damaged' ? 9 : 18;
        e.angVel += ((targetTilt + windSway) - e.angle) * stiffness * safeDt;
        e.angVel *= Math.exp(-3.6 * safeDt);
        e.angle += e.angVel * safeDt;

        // Uproot when hydrodynamic drag exceeds root anchor strength
        if (absDrag > e.anchorThreshold || e.damageStage === 'collapsed') {
          e.anchored = false;
          e.damageStage = e.damageStage === 'intact' ? 'damaged' : e.damageStage;
          e.vy = 28 + Math.min(60, Math.abs(localVelX) * 0.25);
          e.angVel += (localVelX >= 0 ? 1 : -1) * 1.4;
          soundEvents.push({ type: 'uproot', intensity: 0.6 });
          for (let p = 0; p < 8; p++) {
            spawnParticle(
              pool,
              e.x + (nextRand() - 0.5) * 20,
              e.y + 4,
              (nextRand() - 0.5) * 70 + localVelX * 0.35,
              30 + nextRand() * 65,
              3 + nextRand() * 3,
              0.55 + nextRand() * 0.35,
              'dust',
              '#78593c'
            );
          }
        }
      } else if (e.kind === 'utility_pole') {
        const tilt = Math.max(-0.55, Math.min(0.55, (dragForceX / 95) * 0.45));
        e.angle += (tilt - e.angle) * Math.min(1, safeDt * 6);
        if (absDrag > e.anchorThreshold || e.damageStage === 'collapsed') {
          e.anchored = false;
          e.damageStage = 'collapsed';
          e.angVel = (localVelX >= 0 ? 1 : -1) * 2.2;
          // Small electric spark burst on pole snap
          for (let p = 0; p < 9; p++) {
            spawnParticle(
              pool,
              e.x,
              e.y + e.height * 0.85,
              (nextRand() - 0.5) * 110,
              25 + nextRand() * 85,
              2.2 + nextRand() * 2.2,
              0.3 + nextRand() * 0.25,
              'spark',
              '#fde047'
            );
          }
          soundEvents.push({ type: 'crack', intensity: 0.65 });
        }
      } else if (e.kind === 'house_small' || e.kind === 'house_big' || e.kind === 'shophouse') {
        // Houses rock slightly when hit hard; can break free from foundation on severe waves
        if (e.damageStage === 'damaged') {
          const targetLean = Math.max(-0.22, Math.min(0.22, (localVelX >= 0 ? 0.14 : -0.14)));
          e.angle += (targetLean - e.angle) * Math.min(1, safeDt * 2.5);
        } else if (e.damageStage === 'collapsed') {
          // Collapsed house flattens into rubble and can slide slightly
          e.anchored = false;
          e.vy = Math.max(e.vy, 10);
          e.vx += localVelX * 0.18;
        } else if (absDrag > e.anchorThreshold && submergedRatio > 0.35) {
          // Severe wave dislodges lightweight wooden house
          e.anchored = false;
          e.damageStage = 'damaged';
          e.vx += (localVelX - e.vx) * 0.22;
          e.vy += 18;
        }
      } else if (e.kind === 'building') {
        if (e.damageStage === 'damaged') {
          const targetLean = localVelX >= 0 ? 0.08 : -0.08;
          e.angle += (targetLean - e.angle) * Math.min(1, safeDt * 1.4);
        } else if (e.damageStage === 'collapsed') {
          const targetLean = localVelX >= 0 ? 0.38 : -0.38;
          e.angle += (targetLean - e.angle) * Math.min(1, safeDt * 1.8);
          e.y = Math.max(getTerrainHeight(e.x) - e.height * 0.32, e.y - 24 * safeDt);
        }
      } else if (e.kind === 'tower') {
        if (e.damageStage === 'damaged') {
          e.angle += ((localVelX >= 0 ? 0.18 : -0.18) - e.angle) * Math.min(1, safeDt * 1.8);
        } else if (e.damageStage === 'collapsed') {
          e.anchored = false;
          e.angVel = (localVelX >= 0 ? 1 : -1) * 1.6;
        }
      } else if (e.kind === 'bridge' && e.damageStage === 'collapsed') {
        // Collapsed bridge settles gently down toward canal floor
        const floorY = getTerrainHeight(e.x);
        if (e.y > floorY + 2) {
          e.y = Math.max(floorY + 2, e.y - 38 * safeDt);
          e.angle += (0.14 - e.angle) * safeDt * 2;
        }
      }
      continue;
    }

    // --- Dynamic Free-Moving Objects (Vehicles, Boats, Uprooted Trees, Detached Buildings/Rubble) ---
    const groundY = getTerrainHeight(e.x);
    const groundSlope = getTerrainSlope(e.x);

    // Vertical forces: gravity + buoyancy
    let fy = -e.mass * GRAVITY;
    if (submergedRatio > 0) {
      const targetBuoy = e.mass * GRAVITY * e.buoyancy * Math.pow(submergedRatio, 0.85);
      // Damp vertical water bobbing cleanly so boats float smoothly
      const verticalWaterDamp = -e.vy * e.mass * (e.kind === 'boat' ? 4.8 : 3.2) * submergedRatio;
      fy += targetBuoy + verticalWaterDamp;
    }

    // Horizontal forces: hydrodynamic drag + slope slide when grounded
    let fx = dragForceX;
    // Extra current coupling when floating so boats & debris ride the wave velocity naturally
    if (submergedRatio > 0.25) {
      const coupling = e.kind === 'boat' ? 4.2 : e.buoyancy >= 0.8 ? 3.2 : 1.7;
      fx += (localVelX - e.vx) * e.mass * coupling * submergedRatio;
    }

    // Apply acceleration
    e.vx += (fx / e.mass) * safeDt;
    e.vy += (fy / e.mass) * safeDt;

    // Gentle air drag
    e.vx *= Math.exp(-0.28 * safeDt);
    e.vy *= Math.exp(-0.18 * safeDt);

    // Clamp max speeds for stability
    e.vx = Math.max(-290, Math.min(290, e.vx));
    e.vy = Math.max(-260, Math.min(240, e.vy));

    // Integrate position
    e.x += e.vx * safeDt;
    e.y += e.vy * safeDt;

    // World bounds containment
    if (e.x < 40) {
      e.x = 40;
      e.vx = Math.abs(e.vx) * 0.35;
    } else if (e.x > WORLD_WIDTH - 45) {
      e.x = WORLD_WIDTH - 45;
      e.vx = -Math.abs(e.vx) * 0.35;
    }

    // Ground collision & friction
    const newGroundY = getTerrainHeight(e.x);
    const onGround = e.y <= newGroundY + 0.5;
    if (onGround) {
      e.y = newGroundY;
      if (e.vy < 0) {
        if (e.vy < -65) {
          e.vy = -e.vy * 0.14;
        } else {
          e.vy = 0;
        }
      }
      // Stronger friction when out of water, slipperier when buoyant/submerged
      const frictionFactor = submergedRatio > 0.4 ? 1.1 : 6.2;
      e.vx *= Math.exp(-frictionFactor * safeDt);
      // Slight gravitational pull along steep beach/hill slope
      if (Math.abs(groundSlope) > 0.08 && submergedRatio < 0.7) {
        e.vx -= groundSlope * GRAVITY * 0.55 * safeDt;
      }
    }

    // Angular physics: boats follow wave slope + capsize in extreme surges; vehicles tumble
    if (submergedRatio > 0.18) {
      const waveSlope = Math.atan2(wRight.surfaceY - wLeft.surfaceY, e.width * 0.76);
      if (e.kind === 'boat') {
        const rough = Math.abs(localVelX) > 105 && Math.abs(waveSlope) > 0.32;
        if (rough && !e.capsized && Math.abs(e.angle) > 0.75) {
          e.capsized = true;
          soundEvents.push({ type: 'splash', intensity: 0.7 });
        }
        const targetAngle = e.capsized ? Math.PI : Math.max(-0.95, Math.min(0.95, waveSlope * 1.15));
        e.angVel += (targetAngle - e.angle) * (e.capsized ? 3.5 : 8.5) * safeDt;
        if (rough) e.angVel += (localVelX > 0 ? 1 : -1) * 1.9 * safeDt;
        e.angVel *= Math.exp(-3.2 * safeDt);
      } else if (e.kind === 'car' || e.kind === 'truck' || e.kind === 'motorcycle') {
        // Vehicles can pitch & flip upside down when shoved by strong bore
        if (Math.abs(localVelX) > 82 && submergedRatio > 0.35) {
          e.angVel += (localVelX >= 0 ? 1 : -1) * (2.6 - e.mass * 0.04) * safeDt;
          if (Math.abs(e.angle) > 1.8) e.capsized = true;
        } else {
          const restAngle = e.capsized ? Math.PI : waveSlope * 0.9;
          e.angVel += (restAngle - e.angle) * 2.5 * safeDt;
        }
        e.angVel *= Math.exp(-2.2 * safeDt);
      } else if (e.kind === 'tree_palm' || e.kind === 'tree_big' || e.kind === 'utility_pole') {
        // Uprooted trees & broken poles lie flat along the flow
        const flatTarget = e.vx >= 0 ? Math.PI * 0.48 : -Math.PI * 0.48;
        e.angVel += (flatTarget - e.angle) * 2.4 * safeDt;
        e.angVel *= Math.exp(-2.0 * safeDt);
      } else {
        // Dislodged buildings/rubble tumble gently
        e.angVel += waveSlope * 2.5 * safeDt;
        e.angVel *= Math.exp(-2.8 * safeDt);
      }
    } else if (onGround) {
      // Settle smoothly on terrain slope
      let restAngle = Math.atan(groundSlope);
      if (e.kind === 'tree_palm' || e.kind === 'tree_big' || e.kind === 'utility_pole') {
        restAngle += e.angle >= 0 ? Math.PI * 0.48 : -Math.PI * 0.48;
      } else if (e.capsized) {
        restAngle += Math.PI;
      }
      e.angVel += (restAngle - e.angle) * 6.5 * safeDt;
      e.angVel *= Math.exp(-5.0 * safeDt);
    }

    e.angle += e.angVel * safeDt;
    // Normalize angle softly to [-PI*1.2, PI*1.2]
    if (e.angle > Math.PI * 1.15) e.angle -= Math.PI * 2;
    if (e.angle < -Math.PI * 1.15) e.angle += Math.PI * 2;

    // Keep track of unused bp reference cleanliness
    void bp;
  }

  // Update floating debris pieces
  for (let i = debris.length - 1; i >= 0; i--) {
    const d = debris[i];
    d.age += safeDt;
    if (d.age > d.maxAge) {
      debris.splice(i, 1);
      continue;
    }

    const w = sampleWater(water, d.x);
    const subH = Math.max(0, Math.min(d.height, w.surfaceY - d.y));
    const subR = w.depth > 0.5 ? subH / Math.max(1, d.height) : 0;

    let fy = -GRAVITY;
    if (subR > 0) {
      fy += GRAVITY * d.buoyancy * Math.pow(subR, 0.8) - d.vy * 4.5 * subR;
      d.vx += (w.velX - d.vx) * 2.8 * subR * safeDt;
      d.angVel += (Math.sin(water.ambientTime * 2 + i) * 0.4 + (w.velX > 0 ? 0.6 : -0.6)) * subR * safeDt;
    }
    d.vy += fy * safeDt;
    d.x += d.vx * safeDt;
    d.y += d.vy * safeDt;
    d.angle += d.angVel * safeDt;
    d.angVel *= Math.exp(-1.9 * safeDt);

    const gY = getTerrainHeight(d.x);
    if (d.y < gY + 1) {
      d.y = gY + 1;
      if (d.vy < 0) d.vy = -d.vy * 0.12;
      d.vx *= Math.exp(-4.5 * safeDt);
      d.angVel *= Math.exp(-5 * safeDt);
    }
    if (d.x < 20 || d.x > WORLD_WIDTH - 20) {
      debris.splice(i, 1);
    }
  }

  // Update pooled particles in-place (zero GC)
  for (let i = 0; i < pool.items.length; i++) {
    const p = pool.items[i];
    if (!p.active) continue;
    p.life += safeDt;
    if (p.life >= p.maxLife) {
      p.active = false;
      continue;
    }
    p.vy -= (p.kind === 'foam' ? 140 : p.kind === 'dust' ? 85 : 220) * safeDt;
    p.x += p.vx * safeDt;
    p.y += p.vy * safeDt;
    p.alpha = 1 - p.life / p.maxLife;
  }

  return { soundEvents, cameraShakeAdd };
}

function handleEntityDamaged(
  e: SimEntity,
  debris: DebrisPiece[],
  pool: ParticlePool,
  flowVelX: number,
  soundEvents: SoundEvent[]
): void {
  soundEvents.push({ type: 'crack', intensity: 0.65 });
  const push = flowVelX >= 0 ? 1 : -1;

  // Houses lose their roof as an actual floating debris piece!
  if ((e.kind === 'house_small' || e.kind === 'house_big') && !e.roofDetached) {
    e.roofDetached = true;
    const [roofColor, wallColor] = getHouseRoofColors(e.variant);
    emitDebris(debris, {
      x: e.x,
      y: e.y + e.height * 0.68,
      vx: flowVelX * 0.52 + push * 28,
      vy: 75 + nextRand() * 35,
      angle: 0,
      angVel: push * 1.4,
      width: e.width * 1.12,
      height: e.height * 0.34,
      color: roofColor,
      accentColor: wallColor,
      shape: 'roof_gable',
      buoyancy: 1.55,
      age: 0,
      maxAge: 28,
    });
  }

  for (let p = 0; p < 10; p++) {
    spawnParticle(
      pool,
      e.x + (nextRand() - 0.5) * e.width * 0.7,
      e.y + nextRand() * e.height * 0.7,
      flowVelX * 0.35 + (nextRand() - 0.5) * 90,
      40 + nextRand() * 90,
      3 + nextRand() * 4,
      0.6 + nextRand() * 0.5,
      p < 5 ? 'dust' : 'debris',
      p < 5 ? '#cbd5e1' : '#8d6e63'
    );
  }
}

function handleEntityCollapse(
  e: SimEntity,
  debris: DebrisPiece[],
  pool: ParticlePool,
  flowVelX: number,
  soundEvents: SoundEvent[]
): void {
  soundEvents.push({ type: 'collapse', intensity: e.kind === 'building' ? 1.0 : 0.78 });
  const push = flowVelX >= 0 ? 1 : -1;

  if ((e.kind === 'house_small' || e.kind === 'house_big') && !e.roofDetached) {
    e.roofDetached = true;
    const [roofColor, wallColor] = getHouseRoofColors(e.variant);
    emitDebris(debris, {
      x: e.x,
      y: e.y + e.height * 0.65,
      vx: flowVelX * 0.55 + push * 35,
      vy: 90,
      angle: 0,
      angVel: push * 1.8,
      width: e.width * 1.1,
      height: e.height * 0.34,
      color: roofColor,
      accentColor: wallColor,
      shape: 'roof_gable',
      buoyancy: 1.5,
      age: 0,
      maxAge: 32,
    });
  }

  if (e.kind === 'bridge') {
    for (let s = -1; s <= 1; s++) {
      emitDebris(debris, {
        x: e.x + s * 46,
        y: e.y + 8,
        vx: flowVelX * 0.3 + s * 20,
        vy: 35 + nextRand() * 25,
        angle: 0,
        angVel: push * (0.6 + nextRand() * 0.8),
        width: 52,
        height: 14,
        color: '#94a3b8',
        accentColor: '#475569',
        shape: 'bridge_deck',
        buoyancy: 0.45,
        age: 0,
        maxAge: 28,
      });
    }
  } else {
    const count = e.kind === 'building' ? 7 : 4;
    for (let k = 0; k < count; k++) {
      emitDebris(debris, {
        x: e.x + (nextRand() - 0.5) * e.width * 0.75,
        y: e.y + 12 + nextRand() * e.height * 0.55,
        vx: flowVelX * 0.4 + (nextRand() - 0.5) * 70,
        vy: 45 + nextRand() * 80,
        angle: (nextRand() - 0.5) * 0.8,
        angVel: (nextRand() - 0.5) * 3.5,
        width: 14 + nextRand() * 18,
        height: 6 + nextRand() * 8,
        color: e.kind === 'building' ? '#94a3b8' : '#b08968',
        accentColor: '#475569',
        shape: e.kind === 'building' ? 'concrete' : 'plank',
        buoyancy: e.kind === 'building' ? 0.35 : 1.45,
        age: 0,
        maxAge: 26,
      });
    }
  }

  for (let p = 0; p < 18; p++) {
    spawnParticle(
      pool,
      e.x + (nextRand() - 0.5) * e.width * 0.9,
      e.y + nextRand() * e.height * 0.75,
      flowVelX * 0.3 + (nextRand() - 0.5) * 120,
      30 + nextRand() * 115,
      3.5 + nextRand() * 5,
      0.7 + nextRand() * 0.65,
      p < 10 ? 'dust' : 'debris',
      p < 10 ? '#e2e8f0' : e.kind === 'building' ? '#64748b' : '#7f5539'
    );
  }
}

export function computeTelemetry(
  water: WaterState,
  entities: SimEntity[],
  elapsedSimTime: number
): SimTelemetry {
  const wm = measureWaveMetrics(water);
  let damagedBuildings = 0;
  let totalBuildings = 0;
  let washedAwayObjects = 0;

  for (let i = 0; i < entities.length; i++) {
    const e = entities[i];
    const bp = ENTITY_BLUEPRINTS[e.kind];
    if (bp.isBuilding) {
      totalBuildings++;
      if (e.damageStage === 'damaged' || e.damageStage === 'collapsed') {
        damagedBuildings++;
      }
    }
    const moved = Math.abs(e.x - e.initialX);
    if (moved > 32 || e.capsized || (!e.anchored && bp.startsAnchored)) {
      washedAwayObjects++;
    }
  }

  return {
    phase: water.phase,
    waveHeightM: wm.maxWaveHeightM,
    peakWaveHeightM: water.peakWaveHeightM,
    waveSpeedMs: wm.waveSpeedMs,
    distanceFromShoreM: wm.distanceFromShoreM,
    floodDepthM: wm.floodDepthM,
    damagedBuildings,
    totalBuildings,
    washedAwayObjects,
    elapsedSimTime,
    entityCount: entities.length,
  };
}
