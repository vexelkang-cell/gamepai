import {
  AI_BASE_Z,
  AI_NAMES,
  AppScreen,
  CameraConfig,
  Difficulty,
  GameSnapshot,
  HALF_TABLE_WIDTH,
  MAX_PADDLE_X,
  MAX_PADDLE_Y,
  MIN_PADDLE_Y,
  MatchFormat,
  MatchScore,
  NET_Z,
  PLAYER_BASE_Z,
  PaddleState,
  PlayerSide,
  PointBanner,
  RallyPhase,
  SHOT_COLORS,
  SHOT_LABELS,
  ShotCallout,
  ShotType,
  SwipeSample,
  TABLE_LENGTH,
} from './types';
import {
  buildCameraConfig,
  createInitialBall,
  project3D,
  screenToWorldPlane,
  stepBallPhysics,
} from './physics';
import { analyzeGesture, computePlayerShotLaunch } from './gesture';
import {
  awardPoint,
  createInitialMatchScore,
} from './scoring';
import {
  chooseAiReturnShot,
  chooseAiServe,
  createAiBrain,
  updateAiMovement,
} from './ai';
import { PingPongAudio } from './audio';
import { PingPongRenderer } from './renderer';

function createPaddle(z: number): PaddleState {
  return {
    x: 0,
    y: 0.24,
    z,
    targetX: 0,
    targetY: 0.24,
    vx: 0,
    vy: 0,
    swingTimer: 0,
    swingDuration: 0.22,
    swingShot: 'normal',
    swingSide: 'forehand',
    tiltX: 0,
    tiltZ: 0,
    hitFlash: 0,
    pointerActive: false,
  };
}

