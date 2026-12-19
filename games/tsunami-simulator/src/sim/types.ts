export type IntensityPreset = 'kecil' | 'sedang' | 'besar' | 'ekstrem';

export type TsunamiPhase =
  | 'idle'
  | 'drawback'
  | 'approaching'
  | 'impact'
  | 'flooding'
  | 'receding'
  | 'calm';

export type EntityKind =
  | 'house_small'
  | 'house_big'
  | 'shophouse'
  | 'building'
  | 'tree_palm'
  | 'tree_big'
  | 'car'
  | 'truck'
  | 'motorcycle'
  | 'boat'
  | 'bridge'
  | 'tower'
  | 'seawall'
  | 'utility_pole';

export type DamageStage = 'intact' | 'shaken' | 'damaged' | 'collapsed';

export type EditorTool = 'select' | EntityKind;

export type AppScreen = 'title' | 'playing';

export interface SimParams {
  intensity: IntensityPreset;
  /** Target wave height in meters (2 - 22 m) */
  waveHeightM: number;
  /** Wave propagation speed scale / target speed in m/s (12 - 55 m/s) */
  waveSpeedMs: number;
  /** Duration of wave pulse in seconds (4 - 18 s) */
  waveDurationS: number;
  /** Simulation playback speed multiplier (0.25 - 2.0) */
  simSpeed: number;
}

export interface EntityBlueprint {
  kind: EntityKind;
  label: string;
  shortLabel: string;
  category: 'bangunan' | 'alam' | 'kendaraan' | 'infrastruktur';
  width: number;
  height: number;
  mass: number;
  dragCoeff: number;
  /** Buoyancy multiplier relative to displaced water volume (1.0 = neutral) */
  buoyancy: number;
  /** Structural health points before collapse */
  maxHp: number;
  /** Hydrodynamic force needed to break ground anchor */
  anchorThreshold: number;
  /** Starts fixed to ground (true for buildings, trees, poles, seawall) */
  startsAnchored: boolean;
  /** Appears in the Editor Add palette */
  placeable: boolean;
  /** Whether entity counts toward "bangunan rusak" metric */
  isBuilding: boolean;
  /** Default color palette index options */
  colorHint: string;
  /** Prefer placing in water */
  waterUnit?: boolean;
}

export interface SimEntity {
  id: string;
  kind: EntityKind;
  x: number; // Center X in world units
  y: number; // Bottom Y in world units (world Y increases UPWARD!)
  vx: number;
  vy: number;
  angle: number; // Radians, positive = clockwise tilt right
  angVel: number;
  width: number;
  height: number;
  mass: number;
  dragCoeff: number;
  buoyancy: number;
  hp: number;
  maxHp: number;
  anchored: boolean;
  anchorThreshold: number;
  damageStage: DamageStage;
  roofDetached: boolean;
  capsized: boolean;
  shakeTimer: number;
  hitFlash: number;
  variant: number; // Color/style variation 0..3
  initialX: number;
  initialY: number;
  submergedRatio: number;
  swayPhase: number;
  /** For detached roofs or broken bridge decks */
  isDebris?: boolean;
}

export interface DebrisPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  angVel: number;
  width: number;
  height: number;
  color: string;
  accentColor: string;
  shape: 'roof_gable' | 'roof_flat' | 'plank' | 'concrete' | 'bridge_deck' | 'canopy' | 'pole_top';
  buoyancy: number;
  age: number;
  maxAge: number;
}

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  life: number;
  maxLife: number;
  kind: 'spray' | 'foam' | 'debris' | 'dust' | 'spark';
  color: string;
}

export interface SimTelemetry {
  phase: TsunamiPhase;
  waveHeightM: number;
  peakWaveHeightM: number;
  waveSpeedMs: number;
  distanceFromShoreM: number;
  floodDepthM: number;
  damagedBuildings: number;
  totalBuildings: number;
  washedAwayObjects: number;
  elapsedSimTime: number;
  entityCount: number;
}

export interface SoundEvent {
  type: 'impact' | 'crack' | 'collapse' | 'uproot' | 'splash';
  intensity: number; // 0..1
}

