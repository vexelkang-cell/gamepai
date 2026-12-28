import { DIAMETER_METERS, PART_MAP } from './catalog';
import {
  FlightInput,
  FlightState,
  OrbitStatus,
  PartDefinition,
  RocketDesign,
  RocketStats,
  StabilityRating,
  StageStats,
  TrajectoryPoint,
} from './types';

// Scaled spherical planet constants for responsive, genuinely orbital gameplay
export const EARTH_RADIUS = 120_000; // meters
export const G0 = 9.81; // m/s² surface gravity
export const MU_EARTH = G0 * EARTH_RADIUS * EARTH_RADIUS;
export const ATMO_HEIGHT = 55_000; // meters
export const ATMO_SCALE_HEIGHT = 8_500; // meters

// Moon target located on the orbital plane above & east so players can fly toward it
export const MOON_DISTANCE = 480_000; // meters from Earth center
export const MOON_RADIUS = 24_000; // meters
export const MOON_ANGLE = 0.55; // radians east of zenith
export const MOON_POS = {
  x: Math.sin(MOON_ANGLE) * MOON_DISTANCE,
  y: Math.cos(MOON_ANGLE) * MOON_DISTANCE,
};

const MAX_DT = 0.05;
const AIR_DRAG_SCALE = 0.00052;
const EXHAUST_VEL_SCALE = 1.0;

/** Effective exhaust velocity in game-scaled m/s so well-designed rockets reach orbit cleanly */
function getEffectiveExhaustVelocity(engine: PartDefinition, isVac: boolean): number {
  const thrust = isVac ? engine.thrustVac ?? 0 : engine.thrustSea ?? 0;
  const burn = engine.burnRate ?? 1;
  if (burn <= 0) return 0;
  // Base physical v_e = (thrust*1000)/burn; tuned modestly so stage masses match orbital Δv budget
  return ((thrust * 1000) / burn) * EXHAUST_VEL_SCALE;
}

