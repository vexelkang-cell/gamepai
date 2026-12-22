import { getSpanGeometry } from './levels';
import { DECK_Y, MATERIALS, UNIT_PX } from './materials';
import {
  BeamData,
  Blueprint,
  LevelDef,
  MaterialId,
  NodeData,
  SimBeam,
  SimNode,
  SimState,
  SimVehicle,
  SimWheel,
} from './types';
import { VEHICLES } from './vehicles';

export const GRAVITY = 540; // world px/s^2
export const SUBSTEPS = 10;
export const CONSTRAINT_ITERS = 22;
export const VEHICLE_LOAD_GAIN = 46.0; // scales vehicle physicsWeight into node downward force
export const STRESS_FORCE_DIVISOR = 155; // converts PBD accumulated impulse into force units comparable to material limits

export interface PhysicsEvents {
  onBeamBreak?: (x: number, y: number, material: MaterialId, stress: number) => void;
  onVehicleSplash?: (x: number, y: number) => void;
  onCreak?: (stress: number) => void;
  onOutcome?: (outcome: 'success' | 'failed', failReason: string) => void;
}

export function countMaterialUsage(beams: BeamData[]): Record<MaterialId, number> {
  const counts: Record<MaterialId, number> = {
    road: 0,
    steel_short: 0,
    steel_med: 0,
    steel_long: 0,
    cable: 0,
    pillar: 0,
  };
  for (const beam of beams) {
    counts[beam.material] += 1;
  }
  return counts;
}

export function calculateBlueprintCost(beams: BeamData[]): number {
  let total = 0;
  for (const beam of beams) {
    total += MATERIALS[beam.material].cost;
  }
  return total;
}

export function calculateStars(
  outcome: 'success' | 'failed',
  cost: number,
  level: LevelDef,
  damagePercent: number,
): number {
  if (outcome !== 'success') return 0;
  if (cost <= level.threeStarBudget && damagePercent <= 10) return 3;
  if (cost <= level.twoStarBudget && damagePercent <= 35) return 2;
  return 1;
}

export function findDuplicateBeam(
  beams: BeamData[],
  nodeAId: number,
  nodeBId: number,
): BeamData | undefined {
  return beams.find(
    (b) => (b.a === nodeAId && b.b === nodeBId) || (b.a === nodeBId && b.b === nodeAId),
  );
}

export function canPlaceBeam(
  blueprint: Blueprint,
  level: LevelDef,
  material: MaterialId,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  nodeAId?: number,
  nodeBId?: number,
): { ok: boolean; reason?: string; lengthPx: number } {
  const lengthPx = Math.hypot(bx - ax, by - ay);
  const spec = MATERIALS[material];
  const usage = countMaterialUsage(blueprint.beams);

  if (usage[material] >= level.inventory[material]) {
    return { ok: false, reason: `Stok ${spec.shortName} habis`, lengthPx };
  }
  if (lengthPx < spec.minLengthPx) {
    return { ok: false, reason: 'Terlalu pendek', lengthPx };
  }
  if (lengthPx > spec.maxLengthPx) {
    return {
      ok: false,
      reason: `Maks ${(spec.maxLengthPx / UNIT_PX).toFixed(1)} unit`,
      lengthPx,
    };
  }
  const newCost = calculateBlueprintCost(blueprint.beams) + spec.cost;
  if (newCost > level.budget) {
    return { ok: false, reason: 'Melebihi anggaran', lengthPx };
  }
  if (nodeAId !== undefined && nodeBId !== undefined) {
    if (nodeAId === nodeBId) {
      return { ok: false, reason: 'Titik sama', lengthPx };
    }
    if (findDuplicateBeam(blueprint.beams, nodeAId, nodeBId)) {
      return { ok: false, reason: 'Sudah terhubung', lengthPx };
    }
  }
  return { ok: true, lengthPx };
}

export function pruneOrphanNodes(blueprint: Blueprint): Blueprint {
  const used = new Set<number>();
  for (const beam of blueprint.beams) {
    used.add(beam.a);
    used.add(beam.b);
  }
  return {
    nodes: blueprint.nodes.filter((n) => n.fixed || used.has(n.id)),
    beams: blueprint.beams,
  };
}

export function cloneBlueprint(bp: Blueprint): Blueprint {
  return {
    nodes: bp.nodes.map((n) => ({ ...n })),
    beams: bp.beams.map((b) => ({ ...b })),
  };
}

