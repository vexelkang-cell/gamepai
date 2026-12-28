import test from 'node:test';
import assert from 'node:assert/strict';
import { BOARD_TILES, formatRupiah, getTile, JAIL_TILE_ID, PASS_START_REWARD } from './boardData';
import { CHANCE_CARDS, COMMUNITY_CARDS } from './cards';
import {
  applyDiceRoll,
  buildHouse,
  buyPendingProperty,
  calculateRent,
  canBuildHouse,
  checkWinCondition,
  confirmPayRent,
  createInitialState,
  declareBankruptcy,
  endTurn,
  executeTrade,
  getMortgageValue,
  getRankings,
  mortgageProperty,
  proposeTrade,
  redeemProperty,
  sellHouse,
} from './rules';
import { aiEvaluateTrade, aiShouldBuyProperty } from './ai';
import type { GameSettings } from './types';

function makeSettings(overrides?: Partial<GameSettings>): GameSettings {
  return {
    mode: 'local',
    startingBalance: 15_000_000,
    timeLimitMinutes: 0,
    passDevicePrivacy: false,
    players: [
      { id: 'p1', name: 'Budi', isAI: false, aiDifficulty: 'normal', color: '#d13c34', avatar: 'garuda' },
      { id: 'p2', name: 'Siti', isAI: true, aiDifficulty: 'normal', color: '#2364aa', avatar: 'komodo' },
      { id: 'p3', name: 'Andi', isAI: true, aiDifficulty: 'agresif', color: '#188663', avatar: 'wayang' },
    ],
    ...overrides,
  };
}

test('board has 40 tiles, all 20 requested Indonesian cities, and 20+20 cards', () => {
  assert.equal(BOARD_TILES.length, 40);
  const requiredCities = [
    'Jakarta', 'Bandung', 'Surabaya', 'Yogyakarta', 'Semarang',
    'Malang', 'Jombang', 'Kediri', 'Solo', 'Bali',
    'Lombok', 'Medan', 'Padang', 'Palembang', 'Makassar',
    'Manado', 'Pontianak', 'Balikpapan', 'Banjarmasin', 'Jayapura',
  ];
  const names = BOARD_TILES.map((t) => t.name);
  for (const city of requiredCities) {
    assert.ok(names.includes(city), `Missing city: ${city}`);
  }
  assert.ok(CHANCE_CARDS.length >= 20);
  assert.ok(COMMUNITY_CARDS.length >= 20);
});

test('formatRupiah formats Indonesian currency accurately', () => {
  assert.equal(formatRupiah(1_500_000), 'Rp1.500.000');
  assert.equal(formatRupiah(0), 'Rp0');
  assert.equal(formatRupiah(-500_000), '-Rp500.000');
  assert.equal(formatRupiah(20_000_000), 'Rp20.000.000');
});

test('rolling dice moves player, rewards passing MULAI, and grants extra turn on doubles', () => {
  let state = createInitialState(makeSettings());
  state.players[0].position = 38;
  const { state: afterMove, passedStart } = applyDiceRoll(state, [2, 2]);
  assert.equal(passedStart, true);
  assert.equal(afterMove.players[0].position, 2); // Dana Umum
  assert.equal(afterMove.players[0].cash, 15_000_000 + PASS_START_REWARD);
  assert.equal(afterMove.hasExtraTurn, true);
});

test('three consecutive doubles sends player straight to jail', () => {
  let state = createInitialState(makeSettings());
  state.players[0].consecutiveDoubles = 2;
  const { state: next } = applyDiceRoll(state, [4, 4]);
  assert.equal(next.players[0].inJail, true);
  assert.equal(next.players[0].position, JAIL_TILE_ID);
  assert.equal(next.hasExtraTurn, false);
});

test('buying property prevents double purchase and charges escalating rent', () => {
  let state = createInitialState(makeSettings());
  // Land on Palembang (1)
  const res = applyDiceRoll(state, [1, 0]);
  state = res.state;
  assert.equal(state.pendingAction?.type, 'buy_offer');
  state = buyPendingProperty(state);
  assert.equal(state.properties[1].ownerId, 'p1');
  assert.equal(state.players[0].cash, 15_000_000 - (getTile(1).price ?? 0));

  // Double rent when owning full Brown group (1 & 3)
  state.properties[3].ownerId = 'p1';
  const monoRent = calculateRent(state, 1, 5);
  assert.equal(monoRent, (getTile(1).rents?.[0] ?? 0) * 2);

  // Player 2 lands on Palembang -> pays rent
  state = endTurn(state);
  assert.equal(state.currentPlayerIndex, 1);
  state = applyDiceRoll(state, [1, 0]).state;
  assert.equal(state.pendingAction?.type, 'pay_rent');
  const p2Before = state.players[1].cash;
  const p1Before = state.players[0].cash;
  state = confirmPayRent(state);
  assert.equal(state.players[1].cash, p2Before - monoRent);
  assert.equal(state.players[0].cash, p1Before + monoRent);
});