export function analyzeRocket(design: RocketDesign): RocketStats {
  const stackDefs: Array<{ uid: string; def: PartDefinition; yBottom: number; yMid: number }> = [];
  const radialDefs: Array<{ uid: string; def: PartDefinition }> = [];

  let cursorY = 0;
  let maxDiameter = DIAMETER_METERS.small;
  let hasNoseCone = false;
  let hasEngine = false;
  let hasFins = false;
  let hasGimbal = false;
  let hasRcs = false;
  let hasParachute = false;
  let hasGear = false;
  let hasSatellite = false;
  let hasCapsule = false;

  for (const inst of design.parts) {
    const def = PART_MAP[inst.partId];
    if (!def) continue;
    if (def.isRadial) {
      radialDefs.push({ uid: inst.uid, def });
      if (def.kind === 'fin') hasFins = true;
      if (def.kind === 'control' && def.torque) hasGimbal = true;
      if (def.kind === 'control' && def.rcsTorque) hasRcs = true;
      if (def.hasParachute) hasParachute = true;
      if (def.hasGear) hasGear = true;
      continue;
    }

    const d = DIAMETER_METERS[def.diameter];
    if (d > maxDiameter) maxDiameter = d;
    if (def.kind === 'nosecone') hasNoseCone = true;
    if (def.kind === 'engine') hasEngine = true;
    if (def.isSatellite) hasSatellite = true;
    if (def.isCapsule) hasCapsule = true;

    stackDefs.push({
      uid: inst.uid,
      def,
      yBottom: cursorY,
      yMid: cursorY + def.height * 0.5,
    });
    cursorY += def.height;
  }

  const height = Math.max(cursorY, 1);

  // Split stack into stages bottom-to-top whenever a decoupler is encountered
  const rawStages: Array<{
    partUids: string[];
    engineUids: string[];
    dryMass: number;
    fuelMass: number;
    thrustSea: number;
    thrustVac: number;
    burnRate: number;
    hasGimbal: boolean;
    hasBooster: boolean;
  }> = [
    {
      partUids: [],
      engineUids: [],
      dryMass: 0,
      fuelMass: 0,
      thrustSea: 0,
      thrustVac: 0,
      burnRate: 0,
      hasGimbal: false,
      hasBooster: false,
    },
  ];

  for (const item of stackDefs) {
    const stage = rawStages[rawStages.length - 1];
    stage.partUids.push(item.uid);
    stage.dryMass += item.def.dryMass;
    stage.fuelMass += item.def.fuelMass;

    if (item.def.kind === 'engine') {
      stage.engineUids.push(item.uid);
      stage.thrustSea += item.def.thrustSea ?? 0;
      stage.thrustVac += item.def.thrustVac ?? 0;
      stage.burnRate += item.def.burnRate ?? 0;
    }

    if (item.def.kind === 'decoupler') {
      // Decoupler closes this stage; subsequent parts belong to the upper stage
      rawStages.push({
        partUids: [],
        engineUids: [],
        dryMass: 0,
        fuelMass: 0,
        thrustSea: 0,
        thrustVac: 0,
        burnRate: 0,
        hasGimbal: false,
        hasBooster: false,
      });
    }
  }

  // Drop empty trailing stage if decoupler is at the very top
  while (rawStages.length > 1 && rawStages[rawStages.length - 1].partUids.length === 0) {
    rawStages.pop();
  }

  // Attach radial parts to logical stages (boosters/fins/gear/gimbal on Stage 1, RCS/parachute on top stage)
  let totalMass = 0;
  let dryMass = 0;
  let fuelMass = 0;
  let weightedMassY = 0;
  let dragCoefficient = 0.25;
  let weightedCpY = 0;
  let totalCpWeight = 0;

  for (const item of stackDefs) {
    const m = item.def.dryMass + item.def.fuelMass;
    totalMass += m;
    dryMass += item.def.dryMass;
    fuelMass += item.def.fuelMass;
    weightedMassY += m * item.yMid;

    dragCoefficient += item.def.dragFactor;
    const cpWeight = Math.abs(item.def.stabilityScore) + 0.2;
    // Nose cones move CoP up slightly (stabilizing drag at nose reduces margin; fins pull CoP way down!)
    const pos =
      item.def.kind === 'nosecone'
        ? item.yMid * 0.92
        : item.def.kind === 'engine'
          ? item.yMid * 0.5
          : item.yMid;
    weightedCpY += pos * cpWeight;
    totalCpWeight += cpWeight;
  }

  for (const rad of radialDefs) {
    const topStage = rawStages[rawStages.length - 1];
    const bottomStage = rawStages[0];
    const target =
      rad.def.kind === 'parachute' || (rad.def.kind === 'control' && rad.def.rcsTorque)
        ? topStage
        : bottomStage;

    target.partUids.push(rad.uid);
    target.dryMass += rad.def.dryMass;
    target.fuelMass += rad.def.fuelMass;
    if (rad.def.kind === 'booster') {
      target.thrustSea += rad.def.thrustSea ?? 0;
      target.thrustVac += rad.def.thrustVac ?? 0;
      target.burnRate += rad.def.burnRate ?? 0;
      target.hasBooster = true;
    }
    if (rad.def.kind === 'control' && rad.def.torque) {
      target.hasGimbal = true;
    }

    const m = rad.def.dryMass + rad.def.fuelMass;
    totalMass += m;
    dryMass += rad.def.dryMass;
    fuelMass += rad.def.fuelMass;

    // Physical position along height
    const radY =
      rad.def.kind === 'parachute'
        ? height * 0.9
        : rad.def.kind === 'control' && rad.def.rcsTorque
          ? height * 0.8
          : rad.def.kind === 'booster'
            ? height * 0.22
            : rad.def.kind === 'gear'
              ? 0.6
              : 1.1; // fins near base

    weightedMassY += m * radY;
    dragCoefficient += rad.def.dragFactor;

    // Large fins significantly lower Center of Pressure -> higher aerodynamic stability
    const finWeight = rad.def.kind === 'fin' ? rad.def.stabilityScore * 2.2 : 0.4;
    const cpPos = rad.def.kind === 'fin' ? 0.0 : radY;
    weightedCpY += cpPos * finWeight;
    totalCpWeight += finWeight;
  }

  // No nose cone drastically increases drag
  if (!hasNoseCone) {
    dragCoefficient += 1.65;
  }

  const comY = totalMass > 0 ? weightedMassY / totalMass : height * 0.5;
  const copY = totalCpWeight > 0 ? weightedCpY / totalCpWeight : height * 0.5;
  // Positive stability margin means CoM is ABOVE CoP (like an arrow/dart)
  const stabilityMargin = maxDiameter > 0 ? (comY - copY) / maxDiameter : 0;

  // Build cumulative stage stats from bottom to top
  const stages: StageStats[] = [];
  let totalDeltaV = 0;

  for (let i = 0; i < rawStages.length; i += 1) {
    const s = rawStages[i];
    let massAtStart = 0;
    for (let j = i; j < rawStages.length; j += 1) {
      massAtStart += rawStages[j].dryMass + rawStages[j].fuelMass;
    }
    const massAtEnd = Math.max(massAtStart - s.fuelMass, 1);
    const weightN = massAtStart * G0;
    const twrSea = weightN > 0 ? (s.thrustSea * 1000) / weightN : 0;
    const isUpper = i > 0;
    const effectiveThrust = isUpper ? s.thrustVac : s.thrustSea;
    const ve = s.burnRate > 0 ? (effectiveThrust * 1000) / s.burnRate : 0;
    const deltaV = ve > 0 && massAtStart > massAtEnd ? ve * Math.log(massAtStart / massAtEnd) : 0;
    const burnTime = s.burnRate > 0 ? s.fuelMass / s.burnRate : 0;
    totalDeltaV += deltaV;

    stages.push({
      stageNumber: i + 1,
      label: `Tahap ${i + 1}`,
      partUids: s.partUids,
      engineUids: s.engineUids,
      dryMass: massAtStart - s.fuelMass,
      stageDryMass: s.dryMass,
      fuelMass: s.fuelMass,
      thrustSea: s.thrustSea,
      thrustVac: s.thrustVac,
      burnRate: s.burnRate,
      twrSea,
      deltaV,
      burnTime,
      hasGimbal: s.hasGimbal,
      hasBooster: s.hasBooster,
    });
  }

  const stage1 = stages[0];
  const liftoffThrustSea = stage1 ? stage1.thrustSea : 0;
  const liftoffThrustVac = stage1 ? stage1.thrustVac : 0;
  const liftoffBurnRate = stage1 ? stage1.burnRate : 0;
  const twr = totalMass > 0 ? (liftoffThrustSea * 1000) / (totalMass * G0) : 0;
  const maxAccel = totalMass > 0 ? (liftoffThrustSea * 1000) / totalMass - G0 : -G0;

  // Deterministic pre-flight rating & Indonesian explanations
  const issues: string[] = [];
  const strengths: string[] = [];

  if (!hasEngine || liftoffThrustSea <= 0) {
    issues.push('Tidak ada mesin pada tahap bawah. Roket tidak dapat lepas landas.');
  } else if (twr < 1.0) {
    issues.push(
      `Gaya dorong tidak cukup untuk mengangkat berat roket (TWR ${twr.toFixed(2)} < 1.0). Pasang mesin lebih besar atau kurangi tangki.`,
    );
  } else if (twr < 1.25) {
    issues.push(`TWR rendah (${twr.toFixed(2)}). Roket akan naik lambat dan boros bahan bakar.`);
  } else if (twr <= 2.6) {
    strengths.push(`Rasio dorong-berat ideal (TWR ${twr.toFixed(2)}) untuk lepas landas mulus.`);
  } else {
    strengths.push(`Akselerasi sangat tinggi (TWR ${twr.toFixed(2)}). Kurangi throttle bila perlu.`);
  }

  if (fuelMass <= 0) {
    issues.push('Tidak ada tangki bahan bakar. Mesin akan langsung mati.');
  } else if (stage1 && stage1.burnTime < 12) {
    issues.push(`Durasi bakar tahap 1 singkat (${stage1.burnTime.toFixed(0)} dtk). Pertimbangkan menambah tangki.`);
  } else if (stage1 && stage1.burnTime >= 25) {
    strengths.push(`Durasi pembakaran tahap 1 memadai (${stage1.burnTime.toFixed(0)} dtk).`);
  }

  if (!hasNoseCone) {
    issues.push('Ujung hidung (nose cone) belum dipasang. Hambatan udara meningkat tajam.');
  } else if (dragCoefficient < 3.8) {
    strengths.push('Profil aerodinamis rapi sehingga hambatan udara rendah.');
  }

  if (!hasFins) {
    issues.push('Tidak ada sirip stabilisator. Roket rawan berputar di dalam atmosfer.');
  } else if (dragCoefficient > 6.5) {
    issues.push('Ukuran sirip/bodi besar menambah hambatan udara. Pastikan daya dorong cukup.');
  } else {
    strengths.push('Sirip stabilisator menjaga arah roket tetap lurus di atmosfer.');
  }

  if (stabilityMargin < 0.05) {
    issues.push('Pusat massa (CoM) terlalu rendah terhadap tekanan udara (CoP). Tambahkan sirip di bawah.');
  } else if (stabilityMargin > 0.35) {
    strengths.push('Posisi pusat massa stabil di atas pusat tekanan.');
  }

  if (stages.length >= 2) {
    strengths.push(`Desain ${stages.length} tahap memungkinkan pengurangan massa saat terbang.`);
  }

  if (hasGimbal) {
    strengths.push('Sistem gimbal meningkatkan presisi kemudi saat peluncuran.');
  }
  if (hasRcs) {
    strengths.push('RCS aktif untuk mengendalikan arah di ruang hampa.');
  }
  if (hasParachute) {
    strengths.push('Parasut tersedia untuk pemulihan tahap atas.');
  }

  if (totalDeltaV >= 1350) {
    strengths.push(`Estimasi Δv ${Math.round(totalDeltaV)} m/s cukup untuk mengejar orbit Bumi.`);
  } else if (totalDeltaV < 650 && fuelMass > 0 && hasEngine) {
    issues.push(`Estimasi Δv rendah (${Math.round(totalDeltaV)} m/s). Mungkin belum cukup mencapai luar angkasa.`);
  }

  let rating: StabilityRating = 'Baik';
  const criticalFailure = !hasEngine || fuelMass <= 0 || twr < 1.0;
  if (criticalFailure || issues.length >= 4) {
    rating = 'Buruk';
  } else if (issues.length >= 2 || twr < 1.2 || stabilityMargin < 0.05) {
    rating = 'Cukup';
  } else if (issues.length === 0 && totalDeltaV >= 1200 && stages.length >= 2 && hasNoseCone && hasFins) {
    rating = 'Sangat Baik';
  } else {
    rating = 'Baik';
  }

  return {
    totalMass,
    dryMass,
    fuelMass,
    height,
    maxDiameter,
    liftoffThrustSea,
    liftoffThrustVac,
    liftoffBurnRate,
    twr,
    maxAccel,
    stageCount: stages.length,
    stages,
    comY,
    copY,
    stabilityMargin,
    dragCoefficient,
    hasNoseCone,
    hasEngine,
    hasFins,
    hasGimbal,
    hasRcs,
    hasParachute,
    hasGear,
    hasSatellite,
    hasCapsule,
    totalDeltaV,
    rating,
    issues,
    strengths,
  };
}

