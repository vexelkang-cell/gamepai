import http from 'http';
import path from 'path';
import fs from 'fs';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import {
  applyDiceRoll,
  buildHouse,
  buyPendingProperty,
  confirmPayRent,
  counterTrade,
  createInitialState,
  declareBankruptcy,
  endTurn,
  executeTrade,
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
} from './src/game/rules.ts';
import type {
  AvatarId,
  GameState,
  OnlineLobbyPlayer,
  OnlineRoomSnapshot,
} from './src/game/types.ts';

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

const ROOM_COLORS = ['#d13c34', '#2364aa', '#188663', '#d49a20', '#7c47a3', '#de6b27'];
const ROOM_AVATARS: AvatarId[] = ['garuda', 'komodo', 'orangutan', 'wayang', 'becak', 'perahu'];

interface ServerRoom {
  code: string;
  hostClientId: string;
  status: 'lobby' | 'playing';
  startingBalance: number;
  timeLimitMinutes: number;
  players: OnlineLobbyPlayer[];
  gameState: GameState | null;
  sockets: Map<string, WebSocket>;
  updatedAt: number;
}

const rooms = new Map<string, ServerRoom>();

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let attempt = 0; attempt < 20; attempt++) {
    code = '';
    for (let i = 0; i < 6; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return `NS${Math.floor(1000 + Math.random() * 9000)}`;
}

function sanitizeText(input: unknown, maxLen: number, fallback: string): string {
  if (typeof input !== 'string') return fallback;
  const cleaned = input.trim().slice(0, maxLen);
  return cleaned || fallback;
}

function toSnapshot(room: ServerRoom): OnlineRoomSnapshot {
  return {
    code: room.code,
    hostClientId: room.hostClientId,
    status: room.status,
    startingBalance: room.startingBalance,
    timeLimitMinutes: room.timeLimitMinutes,
    players: room.players,
    gameState: room.gameState,
  };
}

function broadcastRoom(
  room: ServerRoom,
  extra?: {
    type?: string;
    moveAnim?: { animId: number; playerId: string; stepsPath: number[] };
    diceAnim?: { animId: number; values: [number, number] };
  },
): void {
  room.updatedAt = Date.now();
  const payload = JSON.stringify({
    type: extra?.type ?? 'room:snapshot',
    room: toSnapshot(room),
    moveAnim: extra?.moveAnim,
    diceAnim: extra?.diceAnim,
  });
  for (const ws of room.sockets.values()) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(payload);
    }
  }
}

// Periodically clean up empty stale rooms (> 3 hours)
setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms.entries()) {
    if (room.sockets.size === 0 && now - room.updatedAt > 3 * 60 * 60 * 1000) {
      rooms.delete(code);
    }
  }
}, 15 * 60 * 1000).unref();

