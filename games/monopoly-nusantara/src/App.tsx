import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Building2,
  Camera,
  ChevronLeft,
  ChevronRight,
  Clock,
  Dices,
  History,
  Home,
  Settings,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  AVATAR_OPTIONS,
  JAIL_BAIL_AMOUNT,
  PLAYER_COLORS,
  formatRupiah,
  getTile,
} from './game/boardData';
import {
  applyDiceRoll,
  buildHouse,
  buyPendingProperty,
  checkWinCondition,
  confirmPayRent,
  counterTrade,
  createInitialState,
  declareBankruptcy,
  dismissPassDevice,
  endTurn,
  executeTrade,
  getCurrentPlayer,
  getLiquidationCapacity,
  getPlayerOwnedTileIds,
  mortgageProperty,
  payJailFine,
  proposeTrade,
  redeemProperty,
  rejectTrade,
  resolveActiveCard,
  sellHouse,
  settlePendingDebt,
  skipPendingProperty,
  useJailCard,
} from './game/rules';
import {
  aiBuildStep,
  aiEvaluateTrade,
  aiRaiseCash,
  aiShouldBuyProperty,
  aiShouldLeaveJail,
} from './game/ai';
import type {
  AudioSettings,
  AvatarId,
  GameSettings,
  GameState,
  IncomingPaymentNotice,
  MoneyToast,
  OnlineRoomSnapshot,
} from './game/types';
import {
  NusantaraBoardScene,
  type ActiveDiceAnim,
  type ActiveMoveAnim,
  type CameraPreset,
} from './three/NusantaraBoardScene';
import { soundEngine } from './audio/soundEngine';
import { AvatarBadge, NusantaraLogo } from './components/LogoSvg';
import { MainMenu } from './components/MainMenu';
import { SetupModal } from './components/SetupModal';
import { OnlineLobbyModal } from './components/OnlineLobbyModal';
import { PropertyManagerModal } from './components/PropertyManagerModal';
import { TradeModal } from './components/TradeModal';
import { CardModal } from './components/CardModal';
import { VictoryModal } from './components/VictoryModal';
import { GuideModal, SettingsModal } from './components/SettingsAndGuideModals';
import { TileInspectorPopover } from './components/TileInspectorPopover';
import { MoneyInPopup } from './components/MoneyInPopup';

const SAVE_KEY = 'monopoli_nusantara_save_v1';
const AUDIO_KEY = 'monopoli_nusantara_audio_v1';
const CLIENT_ID_KEY = 'monopoli_nusantara_client_id_v1';

const DEFAULT_SETTINGS: GameSettings = {
  mode: 'local',
  startingBalance: 15_000_000,
  timeLimitMinutes: 0,
  passDevicePrivacy: false,
  players: [
    { id: 'p_1', name: 'Pemain 1', isAI: false, aiDifficulty: 'normal', color: PLAYER_COLORS[0].hex, avatar: AVATAR_OPTIONS[0].id },
    { id: 'p_2', name: 'AI Bali', isAI: true, aiDifficulty: 'pemula', color: PLAYER_COLORS[1].hex, avatar: AVATAR_OPTIONS[1].id },
    { id: 'p_3', name: 'AI Jawa', isAI: true, aiDifficulty: 'normal', color: PLAYER_COLORS[2].hex, avatar: AVATAR_OPTIONS[3].id },
    { id: 'p_4', name: 'AI Borneo', isAI: true, aiDifficulty: 'agresif', color: PLAYER_COLORS[3].hex, avatar: AVATAR_OPTIONS[2].id },
  ],
};

