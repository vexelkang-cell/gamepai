import {
  BOARD_TILES,
  GROUP_TILES,
  JAIL_BAIL_AMOUNT,
  JAIL_TILE_ID,
  PASS_START_REWARD,
  TRANSIT_RENTS,
  TRANSIT_TILES,
  UTILITY_TILES,
  formatRupiah,
  getTile,
  isOwnableTile,
} from './boardData';
import { ALL_CARDS_MAP, CHANCE_CARDS, COMMUNITY_CARDS } from './cards';
import type {
  CardDeckType,
  CardDef,
  ColorGroup,
  GameSettings,
  GameState,
  IncomingPaymentNotice,
  LogEntry,
  PlayerState,
  PropertyState,
  RankingEntry,
  TradeOffer,
} from './types';

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function shuffle<T>(items: T[], rng: () => number = Math.random): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function cloneState(state: GameState): GameState {
  return structuredClone(state);
}

export function appendLog(
  state: GameState,
  entry: Omit<LogEntry, 'id' | 'turn' | 'timestamp'>,
): void {
  const log: LogEntry = {
    ...entry,
    id: makeId('log'),
    turn: state.turnNumber,
    timestamp: Date.now(),
  };
  state.logs = [log, ...state.logs].slice(0, 120);
  state.lastEventStamp = Date.now();
}

function recordIncomingPayments(
  state: GameState,
  items: Omit<IncomingPaymentNotice, 'id' | 'timestamp'>[],
): void {
  const valid = items.filter((it) => it.amount > 0);
  if (valid.length === 0) return;
  const now = Date.now();
  const notices: IncomingPaymentNotice[] = valid.map((it) => ({
    ...it,
    id: makeId('pay'),
    timestamp: now,
  }));
  const prev = state.lastIncomingPayments ?? [];
  state.lastIncomingPayments = [...prev, ...notices].slice(-12);
  state.lastEventStamp = now;
}

export function getCurrentPlayer(state: GameState): PlayerState {
  return state.players[state.currentPlayerIndex];
}

export function getPlayerById(state: GameState, id: string): PlayerState | undefined {
  return state.players.find((p) => p.id === id);
}

export function getActivePlayers(state: GameState): PlayerState[] {
  return state.players.filter((p) => !p.bankrupt);
}

export function hasFullColorGroup(
  state: GameState,
  playerId: string,
  group: ColorGroup,
): boolean {
  const tileIds = GROUP_TILES[group];
  return tileIds.every((id) => state.properties[id]?.ownerId === playerId);
}

export function getGroupProperties(
  state: GameState,
  group: ColorGroup,
): PropertyState[] {
  return GROUP_TILES[group].map((id) => state.properties[id]);
}

export function getPlayerOwnedTileIds(state: GameState, playerId: string): number[] {
  return Object.values(state.properties)
    .filter((p) => p.ownerId === playerId)
    .map((p) => p.tileId)
    .sort((a, b) => a - b);
}

export function getMortgageValue(tileId: number): number {
  const tile = getTile(tileId);
  return Math.round((tile.price ?? 0) * 0.5);
}

export function getRedeemCost(tileId: number): number {
  return Math.round(getMortgageValue(tileId) * 1.1);
}

export function getSellHouseValue(tileId: number): number {
  const tile = getTile(tileId);
  return Math.round((tile.houseCost ?? 0) * 0.5);
}

export function createInitialState(
  settings: GameSettings,
  options?: { rng?: () => number; roomCode?: string; gameId?: string },
): GameState {
  const rng = options?.rng ?? Math.random;
  const properties: Record<number, PropertyState> = {};
  for (const tile of BOARD_TILES) {
    if (isOwnableTile(tile)) {
      properties[tile.id] = {
        tileId: tile.id,
        ownerId: null,
        houses: 0,
        mortgaged: false,
      };
    }
  }

  const players: PlayerState[] = settings.players.slice(0, 6).map((cfg) => ({
    id: cfg.id,
    name: cfg.name.trim() || 'Pemain',
    isAI: cfg.isAI,
    aiDifficulty: cfg.aiDifficulty,
    color: cfg.color,
    avatar: cfg.avatar,
    cash: settings.startingBalance,
    position: 0,
    inJail: false,
    jailTurns: 0,
    getOutOfJailCards: 0,
    bankrupt: false,
    consecutiveDoubles: 0,
    stats: {
      rentPaid: 0,
      rentCollected: 0,
      taxPaid: 0,
      propertiesBought: 0,
      housesBuilt: 0,
      tradesCompleted: 0,
    },
  }));

  const now = Date.now();
  const state: GameState = {
    version: 1,
    gameId: options?.gameId ?? makeId('game'),
    mode: settings.mode,
    roomCode: options?.roomCode,
    settings: structuredClone(settings),
    players,
    properties,
    currentPlayerIndex: 0,
    turnNumber: 1,
    phase: 'pre_roll',
    lastDice: [1, 1],
    diceRollCount: 0,
    hasExtraTurn: false,
    chanceDeck: shuffle(
      CHANCE_CARDS.map((c) => c.id),
      rng,
    ),
    communityDeck: shuffle(
      COMMUNITY_CARDS.map((c) => c.id),
      rng,
    ),
    activeCard: null,
    pendingAction: null,
    activeTrade: null,
    logs: [],
    lastIncomingPayments: [],
    startedAt: now,
    endsAt: settings.timeLimitMinutes > 0 ? now + settings.timeLimitMinutes * 60_000 : null,
    winnerId: null,
    winReason: null,
    passDevicePendingFor: null,
    freeParkingPot: 0,
    lastEventStamp: now,
  };

  appendLog(state, {
    category: 'system',
    message: `Permainan dimulai dengan ${players.length} pemain. Saldo awal ${formatRupiah(settings.startingBalance)}.`,
  });

  return state;
}

