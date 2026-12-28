import { GROUP_TILES, JAIL_BAIL_AMOUNT, getTile } from './boardData';
import {
  buildHouse,
  canBuildHouse,
  canMortgage,
  canSellHouse,
  getMortgageValue,
  getPlayerById,
  getPlayerOwnedTileIds,
  mortgageProperty,
  sellHouse,
} from './rules';
import type { AIDifficulty, GameState, PlayerState, TradeOffer } from './types';

function difficultyConfig(diff: AIDifficulty) {
  switch (diff) {
    case 'pemula':
      return {
        buyReserve: 1_500_000,
        buyChance: 0.72,
        buildReserve: 2_500_000,
        jailPayThreshold: 4_000_000,
        tradeMarkup: 1.25,
        aggression: 0.4,
      };
    case 'normal':
      return {
        buyReserve: 900_000,
        buyChance: 0.88,
        buildReserve: 1_800_000,
        jailPayThreshold: 2_500_000,
        tradeMarkup: 1.12,
        aggression: 0.65,
      };
    case 'sulit':
      return {
        buyReserve: 600_000,
        buyChance: 0.96,
        buildReserve: 1_200_000,
        jailPayThreshold: 1_800_000,
        tradeMarkup: 1.05,
        aggression: 0.8,
      };
    case 'agresif':
      return {
        buyReserve: 300_000,
        buyChance: 0.99,
        buildReserve: 800_000,
        jailPayThreshold: 1_200_000,
        tradeMarkup: 1.0,
        aggression: 0.95,
      };
  }
}

export function aiShouldLeaveJail(state: GameState, player: PlayerState): 'card' | 'pay' | 'roll' {
  if (player.getOutOfJailCards > 0) return 'card';
  const cfg = difficultyConfig(player.aiDifficulty);
  const ownedCount = getPlayerOwnedTileIds(state, player.id).length;
  const totalOwned = Object.values(state.properties).filter((p) => p.ownerId !== null).length;
  // Late game with many owned properties, staying in jail can be safer
  if (player.aiDifficulty === 'sulit' && totalOwned > 18 && ownedCount < 4) {
    return 'roll';
  }
  if (player.cash >= cfg.jailPayThreshold && player.cash >= JAIL_BAIL_AMOUNT + cfg.buyReserve) {
    return 'pay';
  }
  return 'roll';
}

export function aiShouldBuyProperty(
  state: GameState,
  player: PlayerState,
  tileId: number,
  rng: () => number = Math.random,
): boolean {
  const tile = getTile(tileId);
  const price = tile.price ?? 0;
  if (player.cash < price) return false;

  const cfg = difficultyConfig(player.aiDifficulty);
  let completesGroup = false;
  let blocksOpponent = false;

  if (tile.group) {
    const gIds = GROUP_TILES[tile.group];
    const others = gIds.filter((id) => id !== tileId);
    const mine = others.filter((id) => state.properties[id]?.ownerId === player.id).length;
    if (mine === others.length) completesGroup = true;
    const oppOwned = others.filter(
      (id) => state.properties[id]?.ownerId && state.properties[id]?.ownerId !== player.id,
    ).length;
    if (oppOwned >= 1) blocksOpponent = true;
  }

  if (completesGroup && player.cash >= price) return true;
  if (blocksOpponent && player.aiDifficulty !== 'pemula' && player.cash - price >= 200_000) {
    return true;
  }

  if (player.cash - price < cfg.buyReserve) {
    return rng() < (player.aiDifficulty === 'agresif' ? 0.5 : 0.15);
  }
  return rng() < cfg.buyChance;
}

export function aiRaiseCash(stateInput: GameState, playerId: string, needed: number): GameState {
  let state = stateInput;
  let safety = 0;

  while (safety < 60) {
    safety += 1;
    const player = getPlayerById(state, playerId);
    if (!player || player.cash >= needed) break;

    // 1. Sell houses first (even rule respected)
    const owned = getPlayerOwnedTileIds(state, playerId);
    const sellable = owned.filter((tid) => canSellHouse(state, playerId, tid));
    if (sellable.length > 0) {
      sellable.sort((a, b) => (getTile(b).houseCost ?? 0) - (getTile(a).houseCost ?? 0));
      state = sellHouse(state, playerId, sellable[0]);
      continue;
    }

    // 2. Mortgage lowest-value properties first (non-group before group)
    const mortgageable = owned.filter((tid) => canMortgage(state, playerId, tid));
    if (mortgageable.length > 0) {
      mortgageable.sort((a, b) => getMortgageValue(a) - getMortgageValue(b));
      state = mortgageProperty(state, playerId, mortgageable[0]);
      continue;
    }

    break;
  }

  return state;
}

