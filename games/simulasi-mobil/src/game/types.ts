export type GameScreenState = 'title' | 'playing' | 'paused' | 'gameover';

export type GearMode = 'P' | 'R' | 'N' | 'D';

export type CameraMode = 'cockpit' | 'dashboard' | 'rear' | 'exterior';

export type SignalMode = 'off' | 'left' | 'right' | 'hazard';

export type LessonId =
  | 'free'
  | 'mode1_intro'
  | 'mode2_start'
  | 'mode3_turn'
  | 'mode4_reverse'
  | 'mode5_straight'
  | 'mode5_reverse'
  | 'mode5_parallel'
  | 'mode5_between'
  | 'mode5_box'
  | 'mode6_highway';

export type ButtonScale = 'small' | 'medium' | 'large';

export interface ControlInputs {
  throttle: number; // 0..1
  brake: number; // 0..1
  steerLeft: number; // 0..1
  steerRight: number; // 0..1
  handbrake: boolean;
  horn: boolean;
}

export interface VehicleState {
  x: number;
  y: number;
  z: number;
  heading: number; // radians, 0 = facing -Z (North), + = CCW (Left)
  speed: number; // m/s signed (+ forward, - reverse)
  steerAngle: number; // radians, + left, - right
  wheelRotation: number; // radians for visual spin
  rpm: number; // 800..6500
  fuel: number; // 0..100
  gear: GearMode;
  engineOn: boolean;
  handbrake: boolean;
  signal: SignalMode;
  headlights: boolean;
  braking: boolean;
  pitch: number; // radians (suspension dive/squat + hill slope)
  roll: number; // radians (cornering body roll)
  bumpOffset: number; // vertical micro-bump offset
  roadSlope: number; // radians
  lastImpactSpeed: number;
  distanceTraveled: number;
  rearDistance: number; // meters to nearest rear obstacle/car
  frontDistance: number; // meters to nearest front obstacle/car
}

export interface RectCollider {
  id: string;
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  height: number;
  kind: 'building' | 'parked_car' | 'pillar' | 'pole' | 'curb' | 'barrier' | 'tree';
}

export interface CircleCollider {
  id: string;
  x: number;
  z: number;
  radius: number;
  height: number;
  kind: 'tree' | 'island' | 'pole' | 'cone';
}

export interface ParkingBay {
  id: string;
  label: string;
  x: number;
  z: number;
  width: number; // lateral width
  length: number; // longitudinal length
  heading: number; // target orientation (0 = North/-Z)
  type: 'straight' | 'reverse' | 'parallel' | 'between' | 'box';
  requiresReverse: boolean;
}

export interface WaypointNode {
  x: number;
  z: number;
  speedLimit: number; // m/s
  stopIntersectionId?: string;
}

export type TrafficVehicleKind = 'car' | 'motorcycle' | 'truck' | 'bus';

export interface TrafficSignalState {
  id: string;
  x: number;
  z: number;
  nsPhase: 'green' | 'yellow' | 'red';
  ewPhase: 'green' | 'yellow' | 'red';
  timer: number;
}

export interface TrafficSignDef {
  id: string;
  x: number;
  z: number;
  rotY: number;
  kind: 'stop' | 'no_entry' | 'speed_40' | 'speed_60' | 'turn_left' | 'turn_right' | 'crosswalk';
}

export interface LessonObjective {
  id: string;
  label: string;
  done: boolean;
}

export interface ParkingAccuracy {
  inBay: boolean;
  positionOffsetM: number;
  angleOffsetDeg: number;
  linePenalty: number;
  score: number; // 0..100
  feedback: string;
}

export interface LessonEvaluation {
  lessonId: LessonId;
  title: string;
  passed: boolean;
  totalScore: number; // 0..100
  grade: 'A' | 'B' | 'C' | 'D';
  durationSec: number;
  collisions: number;
  breakdown: {
    signals: number;
    signs: number;
    speed: number;
    braking: number;
    safety: number;
    parking: number | null;
  };
  instructorNote: string;
  tips: string[];
}

export interface LessonProgressRecord {
  bestScore: number;
  completed: boolean;
  attempts: number;
}

export interface UserSettings {
  audioEnabled: boolean;
  buttonScale: ButtonScale;
  mirrorsVisible: boolean;
  steerSensitivity: number; // 0.7..1.4
  autoReverseCam: boolean;
}

export interface HudSnapshot {
  screen: GameScreenState;
  lessonId: LessonId;
  lessonTitle: string;
  speedKmh: number;
  rpm: number;
  fuel: number;
  gear: GearMode;
  engineOn: boolean;
  handbrake: boolean;
  signal: SignalMode;
  blinkOn: boolean;
  headlights: boolean;
  braking: boolean;
  cameraMode: CameraMode;
  speedLimitKmh: number;
  rearDistanceM: number;
  frontDistanceM: number;
  collisions: number;
  elapsedSec: number;
  objectives: LessonObjective[];
  instructorMessage: string;
  instructorTone: 'info' | 'good' | 'warn' | 'alert';
  parkingPreview: ParkingAccuracy | null;
  targetDistanceM: number | null;
  targetDirectionDeg: number | null; // relative to car forward, + left, - right
  redLightAhead: boolean;
  evaluation: LessonEvaluation | null;
}

export interface LessonDefinition {
  id: LessonId;
  code: string;
  title: string;
  shortTitle: string;
  description: string;
  spawn: { x: number; z: number; heading: number; engineOn: boolean; gear: GearMode; handbrake: boolean };
  speedLimitKmh: number;
  parkingBayId?: string;
  checkpoints?: Array<{ x: number; z: number; radius: number; label: string; requireSignal?: 'left' | 'right' }>;
  durationGoalSec?: number;
}