export function calculateRent(
  state: GameState,
  tileId: number,
  diceSum: number,
): number {
  const prop = state.properties[tileId];
  const tile = getTile(tileId);
  if (!prop || !prop.ownerId || prop.mortgaged) return 0;

  if (tile.type === 'city' && tile.rents && tile.group) {
    if (prop.houses === 0) {
      const base = tile.rents[0];
      return hasFullColorGroup(state, prop.ownerId, tile.group) ? base * 2 : base;
    }
    return tile.rents[Math.min(prop.houses, 5)] ?? tile.rents[0];
  }

  if (tile.type === 'transit') {
    const ownedCount = TRANSIT_TILES.filter(
      (id) => state.properties[id]?.ownerId === prop.ownerId && !state.properties[id]?.mortgaged,
    ).length;
    return TRANSIT_RENTS[Math.min(ownedCount, 4)];
  }

  if (tile.type === 'utility') {
    const ownedCount = UTILITY_TILES.filter(
      (id) => state.properties[id]?.ownerId === prop.ownerId && !state.properties[id]?.mortgaged,
    ).length;
    const multiplier = ownedCount >= 2 ? 10 : 4;
    return Math.max(diceSum, 2) * multiplier * 10_000;
  }

  return 0;
}

export function calculateNetWorth(state: GameState, playerId: string): RankingEntry {
  const player = getPlayerById(state, playerId)!;
  let propertyValue = 0;
  let buildingValue = 0;
  let propertyCount = 0;
  let houseCount = 0;
  let hotelCount = 0;

  for (const prop of Object.values(state.properties)) {
    if (prop.ownerId !== playerId) continue;
    const tile = getTile(prop.tileId);
    propertyCount += 1;
    const baseVal = prop.mortgaged ? getMortgageValue(prop.tileId) : (tile.price ?? 0);
    propertyValue += baseVal;
    if (prop.houses >= 5) {
      hotelCount += 1;
      buildingValue += (tile.houseCost ?? 0) * 5;
    } else if (prop.houses > 0) {
      houseCount += prop.houses;
      buildingValue += (tile.houseCost ?? 0) * prop.houses;
    }
  }

  return {
    playerId: player.id,
    name: player.name,
    color: player.color,
    avatar: player.avatar,
    cash: player.cash,
    propertyValue,
    buildingValue,
    netWorth: player.bankrupt ? 0 : player.cash + propertyValue + buildingValue,
    propertyCount,
    houseCount,
    hotelCount,
    bankrupt: player.bankrupt,
    rank: 1,
  };
}

export function getRankings(state: GameState): RankingEntry[] {
  const entries = state.players.map((p) => calculateNetWorth(state, p.id));
  entries.sort((a, b) => {
    if (a.bankrupt !== b.bankrupt) return a.bankrupt ? 1 : -1;
    if (b.netWorth !== a.netWorth) return b.netWorth - a.netWorth;
    return b.cash - a.cash;
  });
  entries.forEach((e, idx) => {
    e.rank = idx + 1;
  });
  return entries;
}

export function getLiquidationCapacity(state: GameState, playerId: string): number {
  let total = 0;
  for (const prop of Object.values(state.properties)) {
    if (prop.ownerId !== playerId) continue;
    const tile = getTile(prop.tileId);
    if (prop.houses > 0) {
      total += prop.houses * Math.round((tile.houseCost ?? 0) * 0.5);
    }
    if (!prop.mortgaged) {
      total += getMortgageValue(prop.tileId);
    }
  }
  return total;
}

export function checkWinCondition(state: GameState, now: number = Date.now()): GameState {
  if (state.phase === 'game_over') return state;
  const active = getActivePlayers(state);
  if (active.length <= 1) {
    state.phase = 'game_over';
    state.winnerId = active[0]?.id ?? null;
    state.winReason = 'last_standing';
    state.pendingAction = null;
    state.activeCard = null;
    if (active[0]) {
      appendLog(state, {
        playerId: active[0].id,
        playerColor: active[0].color,
        category: 'system',
        message: `${active[0].name} memenangkan permainan sebagai pengusaha terakhir!`,
      });
    }
    return state;
  }

  if (state.endsAt && now >= state.endsAt) {
    const rankings = getRankings(state);
    state.phase = 'game_over';
    state.winnerId = rankings[0]?.playerId ?? active[0].id;
    state.winReason = 'time_up';
    state.pendingAction = null;
    state.activeCard = null;
    appendLog(state, {
      playerId: state.winnerId,
      playerColor: rankings[0]?.color,
      category: 'system',
      message: `Waktu habis! ${rankings[0]?.name} menang dengan kekayaan bersih ${formatRupiah(rankings[0]?.netWorth ?? 0)}.`,
    });
  }
  return state;
}

function sendPlayerToJail(state: GameState, player: PlayerState, reason: string): void {
  player.position = JAIL_TILE_ID;
  player.inJail = true;
  player.jailTurns = 0;
  player.consecutiveDoubles = 0;
  state.hasExtraTurn = false;
  state.pendingAction = null;
  state.phase = 'post_roll';
  appendLog(state, {
    playerId: player.id,
    playerColor: player.color,
    category: 'jail',
    message: `${player.name} masuk penjara (${reason}).`,
  });
}