export function aiBuildStep(stateInput: GameState, playerId: string): GameState {
  let state = stateInput;
  const player = getPlayerById(state, playerId);
  if (!player || player.bankrupt) return state;

  const cfg = difficultyConfig(player.aiDifficulty);
  const owned = getPlayerOwnedTileIds(state, playerId);

  let builds = 0;
  while (builds < 3) {
    const candidates = owned.filter((tid) => {
      const check = canBuildHouse(state, playerId, tid);
      if (!check.ok) return false;
      const cost = getTile(tid).houseCost ?? 0;
      return player.cash - cost >= cfg.buildReserve;
    });
    if (candidates.length === 0) break;
    // Prefer higher rent-group cities
    candidates.sort((a, b) => (getTile(b).price ?? 0) - (getTile(a).price ?? 0));
    state = buildHouse(state, playerId, candidates[0]);
    const updatedPlayer = getPlayerById(state, playerId);
    if (!updatedPlayer || updatedPlayer.cash < cfg.buildReserve) break;
    builds += 1;
  }

  return state;
}

export function estimatePropertyValue(
  state: GameState,
  tileId: number,
  forPlayerId: string,
): number {
  const tile = getTile(tileId);
  const prop = state.properties[tileId];
  let value = tile.price ?? 0;
  if (prop?.mortgaged) value *= 0.55;

  if (tile.group) {
    const groupIds = GROUP_TILES[tile.group];
    const ownedByPlayer = groupIds.filter(
      (id) => id !== tileId && state.properties[id]?.ownerId === forPlayerId,
    ).length;
    if (ownedByPlayer === groupIds.length - 1) {
      value *= 1.6; // Completes monopoly!
    } else if (ownedByPlayer > 0) {
      value *= 1.25;
    }
  }
  return Math.round(value);
}

export function aiEvaluateTrade(
  state: GameState,
  offer: TradeOffer,
): {
  decision: 'accept' | 'reject' | 'counter';
  counterCashDiff?: number;
  note: string;
} {
  const aiPlayer = getPlayerById(state, offer.toPlayerId);
  if (!aiPlayer || !aiPlayer.isAI) {
    return { decision: 'reject', note: 'Pemain tidak dapat merespons.' };
  }
  const cfg = difficultyConfig(aiPlayer.aiDifficulty);

  const incomingValue =
    offer.giveCash +
    offer.givePropertyIds.reduce((acc, tid) => acc + estimatePropertyValue(state, tid, aiPlayer.id), 0);

  const outgoingValue =
    offer.requestCash +
    offer.requestPropertyIds.reduce((acc, tid) => acc + estimatePropertyValue(state, tid, aiPlayer.id), 0);

  if (aiPlayer.cash < offer.requestCash) {
    return { decision: 'reject', note: 'Saldo saya belum mencukupi untuk tawaran itu.' };
  }

  const ratio = outgoingValue > 0 ? incomingValue / outgoingValue : 2;

  if (ratio >= cfg.tradeMarkup) {
    return {
      decision: 'accept',
      note:
        aiPlayer.aiDifficulty === 'agresif'
          ? 'Kesepakatan bagus! Mari kita majukan bisnis bersama.'
          : 'Tawaran adil, saya terima.',
    };
  }

  if (ratio >= 0.78 && aiPlayer.aiDifficulty !== 'pemula') {
    const neededExtra = Math.ceil((outgoingValue * cfg.tradeMarkup - incomingValue) / 50_000) * 50_000;
    if (neededExtra > 0 && neededExtra <= 2_500_000) {
      return {
        decision: 'counter',
        counterCashDiff: neededExtra,
        note: `Tambah sekitar Rp${neededExtra.toLocaleString('id-ID')} agar tawaran seimbang.`,
      };
    }
  }

  return {
    decision: 'reject',
    note: 'Maaf, nilai tawaran masih terlalu rendah untuk aset saya.',
  };
}
