import {
  AI_BASE_Z,
  BALL_RADIUS,
  BallState,
  Difficulty,
  GRAVITY,
  HALF_TABLE_WIDTH,
  NET_Z,
  PaddleState,
  ShotType,
  TABLE_LENGTH,
} from './types';
import { predictBallAtZ, solveBallisticShot, solveServeVelocity, stepBallPhysics } from './physics';

export interface AiProfile {
  moveSpeed: number;
  reactionDelay: number;
  spinReadAccuracy: number; // 0..1 (lower = fooled more by player spin)
  predictionError: number; // meters lateral noise
  unforcedErrorChance: number;
  smashChance: number;
  spinVarietyChance: number;
  serveVariety: ShotType[];
}

export const AI_PROFILES: Record<Difficulty, AiProfile> = {
  easy: {
    moveSpeed: 2.35,
    reactionDelay: 0.24,
    spinReadAccuracy: 0.34,
    predictionError: 0.19,
    unforcedErrorChance: 0.17,
    smashChance: 0.05,
    spinVarietyChance: 0.18,
    serveVariety: ['normal', 'normal', 'topspin'],
  },
  medium: {
    moveSpeed: 3.45,
    reactionDelay: 0.13,
    spinReadAccuracy: 0.68,
    predictionError: 0.095,
    unforcedErrorChance: 0.08,
    smashChance: 0.16,
    spinVarietyChance: 0.45,
    serveVariety: ['normal', 'topspin', 'backspin', 'sidespin_left'],
  },
  hard: {
    moveSpeed: 4.95,
    reactionDelay: 0.06,
    spinReadAccuracy: 0.91,
    predictionError: 0.038,
    unforcedErrorChance: 0.025,
    smashChance: 0.3,
    spinVarietyChance: 0.72,
    serveVariety: ['topspin', 'backspin', 'sidespin_left', 'sidespin_right', 'normal'],
  },
};

export interface AiBrain {
  /** Timestamp when AI is allowed to begin reacting to the player's latest hit */
  reactAtTime: number;
  /** Which ball hit timestamp/sequence the AI has already planned for */
  plannedForHitSeq: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  aimErrorX: number;
  shouldMissIntentional: boolean;
}

export function createAiBrain(): AiBrain {
  return {
    reactAtTime: 0,
    plannedForHitSeq: -1,
    targetX: 0,
    targetY: 0.24,
    targetZ: AI_BASE_Z,
    aimErrorX: 0,
    shouldMissIntentional: false,
  };
}

/**
 * Predict an optimal interception point for the AI, stepping forward toward the net
 * when a slow or backspin ball bounces short and checks up before reaching the baseline.
 */
function predictAiIntercept(
  perceivedBall: BallState,
  maxTime = 1.5
): { x: number; y: number; z: number } | null {
  const isShortOrBackspin =
    perceivedBall.spinY < -2 ||
    perceivedBall.lastShotType === 'backspin' ||
    perceivedBall.vz < 2.6;

  // Baseline prediction works best for standard/fast deep drives
  if (!isShortOrBackspin) {
    const basePred = predictBallAtZ(perceivedBall, AI_BASE_Z - 0.04, maxTime);
    if (basePred) {
      return { x: basePred.x, y: basePred.y, z: AI_BASE_Z };
    }
  }

  // Forward-stepping simulation for short / backspin / slow checking balls
  const sim: BallState = {
    ...perceivedBall,
    lastBounce: null,
  };
  const step = 1 / 60;
  let elapsed = 0;
  let sawBounce = sim.bouncesAiSide >= 1;
  let bestAfterBounce: { x: number; y: number; z: number; score: number } | null = null;

  while (elapsed < maxTime) {
    const events = stepBallPhysics(sim, step, elapsed);
    elapsed += step;

    for (const ev of events) {
      if (ev.type === 'bounce_table' && ev.side === 'ai') {
        sawBounce = true;
      } else if (ev.type === 'out' || ev.type === 'double_bounce') {
        return bestAfterBounce
          ? { x: bestAfterBounce.x, y: bestAfterBounce.y, z: bestAfterBounce.z }
          : null;
      }
    }

    if (sawBounce && sim.z >= NET_Z + 0.3 && sim.z <= AI_BASE_Z + 0.14 && sim.y >= 0.07) {
      // Favor taking short backspin balls cleanly near the top of the bounce or as they arrive
      const clampedZ = Math.max(NET_Z + 0.32, Math.min(AI_BASE_Z, sim.z));
      const heightScore = sim.y;
      if (!bestAfterBounce || heightScore >= bestAfterBounce.score) {
        bestAfterBounce = { x: sim.x, y: sim.y, z: clampedZ, score: heightScore };
      }
      // If the ball naturally reaches close to the baseline at playable height, take it near baseline
      if (sim.z >= AI_BASE_Z - 0.2 && sim.y >= 0.12 && !isShortOrBackspin) {
        return { x: sim.x, y: sim.y, z: AI_BASE_Z };
      }
    }
  }

  if (bestAfterBounce) {
    return { x: bestAfterBounce.x, y: bestAfterBounce.y, z: bestAfterBounce.z };
  }

  const fallback = predictBallAtZ(perceivedBall, AI_BASE_Z - 0.04, maxTime);
  return fallback ? { x: fallback.x, y: fallback.y, z: AI_BASE_Z } : null;
}