test('building respects even rule up to hotel and mortgage/redeem work correctly', () => {
  let state = createInitialState(makeSettings());
  state.properties[1].ownerId = 'p1';
  state.properties[3].ownerId = 'p1';

  // Can build 1 house on 1
  assert.equal(canBuildHouse(state, 'p1', 1).ok, true);
  state = buildHouse(state, 'p1', 1);
  assert.equal(state.properties[1].houses, 1);

  // Cannot build 2nd house on 1 until 3 has 1 house
  assert.equal(canBuildHouse(state, 'p1', 1).ok, false);
  state = buildHouse(state, 'p1', 3);
  assert.equal(state.properties[3].houses, 1);

  // Build up to Hotel (5) on both
  for (let i = 0; i < 4; i++) {
    state = buildHouse(state, 'p1', 1);
    state = buildHouse(state, 'p1', 3);
  }
  assert.equal(state.properties[1].houses, 5);
  assert.equal(canBuildHouse(state, 'p1', 1).ok, false);

  // Sell down to 0, then mortgage & redeem
  for (let i = 0; i < 5; i++) {
    state = sellHouse(state, 'p1', 1);
    state = sellHouse(state, 'p1', 3);
  }
  const cashBeforeMortgage = state.players[0].cash;
  state = mortgageProperty(state, 'p1', 1);
  assert.equal(state.properties[1].mortgaged, true);
  assert.equal(state.players[0].cash, cashBeforeMortgage + getMortgageValue(1));

  state = redeemProperty(state, 'p1', 1);
  assert.equal(state.properties[1].mortgaged, false);
});

test('trade execution transfers properties and cash atomically', () => {
  let state = createInitialState(makeSettings());
  state.properties[37].ownerId = 'p1'; // Surabaya
  state.properties[39].ownerId = 'p2'; // Jakarta

  const proposed = proposeTrade(state, {
    fromPlayerId: 'p1',
    toPlayerId: 'p2',
    giveCash: 1_000_000,
    givePropertyIds: [37],
    requestCash: 0,
    requestPropertyIds: [39],
  });
  assert.equal(proposed.error, undefined);
  state = executeTrade(proposed.state);
  assert.equal(state.properties[39].ownerId, 'p1');
  assert.equal(state.properties[37].ownerId, 'p2');
  assert.equal(state.players[0].cash, 14_000_000);
  assert.equal(state.players[1].cash, 16_000_000);
});

test('AI evaluates buy and trade offers based on value and difficulty', () => {
  const state = createInitialState(makeSettings());
  assert.equal(aiShouldBuyProperty(state, state.players[1], 1, () => 0.1), true);

  state.properties[1].ownerId = 'p2';
  const trade = {
    id: 't1',
    fromPlayerId: 'p1',
    toPlayerId: 'p2',
    giveCash: 1_200_000,
    givePropertyIds: [],
    requestCash: 0,
    requestPropertyIds: [1],
    status: 'pending' as const,
  };
  const evalRes = aiEvaluateTrade(state, trade);
  assert.equal(evalRes.decision, 'accept');
});

test('bankruptcy and time limit trigger accurate victory rankings', () => {
  let state = createInitialState(makeSettings());
  state.properties[39].ownerId = 'p1';
  state = declareBankruptcy(state, 'p2', 'p1');
  assert.equal(state.players[1].bankrupt, true);
  assert.notEqual(state.phase, 'game_over');

  state = declareBankruptcy(state, 'p3', null);
  assert.equal(state.phase, 'game_over');
  assert.equal(state.winnerId, 'p1');
  assert.equal(state.winReason, 'last_standing');

  const rankings = getRankings(state);
  assert.equal(rankings[0].playerId, 'p1');

  // Time limit check
  let timed = createInitialState(makeSettings({ timeLimitMinutes: 15 }));
  timed.players[2].cash = 50_000_000;
  timed = checkWinCondition(timed, (timed.endsAt ?? 0) + 1000);
  assert.equal(timed.phase, 'game_over');
  assert.equal(timed.winReason, 'time_up');
  assert.equal(timed.winnerId, 'p3');
});

test('incoming payment notices are recorded for player-to-player rent and bankruptcy transfers, not bank tax', () => {
  let state = createInitialState(makeSettings());
  state.properties[1].ownerId = 'p1'; // Palembang
  // Bank tax tile (4) should NOT emit incoming player payment notice
  state = endTurn(state); // p2
  state = applyDiceRoll(state, [3, 1]).state;
  assert.equal(state.lastIncomingPayments?.length ?? 0, 0);

  // p3 lands on Palembang owned by p1 -> pays rent
  state = endTurn(state); // p3
  state = applyDiceRoll(state, [1, 0]).state;
  assert.equal(state.pendingAction?.type, 'pay_rent');
  const expectedRent = state.pendingAction?.amount ?? 0;
  state = confirmPayRent(state);
  assert.equal(state.lastIncomingPayments?.length, 1);
  const notice = state.lastIncomingPayments![0];
  assert.equal(notice.toPlayerId, 'p1');
  assert.equal(notice.fromPlayerName, 'Andi');
  assert.equal(notice.amount, expectedRent);
  assert.equal(notice.kind, 'rent');
  assert.ok(notice.reason.includes('Palembang'));
  assert.ok(!notice.reason.includes('kepada'));

  // Bankruptcy cash transfer to creditor player emits notice
  state.players[2].cash = 500_000;
  state = declareBankruptcy(state, 'p3', 'p1');
  const last = state.lastIncomingPayments![state.lastIncomingPayments!.length - 1];
  assert.equal(last.toPlayerId, 'p1');
  assert.equal(last.amount, 500_000);
  assert.equal(last.kind, 'bankrupt');
});
