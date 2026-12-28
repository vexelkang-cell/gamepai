export type PartCategory = 'struktur' | 'mesin' | 'stabilitas' | 'muatan';

export type PartKind =
  | 'nosecone'
  | 'tank'
  | 'adapter'
  | 'interstage'
  | 'decoupler'
  | 'engine'
  | 'fin'
  | 'control'
  | 'gear'
  | 'parachute'
  | 'booster'
  | 'payload';

export type RocketDiameter = 'small' | 'medium' | 'large';

export interface PartDefinition {
  id: string;
  name: string;
  shortName: string;
  category: PartCategory;
  kind: PartKind;
  diameter: RocketDiameter;
  topDiameter?: RocketDiameter;
  bottomDiameter?: RocketDiameter;
  height: number; // meters (visual & physical height)
  dryMass: number; // kg
  fuelMass: number; // kg
  thrustSea?: number; // kN
  thrustVac?: number; // kN
  burnRate?: number; // kg/s at 100% throttle
  dragFactor: number; // aerodynamic contribution
  stabilityScore: number; // positive stabilizes, negative destabilizes
  torque?: number; // rad/s² pitch authority
  rcsTorque?: number; // vacuum attitude torque
  isRadial?: boolean; // attached to a host tank/engine instead of adding stack height
  isDecorative?: boolean;
  isSatellite?: boolean;
  isCapsule?: boolean;
  hasParachute?: boolean;
  hasGear?: boolean;
  unlockMissionId?: string; // optional reward label (never locks sandbox basics)
  description: string;
}

export interface RocketPartInstance {
  uid: string;
  partId: string;
}

export interface RocketDesign {
  id: string;
  name: string;
  updatedAt: number;
  primaryColor: string;
  accentColor: string;
  /** Ordered bottom-to-top for stack parts; radial parts attach automatically to valid zones */
  parts: RocketPartInstance[];
}

export interface StageStats {
  stageNumber: number; // 1 = bottom booster stage
  label: string;
  partUids: string[];
  engineUids: string[];
  dryMass: number; // kg (this stage + upper stages remain)
  stageDryMass: number; // kg (only this stage)
  fuelMass: number; // kg (this stage)
  thrustSea: number; // kN
  thrustVac: number; // kN
  burnRate: number; // kg/s
  twrSea: number;
  deltaV: number; // m/s estimate
  burnTime: number; // s
  hasGimbal: boolean;
  hasBooster: boolean;
}

export type StabilityRating = 'Buruk' | 'Cukup' | 'Baik' | 'Sangat Baik';

export interface RocketStats {
  totalMass: number; // kg
  dryMass: number; // kg
  fuelMass: number; // kg
  height: number; // m
  maxDiameter: number; // m
  liftoffThrustSea: number; // kN
  liftoffThrustVac: number; // kN
  liftoffBurnRate: number; // kg/s
  twr: number;
  maxAccel: number; // m/s² at liftoff (net upward if > 0)
  stageCount: number;
  stages: StageStats[];
  comY: number; // center of mass from bottom (m)
  copY: number; // center of aerodynamic pressure (m)
  stabilityMargin: number; // (comY - copY) / maxDiameter
  dragCoefficient: number;
  hasNoseCone: boolean;
  hasEngine: boolean;
  hasFins: boolean;
  hasGimbal: boolean;
  hasRcs: boolean;
  hasParachute: boolean;
  hasGear: boolean;
  hasSatellite: boolean;
  hasCapsule: boolean;
  totalDeltaV: number; // m/s
  rating: StabilityRating;
  issues: string[];
  strengths: string[];
}

export type CameraMode = 'chase' | 'side' | 'launch' | 'cockpit' | 'free' | 'earth';

export type GraphicsQuality = 'rendah' | 'sedang' | 'tinggi';

export interface GameSettings {
  graphics: GraphicsQuality;
  soundEnabled: boolean;
  volume: number; // 0..1
  controlSensitivity: number; // 0.5..2.0
  defaultCamera: CameraMode;
}

export type GameScreen = 'title' | 'builder' | 'flight' | 'paused' | 'result';

export type OrbitStatus =
  | 'Di Landasan'
  | 'Mendaki'
  | 'Menurun'
  | 'Suborbital'
  | 'Orbit Rendah'
  | 'Orbit Stabil'
  | 'Lintasan Bulan'
  | 'Mendarat'
  | 'Jatuh';

export interface SeparatedStageState {
  id: string;
  stageNumber: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  angVel: number;
  partUids: string[];
  age: number;
}

export interface FlightState {
  time: number;
  // Position in 2D orbital plane relative to Earth center (m); launchpad at (0, R_E)
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number; // radians; 0 = straight up from launchpad, positive = tilted east/right
  angVel: number; // rad/s
  throttle: number; // 0..1
  engineOn: boolean;
  currentStageIndex: number; // 0 = bottom active stage
  stageFuel: number[]; // remaining fuel per stage (kg)
  stageDryMass: number[]; // dry mass per stage (kg)
  maxStageFuel: number[];
  separatedStages: SeparatedStageState[];
  parachuteDeployed: boolean;
  hasLaunched: boolean;
  hasSeparatedStage: boolean;
  crashed: boolean;
  landed: boolean;
  maxAltitude: number;
  maxSpeed: number;
  maxAccel: number;
  minMoonDist: number;
  reachedOrbit: boolean;
  reachedSpace: boolean;
  // Derived telemetry updated every physics step
  altitude: number; // m above Earth surface
  speed: number; // m/s
  verticalSpeed: number; // m/s
  horizontalSpeed: number; // m/s
  accel: number; // m/s²
  mass: number; // kg
  fuelRatio: number; // 0..1 total remaining across active + upper stages
  activeFuelRatio: number; // 0..1 active stage remaining
  thrustNow: number; // kN
  atmoDensity: number; // 0..1 normalized sea-level ratio
  dragForce: number; // kN
  tiltDeg: number; // angle relative to local zenith (degrees)
  stabilityWarning: boolean;
  lowFuelWarning: boolean;
  insufficientThrust: boolean;
  orbitStatus: OrbitStatus;
  apoapsis: number; // m above surface
  periapsis: number; // m above surface
  moonDistance: number; // m to Moon center
  failReason: string | null;
  gimbalInput: number; // -1..1 for visual engine nozzle swivel
  rcsActive: boolean;
  /** Latest active warning banner message */
  statusMessage: string;
}

export interface FlightInput {
  steer: number; // -1 left (counter-clockwise / west), +1 right (clockwise / east)
  throttleDelta: number; // -1..+1 continuous rate
  stageTriggered: boolean;
  igniteToggle: boolean;
  parachuteToggle: boolean;
}

export interface TrajectoryPoint {
  x: number;
  y: number;
}

export interface MissionDef {
  id: string;
  order: number;
  title: string;
  description: string;
  rewardText: string;
  rewardColor?: { name: string; primary: string; accent: string };
}

export interface ColorTheme {
  id: string;
  name: string;
  primary: string;
  accent: string;
  unlockMissionId?: string;
}