function chargePlayer(
  state: GameState,
  player: PlayerState,
  amount: number,
  creditorId: string | null,
  reason: string,
  category: LogEntry['category'],
): void {
  if (amount <= 0) return;
  if (player.cash >= amount) {
    player.cash -= amount;
    if (creditorId) {
      const creditor = getPlayerById(state, creditorId);
      if (creditor && !creditor.bankrupt) {
        creditor.cash += amount;
        if (category === 'rent') {
          creditor.stats.rentCollected += amount;
        }
        recordIncomingPayments(state, [
          {
            toPlayerId: creditor.id,
            toPlayerName: creditor.name,
            toPlayerColor: creditor.color,
            toPlayerAvatar: creditor.avatar,
            fromPlayerName: player.name,
            amount,
            reason: reason.split(' kepada ')[0],
            kind: 'rent',
          },
        ]);
      }
    }
    if (category === 'rent') {
      player.stats.rentPaid += amount;
    } else if (category === 'tax') {
      player.stats.taxPaid += amount;
    }
    state.pendingAction = null;
    state.phase = 'post_roll';
    appendLog(state, {
      playerId: player.id,
      playerColor: player.color,
      category,
      message: `${player.name} membayar ${formatRupiah(amount)} — ${reason}.`,
      amountDelta: -amount,
    });
  } else {
    state.pendingAction = {
      type: 'pay_debt',
      amount,
      ownerId: creditorId ?? undefined,
      debt: {
        creditorId,
        amount,
        reason,
      },
    };
    state.phase = 'action_required';
    appendLog(state, {
      playerId: player.id,
      playerColor: player.color,
      category,
      message: `${player.name} kekurangan saldo untuk membayar ${formatRupiah(amount)} (${reason}). Jual rumah, gadai properti, atau nyatakan bangkrut.`,
      amountDelta: -amount,
    });
  }
}

export function resolveTileLanding(
  state: GameState,
  player: PlayerState,
  diceSum: number,
  rng: () => number = Math.random,
): void {
  const tile = getTile(player.position);

  if (tile.type === 'start') {
    state.phase = 'post_roll';
    return;
  }

  if (tile.type === 'free_parking' || tile.type === 'jail') {
    appendLog(state, {
      playerId: player.id,
      playerColor: player.color,
      category: 'move',
      message:
        tile.type === 'free_parking'
          ? `${player.name} bersantai di Parkir Gratis.`
          : `${player.name} berkunjung ke Penjara.`,
    });
    state.phase = 'post_roll';
    return;
  }

  if (tile.type === 'go_to_jail') {
    sendPlayerToJail(state, player, 'berhenti di petak Masuk Penjara');
    return;
  }

  if (tile.type === 'tax') {
    const tax = tile.taxAmount ?? 1_000_000;
    chargePlayer(state, player, tax, null, tile.name, 'tax');
    return;
  }

  if (tile.type === 'chance' || tile.type === 'community') {
    const card = drawNextCard(state, tile.type, rng);
    state.activeCard = card;
    state.pendingAction = {
      type: 'card_modal',
      card,
    };
    state.phase = 'action_required';
    appendLog(state, {
      playerId: player.id,
      playerColor: player.color,
      category: 'card',
      message: `${player.name} menarik kartu ${tile.type === 'chance' ? 'Kesempatan' : 'Dana Umum'}: "${card.title}".`,
    });
    return;
  }

  if (isOwnableTile(tile)) {
    const prop = state.properties[tile.id];
    if (!prop.ownerId) {
      state.pendingAction = {
        type: 'buy_offer',
        tileId: tile.id,
        amount: tile.price ?? 0,
      };
      state.phase = 'action_required';
      return;
    }

    if (prop.ownerId === player.id) {
      appendLog(state, {
        playerId: player.id,
        playerColor: player.color,
        category: 'move',
        message: `${player.name} singgah di properti miliknya sendiri (${tile.name}).`,
      });
      state.phase = 'post_roll';
      return;
    }

    if (prop.mortgaged) {
      appendLog(state, {
        playerId: player.id,
        playerColor: player.color,
        category: 'move',
        message: `${tile.name} sedang digadaikan, bebas sewa.`,
      });
      state.phase = 'post_roll';
      return;
    }

    const owner = getPlayerById(state, prop.ownerId);
    if (!owner || owner.bankrupt) {
      state.phase = 'post_roll';
      return;
    }

    const rent = calculateRent(state, tile.id, diceSum);
    state.pendingAction = {
      type: 'pay_rent',
      tileId: tile.id,
      ownerId: owner.id,
      amount: rent,
    };
    state.phase = 'action_required';
    return;
  }

  state.phase = 'post_roll';
}

function drawNextCard(
  state: GameState,
  deck: CardDeckType,
  rng: () => number = Math.random,
): CardDef {
  const key = deck === 'chance' ? 'chanceDeck' : 'communityDeck';
  if (state[key].length === 0) {
    const source = deck === 'chance' ? CHANCE_CARDS : COMMUNITY_CARDS;
    state[key] = shuffle(
      source.map((c) => c.id),
      rng,
    );
  }
  const id = state[key].shift()!;
  // Keep card cycling at bottom unless it's a retained get-out-of-jail card
  const card = ALL_CARDS_MAP[id];
  if (card.action !== 'get_out_of_jail') {
    state[key].push(id);
  }
  return card;
}

