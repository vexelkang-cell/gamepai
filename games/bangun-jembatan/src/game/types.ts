export type MaterialId =
  | 'road'
  | 'steel_short'
  | 'steel_med'
  | 'steel_long'
  | 'cable'
  | 'pillar';

export type VehicleId =
  | 'bicycle'
  | 'motorcycle'
  | 'car_small'
  | 'car_large'
  | 'truck'
  | 'truck_heavy';

export type VisualMode = 'normal' | 'stress' | 'deform' | 'damage';

export type TerrainTheme = 'river' | 'canyon' | 'valley';

export type BuildTool = MaterialId | 'move' | 'erase';

export type AppScreen = 'title' | 'playing' | 'paused' | 'result';

export type SimPhase = 'build' | 'running' | 'paused' | 'success' | 'failed';

export interface MaterialSpec {
  id: MaterialId;
  name: string;
  shortName: string;
  description: string;
  cost: number;
  baseLengthUnits: number;
  minLengthPx: number;
  maxLengthPx: number;
  massPerUnit: number;
  /** Axial stiffness factor in PBD relaxation (0..1) */
  stiffness: number;
  /** Max tensile force before snapping */
  tensionLimit: number;
  /** Max compressive force before buckling/snapping (0 for tension-only cables) */
  compressionLimit: number;
  /** True for tension-only elements (cables) */
  tensionOnly: boolean;
  /** True for drivable road deck surfaces */
  isRoad: boolean;
  /** Thickness in world pixels for rendering */
  thickness: number;
  color: string;
  accentColor: string;
}

export interface VehicleSpec {
  id: VehicleId;
  name: string;
  massKg: number;
  /** Downward weight force distributed onto road nodes in physics units */
  physicsWeight: number;
  /** Forward driving speed (world px/sec) */
  speed: number;
  wheelCount: number;
  /** Local X offsets of wheels from chassis center (world px) */
  wheelOffsets: number[];
  wheelRadius: number;
  bodyWidth: number;
  bodyHeight: number;
  suspensionRest: number;
  primaryColor: string;
  secondaryColor: string;
  loadLabel: string;
}

export interface NodeData {
  id: number;
  x: number;
  y: number;
  fixed: boolean;
  anchorKind?: 'deck' | 'cliff' | 'pier' | 'tower';
}

export interface BeamData {
  id: number;
  a: number;
  b: number;
  material: MaterialId;
}

export interface Blueprint {
  nodes: NodeData[];
  beams: BeamData[];
}

export interface GuideSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  material: MaterialId;
}

export interface LevelDef {
  id: number;
  title: string;
  subtitle: string;
  spanUnits: number;
  theme: TerrainTheme;
  floorY: number;
  leftCliffDrop: number;
  rightCliffOffsetY: number;
  vehicle: VehicleId;
  /** Optional extra vehicles for multi-vehicle endurance challenges */
  vehicleCount?: number;
  budget: number;
  /** Star thresholds based on material cost ratio (cost / budget) */
  twoStarBudget: number;
  threeStarBudget: number;
  inventory: Record<MaterialId, number>;
  /** Extra fixed anchors beyond the standard left/right deck edges */
  extraAnchors: Array<{
    unitX: number;
    unitY: number;
    kind: 'cliff' | 'pier' | 'tower';
  }>;
  /** Optional starter beams already placed (user can keep or erase) */
  starterBeams?: Array<{
    ax: number;
    ay: number;
    bx: number;
    by: number;
    material: MaterialId;
  }>;
  /** Optional dashed blueprint guide to help onboard mechanics */
  guide?: GuideSegment[];
}

export interface SimNode {
  id: number;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  restX: number;
  restY: number;
  fixed: boolean;
  anchorKind?: 'deck' | 'cliff' | 'pier' | 'tower';
  mass: number;
  invMass: number;
  loadForce: number;
  peakStress: number;
  damageFlash: number;
}

export interface SimBeam {
  id: number;
  a: number;
  b: number;
  material: MaterialId;
  restLength: number;
  /** Current signed axial force: positive = tension, negative = compression */
  force: number;
  /** Normalized stress 0..1+ (1.0 = failure threshold) */
  stress: number;
  /** Highest stress experienced during the run */
  peakStress: number;
  /** Current elastic strain ratio */
  strain: number;
  /** Visual bow/buckle deflection signed amplitude in world px */
  bend: number;
  broken: boolean;
  brokenTimer: number;
  /** Detached endpoint positions when broken */
  brokenAx: number;
  brokenAy: number;
  brokenBx: number;
  brokenBy: number;
  brokenAvx: number;
  brokenAvy: number;
  brokenBvx: number;
  brokenBvy: number;
  brokenAngle: number;
  brokenSpin: number;
}

export interface SimWheel {
  localX: number;
  radius: number;
  x: number;
  y: number;
  compression: number;
  grounded: boolean;
  angle: number;
  contactBeamId: number | null;
}

export interface SimVehicle {
  specId: VehicleId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  angVel: number;
  wheels: SimWheel[];
  finished: boolean;
  fell: boolean;
  splashed: boolean;
  distanceRatio: number;
  delayTimer: number;
  active: boolean;
}

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  kind: 'spark' | 'dust' | 'splash' | 'debris';
}

export interface SimState {
  nodes: SimNode[];
  beams: SimBeam[];
  vehicles: SimVehicle[];
  elapsed: number;
  damagePercent: number;
  brokenCount: number;
  totalBeams: number;
  maxLoadKg: number;
  peakStressGlobal: number;
  shakeTrauma: number;
  hitstopTimer: number;
  outcome: 'none' | 'success' | 'failed';
  failReason: string;
  outcomeDelay: number;
}

export interface LevelProgress {
  unlocked: boolean;
  stars: number;
  bestCost: number | null;
  bestMaxLoadKg: number;
  bestDamagePercent: number;
  completed: boolean;
}

export interface TestResultSnapshot {
  outcome: 'success' | 'failed';
  levelId: number;
  stars: number;
  damagePercent: number;
  brokenCount: number;
  totalBeams: number;
  maxLoadKg: number;
  materialCost: number;
  materialCount: number;
  budget: number;
  failReason: string;
  peakStressPercent: number;
}

export interface UndoEntry {
  nodes: NodeData[];
  beams: BeamData[];
}
