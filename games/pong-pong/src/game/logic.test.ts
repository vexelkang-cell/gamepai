import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCameraConfig,
  createInitialBall,
  isInsideTable,
  project3D,
  stepBallPhysics,
} from './physics';
import { analyzeGesture, computePlayerShotLaunch } from './gesture';
import {
  awardPoint,
  computeCurrentServer,
  createInitialMatchScore,
} from './scoring';
import {
  AI_PROFILES,
  chooseAiReturnShot,
  chooseAiServe,
  createAiBrain,
  updateAiMovement,
} from './ai';
import { AI_BASE_Z, HALF_TABLE_WIDTH, NET_Z, PaddleState, TABLE_LENGTH } from './types';

test('perspective projection renders far edge narrower than near edge', () => {
  const cam = buildCameraConfig(390, 844);
  const nearL = project3D(-HALF_TABLE_WIDTH, 0, 0, cam);
  const nearR = project3D(HALF_TABLE_WIDTH, 0, 0, cam);
  const farL = project3D(-HALF_TABLE_WIDTH, 0, TABLE_LENGTH, cam);
  const farR = project3D(HALF_TABLE_WIDTH, 0, TABLE_LENGTH, cam);

  const nearWidth = nearR.x - nearL.x;
  const farWidth = farR.x - farL.x;

  assert.equal(nearL.visible && farL.visible, true);
  assert.ok(nearWidth > farWidth * 1.4, `Expected strong perspective, got near=${nearWidth} far=${farWidth}`);
  assert.ok(nearL.y > farL.y, 'Near baseline should sit lower on screen than far baseline');
});

test('ball scales smaller when further from player camera', () => {
  const cam = buildCameraConfig(390, 844);
  const near = project3D(0, 0.2, 0.2, cam);
  const far = project3D(0, 0.2, 2.5, cam);
  assert.ok(near.scale > far.scale * 1.4);
});

test('gesture recognition accurately separates smash vs topspin vs backspin vs sidespin', () => {
  // Fast short straight upward flick -> SMASH
  const smash = analyzeGesture([
    { x: 180, y: 580, t: 0 },
    { x: 181, y: 540, t: 32 },
    { x: 182, y: 495, t: 62 },
  ]);
  assert.equal(smash.shotType, 'smash');

  // Controlled brushing upward stroke -> TOPSPIN
  const topspin = analyzeGesture([
    { x: 160, y: 600, t: 0 },
    { x: 175, y: 555, t: 60 },
    { x: 182, y: 515, t: 120 },
    { x: 180, y: 485, t: 175 },
  ]);
  assert.equal(topspin.shotType, 'topspin');

  // Downward chop -> BACKSPIN
  const backspin = analyzeGesture([
    { x: 180, y: 480, t: 0 },
    { x: 182, y: 530, t: 55 },
    { x: 184, y: 585, t: 110 },
  ]);
  assert.equal(backspin.shotType, 'backspin');

  // Leftward sweep -> SIDESPIN KIRI
  const sideLeft = analyzeGesture([
    { x: 260, y: 540, t: 0 },
    { x: 205, y: 536, t: 50 },
    { x: 150, y: 530, t: 100 },
  ]);
  assert.equal(sideLeft.shotType, 'sidespin_left');

  // Rightward sweep -> SIDESPIN KANAN
  const sideRight = analyzeGesture([
    { x: 140, y: 540, t: 0 },
    { x: 195, y: 535, t: 50 },
    { x: 255, y: 528, t: 100 },
  ]);
  assert.equal(sideRight.shotType, 'sidespin_right');

  // Gentle movement -> NORMAL
  const normal = analyzeGesture([
    { x: 180, y: 540, t: 0 },
    { x: 186, y: 532, t: 90 },
  ]);
  assert.equal(normal.shotType, 'normal');
});

test('sidespin curves trajectory laterally in opposite directions', () => {
  const leftBall = createInitialBall();
  leftBall.active = true;
  leftBall.x = 0;
  leftBall.y = 0.4;
  leftBall.z = 0.2;
  leftBall.vx = 0;
  leftBall.vy = 2.0;
  leftBall.vz = 4.0;
  leftBall.spinX = -12;

  const rightBall = { ...leftBall, spinX: 12 };

  for (let i = 0; i < 60; i++) {
    stepBallPhysics(leftBall, 1 / 120, i / 120);
    stepBallPhysics(rightBall, 1 / 120, i / 120);
  }

  assert.ok(leftBall.x < -0.1, `Expected left curve, got x=${leftBall.x}`);
  assert.ok(rightBall.x > 0.1, `Expected right curve, got x=${rightBall.x}`);
});