/** World coordinate system:
 *  X: 0 (far deep ocean left) -> WORLD_WIDTH (inland hills right)
 *  Y: 0 is calm sea level (mean sea level). Positive Y is UP, negative Y is underwater seabed.
 *  Scale: 10 world units ≈ 1 meter (for clean visual proportion and physics readability).
 */
export const WORLD_WIDTH = 2600;
export const UNITS_PER_METER = 10;
export const SEA_LEVEL = 0;
export const SHORE_X = 1015; // Where calm sea level meets the sandy beach
export const CANAL_START_X = 1580;
export const CANAL_END_X = 1770;
export const HARBOR_START_X = 1085;
export const HARBOR_END_X = 1235;
export const PIER_START_X = 875;
export const PIER_END_X = 1080;

export const INTENSITY_PRESETS: Record<IntensityPreset, Omit<SimParams, 'simSpeed'>> = {
  kecil: {
    intensity: 'kecil',
    waveHeightM: 4.5,
    waveSpeedMs: 18,
    waveDurationS: 7,
  },
  sedang: {
    intensity: 'sedang',
    waveHeightM: 8.5,
    waveSpeedMs: 26,
    waveDurationS: 9,
  },
  besar: {
    intensity: 'besar',
    waveHeightM: 13.5,
    waveSpeedMs: 36,
    waveDurationS: 11,
  },
  ekstrem: {
    intensity: 'ekstrem',
    waveHeightM: 19.5,
    waveSpeedMs: 48,
    waveDurationS: 14,
  },
};

