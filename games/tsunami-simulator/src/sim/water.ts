import { getTerrainHeight } from './terrain';
import {
  SEA_LEVEL,
  SHORE_X,
  SimEntity,
  SimParams,
  TsunamiPhase,
  UNITS_PER_METER,
  WORLD_WIDTH,
} from './types';

export const WATER_CELLS = 160;
export const CELL_DX = WORLD_WIDTH / WATER_CELLS;
const GRAVITY = 280; // Tuned for visually authentic wave speed & dramatic coastal scale
const MIN_DEPTH = 0.02;

export interface WaterState {
  n: number;
  dx: number;
  baseTerrain: Float32Array;
  effTerrain: Float32Array; // terrain + intact seawalls
  depth: Float32Array;
  vel: Float32Array;
  foam: Float32Array;
  // Scratch buffers to guarantee zero GC allocations per frame
  fluxH: Float32Array;
  fluxU: Float32Array;
  nextDepth: Float32Array;
  nextVel: Float32Array;
  // Wave generator clock
  waveActive: boolean;
  waveElapsed: number;
  drawbackTime: number;
  pulseDuration: number;
  waveTargetHeight: number; // world units
  waveTargetSpeed: number; // world units/s
  phase: TsunamiPhase;
  peakWaveHeightM: number;
  shoreWaveCrossed: boolean;
  ambientTime: number;
}

export interface WaterSample {
  depth: number;
  surfaceY: number;
  terrainY: number;
  velX: number;
  foam: number;
}

export function createWaterState(): WaterState {
  const baseTerrain = new Float32Array(WATER_CELLS);
  const effTerrain = new Float32Array(WATER_CELLS);
  const depth = new Float32Array(WATER_CELLS);
  const vel = new Float32Array(WATER_CELLS);
  const foam = new Float32Array(WATER_CELLS);

  for (let i = 0; i < WATER_CELLS; i++) {
    const x = (i + 0.5) * CELL_DX;
    const h = getTerrainHeight(x);
    baseTerrain[i] = h;
    effTerrain[i] = h;
    // Ocean & canal start filled to calm sea level
    depth[i] = Math.max(0, SEA_LEVEL - h);
    vel[i] = 0;
    foam[i] = 0;
  }

  return {
    n: WATER_CELLS,
    dx: CELL_DX,
    baseTerrain,
    effTerrain,
    depth,
    vel,
    foam,
    fluxH: new Float32Array(WATER_CELLS + 1),
    fluxU: new Float32Array(WATER_CELLS + 1),
    nextDepth: new Float32Array(WATER_CELLS),
    nextVel: new Float32Array(WATER_CELLS),
    waveActive: false,
    waveElapsed: 0,
    drawbackTime: 1.8,
    pulseDuration: 9,
    waveTargetHeight: 85,
    waveTargetSpeed: 260,
    phase: 'idle',
    peakWaveHeightM: 0,
    shoreWaveCrossed: false,
    ambientTime: 0,
  };
}

export function resetWaterState(state: WaterState): void {
  for (let i = 0; i < state.n; i++) {
    const h = state.baseTerrain[i];
    state.effTerrain[i] = h;
    state.depth[i] = Math.max(0, SEA_LEVEL - h);
    state.vel[i] = 0;
    state.foam[i] = 0;
  }
  state.waveActive = false;
  state.waveElapsed = 0;
  state.phase = 'idle';
  state.peakWaveHeightM = 0;
  state.shoreWaveCrossed = false;
}

export function triggerTsunami(state: WaterState, params: SimParams): void {
  state.waveActive = true;
  state.waveElapsed = 0;
  // Brief realistic pre-wave sea drawback before the main crest enters
  state.drawbackTime = 1.6;
  state.pulseDuration = Math.max(4, params.waveDurationS);
  state.waveTargetHeight = params.waveHeightM * UNITS_PER_METER;
  state.waveTargetSpeed = params.waveSpeedMs * 8.2; // map m/s slider to dramatic visual speed
  state.phase = 'drawback';
  state.peakWaveHeightM = 0;
  state.shoreWaveCrossed = false;
}