function getOrCreateClientId(): string {
  try {
    let cid = sessionStorage.getItem(CLIENT_ID_KEY);
    if (!cid) {
      cid = `cl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      sessionStorage.setItem(CLIENT_ID_KEY, cid);
    }
    return cid;
  } catch {
    return `cl_${Date.now().toString(36)}`;
  }
}

function loadSavedGame(): GameState | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GameState;
    if (!parsed || !Array.isArray(parsed.players) || parsed.players.length < 2) return null;
    return parsed;
  } catch {
    return null;
  }
}

function loadAudioSettings(): AudioSettings {
  try {
    const raw = localStorage.getItem(AUDIO_KEY);
    if (!raw) return { muted: false, musicVolume: 0.24, sfxVolume: 0.65 };
    return JSON.parse(raw);
  } catch {
    return { muted: false, musicVolume: 0.24, sfxVolume: 0.65 };
  }
}

function formatTimer(msLeft: number): string {
  const totalSec = Math.max(0, Math.floor(msLeft / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function App() {
  const [screen, setScreen] = useState<'title' | 'playing'>('title');
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [savedGameExists, setSavedGameExists] = useState<boolean>(() => Boolean(loadSavedGame()));
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('isometric');

  // Modals & UI drawers
  const [showSetup, setShowSetup] = useState(false);
  const [showOnline, setShowOnline] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [showPropertyMgr, setShowPropertyMgr] = useState(false);
  const [showTrade, setShowTrade] = useState(false);
  const [tradeError, setTradeError] = useState<string | null>(null);
  const [inspectedTileId, setInspectedTileId] = useState<number | null>(null);
  const [mobilePanel, setMobilePanel] = useState<'none' | 'players' | 'logs'>('none');
  const [desktopLogsOpen, setDesktopLogsOpen] = useState(true);
  const [desktopPlayersOpen, setDesktopPlayersOpen] = useState(true);

  // Audio
  const [audio, setAudio] = useState<AudioSettings>(() => loadAudioSettings());

  // Animation states
  const animSeqRef = useRef(1);
  const [moveAnim, setMoveAnim] = useState<ActiveMoveAnim | null>(null);
  const [diceAnim, setDiceAnim] = useState<ActiveDiceAnim | null>(null);
  const [isAnimating, setIsAnimating] = useState(false);
  const [toasts, setToasts] = useState<MoneyToast[]>([]);
  const [moneyInNotices, setMoneyInNotices] = useState<IncomingPaymentNotice[]>([]);
  const [timeLeftMs, setTimeLeftMs] = useState<number | null>(null);

  // Online WebSocket multiplayer state
  const clientId = useMemo(() => getOrCreateClientId(), []);
  const wsRef = useRef<WebSocket | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [onlineRoom, setOnlineRoom] = useState<OnlineRoomSnapshot | null>(null);
  const [onlineError, setOnlineError] = useState<string | null>(null);

  const prevCashRef = useRef<Record<string, number>>({});
  const seenPaymentIdsRef = useRef<Set<string>>(new Set());
  const moneyInTimerRef = useRef<number | null>(null);
  const aiTimerRef = useRef<number | null>(null);
  const pendingPostAnimStateRef = useRef<GameState | null>(null);

  // Mirror screen state to body dataset for accessibility/testing
  useEffect(() => {
    if (screen === 'title') {
      document.body.dataset.state = 'title';
    } else if (gameState?.phase === 'game_over') {
      document.body.dataset.state = 'gameover';
    } else {
      document.body.dataset.state = 'playing';
    }
  }, [screen, gameState?.phase]);

  // Apply audio settings
  useEffect(() => {
    soundEngine.setSettings(audio);
    try {
      localStorage.setItem(AUDIO_KEY, JSON.stringify(audio));
    } catch {
      // ignore
    }
  }, [audio]);

  // Save local game state automatically
  useEffect(() => {
    if (!gameState || gameState.mode !== 'local') return;
    if (gameState.phase === 'game_over') {
      try {
        localStorage.removeItem(SAVE_KEY);
      } catch {
        // ignore
      }
      setSavedGameExists(false);
      return;
    }
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(gameState));
      setSavedGameExists(true);
    } catch {
      // ignore storage quota errors
    }
  }, [gameState]);

  // Spawn floating Rupiah delta toast & prominent incoming payment popup when a player receives money from another player
  useEffect(() => {
    if (!gameState) {
      prevCashRef.current = {};
      seenPaymentIdsRef.current.clear();
      setMoneyInNotices([]);
      if (moneyInTimerRef.current) {
        clearTimeout(moneyInTimerRef.current);
        moneyInTimerRef.current = null;
      }
      return;
    }

    const freshPayments = (gameState.lastIncomingPayments ?? []).filter(
      (p) => !seenPaymentIdsRef.current.has(p.id),
    );
    if (freshPayments.length > 0) {
      for (const p of freshPayments) {
        seenPaymentIdsRef.current.add(p.id);
      }
      // Show latest batch together so simultaneous card transfers (pay_each) stay tidy
      const latestTs = freshPayments[freshPayments.length - 1].timestamp;
      const batch = freshPayments.filter((p) => p.timestamp === latestTs);
      setMoneyInNotices(batch);
      soundEngine.playMoneyIn();
      if (moneyInTimerRef.current) clearTimeout(moneyInTimerRef.current);
      moneyInTimerRef.current = window.setTimeout(() => {
        setMoneyInNotices([]);
        moneyInTimerRef.current = null;
      }, 3400);
    }

    const nextMap: Record<string, number> = {};
    const newToasts: MoneyToast[] = [];
    for (const p of gameState.players) {
      nextMap[p.id] = p.cash;
      const prev = prevCashRef.current[p.id];
      if (prev !== undefined && prev !== p.cash) {
        const diff = p.cash - prev;
        newToasts.push({
          id: `${p.id}_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          playerId: p.id,
          text: `${p.name}: ${diff > 0 ? '+' : ''}${formatRupiah(diff)}`,
          positive: diff > 0,
          timestamp: Date.now(),
        });
      }
    }
    prevCashRef.current = nextMap;
    if (newToasts.length > 0) {
      // Only show generic floating pills when there is no full incoming payment popup for this tick
      if (freshPayments.length === 0) {
        setToasts((cur) => [...newToasts, ...cur].slice(0, 3));
        const hasPositive = newToasts.some((t) => t.positive);
        soundEngine.playCash(hasPositive);
        window.setTimeout(() => {
          setToasts((cur) => cur.filter((t) => !newToasts.some((n) => n.id === t.id)));
        }, 1700);
      }
    }
  }, [gameState?.lastEventStamp, gameState?.players, gameState?.lastIncomingPayments]);

  // Countdown timer for timed matches
  useEffect(() => {
    if (screen !== 'playing' || !gameState?.endsAt || gameState.phase === 'game_over') {
      setTimeLeftMs(null);
      return;
    }
    const tick = () => {
      if (!gameState.endsAt) return;
      const left = gameState.endsAt - Date.now();
      setTimeLeftMs(Math.max(0, left));
      if (left <= 0 && gameState.mode === 'local') {
        setGameState((prev) => (prev ? checkWinCondition(structuredClone(prev), Date.now()) : prev));
        soundEngine.playVictory();
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [screen, gameState?.endsAt, gameState?.phase, gameState?.mode]);

  // Start local game helper
  const startLocalGame = useCallback((settings: GameSettings) => {
    soundEngine.playClick();
    soundEngine.startMusic();
    seenPaymentIdsRef.current.clear();
    setMoneyInNotices([]);
    const initial = createInitialState(settings);
    setGameState(initial);
    setScreen('playing');
    setShowSetup(false);
    setShowOnline(false);
    setShowPropertyMgr(false);
    setShowTrade(false);
    setInspectedTileId(null);
    setCameraPreset('isometric');
    (document.activeElement as HTMLElement | null)?.blur?.();
  }, []);

  // Support ?autostart=1 for instant play / browser verification
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      const initial = createInitialState(DEFAULT_SETTINGS);
      setGameState(initial);
      setScreen('playing');
      setCameraPreset('isometric');
    }
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (e.key === 'm' || e.key === 'M') {
        setAudio((prev) => ({ ...prev, muted: !prev.muted }));
      } else if (e.key === 'Escape') {
        setInspectedTileId(null);
        setShowSettings(false);
        setShowGuide(false);
        setShowPropertyMgr(false);
        setShowTrade(false);
      } else if (screen === 'title' && !showSetup && !showOnline && !showSettings && !showGuide) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          startLocalGame(DEFAULT_SETTINGS);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [screen, showSetup, showOnline, showSettings, showGuide, startLocalGame]);

  // --- Online WebSocket connection ---
  const connectWebSocket = useCallback(() => {
    if (wsRef.current && (wsRef.current.readyState === WebSocket.OPEN || wsRef.current.readyState === WebSocket.CONNECTING)) {
      return;
    }
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
    wsRef.current = ws;

    ws.onopen = () => {
      setWsConnected(true);
      setOnlineError(null);
    };
    ws.onclose = () => {
      setWsConnected(false);
    };
    ws.onerror = () => {
      setOnlineError('Gagal terhubung ke server multiplayer.');
    };
    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data));
        if (msg.type === 'error') {
          setOnlineError(msg.message ?? 'Terjadi kesalahan.');
          return;
        }
        if (msg.room) {
          const room = msg.room as OnlineRoomSnapshot;
          setOnlineRoom(room);
          if (room.status === 'playing' && room.gameState) {
            setGameState(room.gameState);
            setScreen('playing');
            setShowOnline(false);
          }
          if (msg.diceAnim) {
            soundEngine.playDice();
            setDiceAnim(msg.diceAnim);
            setIsAnimating(true);
          }
          if (msg.moveAnim) {
            setMoveAnim(msg.moveAnim);
            setIsAnimating(true);
          }
        }
      } catch {
        // ignore malformed message
      }
    };
  }, []);

  const openOnlineModal = () => {
    soundEngine.playClick();
    setOnlineError(null);
    connectWebSocket();
    setShowOnline(true);
  };

  const sendWs = (payload: Record<string, unknown>) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    }
  };

  const isOnline = gameState?.mode === 'online';
  const currentPlayer = gameState ? getCurrentPlayer(gameState) : null;
  const isMyTurn = useMemo(() => {
    if (!gameState || !currentPlayer) return false;
    if (gameState.phase === 'game_over') return false;
    if (isOnline) return currentPlayer.id === clientId;
    return !currentPlayer.isAI;
  }, [gameState, currentPlayer, isOnline, clientId]);

  // Helper to commit animated move (local mode)
  const triggerRollWithAnimation = useCallback((stateNow: GameState) => {
    const res = applyDiceRoll(stateNow);
    animSeqRef.current += 1;
    const animId = animSeqRef.current;

    soundEngine.playDice();
    pendingPostAnimStateRef.current = res.state;
    setIsAnimating(true);
    setDiceAnim({ animId, values: res.state.lastDice });

    if (res.stepsPath.length > 0) {
      // Wait briefly for dice tumble, then start hopping pawn
      const previewState = structuredClone(stateNow);
      previewState.lastDice = res.state.lastDice;
      previewState.phase = 'moving';
      setGameState(previewState);
      window.setTimeout(() => {
        soundEngine.playHop();
        setMoveAnim({
          animId,
          playerId: getCurrentPlayer(stateNow).id,
          stepsPath: res.stepsPath,
        });
      }, 420);
    } else {
      window.setTimeout(() => {
        const finalState = pendingPostAnimStateRef.current;
        pendingPostAnimStateRef.current = null;
        if (finalState) setGameState(finalState);
        setIsAnimating(false);
      }, 650);
    }
  }, []);

  const handleDiceAnimComplete = useCallback((_animId: number) => {
    // Move animation completes the state commit if there are steps
  }, []);

  const handleMoveAnimComplete = useCallback((_animId: number) => {
    const finalState = pendingPostAnimStateRef.current;
    pendingPostAnimStateRef.current = null;
    if (finalState) {
      setGameState(finalState);
      if (finalState.pendingAction?.type === 'card_modal') {
        soundEngine.playCard();
      }
      if (finalState.phase === 'game_over') {
        soundEngine.playVictory();
      }
    }
    setMoveAnim(null);
    setIsAnimating(false);
  }, []);

  // --- Player Action Handlers (Local & Online unified) ---
  const handleRoll = () => {
    if (!gameState || isAnimating || !isMyTurn || gameState.phase !== 'pre_roll') return;
    soundEngine.playClick();
    if (isOnline) {
      sendWs({ type: 'game:action', action: 'roll' });
    } else {
      triggerRollWithAnimation(gameState);
    }
  };

  const handleBuy = () => {
    if (!gameState || !isMyTurn) return;
    soundEngine.playBuild();
    if (isOnline) sendWs({ type: 'game:action', action: 'buy' });
    else setGameState(buyPendingProperty(gameState));
  };

  const handleSkip = () => {
    if (!gameState || !isMyTurn) return;
    soundEngine.playClick();
    if (isOnline) sendWs({ type: 'game:action', action: 'skip' });
    else setGameState(skipPendingProperty(gameState));
  };

  const handlePayRent = () => {
    if (!gameState || !isMyTurn) return;
    soundEngine.playClick();
    if (isOnline) sendWs({ type: 'game:action', action: 'pay_rent' });
    else setGameState(confirmPayRent(gameState));
  };

  const handleResolveCard = () => {
    if (!gameState || !isMyTurn) return;
    soundEngine.playCard();
    if (isOnline) sendWs({ type: 'game:action', action: 'resolve_card' });
    else setGameState(resolveActiveCard(gameState));
  };

  const handlePayDebt = () => {
    if (!gameState || !isMyTurn) return;
    soundEngine.playClick();
    if (isOnline) sendWs({ type: 'game:action', action: 'pay_debt' });
    else setGameState(settlePendingDebt(gameState));
  };

  const handleBankrupt = () => {
    if (!gameState || !currentPlayer || !isMyTurn) return;
    if (isOnline) sendWs({ type: 'game:action', action: 'bankrupt' });
    else {
      const next = declareBankruptcy(
        gameState,
        currentPlayer.id,
        gameState.pendingAction?.debt?.creditorId ?? null,
      );
      setGameState(next);
      if (next.phase === 'game_over') soundEngine.playVictory();
    }
  };

  const handlePayJail = () => {
    if (!gameState || !isMyTurn) return;
    soundEngine.playCash(false);
    if (isOnline) sendWs({ type: 'game:action', action: 'pay_jail' });
    else setGameState(payJailFine(gameState));
  };

  const handleUseJailCard = () => {
    if (!gameState || !isMyTurn) return;
    soundEngine.playCard();
    if (isOnline) sendWs({ type: 'game:action', action: 'use_jail_card' });
    else setGameState(useJailCard(gameState));
  };

  const handleEndTurn = () => {
    if (!gameState || isAnimating || !isMyTurn || gameState.phase !== 'post_roll') return;
    soundEngine.playClick();
    if (isOnline) sendWs({ type: 'game:action', action: 'end_turn' });
    else {
      const next = endTurn(gameState);
      setGameState(next);
      if (next.phase === 'game_over') soundEngine.playVictory();
    }
  };

  const handleBuild = (tileId: number) => {
    if (!gameState || !currentPlayer) return;
    soundEngine.playBuild();
    const actorId = isOnline ? clientId : currentPlayer.id;
    if (isOnline) sendWs({ type: 'game:action', action: 'build', tileId });
    else setGameState(buildHouse(gameState, actorId, tileId));
  };

  const handleSellHouse = (tileId: number) => {
    if (!gameState || !currentPlayer) return;
    soundEngine.playCash(true);
    const actorId = isOnline ? clientId : currentPlayer.id;
    if (isOnline) sendWs({ type: 'game:action', action: 'sell_house', tileId });
    else setGameState(sellHouse(gameState, actorId, tileId));
  };

  const handleMortgage = (tileId: number) => {
    if (!gameState || !currentPlayer) return;
    soundEngine.playCash(true);
    const actorId = isOnline ? clientId : currentPlayer.id;
    if (isOnline) sendWs({ type: 'game:action', action: 'mortgage', tileId });
    else setGameState(mortgageProperty(gameState, actorId, tileId));
  };

  const handleRedeem = (tileId: number) => {
    if (!gameState || !currentPlayer) return;
    soundEngine.playCash(false);
    const actorId = isOnline ? clientId : currentPlayer.id;
    if (isOnline) sendWs({ type: 'game:action', action: 'redeem', tileId });
    else setGameState(redeemProperty(gameState, actorId, tileId));
  };

  // --- Trade Handlers (with immediate AI evaluation in local mode) ---
  const handleProposeTrade = (offer: {
    toPlayerId: string;
    giveCash: number;
    givePropertyIds: number[];
    requestCash: number;
    requestPropertyIds: number[];
  }) => {
    if (!gameState || !currentPlayer) return;
    setTradeError(null);
    if (isOnline) {
      sendWs({ type: 'game:action', action: 'trade_propose', offer });
      setShowTrade(false);
      return;
    }

    const res = proposeTrade(gameState, {
      fromPlayerId: currentPlayer.id,
      ...offer,
    });
    if (res.error) {
      setTradeError(res.error);
      return;
    }

    const targetPlayer = res.state.players.find((p) => p.id === offer.toPlayerId);
    if (targetPlayer?.isAI && res.state.activeTrade) {
      const evalRes = aiEvaluateTrade(res.state, res.state.activeTrade);
      if (evalRes.decision === 'accept') {
        soundEngine.playBuild();
        setGameState(executeTrade(res.state));
        setShowTrade(false);
      } else if (evalRes.decision === 'counter' && evalRes.counterCashDiff) {
        const counterRes = counterTrade(res.state, {
          giveCash: offer.requestCash,
          givePropertyIds: offer.requestPropertyIds,
          requestCash: Math.min(currentPlayer.cash, offer.giveCash + evalRes.counterCashDiff),
          requestPropertyIds: offer.givePropertyIds,
          note: evalRes.note,
        });
        if (!counterRes.error) {
          setGameState(counterRes.state);
        } else {
          setGameState(rejectTrade(res.state, evalRes.note));
          setShowTrade(false);
        }
      } else {
        setGameState(rejectTrade(res.state, evalRes.note));
        setTradeError(`${targetPlayer.name}: "${evalRes.note}"`);
      }
    } else {
      setGameState(res.state);
      setShowTrade(false);
    }
  };

  // --- Automated AI Turn Sequencer (Local Mode Only) ---
  useEffect(() => {
    if (aiTimerRef.current) {
      clearTimeout(aiTimerRef.current);
      aiTimerRef.current = null;
    }
    if (
      screen !== 'playing' ||
      !gameState ||
      gameState.mode !== 'local' ||
      gameState.phase === 'game_over' ||
      isAnimating ||
      gameState.activeTrade !== null
    ) {
      return;
    }
    const cur = getCurrentPlayer(gameState);
    if (!cur || !cur.isAI || cur.bankrupt) return;

    aiTimerRef.current = window.setTimeout(() => {
      if (gameState.phase === 'pre_roll') {
        if (cur.inJail) {
          const choice = aiShouldLeaveJail(gameState, cur);
          if (choice === 'card') {
            setGameState(useJailCard(gameState));
            return;
          }
          if (choice === 'pay') {
            setGameState(payJailFine(gameState));
            return;
          }
        }
        triggerRollWithAnimation(gameState);
        return;
      }

      if (gameState.phase === 'action_required' && gameState.pendingAction) {
        const pa = gameState.pendingAction;
        if (pa.type === 'buy_offer' && pa.tileId !== undefined) {
          if (aiShouldBuyProperty(gameState, cur, pa.tileId)) {
            soundEngine.playBuild();
            setGameState(buyPendingProperty(gameState));
          } else {
            setGameState(skipPendingProperty(gameState));
          }
          return;
        }
        if (pa.type === 'pay_rent') {
          setGameState(confirmPayRent(gameState));
          return;
        }
        if (pa.type === 'card_modal') {
          setGameState(resolveActiveCard(gameState));
          return;
        }
        if (pa.type === 'pay_debt' && pa.debt) {
          const raised = aiRaiseCash(gameState, cur.id, pa.debt.amount);
          const updatedCur = raised.players.find((p) => p.id === cur.id)!;
          if (updatedCur.cash >= pa.debt.amount) {
            setGameState(settlePendingDebt(raised));
          } else {
            const after = declareBankruptcy(raised, cur.id, pa.debt.creditorId);
            setGameState(after);
            if (after.phase === 'game_over') soundEngine.playVictory();
          }
          return;
        }
      }

      if (gameState.phase === 'post_roll') {
        const built = aiBuildStep(gameState, cur.id);
        const next = endTurn(built);
        setGameState(next);
        if (next.phase === 'game_over') soundEngine.playVictory();
      }
    }, 950);

    return () => {
      if (aiTimerRef.current) clearTimeout(aiTimerRef.current);
    };
  }, [screen, gameState, isAnimating, triggerRollWithAnimation]);

  const activeIncomingTrade =
    gameState?.activeTrade &&
    (isOnline
      ? gameState.activeTrade.toPlayerId === clientId
      : !gameState.players.find((p) => p.id === gameState.activeTrade?.toPlayerId)?.isAI)
      ? gameState.activeTrade
      : null;

  const canActPassDevice = Boolean(
    gameState?.passDevicePendingFor && gameState.mode === 'local',
  );

  const myManagedPlayerId = isOnline ? clientId : (currentPlayer?.id ?? '');
  const pendingDebtInfo = gameState?.pendingAction?.debt;
  const maxRaiseCash =
    currentPlayer && gameState ? currentPlayer.cash + getLiquidationCapacity(gameState, currentPlayer.id) : 0;

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#cde8ef]">
      {/* Live 3D Nusantara Archipelago Board (always mounted once) */}
      <NusantaraBoardScene
        screenMode={screen}
        gameState={gameState}
        cameraPreset={cameraPreset}
        moveAnim={moveAnim}
        diceAnim={diceAnim}
        onTileClick={(tileId) => {
          soundEngine.playClick();
          setInspectedTileId(tileId);
        }}
        onMoveAnimComplete={handleMoveAnimComplete}
        onDiceAnimComplete={handleDiceAnimComplete}
      />

      {/* TITLE SCREEN */}
      {screen === 'title' && (
        <MainMenu
          hasSavedGame={savedGameExists}
          onQuickStart={() => startLocalGame(DEFAULT_SETTINGS)}
          onContinue={() => {
            const saved = loadSavedGame();
            if (saved) {
              soundEngine.playClick();
              soundEngine.startMusic();
              // Seed seen payment IDs so resuming a saved game doesn't replay old popups
              seenPaymentIdsRef.current = new Set(
                (saved.lastIncomingPayments ?? []).map((p) => p.id),
              );
              setMoneyInNotices([]);
              setGameState(saved);
              setScreen('playing');
            }
          }}
          onLocalSetup={() => {
            soundEngine.playClick();
            setShowSetup(true);
          }}
          onOnlineOpen={openOnlineModal}
          onSettingsOpen={() => {
            soundEngine.playClick();
            setShowSettings(true);
          }}
          onGuideOpen={() => {
            soundEngine.playClick();
            setShowGuide(true);
          }}
        />
      )}

      {/* ACTIVE PLAYING HUD */}
      {screen === 'playing' && gameState && currentPlayer && (
        <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between">
          {/* Top compact header bar */}
          <header
            className="pointer-events-auto flex items-center justify-between gap-2 px-3 py-2 border-b border-[#c9922c]/30 shadow-sm"
            style={{ backgroundColor: 'rgba(248, 245, 239, 0.94)' }}
          >
            <div className="flex items-center gap-3 min-w-0">
              <NusantaraLogo compact />
              <span className="hidden md:inline text-xs font-semibold text-[#5f665f] whitespace-nowrap">
                Putaran {gameState.turnNumber}
                {gameState.roomCode ? ` · Room ${gameState.roomCode}` : ''}
              </span>
              {timeLeftMs !== null && (
                <span className="inline-flex items-center gap-1 text-xs font-mono font-bold text-[#b84a32] tabular-nums whitespace-nowrap">
                  <Clock className="w-3.5 h-3.5" />
                  {formatTimer(timeLeftMs)}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {/* Camera presets */}
              <div className="hidden sm:flex items-center gap-1 p-0.5 rounded-lg bg-[#e9e3d5]">
                {(['isometric', 'top', 'follow'] as CameraPreset[]).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setCameraPreset(preset)}
                    className={`px-2 py-1 rounded-md text-[11px] font-bold cursor-pointer whitespace-nowrap ${
                      cameraPreset === preset ? 'bg-white text-[#1f2421] shadow-sm' : 'text-[#5f665f]'
                    }`}
                  >
                    {preset === 'isometric' ? 'Isometrik' : preset === 'top' ? 'Atas' : 'Fokus'}
                  </button>
                ))}
              </div>
              <button
                type="button"
                aria-label="Ganti sudut kamera"
                onClick={() =>
                  setCameraPreset((c) => (c === 'isometric' ? 'top' : c === 'top' ? 'follow' : 'isometric'))
                }
                className="sm:hidden p-2 rounded-lg bg-[#e9e3d5] text-[#1f2421] cursor-pointer"
              >
                <Camera className="w-4 h-4" />
              </button>

              <button
                type="button"
                aria-label={audio.muted ? 'Aktifkan suara' : 'Bisukan suara'}
                onClick={() => setAudio((a) => ({ ...a, muted: !a.muted }))}
                className="p-2 rounded-lg bg-[#e9e3d5] hover:bg-[#ddd4be] text-[#1f2421] cursor-pointer"
              >
                {audio.muted ? <VolumeX className="w-4 h-4 text-[#b84a32]" /> : <Volume2 className="w-4 h-4 text-[#0f766e]" />}
              </button>

              <button
                type="button"
                aria-label="Pengaturan permainan"
                onClick={() => setShowSettings(true)}
                className="p-2 rounded-lg bg-[#e9e3d5] hover:bg-[#ddd4be] text-[#1f2421] cursor-pointer"
              >
                <Settings className="w-4 h-4" />
              </button>

              <button
                type="button"
                aria-label="Kembali ke menu utama"
                onClick={() => {
                  soundEngine.playClick();
                  setScreen('title');
                }}
                className="p-2 rounded-lg bg-[#e9e3d5] hover:bg-[#ddd4be] text-[#1f2421] cursor-pointer"
              >
                <Home className="w-4 h-4" />
              </button>
            </div>
          </header>

          {/* Prominent Incoming Money Popup (player-to-player rent/debt/card/bankruptcy transfer) */}
          <MoneyInPopup
            notices={moneyInNotices}
            localClientId={isOnline ? clientId : undefined}
            onDismiss={() => {
              if (moneyInTimerRef.current) {
                clearTimeout(moneyInTimerRef.current);
                moneyInTimerRef.current = null;
              }
              setMoneyInNotices([]);
            }}
          />

          {/* Floating Rupiah transaction toasts */}
          <div className="fixed top-16 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-1.5 pointer-events-none">
            {toasts.map((t) => (
              <div
                key={t.id}
                className={`px-3.5 py-1.5 rounded-full text-xs font-mono font-bold text-white shadow-lg animate-money-float ${
                  t.positive ? 'bg-[#0f766e]' : 'bg-[#b84a32]'
                }`}
              >
                {t.text}
              </div>
            ))}
          </div>

          {/* Middle area: Left history log & Right players panel (collapsible on mobile & desktop) */}
          <div className="relative flex-1 flex justify-between items-start p-2 sm:p-3 overflow-hidden pointer-events-none">
            {/* Desktop Left History Log */}
            <aside className="hidden lg:flex items-start pointer-events-auto max-h-[320px]">
              {desktopLogsOpen ? (
                <div
                  className="w-60 max-h-[320px] flex flex-col rounded-2xl border border-[#1f2421]/15 shadow-lg overflow-hidden"
                  style={{ backgroundColor: 'rgba(248, 245, 239, 0.92)' }}
                >
                  <div className="flex items-center justify-between px-3 py-2 border-b border-[#1f2421]/10 bg-[#efe7d3]/80">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1f2421]">
                      <History className="w-3.5 h-3.5 text-[#0f766e]" />
                      Riwayat Keuangan
                    </span>
                    <button
                      type="button"
                      aria-label="Sembunyikan riwayat"
                      onClick={() => setDesktopLogsOpen(false)}
                      className="p-1 rounded hover:bg-black/10 cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="flex-1 overflow-y-auto nusa-scroll p-2.5 space-y-1.5 text-[11px]">
                    {gameState.logs.map((entry) => (
                      <div key={entry.id} className="pb-1.5 border-b border-[#1f2421]/8 leading-snug">
                        <span className="font-mono text-[#7a7d76] mr-1">P{entry.turn}</span>
                        <span className="text-[#232824]">{entry.message}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setDesktopLogsOpen(true)}
                  className="px-2.5 py-2 rounded-xl border border-[#1f2421]/15 shadow-md text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  style={{ backgroundColor: 'rgba(248, 245, 239, 0.94)' }}
                >
                  <History className="w-4 h-4 text-[#0f766e]" />
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              )}
            </aside>

            {/* Mobile drawer toggle chips */}
            <div className="flex lg:hidden flex-col gap-1.5 pointer-events-auto">
              <button
                type="button"
                onClick={() => setMobilePanel((p) => (p === 'players' ? 'none' : 'players'))}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold border border-[#1f2421]/15 shadow-md cursor-pointer"
                style={{ backgroundColor: 'rgba(248, 245, 239, 0.94)' }}
              >
                <Users className="w-3.5 h-3.5 text-[#0f766e]" />
                Pemain
              </button>
              <button
                type="button"
                onClick={() => setMobilePanel((p) => (p === 'logs' ? 'none' : 'logs'))}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold border border-[#1f2421]/15 shadow-md cursor-pointer"
                style={{ backgroundColor: 'rgba(248, 245, 239, 0.94)' }}
              >
                <History className="w-3.5 h-3.5 text-[#b84a32]" />
                Riwayat
              </button>
            </div>

            {/* Desktop Right Players Panel */}
            <aside className="hidden lg:flex items-start pointer-events-auto h-full max-h-[calc(100vh-180px)]">
              {desktopPlayersOpen ? (
                <div
                  className="w-64 flex flex-col max-h-full rounded-2xl border border-[#1f2421]/15 shadow-lg overflow-hidden"
                  style={{ backgroundColor: 'rgba(248, 245, 239, 0.92)' }}
                >
                  <div className="flex items-center justify-between px-3 py-2 border-b border-[#1f2421]/10 bg-[#efe7d3]/80">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1f2421]">
                      <Users className="w-3.5 h-3.5 text-[#0f766e]" />
                      Daftar Pemain ({gameState.players.filter((p) => !p.bankrupt).length})
                    </span>
                    <button
                      type="button"
                      aria-label="Sembunyikan daftar pemain"
                      onClick={() => setDesktopPlayersOpen(false)}
                      className="p-1 rounded hover:bg-black/10 cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="flex-1 overflow-y-auto nusa-scroll p-2.5 space-y-2">
                    {gameState.players.map((p, idx) => {
                      const active = idx === gameState.currentPlayerIndex && !p.bankrupt;
                      const propCount = getPlayerOwnedTileIds(gameState, p.id).length;
                      return (
                        <div
                          key={p.id}
                          className={`p-2.5 rounded-xl border transition-colors ${
                            p.bankrupt
                              ? 'bg-[#e6e4de]/70 border-transparent opacity-60'
                              : active
                                ? 'bg-white border-[#c9922c] shadow-sm'
                                : 'bg-white/80 border-[#1f2421]/10'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <AvatarBadge avatar={p.avatar} color={p.color} size={30} />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-1">
                                <span className={`text-xs font-bold truncate ${p.bankrupt ? 'line-through' : ''}`}>
                                  {p.name}
                                </span>
                                {active && (
                                  <span className="text-[10px] font-bold text-[#b84a32] whitespace-nowrap">
                                    Giliran
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] text-[#5f665f]">
                                {p.isAI ? `AI ${p.aiDifficulty}` : 'Manusia'}
                                {p.inJail ? ' · Penjara' : ''}
                                {p.bankrupt ? ' · Bangkrut' : ''}
                              </div>
                            </div>
                          </div>
                          <div className="mt-1.5 flex items-center justify-between text-xs">
                            <span className="font-mono font-bold text-[#0f766e] tabular-nums">
                              {formatRupiah(p.cash)}
                            </span>
                            <span className="text-[11px] font-semibold text-[#5f665f] tabular-nums">
                              {propCount} aset
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setDesktopPlayersOpen(true)}
                  className="px-2.5 py-2 rounded-xl border border-[#1f2421]/15 shadow-md text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  style={{ backgroundColor: 'rgba(248, 245, 239, 0.94)' }}
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <Users className="w-4 h-4 text-[#0f766e]" />
                </button>
              )}
            </aside>

            {/* Mobile expandable drawer overlay */}
            {mobilePanel !== 'none' && (
              <div
                className="lg:hidden absolute top-2 left-2 right-2 max-h-[55vh] z-20 flex flex-col rounded-2xl border border-[#c9922c]/45 shadow-2xl overflow-hidden pointer-events-auto"
                style={{ backgroundColor: 'rgba(248, 245, 239, 0.97)' }}
              >
                <div className="flex items-center justify-between px-3.5 py-2 bg-[#efe7d3] border-b border-[#1f2421]/10">
                  <span className="text-xs font-bold">
                    {mobilePanel === 'players' ? 'Daftar Pemain' : 'Riwayat Keuangan'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setMobilePanel('none')}
                    className="text-xs font-bold text-[#b84a32] cursor-pointer"
                  >
                    Tutup
                  </button>
                </div>
                <div className="flex-1 overflow-y-auto nusa-scroll p-3 space-y-2 text-xs">
                  {mobilePanel === 'players'
                    ? gameState.players.map((p, idx) => (
                        <div key={p.id} className="flex items-center justify-between p-2 rounded-lg bg-white border border-[#1f2421]/10">
                          <div className="flex items-center gap-2 min-w-0">
                            <AvatarBadge avatar={p.avatar} color={p.color} size={26} />
                            <div className="truncate">
                              <div className="font-bold truncate">
                                {p.name} {idx === gameState.currentPlayerIndex ? '★' : ''}
                              </div>
                              <div className="text-[10px] text-[#5f665f]">
                                {getPlayerOwnedTileIds(gameState, p.id).length} aset {p.inJail ? '· Penjara' : ''}
                              </div>
                            </div>
                          </div>
                          <span className="font-mono font-bold text-[#0f766e] tabular-nums">
                            {formatRupiah(p.cash)}
                          </span>
                        </div>
                      ))
                    : gameState.logs.map((entry) => (
                        <div key={entry.id} className="pb-1.5 border-b border-[#1f2421]/8">
                          <span className="font-mono text-[#7a7d76] mr-1">P{entry.turn}</span>
                          {entry.message}
                        </div>
                      ))}
                </div>
              </div>
            )}
          </div>

          {/* Contextual Action Panel (Buy / Pay Rent / Debt) */}
          {!isAnimating && isMyTurn && gameState.phase === 'action_required' && gameState.pendingAction && (
            <div className="pointer-events-auto flex justify-center px-3 pb-2">
              {gameState.pendingAction.type === 'buy_offer' && gameState.pendingAction.tileId !== undefined && (() => {
                const tile = getTile(gameState.pendingAction.tileId);
                const price = tile.price ?? 0;
                const canAfford = currentPlayer.cash >= price;
                return (
                  <div
                    className="w-full max-w-md rounded-2xl border-2 border-[#c9922c] p-4 shadow-2xl animate-pop-in"
                    style={{ backgroundColor: 'rgba(248, 245, 239, 0.98)' }}
                  >
                    <div className="flex items-center gap-3 mb-3">
                      <span
                        className="w-4 h-11 rounded-md shrink-0"
                        style={{ backgroundColor: tile.colorHex ?? '#1e3a5f' }}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] font-semibold text-[#5f665f]">
                          Properti Tersedia · {tile.region ?? 'Nusantara'}
                        </div>
                        <h3 className="font-display font-bold text-lg truncate">{tile.name}</h3>
                      </div>
                      <div className="text-right">
                        <div className="text-[10px] text-[#5f665f]">Harga</div>
                        <div className="font-mono font-bold text-sm text-[#0f766e] tabular-nums">
                          {formatRupiah(price)}
                        </div>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={handleSkip}
                        className="flex-1 py-2.5 rounded-xl font-bold text-sm border border-[#1f2421]/18 bg-white hover:bg-[#efe7d3] cursor-pointer"
                      >
                        LEWATI
                      </button>
                      <button
                        type="button"
                        disabled={!canAfford}
                        onClick={handleBuy}
                        className="flex-1 py-2.5 rounded-xl font-bold text-sm text-white bg-[#0f766e] hover:bg-[#0b5d57] disabled:opacity-45 cursor-pointer"
                      >
                        {canAfford ? 'BELI' : 'Saldo Kurang'}
                      </button>
                    </div>
                  </div>
                );
              })()}

              {gameState.pendingAction.type === 'pay_rent' && gameState.pendingAction.tileId !== undefined && (() => {
                const tile = getTile(gameState.pendingAction.tileId);
                const owner = gameState.players.find((p) => p.id === gameState.pendingAction?.ownerId);
                const amt = gameState.pendingAction.amount ?? 0;
                return (
                  <div
                    className="w-full max-w-md rounded-2xl border-2 border-[#b84a32] p-4 shadow-2xl animate-pop-in"
                    style={{ backgroundColor: 'rgba(248, 245, 239, 0.98)' }}
                  >
                    <div className="text-xs font-bold text-[#b84a32] mb-1">Wajib Bayar Sewa</div>
                    <p className="text-sm text-[#1f2421] mb-3">
                      Kamu berhenti di <strong>{tile.name}</strong> milik <strong>{owner?.name}</strong>.
                    </p>
                    <button
                      type="button"
                      onClick={handlePayRent}
                      className="w-full py-2.5 rounded-xl font-bold text-sm text-white bg-[#b84a32] hover:bg-[#933926] cursor-pointer"
                    >
                      Bayar Sewa {formatRupiah(amt)}
                    </button>
                  </div>
                );
              })()}

              {gameState.pendingAction.type === 'pay_debt' && pendingDebtInfo && (
                <div
                  className="w-full max-w-md rounded-2xl border-2 border-[#b84a32] p-4 shadow-2xl animate-pop-in space-y-3"
                  style={{ backgroundColor: 'rgba(248, 245, 239, 0.98)' }}
                >
                  <div>
                    <div className="text-xs font-bold text-[#b84a32]">Saldo Tidak Mencukupi</div>
                    <p className="text-sm">
                      Kewajiban <strong>{formatRupiah(pendingDebtInfo.amount)}</strong> ({pendingDebtInfo.reason}). Saldo saat ini{' '}
                      <span className="font-mono font-bold tabular-nums">{formatRupiah(currentPlayer.cash)}</span>.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setShowPropertyMgr(true)}
                      className="flex-1 py-2 px-3 rounded-xl font-bold text-xs bg-[#efe7d3] hover:bg-[#e4d7b7] cursor-pointer"
                    >
                      Jual / Gadai Aset
                    </button>
                    {currentPlayer.cash >= pendingDebtInfo.amount ? (
                      <button
                        type="button"
                        onClick={handlePayDebt}
                        className="flex-1 py-2 px-3 rounded-xl font-bold text-xs text-white bg-[#0f766e] hover:bg-[#0b5d57] cursor-pointer"
                      >
                        Lunasi Sekarang
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleBankrupt}
                        className="flex-1 py-2 px-3 rounded-xl font-bold text-xs text-white bg-[#b84a32] hover:bg-[#8c321f] cursor-pointer"
                      >
                        {maxRaiseCash < pendingDebtInfo.amount ? 'Nyatakan Bangkrut' : 'Menyerah (Bangkrut)'}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Unified Bottom Action Dock */}
          <footer className="pointer-events-auto px-2 pb-2 sm:px-4 sm:pb-3 flex justify-center">
            <div
              className="w-full max-w-3xl rounded-2xl border border-[#c9922c]/45 px-3 py-2.5 sm:px-4 sm:py-3 shadow-xl flex flex-wrap items-center justify-between gap-2"
              style={{ backgroundColor: 'rgba(248, 245, 239, 0.95)' }}
            >
              {/* Active turn player readout */}
              <div className="flex items-center gap-2.5 min-w-0">
                <AvatarBadge avatar={currentPlayer.avatar} color={currentPlayer.color} size={34} />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#1f2421] truncate flex items-center gap-1.5">
                    <span>{currentPlayer.name}</span>
                    {currentPlayer.isAI && <span className="text-[10px] font-semibold text-[#5f665f]">(AI)</span>}
                  </div>
                  <div className="text-[11px] font-mono font-bold text-[#0f766e] tabular-nums">
                    {formatRupiah(currentPlayer.cash)} · Dadu {gameState.lastDice[0]}+{gameState.lastDice[1]}
                  </div>
                </div>
              </div>

              {/* Action buttons */}
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                {isMyTurn && currentPlayer.inJail && gameState.phase === 'pre_roll' && (
                  <>
                    <button
                      type="button"
                      disabled={currentPlayer.cash < JAIL_BAIL_AMOUNT}
                      onClick={handlePayJail}
                      className="px-3 py-2 rounded-xl text-xs font-bold text-white bg-[#b84a32] hover:bg-[#8c321f] disabled:opacity-40 cursor-pointer whitespace-nowrap"
                    >
                      Bayar {formatRupiah(JAIL_BAIL_AMOUNT)}
                    </button>
                    {currentPlayer.getOutOfJailCards > 0 && (
                      <button
                        type="button"
                        onClick={handleUseJailCard}
                        className="px-3 py-2 rounded-xl text-xs font-bold text-white bg-[#c9922c] hover:bg-[#a6761f] cursor-pointer whitespace-nowrap"
                      >
                        Pakai Kartu Bebas
                      </button>
                    )}
                  </>
                )}

                <button
                  type="button"
                  onClick={() => setShowPropertyMgr(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border border-[#1f2421]/18 bg-white hover:bg-[#efe7d3] cursor-pointer whitespace-nowrap"
                >
                  <Building2 className="w-3.5 h-3.5 text-[#0f766e]" />
                  Properti
                </button>

                <button
                  type="button"
                  disabled={!isMyTurn}
                  onClick={() => {
                    setTradeError(null);
                    setShowTrade(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border border-[#1f2421]/18 bg-white hover:bg-[#efe7d3] disabled:opacity-45 cursor-pointer whitespace-nowrap"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5 text-[#1e3a5f]" />
                  Tukar
                </button>

                {gameState.phase === 'pre_roll' ? (
                  <button
                    type="button"
                    disabled={!isMyTurn || isAnimating}
                    onClick={handleRoll}
                    className="inline-flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold text-white bg-[#0f766e] hover:bg-[#0b5d57] disabled:opacity-45 cursor-pointer whitespace-nowrap shadow-sm"
                  >
                    <Dices className="w-4 h-4" />
                    {isMyTurn ? 'KOCOK DADU' : currentPlayer.isAI ? 'Giliran AI...' : 'Menunggu...'}
                  </button>
                ) : gameState.phase === 'post_roll' ? (
                  <button
                    type="button"
                    disabled={!isMyTurn || isAnimating}
                    onClick={handleEndTurn}
                    className="px-4 sm:px-5 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold text-white bg-[#c9922c] hover:bg-[#a6761f] disabled:opacity-45 cursor-pointer whitespace-nowrap shadow-sm"
                  >
                    {gameState.hasExtraTurn ? 'LEMPAR LAGI' : 'SELESAI GILIRAN'}
                  </button>
                ) : (
                  <span className="px-3 py-2 text-xs font-bold text-[#5f665f] whitespace-nowrap">
                    {isAnimating ? 'Bergerak...' : currentPlayer.isAI ? 'AI Berpikir...' : 'Pilih Aksi'}
                  </span>
                )}
              </div>
            </div>
          </footer>
        </div>
      )}

      {/* Local Pass-Device Privacy Curtain */}
      {screen === 'playing' && canActPassDevice && gameState && currentPlayer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-[#1e3a5f]/92">
          <div className="w-full max-w-sm rounded-2xl bg-[#f8f5ef] border-2 border-[#c9922c] p-6 text-center space-y-4 shadow-2xl">
            <AvatarBadge avatar={currentPlayer.avatar} color={currentPlayer.color} size={56} />
            <h2 className="font-display font-bold text-2xl text-[#1f2421]">
              Giliran {currentPlayer.name}
            </h2>
            <p className="text-xs text-[#5f665f]">
              Serahkan perangkat kepada <strong>{currentPlayer.name}</strong>. Informasi keuangan disembunyikan hingga kamu siap.
            </p>
            <button
              type="button"
              onClick={() => setGameState(dismissPassDevice(gameState))}
              className="w-full py-3 rounded-xl font-bold text-sm text-white bg-[#0f766e] hover:bg-[#0b5d57] cursor-pointer"
            >
              Saya Siap Bermain
            </button>
          </div>
        </div>
      )}

      {/* Card Modal */}
      {screen === 'playing' && gameState?.pendingAction?.type === 'card_modal' && gameState.pendingAction.card && !isAnimating && (
        <CardModal
          card={gameState.pendingAction.card}
          isHumanTurn={isMyTurn}
          onConfirm={handleResolveCard}
        />
      )}

      {/* Incoming Trade Modal */}
      {screen === 'playing' && gameState && activeIncomingTrade && (
        <TradeModal
          state={gameState}
          initiatorId={activeIncomingTrade.toPlayerId}
          incomingOffer={activeIncomingTrade}
          onPropose={() => {}}
          onAcceptIncoming={() => {
            soundEngine.playBuild();
            if (isOnline) sendWs({ type: 'game:action', action: 'trade_accept' });
            else setGameState(executeTrade(gameState));
          }}
          onRejectIncoming={() => {
            soundEngine.playClick();
            if (isOnline) sendWs({ type: 'game:action', action: 'trade_reject' });
            else setGameState(rejectTrade(gameState));
          }}
          onCounterIncoming={(counter) => {
            if (isOnline) {
              sendWs({ type: 'game:action', action: 'trade_counter', counter });
              return;
            }
            const cRes = counterTrade(gameState, counter);
            if (cRes.error) {
              setTradeError(cRes.error);
              return;
            }
            const target = cRes.state.players.find((p) => p.id === cRes.state.activeTrade?.toPlayerId);
            if (target?.isAI && cRes.state.activeTrade) {
              const ev = aiEvaluateTrade(cRes.state, cRes.state.activeTrade);
              if (ev.decision === 'accept') {
                setGameState(executeTrade(cRes.state));
              } else {
                setGameState(rejectTrade(cRes.state, ev.note));
              }
            } else {
              setGameState(cRes.state);
            }
          }}
          onClose={() => {
            if (isOnline) sendWs({ type: 'game:action', action: 'trade_reject' });
            else setGameState(rejectTrade(gameState));
          }}
          errorMessage={tradeError}
        />
      )}

      {/* Outgoing Trade Modal */}
      {screen === 'playing' && gameState && showTrade && currentPlayer && !activeIncomingTrade && (
        <TradeModal
          state={gameState}
          initiatorId={isOnline ? clientId : currentPlayer.id}
          onPropose={handleProposeTrade}
          onClose={() => {
            setShowTrade(false);
            setTradeError(null);
          }}
          errorMessage={tradeError}
        />
      )}

      {/* Property Manager Modal */}
      {screen === 'playing' && gameState && showPropertyMgr && (
        <PropertyManagerModal
          state={gameState}
          playerId={myManagedPlayerId}
          onBuild={handleBuild}
          onSellHouse={handleSellHouse}
          onMortgage={handleMortgage}
          onRedeem={handleRedeem}
          onClose={() => setShowPropertyMgr(false)}
        />
      )}

      {/* Tile Inspector Popover */}
      {screen === 'playing' && gameState && inspectedTileId !== null && (
        <TileInspectorPopover
          state={gameState}
          tileId={inspectedTileId}
          onClose={() => setInspectedTileId(null)}
        />
      )}

      {/* Victory Podium Modal */}
      {screen === 'playing' && gameState?.phase === 'game_over' && (
        <VictoryModal
          state={gameState}
          onPlayAgain={() => startLocalGame(gameState.settings)}
          onMainMenu={() => {
            soundEngine.playClick();
            setScreen('title');
          }}
        />
      )}

      {/* Setup / Online / Settings / Guide Modals */}
      {showSetup && (
        <SetupModal
          initialSettings={DEFAULT_SETTINGS}
          onClose={() => setShowSetup(false)}
          onStart={startLocalGame}
        />
      )}

      {showOnline && (
        <OnlineLobbyModal
          room={onlineRoom}
          clientId={clientId}
          connected={wsConnected}
          errorMessage={onlineError}
          onCreateRoom={(payload: {
            name: string;
            avatar: AvatarId;
            startingBalance: number;
            timeLimitMinutes: number;
          }) => {
            sendWs({ type: 'room:create', clientId, ...payload });
          }}
          onJoinRoom={(payload: { code: string; name: string; avatar: AvatarId }) => {
            sendWs({ type: 'room:join', clientId, ...payload });
          }}
          onStartRoom={() => sendWs({ type: 'room:start' })}
          onClose={() => setShowOnline(false)}
        />
      )}

      {showSettings && (
        <SettingsModal
          audio={audio}
          onChangeAudio={setAudio}
          onClose={() => setShowSettings(false)}
        />
      )}

      {showGuide && <GuideModal onClose={() => setShowGuide(false)} />}
    </div>
  );
}