export function applyDiceRoll(
  stateInput: GameState,
  dice?: [number, number],
  rng: () => number = Math.random,
): { state: GameState; stepsPath: number[]; passedStart: boolean } {
  const state = cloneState(stateInput);
  if (state.phase !== 'pre_roll') {
    return { state, stepsPath: [], passedStart: false };
  }

  const player = getCurrentPlayer(state);
  if (!player || player.bankrupt) {
    return { state, stepsPath: [], passedStart: false };
  }

  const d1 = dice ? dice[0] : Math.floor(rng() * 6) + 1;
  const d2 = dice ? dice[1] : Math.floor(rng() * 6) + 1;
  const sum = d1 + d2;
  const isDouble = d1 === d2;

  state.lastDice = [d1, d2];
  state.diceRollCount += 1;

  // Handle Jail state
  if (player.inJail) {
    if (isDouble) {
      player.inJail = false;
      player.jailTurns = 0;
      player.consecutiveDoubles = 0;
      state.hasExtraTurn = false;
      appendLog(state, {
        playerId: player.id,
        playerColor: player.color,
        category: 'jail',
        message: `${player.name} melempar angka kembar (${d1}-${d2}) dan bebas dari Penjara!`,
      });
    } else {
      player.jailTurns += 1;
      if (player.jailTurns >= 3) {
        player.inJail = false;
        player.jailTurns = 0;
        appendLog(state, {
          playerId: player.id,
          playerColor: player.color,
          category: 'jail',
          message: `${player.name} sudah 3 giliran di Penjara, wajib bayar denda ${formatRupiah(JAIL_BAIL_AMOUNT)}.`,
        });
        if (player.cash >= JAIL_BAIL_AMOUNT) {
          player.cash -= JAIL_BAIL_AMOUNT;
          player.stats.taxPaid += JAIL_BAIL_AMOUNT;
        } else {
          state.pendingAction = {
            type: 'pay_debt',
            amount: JAIL_BAIL_AMOUNT,
            debt: {
              creditorId: null,
              amount: JAIL_BAIL_AMOUNT,
              reason: 'Denda bebas penjara',
            },
          };
          state.phase = 'action_required';
          return { state, stepsPath: [], passedStart: false };
        }
      } else {
        state.hasExtraTurn = false;
        state.phase = 'post_roll';
        appendLog(state, {
          playerId: player.id,
          playerColor: player.color,
          category: 'jail',
          message: `${player.name} melempar ${d1}-${d2} dan masih di Penjara (${player.jailTurns}/3).`,
        });
        return { state, stepsPath: [], passedStart: false };
      }
    }
  } else {
    if (isDouble) {
      player.consecutiveDoubles += 1;
      if (player.consecutiveDoubles >= 3) {
        sendPlayerToJail(state, player, '3 kali angka kembar berturut-turut');
        return { state, stepsPath: [], passedStart: false };
      }
      state.hasExtraTurn = true;
    } else {
      player.consecutiveDoubles = 0;
      state.hasExtraTurn = false;
    }
  }

  // Move step-by-step
  const startPos = player.position;
  const stepsPath: number[] = [];
  for (let i = 1; i <= sum; i++) {
    stepsPath.push((startPos + i) % 40);
  }
  const passedStart = startPos + sum >= 40;
  player.position = (startPos + sum) % 40;

  if (passedStart) {
    player.cash += PASS_START_REWARD;
    appendLog(state, {
      playerId: player.id,
      playerColor: player.color,
      category: 'move',
      message: `${player.name} melewati MULAI dan menerima ${formatRupiah(PASS_START_REWARD)}.`,
      amountDelta: PASS_START_REWARD,
    });
  }

  appendLog(state, {
    playerId: player.id,
    playerColor: player.color,
    category: 'move',
    message: `${player.name} melempar ${d1} + ${d2} (${sum})${isDouble ? ' [KEMBAR]' : ''} dan maju ke ${getTile(player.position).name}.`,
  });

  resolveTileLanding(state, player, sum, rng);
  return { state, stepsPath, passedStart };
}

export function payJailFine(stateInput: GameState): GameState {
  const state = cloneState(stateInput);
  const player = getCurrentPlayer(state);
  if (state.phase !== 'pre_roll' || !player.inJail) return state;
  if (player.cash < JAIL_BAIL_AMOUNT) return state;

  player.cash -= JAIL_BAIL_AMOUNT;
  player.stats.taxPaid += JAIL_BAIL_AMOUNT;
  player.inJail = false;
  player.jailTurns = 0;
  appendLog(state, {
    playerId: player.id,
    playerColor: player.color,
    category: 'jail',
    message: `${player.name} membayar jaminan ${formatRupiah(JAIL_BAIL_AMOUNT)} dan bebas dari Penjara.`,
    amountDelta: -JAIL_BAIL_AMOUNT,
  });
  return state;
}

export function useJailCard(stateInput: GameState): GameState {
  const state = cloneState(stateInput);
  const player = getCurrentPlayer(state);
  if (state.phase !== 'pre_roll' || !player.inJail || player.getOutOfJailCards <= 0) {
    return state;
  }
  player.getOutOfJailCards -= 1;
  player.inJail = false;
  player.jailTurns = 0;
  state.chanceDeck.push('ch_03');
  appendLog(state, {
    playerId: player.id,
    playerColor: player.color,
    category: 'jail',
    message: `${player.name} menggunakan kartu Bebas dari Penjara.`,
  });
  return state;
}

export function buyPendingProperty(stateInput: GameState): GameState {
  const state = cloneState(stateInput);
  if (state.pendingAction?.type !== 'buy_offer' || state.pendingAction.tileId === undefined) {
    return state;
  }
  const tileId = state.pendingAction.tileId;
  const tile = getTile(tileId);
  const prop = state.properties[tileId];
  const player = getCurrentPlayer(state);
  const price = tile.price ?? 0;

  // Prevent double purchase & negative cash
  if (!prop || prop.ownerId !== null || player.cash < price) {
    return state;
  }

  player.cash -= price;
  player.stats.propertiesBought += 1;
  prop.ownerId = player.id;
  prop.houses = 0;
  prop.mortgaged = false;
  state.pendingAction = null;
  state.phase = 'post_roll';

  appendLog(state, {
    playerId: player.id,
    playerColor: player.color,
    category: 'buy',
    message: `${player.name} membeli ${tile.name} seharga ${formatRupiah(price)}.`,
    amountDelta: -price,
  });
  return state;
}

export function skipPendingProperty(stateInput: GameState): GameState {
  const state = cloneState(stateInput);
  if (state.pendingAction?.type !== 'buy_offer') return state;
  const tile = getTile(state.pendingAction.tileId ?? 0);
  const player = getCurrentPlayer(state);
  state.pendingAction = null;
  state.phase = 'post_roll';
  appendLog(state, {
    playerId: player.id,
    playerColor: player.color,
    category: 'buy',
    message: `${player.name} melewati pembelian ${tile.name}.`,
  });
  return state;
}