/** Update effective terrain barrier elevation from intact seawalls */
export function syncSeawallsToWater(state: WaterState, entities: SimEntity[]): void {
  state.effTerrain.set(state.baseTerrain);
  for (let k = 0; k < entities.length; k++) {
    const e = entities[k];
    if (e.kind !== 'seawall' || e.damageStage === 'collapsed') continue;
    // Damaged seawalls offer reduced protection
    const integrity = e.damageStage === 'damaged' ? 0.58 : e.damageStage === 'shaken' ? 0.85 : 1.0;
    const wallTop = e.y + e.height * integrity * 0.92;
    const leftIdx = Math.max(0, Math.floor((e.x - e.width * 0.55) / state.dx));
    const rightIdx = Math.min(state.n - 1, Math.floor((e.x + e.width * 0.55) / state.dx));
    for (let i = leftIdx; i <= rightIdx; i++) {
      if (wallTop > state.effTerrain[i]) {
        state.effTerrain[i] = wallTop;
      }
    }
  }
}

/**
 * Steps the 1D shallow-water heightfield forward by dt seconds.
 * Uses internal sub-stepping to satisfy CFL stability across all intensity presets.
 */
export function stepWater(state: WaterState, dt: number): void {
  const safeDt = Math.min(Math.max(dt, 0), 0.05);
  state.ambientTime += safeDt;

  // Estimate max wave celerity to pick stable sub-step count
  let maxSpeed = 120;
  for (let i = 0; i < state.n; i++) {
    const d = state.depth[i];
    if (d > MIN_DEPTH) {
      const c = Math.sqrt(GRAVITY * d) + Math.abs(state.vel[i]);
      if (c > maxSpeed) maxSpeed = c;
    }
  }
  const cflDt = (0.38 * state.dx) / maxSpeed;
  const subSteps = Math.max(1, Math.min(8, Math.ceil(safeDt / cflDt)));
  const hdt = safeDt / subSteps;

  for (let s = 0; s < subSteps; s++) {
    stepWaterSub(state, hdt);
  }

  updateWaterPhase(state);
}