export class VexelPingPongEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly renderer = new PingPongRenderer();
  private readonly audio = new PingPongAudio();
  private readonly onSnapshot: (snap: GameSnapshot) => void;

  private cam: CameraConfig;
  private resizeObserver: ResizeObserver | null = null;
  private rafId: number | null = null;
  private lastFrameTime = 0;
  private elapsedTime = 0;
  private physicsAccumulator = 0;

  private screen: AppScreen = 'title';
  private phase: RallyPhase = 'serve_wait_player';
  private difficulty: Difficulty = 'medium';
  private bestOf: MatchFormat = 3;
  private showGuides = true;

  private ball = createInitialBall();
  private playerPaddle = createPaddle(PLAYER_BASE_Z);
  private aiPaddle = createPaddle(AI_BASE_Z);
  private aiBrain = createAiBrain();
  private score: MatchScore = createInitialMatchScore(3);

  private hitSeq = 0;
  private playerHitCooldown = 0;
  private aiHitCooldown = 0;
  private phaseTimer = 0;
  private hitstopTimer = 0;
  private trauma = 0;
  private netShake = 0;
  private shakeX = 0;
  private shakeY = 0;

  private calloutId = 0;
  private shotCallout: ShotCallout | null = null;
  private calloutTimer = 0;
  private bannerId = 0;
  private pointBanner: PointBanner | null = null;

  // Pointer & swipe tracking
  private activePointerId: number | null = null;
  private swipeSamples: SwipeSample[] = [];
  private swipeStartPos: { x: number; y: number; t: number } | null = null;
  private ribbonFadeTimer = 0;
  private serveBallX = 0.08;
  private demoServeCooldown = 0.25;
  private playerTargetZ = PLAYER_BASE_Z;
  private lastPointerScreen: { x: number; y: number } | null = null;

  // Keyboard fallback movement for desktop convenience
  private keysHeld = new Set<string>();

  constructor(canvas: HTMLCanvasElement, onSnapshot: (snap: GameSnapshot) => void) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not acquire 2D canvas context');
    }
    this.ctx = context;
    this.onSnapshot = onSnapshot;
    this.cam = buildCameraConfig(window.innerWidth, window.innerHeight);

    this.resizeCanvas();
    this.bindEvents();
    this.setupTitleDemo();
    this.emitSnapshot();
  }

  public start(): void {
    if (this.rafId !== null) return;
    this.lastFrameTime = performance.now();
    const tick = (now: number) => {
      const rawDt = (now - this.lastFrameTime) / 1000;
      this.lastFrameTime = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
      this.update(dt);
      this.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.unbindEvents();
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
  }

  public startNewMatch(
    difficulty?: Difficulty,
    bestOf?: MatchFormat,
    fromUserGesture = true
  ): void {
    if (fromUserGesture) {
      this.audio.unlock();
      this.audio.playUiTap();
    }
    if (difficulty) this.difficulty = difficulty;
    if (bestOf) this.bestOf = bestOf;

    this.screen = 'playing';
    this.score = createInitialMatchScore(this.bestOf);
    this.renderer.clearEffects();
    this.shotCallout = null;
    this.pointBanner = null;
    this.trauma = 0;
    this.hitstopTimer = 0;
    this.netShake = 0;
    this.keysHeld.clear();
    this.clearPointer();

    this.playerPaddle = createPaddle(PLAYER_BASE_Z);
    this.aiPaddle = createPaddle(AI_BASE_Z);
    this.aiBrain = createAiBrain();

    this.prepareNextPoint();
    this.emitSnapshot();
  }

  public pause(): void {
    if (this.screen !== 'playing') return;
    this.audio.playUiTap();
    this.screen = 'paused';
    this.clearPointer();
    this.keysHeld.clear();
    this.emitSnapshot();
  }

  public resume(): void {
    if (this.screen !== 'paused') return;
    this.audio.unlock();
    this.audio.playUiTap();
    this.screen = 'playing';
    this.lastFrameTime = performance.now();
    this.emitSnapshot();
  }

  public returnToTitle(): void {
    this.audio.playUiTap();
    this.screen = 'title';
    this.clearPointer();
    this.keysHeld.clear();
    this.shotCallout = null;
    this.pointBanner = null;
    this.setupTitleDemo();
    this.emitSnapshot();
  }

  public setDifficulty(difficulty: Difficulty): void {
    this.difficulty = difficulty;
    this.audio.unlock();
    this.audio.playUiTap();
    this.emitSnapshot();
  }

  public setBestOf(bestOf: MatchFormat): void {
    this.bestOf = bestOf;
    this.audio.unlock();
    this.audio.playUiTap();
    if (this.screen === 'playing' || this.screen === 'paused') {
      this.score = {
        ...this.score,
        bestOf,
        gamesToWin: bestOf === 5 ? 3 : 2,
      };
    }
    this.emitSnapshot();
  }

  public toggleSound(): void {
    this.audio.unlock();
    const next = !this.audio.isEnabled();
    this.audio.setEnabled(next);
    if (next) this.audio.playUiTap();
    this.emitSnapshot();
  }

  public setShowGuides(show: boolean): void {
    this.showGuides = show;
    this.emitSnapshot();
  }

  public triggerQuickServe(): void {
    if (this.screen !== 'playing' || this.phase !== 'serve_wait_player') return;
    this.audio.unlock();
    this.executePlayerServe({
      shotType: 'normal',
      dirX: 0,
      dirY: -1,
      speed: 480,
      length: 90,
      durationMs: 140,
      angleRad: -Math.PI / 2,
      isSwipe: true,
      straightness: 0.96,
    });
  }

  private setupTitleDemo(): void {
    this.ball = createInitialBall();
    this.playerPaddle = createPaddle(PLAYER_BASE_Z);
    this.aiPaddle = createPaddle(AI_BASE_Z);
    this.aiBrain = createAiBrain();
    this.renderer.clearEffects();
    this.ball.x = -0.18;
    this.ball.y = 0.34;
    this.ball.z = 0.25;
    this.ball.vx = 0.4;
    this.ball.vy = 2.0;
    this.ball.vz = 3.8;
    this.ball.spinY = 4.5;
    this.ball.active = true;
    this.ball.lastHitter = 'player';
    this.ball.lastShotType = 'topspin';
    this.demoServeCooldown = 0;
  }

  private prepareNextPoint(): void {
    this.ball = createInitialBall();
    this.renderer.clearEffects();
    this.aiBrain = createAiBrain();
    this.playerHitCooldown = 0;
    this.aiHitCooldown = 0;
    this.swipeSamples = [];
    this.serveBallX = Math.max(-0.42, Math.min(0.42, this.playerPaddle.x * 0.6));

    if (this.score.server === 'player') {
      this.phase = 'serve_wait_player';
      this.ball.x = this.serveBallX;
      this.ball.y = 0.28;
      this.ball.z = 0.08;
      this.ball.active = false;
      this.ball.isServe = true;
      this.phaseTimer = 0;
    } else {
      this.phase = 'serve_wait_ai';
      this.ball.x = 0;
      this.ball.y = 0.28;
      this.ball.z = TABLE_LENGTH - 0.1;
      this.ball.active = false;
      this.ball.isServe = true;
      this.phaseTimer = 0.92;
    }
  }

  private update(dt: number): void {
    this.elapsedTime += dt;

    // Decay visual effects even during pause/hitstop
    this.netShake = Math.max(0, this.netShake - dt * 2.8);
    this.trauma = Math.max(0, this.trauma - dt * 2.6);
    const shakeMag = this.trauma * this.trauma * 12;
    this.shakeX = (Math.random() * 2 - 1) * shakeMag;
    this.shakeY = (Math.random() * 2 - 1) * shakeMag;

    if (this.ribbonFadeTimer > 0) {
      this.ribbonFadeTimer = Math.max(0, this.ribbonFadeTimer - dt);
    }

    if (this.calloutTimer > 0) {
      this.calloutTimer -= dt;
      if (this.calloutTimer <= 0 && this.shotCallout) {
        this.shotCallout = null;
        this.emitSnapshot();
      }
    }

    this.playerPaddle.hitFlash = Math.max(0, this.playerPaddle.hitFlash - dt * 4.5);
    this.aiPaddle.hitFlash = Math.max(0, this.aiPaddle.hitFlash - dt * 4.5);
    if (this.playerPaddle.swingTimer > 0) {
      this.playerPaddle.swingTimer = Math.max(0, this.playerPaddle.swingTimer - dt);
    }
    if (this.aiPaddle.swingTimer > 0) {
      this.aiPaddle.swingTimer = Math.max(0, this.aiPaddle.swingTimer - dt);
    }

    if (this.screen === 'paused') {
      return;
    }

    this.renderer.updateEffects(dt);

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    // Live ambient attract-mode rally on Title screen
    if (this.screen === 'title') {
      this.updateTitleDemo(dt);
      return;
    }

    if (this.screen !== 'playing') {
      return;
    }

    this.playerHitCooldown = Math.max(0, this.playerHitCooldown - dt);
    this.aiHitCooldown = Math.max(0, this.aiHitCooldown - dt);

    // Optional keyboard paddle nudge for desktop comfort
    this.applyKeyboardControl(dt);

    // Smoothly interpolate player paddle toward targetX/Y/Z so player can reach short balls near the net!
    const lerpRate = this.playerPaddle.pointerActive ? 32 : 16;
    const prevPX = this.playerPaddle.x;
    const prevPY = this.playerPaddle.y;
    // Gently pull Z back toward baseline when ball is away or no pointer is reaching forward
    const desiredZ =
      this.phase === 'in_play' && this.ball.active && this.ball.lastHitter === 'ai' && this.ball.z < NET_Z
        ? Math.max(PLAYER_BASE_Z, Math.min(NET_Z - 0.18, this.playerTargetZ))
        : PLAYER_BASE_Z;
    this.playerPaddle.x += (this.playerPaddle.targetX - this.playerPaddle.x) * Math.min(1, lerpRate * dt);
    this.playerPaddle.y += (this.playerPaddle.targetY - this.playerPaddle.y) * Math.min(1, lerpRate * dt);
    this.playerPaddle.z += (desiredZ - this.playerPaddle.z) * Math.min(1, (this.playerPaddle.pointerActive ? 18 : 10) * dt);
    this.playerPaddle.vx = (this.playerPaddle.x - prevPX) / dt;
    this.playerPaddle.vy = (this.playerPaddle.y - prevPY) / dt;

    // Position AI paddle
    updateAiMovement(
      this.aiBrain,
      this.aiPaddle,
      this.ball,
      this.difficulty,
      this.hitSeq,
      this.elapsedTime,
      dt
    );

    if (this.phase === 'serve_wait_player') {
      // Hold ball right beside the player's racket face ready to serve
      const bob = Math.sin(this.elapsedTime * 4.2) * 0.01;
      this.ball.x = this.serveBallX;
      this.ball.y = 0.27 + bob;
      this.ball.z = 0.06;
      if (!this.playerPaddle.pointerActive) {
        this.playerPaddle.targetX = this.serveBallX;
        this.playerPaddle.targetY = 0.25;
      }
      return;
    }

    if (this.phase === 'serve_wait_ai') {
      this.phaseTimer -= dt;
      const aiServePosX = Math.sin(this.elapsedTime * 2) * 0.14;
      this.aiPaddle.targetX = aiServePosX;
      this.ball.x = aiServePosX;
      this.ball.y = 0.28 + Math.sin(this.elapsedTime * 5) * 0.01;
      this.ball.z = TABLE_LENGTH - 0.08;

      if (this.phaseTimer <= 0) {
        const aiServe = chooseAiServe(this.difficulty);
        this.ball.x = aiServe.x;
        this.ball.y = aiServe.y;
        this.ball.z = aiServe.z;
        this.ball.vx = aiServe.decision.vx;
        this.ball.vy = aiServe.decision.vy;
        this.ball.vz = aiServe.decision.vz;
        this.ball.spinX = aiServe.decision.spinX;
        this.ball.spinY = aiServe.decision.spinY;
        this.ball.active = true;
        this.ball.isServe = true;
        this.ball.lastHitter = 'ai';
        this.ball.lastShotType = aiServe.decision.shotType;
        this.ball.lastShotSpeedKmh = aiServe.decision.speedKmh;
        this.ball.bouncesPlayerSide = 0;
        this.ball.bouncesAiSide = 0;
        this.ball.bouncesSinceHit = 0;
        this.ball.touchedNet = false;

        this.aiPaddle.x = aiServe.x;
        this.aiPaddle.y = aiServe.y;
        this.aiPaddle.z = aiServe.z + 0.028;
        this.triggerPaddleSwing(this.aiPaddle, aiServe.decision.shotType);
        this.audio.playPaddleHit(aiServe.decision.shotType, false);
        this.renderer.spawnImpactBurst(aiServe.x, aiServe.y, aiServe.z, '#E2E8F0', 7, 0.7);
        this.showCallout(aiServe.decision.shotType, aiServe.decision.speedKmh, 'ai', true);
        this.phase = 'in_play';
        this.hitSeq += 1;
        this.aiHitCooldown = 0.25;
        this.emitSnapshot();
      }
      return;
    }

    if (this.phase === 'point_over') {
      this.phaseTimer -= dt;
      // Keep ball coasting naturally briefly after point ends
      this.stepPhysicsSubsteps(dt * 0.65, true);
      if (this.phaseTimer <= 0) {
        if (this.score.matchWinner) {
          this.screen = 'gameover';
          this.pointBanner = null;
          this.emitSnapshot();
        } else {
          this.pointBanner = null;
          this.prepareNextPoint();
          this.emitSnapshot();
        }
      }
      return;
    }

    // Active rally physics with fixed substeps (1/180s) for bulletproof collision
    this.stepPhysicsSubsteps(dt, false);

    // Record trail point for smooth motion streak
    this.renderer.recordTrailPoint(this.ball, this.elapsedTime);
  }

  private stepPhysicsSubsteps(dt: number, ignorePoints: boolean): void {
    const fixedStep = 1 / 180;
    this.physicsAccumulator = Math.min(0.05, this.physicsAccumulator + dt);

    while (this.physicsAccumulator >= fixedStep) {
      this.physicsAccumulator -= fixedStep;
      if (!this.ball.active) break;

      const prevZ = this.ball.z;
      const events = stepBallPhysics(this.ball, fixedStep, this.elapsedTime);

      for (const ev of events) {
        if (ev.type === 'bounce_table') {
          this.audio.playTableBounce(ev.intensity, ev.side === 'player');
          this.renderer.spawnBounceRing(ev.x, ev.z, SHOT_COLORS[this.ball.lastShotType]);
          this.renderer.spawnImpactBurst(ev.x, 0.01, ev.z, '#E0F2FE', 3, 0.4);
        } else if (ev.type === 'net_hit') {
          this.audio.playNetHit(ev.intensity);
          this.netShake = Math.min(1, this.netShake + 0.65 + ev.intensity * 0.35);
          this.renderer.spawnImpactBurst(ev.x, ev.y, ev.z, '#F8FAFC', 6, 0.55);
        } else if (!ignorePoints) {
          this.handlePointFaultEvent(ev.type, ev.side);
          return;
        }
      }

      if (!ignorePoints) {
        // Check AI paddle interception right on the black rubber face plane (including forward reach for short backspin!)
        if (
          this.ball.lastHitter === 'player' &&
          this.aiHitCooldown <= 0 &&
          (this.ball.vz > 0.05 || (this.ball.bouncesAiSide >= 1 && this.ball.z > NET_Z + 0.16)) &&
          this.ball.z >= NET_Z + 0.18 &&
          this.ball.z <= AI_BASE_Z + 0.34
        ) {
          const canReturnServe = !this.ball.isServe || this.ball.bouncesAiSide >= 1;
          const isShortBackspin =
            this.ball.bouncesAiSide >= 1 &&
            (this.ball.lastShotType === 'backspin' || this.ball.spinY < -2.5);
          const inAiDepth =
            (this.ball.z >= this.aiPaddle.z - 0.2 && this.ball.z <= this.aiPaddle.z + 0.16) ||
            (isShortBackspin && Math.abs(this.ball.z - this.aiPaddle.z) <= 0.32);
          const dx = Math.abs(this.ball.x - this.aiPaddle.x);
          const dy = Math.abs(this.ball.y - this.aiPaddle.y);
          const maxDx = isShortBackspin ? 0.21 : 0.165;
          const maxDy = isShortBackspin ? 0.23 : 0.195;
          if (canReturnServe && inAiDepth && dx <= maxDx && dy <= maxDy) {
            this.executeAiHit();
          }
        }

        // Check Player paddle collision across the ENTIRE player half (baseline up to right near the net!)
        if (
          this.ball.vz < -0.05 &&
          this.ball.lastHitter === 'ai' &&
          this.playerHitCooldown <= 0 &&
          this.ball.z <= NET_Z - 0.08 &&
          this.ball.z >= PLAYER_BASE_Z - 0.48
        ) {
          const activelySwiping = this.swipeSamples.length >= 2 && this.isRecentSwipe(220);

          if (prevZ >= PLAYER_BASE_Z - 0.52) {
            const dx = Math.abs(this.ball.x - this.playerPaddle.x);
            const dy = Math.abs(this.ball.y - this.playerPaddle.y);
            const nearNet = this.ball.z >= 0.42;

            // Detect an actual attempted contact in screen space while the player is touching/swiping.
            let screenHit = false;
            if (this.lastPointerScreen) {
              const ballProj = project3D(this.ball.x, this.ball.y, this.ball.z, this.cam);
              if (ballProj.visible) {
                const screenDist = Math.hypot(
                  this.lastPointerScreen.x - ballProj.x,
                  this.lastPointerScreen.y - ballProj.y
                );
                const maxScreenDist = activelySwiping ? 82 : 54;
                if (screenDist <= maxScreenDist && (this.playerPaddle.pointerActive || activelySwiping)) {
                  screenHit = true;
                }
              }
            }

            // World-space check near paddle depth (or deeper if ball already bounced short near net & player is close laterally!)
            const inDepthWindow =
              (this.ball.z <= this.playerPaddle.z + 0.34 && this.ball.z >= this.playerPaddle.z - 0.24) ||
              (nearNet && this.ball.bouncesPlayerSide >= 1 && (this.playerPaddle.z >= 0.22 || screenHit));

            const hitRadiusX = activelySwiping ? 0.31 : 0.22;
            const hitRadiusY = activelySwiping ? 0.38 : 0.28;
            const worldHit = inDepthWindow && dx <= hitRadiusX && dy <= hitRadiusY;
            const playerAttemptedContact =
              (this.playerPaddle.pointerActive || activelySwiping) && (worldHit || screenHit);

            // Table-tennis rule: the incoming ball must bounce once on the player's half before contact.
            if (playerAttemptedContact && this.ball.bouncesPlayerSide < 1) {
              this.awardRallyPoint('ai', 'Memukul sebelum bola memantul');
              return;
            }

            const canReturnBall = this.ball.bouncesPlayerSide >= 1;
            const netShortRescue =
              nearNet &&
              canReturnBall &&
              activelySwiping &&
              dx <= 0.34 &&
              this.ball.y >= 0.01 &&
              this.ball.y <= 0.62;

            if (canReturnBall && (worldHit || screenHit || netShortRescue)) {
              this.executePlayerReturnHit();
            }
          }
        }
      }
    }
  }

  private isRecentSwipe(maxAgeMs: number): boolean {
    if (this.swipeSamples.length < 2) return false;
    const latest = this.swipeSamples[this.swipeSamples.length - 1];
    const nowMs = this.elapsedTime * 1000;
    return nowMs - latest.t <= maxAgeMs;
  }

  private executePlayerReturnHit(): void {
    const gesture = analyzeGesture(this.swipeSamples);
    const launch = computePlayerShotLaunch(
      { x: this.ball.x, y: this.ball.y, z: this.ball.z },
      gesture,
      false
    );

    // Snap racket rubber face right to the ball contact point so visually the ball touches the bat!
    const contactX = this.ball.x;
    const contactY = Math.max(0.08, this.ball.y);
    const contactZ = Math.min(NET_Z - 0.14, this.ball.z - 0.028);
    this.playerPaddle.x = contactX;
    this.playerPaddle.y = contactY;
    this.playerPaddle.targetX = contactX;
    this.playerPaddle.targetY = contactY;
    this.playerPaddle.z = Math.max(PLAYER_BASE_Z - 0.22, contactZ);
    this.playerTargetZ = this.playerPaddle.z;

    this.ball.vx = launch.vx;
    this.ball.vy = launch.vy;
    this.ball.vz = launch.vz;
    this.ball.spinX = launch.spinX;
    this.ball.spinY = launch.spinY;
    this.ball.lastHitter = 'player';
    this.ball.lastShotType = launch.shotType;
    this.ball.lastShotSpeedKmh = launch.speedKmh;
    this.ball.isServe = false;
    this.ball.bouncesPlayerSide = 0;
    this.ball.bouncesAiSide = 0;
    this.ball.bouncesSinceHit = 0;
    this.ball.touchedNet = false;

    this.hitSeq += 1;
    this.playerHitCooldown = 0.26;

    // Update rally stats
    this.score.rallyCount += 1;
    if (this.score.rallyCount > this.score.maxRally) {
      this.score.maxRally = this.score.rallyCount;
    }
    if (launch.shotType === 'smash') {
      this.score.smashesHit += 1;
      this.hitstopTimer = 0.045;
      this.trauma = Math.min(1, this.trauma + 0.62);
      if (navigator.vibrate) {
        try { navigator.vibrate(22); } catch {}
      }
    } else {
      // Brief crisp 22ms contact kiss so the eye clearly registers ball touching rubber
      this.hitstopTimer = 0.022;
      if (launch.shotType !== 'normal') {
        this.score.spinsHit += 1;
        this.trauma = Math.min(0.6, this.trauma + 0.16);
      }
    }

    this.triggerPaddleSwing(this.playerPaddle, launch.shotType);
    this.audio.playPaddleHit(launch.shotType, true);
    this.renderer.spawnImpactBurst(
      this.ball.x,
      this.ball.y,
      this.ball.z,
      SHOT_COLORS[launch.shotType],
      launch.shotType === 'smash' ? 18 : 8,
      launch.shotType === 'smash' ? 1.55 : 0.85
    );
    this.showCallout(launch.shotType, launch.speedKmh, 'player', false);
    this.emitSnapshot();
  }

  private executePlayerServe(gesture: ReturnType<typeof analyzeGesture>): void {
    const serveX = this.serveBallX;
    const serveY = 0.27;
    const serveZ = 0.06;

    const launch = computePlayerShotLaunch(
      { x: serveX, y: serveY, z: serveZ },
      gesture,
      true
    );

    // Snap player racket directly behind the serve ball for unmistakable physical contact
    this.playerPaddle.x = serveX;
    this.playerPaddle.y = serveY;
    this.playerPaddle.targetX = serveX;
    this.playerPaddle.targetY = serveY;
    this.playerPaddle.z = serveZ - 0.032;

    this.ball.x = serveX;
    this.ball.y = serveY;
    this.ball.z = serveZ;
    this.ball.vx = launch.vx;
    this.ball.vy = launch.vy;
    this.ball.vz = launch.vz;
    this.ball.spinX = launch.spinX;
    this.ball.spinY = launch.spinY;
    this.ball.active = true;
    this.ball.isServe = true;
    this.ball.serveType = launch.shotType;
    this.ball.lastHitter = 'player';
    this.ball.lastShotType = launch.shotType;
    this.ball.lastShotSpeedKmh = launch.speedKmh;
    this.ball.bouncesPlayerSide = 0;
    this.ball.bouncesAiSide = 0;
    this.ball.bouncesSinceHit = 0;
    this.ball.touchedNet = false;

    this.phase = 'in_play';
    this.hitSeq += 1;
    this.playerHitCooldown = 0.3;
    this.hitstopTimer = 0.02;
    this.score.rallyCount = 1;
    if (launch.shotType !== 'normal') {
      this.score.spinsHit += 1;
    }

    this.triggerPaddleSwing(this.playerPaddle, launch.shotType);
    this.audio.playPaddleHit(launch.shotType, true);
    this.renderer.spawnImpactBurst(
      this.ball.x,
      this.ball.y,
      this.ball.z,
      SHOT_COLORS[launch.shotType],
      10,
      0.9
    );
    this.showCallout(launch.shotType, launch.speedKmh, 'player', true);
    this.emitSnapshot();
  }

  private executeAiHit(): void {
    const decision = chooseAiReturnShot(this.ball, this.difficulty, this.playerPaddle.x);

    // Snap AI paddle rubber face cleanly onto ball contact point (including short net-area backspin returns)
    this.aiPaddle.x = this.ball.x;
    this.aiPaddle.y = Math.max(0.08, this.ball.y);
    this.aiPaddle.z = Math.min(AI_BASE_Z + 0.16, Math.max(NET_Z + 0.14, this.ball.z + 0.028));

    this.ball.vx = decision.vx;
    this.ball.vy = decision.vy;
    this.ball.vz = decision.vz;
    this.ball.spinX = decision.spinX;
    this.ball.spinY = decision.spinY;
    this.ball.lastHitter = 'ai';
    this.ball.lastShotType = decision.shotType;
    this.ball.lastShotSpeedKmh = decision.speedKmh;
    this.ball.isServe = false;
    this.ball.bouncesPlayerSide = 0;
    this.ball.bouncesAiSide = 0;
    this.ball.bouncesSinceHit = 0;
    this.ball.touchedNet = false;

    this.hitSeq += 1;
    this.aiHitCooldown = 0.28;
    this.score.rallyCount += 1;
    if (this.score.rallyCount > this.score.maxRally) {
      this.score.maxRally = this.score.rallyCount;
    }

    if (decision.shotType === 'smash') {
      this.trauma = Math.min(0.7, this.trauma + 0.38);
      this.hitstopTimer = 0.028;
    }

    this.triggerPaddleSwing(this.aiPaddle, decision.shotType);
    this.audio.playPaddleHit(decision.shotType, false);
    this.renderer.spawnImpactBurst(
      this.ball.x,
      this.ball.y,
      this.ball.z,
      SHOT_COLORS[decision.shotType],
      decision.shotType === 'smash' ? 14 : 7,
      decision.shotType === 'smash' ? 1.3 : 0.75
    );
    this.showCallout(decision.shotType, decision.speedKmh, 'ai', false);
    this.emitSnapshot();
  }

  private handlePointFaultEvent(
    type: 'out' | 'double_bounce' | 'wrong_serve_bounce' | 'missed_serve',
    bounceSide?: PlayerSide
  ): void {
    const lastHitter = this.ball.lastHitter ?? 'player';
    let winner: PlayerSide = lastHitter === 'player' ? 'ai' : 'player';
    let reason = 'Keluar meja';

    if (type === 'wrong_serve_bounce') {
      winner = lastHitter === 'player' ? 'ai' : 'player';
      reason = 'Servis salah';
    } else if (type === 'double_bounce') {
      if (bounceSide === 'ai') {
        winner = 'player';
        reason = this.ball.lastShotType === 'smash' ? 'Smash masuk!' : 'Pantul ganda AI';
      } else {
        winner = 'ai';
        reason = 'Pantul ganda';
      }
    } else if (type === 'out') {
      const oppSide: PlayerSide = lastHitter === 'player' ? 'ai' : 'player';
      const landedOnOppSide =
        (oppSide === 'ai' && this.ball.bouncesAiSide >= 1) ||
        (oppSide === 'player' && this.ball.bouncesPlayerSide >= 1);

      if (this.ball.touchedNet && !landedOnOppSide) {
        winner = oppSide;
        reason = 'Kena net';
      } else if (landedOnOppSide) {
        // Opponent failed to return a valid ball that bounced in!
        winner = lastHitter;
        reason =
          lastHitter === 'player'
            ? this.ball.lastShotType === 'smash'
              ? 'Smash tak terbendung!'
              : Math.abs(this.ball.spinX) > 4 || Math.abs(this.ball.spinY) > 5
              ? 'Spin mengecoh AI!'
              : 'AI gagal mengembalikan'
            : 'Gagal mengembalikan';
      } else {
        // Ball missed opponent half completely -> out of bounds fault by hitter
        winner = oppSide;
        reason = 'Keluar meja';
      }
    }

    this.awardRallyPoint(winner, reason);
  }

  private awardRallyPoint(winner: PlayerSide, reason: string): void {
    if (this.phase === 'point_over') return;
    this.phase = 'point_over';
    this.phaseTimer = 1.15;

    const result = awardPoint(this.score, winner, reason);
    this.score = result.score;

    const title = result.matchWonBy
      ? result.matchWonBy === 'player'
        ? 'MENANG!'
        : 'KALAH'
      : result.gameWonBy
      ? result.gameWonBy === 'player'
        ? 'GAME UNTUKMU!'
        : 'GAME UNTUK AI'
      : winner === 'player'
      ? 'POIN UNTUKMU'
      : 'POIN AI';

    this.pointBanner = {
      id: ++this.bannerId,
      winner,
      title,
      reason,
    };

    if (result.matchWonBy) {
      this.audio.playMatchEnd(result.matchWonBy === 'player');
      this.phaseTimer = 1.05;
    } else {
      this.audio.playPointResult(winner === 'player');
    }

    this.emitSnapshot();
  }

  private triggerPaddleSwing(paddle: PaddleState, shot: ShotType): void {
    paddle.swingShot = shot;
    paddle.swingDuration = shot === 'smash' ? 0.26 : 0.21;
    paddle.swingTimer = paddle.swingDuration;
    paddle.swingSide = paddle.x >= 0 ? 'forehand' : 'backhand';
    paddle.hitFlash = 1;
  }

  private showCallout(
    shotType: ShotType,
    speedKmh: number,
    by: PlayerSide,
    isServe: boolean
  ): void {
    const label = isServe
      ? shotType === 'normal'
        ? 'SERVIS'
        : `SERVIS ${SHOT_LABELS[shotType]}`
      : SHOT_LABELS[shotType];
    const sublabel = `${speedKmh} km/j`;
    this.shotCallout = {
      id: ++this.calloutId,
      label,
      sublabel,
      shotType,
      by,
    };
    this.calloutTimer = 0.95;
  }

  private updateTitleDemo(dt: number): void {
    if (this.demoServeCooldown > 0) {
      this.demoServeCooldown -= dt;
      return;
    }

    const fixedStep = 1 / 120;
    this.physicsAccumulator = Math.min(0.05, this.physicsAccumulator + dt);
    while (this.physicsAccumulator >= fixedStep) {
      this.physicsAccumulator -= fixedStep;
      const events = stepBallPhysics(this.ball, fixedStep, this.elapsedTime);
      for (const ev of events) {
        if (ev.type === 'bounce_table') {
          this.renderer.spawnBounceRing(ev.x, ev.z, 'rgba(224,242,254,0.85)');
        } else if (ev.type === 'out' || ev.type === 'double_bounce') {
          this.setupTitleDemo();
          return;
        }
      }

      // Smooth autonomous paddles tracking ball for a lively attract-mode rally
      this.playerPaddle.x += (this.ball.x * 0.96 - this.playerPaddle.x) * 12 * fixedStep;
      this.playerPaddle.y += (Math.max(0.18, Math.min(0.45, this.ball.y)) - this.playerPaddle.y) * 12 * fixedStep;
      this.playerPaddle.z += (PLAYER_BASE_Z - this.playerPaddle.z) * 9 * fixedStep;
      this.aiPaddle.x += (this.ball.x * 0.96 - this.aiPaddle.x) * 12 * fixedStep;
      this.aiPaddle.y += (Math.max(0.18, Math.min(0.45, this.ball.y)) - this.aiPaddle.y) * 12 * fixedStep;
      this.aiPaddle.z += (AI_BASE_Z - this.aiPaddle.z) * 9 * fixedStep;

      if (this.ball.vz < 0 && this.ball.z <= 0.02 && this.ball.lastHitter !== 'player') {
        this.playerPaddle.x = this.ball.x;
        this.playerPaddle.y = this.ball.y;
        this.playerPaddle.z = this.ball.z - 0.028;
        const targetX = (Math.random() * 2 - 1) * HALF_TABLE_WIDTH * 0.65;
        this.ball.vx = (targetX - this.ball.x) * 1.45;
        this.ball.vy = 2.15;
        this.ball.vz = 4.1;
        this.ball.spinX = (Math.random() * 2 - 1) * 6;
        this.ball.spinY = 4.5;
        this.ball.lastHitter = 'player';
        this.ball.lastShotType = Math.abs(this.ball.spinX) > 3.5 ? 'sidespin_right' : 'topspin';
        this.ball.bouncesAiSide = 0;
        this.ball.bouncesPlayerSide = 0;
        this.ball.bouncesSinceHit = 0;
        this.triggerPaddleSwing(this.playerPaddle, this.ball.lastShotType);
      } else if (this.ball.vz > 0 && this.ball.z >= TABLE_LENGTH - 0.02 && this.ball.lastHitter !== 'ai') {
        this.aiPaddle.x = this.ball.x;
        this.aiPaddle.y = this.ball.y;
        this.aiPaddle.z = this.ball.z + 0.028;
        const targetX = (Math.random() * 2 - 1) * HALF_TABLE_WIDTH * 0.65;
        this.ball.vx = (targetX - this.ball.x) * 1.45;
        this.ball.vy = 2.1;
        this.ball.vz = -4.0;
        this.ball.spinX = (Math.random() * 2 - 1) * 5;
        this.ball.spinY = 3.5;
        this.ball.lastHitter = 'ai';
        this.ball.lastShotType = 'topspin';
        this.ball.bouncesAiSide = 0;
        this.ball.bouncesPlayerSide = 0;
        this.ball.bouncesSinceHit = 0;
        this.triggerPaddleSwing(this.aiPaddle, 'topspin');
      }
    }

    this.renderer.recordTrailPoint(this.ball, this.elapsedTime);
  }

  private render(): void {
    this.renderer.render(this.ctx, this.cam, {
      ball: this.ball,
      playerPaddle: this.playerPaddle,
      aiPaddle: this.aiPaddle,
      elapsedTime: this.elapsedTime,
      shakeX: this.shakeX,
      shakeY: this.shakeY,
      netShake: this.netShake,
      swipeSamples: this.swipeSamples,
      showSwipeRibbon: this.screen === 'playing' && (this.activePointerId !== null || this.ribbonFadeTimer > 0),
      showGuides: this.showGuides,
      isServingPlayer: this.screen === 'playing' && this.phase === 'serve_wait_player',
      isTitleMode: this.screen === 'title',
      serveHintPulse: Math.sin(this.elapsedTime * 5),
    });
  }

  private applyKeyboardControl(dt: number): void {
    const moveSpeed = 2.9;
    let dx = 0;
    let dy = 0;
    if (this.keysHeld.has('ArrowLeft') || this.keysHeld.has('KeyA')) dx -= 1;
    if (this.keysHeld.has('ArrowRight') || this.keysHeld.has('KeyD')) dx += 1;
    if (this.keysHeld.has('ArrowUp') || this.keysHeld.has('KeyW')) dy += 1;
    if (this.keysHeld.has('ArrowDown') || this.keysHeld.has('KeyS')) dy -= 1;

    if (dx !== 0 || dy !== 0) {
      this.playerPaddle.targetX = Math.max(
        -MAX_PADDLE_X,
        Math.min(MAX_PADDLE_X, this.playerPaddle.targetX + dx * moveSpeed * dt)
      );
      this.playerPaddle.targetY = Math.max(
        MIN_PADDLE_Y,
        Math.min(MAX_PADDLE_Y, this.playerPaddle.targetY + dy * moveSpeed * 0.7 * dt)
      );
      if (this.phase === 'serve_wait_player') {
        this.serveBallX = Math.max(-0.55, Math.min(0.55, this.playerPaddle.targetX));
      }
    }
  }

  private handlePointerDown = (e: PointerEvent): void => {
    this.audio.unlock();
    if (this.screen !== 'playing') return;
    if (this.activePointerId !== null) return;

    this.activePointerId = e.pointerId;
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {}

    const pt = this.getLocalPoint(e);
    const nowMs = this.elapsedTime * 1000;
    this.swipeStartPos = { x: pt.x, y: pt.y, t: nowMs };
    this.swipeSamples = [{ x: pt.x, y: pt.y, t: nowMs }];
    this.ribbonFadeTimer = 0.25;
    this.playerPaddle.pointerActive = true;

    this.movePaddleToScreenPoint(pt.x, pt.y);
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.screen !== 'playing') return;
    if (this.activePointerId !== e.pointerId) {
      // Allow subtle desktop mouse hovering preview without triggering swipe shots
      if (e.pointerType === 'mouse' && this.phase === 'in_play') {
        const pt = this.getLocalPoint(e);
        this.movePaddleToScreenPoint(pt.x, pt.y);
      }
      return;
    }

    const pt = this.getLocalPoint(e);
    const nowMs = this.elapsedTime * 1000;
    this.swipeSamples.push({ x: pt.x, y: pt.y, t: nowMs });
    if (this.swipeSamples.length > 26) {
      this.swipeSamples.shift();
    }
    this.ribbonFadeTimer = 0.22;

    this.movePaddleToScreenPoint(pt.x, pt.y);

    // During player serve wait: slow lateral drag adjusts serve ball position
    if (this.phase === 'serve_wait_player' && this.swipeStartPos) {
      const totalDy = Math.abs(pt.y - this.swipeStartPos.y);
      if (totalDy < 34) {
        this.serveBallX = Math.max(-0.56, Math.min(0.56, this.playerPaddle.targetX));
      }
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (this.activePointerId !== e.pointerId) return;
    const pt = this.getLocalPoint(e);
    const nowMs = this.elapsedTime * 1000;
    this.swipeSamples.push({ x: pt.x, y: pt.y, t: nowMs });

    if (this.screen === 'playing' && this.phase === 'serve_wait_player') {
      const gesture = analyzeGesture(this.swipeSamples);
      // Launch serve on any deliberate swipe or flick (vertical or spin swipe)
      if (gesture.length >= 24 && gesture.speed >= 150) {
        this.executePlayerServe(gesture);
      }
    }

    try {
      this.canvas.releasePointerCapture(e.pointerId);
    } catch {}
    this.activePointerId = null;
    this.swipeStartPos = null;
    this.playerPaddle.pointerActive = false;
    this.ribbonFadeTimer = 0.22;
  };

  private handlePointerCancel = (e: PointerEvent): void => {
    if (this.activePointerId !== e.pointerId) return;
    this.clearPointer();
  };

  private clearPointer(): void {
    this.activePointerId = null;
    this.swipeStartPos = null;
    this.lastPointerScreen = null;
    this.playerPaddle.pointerActive = false;
    this.swipeSamples = [];
  }

  private movePaddleToScreenPoint(screenX: number, screenY: number): void {
    this.lastPointerScreen = { x: screenX, y: screenY };

    // Calculate table baseline & net vertical positions in screen pixels
    const nearEdge = project3D(0, 0, 0, this.cam);
    const netLine = project3D(0, 0, NET_Z, this.cam);

    // When the player moves their finger forward up the table toward the net, reach forward in Z
    // instead of sending the paddle flying high up into the air above short balls!
    let targetZ = PLAYER_BASE_Z;
    let worldPlaneZ = 0.05;
    if (nearEdge.visible && netLine.visible && nearEdge.y > netLine.y) {
      const forwardRatio = Math.max(0, Math.min(1, (nearEdge.y - screenY) / (nearEdge.y - netLine.y)));
      targetZ = PLAYER_BASE_Z + forwardRatio * (NET_Z - 0.22 - PLAYER_BASE_Z);
      worldPlaneZ = Math.max(0.02, Math.min(NET_Z - 0.2, targetZ));
    }
    this.playerTargetZ = targetZ;

    const world = screenToWorldPlane(screenX, screenY, worldPlaneZ, this.cam);
    this.playerPaddle.targetX = Math.max(-MAX_PADDLE_X, Math.min(MAX_PADDLE_X, world.x * 1.1));

    // Keep paddle Y smartly anchored in the playable height zone above the table
    if (
      this.phase === 'in_play' &&
      this.ball.active &&
      this.ball.lastHitter === 'ai' &&
      this.ball.z <= NET_Z + 0.15
    ) {
      // Gently align vertical height near the incoming ball's playable arc so fingers on a phone don't miss over/under!
      const ballSafeY = Math.max(MIN_PADDLE_Y + 0.04, Math.min(MAX_PADDLE_Y - 0.1, this.ball.y));
      const rawY = Math.max(MIN_PADDLE_Y, Math.min(MAX_PADDLE_Y, world.y * 0.45 + 0.16));
      this.playerPaddle.targetY = ballSafeY * 0.72 + rawY * 0.28;
    } else {
      this.playerPaddle.targetY = Math.max(
        MIN_PADDLE_Y,
        Math.min(0.46, world.y * 0.5 + 0.18)
      );
    }
  }

  private getLocalPoint(e: PointerEvent): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }

    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (this.screen === 'playing') this.pause();
      else if (this.screen === 'paused') this.resume();
      return;
    }

    if (e.code === 'KeyM') {
      this.toggleSound();
      return;
    }

    if (this.screen === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
      this.startNewMatch();
      return;
    }

    if (this.screen === 'playing' && this.phase === 'serve_wait_player' && e.code === 'Space') {
      this.triggerQuickServe();
      return;
    }

    if (this.screen === 'gameover' && (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyR')) {
      this.startNewMatch();
      return;
    }

    this.keysHeld.add(e.code);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keysHeld.delete(e.code);
  };

  private handleWindowBlur = (): void => {
    this.keysHeld.clear();
    this.clearPointer();
  };

  private resizeCanvas = (): void => {
    const parent = this.canvas.parentElement;
    const width = parent ? parent.clientWidth : window.innerWidth;
    const height = parent ? parent.clientHeight : window.innerHeight;
    if (width <= 0 || height <= 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.cam = buildCameraConfig(width, height);
  };

  private bindEvents(): void {
    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    this.canvas.addEventListener('pointermove', this.handlePointerMove);
    this.canvas.addEventListener('pointerup', this.handlePointerUp);
    this.canvas.addEventListener('pointercancel', this.handlePointerCancel);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);

    this.resizeObserver = new ResizeObserver(() => {
      this.resizeCanvas();
    });
    if (this.canvas.parentElement) {
      this.resizeObserver.observe(this.canvas.parentElement);
    }
  }

  private unbindEvents(): void {
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    this.canvas.removeEventListener('pointermove', this.handlePointerMove);
    this.canvas.removeEventListener('pointerup', this.handlePointerUp);
    this.canvas.removeEventListener('pointercancel', this.handlePointerCancel);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
  }

  private emitSnapshot(): void {
    if (typeof document !== 'undefined') {
      document.body.dataset.state = this.screen;
    }
    this.onSnapshot({
      screen: this.screen,
      phase: this.phase,
      difficulty: this.difficulty,
      bestOf: this.bestOf,
      score: { ...this.score },
      soundEnabled: this.audio.isEnabled(),
      showGuides: this.showGuides,
      shotCallout: this.shotCallout ? { ...this.shotCallout } : null,
      pointBanner: this.pointBanner ? { ...this.pointBanner } : null,
      aiName: AI_NAMES[this.difficulty],
    });
  }
}