export function confirmPayRent(stateInput: GameState): GameState {
  const state = cloneState(stateInput);
  if (state.pendingAction?.type !== 'pay_rent') return state;
  const { amount = 0, ownerId, tileId = 0 } = state.pendingAction;
  const player = getCurrentPlayer(state);
  const tile = getTile(tileId);
  const owner = ownerId ? getPlayerById(state, ownerId) : undefined;
  chargePlayer(
    state,
    player,
    amount,
    ownerId ?? null,
    `Sewa ${tile.name}${owner ? ` kepada ${owner.name}` : ''}`,
    'rent',
  );
  return state;
}

export function resolveActiveCard(
  stateInput: GameState,
  rng: () => number = Math.random,
): GameState {
  const state = cloneState(stateInput);
  if (state.pendingAction?.type !== 'card_modal' || !state.pendingAction.card) {
    return state;
  }
  const card = state.pendingAction.card;
  const player = getCurrentPlayer(state);
  state.activeCard = null;
  state.pendingAction = null;

  switch (card.action) {
    case 'money': {
      const amount = card.amount ?? 0;
      if (amount >= 0) {
        player.cash += amount;
        state.phase = 'post_roll';
        appendLog(state, {
          playerId: player.id,
          playerColor: player.color,
          category: 'card',
          message: `${player.name} menerima ${formatRupiah(amount)} (${card.title}).`,
          amountDelta: amount,
        });
      } else {
        chargePlayer(state, player, Math.abs(amount), null, card.title, 'card');
      }
      break;
    }
    case 'get_out_of_jail': {
      player.getOutOfJailCards += 1;
      state.phase = 'post_roll';
      appendLog(state, {
        playerId: player.id,
        playerColor: player.color,
        category: 'card',
        message: `${player.name} menyimpan kartu Bebas dari Penjara.`,
      });
      break;
    }
    case 'jail': {
      sendPlayerToJail(state, player, card.title);
      break;
    }
    case 'move': {
      const target = card.targetTile ?? 0;
      const passedStart = target < player.position && target !== JAIL_TILE_ID;
      player.position = target;
      if (passedStart || target === 0) {
        player.cash += PASS_START_REWARD;
        appendLog(state, {
          playerId: player.id,
          playerColor: player.color,
          category: 'move',
          message: `${player.name} melewati MULAI dan menerima ${formatRupiah(PASS_START_REWARD)}.`,
          amountDelta: PASS_START_REWARD,
        });
      }
      resolveTileLanding(state, player, state.lastDice[0] + state.lastDice[1], rng);
      break;
    }
    case 'move_rel': {
      const steps = card.relativeSteps ?? 0;
      player.position = ((player.position + steps) % 40 + 40) % 40;
      appendLog(state, {
        playerId: player.id,
        playerColor: player.color,
        category: 'move',
        message: `${player.name} berpindah ke ${getTile(player.position).name}.`,
      });
      resolveTileLanding(state, player, state.lastDice[0] + state.lastDice[1], rng);
      break;
    }
    case 'nearest_transit': {
      const next =
        TRANSIT_TILES.find((id) => id > player.position) ?? TRANSIT_TILES[0];
      if (next < player.position) {
        player.cash += PASS_START_REWARD;
      }
      player.position = next;
      resolveTileLanding(state, player, state.lastDice[0] + state.lastDice[1], rng);
      break;
    }
    case 'nearest_utility': {
      const next =
        UTILITY_TILES.find((id) => id > player.position) ?? UTILITY_TILES[0];
      if (next < player.position) {
        player.cash += PASS_START_REWARD;
      }
      player.position = next;
      resolveTileLanding(state, player, state.lastDice[0] + state.lastDice[1], rng);
      break;
    }
    case 'repairs': {
      let houses = 0;
      let hotels = 0;
      for (const prop of Object.values(state.properties)) {
        if (prop.ownerId === player.id) {
          if (prop.houses >= 5) hotels += 1;
          else houses += prop.houses;
        }
      }
      const total = houses * (card.perHouse ?? 0) + hotels * (card.perHotel ?? 0);
      if (total > 0) {
        chargePlayer(state, player, total, null, `${card.title} (${houses} rumah, ${hotels} hotel)`, 'card');
      } else {
        state.phase = 'post_roll';
        appendLog(state, {
          playerId: player.id,
          playerColor: player.color,
          category: 'card',
          message: `${player.name} belum punya bangunan, bebas biaya perbaikan.`,
        });
      }
      break;
    }
    case 'pay_each': {
      const perPlayer = card.amount ?? 0;
      const others = getActivePlayers(state).filter((p) => p.id !== player.id);
      const total = perPlayer * others.length;
      if (player.cash >= total) {
        player.cash -= total;
        others.forEach((o) => {
          o.cash += perPlayer;
        });
        recordIncomingPayments(
          state,
          others.map((o) => ({
            toPlayerId: o.id,
            toPlayerName: o.name,
            toPlayerColor: o.color,
            toPlayerAvatar: o.avatar,
            fromPlayerName: player.name,
            amount: perPlayer,
            reason: card.title,
            kind: 'card' as const,
          })),
        );
        state.phase = 'post_roll';
        appendLog(state, {
          playerId: player.id,
          playerColor: player.color,
          category: 'card',
          message: `${player.name} membayar ${formatRupiah(perPlayer)} ke masing-masing ${others.length} pemain.`,
          amountDelta: -total,
        });
      } else {
        chargePlayer(state, player, total, null, card.title, 'card');
      }
      break;
    }
    case 'collect_each': {
      const perPlayer = card.amount ?? 0;
      const others = getActivePlayers(state).filter((p) => p.id !== player.id);
      let collected = 0;
      others.forEach((o) => {
        const pay = Math.min(o.cash, perPlayer);
        o.cash -= pay;
        collected += pay;
      });
      player.cash += collected;
      if (collected > 0 && others.length > 0) {
        recordIncomingPayments(state, [
          {
            toPlayerId: player.id,
            toPlayerName: player.name,
            toPlayerColor: player.color,
            toPlayerAvatar: player.avatar,
            fromPlayerName: others.length === 1 ? others[0].name : `${others.length} pemain lain`,
            amount: collected,
            reason: card.title,
            kind: 'card',
          },
        ]);
      }
      state.phase = 'post_roll';
      appendLog(state, {
        playerId: player.id,
        playerColor: player.color,
        category: 'card',
        message: `${player.name} menerima total ${formatRupiah(collected)} dari pemain lain.`,
        amountDelta: collected,
      });
      break;
    }
  }

  return state;
}