function createVehicle(level: LevelDef, index: number): SimVehicle {
  const spec = VEHICLES[level.vehicle];
  const { leftX } = getSpanGeometry(level);
  const startX = leftX - 90 - index * (spec.bodyWidth + 115);
  const startY = DECK_Y - spec.suspensionRest - spec.wheelRadius;
  const wheels: SimWheel[] = spec.wheelOffsets.map((localX) => ({
    localX,
    radius: spec.wheelRadius,
    x: startX + localX,
    y: DECK_Y - spec.wheelRadius,
    compression: 0,
    grounded: true,
    angle: 0,
    contactBeamId: null,
  }));
  return {
    specId: level.vehicle,
    x: startX,
    y: startY,
    vx: 0,
    vy: 0,
    angle: 0,
    angVel: 0,
    wheels,
    finished: false,
    fell: false,
    splashed: false,
    distanceRatio: 0,
    delayTimer: index * 1.15,
    active: true,
  };
}

export function createSimulation(blueprint: Blueprint, level: LevelDef): SimState {
  const nodeMassMap = new Map<number, number>();
  for (const n of blueprint.nodes) {
    nodeMassMap.set(n.id, 1.4);
  }
  const nodeMap = new Map<number, NodeData>();
  for (const n of blueprint.nodes) nodeMap.set(n.id, n);

  const simBeams: SimBeam[] = [];
  for (const b of blueprint.beams) {
    const na = nodeMap.get(b.a);
    const nb = nodeMap.get(b.b);
    if (!na || !nb) continue;
    const len = Math.max(1, Math.hypot(nb.x - na.x, nb.y - na.y));
    const spec = MATERIALS[b.material];
    const halfBeamMass = ((len / UNIT_PX) * spec.massPerUnit) * 0.5;
    nodeMassMap.set(b.a, (nodeMassMap.get(b.a) ?? 1.4) + halfBeamMass);
    nodeMassMap.set(b.b, (nodeMassMap.get(b.b) ?? 1.4) + halfBeamMass);

    simBeams.push({
      id: b.id,
      a: b.a,
      b: b.b,
      material: b.material,
      restLength: len,
      force: 0,
      stress: 0,
      peakStress: 0,
      strain: 0,
      bend: 0,
      broken: false,
      brokenTimer: 0,
      brokenAx: na.x,
      brokenAy: na.y,
      brokenBx: nb.x,
      brokenBy: nb.y,
      brokenAvx: 0,
      brokenAvy: 0,
      brokenBvx: 0,
      brokenBvy: 0,
      brokenAngle: 0,
      brokenSpin: 0,
    });
  }

  const simNodes: SimNode[] = blueprint.nodes.map((n) => {
    const mass = Math.max(0.8, nodeMassMap.get(n.id) ?? 1.4);
    return {
      id: n.id,
      x: n.x,
      y: n.y,
      prevX: n.x,
      prevY: n.y,
      restX: n.x,
      restY: n.y,
      fixed: n.fixed,
      anchorKind: n.anchorKind,
      mass,
      invMass: n.fixed ? 0 : 1 / mass,
      loadForce: 0,
      peakStress: 0,
      damageFlash: 0,
    };
  });

  const vehicleCount = level.vehicleCount ?? 1;
  const vehicles: SimVehicle[] = [];
  for (let i = 0; i < vehicleCount; i++) {
    vehicles.push(createVehicle(level, i));
  }

  return {
    nodes: simNodes,
    beams: simBeams,
    vehicles,
    elapsed: 0,
    damagePercent: 0,
    brokenCount: 0,
    totalBeams: simBeams.length,
    maxLoadKg: 0,
    peakStressGlobal: 0,
    shakeTrauma: 0,
    hitstopTimer: 0,
    outcome: 'none',
    failReason: '',
    outcomeDelay: 0,
  };
}

interface RoadHit {
  y: number;
  slope: number;
  beam: SimBeam | null;
  t: number;
}

