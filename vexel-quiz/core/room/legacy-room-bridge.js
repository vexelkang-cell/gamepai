/**
 * VEXEL QUIZ — Legacy Room Bridge
 *
 * A compatibility layer between the future Global Room API and the existing
 * /quiz/* Worker endpoints. This module is opt-in: importing it does not
 * connect to the network, alter room pages, or change production behavior.
 */

import { createRoomSnapshot } from "./game-adapter.js";

const DEFAULT_API_BASE = "https://vexel-games-uploader.vexelkang.workers.dev";

function cleanSession(session) {
  if (!session || typeof session !== "object") {
    throw new TypeError("Sesi room tidak valid.");
  }
  const code = String(session.code || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  const token = String(session.token || "").trim();
  if (!code || !token) throw new TypeError("Sesi room membutuhkan kode dan token.");
  return Object.freeze({
    code,
    token,
    role: session.role === "host" ? "host" : "player",
    name: String(session.name || session.playerName || "").trim(),
    playerId: String(session.playerId || "")
  });
}

function stripAnswerKeys(question) {
  if (!question || typeof question !== "object") return question;
  const {
    correct, answer, answerKey, correctAnswer, explanation,
    ...publicQuestion
  } = question;
  return publicQuestion;
}

function toPublicQuestions(questions) {
  return Array.isArray(questions) ? questions.map(stripAnswerKeys) : [];
}

export function createLegacyRoomBridge(options = {}) {
  const apiBase = String(options.apiBase || DEFAULT_API_BASE).replace(/\/+$/, "");
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const WebSocketImpl = options.WebSocketImpl || globalThis.WebSocket;

  if (typeof fetchImpl !== "function") {
    throw new TypeError("Legacy Room Bridge membutuhkan fetch yang tersedia.");
  }

  async function request(path, config = {}) {
    const headers = { "Content-Type": "application/json", ...(config.headers || {}) };
    if (config.session) headers.Authorization = "Bearer " + cleanSession(config.session).token;
    if (config.accountToken) headers.Authorization = "Bearer " + String(config.accountToken);
    const response = await fetchImpl(apiBase + path, {
      method: config.method || "GET",
      headers,
      cache: "no-store",
      ...(config.body === undefined ? {} : { body: JSON.stringify(config.body) })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.success === false) {
      throw new Error(data.error || "Layanan room gagal memproses permintaan.");
    }
    return data;
  }

  function makeSnapshot(data, session) {
    const roomData = data && data.room ? data : { room: data };
    const safeRoom = { ...(roomData.room || {}) };
    const safeQuestions = toPublicQuestions(roomData.questions);
    return createRoomSnapshot({
      room: safeRoom,
      players: Array.isArray(roomData.players) ? roomData.players : [],
      viewer: {
        role: session.role,
        name: session.name,
        playerId: session.playerId
      }
    });
  }

  return Object.freeze({
    /** Create a room using the existing Worker contract. */
    async createRoom(payload, config = {}) {
      const data = await request("/quiz/create", {
        method: "POST",
        body: payload,
        accountToken: config.accountToken
      });
      return Object.freeze({
        ...data,
        session: cleanSession({ code: data.code, token: data.token, role: data.role || "host" })
      });
    },

    /** Join an existing room using a code or the six-digit share token. */
    async joinRoom(payload, config = {}) {
      const data = await request("/quiz/join", {
        method: "POST",
        body: payload,
        accountToken: config.accountToken
      });
      return Object.freeze({
        ...data,
        session: cleanSession({
          code: data.code,
          token: data.token,
          role: data.role || "player",
          name: data.playerName,
          playerId: data.playerId
        })
      });
    },

    /** Read the authoritative room state from the existing Worker. */
    async getRoom(session, config = {}) {
      const safeSession = cleanSession(session);
      const query = new URLSearchParams({ code: safeSession.code });
      if (config.deferQuestionCache) query.set("deferQuestionCache", "1");
      if (config.hasQuestionCache) query.set("hasQuestionCache", "1");
      if (config.includeQuestionCache) query.set("includeQuestionCache", "1");
      return request("/quiz/room?" + query.toString(), { session: safeSession });
    },

    /** Read a frozen, game-facing snapshot without answer-key fields. */
    async getSnapshot(session, config = {}) {
      const safeSession = cleanSession(session);
      const data = await this.getRoom(safeSession, config);
      const snapshot = makeSnapshot(data, safeSession);
      if (!Array.isArray(data.questions)) return snapshot;
      return Object.freeze({
        ...snapshot,
        questions: Object.freeze(toPublicQuestions(data.questions).map(q => Object.freeze({ ...q }))),
        myProgress: Number(data.myProgress || 0),
        questionCount: Number(data.questionCount || 0),
        myCompleted: Boolean(data.myCompleted),
        myScore: Number(data.myScore || 0),
        answerCount: Number(data.answerCount || 0),
        studentCount: Number(data.studentCount || 0),
        viewerRole: String(data.viewerRole || safeSession.role)
      });
    },

    async startRoom(session) {
      const safeSession = cleanSession(session);
      return request("/quiz/start", {
        method: "POST",
        session: safeSession,
        body: { code: safeSession.code }
      });
    },

    async heartbeat(session) {
      const safeSession = cleanSession(session);
      return request("/quiz/heartbeat", {
        method: "POST",
        session: safeSession,
        body: { code: safeSession.code }
      });
    },

    async leaveRoom(session) {
      const safeSession = cleanSession(session);
      return request("/quiz/leave", {
        method: "POST",
        session: safeSession,
        body: { code: safeSession.code }
      });
    },

    async submitAnswer(session, answer, config = {}) {
      const safeSession = cleanSession(session);
      return request("/quiz/answer", {
        method: "POST",
        session: safeSession,
        body: {
          code: safeSession.code,
          answer: Number(answer),
          ...(config.useQuestionCache ? { useQuestionCache: true } : {})
        }
      });
    },

    /** Open the existing room WebSocket. Caller owns listeners and close(). */
    connect(session) {
      const safeSession = cleanSession(session);
      if (typeof WebSocketImpl !== "function") {
        throw new TypeError("WebSocket tidak tersedia di perangkat ini.");
      }
      const url = new URL(apiBase + "/quiz/connect");
      url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
      url.searchParams.set("code", safeSession.code);
      return new WebSocketImpl(url.toString());
    },

    /** Return the normalized room session without exposing mutable input. */
    normalizeSession: cleanSession
  });
}