export function canBuildHouse(state: GameState, playerId: string, tileId: number): {
  ok: boolean;
  reason?: string;
} {
  const tile = getTile(tileId);
  const prop = state.properties[tileId];
  const player = getPlayerById(state, playerId);
  if (!player || player.bankrupt) return { ok: false, reason: 'Pemain tidak aktif.' };
  if (!prop || prop.ownerId !== playerId || tile.type !== 'city' || !tile.group) {
    return { ok: false, reason: 'Bukan properti kota milikmu.' };
  }
  if (!hasFullColorGroup(state, playerId, tile.group)) {
    return { ok: false, reason: 'Harus memiliki semua kota dalam kelompok warna ini.' };
  }
  const groupProps = getGroupProperties(state, tile.group);
  if (groupProps.some((gp) => gp.mortgaged)) {
    return { ok: false, reason: 'Tidak bisa membangun saat ada properti di kelompok ini digadaikan.' };
  }
  if (prop.houses >= 5) {
    return { ok: false, reason: 'Sudah mencapai level maksimal (Hotel).' };
  }
  const minHouses = Math.min(...groupProps.map((gp) => gp.houses));
  if (prop.houses > minHouses) {
    return { ok: false, reason: 'Pembangunan harus merata di kelompok warna yang sama.' };
  }
  const cost = tile.houseCost ?? 0;
  if (player.cash < cost) {
    return { ok: false, reason: `Saldo tidak cukup (${formatRupiah(cost)}).` };
  }
  return { ok: true };
}

export function buildHouse(stateInput: GameState, playerId: string, tileId: number): GameState {
  const state = cloneState(stateInput);
  if (!canBuildHouse(state, playerId, tileId).ok) return state;
  const tile = getTile(tileId);
  const prop = state.properties[tileId];
  const player = getPlayerById(state, playerId)!;
  const cost = tile.houseCost ?? 0;

  player.cash -= cost;
  prop.houses += 1;
  player.stats.housesBuilt += 1;

  appendLog(state, {
    playerId: player.id,
    playerColor: player.color,
    category: 'build',
    message:
      prop.houses === 5
        ? `${player.name} meningkatkan ${tile.name} menjadi HOTEL! (${formatRupiah(cost)})`
        : `${player.name} membangun rumah ke-${prop.houses} di ${tile.name}. (${formatRupiah(cost)})`,
    amountDelta: -cost,
  });
  return state;
}

export function canSellHouse(state: GameState, playerId: string, tileId: number): boolean {
  const tile = getTile(tileId);
  const prop = state.properties[tileId];
  if (!prop || prop.ownerId !== playerId || tile.type !== 'city' || !tile.group) return false;
  if (prop.houses <= 0) return false;
  const groupProps = getGroupProperties(state, tile.group);
  const maxHouses = Math.max(...groupProps.map((gp) => gp.houses));
  return prop.houses === maxHouses;
}

export function sellHouse(stateInput: GameState, playerId: string, tileId: number): GameState {
  const state = cloneState(stateInput);
  if (!canSellHouse(state, playerId, tileId)) return state;
  const tile = getTile(tileId);
  const prop = state.properties[tileId];
  const player = getPlayerById(state, playerId)!;
  const refund = getSellHouseValue(tileId);

  prop.houses -= 1;
  player.cash += refund;

  appendLog(state, {
    playerId: player.id,
    playerColor: player.color,
    category: 'build',
    message: `${player.name} menjual bangunan di ${tile.name} (+${formatRupiah(refund)}).`,
    amountDelta: refund,
  });
  return state;
}

export function canMortgage(state: GameState, playerId: string, tileId: number): boolean {
  const tile = getTile(tileId);
  const prop = state.properties[tileId];
  if (!prop || prop.ownerId !== playerId || prop.mortgaged) return false;
  if (tile.group) {
    const groupProps = getGroupProperties(state, tile.group);
    if (groupProps.some((gp) => gp.houses > 0)) return false;
  }
  return true;
}

export function mortgageProperty(
  stateInput: GameState,
  playerId: string,
  tileId: number,
): GameState {
  const state = cloneState(stateInput);
  if (!canMortgage(state, playerId, tileId)) return state;
  const tile = getTile(tileId);
  const prop = state.properties[tileId];
  const player = getPlayerById(state, playerId)!;
  const value = getMortgageValue(tileId);

  prop.mortgaged = true;
  player.cash += value;

  appendLog(state, {
    playerId: player.id,
    playerColor: player.color,
    category: 'buy',
    message: `${player.name} menggadaikan ${tile.name} (+${formatRupiah(value)}).`,
    amountDelta: value,
  });
  return state;
}

export function canRedeem(state: GameState, playerId: string, tileId: number): boolean {
  const prop = state.properties[tileId];
  const player = getPlayerById(state, playerId);
  if (!player || !prop || prop.ownerId !== playerId || !prop.mortgaged) return false;
  return player.cash >= getRedeemCost(tileId);
}