function stepWaterSub(state: WaterState, dt: number): void {
  const { n, dx, effTerrain, depth, vel, foam, nextDepth, nextVel, fluxH, fluxU } = state;

  // 1. Left ocean boundary condition: calm gentle waves OR tsunami wave maker
  if (state.waveActive) {
    state.waveElapsed += dt;
    const t = state.waveElapsed;
    const drawbackT = state.drawbackTime;
    const endT = drawbackT + state.pulseDuration;

    if (t < drawbackT) {
      // Pre-wave drawback: pull water gently seaward to reveal seabed!
      const prog = t / drawbackT;
      const pull = Math.sin(prog * Math.PI);
      const dropHeight = Math.min(28, state.waveTargetHeight * 0.24) * pull;
      for (let i = 0; i < 6; i++) {
        const targetEta = SEA_LEVEL - dropHeight * (1 - i / 6);
        const targetD = Math.max(4, targetEta - effTerrain[i]);
        depth[i] += (targetD - depth[i]) * Math.min(1, dt * 3.8);
        vel[i] += (-65 * pull - vel[i]) * Math.min(1, dt * 3.0);
      }
      // Subtle nearshore pull so beach visibly drains before the crest
      const shoreIdx = Math.floor(SHORE_X / dx);
      for (let i = Math.max(6, shoreIdx - 18); i < shoreIdx + 2; i++) {
        if (depth[i] > MIN_DEPTH) {
          vel[i] -= 105 * pull * dt;
        }
      }
    } else if (t <= endT) {
      // Main tsunami wave crest injection from deep ocean left
      const u = (t - drawbackT) / state.pulseDuration;
      // Asymmetric soliton-like wave shape: steep leading front, broad trailing surge
      const shape = Math.pow(Math.sin(Math.min(1, u) * Math.PI), 0.72);
      const frontBoost = Math.exp(-Math.pow((u - 0.18) / 0.14, 2)) * 0.34;
      const amp = state.waveTargetHeight * (shape + frontBoost);

      // Gentle secondary trailing wave on large/extreme pulses
      const secondary =
        state.waveTargetHeight > 100 && u > 0.55
          ? state.waveTargetHeight * 0.38 * Math.sin(((u - 0.55) / 0.45) * Math.PI)
          : 0;

      const waveEta = SEA_LEVEL + (amp + secondary) * 0.88;
      const shoreVel = state.waveTargetSpeed * (0.48 + 0.52 * shape);

      const injectCells = 10;
      for (let i = 0; i < injectCells; i++) {
        const w = 1 - i / injectCells;
        const targetD = Math.max(MIN_DEPTH, waveEta - effTerrain[i]);
        depth[i] += (targetD - depth[i]) * Math.min(1, dt * 4.8 * w);
        vel[i] += (shoreVel - vel[i]) * Math.min(1, dt * 5.2 * w);
      }
      // Generate lively whitecap foam on leading wave crest
      if (amp > state.waveTargetHeight * 0.35) {
        foam[3] = Math.min(1, foam[3] + dt * 1.4);
        foam[4] = Math.min(1, foam[4] + dt * 1.1);
      }
    } else {
      // Wave pulse ended: gently relax ocean boundary back to mean sea level so inland water recedes naturally
      for (let i = 0; i < 6; i++) {
        const targetD = Math.max(0, SEA_LEVEL - effTerrain[i]);
        depth[i] += (targetD - depth[i]) * Math.min(1, dt * 1.15);
        vel[i] *= Math.max(0, 1 - dt * 1.4);
      }
      if (t > endT + 26) {
        state.waveActive = false;
      }
    }
  } else {
    // Calm ambient ocean oscillation (lively rolling waves on title screen & before tsunami)
    const t = state.ambientTime;
    const targetEta =
      SEA_LEVEL + Math.sin(t * 1.75) * 4.8 + Math.sin(t * 0.92 + 1.1) * 2.4;
    depth[0] = Math.max(MIN_DEPTH, targetEta - effTerrain[0]);
    depth[1] = Math.max(MIN_DEPTH, targetEta - effTerrain[1]);
    vel[0] = Math.cos(t * 1.75) * 14;
    vel[1] = Math.cos(t * 1.75) * 12;
  }

  // 2. Right hillside boundary (reflective closed wall)
  vel[n - 1] = Math.min(0, vel[n - 1]);

  // 3. Hydrostatic-reconstruction Rusanov interface fluxes
  for (let i = 1; i < n; i++) {
    const hL = depth[i - 1];
    const hR = depth[i];
    const zL = effTerrain[i - 1];
    const zR = effTerrain[i];
    const uL = vel[i - 1];
    const uR = vel[i];

    if (hL <= MIN_DEPTH && hR <= MIN_DEPTH) {
      fluxH[i] = 0;
      fluxU[i] = 0;
      continue;
    }

    const zMax = Math.max(zL, zR);
    const hLRec = Math.max(0, hL + zL - zMax);
    const hRRec = Math.max(0, hR + zR - zMax);

    const cL = Math.sqrt(GRAVITY * hLRec);
    const cR = Math.sqrt(GRAVITY * hRRec);
    const aMax = Math.max(Math.abs(uL) + cL, Math.abs(uR) + cR, 1);

    const qL = hLRec * uL;
    const qR = hRRec * uR;

    const fh = 0.5 * (qL + qR) - 0.5 * aMax * (hRRec - hLRec);
    const fu =
      0.5 * (qL * uL + 0.5 * GRAVITY * hLRec * hLRec + (qR * uR + 0.5 * GRAVITY * hRRec * hRRec)) -
      0.5 * aMax * (qR - qL);

    fluxH[i] = fh;
    fluxU[i] = fu;
  }
  // Open left edge & closed right edge
  fluxH[0] = depth[0] * vel[0];
  fluxU[0] = depth[0] * vel[0] * vel[0] + 0.5 * GRAVITY * depth[0] * depth[0];
  fluxH[n] = 0;
  fluxU[n] = 0;

  // 4. Update depth & momentum conservatively
  const invDx = dt / dx;
  for (let i = 0; i < n; i++) {
    const hOld = depth[i];
    const z = effTerrain[i];
    const qOld = hOld * vel[i];

    // Prevent negative depths
    let hNew = hOld - invDx * (fluxH[i + 1] - fluxH[i]);
    if (hNew < 0 || !Number.isFinite(hNew)) hNew = 0;

    // Gentle bottom topography pressure term for numerical balance over slopes & seawalls
    const zL = i > 0 ? effTerrain[i - 1] : z;
    const zR = i < n - 1 ? effTerrain[i + 1] : z;
    const hL = i > 0 ? depth[i - 1] : hOld;
    const hR = i < n - 1 ? depth[i + 1] : hOld;

    const hLRec = Math.max(0, hL + zL - Math.max(zL, z));
    const hRRec = Math.max(0, hR + zR - Math.max(zR, z));
    const sourceL = 0.5 * GRAVITY * (Math.max(0, hOld + z - Math.max(zL, z)) ** 2 - hOld * hOld);
    const sourceR = 0.5 * GRAVITY * (Math.max(0, hOld + z - Math.max(zR, z)) ** 2 - hOld * hOld);
    const bedSource = invDx * (sourceR - sourceL);

    // Extra seawall reflection when hitting a vertical step taller than water level
    const blockedRight = zR > z + 18 && hOld + z < zR && vel[i] > 0;
    const blockedLeft = zL > z + 18 && hOld + z < zL && vel[i] < 0;

    if (hNew <= MIN_DEPTH) {
      nextDepth[i] = 0;
      nextVel[i] = 0;
    } else {
      let qNew = qOld - invDx * (fluxU[i + 1] - fluxU[i]) + bedSource;
      if (!Number.isFinite(qNew)) qNew = 0;
      let uNew = qNew / hNew;

      // Ground friction (stronger on shallow overland flow for natural surge & recession)
      const isLand = z > SEA_LEVEL + 2;
      const manning = isLand ? 0.042 : 0.008;
      const friction = 1 + dt * (manning * 18 + (manning * Math.abs(uNew)) / Math.max(hNew * 0.14, 1.4));
      uNew /= friction;

      // Subtle velocity reflection off seawall barriers
      if (blockedRight) uNew = -Math.abs(uNew) * 0.35;
      if (blockedLeft) uNew = Math.abs(uNew) * 0.35;

      // Keep subtle unused vars referenced safely for readability
      void hLRec;
      void hRRec;

      // Clamp velocity to avoid extreme blow-ups
      const maxU = 430;
      if (uNew > maxU) uNew = maxU;
      else if (uNew < -maxU) uNew = -maxU;

      nextDepth[i] = Math.min(hNew, 420);
      nextVel[i] = uNew;
    }

    // 5. Dynamic foam generation from wave steepness, breaking velocity, and wall hits
    const prevD = i > 0 ? depth[i - 1] : hOld;
    const etaDiff = Math.abs(hNew + z - (prevD + zL));
    const speedMag = Math.abs(nextVel[i]);
    let foamAdd = 0;
    if (hNew > 1.2 && etaDiff > 4.2) foamAdd += (etaDiff - 4.2) * 0.045;
    if (hNew > 0.6 && hNew < 28 && speedMag > 50) foamAdd += (speedMag - 50) * 0.005;
    if (blockedRight && speedMag > 30) foamAdd += 0.35;
    // Ambient shoreline surf foam
    if (Math.abs(z - SEA_LEVEL) < 10 && hNew > 0.5 && hNew < 16) foamAdd += 0.06;

    const decay = Math.exp(-dt * 1.15);
    foam[i] = Math.min(1, foam[i] * decay + foamAdd * dt * 2.8);
  }

  depth.set(nextDepth);
  vel.set(nextVel);

  // Subtle smoothing pass strictly on landward foam & velocity spikes
  for (let i = 1; i < n - 1; i++) {
    if (depth[i] > 1.5 && depth[i - 1] > 1.5 && depth[i + 1] > 1.5) {
      vel[i] = vel[i] * 0.94 + (vel[i - 1] + vel[i + 1]) * 0.03;
    }
  }
}

