import { createLegacyRoomBridge } from "/vexel-quiz/core/room/legacy-room-bridge.js";
import { createGameAdapter } from "/vexel-quiz/core/room/game-adapter.js";

const $ = (selector) => document.querySelector(selector);
const statusBox = $("#status");
const setup = $("#setup");
const roomPanel = $("#roomPanel");
const gamePanel = $("#gamePanel");
const startButton = $("#startBtn");
const roomService = createLegacyRoomBridge();
const API_BASE = "https://vexel-games-uploader.vexelkang.workers.dev";

let selectedQuestionIndices = [];

function updateQuestionCount(total) {
  $("#questionCount").textContent = selectedQuestionIndices.length + " dari " + total + " pertanyaan dipilih";
  $("#createRoomBtn").disabled = selectedQuestionIndices.length === 0;
}

async function loadSelectedPack(packId) {
  const list = $("#questionPicker");
  const status = $("#questionStatus");
  list.replaceChildren();
  selectedQuestionIndices = [];
  $("#createRoomBtn").disabled = true;
  if (!packId) { $("#questionPickerWrap").classList.add("hidden"); return; }
  $("#questionPickerWrap").classList.remove("hidden");
  status.textContent = "Memuat pertanyaan...";
  try {
    const response = await fetch(API_BASE + "/quiz/bank?id=" + encodeURIComponent(packId), { cache: "no-store" });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.success === false) throw new Error(data.error || "Pertanyaan gagal dimuat.");
    const pack = data.pack || data.data || data;
    const questions = Array.isArray(pack.questions) ? pack.questions : [];
    if (!questions.length) throw new Error("Paket ini belum memiliki pertanyaan.");
    questions.forEach((question, index) => {
      const label = document.createElement("label");
      label.className = "question-pick";
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = true;
      checkbox.value = String(index);
      checkbox.addEventListener("change", () => {
        selectedQuestionIndices = [...list.querySelectorAll('input[type="checkbox"]:checked')].map(input => Number(input.value));
        updateQuestionCount(questions.length);
      });
      const text = document.createElement("span");
      text.textContent = (index + 1) + ". " + String(question.question || question.text || "Pertanyaan tanpa teks");
      label.append(checkbox, text);
      list.append(label);
    });
    selectedQuestionIndices = questions.map((_, index) => index);
    status.textContent = questions.length + " pertanyaan tersedia. Hapus centang yang tidak ingin digunakan.";
    updateQuestionCount(questions.length);
  } catch (error) {
    status.textContent = error.message || "Pertanyaan gagal dimuat.";
  }
}

async function loadQuestionPacks() {
  const select = $("#packSelect");
  const info = $("#packStatus");
  select.disabled = true;
  select.replaceChildren(new Option("Memuat daftar paket soal...", ""));
  try {
    const response = await fetch(API_BASE + "/quiz/bank", { cache: "no-store" });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.success === false) throw new Error(data.error || "Bank Soal tidak bisa dibaca.");
    const packs = Array.isArray(data.packs) ? data.packs : [];
    select.replaceChildren(new Option(packs.length ? "Pilih paket soal..." : "Belum ada paket soal", ""));
    packs.forEach((pack) => {
      if (!pack.id || !pack.title) return;
      const detail = [pack.classLevel, pack.subject].filter(Boolean).join(" · ");
      const label = detail ? pack.title + " — " + detail : pack.title;
      select.add(new Option(label, pack.id));
    });
    const available = select.options.length > 1;
    select.disabled = !available;
    info.textContent = available
      ? packs.length + " paket tersedia. Pilih nama paket soal yang ingin digunakan."
      : "Belum ada paket soal di Bank Soal.";
  } catch (error) {
    select.replaceChildren(new Option("Gagal memuat paket soal", ""));
    select.disabled = true;
    info.textContent = error.message || "Gagal memuat daftar Bank Soal.";
  }
}
let session = null;
let socket = null;
let pollHandle = null;
let adapter = null;
let adapterContext = null;
let refreshBusy = false;
let refreshQueued = false;
let answerBusy = false;
let latestSnapshot = null;
let lastRoomStatus = "";