test('topspin kicks forward faster than backspin after table bounce', () => {
  const topBall = createInitialBall();
  topBall.active = true;
  topBall.x = 0;
  topBall.y = 0.22;
  topBall.z = 1.8;
  topBall.vx = 0;
  topBall.vy = -1.9;
  topBall.vz = 3.5;
  topBall.spinY = 12;

  const backBall = { ...topBall, spinY: -12 };

  for (let i = 0; i < 40; i++) {
    stepBallPhysics(topBall, 1 / 120, i / 120);
    stepBallPhysics(backBall, 1 / 120, i / 120);
  }

  assert.ok(
    topBall.vz > backBall.vz + 1.0,
    `Expected topspin forward kick > backspin brake: top=${topBall.vz} back=${backBall.vz}`
  );
});

test('low ball hits the net and rebounds', () => {
  const ball = createInitialBall();
  ball.active = true;
  ball.x = 0;
  ball.y = 0.08;
  ball.z = NET_Z - 0.08;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 4.0;

  let hitNet = false;
  for (let i = 0; i < 30; i++) {
    const events = stepBallPhysics(ball, 1 / 120, i / 120);
    if (events.some((e) => e.type === 'net_hit')) {
      hitNet = true;
      break;
    }
  }

  assert.equal(hitNet, true);
  assert.equal(ball.touchedNet, true);
  assert.ok(ball.vz < 0, 'Ball hitting middle of net should bounce backward');
});

test('player legal serve bounces on own side first and clears net into AI side', () => {
  const gesture = analyzeGesture([
    { x: 180, y: 600, t: 0 },
    { x: 182, y: 540, t: 60 },
    { x: 180, y: 490, t: 120 },
  ]);
  const launch = computePlayerShotLaunch({ x: 0.1, y: 0.28, z: 0.1 }, gesture, true);

  const ball = createInitialBall();
  ball.active = true;
  ball.isServe = true;
  ball.lastHitter = 'player';
  ball.x = 0.1;
  ball.y = 0.28;
  ball.z = 0.09;
  ball.vx = launch.vx;
  ball.vy = launch.vy;
  ball.vz = launch.vz;
  ball.spinX = launch.spinX;
  ball.spinY = launch.spinY;

  let firstBounceSide: string | null = null;
  let bouncedAiSide = false;
  for (let i = 0; i < 240; i++) {
    const events = stepBallPhysics(ball, 1 / 180, i / 180);
    for (const ev of events) {
      if (ev.type === 'bounce_table') {
        if (!firstBounceSide) firstBounceSide = ev.side ?? null;
        if (ev.side === 'ai') bouncedAiSide = true;
      }
      assert.notEqual(ev.type, 'wrong_serve_bounce', 'Serve should not bounce on opponent side first');
    }
  }

  assert.equal(firstBounceSide, 'player');
  assert.equal(bouncedAiSide, true, 'Legal serve must bounce on AI half after crossing net');
});

test('AI serves across all spin types bounce on AI side first and clear net into player side', () => {
  for (let trial = 0; trial < 20; trial++) {
    const serve = chooseAiServe('hard');
    const ball = createInitialBall();
    ball.active = true;
    ball.isServe = true;
    ball.lastHitter = 'ai';
    ball.x = serve.x;
    ball.y = serve.y;
    ball.z = serve.z;
    ball.vx = serve.decision.vx;
    ball.vy = serve.decision.vy;
    ball.vz = serve.decision.vz;
    ball.spinX = serve.decision.spinX;
    ball.spinY = serve.decision.spinY;

    let firstBounceSide: string | null = null;
    let bouncedPlayerSide = false;
    for (let i = 0; i < 260; i++) {
      const events = stepBallPhysics(ball, 1 / 180, i / 180);
      for (const ev of events) {
        if (ev.type === 'bounce_table') {
          if (!firstBounceSide) firstBounceSide = ev.side ?? null;
          if (ev.side === 'player') bouncedPlayerSide = true;
        }
        assert.notEqual(ev.type, 'wrong_serve_bounce');
      }
    }
    assert.equal(firstBounceSide, 'ai', `Trial ${trial} (${serve.decision.shotType}) first bounce`);
    assert.equal(bouncedPlayerSide, true, `Trial ${trial} (${serve.decision.shotType}) should land on player side`);
  }
});

