import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, getTotalCheckpoints } from './levels';
import {
  computeCourseProgress,
  computeHammerState,
  computeSwingingBarState,
  createInitialPlayerState,
  PHYSICS,
  respawnPlayerAtCheckpoint,
  stepPlayerSimulation,
  updateRuntimePlatforms,
} from './physics';
import {
  computeMedal,
  createDefaultSaveData,
  formatTime,
  recordLevelCompletion,
} from './storage';
import type { InputState, RuntimePlatformState } from './types';

function neutralInput(overrides: Partial<InputState> = {}): InputState {
  return {
    moveX: 0,
    moveY: 0,
    sprint: false,
    grab: false,
    jumpHeld: false,
    jumpJustPressed: false,
    jumpJustReleased: false,
    ...overrides,
  };
}

function initRuntimePlatforms(levelIndex: number): RuntimePlatformState[] {
  return LEVELS[levelIndex].platforms.map((def) => ({
    def,
    x: def.x,
    y: def.y,
    z: def.z,
    dx: 0,
    dy: 0,
    dz: 0,
  }));
}

test('formatTime renders mm:ss.t cleanly', () => {
  assert.equal(formatTime(0), '00:00.0');
  assert.equal(formatTime(12.37), '00:12.3');
  assert.equal(formatTime(75.8), '01:15.8');
});

test('computeMedal respects gold, silver, bronze thresholds', () => {
  const lvl = LEVELS[0];
  assert.equal(computeMedal(lvl.goldTime - 2, lvl), 'gold');
  assert.equal(computeMedal(lvl.goldTime, lvl), 'gold');
  assert.equal(computeMedal(lvl.goldTime + 1, lvl), 'silver');
  assert.equal(computeMedal(lvl.silverTime + 1, lvl), 'bronze');
  assert.equal(computeMedal(lvl.bronzeTime + 25, lvl), 'bronze');
});

test('recordLevelCompletion saves best time, upgrades medal, and unlocks next level', () => {
  const base = createDefaultSaveData();
  assert.equal(base.levels[1].unlocked, true);
  assert.equal(base.levels[2].unlocked, false);

  const first = recordLevelCompletion(base, 1, 44, 'silver', LEVELS.length);
  assert.equal(first.isNewRecord, true);
  assert.equal(first.unlockedNext, true);
  assert.equal(first.next.levels[1].bestTime, 44);
  assert.equal(first.next.levels[1].medal, 'silver');
  assert.equal(first.next.levels[2].unlocked, true);

  // Slower run should not overwrite best time or downgrade medal
  const slower = recordLevelCompletion(first.next, 1, 58, 'bronze', LEVELS.length);
  assert.equal(slower.isNewRecord, false);
  assert.equal(slower.next.levels[1].bestTime, 44);
  assert.equal(slower.next.levels[1].medal, 'silver');

  // Faster run upgrades both
  const faster = recordLevelCompletion(slower.next, 1, 26, 'gold', LEVELS.length);
  assert.equal(faster.isNewRecord, true);
  assert.equal(faster.next.levels[1].bestTime, 26);
  assert.equal(faster.next.levels[1].medal, 'gold');
});

test('all 3 levels exist and collectively include all 8 requested obstacle types', () => {
  assert.equal(LEVELS.length, 3);
  const allKinds = new Set<string>();
  for (const lvl of LEVELS) {
    assert.ok(getTotalCheckpoints(lvl) >= 2, `Level ${lvl.id} needs >= 2 checkpoints`);
    for (const p of lvl.platforms) allKinds.add(p.kind);
  }
  const required = [
    'jump_pad',
    'swinging_bar',
    'balance_bridge',
    'rotating_beam',
    'moving_platform',
    'climbing_wall',
    'giant_hammer',
    'final_jump',
    'checkpoint',
    'finish',
  ];
  for (const kind of required) {
    assert.ok(allKinds.has(kind), `Missing obstacle kind: ${kind}`);
  }
});