function queryDeckHeight(
  x: number,
  currentY: number,
  sim: SimState,
  nodeById: Map<number, SimNode>,
  level: LevelDef,
): RoadHit | null {
  const { leftX, rightX } = getSpanGeometry(level);
  // Flat solid cliff approaches
  if (x <= leftX + 2 || x >= rightX - 2) {
    if (currentY <= DECK_Y + 34) {
      return { y: DECK_Y, slope: 0, beam: null, t: 0 };
    }
    return null;
  }

  let best: RoadHit | null = null;
  let bestDist = Infinity;

  for (const beam of sim.beams) {
    if (beam.broken || !MATERIALS[beam.material].isRoad) continue;
    const na = nodeById.get(beam.a);
    const nb = nodeById.get(beam.b);
    if (!na || !nb) continue;

    const minX = Math.min(na.x, nb.x) - 3;
    const maxX = Math.max(na.x, nb.x) + 3;
    if (x < minX || x > maxX) continue;
    const dx = nb.x - na.x;
    if (Math.abs(dx) < 1e-3) continue;

    const rawT = (x - na.x) / dx;
    if (rawT < -0.04 || rawT > 1.04) continue;
    const t = Math.max(0, Math.min(1, rawT));
    const y = na.y + (nb.y - na.y) * t;

    // Allow wheel to rest on deck from above or slightly embedded during sag
    if (currentY <= y + 40 && y >= currentY - 65) {
      const dist = Math.abs(y - currentY);
      if (dist < bestDist) {
        bestDist = dist;
        const slope = (nb.y - na.y) / dx;
        best = { y, slope, beam, t };
      }
    }
  }
  return best;
}

function getEffectiveCompressionLimit(beam: SimBeam): number {
  const spec = MATERIALS[beam.material];
  if (spec.tensionOnly) return 0;
  // Euler buckling penalty: longer spans buckle earlier unless braced
  const lenUnits = beam.restLength / UNIT_PX;
  const bucklingFactor =
    beam.material === 'pillar'
      ? Math.max(0.68, 1.0 - Math.max(0, lenUnits - 2.6) * 0.08)
      : Math.max(0.54, 1.0 - Math.max(0, lenUnits - 1.35) * 0.14);
  return spec.compressionLimit * bucklingFactor;
}