async function main() {
  const app = express();
  app.use(express.json({ limit: '256kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, activeRooms: rooms.size });
  });

  app.get('/api/rooms/:code', (req, res) => {
    const code = sanitizeText(req.params.code, 10, '').toUpperCase();
    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({ error: 'Room tidak ditemukan.' });
      return;
    }
    res.json({ room: toSnapshot(room) });
  });

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

  wss.on('connection', (ws) => {
    let joinedRoomCode: string | null = null;
    let clientId: string | null = null;
    let animSeq = Date.now();

    const sendError = (message: string) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'error', message }));
      }
    };

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw));
      } catch {
        sendError('Format pesan tidak valid.');
        return;
      }

      const type = String(msg.type ?? '');

      if (type === 'room:create') {
        const cid = sanitizeText(msg.clientId, 64, `cl_${Date.now()}`);
        const name = sanitizeText(msg.name, 20, 'Host');
        const avatarRaw = sanitizeText(msg.avatar, 20, 'garuda') as AvatarId;
        const avatar = ROOM_AVATARS.includes(avatarRaw) ? avatarRaw : 'garuda';
        const balance = Number(msg.startingBalance);
        const startingBalance = [10_000_000, 15_000_000, 20_000_000, 25_000_000].includes(balance)
          ? balance
          : 15_000_000;
        const tLimit = Number(msg.timeLimitMinutes);
        const timeLimitMinutes = [0, 15, 30, 45, 60].includes(tLimit) ? tLimit : 0;

        const code = generateRoomCode();
        const room: ServerRoom = {
          code,
          hostClientId: cid,
          status: 'lobby',
          startingBalance,
          timeLimitMinutes,
          players: [
            {
              clientId: cid,
              name,
              color: ROOM_COLORS[0],
              avatar,
              isHost: true,
              ready: true,
              connected: true,
            },
          ],
          gameState: null,
          sockets: new Map([[cid, ws]]),
          updatedAt: Date.now(),
        };
        rooms.set(code, room);
        joinedRoomCode = code;
        clientId = cid;
        ws.send(JSON.stringify({ type: 'room:joined', room: toSnapshot(room), clientId: cid }));
        return;
      }

      if (type === 'room:join') {
        const code = sanitizeText(msg.code, 10, '').toUpperCase();
        const room = rooms.get(code);
        if (!room) {
          sendError('Kode room tidak ditemukan.');
          return;
        }
        const cid = sanitizeText(msg.clientId, 64, `cl_${Date.now()}`);
        const name = sanitizeText(msg.name, 20, `Pemain ${room.players.length + 1}`);
        const avatarRaw = sanitizeText(msg.avatar, 20, 'komodo') as AvatarId;
        const avatar = ROOM_AVATARS.includes(avatarRaw) ? avatarRaw : 'komodo';

        const existing = room.players.find((p) => p.clientId === cid);
        if (existing) {
          existing.connected = true;
          existing.name = name;
        } else {
          if (room.status !== 'lobby') {
            sendError('Permainan di room ini sudah dimulai.');
            return;
          }
          if (room.players.length >= 6) {
            sendError('Room sudah penuh (maksimal 6 pemain).');
            return;
          }
          const idx = room.players.length;
          room.players.push({
            clientId: cid,
            name,
            color: ROOM_COLORS[idx % ROOM_COLORS.length],
            avatar,
            isHost: false,
            ready: true,
            connected: true,
          });
        }

        room.sockets.set(cid, ws);
        joinedRoomCode = code;
        clientId = cid;
        ws.send(JSON.stringify({ type: 'room:joined', room: toSnapshot(room), clientId: cid }));
        broadcastRoom(room);
        return;
      }

      if (type === 'room:start') {
        if (!joinedRoomCode || !clientId) return;
        const room = rooms.get(joinedRoomCode);
        if (!room || room.hostClientId !== clientId) {
          sendError('Hanya host yang dapat memulai permainan.');
          return;
        }
        if (room.players.length < 2) {
          sendError('Minimal 2 pemain untuk memulai multiplayer online.');
          return;
        }
        room.status = 'playing';
        room.gameState = createInitialState(
          {
            mode: 'online',
            startingBalance: room.startingBalance,
            timeLimitMinutes: room.timeLimitMinutes,
            passDevicePrivacy: false,
            players: room.players.map((p) => ({
              id: p.clientId,
              name: p.name,
              isAI: false,
              aiDifficulty: 'normal',
              color: p.color,
              avatar: p.avatar,
            })),
          },
          { roomCode: room.code },
        );
        broadcastRoom(room);
        return;
      }

      if (type === 'game:action') {
        if (!joinedRoomCode || !clientId) return;
        const room = rooms.get(joinedRoomCode);
        if (!room || !room.gameState) return;
        const gs = room.gameState;
        const action = String(msg.action ?? '');
        const currentPlayer = gs.players[gs.currentPlayerIndex];

        // Server-authoritative turn check (except trade response)
        const isCurrent = currentPlayer?.id === clientId;
        const isTradeRecipient = gs.activeTrade?.toPlayerId === clientId;

        if (action === 'roll') {
          if (!isCurrent) {
            sendError('Bukan giliranmu.');
            return;
          }
          const res = applyDiceRoll(gs);
          room.gameState = res.state;
          animSeq += 1;
          broadcastRoom(room, {
            diceAnim: { animId: animSeq, values: res.state.lastDice },
            moveAnim:
              res.stepsPath.length > 0
                ? { animId: animSeq, playerId: clientId, stepsPath: res.stepsPath }
                : undefined,
          });
          return;
        }

        if (action === 'buy' && isCurrent) {
          room.gameState = buyPendingProperty(gs);
          broadcastRoom(room);
        } else if (action === 'skip' && isCurrent) {
          room.gameState = skipPendingProperty(gs);
          broadcastRoom(room);
        } else if (action === 'pay_rent' && isCurrent) {
          room.gameState = confirmPayRent(gs);
          broadcastRoom(room);
        } else if (action === 'resolve_card' && isCurrent) {
          room.gameState = resolveActiveCard(gs);
          broadcastRoom(room);
        } else if (action === 'pay_debt' && isCurrent) {
          room.gameState = settlePendingDebt(gs);
          broadcastRoom(room);
        } else if (action === 'pay_jail' && isCurrent) {
          room.gameState = payJailFine(gs);
          broadcastRoom(room);
        } else if (action === 'use_jail_card' && isCurrent) {
          room.gameState = useJailCard(gs);
          broadcastRoom(room);
        } else if (action === 'build') {
          const tileId = Number(msg.tileId);
          room.gameState = buildHouse(gs, clientId, tileId);
          broadcastRoom(room);
        } else if (action === 'sell_house') {
          const tileId = Number(msg.tileId);
          room.gameState = sellHouse(gs, clientId, tileId);
          broadcastRoom(room);
        } else if (action === 'mortgage') {
          const tileId = Number(msg.tileId);
          room.gameState = mortgageProperty(gs, clientId, tileId);
          broadcastRoom(room);
        } else if (action === 'redeem') {
          const tileId = Number(msg.tileId);
          room.gameState = redeemProperty(gs, clientId, tileId);
          broadcastRoom(room);
        } else if (action === 'bankrupt' && isCurrent) {
          const creditorId = gs.pendingAction?.debt?.creditorId ?? null;
          room.gameState = declareBankruptcy(gs, clientId, creditorId);
          broadcastRoom(room);
        } else if (action === 'end_turn' && isCurrent) {
          room.gameState = endTurn(gs);
          broadcastRoom(room);
        } else if (action === 'trade_propose') {
          const payload = msg.offer as {
            toPlayerId: string;
            giveCash: number;
            givePropertyIds: number[];
            requestCash: number;
            requestPropertyIds: number[];
          };
          if (!payload) return;
          const res = proposeTrade(gs, {
            fromPlayerId: clientId,
            toPlayerId: String(payload.toPlayerId),
            giveCash: Math.max(0, Number(payload.giveCash) || 0),
            givePropertyIds: Array.isArray(payload.givePropertyIds)
              ? payload.givePropertyIds.map(Number)
              : [],
            requestCash: Math.max(0, Number(payload.requestCash) || 0),
            requestPropertyIds: Array.isArray(payload.requestPropertyIds)
              ? payload.requestPropertyIds.map(Number)
              : [],
          });
          if (res.error) {
            sendError(res.error);
          } else {
            room.gameState = res.state;
            broadcastRoom(room);
          }
        } else if (action === 'trade_accept' && isTradeRecipient) {
          room.gameState = executeTrade(gs);
          broadcastRoom(room);
        } else if (action === 'trade_reject' && isTradeRecipient) {
          room.gameState = rejectTrade(gs);
          broadcastRoom(room);
        } else if (action === 'trade_counter' && isTradeRecipient) {
          const c = msg.counter as {
            giveCash: number;
            givePropertyIds: number[];
            requestCash: number;
            requestPropertyIds: number[];
          };
          if (!c) return;
          const res = counterTrade(gs, {
            giveCash: Math.max(0, Number(c.giveCash) || 0),
            givePropertyIds: Array.isArray(c.givePropertyIds) ? c.givePropertyIds.map(Number) : [],
            requestCash: Math.max(0, Number(c.requestCash) || 0),
            requestPropertyIds: Array.isArray(c.requestPropertyIds)
              ? c.requestPropertyIds.map(Number)
              : [],
          });
          if (res.error) sendError(res.error);
          else {
            room.gameState = res.state;
            broadcastRoom(room);
          }
        }
        return;
      }
    });

    ws.on('close', () => {
      if (!joinedRoomCode || !clientId) return;
      const room = rooms.get(joinedRoomCode);
      if (!room) return;
      room.sockets.delete(clientId);
      const p = room.players.find((pl) => pl.clientId === clientId);
      if (p) {
        p.connected = false;
      }
      broadcastRoom(room);
    });
  });

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Monopoli Nusantara 3D server ready on http://localhost:${PORT}`);
  });
}

main().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