export const ENTITY_BLUEPRINTS: Record<EntityKind, EntityBlueprint> = {
  house_small: {
    kind: 'house_small',
    label: 'Rumah Kecil',
    shortLabel: 'Rumah',
    category: 'bangunan',
    width: 66,
    height: 58,
    mass: 65,
    dragCoeff: 1.25,
    buoyancy: 0.48,
    maxHp: 90,
    anchorThreshold: 145,
    startsAnchored: true,
    placeable: true,
    isBuilding: true,
    colorHint: '#d9534f',
  },
  house_big: {
    kind: 'house_big',
    label: 'Rumah Besar',
    shortLabel: 'R. Besar',
    category: 'bangunan',
    width: 96,
    height: 82,
    mass: 120,
    dragCoeff: 1.35,
    buoyancy: 0.42,
    maxHp: 155,
    anchorThreshold: 235,
    startsAnchored: true,
    placeable: true,
    isBuilding: true,
    colorHint: '#2e86ab',
  },
  shophouse: {
    kind: 'shophouse',
    label: 'Toko Pesisir',
    shortLabel: 'Toko',
    category: 'bangunan',
    width: 78,
    height: 76,
    mass: 105,
    dragCoeff: 1.3,
    buoyancy: 0.35,
    maxHp: 140,
    anchorThreshold: 215,
    startsAnchored: true,
    placeable: false,
    isBuilding: true,
    colorHint: '#e09f3e',
  },
  building: {
    kind: 'building',
    label: 'Gedung',
    shortLabel: 'Gedung',
    category: 'bangunan',
    width: 94,
    height: 168,
    mass: 280,
    dragCoeff: 1.4,
    buoyancy: 0.16,
    maxHp: 310,
    anchorThreshold: 470,
    startsAnchored: true,
    placeable: true,
    isBuilding: true,
    colorHint: '#64748b',
  },
  tree_palm: {
    kind: 'tree_palm',
    label: 'Pohon Kelapa',
    shortLabel: 'Kelapa',
    category: 'alam',
    width: 34,
    height: 92,
    mass: 18,
    dragCoeff: 0.9,
    buoyancy: 1.15,
    maxHp: 55,
    anchorThreshold: 72,
    startsAnchored: true,
    placeable: true,
    isBuilding: false,
    colorHint: '#2d8a4e',
  },
  tree_big: {
    kind: 'tree_big',
    label: 'Pohon Besar',
    shortLabel: 'Pohon',
    category: 'alam',
    width: 54,
    height: 88,
    mass: 36,
    dragCoeff: 1.1,
    buoyancy: 0.95,
    maxHp: 95,
    anchorThreshold: 120,
    startsAnchored: true,
    placeable: true,
    isBuilding: false,
    colorHint: '#3b7a3d',
  },
  car: {
    kind: 'car',
    label: 'Mobil',
    shortLabel: 'Mobil',
    category: 'kendaraan',
    width: 48,
    height: 22,
    mass: 16,
    dragCoeff: 1.15,
    buoyancy: 1.25,
    maxHp: 85,
    anchorThreshold: 0,
    startsAnchored: false,
    placeable: true,
    isBuilding: false,
    colorHint: '#e63946',
  },
  truck: {
    kind: 'truck',
    label: 'Truk',
    shortLabel: 'Truk',
    category: 'kendaraan',
    width: 74,
    height: 34,
    mass: 34,
    dragCoeff: 1.35,
    buoyancy: 0.92,
    maxHp: 130,
    anchorThreshold: 0,
    startsAnchored: false,
    placeable: true,
    isBuilding: false,
    colorHint: '#f4a261',
  },
  motorcycle: {
    kind: 'motorcycle',
    label: 'Sepeda Motor',
    shortLabel: 'Motor',
    category: 'kendaraan',
    width: 26,
    height: 17,
    mass: 6,
    dragCoeff: 0.95,
    buoyancy: 0.85,
    maxHp: 45,
    anchorThreshold: 0,
    startsAnchored: false,
    placeable: false,
    isBuilding: false,
    colorHint: '#3b82f6',
  },
  boat: {
    kind: 'boat',
    label: 'Perahu',
    shortLabel: 'Perahu',
    category: 'kendaraan',
    width: 76,
    height: 28,
    mass: 15,
    dragCoeff: 0.85,
    buoyancy: 2.35,
    maxHp: 90,
    anchorThreshold: 0,
    startsAnchored: false,
    placeable: true,
    isBuilding: false,
    colorHint: '#f8fafc',
    waterUnit: true,
  },
  bridge: {
    kind: 'bridge',
    label: 'Jembatan',
    shortLabel: 'Jembatan',
    category: 'infrastruktur',
    width: 196,
    height: 36,
    mass: 190,
    dragCoeff: 1.2,
    buoyancy: 0.25,
    maxHp: 210,
    anchorThreshold: 360,
    startsAnchored: true,
    placeable: true,
    isBuilding: true,
    colorHint: '#94a3b8',
  },
  tower: {
    kind: 'tower',
    label: 'Menara',
    shortLabel: 'Menara',
    category: 'infrastruktur',
    width: 44,
    height: 138,
    mass: 115,
    dragCoeff: 0.85,
    buoyancy: 0.12,
    maxHp: 195,
    anchorThreshold: 300,
    startsAnchored: true,
    placeable: true,
    isBuilding: true,
    colorHint: '#e2e8f0',
  },
  seawall: {
    kind: 'seawall',
    label: 'Tembok Pelindung',
    shortLabel: 'Tembok',
    category: 'infrastruktur',
    width: 30,
    height: 58,
    mass: 260,
    dragCoeff: 1.6,
    buoyancy: 0.05,
    maxHp: 460,
    anchorThreshold: 680,
    startsAnchored: true,
    placeable: true,
    isBuilding: false,
    colorHint: '#cbd5e1',
  },
  utility_pole: {
    kind: 'utility_pole',
    label: 'Tiang Listrik',
    shortLabel: 'Tiang',
    category: 'infrastruktur',
    width: 16,
    height: 82,
    mass: 15,
    dragCoeff: 0.72,
    buoyancy: 0.4,
    maxHp: 65,
    anchorThreshold: 88,
    startsAnchored: true,
    placeable: false,
    isBuilding: false,
    colorHint: '#7c6a58',
  },
};

export const PLACEABLE_KINDS: EntityKind[] = (Object.keys(ENTITY_BLUEPRINTS) as EntityKind[]).filter(
  (k) => ENTITY_BLUEPRINTS[k].placeable
);

export const PHASE_LABELS: Record<TsunamiPhase, string> = {
  idle: 'Siaga',
  drawback: 'Air Surut Awal',
  approaching: 'Gelombang Mendekat',
  impact: 'Benturan Pesisir',
  flooding: 'Genangan Daratan',
  receding: 'Air Mulai Surut',
  calm: 'Pasca-Tsunami',
};