export function stepSimulation(
  sim: SimState,
  level: LevelDef,
  rawDt: number,
  events?: PhysicsEvents,
): void {
  const dt = Math.min(Math.max(rawDt, 0), 0.033);
  if (dt <= 0) return;

  // Decay screen shake even during hitstop
  sim.shakeTrauma = Math.max(0, sim.shakeTrauma - dt * 1.9);

  if (sim.hitstopTimer > 0) {
    sim.hitstopTimer = Math.max(0, sim.hitstopTimer - dt);
    return;
  }

  sim.elapsed += dt;
  const { rightX } = getSpanGeometry(level);
  const nodeById = new Map<number, SimNode>();
  for (const n of sim.nodes) {
    nodeById.set(n.id, n);
    n.loadForce *= 0.65;
    n.damageFlash = Math.max(0, n.damageFlash - dt * 2.8);
  }

  // Advance broken beam debris smoothly
  for (const beam of sim.beams) {
    if (!beam.broken) continue;
    beam.brokenTimer += dt;
    beam.brokenAvy += GRAVITY * dt;
    beam.brokenBvy += GRAVITY * dt;
    beam.brokenAx += beam.brokenAvx * dt;
    beam.brokenAy += beam.brokenAvy * dt;
    beam.brokenBx += beam.brokenBvx * dt;
    beam.brokenBy += beam.brokenBvy * dt;
    beam.brokenAngle += beam.brokenSpin * dt;
    if (beam.brokenAy > level.floorY + 12) {
      beam.brokenAy = level.floorY + 12;
      beam.brokenAvy *= -0.15;
      beam.brokenAvx *= 0.55;
    }
    if (beam.brokenBy > level.floorY + 12) {
      beam.brokenBy = level.floorY + 12;
      beam.brokenBvy *= -0.15;
      beam.brokenBvx *= 0.55;
    }
  }

  const subDt = dt / SUBSTEPS;
  const subDtSq = subDt * subDt;

  // Accumulate stress over substeps for accurate force reading
  const beamForceAccum = new Float32Array(sim.beams.length);

  // Build per-node external wheel force accumulator for this step
  const nodeExtForceY = new Map<number, number>();
  let totalBridgeLoadKg = 0;

  // 1) Update vehicles once per outer step (or smoothly coupled)
  for (const v of sim.vehicles) {
    if (v.delayTimer > 0) {
      v.delayTimer = Math.max(0, v.delayTimer - dt);
      continue;
    }
    if (v.finished) continue;

    const spec = VEHICLES[v.specId];
    // Horizontal cruise control while grounded; keep momentum in freefall
    let groundedCount = 0;
    let avgSlope = 0;
    const perWheelWeight = spec.physicsWeight / spec.wheelOffsets.length;

    // Evaluate each wheel contact
    for (const w of v.wheels) {
      const cosA = Math.cos(v.angle);
      const sinA = Math.sin(v.angle);
      const anchorX = v.x + w.localX * cosA;
      const anchorY = v.y + w.localX * sinA;
      const wheelBottomY = anchorY + spec.suspensionRest + w.radius;

      const hit = queryDeckHeight(anchorX, wheelBottomY, sim, nodeById, level);
      if (hit && wheelBottomY >= hit.y - 3 && !v.fell) {
        const penetration = wheelBottomY - hit.y;
        const maxPen = spec.suspensionRest + 12;
        const clampedPen = Math.max(0, Math.min(maxPen, penetration));

        // Upward spring force supporting chassis
        const springK = spec.physicsWeight * 14.5;
        const dampC = spec.physicsWeight * 1.9;
        const targetChassisY = hit.y - w.radius - spec.suspensionRest;
        const velYAtWheel = v.vy + v.angVel * w.localX * cosA;
        const supportForce =
          (v.y - targetChassisY) * springK - velYAtWheel * dampC;

        const appliedWeight = Math.max(
          perWheelWeight * 0.45,
          Math.min(perWheelWeight * 2.2, perWheelWeight + clampedPen * 3.8),
        );

        w.x = anchorX;
        w.y = hit.y - w.radius;
        w.compression = Math.min(1, clampedPen / 18);
        w.grounded = true;
        w.contactBeamId = hit.beam ? hit.beam.id : null;
        groundedCount += 1;
        avgSlope += hit.slope;

        if (hit.beam) {
          totalBridgeLoadKg += spec.massKg / spec.wheelOffsets.length;
          // Push down onto road endpoints using barycentric weights
          const wA = (1 - hit.t) * appliedWeight;
          const wB = hit.t * appliedWeight;
          nodeExtForceY.set(hit.beam.a, (nodeExtForceY.get(hit.beam.a) ?? 0) + wA);
          nodeExtForceY.set(hit.beam.b, (nodeExtForceY.get(hit.beam.b) ?? 0) + wB);

          const na = nodeById.get(hit.beam.a);
          const nb = nodeById.get(hit.beam.b);
          if (na) na.loadForce = Math.max(na.loadForce, appliedWeight);
          if (nb) nb.loadForce = Math.max(nb.loadForce, appliedWeight);
        }

        // Apply vertical lift & torque on chassis
        v.vy -= Math.max(-spec.physicsWeight * 3.2, Math.min(spec.physicsWeight * 4.5, supportForce)) * dt / spec.physicsWeight * 11;
        const torque = (w.localX * (targetChassisY - v.y)) * 0.0028;
        v.angVel += torque * dt;
      } else {
        w.grounded = false;
        w.compression = Math.max(0, w.compression - dt * 5);
        w.contactBeamId = null;
        w.x = anchorX;
        w.y = anchorY + spec.suspensionRest;
      }
    }

    if (groundedCount > 0) {
      // Gentle target speed matching with uphill drag
      const slopeAngle = Math.atan(avgSlope / groundedCount);
      const slopeFactor = Math.max(0.55, Math.min(1.22, 1 - slopeAngle * 0.65));
      const targetVx = spec.speed * slopeFactor;
      v.vx += (targetVx - v.vx) * Math.min(1, dt * 6.0);

      // Keep pitch smoothly aligned with road slope
      const targetAngle = Math.max(-0.62, Math.min(0.62, slopeAngle));
      v.angle += (targetAngle - v.angle) * Math.min(1, dt * 8.5);
      v.angVel *= 0.82;

      // Also stabilize vertical chassis bounce cleanly on grounded decks
      let avgDeckY = 0;
      for (const w of v.wheels) {
        if (w.grounded) avgDeckY += w.y;
      }
      avgDeckY /= groundedCount;
      const desiredY = avgDeckY - spec.suspensionRest;
      const diffY = desiredY - v.y;
      if (Math.abs(diffY) > 0.5) {
        v.y += diffY * Math.min(1, dt * 14.0);
        if (diffY < 0 && v.vy > 0) v.vy *= 0.35;
      }
    } else {
      // Airborne / falling off collapsed bridge
      v.vy += GRAVITY * dt;
      v.angVel += (v.vx > 20 ? 0.55 : -0.35) * dt;
      if (v.y > DECK_Y + 48) {
        v.fell = true;
      }
    }

    // Integrate vehicle motion
    v.x += v.vx * dt;
    v.y += v.vy * dt;
    v.angle += v.angVel * dt;
    v.angVel *= 0.96;

    // Spin wheels proportionally to horizontal travel
    for (const w of v.wheels) {
      w.angle += (v.vx * dt) / Math.max(1, w.radius);
    }

    // Distance progress
    const { leftX } = getSpanGeometry(level);
    v.distanceRatio = Math.max(
      0,
      Math.min(1, (v.x - leftX) / Math.max(1, rightX - leftX)),
    );

    // Check water / canyon crash
    if (v.y + spec.bodyHeight * 0.45 >= level.floorY) {
      v.y = level.floorY - spec.bodyHeight * 0.45;
      v.vy *= -0.18;
      v.vx *= 0.55;
      v.angVel *= 0.5;
      v.fell = true;
      if (!v.splashed) {
        v.splashed = true;
        sim.shakeTrauma = Math.min(1, sim.shakeTrauma + 0.55);
        events?.onVehicleSplash?.(v.x, level.floorY);
      }
    }

    // Check successful crossing past right cliff
    if (!v.fell && v.x >= rightX + spec.bodyWidth * 0.72) {
      v.finished = true;
    }
  }

  sim.maxLoadKg = Math.max(sim.maxLoadKg, Math.round(totalBridgeLoadKg));

  // 2) Verlet integration + PBD constraint relaxation
  const damping = 0.989;
  for (let s = 0; s < SUBSTEPS; s++) {
    for (const n of sim.nodes) {
      if (n.fixed) {
        n.x = n.restX;
        n.y = n.restY;
        n.prevX = n.restX;
        n.prevY = n.restY;
        continue;
      }

      const vx = (n.x - n.prevX) * damping;
      const vy = (n.y - n.prevY) * damping;
      n.prevX = n.x;
      n.prevY = n.y;

      const extY = nodeExtForceY.get(n.id) ?? 0;
      // Combine beam self-weight and real downward wheel load
      const ay = GRAVITY * 0.65 + (extY * VEHICLE_LOAD_GAIN) * n.invMass;
      n.x += vx;
      n.y += vy + ay * subDtSq;

      // Ground/water collision
      if (n.y > level.floorY + 12) {
        n.y = level.floorY + 12;
        n.prevX = n.x - vx * 0.6;
      }
    }

    // Relax axial distance constraints (Gauss-Seidel)
    for (let iter = 0; iter < CONSTRAINT_ITERS; iter++) {
      for (let bi = 0; bi < sim.beams.length; bi++) {
        const beam = sim.beams[bi];
        if (beam.broken) continue;
        const na = nodeById.get(beam.a);
        const nb = nodeById.get(beam.b);
        if (!na || !nb) continue;

        const wSum = na.invMass + nb.invMass;
        if (wSum === 0) continue;

        const dx = nb.x - na.x;
        const dy = nb.y - na.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 1e-4) continue;

        const diff = dist - beam.restLength;
        const spec = MATERIALS[beam.material];

        // Cables only resist tension (cannot push / buckle slack!)
        if (spec.tensionOnly && diff <= 0) {
          continue;
        }

        const nx = dx / dist;
        const ny = dy / dist;
        const corr = (diff * spec.stiffness) / wSum;

        if (!na.fixed) {
          na.x += nx * corr * na.invMass;
          na.y += ny * corr * na.invMass;
        }
        if (!nb.fixed) {
          nb.x -= nx * corr * nb.invMass;
          nb.y -= ny * corr * nb.invMass;
        }

        // Accumulate tension (+) / compression (-) impulse
        beamForceAccum[bi] += corr;
      }
    }
  }

  // 3) Compute beam stress, buckling, bend & breakage
  let maxCurrentStress = 0;
  let brokenThisFrame = 0;
  let creaked = false;

  for (let bi = 0; bi < sim.beams.length; bi++) {
    const beam = sim.beams[bi];
    if (beam.broken) continue;
    const na = nodeById.get(beam.a);
    const nb = nodeById.get(beam.b);
    if (!na || !nb) continue;

    const spec = MATERIALS[beam.material];
    const dist = Math.hypot(nb.x - na.x, nb.y - na.y);
    const strain = (dist - beam.restLength) / Math.max(1, beam.restLength);
    beam.strain = strain;

    // Convert accumulated PBD correction impulse directly into physical axial force units
    const impulseForce =
      beamForceAccum[bi] / (SUBSTEPS * Math.max(1e-7, subDtSq) * STRESS_FORCE_DIVISOR);
    const rawForce = spec.tensionOnly
      ? Math.max(0, impulseForce)
      : impulseForce;

    // Smooth force signal slightly so single-frame solver noise doesn't shatter solid bridges
    beam.force = beam.force * 0.42 + rawForce * 0.58;

    let limit = spec.tensionLimit;
    if (beam.force < 0) {
      limit = getEffectiveCompressionLimit(beam);
    }

    const stressFromForce = limit > 0 ? Math.abs(beam.force) / limit : 0;
    const stressFromStrain =
      spec.tensionOnly && strain < 0
        ? 0
        : Math.abs(strain) / (spec.isRoad ? 0.042 : beam.material === 'cable' ? 0.068 : 0.038);

    const rawStress = Math.max(stressFromForce, stressFromStrain * 0.85);
    // Warm-up grace: ignore tiny initial settling ripple
    const settleScale = sim.elapsed < 0.2 ? 0.4 : 1.0;
    beam.stress = beam.stress * 0.3 + rawStress * settleScale * 0.7;
    beam.peakStress = Math.max(beam.peakStress, beam.stress);

    na.peakStress = Math.max(na.peakStress, beam.stress);
    nb.peakStress = Math.max(nb.peakStress, beam.stress);
    maxCurrentStress = Math.max(maxCurrentStress, beam.stress);
    sim.peakStressGlobal = Math.max(sim.peakStressGlobal, beam.stress);

    // Visual bowing amplitude (exaggerated when compressed or carrying heavy load)
    const targetBend =
      spec.tensionOnly && strain < 0
        ? Math.min(30, Math.abs(beam.restLength - dist) * 1.8 + 9)
        : beam.force < 0
          ? -Math.min(20, beam.stress * 15)
          : Math.min(10, beam.stress * 6);
    beam.bend = beam.bend * 0.7 + targetBend * 0.3;

    // Audio creak warning on high stress
    if (!creaked && beam.stress > 0.76 && beam.stress < 1.0) {
      creaked = true;
      events?.onCreak?.(beam.stress);
    }

    // Structural failure when force or strain exceeds beam strength
    if (beam.stress >= 1.02 && sim.elapsed > 0.18) {
      beam.broken = true;
      beam.brokenTimer = 0;
      const mx = (na.x + nb.x) * 0.5;
      const my = (na.y + nb.y) * 0.5;
      beam.brokenAx = na.x;
      beam.brokenAy = na.y;
      beam.brokenBx = nb.x;
      beam.brokenBy = nb.y;
      beam.brokenAvx = -35 + (Math.random() - 0.5) * 40;
      beam.brokenAvy = -85 - Math.random() * 45;
      beam.brokenBvx = 35 + (Math.random() - 0.5) * 40;
      beam.brokenBvy = -85 - Math.random() * 45;
      beam.brokenAngle = Math.atan2(nb.y - na.y, nb.x - na.x);
      beam.brokenSpin = (Math.random() > 0.5 ? 1 : -1) * (1.8 + Math.random() * 2.2);

      na.damageFlash = 1;
      nb.damageFlash = 1;
      brokenThisFrame += 1;
      sim.shakeTrauma = Math.min(1, sim.shakeTrauma + 0.42);
      sim.hitstopTimer = Math.max(sim.hitstopTimer, 0.032);
      events?.onBeamBreak?.(mx, my, beam.material, beam.stress);
    }
  }

  // Update damage percentage
  let brokenCount = 0;
  let weightedStress = 0;
  for (const beam of sim.beams) {
    if (beam.broken) {
      brokenCount += 1;
      weightedStress += 1;
    } else if (beam.peakStress > 0.65) {
      weightedStress += Math.min(0.45, (beam.peakStress - 0.65) * 0.9);
    }
  }
  sim.brokenCount = brokenCount;
  sim.damagePercent =
    sim.totalBeams > 0
      ? Math.min(100, Math.round((weightedStress / sim.totalBeams) * 100))
      : 0;

  if (brokenThisFrame > 0 && sim.damagePercent < Math.round((brokenCount / Math.max(1, sim.totalBeams)) * 100)) {
    sim.damagePercent = Math.round((brokenCount / Math.max(1, sim.totalBeams)) * 100);
  }

  // 4) Evaluate victory / defeat conditions
  if (sim.outcome === 'none') {
    const anyFell = sim.vehicles.some((v) => v.fell);
    const allFinished = sim.vehicles.length > 0 && sim.vehicles.every((v) => v.finished);
    const roadCount = sim.beams.filter((b) => MATERIALS[b.material].isRoad).length;

    if (roadCount === 0) {
      sim.outcome = 'failed';
      sim.failReason = 'Belum ada Jalan Jembatan untuk dilewati kendaraan.';
      sim.outcomeDelay = 0.55;
    } else if (anyFell) {
      sim.outcome = 'failed';
      sim.failReason =
        brokenCount > 0
          ? 'Struktur jembatan patah dan kendaraan jatuh.'
          : 'Jalan jembatan tidak terhubung penuh ke tebing seberang.';
      sim.outcomeDelay = 0.72;
    } else if (allFinished) {
      sim.outcome = 'success';
      sim.outcomeDelay = 0.35;
    } else if (sim.elapsed > 28) {
      sim.outcome = 'failed';
      sim.failReason = 'Kendaraan terhenti atau waktu uji habis.';
      sim.outcomeDelay = 0.3;
    }
  } else if (sim.outcomeDelay > 0) {
    sim.outcomeDelay = Math.max(0, sim.outcomeDelay - dt);
    if (sim.outcomeDelay === 0) {
      events?.onOutcome?.(sim.outcome, sim.failReason);
    }
  }
}