test('scoring enforces 11-pt win-by-2, deuce, serve rotation, and best-of-3 match', () => {
  assert.equal(computeCurrentServer(0, 0, 'player'), 'player');
  assert.equal(computeCurrentServer(1, 0, 'player'), 'player');
  assert.equal(computeCurrentServer(1, 1, 'player'), 'ai');
  assert.equal(computeCurrentServer(2, 1, 'player'), 'ai');
  assert.equal(computeCurrentServer(10, 10, 'player'), 'player');
  assert.equal(computeCurrentServer(11, 10, 'player'), 'ai');
  assert.equal(computeCurrentServer(11, 11, 'player'), 'player');

  let score = createInitialMatchScore(3);
  for (let i = 0; i < 10; i++) {
    score = awardPoint(score, 'player', 'Poin').score;
    score = awardPoint(score, 'ai', 'Poin').score;
  }
  assert.equal(score.isDeuce, true);
  assert.equal(score.playerGames, 0);

  // Win by 1 does NOT end the game
  score = awardPoint(score, 'player', 'Poin').score;
  assert.equal(score.playerGames, 0);
  assert.equal(score.isGamePoint, true);

  // Win by 2 wins game 1 and alternates server to AI
  const g1 = awardPoint(score, 'player', 'Poin');
  assert.equal(g1.gameWonBy, 'player');
  assert.equal(g1.score.playerGames, 1);
  assert.equal(g1.score.playerPoints, 0);
  assert.equal(g1.score.server, 'ai');

  // Win game 2 -> wins Best of 3 match
  let s2 = g1.score;
  let lastResult = g1;
  for (let i = 0; i < 11; i++) {
    lastResult = awardPoint(s2, 'player', 'Smash!');
    s2 = lastResult.score;
  }
  assert.equal(lastResult.matchWonBy, 'player');
  assert.equal(s2.matchWinner, 'player');
});

test('AI difficulty profiles scale monotonically from easy to hard', () => {
  assert.ok(AI_PROFILES.easy.moveSpeed < AI_PROFILES.medium.moveSpeed);
  assert.ok(AI_PROFILES.medium.moveSpeed < AI_PROFILES.hard.moveSpeed);
  assert.ok(AI_PROFILES.easy.reactionDelay > AI_PROFILES.medium.reactionDelay);
  assert.ok(AI_PROFILES.medium.reactionDelay > AI_PROFILES.hard.reactionDelay);
  assert.ok(AI_PROFILES.easy.spinReadAccuracy < AI_PROFILES.hard.spinReadAccuracy);
  assert.ok(AI_PROFILES.easy.unforcedErrorChance > AI_PROFILES.hard.unforcedErrorChance);
});

test('table bounds check distinguishes in vs out accurately', () => {
  assert.equal(isInsideTable(0, 1.37), true);
  assert.equal(isInsideTable(HALF_TABLE_WIDTH + 0.25, 1.37), false);
  assert.equal(isInsideTable(0, -0.3), false);
});

test('short ball returned close to the net clears net and lands on AI half', () => {
  const gesture = analyzeGesture([
    { x: 180, y: 420, t: 0 },
    { x: 181, y: 390, t: 60 },
    { x: 182, y: 360, t: 120 },
  ]);
  const launch = computePlayerShotLaunch({ x: 0.05, y: 0.22, z: 0.95 }, gesture, false);

  const ball = createInitialBall();
  ball.active = true;
  ball.isServe = false;
  ball.lastHitter = 'player';
  ball.x = 0.05;
  ball.y = 0.22;
  ball.z = 0.95;
  ball.vx = launch.vx;
  ball.vy = launch.vy;
  ball.vz = launch.vz;
  ball.spinX = launch.spinX;
  ball.spinY = launch.spinY;

  let bouncedAiSide = false;
  let hitNet = false;
  for (let i = 0; i < 200; i++) {
    for (const ev of stepBallPhysics(ball, 1 / 180, i / 180)) {
      if (ev.type === 'net_hit') hitNet = true;
      if (ev.type === 'bounce_table' && ev.side === 'ai') bouncedAiSide = true;
    }
  }

  assert.equal(hitNet, false, 'Short net return should clear the net cleanly');
  assert.equal(bouncedAiSide, true, 'Short net return must land inside AI half instead of sailing long');
});