/**
 * Update AI paddle movement toward predicted interception point.
 * Crucially, AI stays blind to the player's shot until AFTER the ball is hit + reactionDelay!
 */
export function updateAiMovement(
  brain: AiBrain,
  aiPaddle: PaddleState,
  ball: BallState,
  difficulty: Difficulty,
  hitSeq: number,
  elapsedTime: number,
  dt: number
): void {
  const profile = AI_PROFILES[difficulty];
  const ballComingToAi =
    ball.active &&
    ball.lastHitter === 'player' &&
    (ball.vz > 0.05 || (ball.z >= NET_Z && ball.bouncesAiSide <= 1));

  if (!ballComingToAi) {
    // Return gently toward ready center stance on baseline
    brain.targetX = 0;
    brain.targetY = 0.24;
    brain.targetZ = AI_BASE_Z;
  } else {
    // First frame noticing a new player hit -> record reaction latency & read error
    if (brain.plannedForHitSeq !== hitSeq) {
      brain.plannedForHitSeq = hitSeq;
      brain.reactAtTime = elapsedTime + profile.reactionDelay;

      // Spin makes it harder to read landing accurately, while keeping backspin fair & returnable
      const isBackspin = ball.lastShotType === 'backspin' || ball.spinY < -2.5;
      const spinDifficulty = Math.min(
        1,
        (Math.abs(ball.spinX) + Math.abs(ball.spinY) * (isBackspin ? 0.52 : 0.72)) / 15
      );
      const misreadFactor = 1 - profile.spinReadAccuracy;
      const lateralNoise =
        (Math.random() * 2 - 1) *
        (profile.predictionError + spinDifficulty * misreadFactor * (isBackspin ? 0.16 : 0.3));

      brain.aimErrorX = lateralNoise;
      // Extra error if player nailed a blazing smash
      const smashBoost = ball.lastShotType === 'smash' ? 0.14 : 0;
      const spinMissPenalty = isBackspin ? 0.03 : 0.07;
      brain.shouldMissIntentional =
        Math.random() <
        profile.unforcedErrorChance +
          spinDifficulty * misreadFactor * spinMissPenalty +
          smashBoost * misreadFactor;
    }

    if (elapsedTime >= brain.reactAtTime) {
      // Backspin height/check is read reasonably well so AI steps forward instead of freezing at baseline
      const spinReadY =
        ball.spinY < -2
          ? Math.max(0.68, profile.spinReadAccuracy)
          : profile.spinReadAccuracy;
      const perceivedBall: BallState = {
        ...ball,
        spinX: ball.spinX * profile.spinReadAccuracy,
        spinY: ball.spinY * spinReadY,
      };
      const pred = predictAiIntercept(perceivedBall, 1.5);
      if (pred) {
        const missOffset = brain.shouldMissIntentional
          ? (pred.x >= 0 ? -0.34 : 0.34)
          : brain.aimErrorX;
        brain.targetX = Math.max(-1.05, Math.min(1.05, pred.x + missOffset));
        brain.targetY = Math.max(0.11, Math.min(0.62, pred.y));
        brain.targetZ = Math.max(NET_Z + 0.32, Math.min(AI_BASE_Z, pred.z));
      } else if (ball.bouncesAiSide >= 1 && ball.z > NET_Z + 0.15) {
        // Direct reactive chase for ultra-short checked balls
        brain.targetX = Math.max(-1.05, Math.min(1.05, ball.x + brain.aimErrorX * 0.5));
        brain.targetY = Math.max(0.1, Math.min(0.58, ball.y));
        brain.targetZ = Math.max(NET_Z + 0.32, Math.min(AI_BASE_Z, ball.z + 0.04));
      }
    }
  }

  const dx = brain.targetX - aiPaddle.x;
  const dy = brain.targetY - aiPaddle.y;
  const dz = brain.targetZ - aiPaddle.z;
  const distXY = Math.hypot(dx, dy);
  const maxStepXY = profile.moveSpeed * dt;
  const maxStepZ = profile.moveSpeed * 1.18 * dt;

  const prevX = aiPaddle.x;
  const prevY = aiPaddle.y;

  if (distXY > maxStepXY && distXY > 0.0001) {
    aiPaddle.x += (dx / distXY) * maxStepXY;
    aiPaddle.y += (dy / distXY) * maxStepXY;
  } else {
    aiPaddle.x = brain.targetX;
    aiPaddle.y = brain.targetY;
  }

  if (Math.abs(dz) > maxStepZ) {
    aiPaddle.z += Math.sign(dz) * maxStepZ;
  } else {
    aiPaddle.z = brain.targetZ;
  }

  aiPaddle.vx = dt > 0 ? (aiPaddle.x - prevX) / dt : 0;
  aiPaddle.vy = dt > 0 ? (aiPaddle.y - prevY) / dt : 0;
  aiPaddle.targetX = brain.targetX;
  aiPaddle.targetY = brain.targetY;
}

