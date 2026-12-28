export type GamePhase =
  | 'title'
  | 'playing'
  | 'paused'
  | 'splashed'
  | 'victory';

export type MedalType = 'gold' | 'silver' | 'bronze' | 'none';

export type CameraMode = 'normal' | 'close' | 'high';

export type ObstacleKind =
  | 'start'
  | 'jump_pad'
  | 'swinging_bar'
  | 'balance_bridge'
  | 'rotating_beam'
  | 'moving_platform'
  | 'climbing_wall'
  | 'giant_hammer'
  | 'checkpoint'
  | 'final_jump'
  | 'finish';

export interface PlatformDef {
  id: string;
  kind: ObstacleKind;
  label?: string;
  x: number;
  y: number; // top surface Y
  z: number; // center Z
  width: number;
  height: number; // slab thickness downward from y
  depth: number;
  color: string;
  accentColor?: string;
  // Moving platform config
  moveAxis?: 'x' | 'z';
  moveAmp?: number;
  moveSpeed?: number;
  movePhase?: number;
  // Checkpoint index (1, 2, ...)
  checkpointIndex?: number;
  // Optional launch pad boost for final jump
  boostSpeed?: number;
  boostUp?: number;
  // Visual shape
  shape?: 'box' | 'hex' | 'cyl';
}

export interface RotatingBeamDef {
  id: string;
  x: number;
  y: number; // height of beam center
  z: number;
  armLength: number; // full radius of each arm from hub
  arms: number; // 1 or 2 or 4
  speed: number; // radians/sec (negative reverses)
  phase: number;
  color: string;
  radius: number;
}

export interface SwingingBarDef {
  id: string;
  x: number;
  pivotY: number;
  z: number;
  ropeLength: number;
  barWidth: number;
  axis: 'z' | 'x'; // 'z' swings forward/back toward finish, 'x' swings sideways
  maxAngle: number; // radians
  speed: number;
  phase: number;
  color: string;
}

export interface GiantHammerDef {
  id: string;
  x: number;
  pivotY: number;
  z: number;
  armLength: number;
  headWidth: number;
  headHeight: number;
  headDepth: number;
  maxAngle: number;
  speed: number;
  phase: number;
  color: string;
}

export interface ClimbingWallDef {
  id: string;
  x: number;
  baseY: number;
  topY: number;
  z: number; // front face Z (player approaches from +Z toward -Z)
  width: number;
  thickness: number;
  color: string;
}

export interface LevelDef {
  id: number;
  name: string;
  subtitle: string;
  difficulty: 'Mudah' | 'Menengah' | 'Ekstrem';
  skyTop: string;
  skyHorizon: string;
  waterColor: string;
  waterDeepColor: string;
  fogColor: string;
  goldTime: number;
  silverTime: number;
  bronzeTime: number;
  finishZ: number;
  platforms: PlatformDef[];
  rotatingBeams: RotatingBeamDef[];
  swingingBars: SwingingBarDef[];
  giantHammers: GiantHammerDef[];
  climbingWalls: ClimbingWallDef[];
}

export interface LevelProgress {
  unlocked: boolean;
  bestTime: number | null;
  medal: MedalType;
  completedCount: number;
}

export interface GameSettings {
  sfxEnabled: boolean;
  musicEnabled: boolean;
  sfxVolume: number; // 0..1
  musicVolume: number; // 0..1
  cameraMode: CameraMode;
  sensitivity: number; // 0.6..1.6
}

export interface SaveData {
  levels: Record<number, LevelProgress>;
  settings: GameSettings;
}

export interface HudSnapshot {
  phase: GamePhase;
  levelId: number;
  elapsed: number;
  progress: number; // 0..1
  checkpointIndex: number;
  totalCheckpoints: number;
  canGrabHint: 'none' | 'bar' | 'wall';
  isGrabbing: boolean;
  isSprinting: boolean;
  lastObstacleLabel: string;
  bannerText: string;
  bannerId: number;
  medal: MedalType;
  bestTime: number | null;
  isNewRecord: boolean;
  falls: number;
  nextLevelUnlocked: boolean;
  hasNextLevel: boolean;
  speed: number;
}

export interface InputState {
  moveX: number; // -1..1 (right positive)
  moveY: number; // -1..1 (forward positive)
  sprint: boolean;
  grab: boolean;
  jumpHeld: boolean;
  jumpJustPressed: boolean;
  jumpJustReleased: boolean;
}

export interface RuntimePlatformState {
  def: PlatformDef;
  x: number;
  y: number;
  z: number;
  dx: number;
  dy: number;
  dz: number;
}

export interface RuntimeHazardState {
  id: string;
  angle: number;
  angularVel: number;
  // Computed current world center of swinging bar / hammer head
  worldX: number;
  worldY: number;
  worldZ: number;
  vx: number;
  vy: number;
  vz: number;
}

export interface PlayerSimState {
  x: number;
  y: number; // feet position
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number; // radians, 0 faces -Z
  grounded: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  standingPlatformId: string | null;
  knockbackTimer: number;
  invulnTimer: number;
  grabbingBarId: string | null;
  barCooldown: number;
  climbingWallId: string | null;
  climbStamina: number;
  animState: 'idle' | 'walk' | 'sprint' | 'jump' | 'fall' | 'grab' | 'climb' | 'splash' | 'win';
  stridePhase: number;
  squashX: number;
  squashY: number;
  canGrabHint: 'none' | 'bar' | 'wall';
  checkpointIndex: number;
  spawnX: number;
  spawnY: number;
  spawnZ: number;
  splashed: boolean;
  finished: boolean;
  falls: number;
  passedIds: Record<string, boolean>;
}