test('AI steps forward to reach heavy player backspin and returns it cleanly over the net', () => {
  const gesture = analyzeGesture([
    { x: 180, y: 460, t: 0 },
    { x: 182, y: 525, t: 45 },
    { x: 184, y: 605, t: 95 },
  ]);
  assert.equal(gesture.shotType, 'backspin');

  for (const difficulty of ['medium', 'hard'] as const) {
    let returnsMade = 0;
    let steppedForwardCount = 0;
    const trials = 10;

    for (let trial = 0; trial < trials; trial++) {
      const launch = computePlayerShotLaunch({ x: 0.05, y: 0.24, z: 0.12 }, gesture, false);
      const ball = createInitialBall();
      ball.active = true;
      ball.isServe = false;
      ball.lastHitter = 'player';
      ball.lastShotType = 'backspin';
      ball.x = 0.05;
      ball.y = 0.24;
      ball.z = 0.12;
      ball.vx = launch.vx;
      ball.vy = launch.vy;
      ball.vz = launch.vz;
      ball.spinX = launch.spinX;
      ball.spinY = launch.spinY;

      const brain = createAiBrain();
      brain.shouldMissIntentional = false;
      const aiPaddle: PaddleState = {
        x: 0,
        y: 0.24,
        z: AI_BASE_Z,
        targetX: 0,
        targetY: 0.24,
        vx: 0,
        vy: 0,
        tiltX: 0,
        tiltZ: 0,
        swingTimer: 0,
        swingDuration: 0.22,
        swingShot: 'normal',
        swingSide: 'forehand',
        hitFlash: 0,
        pointerActive: false,
      };

      const dt = 1 / 180;
      let hitBack = false;
      let minAiZ = AI_BASE_Z;
      for (let i = 0; i < 360; i++) {
        const elapsed = i * dt;
        const events = stepBallPhysics(ball, dt, elapsed);
        if (events.some((e) => e.type === 'double_bounce' || e.type === 'out')) {
          break;
        }
        updateAiMovement(brain, aiPaddle, ball, difficulty, 1, elapsed, dt);
        // Disable random intentional miss so this test checks reachability & return physics
        brain.shouldMissIntentional = false;
        if (aiPaddle.z < minAiZ) minAiZ = aiPaddle.z;

        const isShortBackspin =
          ball.bouncesAiSide >= 1 && (ball.lastShotType === 'backspin' || ball.spinY < -2.5);
        const inAiDepth =
          (ball.z >= aiPaddle.z - 0.2 && ball.z <= aiPaddle.z + 0.16) ||
          (isShortBackspin && Math.abs(ball.z - aiPaddle.z) <= 0.32);
        const dx = Math.abs(ball.x - aiPaddle.x);
        const dy = Math.abs(ball.y - aiPaddle.y);
        if (
          ball.z >= NET_Z + 0.18 &&
          ball.bouncesAiSide >= 1 &&
          inAiDepth &&
          dx <= (isShortBackspin ? 0.21 : 0.165) &&
          dy <= (isShortBackspin ? 0.23 : 0.195)
        ) {
          const decision = chooseAiReturnShot(ball, difficulty, 0);
          ball.vx = decision.vx;
          ball.vy = decision.vy;
          ball.vz = decision.vz;
          ball.spinX = decision.spinX;
          ball.spinY = decision.spinY;
          ball.lastHitter = 'ai';
          ball.bouncesAiSide = 0;
          ball.bouncesPlayerSide = 0;
          ball.bouncesSinceHit = 0;
          hitBack = true;
          break;
        }
      }

      if (minAiZ < AI_BASE_Z - 0.15) steppedForwardCount += 1;
      if (hitBack) {
        let clearedAndLanded = false;
        let hitNet = false;
        for (let j = 0; j < 260; j++) {
          for (const ev of stepBallPhysics(ball, dt, 2 + j * dt)) {
            if (ev.type === 'net_hit') hitNet = true;
            if (ev.type === 'bounce_table' && ev.side === 'player') clearedAndLanded = true;
          }
          if (clearedAndLanded || hitNet) break;
        }
        if (!hitNet && clearedAndLanded) returnsMade += 1;
      }
    }

    assert.ok(
      steppedForwardCount >= 8,
      `Expected ${difficulty} AI to step forward for backspin in >=8/10 trials, got ${steppedForwardCount}`
    );
    assert.ok(
      returnsMade >= 8,
      `Expected ${difficulty} AI to cleanly return backspin in >=8/10 trials, got ${returnsMade}`
    );
  }
});
