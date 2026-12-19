import {
  CANAL_END_X,
  CANAL_START_X,
  ENTITY_BLUEPRINTS,
  HARBOR_END_X,
  HARBOR_START_X,
  SEA_LEVEL,
  SHORE_X,
  SimEntity,
  WORLD_WIDTH,
  type EntityKind,
} from './types';

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Returns terrain ground elevation Y (relative to calm SEA_LEVEL = 0).
 * Negative values are underwater seabed; positive values are land above sea level.
 */
export function getTerrainHeight(x: number): number {
  if (x <= 0) return -145;
  if (x >= WORLD_WIDTH) return 118;

  // Deep ocean floor sloping gently toward continental shelf
  if (x < 680) {
    return -145 + smoothstep(0, 680, x) * 62; // -145 -> -83
  }
  // Continental slope up to shallow surf zone
  if (x < 940) {
    return -83 + smoothstep(680, 940, x) * 67; // -83 -> -16
  }
  // Sloping sandy beach crossing sea level at SHORE_X (1015)
  if (x < HARBOR_START_X) {
    const t = smoothstep(940, HARBOR_START_X, x);
    const h = -16 + t * 34; // -16 -> +18
    // Ensure crossing near SHORE_X is right around 0
    const fine = Math.exp(-Math.pow((x - SHORE_X) / 48, 2)) * -1.5;
    return h + fine;
  }
  // Harbor flat apron
  if (x < HARBOR_END_X) {
    return 18;
  }
  // Coastal road & main village flatland
  if (x < CANAL_START_X) {
    return 18 + smoothstep(HARBOR_END_X, HARBOR_END_X + 45, x) * 4; // 18 -> 22
  }
  // Coastal canal / river inlet under the bridge
  if (x < CANAL_END_X) {
    const mid = (CANAL_START_X + CANAL_END_X) * 0.5;
    const half = (CANAL_END_X - CANAL_START_X) * 0.5;
    const norm = Math.abs(x - mid) / half; // 0 at center, 1 at bank
    if (norm > 0.78) {
      const bankT = smoothstep(1, 0.78, norm);
      return 22 - bankT * 42; // drops down from +22 to -20
    }
    return -20 + norm * norm * 4; // canal bed around -20..-17.5
  }
  // Eastern coastal town terrace
  if (x < 2190) {
    return 22 + smoothstep(CANAL_END_X, 2190, x) * 14; // 22 -> 36
  }
  // Rising hillside at far right
  return 36 + smoothstep(2190, WORLD_WIDTH, x) * 82; // 36 -> 118
}

/** Ground surface normal slope (dY/dX) */
export function getTerrainSlope(x: number): number {
  const h = 4;
  return (getTerrainHeight(x + h) - getTerrainHeight(x - h)) / (2 * h);
}

/** Create a properly initialized entity positioned on the ground (or floating on sea) */
let entityIdCounter = 1;
export function createEntity(
  kind: EntityKind,
  x: number,
  variant = 0,
  overrideY?: number,
  customId?: string
): SimEntity {
  const bp = ENTITY_BLUEPRINTS[kind];
  const groundY = getTerrainHeight(x);

  let y: number;
  if (overrideY !== undefined) {
    y = overrideY;
  } else if (kind === 'bridge') {
    y = 22; // Sits flush with both banks of the canal
  } else if (kind === 'boat' || (bp.waterUnit && groundY < SEA_LEVEL - 4)) {
    y = SEA_LEVEL - 7;
  } else {
    y = groundY;
  }

  const id = customId ?? `${kind}_${entityIdCounter++}`;
  return {
    id,
    kind,
    x,
    y,
    vx: 0,
    vy: 0,
    angle: 0,
    angVel: 0,
    width: bp.width,
    height: bp.height,
    mass: bp.mass,
    dragCoeff: bp.dragCoeff,
    buoyancy: bp.buoyancy,
    hp: bp.maxHp,
    maxHp: bp.maxHp,
    anchored: bp.startsAnchored,
    anchorThreshold: bp.anchorThreshold,
    damageStage: 'intact',
    roofDetached: false,
    capsized: false,
    shakeTimer: 0,
    hitFlash: 0,
    variant,
    initialX: x,
    initialY: y,
    submergedRatio: 0,
    swayPhase: (x * 0.037) % (Math.PI * 2),
  };
}

/** Default rich coastal village scene for Tsunami Simulator 2D */
export function createDefaultEntities(): SimEntity[] {
  const items: Array<[EntityKind, number, number]> = [
    // Boats resting on the ocean & harbor
    ['boat', 640, 0],
    ['boat', 835, 1],

    // Beachfront palm trees
    ['tree_palm', 1055, 0],
    ['tree_palm', 1105, 1],

    // Harbor area
    ['truck', 1158, 0],
    ['utility_pole', 1222, 0],

    // Coastal road & village west side
    ['shophouse', 1278, 0],
    ['car', 1344, 0],
    ['house_small', 1408, 1],
    ['motorcycle', 1460, 0],
    ['tree_palm', 1492, 2],
    ['utility_pole', 1532, 0],

    // Coastal inlet & bridge
    ['bridge', (CANAL_START_X + CANAL_END_X) * 0.5, 0],

    // Main coastal town east side
    ['house_big', 1842, 0],
    ['car', 1906, 1],
    ['utility_pole', 1936, 0],
    ['building', 1995, 0],
    ['shophouse', 2075, 1],
    ['house_small', 2142, 2],
    ['tree_big', 2204, 0],
    ['building', 2278, 1],
    ['tower', 2370, 0],
    ['tree_big', 2445, 1],
    ['tree_palm', 2498, 0],
  ];

  return items.map(([kind, x, variant], idx) =>
    createEntity(kind, x, variant, undefined, `init_${kind}_${idx}`)
  );
}

export function cloneEntities(entities: SimEntity[]): SimEntity[] {
  return entities.map((e) => ({ ...e }));
}