function updateWaterPhase(state: WaterState): void {
  const peak = measureWaveMetrics(state);
  if (peak.maxWaveHeightM > state.peakWaveHeightM) {
    state.peakWaveHeightM = peak.maxWaveHeightM;
  }
  if (!state.waveActive && state.phase === 'idle') return;

  const t = state.waveElapsed;
  const endT = state.drawbackTime + state.pulseDuration;

  if (peak.floodDepthM > 0.35) {
    state.shoreWaveCrossed = true;
  }

  if (t < state.drawbackTime && !state.shoreWaveCrossed) {
    state.phase = 'drawback';
  } else if (!state.shoreWaveCrossed && t < endT + 8) {
    state.phase = 'approaching';
  } else if (peak.floodDepthM > 0.45 && t <= endT + 3.5) {
    state.phase = peak.landFlowVel > 42 ? 'impact' : 'flooding';
  } else if (peak.floodDepthM > 0.25) {
    state.phase = 'receding';
  } else if (t > endT + 3.5) {
    state.phase = 'calm';
  }
}

export function sampleWater(state: WaterState, x: number): WaterSample {
  const fx = x / state.dx - 0.5;
  const i0 = Math.max(0, Math.min(state.n - 1, Math.floor(fx)));
  const i1 = Math.max(0, Math.min(state.n - 1, i0 + 1));
  const t = Math.max(0, Math.min(1, fx - i0));

  const d = state.depth[i0] * (1 - t) + state.depth[i1] * t;
  const z = state.baseTerrain[i0] * (1 - t) + state.baseTerrain[i1] * t;
  const u = state.vel[i0] * (1 - t) + state.vel[i1] * t;
  const f = state.foam[i0] * (1 - t) + state.foam[i1] * t;

  return {
    depth: d,
    terrainY: z,
    surfaceY: z + d,
    velX: u,
    foam: f,
  };
}