export function getAtmoDensity(altitude: number): number {
  if (altitude <= 0) return 1;
  if (altitude >= ATMO_HEIGHT) return 0;
  return Math.exp(-altitude / ATMO_SCALE_HEIGHT) * (1 - altitude / ATMO_HEIGHT);
}

export function createInitialFlightState(design: RocketDesign, stats?: RocketStats): FlightState {
  const s = stats ?? analyzeRocket(design);
  const stageFuel = s.stages.map((st) => st.fuelMass);
  const maxStageFuel = s.stages.map((st) => st.fuelMass);
  const stageDryMass = s.stages.map((st) => st.stageDryMass);
  const moonDist = Math.hypot(0 - MOON_POS.x, EARTH_RADIUS - MOON_POS.y);

  return {
    time: 0,
    x: 0,
    y: EARTH_RADIUS,
    vx: 0,
    vy: 0,
    angle: 0,
    angVel: 0,
    throttle: 1.0,
    engineOn: false,
    currentStageIndex: 0,
    stageFuel,
    stageDryMass,
    maxStageFuel,
    separatedStages: [],
    parachuteDeployed: false,
    hasLaunched: false,
    hasSeparatedStage: false,
    crashed: false,
    landed: false,
    maxAltitude: 0,
    maxSpeed: 0,
    maxAccel: 0,
    minMoonDist: moonDist,
    reachedOrbit: false,
    reachedSpace: false,
    altitude: 0,
    speed: 0,
    verticalSpeed: 0,
    horizontalSpeed: 0,
    accel: 0,
    mass: s.totalMass,
    fuelRatio: s.fuelMass > 0 ? 1 : 0,
    activeFuelRatio: stageFuel[0] > 0 ? 1 : 0,
    thrustNow: 0,
    atmoDensity: 1,
    dragForce: 0,
    tiltDeg: 0,
    stabilityWarning: false,
    lowFuelWarning: false,
    insufficientThrust: s.twr < 1.0,
    orbitStatus: 'Di Landasan',
    apoapsis: 0,
    periapsis: 0,
    moonDistance: moonDist,
    failReason: null,
    gimbalInput: 0,
    rcsActive: false,
    statusMessage:
      s.twr < 1.0
        ? 'Peringatan: TWR < 1.0 — daya dorong mungkin tidak cukup!'
        : 'Siap meluncur. Tekan NYALAKAN / Spasi.',
  };
}