test('player moves forward on start deck and survives idle without falling', () => {
  const level = LEVELS[0];
  const platforms = initRuntimePlatforms(0);
  const player = createInitialPlayerState(level);

  // Idle for 2 seconds
  for (let i = 0; i < 60; i++) {
    const ev = stepPlayerSimulation(player, neutralInput(), 1 / 30, level, platforms, [], [], i / 30);
    assert.equal(ev.splashed, false);
  }
  assert.equal(player.grounded, true);
  assert.equal(player.splashed, false);

  const startZ = player.z;
  // Walk forward for 0.3s
  for (let i = 0; i < 12; i++) {
    stepPlayerSimulation(player, neutralInput({ moveY: 1 }), 1 / 40, level, platforms, [], [], i / 40);
  }
  assert.ok(player.z < startZ - 1.0, 'Player should advance toward -Z');
  assert.ok(computeCourseProgress(player.z, 1.0, level.finishZ) > 0);
});

test('player jump clears a gap and water splash triggers when falling below surface', () => {
  const level = LEVELS[0];
  const platforms = initRuntimePlatforms(0);
  const player = createInitialPlayerState(level);

  const evJump = stepPlayerSimulation(
    player,
    neutralInput({ moveY: 1, sprint: true, jumpJustPressed: true, jumpHeld: true }),
    0.016,
    level,
    platforms,
    [],
    [],
    0
  );
  assert.equal(evJump.jumped, true);
  assert.equal(player.grounded, false);
  assert.ok(player.vy > 8);

  // Walk far off the side into water
  player.x = 20;
  player.grounded = false;
  player.standingPlatformId = null;
  let splashed = false;
  for (let i = 0; i < 60; i++) {
    const ev = stepPlayerSimulation(player, neutralInput(), 0.03, level, platforms, [], [], i * 0.03);
    if (ev.splashed) {
      splashed = true;
      break;
    }
  }
  assert.equal(splashed, true);
  assert.equal(player.splashed, true);
  assert.equal(player.falls, 1);

  // Respawn returns cleanly to spawn
  respawnPlayerAtCheckpoint(player);
  assert.equal(player.splashed, false);
  assert.equal(player.x, player.spawnX);
  assert.equal(player.z, player.spawnZ);
});

test('moving platform carries standing player without slipping off', () => {
  const level = LEVELS[0];
  const platforms = initRuntimePlatforms(0);
  const mov = platforms.find((p) => p.def.kind === 'moving_platform')!;
  assert.ok(mov);

  const player = createInitialPlayerState(level);
  player.x = mov.x;
  player.y = mov.y;
  player.z = mov.z;
  player.grounded = true;
  player.standingPlatformId = mov.def.id;

  const initialX = player.x;
  for (let i = 1; i <= 25; i++) {
    const t = i * 0.04;
    updateRuntimePlatforms(platforms, t);
    stepPlayerSimulation(player, neutralInput(), 0.04, level, platforms, [], [], t);
  }
  assert.ok(Math.abs(player.x - mov.x) < 0.05, 'Player should move with platform');
  assert.ok(Math.abs(player.x - initialX) > 1.0, 'Moving platform should displace player horizontally');
});

test('rotating beam knocks player sideways when colliding at beam height', () => {
  const level = LEVELS[0];
  const platforms = initRuntimePlatforms(0);
  const beam = level.rotatingBeams[0];
  const player = createInitialPlayerState(level);

  // At t=0, arm angle = beam.phase
  const angle = beam.phase;
  player.x = beam.x + Math.cos(angle) * 2.0;
  player.z = beam.z + Math.sin(angle) * 2.0;
  player.y = beam.y - 0.55;
  player.grounded = true;
  player.standingPlatformId = 'l1_rot_deck';
  player.invulnTimer = 0;

  const ev = stepPlayerSimulation(player, neutralInput(), 0.016, level, platforms, [], [], 0);
  assert.equal(ev.hitHazard, true);
  assert.ok(player.knockbackTimer > 0);
  assert.ok(Math.hypot(player.vx, player.vz) > 5);
});