export function redeemProperty(
  stateInput: GameState,
  playerId: string,
  tileId: number,
): GameState {
  const state = cloneState(stateInput);
  if (!canRedeem(state, playerId, tileId)) return state;
  const tile = getTile(tileId);
  const prop = state.properties[tileId];
  const player = getPlayerById(state, playerId)!;
  const cost = getRedeemCost(tileId);

  prop.mortgaged = false;
  player.cash -= cost;

  appendLog(state, {
    playerId: player.id,
    playerColor: player.color,
    category: 'buy',
    message: `${player.name} menebus gadai ${tile.name} (-${formatRupiah(cost)}).`,
    amountDelta: -cost,
  });
  return state;
}

export function settlePendingDebt(stateInput: GameState): GameState {
  const state = cloneState(stateInput);
  if (state.pendingAction?.type !== 'pay_debt' || !state.pendingAction.debt) {
    return state;
  }
  const { amount, creditorId, reason } = state.pendingAction.debt;
  const player = getCurrentPlayer(state);
  if (player.cash < amount) return state;

  player.cash -= amount;
  if (creditorId) {
    const creditor = getPlayerById(state, creditorId);
    if (creditor && !creditor.bankrupt) {
      creditor.cash += amount;
      creditor.stats.rentCollected += amount;
      recordIncomingPayments(state, [
        {
          toPlayerId: creditor.id,
          toPlayerName: creditor.name,
          toPlayerColor: creditor.color,
          toPlayerAvatar: creditor.avatar,
          fromPlayerName: player.name,
          amount,
          reason: `Pelunasan ${reason.split(' kepada ')[0]}`,
          kind: 'debt',
        },
      ]);
    }
    player.stats.rentPaid += amount;
  } else {
    player.stats.taxPaid += amount;
  }

  state.pendingAction = null;
  state.phase = 'post_roll';
  appendLog(state, {
    playerId: player.id,
    playerColor: player.color,
    category: creditorId ? 'rent' : 'tax',
    message: `${player.name} melunasi kewajiban ${formatRupiah(amount)} (${reason}).`,
    amountDelta: -amount,
  });
  return state;
}

export function declareBankruptcy(
  stateInput: GameState,
  playerId: string,
  creditorId: string | null = null,
): GameState {
  const state = cloneState(stateInput);
  const player = getPlayerById(state, playerId);
  if (!player || player.bankrupt) return state;

  const creditor = creditorId ? getPlayerById(state, creditorId) : undefined;
  const remainingCash = Math.max(0, player.cash);
  player.cash = 0;
  player.bankrupt = true;
  player.inJail = false;

  if (creditor && !creditor.bankrupt) {
    creditor.cash += remainingCash;
    if (remainingCash > 0) {
      recordIncomingPayments(state, [
        {
          toPlayerId: creditor.id,
          toPlayerName: creditor.name,
          toPlayerColor: creditor.color,
          toPlayerAvatar: creditor.avatar,
          fromPlayerName: player.name,
          amount: remainingCash,
          reason: 'Sisa kas kebangkrutan',
          kind: 'bankrupt',
        },
      ]);
    }
  }

  for (const prop of Object.values(state.properties)) {
    if (prop.ownerId !== playerId) continue;
    if (creditor && !creditor.bankrupt) {
      prop.ownerId = creditor.id;
      prop.houses = 0;
    } else {
      prop.ownerId = null;
      prop.houses = 0;
      prop.mortgaged = false;
    }
  }

  state.pendingAction = null;
  state.activeCard = null;
  state.activeTrade = null;
  state.hasExtraTurn = false;

  appendLog(state, {
    playerId: player.id,
    playerColor: player.color,
    category: 'bankrupt',
    message: creditor
      ? `${player.name} dinyatakan BANGKRUT! Seluruh aset diserahkan kepada ${creditor.name}.`
      : `${player.name} dinyatakan BANGKRUT! Seluruh properti kembali ke Bank.`,
  });

  checkWinCondition(state);
  if (state.phase !== 'game_over') {
    return advanceToNextPlayer(state);
  }
  return state;
}

export function validateTradeOffer(state: GameState, offer: TradeOffer): {
  ok: boolean;
  reason?: string;
} {
  const from = getPlayerById(state, offer.fromPlayerId);
  const to = getPlayerById(state, offer.toPlayerId);
  if (!from || !to || from.bankrupt || to.bankrupt || from.id === to.id) {
    return { ok: false, reason: 'Pemain perdagangan tidak valid.' };
  }
  if (offer.giveCash < 0 || offer.requestCash < 0) {
    return { ok: false, reason: 'Jumlah uang tidak boleh negatif.' };
  }
  if (from.cash < offer.giveCash) {
    return { ok: false, reason: `${from.name} tidak memiliki cukup saldo.` };
  }
  if (to.cash < offer.requestCash) {
    return { ok: false, reason: `${to.name} tidak memiliki cukup saldo.` };
  }
  if (
    offer.giveCash === 0 &&
    offer.requestCash === 0 &&
    offer.givePropertyIds.length === 0 &&
    offer.requestPropertyIds.length === 0
  ) {
    return { ok: false, reason: 'Tawaran perdagangan tidak boleh kosong.' };
  }

  for (const tid of offer.givePropertyIds) {
    const prop = state.properties[tid];
    const tile = getTile(tid);
    if (!prop || prop.ownerId !== from.id) {
      return { ok: false, reason: `${tile.name} bukan milik ${from.name}.` };
    }
    if (tile.group && getGroupProperties(state, tile.group).some((g) => g.houses > 0)) {
      return { ok: false, reason: `Jual bangunan di kelompok ${tile.name} sebelum diperdagangkan.` };
    }
  }
  for (const tid of offer.requestPropertyIds) {
    const prop = state.properties[tid];
    const tile = getTile(tid);
    if (!prop || prop.ownerId !== to.id) {
      return { ok: false, reason: `${tile.name} bukan milik ${to.name}.` };
    }
    if (tile.group && getGroupProperties(state, tile.group).some((g) => g.houses > 0)) {
      return { ok: false, reason: `Properti ${tile.name} masih memiliki bangunan.` };
    }
  }
  return { ok: true };
}

