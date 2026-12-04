import test from "node:test";
import assert from "node:assert/strict";
import { createGameAdapter, createRoomSnapshot } from "../game-adapter.js";
import { createLegacyRoomBridge } from "../legacy-room-bridge.js";

function response(data, ok = true) {
  return { ok, json: async () => data };
}

test("adapter validates required game hooks and supplies optional lifecycle hooks", () => {
  assert.throws(() => createGameAdapter({ id: "x", unmount() {} }), /mount/);
  let mounted = false;
  const adapter = createGameAdapter({
    id: "dummy",
    mount() { mounted = true; },
    unmount() {}
  });
  adapter.mount();
  assert.equal(mounted, true);
  assert.doesNotThrow(() => adapter.onStart({ status: "started" }));
  assert.equal(adapter.id, "dummy");
});

test("room snapshot freezes room and participant records", () => {
  const snapshot = createRoomSnapshot({
    room: { status: "waiting" },
    players: [{ name: "Siswa" }],
    viewer: { role: "player" }
  });
  assert.equal(Object.isFrozen(snapshot), true);
  assert.equal(Object.isFrozen(snapshot.room), true);
  assert.equal(Object.isFrozen(snapshot.players[0]), true);
});

test("bridge creates and joins sessions without exposing internal tokens in snapshots", async () => {
  const calls = [];
  const fetchImpl = async (url, config = {}) => {
    calls.push({ url: String(url), config });
    if (String(url).endsWith("/quiz/create")) {
      return response({ success: true, code: "ABC123", token: "host-secret", role: "host" });
    }
    if (String(url).endsWith("/quiz/join")) {
      return response({ success: true, code: "ABC123", token: "student-secret", role: "player", playerName: "Siswa", playerId: "p1" });
    }
    if (String(url).includes("/quiz/room?")) {
      return response({
        success: true,
        room: { status: "started", questionCount: 1 },
        players: [{ name: "Siswa", role: "player" }],
        questions: [{ question: "2+2?", options: ["3", "4"], correct: 1, answer: 1, explanation: "Rahasia" }],
        myProgress: 0
      });
    }
    return response({ success: true, progress: 1, total: 1 });
  };
  const bridge = createLegacyRoomBridge({ fetchImpl });
  const created = await bridge.createRoom({ hostName: "Guru", roomName: "Tes", packId: "pack-1" });
  assert.equal(created.session.role, "host");
  const joined = await bridge.joinRoom({ code: "ABC123", playerName: "Siswa" });
  assert.equal(joined.session.playerId, "p1");
  const snapshot = await bridge.getSnapshot(joined.session);
  assert.equal(snapshot.room.status, "started");
  assert.equal(snapshot.questions[0].question, "2+2?");
  assert.equal("correct" in snapshot.questions[0], false);
  assert.equal("answer" in snapshot.questions[0], false);
  assert.equal("explanation" in snapshot.questions[0], false);
  await bridge.submitAnswer(joined.session, 1);
  assert.equal(calls.some(call => call.url.endsWith("/quiz/answer")), true);
});

test("bridge sends host lifecycle requests with the room session", async () => {
  const calls = [];
  const fetchImpl = async (url, config = {}) => {
    calls.push({ url: String(url), config });
    return response({ success: true });
  };
  const bridge = createLegacyRoomBridge({ fetchImpl });
  const session = { code: "ABC123", token: "host-secret", role: "host" };
  await bridge.startRoom(session);
  await bridge.heartbeat(session);
  await bridge.leaveRoom(session);
  assert.deepEqual(calls.map(call => call.url.split("/").pop()), ["start", "heartbeat", "leave"]);
  assert.ok(calls.every(call => call.config.headers.Authorization === "Bearer host-secret"));
});

test("bridge connects to the room WebSocket endpoint", () => {
  let openedUrl = "";
  class FakeWebSocket {
    constructor(url) { openedUrl = url; }
  }
  const bridge = createLegacyRoomBridge({
    fetchImpl: async () => response({ success: true }),
    WebSocketImpl: FakeWebSocket
  });
  const socket = bridge.connect({ code: "ABC123", token: "t", role: "player" });
  assert.ok(socket instanceof FakeWebSocket);
  assert.match(openedUrl, /^wss:/);
  assert.match(openedUrl, /quiz\/connect/);
  assert.match(openedUrl, /code=ABC123/);
});