export interface AiShotDecision {
  shotType: ShotType;
  vx: number;
  vy: number;
  vz: number;
  spinX: number;
  spinY: number;
  speedKmh: number;
  isServe: boolean;
}

export function chooseAiReturnShot(
  ball: BallState,
  difficulty: Difficulty,
  playerX: number
): AiShotDecision {
  const profile = AI_PROFILES[difficulty];
  const roll = Math.random();
  const incomingBackspin = ball.lastShotType === 'backspin' || ball.spinY < -2.5;
  const isShortBall = ball.z < TABLE_LENGTH - 0.32;

  let shotType: ShotType = 'normal';
  const highBall = ball.y > 0.32 && !incomingBackspin;

  if (highBall && roll < profile.smashChance * 1.45) {
    shotType = 'smash';
  } else if (!incomingBackspin && !isShortBall && roll < profile.smashChance * 0.6) {
    shotType = 'smash';
  } else if (incomingBackspin) {
    // Against heavy underspin, AI favors safe lifting drives or reciprocal backspin pushes
    if (roll < 0.38) {
      shotType = 'topspin';
    } else if (roll < 0.72) {
      shotType = 'backspin';
    } else {
      shotType = 'normal';
    }
  } else if (roll < profile.smashChance * 0.6 + profile.spinVarietyChance) {
    const spinPool: ShotType[] = ['topspin', 'backspin', 'sidespin_left', 'sidespin_right'];
    shotType = spinPool[Math.floor(Math.random() * spinPool.length)];
  }

  // Strategic target placement (Hard aims away from player paddle!)
  let targetX = (Math.random() * 2 - 1) * HALF_TABLE_WIDTH * 0.72;
  if (difficulty === 'hard') {
    const oppositeSide = playerX > 0 ? -1 : 1;
    targetX = oppositeSide * (0.34 + Math.random() * 0.34);
  } else if (difficulty === 'medium') {
    const away = Math.random() < 0.55;
    if (away) {
      targetX = (playerX > 0 ? -1 : 1) * (0.22 + Math.random() * 0.38);
    }
  }

  let targetZ = TABLE_LENGTH * (0.22 + Math.random() * 0.16);
  let flightTime = difficulty === 'easy' ? 0.84 : difficulty === 'medium' ? 0.66 : 0.55;
  let spinX = 0;
  let spinY = 0;

  switch (shotType) {
    case 'smash':
      flightTime = difficulty === 'easy' ? 0.56 : difficulty === 'medium' ? 0.44 : 0.38;
      targetZ = TABLE_LENGTH * 0.18;
      spinY = 2.8;
      break;
    case 'topspin':
      flightTime -= 0.05;
      spinY = difficulty === 'hard' ? 11.5 : 8.0;
      break;
    case 'backspin':
      flightTime += 0.12;
      targetZ = TABLE_LENGTH * 0.34;
      spinY = difficulty === 'hard' ? -10.5 : -7.5;
      break;
    case 'sidespin_left':
      spinX = difficulty === 'hard' ? -11.0 : -8.0;
      targetX = Math.min(HALF_TABLE_WIDTH * 0.85, targetX + 0.18);
      break;
    case 'sidespin_right':
      spinX = difficulty === 'hard' ? 11.0 : 8.0;
      targetX = Math.max(-HALF_TABLE_WIDTH * 0.85, targetX - 0.18);
      break;
    default:
      spinY = 1.0;
      break;
  }

  // Occasional small out-of-bounds miss on easier difficulties
  if (Math.random() < profile.unforcedErrorChance * 0.42) {
    targetX = (Math.random() < 0.5 ? -1 : 1) * (HALF_TABLE_WIDTH + 0.24);
  }

  // Use true contact Z so short backspin returns from mid-table don't launch long off the baseline
  const start = {
    x: ball.x,
    y: Math.max(0.16, ball.y),
    z: Math.min(TABLE_LENGTH + 0.22, Math.max(NET_Z + 0.18, ball.z)),
  };

  // Scale flight time proportionally when returning from forward near the net
  const travelDist = Math.max(0.75, start.z - targetZ);
  const baseTravelDist = TABLE_LENGTH * 0.68;
  const distScale = Math.max(0.56, Math.min(1.12, travelDist / baseTravelDist));
  flightTime *= distScale;

  if (incomingBackspin && shotType !== 'backspin') {
    // Slightly higher safe arc to lift over the net cleanly against underspin
    flightTime *= 1.06;
  }

  // Clamp angled shots slightly tighter on short net-area returns so they stay inside the sidelines
  if (isShortBall && Math.abs(targetX) <= HALF_TABLE_WIDTH) {
    targetX = Math.max(-HALF_TABLE_WIDTH * 0.74, Math.min(HALF_TABLE_WIDTH * 0.74, targetX));
  }

  const vel = solveBallisticShot(start, { x: targetX, z: targetZ }, flightTime, spinX, spinY);
  const baseMinVy = shotType === 'smash' ? 0.55 : shotType === 'backspin' ? 2.15 : 1.55;
  const minVy = (baseMinVy + (incomingBackspin ? 0.22 : 0)) * Math.max(0.78, distScale);
  const vy = Math.max(minVy, vel.vy);

  // If minVy extended the ball's hang time above flightTime, scale vx/vz proportionally so the ball lands on target
  let finalVx = vel.vx;
  let finalVz = vel.vz;
  if (vy > vel.vy + 0.05) {
    const dy = start.y - BALL_RADIUS;
    const estAirTime = (vy + Math.sqrt(Math.max(0, vy * vy + 2 * GRAVITY * dy))) / GRAVITY;
    if (estAirTime > flightTime * 1.04) {
      const airScale = flightTime / estAirTime;
      finalVx *= airScale;
      finalVz *= airScale;
    }
  }

  const speedKmh = Math.round(
    shotType === 'smash'
      ? Math.max(84, Math.min(124, Math.hypot(finalVx, vy, finalVz) * 12.8))
      : Math.hypot(finalVx, vy, finalVz) * 11.0
  );

  return {
    shotType,
    vx: finalVx,
    vy,
    vz: finalVz,
    spinX,
    spinY,
    speedKmh,
    isServe: false,
  };
}

