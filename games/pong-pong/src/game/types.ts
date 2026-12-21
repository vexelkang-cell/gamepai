export type Difficulty = 'easy' | 'medium' | 'hard';
export type MatchFormat = 3 | 5;
export type PlayerSide = 'player' | 'ai';

export type ShotType =
  | 'normal'
  | 'smash'
  | 'topspin'
  | 'backspin'
  | 'sidespin_left'
  | 'sidespin_right';

export type AppScreen = 'title' | 'playing' | 'paused' | 'gameover';

export type RallyPhase =
  | 'serve_wait_player'
  | 'serve_wait_ai'
  | 'serve_toss_player'
  | 'in_play'
  | 'point_over';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface BallState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** Sidespin in rad/s equivalent: negative = left curve, positive = right curve */
  spinX: number;
  /** Topspin/Backspin: positive = topspin (dip + kick forward), negative = backspin (float + brake) */
  spinY: number;
  /** Visual rotation angles for seam rendering */
  rotX: number;
  rotY: number;
  rotZ: number;
  active: boolean;
  isServe: boolean;
  serveType: ShotType;
  lastHitter: PlayerSide | null;
  lastShotType: ShotType;
  lastShotSpeedKmh: number;
  /** Bounces on player half (z < NET_Z) since last hit */
  bouncesPlayerSide: number;
  /** Bounces on AI half (z > NET_Z) since last hit */
  bouncesAiSide: number;
  /** Whether the ball has grazed the net since last hit */
  touchedNet: boolean;
  /** Total bounces since last hit */
  bouncesSinceHit: number;
  /** Last bounce position on table for shadow ring */
  lastBounce: { x: number; z: number; time: number; side: PlayerSide } | null;
}

export interface PaddleState {
  x: number;
  y: number;
  z: number;
  targetX: number;
  targetY: number;
  vx: number;
  vy: number;
  /** Visual tilt and swing animation states */
  swingTimer: number;
  swingDuration: number;
  swingShot: ShotType;
  swingSide: 'forehand' | 'backhand';
  tiltX: number;
  tiltZ: number;
  hitFlash: number;
  /** True when pointer is actively pressed / dragging */
  pointerActive: boolean;
}

export interface SwipeSample {
  x: number;
  y: number;
  t: number;
}

export interface GestureResult {
  shotType: ShotType;
  /** Normalized horizontal intent (-1 left .. +1 right) */
  dirX: number;
  /** Normalized vertical intent (-1 up .. +1 down on screen) */
  dirY: number;
  /** Swipe speed in CSS px/sec */
  speed: number;
  /** Total path length in CSS px */
  length: number;
  /** Duration in ms */
  durationMs: number;
  /** Angle in radians (screen space: -PI/2 is straight up) */
  angleRad: number;
  /** True if this was a deliberate swipe stroke rather than gentle placement */
  isSwipe: boolean;
  /** Ratio of straight displacement to path length (1 = direct punch, < 0.92 = curved/brushed) */
  straightness: number;
}

export interface MatchScore {
  playerPoints: number;
  aiPoints: number;
  playerGames: number;
  aiGames: number;
  bestOf: MatchFormat;
  gamesToWin: number;
  server: PlayerSide;
  /** Who served first in the current game */
  gameFirstServer: PlayerSide;
  rallyCount: number;
  maxRally: number;
  smashesHit: number;
  spinsHit: number;
  lastPointWinner: PlayerSide | null;
  lastPointReason: string;
  matchWinner: PlayerSide | null;
  isDeuce: boolean;
  isMatchPoint: boolean;
  isGamePoint: boolean;
}

export interface ShotCallout {
  id: number;
  label: string;
  sublabel: string;
  shotType: ShotType;
  by: PlayerSide;
}

export interface PointBanner {
  id: number;
  winner: PlayerSide;
  title: string;
  reason: string;
}

export interface GameSnapshot {
  screen: AppScreen;
  phase: RallyPhase;
  difficulty: Difficulty;
  bestOf: MatchFormat;
  score: MatchScore;
  soundEnabled: boolean;
  showGuides: boolean;
  shotCallout: ShotCallout | null;
  pointBanner: PointBanner | null;
  aiName: string;
}

export interface CameraConfig {
  camX: number;
  camY: number;
  camZ: number;
  fovScale: number;
  centerX: number;
  centerY: number;
  /** Portrait-only vertical framing multiplier; inverse-mapped for touch input. */
  verticalScale: number;
  pitchSin: number;
  pitchCos: number;
  viewportW: number;
  viewportH: number;
}

export interface ProjectedPoint {
  x: number;
  y: number;
  scale: number;
  depth: number;
  visible: boolean;
}

/** Regulation ITTF proportions in meters */
export const TABLE_WIDTH = 1.525;
export const HALF_TABLE_WIDTH = TABLE_WIDTH / 2; // 0.7625m
export const TABLE_LENGTH = 2.74;
export const NET_Z = TABLE_LENGTH / 2; // 1.37m
export const NET_HEIGHT = 0.165; // Slightly proud of 0.1525 for readable silhouette
export const NET_OVERHANG = 0.1525;
export const BALL_RADIUS = 0.024; // Slightly enlarged visually/physically vs 0.02 for mobile legibility
export const TABLE_THICKNESS = 0.068;
export const TABLE_LEG_HEIGHT = 0.76;

/** Physics constants tuned for crisp mobile readability */
export const GRAVITY = 7.4;
export const AIR_DRAG = 0.18;
export const TABLE_RESTITUTION = 0.84;
export const MAGNUS_LATERAL = 0.088;
export const MAGNUS_VERTICAL = 0.062;
export const SPIN_DECAY_AIR = 0.25;

/** Player & AI baseline / reach coordinates */
export const PLAYER_BASE_Z = -0.14;
export const AI_BASE_Z = TABLE_LENGTH + 0.14;
export const MAX_PADDLE_X = 1.24;
export const MIN_PADDLE_Y = 0.05;
export const MAX_PADDLE_Y = 0.78;

export const AI_NAMES: Record<Difficulty, string> = {
  easy: 'Raka · Pemula',
  medium: 'Sena · Klub',
  hard: 'Kira · Pro',
};

export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  easy: 'Mudah',
  medium: 'Sedang',
  hard: 'Sulit',
};

export const SHOT_LABELS: Record<ShotType, string> = {
  normal: 'NORMAL',
  smash: 'SMASH',
  topspin: 'TOPSPIN',
  backspin: 'BACKSPIN',
  sidespin_left: 'SIDESPIN KIRI',
  sidespin_right: 'SIDESPIN KANAN',
};

export const SHOT_COLORS: Record<ShotType, string> = {
  normal: '#E2E8F0',
  smash: '#F59E0B',
  topspin: '#38BDF8',
  backspin: '#A78BFA',
  sidespin_left: '#34D399',
  sidespin_right: '#2DD4BF',
};