test('giant hammer knocks player off deck on collision', () => {
  const level = LEVELS[0];
  const platforms = initRuntimePlatforms(0);
  const hammer = level.giantHammers[0];
  const hammerState = computeHammerState(hammer, 0);
  const player = createInitialPlayerState(level);

  player.x = hammerState.worldX;
  player.y = hammerState.worldY - 0.5;
  player.z = hammerState.worldZ;
  player.invulnTimer = 0;

  const ev = stepPlayerSimulation(player, neutralInput(), 0.016, level, platforms, [], [hammerState], 0);
  assert.equal(ev.hitHazard, true);
  assert.ok(Math.abs(player.vx) > 6);
});

test('swinging bar grab and climbing wall vault work end-to-end', () => {
  const level = LEVELS[1];
  const platforms = initRuntimePlatforms(1);
  const barDef = level.swingingBars[0];
  const barState = computeSwingingBarState(barDef, 0);
  const player = createInitialPlayerState(level);

  // Position near swinging bar and hold grab
  player.x = barState.worldX;
  player.y = barState.worldY - 1.4;
  player.z = barState.worldZ;
  player.grounded = false;

  const grabEv = stepPlayerSimulation(player, neutralInput({ grab: true }), 0.016, level, platforms, [barState], [], 0);
  assert.equal(grabEv.grabbedBar, true);
  assert.equal(player.grabbingBarId, barDef.id);

  // Jump release launches forward
  const releaseEv = stepPlayerSimulation(
    player,
    neutralInput({ grab: true, jumpJustPressed: true }),
    0.016,
    level,
    platforms,
    [barState],
    [],
    0.016
  );
  assert.equal(releaseEv.releasedBar, true);
  assert.equal(player.grabbingBarId, null);
  assert.ok(player.vz < -5);

  // Test climbing wall latch and vault over top
  const wall = level.climbingWalls[0];
  player.x = wall.x;
  player.y = wall.topY - 0.5;
  player.z = wall.z + 0.5;
  player.barCooldown = 0;
  const wallGrab = stepPlayerSimulation(player, neutralInput({ grab: true, moveY: 1 }), 0.016, level, platforms, [barState], [], 0.1);
  assert.equal(wallGrab.grabbedWall, true);
  assert.equal(player.climbingWallId, wall.id);

  let vaulted = false;
  for (let i = 0; i < 30; i++) {
    const ev = stepPlayerSimulation(player, neutralInput({ grab: true, moveY: 1 }), 0.03, level, platforms, [barState], [], 0.2 + i * 0.03);
    if (ev.vaultedWall) {
      vaulted = true;
      break;
    }
  }
  assert.equal(vaulted, true);
  assert.ok(player.y >= wall.topY);
});

test('checkpoint saves respawn and reaching finish triggers victory', () => {
  const level = LEVELS[0];
  const platforms = initRuntimePlatforms(0);
  const cp1 = platforms.find((p) => p.def.kind === 'checkpoint')!;
  const finish = platforms.find((p) => p.def.kind === 'finish')!;
  const player = createInitialPlayerState(level);

  player.x = cp1.x;
  player.y = cp1.y + 0.05;
  player.z = cp1.z;
  player.vy = -1;
  const cpEv = stepPlayerSimulation(player, neutralInput(), 0.016, level, platforms, [], [], 1.0);
  assert.equal(cpEv.checkpointReached, 1);
  assert.equal(player.checkpointIndex, 1);
  assert.equal(player.spawnZ, cp1.z);

  player.x = finish.x;
  player.y = finish.y + 0.05;
  player.z = finish.z;
  player.vy = -1;
  const finEv = stepPlayerSimulation(player, neutralInput(), 0.016, level, platforms, [], [], 2.0);
  assert.equal(finEv.finished, true);
  assert.equal(player.finished, true);
  assert.equal(PHYSICS.MAX_DT, 0.05);
});