export function buildTestTrussBlueprint(level: LevelDef, reinforced: boolean): Blueprint {
  const { leftX } = getSpanGeometry(level);
  const nodes: NodeData[] = [];
  const beams: BeamData[] = [];
  let nextNodeId = 1;
  let nextBeamId = 1;

  const findOrAdd = (x: number, y: number, fixed = false, anchorKind?: NodeData['anchorKind']) => {
    const existing = nodes.find((n) => Math.hypot(n.x - x, n.y - y) < 4);
    if (existing) return existing.id;
    const id = nextNodeId++;
    nodes.push({ id, x, y, fixed, anchorKind });
    return id;
  };

  // Add cliff anchors
  const deckNodes: number[] = [];
  for (let i = 0; i <= level.spanUnits; i++) {
    const isEdge = i === 0 || i === level.spanUnits;
    deckNodes.push(findOrAdd(leftX + i * UNIT_PX, DECK_Y, isEdge, isEdge ? 'deck' : undefined));
  }
  for (let i = 0; i < level.spanUnits; i++) {
    beams.push({
      id: nextBeamId++,
      a: deckNodes[i],
      b: deckNodes[i + 1],
      material: 'road',
    });
  }

  if (reinforced) {
    const topNodes: number[] = [];
    for (let i = 1; i < level.spanUnits; i++) {
      topNodes.push(findOrAdd(leftX + i * UNIT_PX, DECK_Y - UNIT_PX));
    }
    // End diagonals
    if (topNodes.length > 0) {
      beams.push({ id: nextBeamId++, a: deckNodes[0], b: topNodes[0], material: 'steel_med' });
      beams.push({
        id: nextBeamId++,
        a: topNodes[topNodes.length - 1],
        b: deckNodes[deckNodes.length - 1],
        material: 'steel_med',
      });
    }
    // Top chord + verticals + bracing diagonals
    for (let i = 0; i < topNodes.length; i++) {
      beams.push({ id: nextBeamId++, a: topNodes[i], b: deckNodes[i + 1], material: 'steel_short' });
      if (i < topNodes.length - 1) {
        beams.push({ id: nextBeamId++, a: topNodes[i], b: topNodes[i + 1], material: 'steel_short' });
        if (i % 2 === 0) {
          beams.push({ id: nextBeamId++, a: topNodes[i], b: deckNodes[i + 2], material: 'steel_med' });
        } else {
          beams.push({ id: nextBeamId++, a: deckNodes[i + 1], b: topNodes[i + 1], material: 'steel_med' });
        }
      }
    }
  }

  return { nodes, beams };
}