export function chooseAiServe(difficulty: Difficulty): {
  x: number;
  y: number;
  z: number;
  decision: AiShotDecision;
} {
  const profile = AI_PROFILES[difficulty];
  const serveType =
    profile.serveVariety[Math.floor(Math.random() * profile.serveVariety.length)];
  const startX = (Math.random() * 2 - 1) * 0.44;
  const startY = 0.29;
  const startZ = TABLE_LENGTH - 0.08;

  let spinX = 0;
  let spinY = 0;
  if (serveType === 'topspin') spinY = 8.5;
  else if (serveType === 'backspin') spinY = -8.5;
  else if (serveType === 'sidespin_left') spinX = -9.5;
  else if (serveType === 'sidespin_right') spinX = 9.5;

  const targetX = (Math.random() * 2 - 1) * 0.45;
  const vel = solveServeVelocity(
    { x: startX, y: startY, z: startZ },
    targetX,
    'ai',
    spinX,
    spinY
  );

  return {
    x: startX,
    y: startY,
    z: startZ,
    decision: {
      shotType: serveType,
      vx: vel.vx,
      vy: vel.vy,
      vz: vel.vz,
      spinX,
      spinY,
      speedKmh: Math.round(Math.hypot(vel.vx, vel.vy, vel.vz) * 11.2),
      isServe: true,
    },
  };
}