export function proposeTrade(
  stateInput: GameState,
  offerData: Omit<TradeOffer, 'id' | 'status'>,
): { state: GameState; error?: string } {
  const state = cloneState(stateInput);
  const offer: TradeOffer = {
    ...offerData,
    id: makeId('trade'),
    status: 'pending',
  };
  const validation = validateTradeOffer(state, offer);
  if (!validation.ok) {
    return { state, error: validation.reason };
  }
  state.activeTrade = offer;
  const from = getPlayerById(state, offer.fromPlayerId)!;
  const to = getPlayerById(state, offer.toPlayerId)!;
  appendLog(state, {
    playerId: from.id,
    playerColor: from.color,
    category: 'trade',
    message: `${from.name} mengajukan penawaran dagang kepada ${to.name}.`,
  });
  return { state };
}

export function executeTrade(stateInput: GameState): GameState {
  const state = cloneState(stateInput);
  const offer = state.activeTrade;
  if (!offer) return state;
  const validation = validateTradeOffer(state, offer);
  if (!validation.ok) {
    state.activeTrade = null;
    return state;
  }

  const from = getPlayerById(state, offer.fromPlayerId)!;
  const to = getPlayerById(state, offer.toPlayerId)!;

  from.cash = from.cash - offer.giveCash + offer.requestCash;
  to.cash = to.cash + offer.giveCash - offer.requestCash;

  for (const tid of offer.givePropertyIds) {
    state.properties[tid].ownerId = to.id;
  }
  for (const tid of offer.requestPropertyIds) {
    state.properties[tid].ownerId = from.id;
  }

  from.stats.tradesCompleted += 1;
  to.stats.tradesCompleted += 1;
  state.activeTrade = null;

  appendLog(state, {
    playerId: from.id,
    playerColor: from.color,
    category: 'trade',
    message: `Kesepakatan dagang antara ${from.name} dan ${to.name} berhasil!`,
  });
  return state;
}

export function rejectTrade(stateInput: GameState, reason?: string): GameState {
  const state = cloneState(stateInput);
  if (!state.activeTrade) return state;
  const to = getPlayerById(state, state.activeTrade.toPlayerId);
  const from = getPlayerById(state, state.activeTrade.fromPlayerId);
  appendLog(state, {
    playerId: to?.id,
    playerColor: to?.color,
    category: 'trade',
    message: `${to?.name ?? 'Pemain'} menolak penawaran dari ${from?.name ?? 'lawan'}${reason ? ` (${reason})` : ''}.`,
  });
  state.activeTrade = null;
  return state;
}

export function counterTrade(
  stateInput: GameState,
  counter: {
    giveCash: number;
    givePropertyIds: number[];
    requestCash: number;
    requestPropertyIds: number[];
    note?: string;
  },
): { state: GameState; error?: string } {
  const state = cloneState(stateInput);
  if (!state.activeTrade) return { state, error: 'Tidak ada penawaran aktif.' };
  const prev = state.activeTrade;
  const nextOffer: TradeOffer = {
    id: makeId('trade'),
    fromPlayerId: prev.toPlayerId,
    toPlayerId: prev.fromPlayerId,
    giveCash: counter.giveCash,
    givePropertyIds: counter.givePropertyIds,
    requestCash: counter.requestCash,
    requestPropertyIds: counter.requestPropertyIds,
    status: 'countered',
    note: counter.note,
  };
  const v = validateTradeOffer(state, nextOffer);
  if (!v.ok) return { state, error: v.reason };
  state.activeTrade = nextOffer;
  const sender = getPlayerById(state, nextOffer.fromPlayerId)!;
  appendLog(state, {
    playerId: sender.id,
    playerColor: sender.color,
    category: 'trade',
    message: `${sender.name} mengirim tawaran balasan.`,
  });
  return { state };
}

function advanceToNextPlayer(state: GameState): GameState {
  const count = state.players.length;
  for (let i = 1; i <= count; i++) {
    const idx = (state.currentPlayerIndex + i) % count;
    if (!state.players[idx].bankrupt) {
      state.currentPlayerIndex = idx;
      if (idx === 0) state.turnNumber += 1;
      break;
    }
  }
  state.phase = 'pre_roll';
  state.hasExtraTurn = false;
  state.pendingAction = null;
  state.activeCard = null;

  const next = getCurrentPlayer(state);
  const humanCount = getActivePlayers(state).filter((p) => !p.isAI).length;
  if (
    state.mode === 'local' &&
    state.settings.passDevicePrivacy &&
    !next.isAI &&
    humanCount >= 2
  ) {
    state.passDevicePendingFor = next.id;
  } else {
    state.passDevicePendingFor = null;
  }
  return state;
}

export function endTurn(stateInput: GameState, now: number = Date.now()): GameState {
  const state = cloneState(stateInput);
  if (state.phase === 'game_over') return state;
  if (state.pendingAction !== null) return state;

  const checked = checkWinCondition(state, now);
  if (checked.phase === 'game_over') return checked;

  const current = getCurrentPlayer(state);
  if (state.hasExtraTurn && !current.inJail && !current.bankrupt) {
    state.hasExtraTurn = false;
    state.phase = 'pre_roll';
    appendLog(state, {
      playerId: current.id,
      playerColor: current.color,
      category: 'system',
      message: `${current.name} mendapat giliran tambahan karena angka kembar!`,
    });
    return state;
  }

  return advanceToNextPlayer(state);
}

export function dismissPassDevice(stateInput: GameState): GameState {
  const state = cloneState(stateInput);
  state.passDevicePendingFor = null;
  return state;
}