export interface WaveMetrics {
  maxWaveHeightM: number;
  waveSpeedMs: number;
  distanceFromShoreM: number;
  floodDepthM: number;
  crestX: number;
  landFlowVel: number;
}

export function measureWaveMetrics(state: WaterState): WaveMetrics {
  let maxCrestElev = 0;
  let crestX = 0;
  let maxSpeed = 0;
  let maxFloodDepth = 0;
  let landFlowVel = 0;

  for (let i = 0; i < state.n; i++) {
    const x = (i + 0.5) * state.dx;
    const d = state.depth[i];
    const z = state.baseTerrain[i];
    if (d <= MIN_DEPTH) continue;

    const eta = z + d;
    if (eta > SEA_LEVEL && eta - SEA_LEVEL > maxCrestElev) {
      maxCrestElev = eta - SEA_LEVEL;
      crestX = x;
    }
    const spd = Math.abs(state.vel[i]);
    if (spd > maxSpeed && d > 2.5) maxSpeed = spd;

    // Land flooding depth strictly inland past the shoreline
    if (x >= SHORE_X + 20 && z > SEA_LEVEL + 1) {
      if (d > maxFloodDepth) maxFloodDepth = d;
      if (spd > landFlowVel) landFlowVel = spd;
    }
  }

  const distanceFromShoreM =
    maxCrestElev < 8
      ? 0
      : crestX < SHORE_X
        ? (SHORE_X - crestX) / UNITS_PER_METER
        : 0;

  return {
    maxWaveHeightM: maxCrestElev / UNITS_PER_METER,
    waveSpeedMs: maxSpeed / 8.2,
    distanceFromShoreM,
    floodDepthM: maxFloodDepth / UNITS_PER_METER,
    crestX,
    landFlowVel,
  };
}