function getRemainingMass(state: FlightState): {
  mass: number;
  fuelRem: number;
  maxFuelRem: number;
} {
  let mass = 0;
  let fuelRem = 0;
  let maxFuelRem = 0;
  for (let i = state.currentStageIndex; i < state.stageDryMass.length; i += 1) {
    mass += state.stageDryMass[i] + state.stageFuel[i];
    fuelRem += state.stageFuel[i];
    maxFuelRem += state.maxStageFuel[i];
  }
  return { mass: Math.max(mass, 1), fuelRem, maxFuelRem };
}

function estimateApsis(
  x: number,
  y: number,
  vx: number,
  vy: number,
): { apoapsis: number; periapsis: number } {
  const r = Math.hypot(x, y);
  const v2 = vx * vx + vy * vy;
  // Specific orbital energy: ε = v²/2 - μ/r
  const eps = 0.5 * v2 - MU_EARTH / r;
  // Specific angular momentum: h = x*vy - y*vx (2D scalar)
  const h = x * vy - y * vx;

  // Escape / hyperbolic trajectory
  if (eps >= 0) {
    return { apoapsis: 999_999, periapsis: Math.max(r - EARTH_RADIUS, 0) };
  }
  const a = -MU_EARTH / (2 * eps);
  const disc = Math.max(0, 1 + (2 * eps * h * h) / (MU_EARTH * MU_EARTH));
  const e = Math.sqrt(disc);
  const rApo = a * (1 + e);
  const rPer = a * (1 - e);
  return {
    apoapsis: rApo - EARTH_RADIUS,
    periapsis: rPer - EARTH_RADIUS,
  };
}