function showStatus(message, error = false) {
  statusBox.textContent = message;
  statusBox.classList.toggle("error", error);
}
function stopTransport() {
  if (pollHandle) clearInterval(pollHandle);
  pollHandle = null;
  if (socket) {
    try { socket.close(); } catch (_) {}
  }
  socket = null;
}
function renderGame(snapshot) {
  const root = $("#gameRoot");
  const { room, players, viewer } = snapshot;
  $("#roomState").textContent = room.status === "started" ? "Permainan dimulai" : room.status;
  $("#players").replaceChildren(...players.map((player) => {
    const li = document.createElement("li");
    li.textContent = (player.role === "host" ? "👑 " : "🧑 ") + player.name;
    return li;
  }));
  const studentCount = players.filter((player) => player.role === "player").length;
  startButton.disabled = viewer.role !== "host" || room.status !== "waiting" || studentCount < 1;
  if (room.status !== "started") {
    root.textContent = viewer.role === "host"
      ? "Menunggu guru memulai permainan. Siswa yang bergabung akan muncul pada daftar peserta."
      : "Berhasil masuk room. Tunggu guru memulai permainan.";
    return;
  }
  if (viewer.role === "host") {
    root.textContent = "Perintah MULAI diterima. Game Dummy aktif; peserta mengerjakan soal dari sesi masing-masing.";
    return;
  }
  const question = Array.isArray(snapshot.questions) ? snapshot.questions[0] : null;
  if (!question) {
    root.textContent = "Permainan aktif. Soal sedang dimuat atau seluruh soal sudah selesai.";
    return;
  }
  const title = document.createElement("div");
  title.className = "small";
  title.textContent = "Soal " + (Number(snapshot.myProgress || 0) + 1) + " · " + String(room.subject || "Kuis");
  const prompt = document.createElement("div");
  prompt.className = "question";
  prompt.textContent = question.question || "Pertanyaan tidak tersedia.";
  const choices = document.createElement("div");
  choices.className = "answers";
  (Array.isArray(question.options) ? question.options : []).forEach((option, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = String.fromCharCode(65 + index) + ". " + String(option);
    button.disabled = answerBusy;
    button.addEventListener("click", async () => {
      if (answerBusy) return;
      answerBusy = true;
      choices.querySelectorAll("button").forEach((item) => { item.disabled = true; });
      try {
        const result = await roomService.submitAnswer(session, index);
        showStatus("Jawaban diterima server. Progres: " + result.progress + "/" + result.total);
        if (result.completed) showStatus("Semua soal selesai. Nilai akhir: " + result.score);
        answerBusy = false;
        await refreshRoom();
      } catch (error) {
        showStatus(error.message || "Jawaban gagal dikirim.", true);
      } finally {
        answerBusy = false;
      }
    });
    choices.append(button);
  });
  const progress = document.createElement("p");
  progress.className = "small";
  progress.textContent = "Progres server: " + String(snapshot.myProgress || 0) + "/" + String(room.questionCount || "?");
  root.replaceChildren(title, prompt, choices, progress);
}

function buildAdapter() {
  return createGameAdapter({
    id: "global-room-dummy",
    mount(root, context) {
      adapterContext = context;
      root.textContent = "Game Dummy terpasang. Menunggu snapshot room...";
    },
    onRoomUpdate(snapshot) {
      latestSnapshot = snapshot;
      renderGame(snapshot);
    },
    onStart(startInfo) {
      showStatus("Global Room mengirim status mulai: " + String(startInfo?.status || "started"));
    },
    onPause(reason) {
      showStatus("Game dijeda: " + String(reason || ""));
    },
    onResume() {
      showStatus("Game dilanjutkan.");
    },
    onEnd(resultContext) {
      showStatus("Game menerima status akhir: " + JSON.stringify(resultContext || {}));
    },
    unmount() {
      latestSnapshot = null;
      adapterContext = null;
      $("#gameRoot").replaceChildren();
    }
  });
}

