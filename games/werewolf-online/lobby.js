(() => {
  "use strict";
  const API = "https://vexel-games-uploader.vexelkang.workers.dev";
  const TOKEN_KEY = "vexelWerewolfLobbyToken";
  const NAME_KEY = "vexelWerewolfNickname";
  const AVATAR_KEY = "vexelWerewolfAvatar";
  let token = localStorage.getItem(TOKEN_KEY) || "";
  let pollTimer = null;
  let busy = false;
  let lastChatId = 0;
  let joined = false;
  const $ = (id) => document.getElementById(id);
  const authHeaders = () => token ? { Authorization: "Bearer " + token } : {};
  async function request(path, options = {}) {
    const response = await fetch(API + path, {
      ...options,
      headers: { "Content-Type": "application/json", ...authHeaders(), ...(options.headers || {}) },
      cache: "no-store"
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Koneksi room gagal.");
    return data;
  }
  function notify(message) {
    if (typeof window.showToast === "function") window.showToast(message);
    else alert(message);
  }
  function stopPolling() {
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = null;
  }
  function showLobby() {
    if (typeof window.switchScreen === "function") window.switchScreen("screen-lobby");
    const status = $("nav-status-text");
    if (status) status.textContent = "Global Lobby • 1 Room Permanen";
    const leave = $("btn-leave-room");
    if (leave) leave.classList.remove("hidden");
  }
  function showLogin() {
    if (typeof window.switchScreen === "function") window.switchScreen("screen-login");
  }
  function appendChat(sender, message, system, mine) {
    const box = $("lobby-chat-messages");
    if (!box) return;
    const row = document.createElement("div");
    row.className = "leading-relaxed break-words";
    const name = document.createElement("strong");
    name.className = system ? "text-amber-400" : (mine ? "text-emerald-300" : "text-sky-300");
    name.textContent = system ? "🔔 Sistem: " : sender + ": ";
    const body = document.createElement("span");
    body.className = system ? "text-amber-200/90 italic" : "text-slate-200";
    body.textContent = message;
    row.append(name, body);
    box.appendChild(row);
    while (box.children.length > 60) box.removeChild(box.firstChild);
    box.scrollTop = box.scrollHeight;
  }
  function renderState(state) {
    const players = Array.isArray(state.players) ? state.players : [];
    const me = players.find(p => p.id === state.selfId);
    joined = Boolean(me);
    const count = players.length;
    const badge = $("lobby-slot-badge");
    if (badge) badge.textContent = count + " / 12 Pemain";
    const nav = $("nav-status-text");
    if (nav) nav.textContent = "Global Lobby • " + count + "/12 Pemain";
    const card = document.querySelector("#screen-login .bg-slate-950\/90");
    const loginCount = document.querySelector("#screen-login .bg-slate-950\/90 strong");
    if (loginCount) loginCount.textContent = count + " / 12 Pemain";
    const grid = $("lobby-players-grid");
    if (grid) {
      grid.innerHTML = "";
      for (let i = 0; i < 12; i++) {
        const player = players[i];
        const slot = document.createElement("div");
        slot.className = player
          ? "relative bg-slate-950/90 border " + (player.isHost ? "border-amber-500/60" : "border-slate-800") + " rounded-2xl p-3 flex items-center gap-2.5 min-w-0"
          : "bg-slate-950/30 border border-dashed border-slate-800/80 rounded-2xl p-3 flex items-center gap-2.5 text-slate-600";
        if (player) {
          const avatar = document.createElement("span");
          avatar.className = "text-2xl";
          avatar.textContent = player.avatar || "🙂";
          const details = document.createElement("div");
          details.className = "min-w-0 flex-1";
          const name = document.createElement("div");
          name.className = "text-xs font-bold text-white truncate";
          name.textContent = player.nickname;
          const tags = document.createElement("div");
          tags.className = "flex items-center gap-1 mt-1";
          const role = document.createElement("span");
          role.className = "px-1.5 py-0.5 rounded bg-" + (player.isHost ? "amber-500/20 text-amber-300" : "emerald-500/20 text-emerald-300") + " text-[9px] font-bold";
          role.textContent = player.isHost ? "HOST ROOM" : "PEMAIN";
          const ready = document.createElement("span");
          ready.className = "px-1.5 py-0.5 rounded " + (player.isReady ? "bg-emerald-500/20 text-emerald-300" : "bg-slate-800 text-slate-400") + " text-[9px] font-bold";
          ready.textContent = player.isReady ? "SIAP" : "BELUM SIAP";
          tags.append(role, ready);
          details.append(name, tags);
          slot.append(avatar, details);
          if (player.id === state.selfId) {
            const you = document.createElement("span");
            you.className = "text-[9px] text-amber-300 font-bold";
            you.textContent = "KAMU";
            slot.append(you);
          }
        } else {
          const number = document.createElement("span");
          number.className = "w-7 h-7 rounded-full bg-slate-900 flex items-center justify-center text-xs font-bold";
          number.textContent = String(i + 1);
          const label = document.createElement("span");
          label.className = "text-xs";
          label.textContent = "Slot Kosong";
          slot.append(number, label);
        }
        grid.appendChild(slot);
      }
    }
    const host = players.find(p => p.isHost);
    const intro = document.querySelector("#screen-lobby .border-b.border-slate-800 p");
    if (intro) intro.textContent = host ? "Host adalah pemain pertama yang berhasil mengunci room. Jika Host keluar, kepemilikan berpindah ke pemain aktif tertua." : "Pemain pertama yang masuk menjadi Host dan mengatur jalannya room. Pemain berikutnya otomatis menjadi anggota.";
    const aiButtons = ["btn-add-ai"];
    aiButtons.forEach(id => { const el = $(id); if (el) el.classList.add("hidden"); });
    document.querySelectorAll("#screen-lobby button").forEach(button => {
      if (/Isi 8 Pemain|Isi Penuh|Hapus Semua AI|Tambah AI Bot/.test(button.textContent || "")) button.classList.add("hidden");
    });
    const roleSummary = $("lobby-role-summary");
    if (roleSummary && roleSummary.parentElement) roleSummary.parentElement.classList.add("hidden");
    const readyCount = players.filter(p => p.isReady).length;
    const gameActive = state.room && state.room.status === "active";
    const start = $("btn-start-game");
    if (start) {
      start.disabled = !me || gameActive || count < 5;
      start.classList.toggle("opacity-60", start.disabled);
      start.textContent = gameActive ? "DESA TELAH DIBUKA" : (me && me.isReady ? "BATAL SIAP" : "MULAI MASUK DESA");
      start.onclick = () => setReadyState(!(me && me.isReady));
    }
    const readyInfo = $("lobby-ready-info");
    if (readyInfo) readyInfo.textContent = gameActive ? "Semua pemain siap. Desa telah dibuka!" : (count < 5 ? `Menunggu minimal 5 pemain (${count}/5).` : `${readyCount}/${count} pemain sudah siap. Menunggu semua pemain menekan Mulai Masuk Desa.`);
    const messages = Array.isArray(state.messages) ? state.messages : [];
    for (const msg of messages) {
      if (Number(msg.id) > lastChatId) {
        lastChatId = Number(msg.id);
        appendChat(msg.nickname || "Pemain", msg.message, Boolean(msg.isSystem), msg.sessionToken === token);
      }
    }
  }
  async function refreshLobby() {
    if (!token || busy) return;
    busy = true;
    try {
      const state = await request("/werewolf/lobby");
      renderState(state);
      if (!joined) {
        stopPolling();
        localStorage.removeItem(TOKEN_KEY);
        token = "";
        showLogin();
      } else showLobby();
    } catch (error) {
      if (/sesi|token|pemain tidak ditemukan/i.test(error.message)) {
        stopPolling();
        token = "";
        localStorage.removeItem(TOKEN_KEY);
        joined = false;
        showLogin();
      }
    } finally {
      busy = false;
    }
  }
  function startPolling() {
    stopPolling();
    refreshLobby();
    pollTimer = setInterval(refreshLobby, 3000);
  }
  window.joinMainRoom = async function () {
    const nickname = ($("input-nickname")?.value || "").trim().replace(/[<>]/g, "").slice(0, 16);
    if (!nickname) return notify("Masukkan nickname terlebih dahulu.");
    const avatar = (typeof selectedAvatar !== "undefined" ? selectedAvatar : "") || localStorage.getItem(AVATAR_KEY) || "🐺";
    try {
      const result = await request("/werewolf/join", {
        method: "POST",
        body: JSON.stringify({ nickname, avatar, sessionToken: token })
      });
      token = result.sessionToken;
      localStorage.setItem(TOKEN_KEY, token);
      localStorage.setItem(NAME_KEY, nickname);
      localStorage.setItem(AVATAR_KEY, avatar);
      lastChatId = 0;
      showLobby();
      startPolling();
      notify("Berhasil masuk ke Global Lobby VEXEL WEREWOLF.");
    } catch (error) { notify(error.message); }
  };
  window.renderLobby = function () { refreshLobby(); };
  window.sendLobbyChat = async function (event) {
    if (event) event.preventDefault();
    const input = $("input-lobby-chat");
    const message = (input?.value || "").trim().slice(0, 180);
    if (!message) return;
    if (input) input.value = "";
    try { await request("/werewolf/chat", { method: "POST", body: JSON.stringify({ message }) }); await refreshLobby(); }
    catch (error) { notify(error.message); }
  };
  window.confirmLeaveToLogin = async function () {
    if (!confirm("Keluar dari Global Lobby?")) return;
    stopPolling();
    try { await request("/werewolf/leave", { method: "POST", body: "{}" }); } catch (_) {}
    localStorage.removeItem(TOKEN_KEY);
    token = "";
    joined = false;
    showLogin();
    const status = $("nav-status-text");
    if (status) status.textContent = "1 Room Permanen • Kapasitas 12 Pemain";
    notify("Kamu telah keluar dari room.");
  };
  async function setReadyState(ready) {
    try {
      const state = await request("/werewolf/ready", { method: "POST", body: JSON.stringify({ ready }) });
      renderState(state);
      if (state.room && state.room.status === "active") notify("Semua pemain siap! Desa dibuka.");
    } catch (error) { notify(error.message); }
  }
  window.startOnlineGame = function () {
    const button = $("btn-start-game");
    if (button) button.click();
  };
  window.addEventListener("beforeunload", () => {
    // Tidak menghapus pemain saat tab tertutup; heartbeat server akan mengatur status koneksi.
    stopPolling();
  });
  window.addEventListener("DOMContentLoaded", async () => {
    const name = localStorage.getItem(NAME_KEY);
    const avatar = localStorage.getItem(AVATAR_KEY);
    if (name && $("input-nickname")) $("input-nickname").value = name;
    if (avatar && typeof window.chooseAvatar === "function") window.chooseAvatar(avatar);
    const loginCard = document.querySelector("#screen-login .bg-slate-950\/90");
    if (loginCard) {
      const title = loginCard.querySelector("strong");
      if (title) title.textContent = "Memuat status room...";
    }
    if (token) {
      await refreshLobby();
      if (joined) startPolling();
    } else {
      try {
        const state = await request("/werewolf/lobby-public");
        const badge = document.querySelector("#screen-login .bg-slate-950\/90 strong");
        if (badge) badge.textContent = state.players.length + " / 12 Pemain";
      } catch (_) {}
    }
  });
})();