export function predictTrajectory(state: FlightState, steps = 90): TrajectoryPoint[] {
  const points: TrajectoryPoint[] = [{ x: state.x, y: state.y }];
  let px = state.x;
  let py = state.y;
  let pvx = state.vx;
  let pvy = state.vy;
  const speed = Math.hypot(pvx, pvy);
  const dt = speed > 500 ? 7.5 : speed > 150 ? 4.5 : 2.5;

  for (let i = 0; i < steps; i += 1) {
    const r = Math.hypot(px, py);
    if (r < EARTH_RADIUS - 200) break;
    const g = MU_EARTH / (r * r);
    const gx = (-px / r) * g;
    const gy = (-py / r) * g;

    // Simple semi-implicit Euler integration for crisp stable preview ellipse
    pvx += gx * dt;
    pvy += gy * dt;
    px += pvx * dt;
    py += pvy * dt;

    points.push({ x: px, y: py });
    if (r < EARTH_RADIUS && i > 1) break;
  }
  return points;
}

export function stepFlightPhysics(
  state: FlightState,
  stats: RocketStats,
  input: FlightInput,
  rawDt: number,
  sensitivity = 1.0,
): FlightState {
  const dt = Math.min(Math.max(rawDt, 0), MAX_DT);
  if (state.crashed || state.landed || dt <= 0) {
    return state;
  }

  let {
    time,
    x,
    y,
    vx,
    vy,
    angle,
    angVel,
    throttle,
    engineOn,
    currentStageIndex,
    parachuteDeployed,
    hasLaunched,
    hasSeparatedStage,
    maxAltitude,
    maxSpeed,
    maxAccel,
    minMoonDist,
    reachedOrbit,
    reachedSpace,
    statusMessage,
  } = state;

  const stageFuel = [...state.stageFuel];
  const separatedStages = state.separatedStages.map((st) => ({ ...st }));

  // Throttle control
  throttle = Math.min(1, Math.max(0, throttle + input.throttleDelta * dt * 0.85));

  // Toggle engine ignition
  if (input.igniteToggle) {
    engineOn = !engineOn;
    if (engineOn && stageFuel[currentStageIndex] <= 0.1) {
      statusMessage = 'Bahan bakar tahap ini habis! Tekan TAHAP (X) jika ada tahap berikutnya.';
    } else if (engineOn) {
      statusMessage = 'Mesin menyala!';
    } else {
      statusMessage = 'Mesin dimatikan — meluncur dengan inersia.';
    }
  }

  // Toggle parachute
  if (input.parachuteToggle && stats.hasParachute) {
    const rNow = Math.hypot(x, y);
    const altNow = rNow - EARTH_RADIUS;
    if (altNow < ATMO_HEIGHT * 0.85 && hasLaunched) {
      parachuteDeployed = !parachuteDeployed;
      statusMessage = parachuteDeployed ? 'Parasut dikembangkan!' : 'Parasut dilepas.';
    } else {
      statusMessage = 'Parasut hanya bekerja efektif di dalam atmosfer.';
    }
  }

  // Stage separation
  if (input.stageTriggered && currentStageIndex < stats.stages.length - 1) {
    const prevStage = stats.stages[currentStageIndex];
    const dirX = Math.sin(angle);
    const dirY = Math.cos(angle);
    separatedStages.push({
      id: `sep_${currentStageIndex}_${Math.round(time * 100)}`,
      stageNumber: prevStage.stageNumber,
      x: x - dirX * 3.5,
      y: y - dirY * 3.5,
      vx: vx - dirX * 14,
      vy: vy - dirY * 14,
      angle,
      angVel: angVel + 0.35,
      partUids: prevStage.partUids,
      age: 0,
    });
    currentStageIndex += 1;
    hasSeparatedStage = true;
    statusMessage = `Tahap ${prevStage.stageNumber} terpisah! Tahap ${prevStage.stageNumber + 1} aktif.`;
  }

  time += dt;

  // Radial geometry from Earth center
  const r = Math.hypot(x, y);
  const upX = x / r;
  const upY = y / r;
  const eastX = upY;
  const eastY = -upX;
  const altitude = Math.max(0, r - EARTH_RADIUS);
  const atmoDensity = getAtmoDensity(altitude);
  const activeStage = stats.stages[currentStageIndex];

  // Update separated debris stages with simple gravity + drag
  for (const sep of separatedStages) {
    sep.age += dt;
    const sr = Math.hypot(sep.x, sep.y);
    if (sr > EARTH_RADIUS) {
      const sg = MU_EARTH / (sr * sr);
      const sdens = getAtmoDensity(sr - EARTH_RADIUS);
      sep.vx += (-sep.x / sr) * sg * dt;
      sep.vy += (-sep.y / sr) * sg * dt;
      sep.vx *= 1 - sdens * 0.15 * dt;
      sep.vy *= 1 - sdens * 0.15 * dt;
      sep.x += sep.vx * dt;
      sep.y += sep.vy * dt;
      sep.angle += sep.angVel * dt;
    }
  }

  // Mass & remaining fuel
  const { mass, fuelRem, maxFuelRem } = getRemainingMass({
    ...state,
    currentStageIndex,
    stageFuel,
  });
  const activeFuel = Math.max(0, stageFuel[currentStageIndex] ?? 0);
  const activeMaxFuel = Math.max(state.maxStageFuel[currentStageIndex] ?? 0, 1);

  // Engine thrust & fuel consumption
  let thrustKN = 0;
  let fuelBurned = 0;
  if (engineOn && throttle > 0.01 && activeFuel > 0 && activeStage) {
    const tSea = activeStage.thrustSea;
    const tVac = activeStage.thrustVac;
    // Smooth interpolation from sea level thrust to vacuum thrust
    thrustKN = (tVac + (tSea - tVac) * atmoDensity) * throttle;
    fuelBurned = Math.min(activeFuel, activeStage.burnRate * throttle * dt);
    stageFuel[currentStageIndex] = Math.max(0, activeFuel - fuelBurned);

    if (stageFuel[currentStageIndex] <= 0.01) {
      stageFuel[currentStageIndex] = 0;
      if (currentStageIndex < stats.stages.length - 1) {
        statusMessage = `Bahan bakar Tahap ${activeStage.stageNumber} habis! Tekan TAHAP (X).`;
      } else {
        statusMessage = 'Semua bahan bakar habis!';
      }
    }
  }

  const thrustN = thrustKN * 1000;
  const dirX = Math.sin(angle);
  const dirY = Math.cos(angle);

  // Gravity force
  const gravityAccel = MU_EARTH / (r * r);
  let ax = -upX * gravityAccel;
  let ay = -upY * gravityAccel;

  // Engine force
  ax += (dirX * thrustN) / mass;
  ay += (dirY * thrustN) / mass;

  // Aerodynamic drag force
  const speed = Math.hypot(vx, vy);
  let dragN = 0;
  if (speed > 0.1 && atmoDensity > 0.001) {
    const chuteBonus = parachuteDeployed ? 18.0 : 0;
    const dragFactor = stats.dragCoefficient + chuteBonus;
    dragN = atmoDensity * AIR_DRAG_SCALE * dragFactor * speed * speed;
    // Clamp extreme numerical drag so small rockets stay smooth
    dragN = Math.min(dragN, mass * speed / Math.max(dt, 0.01) * 0.55);
    ax -= ((vx / speed) * dragN) / mass;
    ay -= ((vy / speed) * dragN) / mass;
  }

  const onGround = r <= EARTH_RADIUS + 0.15;
  const upwardAccelNet = ax * upX + ay * upY;
  const insufficientThrust = engineOn && thrustKN > 0 && upwardAccelNet <= 0 && onGround;

  // Handle sitting on launchpad until upward thrust exceeds weight!
  if (onGround && !hasLaunched) {
    if (upwardAccelNet > 0.05) {
      hasLaunched = true;
      statusMessage = 'Lepas landas! Kendalikan sudut kemiringan perlahan.';
    } else {
      // Remain pinned to pad (still burning fuel if engine is on!)
      return {
        ...state,
        time,
        throttle,
        engineOn,
        currentStageIndex,
        stageFuel,
        separatedStages,
        hasLaunched: false,
        mass: getRemainingMass({ ...state, currentStageIndex, stageFuel }).mass,
        fuelRatio: maxFuelRem > 0 ? fuelRem / maxFuelRem : 0,
        activeFuelRatio: activeFuel / activeMaxFuel,
        thrustNow: thrustKN,
        accel: 0,
        atmoDensity,
        dragForce: 0,
        lowFuelWarning: maxFuelRem > 0 && fuelRem / maxFuelRem < 0.2,
        insufficientThrust,
        orbitStatus: 'Di Landasan',
        statusMessage: insufficientThrust
          ? 'Daya dorong tidak cukup untuk lepas landas! (TWR < 1.0)'
          : statusMessage,
        gimbalInput: input.steer,
        rcsActive: false,
      };
    }
  }

  // Integrate linear velocity & position
  vx += ax * dt;
  vy += ay * dt;
  x += vx * dt;
  y += vy * dt;

  // Steering & rotational dynamics
  const zenithAngle = Math.atan2(x, y); // direction straight up from Earth center
  let tiltRad = angle - zenithAngle;
  while (tiltRad > Math.PI) tiltRad -= Math.PI * 2;
  while (tiltRad < -Math.PI) tiltRad += Math.PI * 2;
  const tiltDeg = (tiltRad * 180) / Math.PI;

  const baseTorque = activeStage?.hasGimbal ? 1.55 : stats.hasGimbal ? 1.25 : 0.8;
  const rcsAvailable = stats.hasRcs || stats.hasCapsule;
  const rcsPower = rcsAvailable ? 1.15 : 0.48;
  const controlAuthority =
    thrustKN > 0 ? baseTorque * (0.45 + 0.55 * throttle) : atmoDensity > 0.05 ? 0.55 : rcsPower;
  const rcsActive = Math.abs(input.steer) > 0.05 && thrustKN <= 0.1 && atmoDensity < 0.2;

  angVel += input.steer * controlAuthority * sensitivity * dt;

  // Aerodynamic weathercocking / fin stability inside atmosphere
  let stabilityWarning = false;
  if (atmoDensity > 0.04 && speed > 15) {
    const progradeAngle = Math.atan2(vx, vy);
    let aoa = angle - progradeAngle;
    while (aoa > Math.PI) aoa -= Math.PI * 2;
    while (aoa < -Math.PI) aoa += Math.PI * 2;

    const absAoaDeg = Math.abs((aoa * 180) / Math.PI);
    const finFactor = stats.stabilityMargin; // positive = stable, negative = unstable tumble!

    // Restoring or destabilizing torque proportional to dynamic pressure * AoA
    const dynFactor = Math.min(atmoDensity * speed * 0.0045, 2.2);
    if (finFactor >= 0) {
      angVel -= aoa * (0.25 + finFactor * 1.4) * dynFactor * dt;
    } else {
      // Unstable rocket without fins tries to flip out of control!
      angVel += aoa * Math.abs(finFactor - 0.15) * 1.8 * dynFactor * dt;
    }

    if (absAoaDeg > 36 && altitude < ATMO_HEIGHT * 0.75) {
      stabilityWarning = true;
      // High angle of attack in thick atmosphere induces extra tumble drag
      const wobble = Math.sin(time * 9) * 0.6;
      angVel += wobble * dynFactor * dt;
    }
  }

  // Rotational damping (gentle SAS when not actively tumbling)
  const damp = Math.abs(input.steer) < 0.05 ? (stats.hasGimbal || stats.hasRcs ? 3.2 : 1.7) : 1.25;
  angVel *= Math.exp(-damp * dt);
  angVel = Math.max(-2.6, Math.min(2.6, angVel));
  angle += angVel * dt;

  // Ground collision / landing detection
  const newR = Math.hypot(x, y);
  let crashed = false;
  let landed = false;
  let failReason: string | null = null;
  let orbitStatus: OrbitStatus = 'Mendaki';

  if (newR <= EARTH_RADIUS && hasLaunched && time > 1.2) {
    const impactSpeed = Math.hypot(vx, vy);
    const safeSpeed = stats.hasGear ? 28 : parachuteDeployed ? 22 : 14;
    const upright = Math.abs(tiltDeg) < (stats.hasGear ? 35 : 25);
    const nx = x / newR;
    const ny = y / newR;
    x = nx * EARTH_RADIUS;
    y = ny * EARTH_RADIUS;
    vx = 0;
    vy = 0;

    if (impactSpeed <= safeSpeed && upright) {
      landed = true;
      orbitStatus = 'Mendarat';
      statusMessage = `Pendaratan mulus pada kecepatan ${impactSpeed.toFixed(1)} m/s!`;
    } else {
      crashed = true;
      orbitStatus = 'Jatuh';
      if (impactSpeed > safeSpeed) {
        failReason = `Roket menghantam permukaan terlalu keras (${Math.round(impactSpeed)} m/s).`;
      } else {
        failReason = `Roket mendarat miring (${Math.round(Math.abs(tiltDeg))}°) dan hancur.`;
      }
      statusMessage = failReason;
    }
  }

  const newAlt = Math.max(0, newR - EARTH_RADIUS);
  const newUpX = x / newR;
  const newUpY = y / newR;
  const newEastX = newUpY;
  const newEastY = -newUpX;
  const verticalSpeed = vx * newUpX + vy * newUpY;
  const horizontalSpeed = vx * newEastX + vy * newEastY;
  const newSpeed = Math.hypot(vx, vy);
  const netAccel = Math.hypot(ax, ay);

  // Update highs
  maxAltitude = Math.max(maxAltitude, newAlt);
  maxSpeed = Math.max(maxSpeed, newSpeed);
  maxAccel = Math.max(maxAccel, netAccel);
  if (newAlt >= ATMO_HEIGHT) reachedSpace = true;

  const moonDistance = Math.hypot(x - MOON_POS.x, y - MOON_POS.y);
  minMoonDist = Math.min(minMoonDist, moonDistance);

  // Orbit calculation
  const { apoapsis, periapsis } = estimateApsis(x, y, vx, vy);
  if (!crashed && !landed) {
    if (moonDistance < 160_000) {
      orbitStatus = 'Lintasan Bulan';
      reachedOrbit = true;
    } else if (periapsis >= ATMO_HEIGHT * 0.92 && apoapsis >= ATMO_HEIGHT) {
      orbitStatus = 'Orbit Stabil';
      reachedOrbit = true;
    } else if (periapsis >= 12_000 && newAlt >= ATMO_HEIGHT * 0.85) {
      orbitStatus = 'Orbit Rendah';
      reachedOrbit = true;
    } else if (apoapsis >= ATMO_HEIGHT) {
      orbitStatus = 'Suborbital';
    } else if (verticalSpeed >= 0) {
      orbitStatus = 'Mendaki';
    } else {
      orbitStatus = 'Menurun';
    }
  }

  const updatedRem = getRemainingMass({ ...state, currentStageIndex, stageFuel });
  const lowFuelWarning = updatedRem.maxFuelRem > 0 && updatedRem.fuelRem / updatedRem.maxFuelRem < 0.2;

  return {
    time,
    x,
    y,
    vx,
    vy,
    angle,
    angVel,
    throttle,
    engineOn: engineOn && !crashed && !landed,
    currentStageIndex,
    stageFuel,
    stageDryMass: state.stageDryMass,
    maxStageFuel: state.maxStageFuel,
    separatedStages,
    parachuteDeployed,
    hasLaunched,
    hasSeparatedStage,
    crashed,
    landed,
    maxAltitude,
    maxSpeed,
    maxAccel,
    minMoonDist,
    reachedOrbit,
    reachedSpace,
    altitude: newAlt,
    speed: newSpeed,
    verticalSpeed,
    horizontalSpeed,
    accel: thrustKN > 0 ? netAccel : verticalSpeed,
    mass: updatedRem.mass,
    fuelRatio: updatedRem.maxFuelRem > 0 ? updatedRem.fuelRem / updatedRem.maxFuelRem : 0,
    activeFuelRatio:
      state.maxStageFuel[currentStageIndex] > 0
        ? stageFuel[currentStageIndex] / state.maxStageFuel[currentStageIndex]
        : 0,
    thrustNow: thrustKN,
    atmoDensity,
    dragForce: dragN / 1000,
    tiltDeg,
    stabilityWarning,
    lowFuelWarning,
    insufficientThrust,
    orbitStatus,
    apoapsis,
    periapsis,
    moonDistance,
    failReason,
    gimbalInput: input.steer,
    rcsActive,
    statusMessage,
  };
}

export function evaluateMissions(
  state: FlightState,
  stats: RocketStats,
  alreadyCompleted: string[],
): string[] {
  const next = new Set(alreadyCompleted);

  if (state.maxAltitude >= 500) next.add('misi_1');
  if (state.maxAltitude >= 12_000) next.add('misi_2');
  if (state.reachedSpace || state.maxAltitude >= ATMO_HEIGHT) next.add('misi_3');
  if (state.reachedOrbit) next.add('misi_4');
  if (state.reachedOrbit && stats.hasSatellite) next.add('misi_5');
  if (state.hasSeparatedStage && state.maxAltitude > 1_000) next.add('misi_6');
  if (state.minMoonDist < 160_000) next.add('misi_7');

  return Array.from(next);
}

// Keep reference exported for tests
export { getEffectiveExhaustVelocity, eastVector };
function eastVector(x: number, y: number) {
  const r = Math.hypot(x, y) || 1;
  return { x: y / r, y: -x / r };
}
