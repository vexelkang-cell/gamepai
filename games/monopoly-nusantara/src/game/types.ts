export type ColorGroup =
  | 'brown'
  | 'lightblue'
  | 'pink'
  | 'orange'
  | 'red'
  | 'yellow'
  | 'green'
  | 'darkblue';

export type TileType =
  | 'start'
  | 'city'
  | 'chance'
  | 'community'
  | 'tax'
  | 'jail'
  | 'free_parking'
  | 'go_to_jail'
  | 'transit'
  | 'utility';

export type TransitSubtype = 'station' | 'port' | 'airport';

export type LandmarkKey =
  | 'ampera'
  | 'jamgadang'
  | 'pendopo'
  | 'tugu'
  | 'lawangsewu'
  | 'borobudur'
  | 'pura'
  | 'monas'
  | 'pinisi'
  | 'rumahgadang'
  | 'honai'
  | 'gedungsate'
  | 'siger'
  | 'phinisi'
  | 'komodo'
  | 'baiturrahman'
  | 'suramadu'
  | 'bunaken'
  | 'khatulistiwa'
  | 'balai';

export interface TileDef {
  id: number;
  name: string;
  shortName: string;
  type: TileType;
  region?: string;
  group?: ColorGroup;
  colorHex?: string;
  price?: number;
  rents?: number[]; // [base, 1h, 2h, 3h, 4h, hotel]
  houseCost?: number;
  taxAmount?: number;
  transitSubtype?: TransitSubtype;
  landmark?: LandmarkKey;
  description?: string;
}

export interface PropertyState {
  tileId: number;
  ownerId: string | null;
  houses: number; // 0-4 houses, 5 = hotel
  mortgaged: boolean;
}

export type AIDifficulty = 'pemula' | 'normal' | 'sulit' | 'agresif';

export type AvatarId =
  | 'garuda'
  | 'komodo'
  | 'orangutan'
  | 'wayang'
  | 'becak'
  | 'perahu';

export interface PlayerConfig {
  id: string;
  name: string;
  isAI: boolean;
  aiDifficulty: AIDifficulty;
  color: string;
  avatar: AvatarId;
}

export interface PlayerState {
  id: string;
  name: string;
  isAI: boolean;
  aiDifficulty: AIDifficulty;
  color: string;
  avatar: AvatarId;
  cash: number;
  position: number;
  inJail: boolean;
  jailTurns: number;
  getOutOfJailCards: number;
  bankrupt: boolean;
  consecutiveDoubles: number;
  stats: {
    rentPaid: number;
    rentCollected: number;
    taxPaid: number;
    propertiesBought: number;
    housesBuilt: number;
    tradesCompleted: number;
  };
}

export type CardDeckType = 'chance' | 'community';

export type CardActionType =
  | 'money'
  | 'move'
  | 'move_rel'
  | 'jail'
  | 'get_out_of_jail'
  | 'repairs'
  | 'pay_each'
  | 'collect_each'
  | 'nearest_transit'
  | 'nearest_utility';

export interface CardDef {
  id: string;
  deck: CardDeckType;
  title: string;
  description: string;
  action: CardActionType;
  amount?: number;
  targetTile?: number;
  relativeSteps?: number;
  perHouse?: number;
  perHotel?: number;
  iconKey:
    | 'rupee'
    | 'train'
    | 'plane'
    | 'ship'
    | 'home'
    | 'shield'
    | 'alert'
    | 'gift'
    | 'hospital'
    | 'briefcase'
    | 'landmark'
    | 'users'
    | 'compass'
    | 'spark';
}

export interface LogEntry {
  id: string;
  turn: number;
  timestamp: number;
  playerId?: string;
  playerColor?: string;
  category: 'move' | 'buy' | 'rent' | 'build' | 'card' | 'tax' | 'jail' | 'trade' | 'bankrupt' | 'system';
  message: string;
  amountDelta?: number;
}

export interface TradeOffer {
  id: string;
  fromPlayerId: string;
  toPlayerId: string;
  giveCash: number;
  givePropertyIds: number[];
  requestCash: number;
  requestPropertyIds: number[];
  status: 'pending' | 'accepted' | 'rejected' | 'countered';
  note?: string;
}

export interface PendingDebt {
  creditorId: string | null; // null = Bank
  amount: number;
  reason: string;
}

export interface PendingAction {
  type:
    | 'buy_offer'
    | 'pay_rent'
    | 'card_modal'
    | 'pay_debt'
    | 'trade_response'
    | 'bankruptcy_warning';
  tileId?: number;
  card?: CardDef;
  debt?: PendingDebt;
  tradeId?: string;
  amount?: number;
  ownerId?: string;
}

export type TurnPhase =
  | 'pre_roll'
  | 'rolling'
  | 'moving'
  | 'action_required'
  | 'post_roll'
  | 'game_over';

export type GameMode = 'local' | 'online';

export interface GameSettings {
  mode: GameMode;
  startingBalance: number; // default 15_000_000
  timeLimitMinutes: number; // 0 = unlimited, or 15, 30, 45, 60
  passDevicePrivacy: boolean;
  players: PlayerConfig[];
}

export interface MoneyToast {
  id: string;
  playerId: string;
  text: string;
  positive: boolean;
  timestamp: number;
}

export interface IncomingPaymentNotice {
  id: string;
  toPlayerId: string;
  toPlayerName: string;
  toPlayerColor: string;
  toPlayerAvatar: AvatarId;
  fromPlayerName: string;
  amount: number;
  reason: string;
  kind: 'rent' | 'debt' | 'card' | 'bankrupt';
  timestamp: number;
}

export interface GameState {
  version: number;
  gameId: string;
  mode: GameMode;
  roomCode?: string;
  settings: GameSettings;
  players: PlayerState[];
  properties: Record<number, PropertyState>;
  currentPlayerIndex: number;
  turnNumber: number;
  phase: TurnPhase;
  lastDice: [number, number];
  diceRollCount: number;
  hasExtraTurn: boolean;
  chanceDeck: string[];
  communityDeck: string[];
  activeCard: CardDef | null;
  pendingAction: PendingAction | null;
  activeTrade: TradeOffer | null;
  logs: LogEntry[];
  lastIncomingPayments?: IncomingPaymentNotice[];
  startedAt: number;
  endsAt: number | null; // timestamp ms if timeLimitMinutes > 0
  winnerId: string | null;
  winReason: 'last_standing' | 'time_up' | null;
  passDevicePendingFor: string | null;
  freeParkingPot: number;
  lastEventStamp: number;
}

export interface RankingEntry {
  playerId: string;
  name: string;
  color: string;
  avatar: AvatarId;
  cash: number;
  propertyValue: number;
  buildingValue: number;
  netWorth: number;
  propertyCount: number;
  houseCount: number;
  hotelCount: number;
  bankrupt: boolean;
  rank: number;
}

export interface OnlineLobbyPlayer {
  clientId: string;
  name: string;
  color: string;
  avatar: AvatarId;
  isHost: boolean;
  ready: boolean;
  connected: boolean;
}

export interface OnlineRoomSnapshot {
  code: string;
  hostClientId: string;
  status: 'lobby' | 'playing';
  startingBalance: number;
  timeLimitMinutes: number;
  players: OnlineLobbyPlayer[];
  gameState: GameState | null;
}

export interface AudioSettings {
  muted: boolean;
  musicVolume: number; // 0..1
  sfxVolume: number; // 0..1
}