async function refreshRoom() {
  if (!session || !adapter) return;
  if (refreshBusy) { refreshQueued = true; return; }
  refreshBusy = true;
  try {
    const snapshot = await roomService.getSnapshot(session);
    adapter.onRoomUpdate(snapshot);
    if (snapshot.room.status !== lastRoomStatus) {
      if (snapshot.room.status === "started") adapter.onStart({ status: snapshot.room.status });
      if (snapshot.room.status === "completed") adapter.onEnd({ room: snapshot.room, players: snapshot.players });
      lastRoomStatus = snapshot.room.status;
    }
  } catch (error) {
    showStatus(error.message || "Gagal memperbarui room.", true);
  } finally {
    refreshBusy = false;
    if (refreshQueued) {
      refreshQueued = false;
      queueMicrotask(refreshRoom);
    }
  }
}

function startTransport() {
  stopTransport();
  try {
    socket = roomService.connect(session);
    socket.addEventListener("message", () => refreshRoom());
    socket.addEventListener("error", () => showStatus("WebSocket bermasalah; sinkronisasi cadangan tetap berjalan."));
  } catch (error) {
    showStatus(error.message || "WebSocket tidak tersedia; menggunakan sinkronisasi cadangan.");
  }
  pollHandle = setInterval(refreshRoom, 5000);
}

async function enterRoom(newSession) {
  session = newSession;
  lastRoomStatus = "";
  setup.classList.add("hidden");
  roomPanel.classList.remove("hidden");
  gamePanel.classList.remove("hidden");
  $("#roomCode").textContent = session.code;
  adapter = buildAdapter();
  adapter.mount($("#gameRoot"), { roomService, session });
  startTransport();
  await refreshRoom();
}

$("#createForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  if (!selectedQuestionIndices.length) { showStatus("Pilih minimal satu pertanyaan.", true); return; }
  showStatus("Membuat room...");
  try {
    const payload = {
      hostName: form.get("hostName"),
      roomName: form.get("roomName"),
      packId: form.get("packId"),
      selectedQuestionIndices: [...selectedQuestionIndices],
      classLevel: form.get("classLevel"),
      subject: form.get("subject"),
      gameMode: "race"
    };
    const created = await roomService.createRoom(payload, { accountToken: form.get("accountToken") });
    await enterRoom(created.session);
    showStatus("Room berhasil dibuat. Bagikan kode kepada siswa.");
  } catch (error) {
    showStatus(error.message || "Gagal membuat room.", true);
  }
});

$("#joinForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  showStatus("Menghubungkan siswa ke room...");
  try {
    const joined = await roomService.joinRoom({
      code: form.get("code"),
      playerName: form.get("playerName")
    }, { accountToken: form.get("accountToken") });
    await enterRoom(joined.session);
    showStatus("Siswa berhasil bergabung. Menunggu guru memulai.");
  } catch (error) {
    showStatus(error.message || "Gagal bergabung.", true);
  }
});

startButton.addEventListener("click", async () => {
  if (!session || session.role !== "host") return;
  startButton.disabled = true;
  try {
    await roomService.startRoom(session);
    showStatus("Guru mengirim perintah mulai ke Global Room.");
    await refreshRoom();
  } catch (error) {
    showStatus(error.message || "Room gagal dimulai.", true);
    startButton.disabled = false;
  }
});

$("#leaveBtn").addEventListener("click", async () => {
  if (!session) return;
  stopTransport();
  try { await roomService.leaveRoom(session); } catch (error) { showStatus(error.message || "Gagal keluar room.", true); }
  if (adapter) adapter.unmount();
  session = null;
  adapter = null;
  lastRoomStatus = "";
  roomPanel.classList.add("hidden");
  gamePanel.classList.add("hidden");
  setup.classList.remove("hidden");
  showStatus("Sesi room ditutup pada perangkat ini.");
});


$("#packSelect").addEventListener("change", (event) => loadSelectedPack(event.target.value));
loadQuestionPacks();
