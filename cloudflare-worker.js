// Deployment refresh: activate the latest shared-bank pagination and fast-read changes.
const OWNER = "vexelkang-cell";
const REPO = "gamepai";
const BRANCH = "main";
const ALLOWED_ORIGIN = "https://vexelgamepai.pages.dev";
const CATEGORIES = ["Game Score", "Edukasi", "Petualangan", "Aksi", "Strategy", "Puzzle", "Olahraga", "Multiplayer", "Simulasi", "Layar IFP", "Lainnya"];

function nextJakartaMidnight() {
  const jakartaNow = new Date(Date.now() + 7 * 60 * 60 * 1000);
  return new Date(Date.UTC(jakartaNow.getUTCFullYear(), jakartaNow.getUTCMonth(), jakartaNow.getUTCDate() + 1, -7, 0, 0)).toISOString();
}

function response(data, status, origin) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": origin || ALLOWED_ORIGIN,
      "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      "Vary": "Origin"
    }
  });
}

function safeSlug(value) {
  return String(value || "")
    .normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "").slice(0, 48);
}

function utf8Base64(value) {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}
function base64UrlEncode(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}
function base64UrlDecode(value) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64 + "=".repeat((4 - base64.length % 4) % 4));
  return Uint8Array.from(binary, c => c.charCodeAt(0));
}
async function signSessionPayload(payload, secret) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), {name:"HMAC",hash:"SHA-256"}, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload)));
  return base64UrlEncode(mac);
}
async function createAdminSession(secret) {
  const payload = base64UrlEncode(new TextEncoder().encode(JSON.stringify({role:"admin",exp:Math.floor(Date.now()/1000)+28800})));
  return payload + "." + await signSessionPayload(payload, secret);
}
async function verifyAdminSession(token, secret) {
  try {
    const parts=String(token||"").split(".");
    if(parts.length!==2)return false;
    const [payload,sig]=parts;
    const expected=await signSessionPayload(payload,secret);
    const x=base64UrlDecode(sig),y=base64UrlDecode(expected);
    if(x.length!==y.length)return false;
    let diff=0; for(let i=0;i<x.length;i++)diff|=x[i]^y[i];
    if(diff)return false;
    const data=JSON.parse(new TextDecoder().decode(base64UrlDecode(payload)));
    return data.role==="admin" && Number(data.exp)>Math.floor(Date.now()/1000);
  } catch { return false; }
}


const ADMIN_EMAIL = "vexelkang@gmail.com";
const FRONTEND_AUTH_REDIRECT = ALLOWED_ORIGIN;

function parseCookies(header) {
  return Object.fromEntries(String(header || "").split(";").map(part => {
    const i = part.indexOf("=");
    return i < 0 ? ["", ""] : [part.slice(0, i).trim(), part.slice(i + 1).trim()];
  }).filter(([key]) => key));
}
async function createSignedToken(payload, secret) {
  const encoded = base64UrlEncode(new TextEncoder().encode(JSON.stringify(payload)));
  return encoded + "." + await signSessionPayload(encoded, secret);
}
async function readSignedToken(token, secret) {
  try {
    const parts = String(token || "").split(".");
    if (parts.length !== 2 || !secret) return null;
    const [payload, signature] = parts;
    const expected = await signSessionPayload(payload, secret);
    const a = base64UrlDecode(signature), b = base64UrlDecode(expected);
    if (a.length !== b.length) return null;
    let diff = 0;
    for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
    if (diff) return null;
    const data = JSON.parse(new TextDecoder().decode(base64UrlDecode(payload)));
    if (!data.exp || Number(data.exp) <= Math.floor(Date.now() / 1000)) return null;
    return data;
  } catch { return null; }
}
async function ensurePlayerCredentialTable(env) {
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS player_credentials (user_id TEXT PRIMARY KEY, password_salt TEXT NOT NULL, password_hash TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE)").run();
}
const PLAYER_PASSWORD_ITERATIONS = 100000; // Batas maksimum PBKDF2 yang didukung Cloudflare Workers.
async function hashPlayerPassword(password, salt) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({name:"PBKDF2", hash:"SHA-256", salt:base64UrlDecode(salt), iterations:PLAYER_PASSWORD_ITERATIONS}, key, 256);
  return base64UrlEncode(new Uint8Array(bits));
}
async function issueLocalPlayerSession(user, secret) {
  return createSignedToken({sub:user.google_sub,email:user.email,role:"player",exp:Math.floor(Date.now()/1000)+604800},secret);
}
async function verifyGoogleSession(token, secret, requiredRole) {
  const data = await readSignedToken(token, secret);
  return data && data.sub && data.email && (!requiredRole || data.role === requiredRole) ? data : null;
}
function randomString(length = 32) {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return base64UrlEncode(bytes);
}
async function handleGoogleStart(request, env) {
  if (!env.GOOGLE_CLIENT_ID || !env.AUTH_SECRET) {
    return response({ error: "Google OAuth belum dikonfigurasi di Cloudflare Worker." }, 503, ALLOWED_ORIGIN);
  }
  const state = await createSignedToken({
    nonce: randomString(24),
    exp: Math.floor(Date.now() / 1000) + 600
  }, env.AUTH_SECRET);
  const callback = new URL("/auth/google/callback", request.url).toString();
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", env.GOOGLE_CLIENT_ID);
  url.searchParams.set("redirect_uri", callback);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("state", state);
  url.searchParams.set("prompt", "select_account");
  return new Response(null, {
    status: 302,
    headers: {
      "Location": url.toString(),
      "Set-Cookie": "vx_oauth_state=" + state + "; HttpOnly; Secure; SameSite=Lax; Path=/auth/google/callback; Max-Age=600",
      "Cache-Control": "no-store"
    }
  });
}
async function handleGoogleCallback(request, env) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code") || "";
  const state = url.searchParams.get("state") || "";
  const cookies = parseCookies(request.headers.get("Cookie"));
  const clearOAuthCookie = "vx_oauth_state=; HttpOnly; Secure; SameSite=Lax; Path=/auth/google/callback; Max-Age=0";
  const errorRedirect = (reason) => new Response(null, {
    status: 302,
    headers: {
      "Location": FRONTEND_AUTH_REDIRECT + "/?auth_error=" + encodeURIComponent(reason),
      "Set-Cookie": clearOAuthCookie,
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer"
    }
  });
  const stateData = await readSignedToken(state, env.AUTH_SECRET);
  if (!code || !stateData || !stateData.nonce || cookies.vx_oauth_state !== state) {
    return errorRedirect("invalid_state");
  }
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || !env.AUTH_SECRET || !env.DB) {
    return errorRedirect("oauth_not_configured");
  }
  const redirectUri = new URL("/auth/google/callback", request.url).toString();
  try {
    // Batasi waktu tunggu ke Google agar callback tidak menggantung tanpa batas.
    const googleTimeout = AbortSignal.timeout(15000);
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      signal: googleTimeout,
      body: new URLSearchParams({
        code,
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        redirect_uri: redirectUri,
        grant_type: "authorization_code"
      })
    });
    const tokenData = await tokenResponse.json().catch(() => ({}));
    if (!tokenResponse.ok || !tokenData.access_token) throw new Error("Google gagal memverifikasi login.");
    const profileResponse = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: "Bearer " + tokenData.access_token },
      signal: AbortSignal.timeout(15000)
    });
    const google = await profileResponse.json().catch(() => ({}));
    if (!profileResponse.ok || !google.sub || !google.email || google.email_verified !== true) {
      throw new Error("Email Google belum terverifikasi.");
    }
    const email = String(google.email).trim().toLowerCase();
    const role = email === ADMIN_EMAIL ? "admin" : "player";
    try { await env.DB.prepare("ALTER TABLE users ADD COLUMN full_name TEXT NOT NULL DEFAULT ''").run(); } catch (_) {}
    const now = new Date().toISOString();
    const newUserId = "VX-" + crypto.randomUUID().replace(/-/g, "").slice(0, 12).toUpperCase();
    await env.DB.prepare(
      "INSERT INTO users (id,google_sub,email,display_name,avatar_url,role,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(google_sub) DO UPDATE SET email=excluded.email,display_name=excluded.display_name,avatar_url=excluded.avatar_url,role=excluded.role,updated_at=excluded.updated_at"
    ).bind(newUserId, String(google.sub), email, String(google.name || ""), String(google.picture || ""), role, now, now).run();
    const user = await env.DB.prepare(
      "SELECT id,full_name,nickname,role FROM users WHERE google_sub=?"
    ).bind(String(google.sub)).first();
    if (!user) throw new Error("Akun belum berhasil disimpan.");
    const session = await createSignedToken({
      sub: String(google.sub),
      email,
      role,
      exp: Math.floor(Date.now() / 1000) + 604800
    }, env.AUTH_SECRET);
    const fragment = new URLSearchParams({
      auth_token: session,
      auth_role: role,
      auth_profile_required: role === "player" && (!user.full_name || !user.nickname) ? "1" : "0"
    });
    return new Response(null, {
      status: 302,
      headers: {
        "Location": FRONTEND_AUTH_REDIRECT + "/#" + fragment.toString(),
        "Set-Cookie": clearOAuthCookie,
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer"
      }
    });
  } catch (error) {
    const message = String(error.name === "TimeoutError" || error.name === "AbortError"
      ? "Koneksi ke Google terlalu lama. Silakan coba login kembali."
      : (error.message || "Login Google gagal.")).slice(0, 160);
    return errorRedirect(message);
  }
}

async function githubPut(path, content, token, message) {
  const url = `https://api.github.com/repos/${OWNER}/${REPO}/contents/${path}`;
  const result = await fetch(url, {
    method: "PUT",
    headers: {
      "Authorization": `Bearer ${token}`,
      "Accept": "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "VEXEL-GAMES-Uploader",
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      message,
      content,
      branch: BRANCH
    })
  });
  const data = await result.json().catch(() => ({}));
  if (!result.ok) {
    const error = new Error(data.message || `GitHub API error ${result.status}`);
    error.status = result.status;
    throw error;
  }
  return data;
}


async function githubDelete(path, sha, token, message) {
  const url = `https://api.github.com/repos/${OWNER}/${REPO}/contents/${path}`;
  const result = await fetch(url, {
    method: "DELETE",
    headers: {
      "Authorization": `Bearer ${token}`,
      "Accept": "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "VEXEL-GAMES-Uploader",
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ message, sha, branch: BRANCH })
  });
  const data = await result.json().catch(() => ({}));
  if (!result.ok) {
    const error = new Error(data.message || `GitHub API error ${result.status}`);
    error.status = result.status;
    throw error;
  }
  return data;
}


/**
 * VEXEL QUIZ Durable Object.
 * Keeps WebSocket connections for one room and broadcasts authoritative
 * room-change notifications to every connected participant.
 */
export class QuizRoom {
  constructor(state, env) {
    this.state = state;
    this.env = env;
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === "/broadcast" && request.method === "POST") {
      const payload = await request.json().catch(() => ({}));
      const message = JSON.stringify({
        type: "room_update",
        event: String(payload.event || "changed"),
        eventData: payload.eventData && typeof payload.eventData === "object" ? payload.eventData : null,
        at: Date.now()
      });
      let delivered = 0;
      for (const socket of this.state.getWebSockets()) {
        try { socket.send(message); delivered++; } catch {}
      }
      return Response.json({ success: true, delivered });
    }

    if (url.pathname === "/connect" && request.headers.get("Upgrade") === "websocket") {
      const pair = new WebSocketPair();
      const client = pair[0];
      const server = pair[1];
      this.state.acceptWebSocket(server);
      server.send(JSON.stringify({ type: "connected" }));
      return new Response(null, { status: 101, webSocket: client });
    }

    return new Response("Not found", { status: 404 });
  }

  webSocketMessage() {}
  webSocketClose() {}
  webSocketError() {}
}

async function advanceQuizRoom() {
  // Progres ROOM VEXEL QUIZ bersifat individual; tidak ada timer
  // maupun perpindahan soal global.
  return false;
}

async function notifyQuizRoom(env, code, event, eventData = null) {
  // Notifikasi realtime bersifat tambahan; kegagalannya tidak boleh membatalkan
  // operasi utama D1 seperti membuat atau memasuki room.
  if (!env.QUIZ_ROOM || !code) return;
  try {
    const id = env.QUIZ_ROOM.idFromName(String(code));
    const stub = env.QUIZ_ROOM.get(id);
    await stub.fetch("https://quiz-room/broadcast", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event, eventData })
    });
  } catch (error) {
    console.error("Quiz room notification failed:", error);
  }
}


const FIREFLY_MODEL = "@cf/google/gemma-4-26b-a4b-it";
const FIREFLY_CATEGORIES = ["DUNIA HEWAN","ALAM","LUAR ANGKASA","SAINS","SEJARAH","TEKNOLOGI","TUBUH MANUSIA","LAUT"];

function jakartaMondayDate(date = new Date()) {
  const local = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  const weekday = local.getUTCDay();
  local.setUTCDate(local.getUTCDate() - ((weekday + 6) % 7));
  return local.toISOString().slice(0, 10);
}

function parseFireflyJson(result) {
  const raw = typeof result === "string" ? result : (result?.response || result?.output_text || result?.text || "");
  if (typeof raw !== "string" || !raw.trim()) throw new Error("AI tidak mengembalikan teks fakta.");
  const cleaned = raw.replace(/```(?:json)?/gi, "").trim();
  const startArray = cleaned.indexOf("[");
  const startObject = cleaned.indexOf("{");
  const start = startArray < 0 ? startObject : startObject < 0 ? startArray : Math.min(startArray, startObject);
  const end = Math.max(cleaned.lastIndexOf("]"), cleaned.lastIndexOf("}"));
  if (start < 0 || end < start) throw new Error("Format JSON fakta dari AI tidak lengkap.");
  const parsed = JSON.parse(cleaned.slice(start, end + 1));
  return Array.isArray(parsed) ? parsed : parsed.facts;
}

async function ensureFireflyTable(env) {
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS firefly_facts (
    id TEXT PRIMARY KEY, week_start TEXT NOT NULL, position INTEGER NOT NULL,
    icon TEXT NOT NULL, category TEXT NOT NULL, title TEXT NOT NULL,
    fact_text TEXT NOT NULL, created_at TEXT NOT NULL
  )`).run();
  await env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_firefly_week_position ON firefly_facts(week_start, position)").run();
}

async function generateWeeklyFireflyFacts(env, referenceDate = new Date()) {
  if (!env.DB) throw new Error("Binding D1 DB tidak tersedia.");
  if (!env.AI) throw new Error("Binding Workers AI belum tersedia.");
  await ensureFireflyTable(env);
  const weekStart = jakartaMondayDate(referenceDate);
  const oldRows = await env.DB.prepare("SELECT title FROM firefly_facts ORDER BY position LIMIT 50").all();
  const usedTitles = new Set((oldRows.results || []).map(row => String(row.title || "").toLocaleLowerCase("id-ID").trim()));
  const generated = [];

  for (let batchNumber = 0; batchNumber < 5; batchNumber++) {
    const prompt = [
      "Buat tepat 10 fakta unik dunia dalam bahasa Indonesia untuk portal game keluarga.",
      'Keluarkan JSON valid saja dengan bentuk: {"facts":[{"icon":"emoji","category":"KATEGORI","title":"judul singkat","text":"penjelasan 1-3 kalimat"}]}.',
      "Kategori yang diizinkan: " + FIREFLY_CATEGORIES.join(", ") + ".",
      "Pilih fakta akurat, mapan, menarik, mudah dipahami anak dan orang dewasa. Jangan mengarang angka atau klaim kontroversial. Jika ragu, pilih fakta lain.",
      "Setiap fakta harus berbeda topik dan bukan parafrasa fakta lain.",
      "Jangan gunakan judul yang sudah dipakai: " + [...usedTitles].slice(-100).join(" | "),
      "Ini batch " + (batchNumber + 1) + " dari 5. Kembalikan tepat 10 fakta baru."
    ].join("\n");
    let batchFacts=null, lastError=null;
    for(let attempt=0;attempt<2;attempt++){
      try{
        const aiResult=await env.AI.run(FIREFLY_MODEL,{
          messages:[
            {role:"system",content:"Anda penyusun ensiklopedia populer. Utamakan ketepatan fakta. Keluarkan JSON valid saja."},
            {role:"user",content:prompt}
          ],
          max_tokens:5000,
          temperature:0.65
        });
        const parsed=parseFireflyJson(aiResult);
        if(!Array.isArray(parsed)||parsed.length!==10)throw new Error("AI harus mengembalikan tepat 10 fakta.");
        const cleaned=parsed.map(item=>({
          icon:String(item.icon||"✨").slice(0,12),
          category:String(item.category||"").trim().toUpperCase(),
          title:String(item.title||"").trim().slice(0,140),
          text:String(item.text||"").trim().slice(0,900)
        }));
        if(cleaned.some(item=>!item.title||!item.text||!FIREFLY_CATEGORIES.includes(item.category)))throw new Error("Ada fakta tidak lengkap atau kategori tidak valid.");
        const keys=cleaned.map(item=>item.title.toLocaleLowerCase("id-ID"));
        if(new Set(keys).size!==10||keys.some(key=>usedTitles.has(key)))throw new Error("AI menghasilkan judul fakta duplikat.");
        batchFacts=cleaned;break;
      }catch(error){lastError=error;}
    }
    if(!batchFacts)throw new Error("Pembuatan batch "+(batchNumber+1)+" gagal: "+(lastError?.message||"kesalahan AI"));
    for(const fact of batchFacts){generated.push(fact);usedTitles.add(fact.title.toLocaleLowerCase("id-ID"));}
  }

  if(generated.length!==50)throw new Error("Jumlah fakta tidak tepat 50; data lama dipertahankan.");
  const now=new Date().toISOString();
  const statements=[
    env.DB.prepare("DELETE FROM firefly_facts"),
    ...generated.map((fact,index)=>env.DB.prepare(
      "INSERT INTO firefly_facts (id,week_start,position,icon,category,title,fact_text,created_at) VALUES (?,?,?,?,?,?,?,?)"
    ).bind(crypto.randomUUID(),weekStart,index+1,fact.icon,fact.category,fact.title,fact.text,now))
  ];
  await env.DB.batch(statements);
  return {weekStart,count:generated.length};
}


// VEXEL QUIZ: pengaturan urutan dan pengacakan tetap per peserta.
function quizShuffle(values){
  const out=[...values];
  for(let i=out.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[out[i],out[j]]=[out[j],out[i]];}
  return out;
}
async function quizPlayerOrder(env,code,playerId,questions,mode){
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS quiz_player_orders (room_code TEXT NOT NULL, player_id TEXT NOT NULL, question_order_json TEXT NOT NULL, option_orders_json TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY(room_code,player_id))").run();
  let saved=await env.DB.prepare("SELECT question_order_json AS questionOrder,option_orders_json AS optionOrders FROM quiz_player_orders WHERE room_code=? AND player_id=?").bind(code,playerId).first();
  if(!saved){
    const questionOrder=mode==="random"?quizShuffle(questions.map((_,i)=>i)):questions.map((_,i)=>i);
    const optionOrders=questions.map(q=>mode==="random"?quizShuffle((q.options||[]).map((_,i)=>i)):(q.options||[]).map((_,i)=>i));
    const now=new Date().toISOString();
    await env.DB.prepare("INSERT OR IGNORE INTO quiz_player_orders(room_code,player_id,question_order_json,option_orders_json,created_at) VALUES(?,?,?,?,?)").bind(code,playerId,JSON.stringify(questionOrder),JSON.stringify(optionOrders),now).run();
    saved=await env.DB.prepare("SELECT question_order_json AS questionOrder,option_orders_json AS optionOrders FROM quiz_player_orders WHERE room_code=? AND player_id=?").bind(code,playerId).first();
  }
  return {questionOrder:JSON.parse(saved.questionOrder),optionOrders:JSON.parse(saved.optionOrders)};
}
function quizPresentQuestion(all,order,index,includeKey=false){
  const originalIndex=order.questionOrder[index],q=all[originalIndex];
  if(!q)return null;
  const optionOrder=order.optionOrders[originalIndex]||q.options.map((_,i)=>i);
  const result={index,question:q.question,options:optionOrder.map(i=>q.options[i])};
  if(includeKey){result.correct=optionOrder.indexOf(Number(q.correct));result.explanation=String(q.explanation||q.explain||"");}
  return result;
}

export default {
  async scheduled(controller, env, ctx) {
    if (!env.DB) return;
    const werewolfCronSecret=env.UPLOAD_KEY||env.AUTH_SECRET;
    if(controller.cron==="* * * * *"&&werewolfCronSecret){
      try{
        const tick=await fetch("https://vexel-games-uploader.vexelkang.workers.dev/werewolf/tick",{
          method:"POST",
          headers:{"Origin":ALLOWED_ORIGIN,"Authorization":"Bearer "+werewolfCronSecret,"Content-Type":"application/json"},
          body:"{}",
          signal:AbortSignal.timeout(10000)
        });
        if(!tick.ok)console.error("Werewolf scheduled tick failed:",tick.status,await tick.text());
      }catch(error){console.error("Werewolf scheduled tick error:",error);}
    }
    const now = new Date().toISOString();
    await env.DB.prepare("DELETE FROM quiz_room_players WHERE room_code IN (SELECT code FROM quiz_rooms WHERE expires_at <= ?)").bind(now).run();
    await env.DB.prepare("DELETE FROM quiz_rooms WHERE expires_at <= ?").bind(now).run();
    const archiveCutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    await env.DB.prepare("DELETE FROM quiz_assignment_attempts WHERE assignment_id IN (SELECT id FROM quiz_assignments WHERE due_at IS NOT NULL AND due_at <= ?)").bind(archiveCutoff).run();
    await env.DB.prepare("DELETE FROM quiz_assignments WHERE due_at IS NOT NULL AND due_at <= ?").bind(archiveCutoff).run();
    // Minggu 17.00 UTC = Senin 00.00 WIB: buat 50 fakta baru.
    if (controller.cron === "0 17 * * 7") {
      const result = await generateWeeklyFireflyFacts(env, new Date(controller.scheduledTime || Date.now()));
      console.log("VEXEL FIREFLY weekly facts refreshed:", JSON.stringify(result));
    }
  },
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const pathname = new URL(request.url).pathname;
    const allowed = origin === ALLOWED_ORIGIN || /^https:\/\/[a-z0-9-]+\.vexelgamepai\.pages\.dev$/i.test(origin);
    // Endpoint baca Bank Soal bersifat publik: izinkan juga akses langsung tanpa header Origin.
    const directBankRead = !origin && request.method === "GET" && pathname === "/quiz/bank";
    if (request.method === "OPTIONS") {
      if (!allowed) return new Response(null, { status: 403 });
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": origin,
          "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type, Authorization",
          "Access-Control-Max-Age": "86400",
          "Vary": "Origin"
        }
      });
    }
    if (!allowed && !directBankRead && pathname !== "/auth/google/callback" && pathname !== "/auth/google") return response({ error: "Origin tidak diizinkan." }, 403, ALLOWED_ORIGIN);
    const auth = request.headers.get("Authorization") || "";
    const suppliedToken = auth.startsWith("Bearer ") ? auth.slice(7) : "";

    if (pathname === "/auth/google" && request.method === "GET") {
      return handleGoogleStart(request, env);
    }
    if (pathname === "/auth/google/callback" && request.method === "GET") {
      return handleGoogleCallback(request, env);
    }

    // VEXEL FIREFLY: 50 fakta aktif untuk minggu berjalan.
    if (pathname === "/firefly/facts" && request.method === "GET") {
      if (!env.DB) return response({ error: "Database fakta unik belum tersedia." }, 503, origin);
      try {
        await ensureFireflyTable(env);
        const weekStart = jakartaMondayDate();
        const rows = await env.DB.prepare("SELECT icon,category,title,fact_text AS text,position FROM firefly_facts WHERE week_start=? ORDER BY position").bind(weekStart).all();
        return response({ success: true, weekStart, count: (rows.results || []).length, facts: rows.results || [] }, 200, origin);
      } catch (error) {
        return response({ error: "Fakta unik gagal dimuat: " + String(error.message || error) }, 500, origin);
      }
    }

    // VEXEL FIREFLY: pemicu pembaruan manual, khusus admin.
    if (pathname === "/firefly/update") {
      if (request.method !== "POST") return response({ error: "Gunakan metode POST." }, 405, origin);
      const adminOk = Boolean(
        (env.UPLOAD_KEY && await verifyAdminSession(suppliedToken, env.UPLOAD_KEY)) ||
        await verifyGoogleSession(suppliedToken, env.AUTH_SECRET, "admin")
      );
      if (!adminOk) return response({ error: "Hanya admin VEXEL GAMES yang boleh memperbarui fakta." }, 401, origin);
      if (!env.DB || !env.AI) return response({ error: "Binding database atau Workers AI belum tersedia." }, 503, origin);
      try {
        const result = await generateWeeklyFireflyFacts(env, new Date());
        const check = await env.DB.prepare(
          "SELECT COUNT(*) AS count, MIN(week_start) AS weekStart, MAX(week_start) AS latestWeek FROM firefly_facts"
        ).first();
        if (Number(check?.count || 0) !== 50 || check?.latestWeek !== result.weekStart) {
          return response({ error: "Pembaruan selesai tetapi verifikasi 50 fakta gagal.", result, verification: check }, 500, origin);
        }
        return response({
          success: true,
          message: "50 fakta VEXEL FIREFLY berhasil diperbarui. Fakta lama telah diganti.",
          weekStart: result.weekStart,
          count: Number(check.count)
        }, 200, origin);
      } catch (error) {
        console.error("Manual VEXEL FIREFLY update failed:", error);
        return response({ error: "Pembaruan fakta gagal: " + String(error.message || error) }, 500, origin);
      }
    }


    // VEXEL WEREWOLF — satu Global Lobby permanen, maksimal 12 pemain.
    if (pathname.startsWith("/werewolf/")) {
      if (!env.DB) return response({ error: "Database lobby Werewolf belum tersedia." }, 503, origin);
      try {
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS werewolf_lobby_players (id TEXT PRIMARY KEY, nickname TEXT NOT NULL, avatar TEXT NOT NULL DEFAULT '🐺', session_token TEXT NOT NULL UNIQUE, role TEXT NOT NULL DEFAULT 'player', joined_at TEXT NOT NULL, last_seen TEXT NOT NULL, is_ready INTEGER NOT NULL DEFAULT 0)").run();
        try { await env.DB.prepare("ALTER TABLE werewolf_lobby_players ADD COLUMN is_ready INTEGER NOT NULL DEFAULT 0").run(); } catch (_) {}
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS werewolf_lobby_chat (id INTEGER PRIMARY KEY AUTOINCREMENT, nickname TEXT NOT NULL, message TEXT NOT NULL, created_at TEXT NOT NULL)").run();
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS werewolf_lobby_meta (id INTEGER PRIMARY KEY CHECK(id=1), host_player_id TEXT, game_status TEXT NOT NULL DEFAULT 'waiting', started_at TEXT)").run();
        try { await env.DB.prepare("ALTER TABLE werewolf_lobby_meta ADD COLUMN game_status TEXT NOT NULL DEFAULT 'waiting'").run(); } catch (_) {}
        try { await env.DB.prepare("ALTER TABLE werewolf_lobby_meta ADD COLUMN started_at TEXT").run(); } catch (_) {}
        await env.DB.prepare("INSERT OR IGNORE INTO werewolf_lobby_meta(id,host_player_id,game_status) VALUES(1,NULL,'waiting')").run();
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS werewolf_game_state (id INTEGER PRIMARY KEY CHECK(id=1), state_json TEXT NOT NULL, updated_at TEXT NOT NULL)").run();
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS werewolf_lobby_settings (id INTEGER PRIMARY KEY CHECK(id=1), capacity INTEGER NOT NULL DEFAULT 12, bot_count INTEGER NOT NULL DEFAULT 0)").run();
        await env.DB.prepare("INSERT OR IGNORE INTO werewolf_lobby_settings(id,capacity,bot_count) VALUES(1,12,0)").run();
        const now = new Date().toISOString();
        const chatRetentionSince = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
        // Hapus pesan Global Lobby yang sudah berusia 24 jam atau lebih.
        await env.DB.prepare("DELETE FROM werewolf_lobby_chat WHERE created_at <= ?").bind(chatRetentionSince).run();
        const activeSince = new Date(Date.now() - 45000).toISOString();
        let cleanupMeta = await env.DB.prepare("SELECT game_status FROM werewolf_lobby_meta WHERE id=1").first();
        // Jika permainan aktif tetapi seluruh pemain manusia sudah tidak mengirim heartbeat,
        // anggap sesi ditinggalkan dan pulihkan room agar pemain baru tidak terkunci.
        if(cleanupMeta?.game_status==="active"){
          const livePlayers=await env.DB.prepare("SELECT COUNT(*) AS total FROM werewolf_lobby_players WHERE last_seen>=?").bind(activeSince).first();
          if(Number(livePlayers?.total||0)===0){
            await env.DB.batch([
              env.DB.prepare("DELETE FROM werewolf_game_state WHERE id=1"),
              env.DB.prepare("UPDATE werewolf_lobby_meta SET game_status='waiting',started_at=NULL,host_player_id=NULL WHERE id=1"),
              env.DB.prepare("DELETE FROM werewolf_lobby_players WHERE last_seen<?").bind(activeSince),
              env.DB.prepare("UPDATE werewolf_lobby_settings SET bot_count=0 WHERE id=1")
            ]);
            cleanupMeta={game_status:"waiting"};
          }
        }
        if(cleanupMeta?.game_status!=="active") await env.DB.prepare("DELETE FROM werewolf_lobby_players WHERE last_seen < ?").bind(activeSince).run();
        // Host tersimpan pada satu baris metadata. Toleransi 120 detik mencegah
        // pergantian Host hanya karena koneksi HP terputus sesaat.
        const hostFreshness=new Date(Date.now()-45000).toISOString();
        await env.DB.prepare("UPDATE werewolf_lobby_meta SET host_player_id=(SELECT id FROM werewolf_lobby_players WHERE last_seen>=? ORDER BY joined_at,id LIMIT 1) WHERE id=1 AND (host_player_id IS NULL OR NOT EXISTS (SELECT 1 FROM werewolf_lobby_players WHERE id=host_player_id AND last_seen>=?))").bind(hostFreshness,hostFreshness).run();
        await env.DB.prepare("UPDATE werewolf_lobby_players SET role=CASE WHEN id=(SELECT host_player_id FROM werewolf_lobby_meta WHERE id=1) THEN 'host' ELSE 'player' END").run();
        const token = String(request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").slice(0, 100);
        const makeState = async (includeToken = false, selfToken = token) => {
          const meta = await env.DB.prepare("SELECT host_player_id AS hostPlayerId,game_status AS gameStatus,started_at AS startedAt FROM werewolf_lobby_meta WHERE id=1").first();
          const settings = await env.DB.prepare("SELECT capacity,bot_count AS botCount FROM werewolf_lobby_settings WHERE id=1").first();
          const capacity = Math.max(5,Math.min(12,Number(settings?.capacity||12)));
          const rows = await env.DB.prepare("SELECT id,nickname,avatar,role,is_ready,session_token AS sessionToken,joined_at AS joinedAt,last_seen AS lastSeen FROM werewolf_lobby_players WHERE last_seen>=? ORDER BY CASE WHEN id=? THEN 0 ELSE 1 END,joined_at,id LIMIT 12").bind(activeSince,meta?.hostPlayerId || "").all();
          const messages = await env.DB.prepare("SELECT id,nickname,message,created_at AS createdAt FROM werewolf_lobby_chat ORDER BY id DESC LIMIT 40").all();
          const players = (rows.results || []).map(p => ({ id:p.id,nickname:p.nickname,avatar:p.avatar,isHost:p.id===meta?.hostPlayerId,isReady:Number(p.is_ready||0)===1 }));
          const botCount = Math.max(0,Math.min(capacity-players.length,Number(settings?.botCount||0)));
          const botNames = ["Luna","Raven","Shadow","Mika","Orion","Nova","Echo","Kuro","Sora","Vega","Astra"];
          const botAvatars = ["🤖","🦊","🐱","🦉","🐼","🐸","🐵","🐺","🦝","🐯","🐰"];
          const bots = Array.from({length:botCount},(_,i)=>({id:"ai_"+(i+1),nickname:botNames[i%botNames.length],avatar:botAvatars[i%botAvatars.length],isAI:true,isReady:true}));
          const self = selfToken ? await env.DB.prepare("SELECT id FROM werewolf_lobby_players WHERE session_token=?").bind(selfToken).first() : null;
          return { success:true, room:{id:"werewolf-global",name:"Global Lobby VEXEL WEREWOLF",status:meta?.gameStatus||"waiting",startedAt:meta?.startedAt||null,capacity,minPlayers:5,hostPlayerId:meta?.hostPlayerId||null,botCount}, players, bots, selfId:self?.id || null, messages:(messages.results||[]).reverse() };
        };
        if (pathname === "/werewolf/lobby-public" && request.method === "GET") {
          const state = await makeState(false);
          return response(state, 200, origin);
        }
        if (pathname === "/werewolf/join" && request.method === "POST") {
          const body = await request.json().catch(() => ({}));
          const nickname = String(body.nickname || "").trim().replace(/[<>]/g, "").replace(/\s+/g, " ").slice(0, 16);
          const avatar = String(body.avatar || "🐺").slice(0, 8);
          let sessionToken = String(body.sessionToken || token || "").slice(0, 100);
          if (nickname.length < 2) return response({error:"Nickname minimal 2 karakter."},400,origin);
          const lobbyMeta = await env.DB.prepare("SELECT game_status FROM werewolf_lobby_meta WHERE id=1").first();
          if (lobbyMeta?.game_status === "active") return response({error:"Permainan sedang berlangsung. Tunggu ronde berikutnya."},409,origin);
          let existing = sessionToken ? await env.DB.prepare("SELECT id,role FROM werewolf_lobby_players WHERE session_token=?").bind(sessionToken).first() : null;
          if (existing) {
            await env.DB.prepare("UPDATE werewolf_lobby_players SET nickname=?,avatar=?,last_seen=? WHERE id=?").bind(nickname,avatar,now,existing.id).run();
          } else {
            const count = await env.DB.prepare("SELECT COUNT(*) AS total FROM werewolf_lobby_players WHERE last_seen>=?").bind(activeSince).first();
            const settings = await env.DB.prepare("SELECT capacity FROM werewolf_lobby_settings WHERE id=1").first();
            const capacity = Math.max(5,Math.min(12,Number(settings?.capacity||12)));
            if (Number(count?.total || 0) >= capacity) return response({error:"Slot manusia sudah penuh sesuai kapasitas room."},409,origin);
            sessionToken = randomString(32);
            const id = "wwp_" + randomString(12);
            // Batch D1 menjadikan pembuatan pemain dan klaim Host satu transaksi.
            // Klaim bersyarat pada singleton: hanya satu permintaan paralel yang menang.
            const joinBatch=await env.DB.batch([
              env.DB.prepare("INSERT INTO werewolf_lobby_players(id,nickname,avatar,session_token,role,joined_at,last_seen,is_ready) SELECT ?,?,?,?,?,?,?,0 WHERE (SELECT COUNT(*) FROM werewolf_lobby_players WHERE last_seen>=?) < ?").bind(id,nickname,avatar,sessionToken,"player",now,now,activeSince,capacity),
              env.DB.prepare("UPDATE werewolf_lobby_players SET is_ready=0 WHERE EXISTS(SELECT 1 FROM werewolf_lobby_players WHERE id=?)").bind(id),
              env.DB.prepare("UPDATE werewolf_lobby_meta SET host_player_id=? WHERE id=1 AND host_player_id IS NULL AND EXISTS(SELECT 1 FROM werewolf_lobby_players WHERE id=?)").bind(id,id),
              env.DB.prepare("UPDATE werewolf_lobby_players SET role=CASE WHEN id=(SELECT host_player_id FROM werewolf_lobby_meta WHERE id=1) THEN 'host' ELSE 'player' END")
            ]);
            if(Number(joinBatch?.[0]?.meta?.changes||0)===0)return response({error:"Slot manusia baru saja diambil pemain lain. Room sudah penuh."},409,origin);
          }
          const humanCount = await env.DB.prepare("SELECT COUNT(*) AS total FROM werewolf_lobby_players WHERE last_seen>=?").bind(activeSince).first();
          await env.DB.prepare("UPDATE werewolf_lobby_settings SET bot_count=MIN(bot_count,MAX(0,capacity-?)) WHERE id=1").bind(Number(humanCount?.total||0)).run();
          const state = await makeState(true,sessionToken);
          return response({...state,sessionToken},200,origin);
        }
        if (pathname === "/werewolf/settings" && request.method === "POST") {
          if (!token) return response({error:"Sesi pemain tidak ditemukan."},401,origin);
          const host = await env.DB.prepare("SELECT id FROM werewolf_lobby_players WHERE session_token=? AND id=(SELECT host_player_id FROM werewolf_lobby_meta WHERE id=1)").bind(token).first();
          if (!host) return response({error:"Hanya Host yang boleh mengatur room."},403,origin);
          const meta = await env.DB.prepare("SELECT game_status FROM werewolf_lobby_meta WHERE id=1").first();
          if (meta?.game_status === "active") return response({error:"Pengaturan terkunci selama permainan berlangsung."},409,origin);
          const body = await request.json().catch(() => ({}));
          const capacity = Math.max(5,Math.min(12,Math.floor(Number(body.capacity)||12)));
          const counts = await env.DB.prepare("SELECT COUNT(*) AS total FROM werewolf_lobby_players WHERE last_seen>=?").bind(activeSince).first();
          const humans = Number(counts?.total||0);
          if (capacity < humans) return response({error:"Kapasitas tidak boleh lebih kecil dari jumlah pemain manusia saat ini."},400,origin);
          const botCount = Math.max(0,Math.min(capacity-humans,Math.floor(Number(body.botCount)||0)));
          await env.DB.prepare("UPDATE werewolf_lobby_settings SET capacity=?,bot_count=? WHERE id=1").bind(capacity,botCount).run();
          await env.DB.prepare("UPDATE werewolf_lobby_players SET is_ready=0").run();
          return response(await makeState(true,token),200,origin);
        }
        if (pathname === "/werewolf/reset" && request.method === "POST") {
          if (!token) return response({error:"Sesi pemain tidak ditemukan."},401,origin);
          const host=await env.DB.prepare("SELECT id FROM werewolf_lobby_players WHERE session_token=? AND id=(SELECT host_player_id FROM werewolf_lobby_meta WHERE id=1)").bind(token).first();
          if(!host)return response({error:"Hanya Host yang dapat mengakhiri dan mengatur ulang permainan."},403,origin);
          await env.DB.batch([
            env.DB.prepare("DELETE FROM werewolf_game_state WHERE id=1"),
            env.DB.prepare("UPDATE werewolf_lobby_meta SET game_status='waiting',started_at=NULL WHERE id=1"),
            env.DB.prepare("UPDATE werewolf_lobby_players SET is_ready=0")
          ]);
          return response({success:true},200,origin);
        }
        const wwPush = (game,type,text,extra={}) => {
          game.events.push({id:++game.eventSeq,type,text,at:new Date().toISOString(),...extra});
          if(game.events.length>160)game.events.splice(0,game.events.length-160);
        };
        const wwAlive = game => game.players.filter(p=>p.alive);
        const wwWin = game => {
          const alive=wwAlive(game),wolves=alive.filter(p=>p.role==="werewolf").length;
          if(wolves===0){game.phase="gameover";game.winner="villagers";wwPush(game,"system","Warga memenangkan permainan! Semua Werewolf telah ditemukan.");return true;}
          if(wolves>=alive.length-wolves){game.phase="gameover";game.winner="werewolves";wwPush(game,"system","Werewolf memenangkan permainan! Jumlah mereka telah menyamai atau melebihi warga.");return true;}
          return false;
        };
        // AI hanya menilai petunjuk yang memang boleh diketahuinya.
        // Jangan membaca p.role di fungsi pemeringkatan: peran hidup pemain lain rahasia.
        const wwRank = (bot,candidates,mode="suspect") => candidates.filter(p=>p.id!==bot.id).map(p=>{
          let score=Number(bot.memory?.suspicions?.[p.id]||0);
          if(bot.memory?.knownWolves?.includes(p.id))score+=1000;
          if(bot.memory?.knownSafe?.includes(p.id))score-=1000;
          if(mode==="guard"&&p.id===bot.memory?.lastGuardTarget)score-=100;
          return {p,score};
        }).sort((a,b)=>b.score-a.score);
        const wwPick = ranked => {if(!ranked.length)return null;const best=ranked[0].score;const tied=ranked.filter(x=>x.score===best);return tied[Math.floor(Math.random()*tied.length)]?.p||null;};
        const wwBotNight = game => {
          const alive=wwAlive(game);
          game.nightActions={};
          game.helpActions={};
          for(const bot of alive.filter(p=>p.isAI)){
            if(bot.role==="werewolf"&&!game.wolvesFasting){
              // Werewolf boleh mengenali dan menghindari rekan satu timnya sendiri.
              const wolfTeam=new Set([bot.id,...(bot.memory?.knownWolves||[])]);
              const ranked=wwRank(bot,alive.filter(p=>!wolfTeam.has(p.id)),"suspect");
              const target=wwPick(ranked);if(target)game.nightActions[bot.id]=target.id;
            } else if(bot.role==="bodyguard"){
              const guardPool=alive.filter(p=>p.id!==bot.id&&p.id!==game.lastGuardTarget);
              const ranked=wwRank(bot,guardPool,"guard"),target=wwPick(ranked);
              if(target)game.nightActions[bot.id]=target.id;
            } else if(bot.role==="seer"){
              const candidates=alive.filter(p=>p.id!==bot.id&&!bot.memory.inspected.includes(p.id));
              const ranked=wwRank(bot,candidates,"suspect");
              const target=wwPick(ranked);
              if(target){bot.memory.inspected.push(target.id);(target.role==="werewolf"?bot.memory.knownWolves:bot.memory.knownSafe).push(target.id);game.nightActions[bot.id]=target.id;}
            }
          }
        };
        const wwBotDiscussion = game => {
          const alive=wwAlive(game);
          for(const bot of alive.filter(p=>p.isAI)){
            const candidates=alive.filter(p=>p.id!==bot.id&&!(bot.role==="werewolf"&&bot.memory?.knownWolves?.includes(p.id)));
            const ranked=wwRank(bot,candidates,"suspect");
            const target=wwPick(ranked);
            if(bot.role==="seer"&&target&&bot.memory.knownWolves.includes(target.id)){
              wwPush(game,"chat",bot.name+": Aku punya hasil penerawangan. "+target.name+" adalah Werewolf.");
            }else if(bot.memory.personality==="agresif"&&target){
              wwPush(game,"chat",bot.name+": Aku ingin "+target.name+" menjelaskan sikapnya.");
            }else if(bot.memory.personality==="analitis"&&target){
              wwPush(game,"chat",bot.name+": Dari pola sejauh ini, aku mencurigai "+target.name+".");
            }else if(bot.memory.personality==="pendiam"&&target){
              wwPush(game,"chat",bot.name+": Menurutku kita perlu mendengar penjelasan "+target.name+" dulu.");
            }else if(bot.memory.personality==="diplomatis"){
              wwPush(game,"chat",bot.name+": Mari kita dengarkan pendapat semua pemain sebelum mengambil keputusan.");
            }
          }
        };
        const wwBotVote = game => {
          const alive=wwAlive(game);
          for(const bot of alive.filter(p=>p.isAI)){
            const candidates=alive.filter(p=>p.id!==bot.id&&!(bot.role==="werewolf"&&bot.memory?.knownWolves?.includes(p.id)));
            const ranked=wwRank(bot,candidates,"suspect");
            const target=wwPick(ranked);
            if(target)game.votes[bot.id]=target.id;
          }
        };
        const wwResolveNight = game => {
          const alive=wwAlive(game),wolves=alive.filter(p=>p.role==="werewolf");
          let victimId=null;const wasFasting=game.wolvesFasting===true;
          if(wasFasting){game.wolvesFasting=false;wwPush(game,"system","Werewolf masih terkena racun. Malam ini tidak ada serangan.");}
          else{
            const counts={};
            wolves.forEach(w=>{const id=game.nightActions[w.id];if(id&&alive.some(p=>p.id===id))counts[id]=(counts[id]||0)+1;});
            const ranked=Object.entries(counts).sort((a,b)=>b[1]-a[1]);
            victimId=ranked[0]?.[0]||null;
          }
          const guard=alive.find(p=>p.role==="bodyguard"),guardTarget=guard?game.nightActions[guard.id]:null;
          if(guardTarget)game.lastGuardTarget=guardTarget;
          if(victimId&&victimId===guardTarget){
            game.lastGuardTarget=guardTarget;
            wwPush(game,"system","🛡️ Bodyguard berhasil melindungi target serangan. Tidak ada korban malam ini.");
          }else if(victimId){
            const victim=game.players.find(p=>p.id===victimId);
            if(victim){
              victim.alive=false;
              wwPush(game,"system","🌅 Fajar tiba. "+victim.name+" ditemukan gugur. Perannya: "+victim.role+".");
              if(victim.role==="diseased"){game.wolvesFasting=true;wwPush(game,"system","Werewolf terkena racun dan tidak dapat menyerang pada malam berikutnya.");}
              if(victim.role==="hunter"){
                const targets=wwAlive(game).filter(p=>p.id!==victim.id);
                const target=targets.sort((a,b)=>Number(victim.memory?.suspicions?.[b.id]||0)-Number(victim.memory?.suspicions?.[a.id]||0))[0];
                if(target){target.alive=false;wwPush(game,"system","🏹 Hunter membalas sebelum gugur dan menembak "+target.name+". Perannya: "+target.role+".");}
              }
            }
          }else if(!wasFasting)wwPush(game,"system","Malam berlalu tanpa korban.");
          for(const seer of wwAlive(game).filter(p=>p.role==="seer")){
            const targetId=game.nightActions[seer.id],target=game.players.find(p=>p.id===targetId);
            if(target&&!seer.isAI){
              seer.memory.inspected.push(target.id);
              (target.role==="werewolf"?seer.memory.knownWolves:seer.memory.knownSafe).push(target.id);
              game.privateNotes=game.privateNotes||{};
              game.privateNotes[seer.id]=game.privateNotes[seer.id]||[];
              game.privateNotes[seer.id].push("Hasil penerawangan: "+target.name+" adalah "+(target.role==="werewolf"?"Werewolf":"bukan Werewolf")+".");
              wwPush(game,"private","🔮 Hasil penerawangan: "+target.name+" adalah "+(target.role==="werewolf"?"Werewolf":"bukan Werewolf")+".",{privatePlayerId:seer.id});
            }
          }
          if(wwWin(game))return;
          game.phase="day";game.votes={};game.deadline=Date.now()+30000;
          wwPush(game,"system","☀️ Sesi diskusi dimulai. Pemain dan bot memiliki waktu 30 detik untuk berdiskusi.");
          wwBotDiscussion(game);
        };
        const wwResolveDay = game => {
          const tally={};
          for(const [voter,target] of Object.entries(game.votes)){
            if(wwAlive(game).some(p=>p.id===voter)&&wwAlive(game).some(p=>p.id===target))tally[target]=(tally[target]||0)+1;
          }
          const sorted=Object.entries(tally).sort((a,b)=>b[1]-a[1]);
          if(sorted.length&&(!sorted[1]||sorted[0][1]>sorted[1][1])){
            const executed=game.players.find(p=>p.id===sorted[0][0]);
            if(executed){
              const voteSnapshot={...game.votes};
              for(const bot of wwAlive(game).filter(p=>p.isAI)){
                for(const [voterId,targetId] of Object.entries(voteSnapshot)){
                  if(voterId===bot.id)continue;
                  const voter=game.players.find(p=>p.id===voterId);
                  if(!voter)continue;
                  const delta=targetId===executed.id?(executed.role==="werewolf"?-3:2):0;
                  if(delta)bot.memory.suspicions[voterId]=Number(bot.memory.suspicions[voterId]||0)+delta;
                }
              }
              executed.alive=false;
              wwPush(game,"system","⚖️ "+executed.name+" mendapat suara terbanyak dan dieksekusi. Perannya: "+executed.role+".");
              if(executed.role==="hunter"){
                const targets=wwAlive(game).filter(p=>p.id!==executed.id);
                const target=targets.sort((a,b)=>Number(executed.memory?.suspicions?.[b.id]||0)-Number(executed.memory?.suspicions?.[a.id]||0))[0];
                if(target){target.alive=false;wwPush(game,"system","🏹 Hunter membalas dan menembak "+target.name+". Perannya: "+target.role+".");}
              }
            }
          }else wwPush(game,"system","⚖️ Voting seri atau tidak ada suara. Tidak ada pemain yang dieksekusi.");
          if(wwWin(game))return;
          game.round++;game.phase="night";game.votes={};game.deadline=Date.now()+30000;
          wwPush(game,"system","🌙 Malam "+game.round+" dimulai. Waktu aksi malam 30 detik.");
          wwBotNight(game);
        };
        const wwAdvance = game => {
          if(game.phase==="gameover")return false;
          const before=game.phase+":"+game.round+":"+game.eventSeq;
          const alive=wwAlive(game),humans=alive.filter(p=>!p.isAI);
          if(game.phase==="night"){
            if(Date.now()>=Number(game.deadline||0))wwResolveNight(game);
          }else if(game.phase==="day"){
            if(Date.now()>=Number(game.deadline||0)){
              if(game.round===1&&!game.firstDayComplete){
                game.firstDayComplete=true;game.phase="night";game.votes={};game.nightActions={};game.helpActions={};game.deadline=Date.now()+30000;
                wwPush(game,"system","🌙 Malam pertama dimulai. Waktu aksi malam 30 detik.");
                wwBotNight(game);
              }else{
                game.phase="vote_intro";game.deadline=Date.now()+2000;
                wwPush(game,"system","🗳️ Diskusi selesai. Bersiap untuk voting!");
              }
            }
          }else if(game.phase==="vote_intro"){
            if(Date.now()>=Number(game.deadline||0)){
              game.phase="voting";game.votes={};game.deadline=Date.now()+15000;
              wwPush(game,"system","🗳️ WAKTUNYA VOTING! Pilih satu pemain dalam 15 detik.");
              wwBotVote(game);
            }
          }else if(game.phase==="voting"){
            if(Date.now()>=Number(game.deadline||0))wwResolveDay(game);
          }
          return before!==game.phase+":"+game.round+":"+game.eventSeq;
        };
        const wwSave = async (game,originalJson) => {
          game.updatedAt=new Date().toISOString();
          const result=await env.DB.prepare("UPDATE werewolf_game_state SET state_json=?,updated_at=? WHERE id=1 AND state_json=?").bind(JSON.stringify(game),game.updatedAt,originalJson).run();
          return Number(result?.meta?.changes||0)>0;
        };
        if(pathname==="/werewolf/tick"&&request.method==="POST"){
          const internalSecret=env.UPLOAD_KEY||env.AUTH_SECRET;
          if(!internalSecret||token!==internalSecret)return response({error:"Akses internal ditolak."},401,origin);
          const row=await env.DB.prepare("SELECT state_json FROM werewolf_game_state WHERE id=1").first();
          if(!row)return response({success:true,advanced:false},200,origin);
          const game=JSON.parse(row.state_json),changed=wwAdvance(game);
          if(changed&&!await wwSave(game,row.state_json))return response({error:"Tick bersamaan, coba pada jadwal berikutnya."},409,origin);
          return response({success:true,advanced:changed,phase:game.phase,round:game.round},200,origin);
        }
        if (pathname === "/werewolf/start" && request.method === "POST") {
          if(!token)return response({error:"Sesi pemain tidak ditemukan."},401,origin);
          const host=await env.DB.prepare("SELECT id FROM werewolf_lobby_players WHERE session_token=? AND id=(SELECT host_player_id FROM werewolf_lobby_meta WHERE id=1)").bind(token).first();
          if(!host)return response({error:"Hanya Host yang dapat memulai permainan."},403,origin);
          const meta=await env.DB.prepare("SELECT game_status FROM werewolf_lobby_meta WHERE id=1").first();
          if(meta?.game_status==="active")return response({error:"Permainan sudah berlangsung."},409,origin);
          const humansQ=await env.DB.prepare("SELECT id,nickname,avatar,is_ready FROM werewolf_lobby_players WHERE last_seen>=? ORDER BY joined_at,id").bind(activeSince).all();
          const humans=humansQ.results||[],settings=await env.DB.prepare("SELECT capacity,bot_count FROM werewolf_lobby_settings WHERE id=1").first();
          const botsN=Math.max(0,Math.min(Number(settings?.capacity||12)-humans.length,Number(settings?.bot_count||0)));
          if(humans.length+botsN<5)return response({error:"Minimal 5 pemain termasuk bot."},400,origin);
          if(!humans.length||humans.some(p=>Number(p.is_ready)!==1))return response({error:"Semua pemain manusia harus menekan tombol siap."},409,origin);
          const botNames=["Luna","Raven","Shadow","Mika","Orion","Nova","Echo","Kuro","Sora","Vega","Astra"],botAvatars=["🤖","🦊","🐱","🦉","🐼","🐸","🐵","🐺","🦝","🐯","🐰"];
          const roster=humans.map(p=>({id:p.id,name:p.nickname,avatar:p.avatar,isAI:false,alive:true,role:"",memory:{knownWolves:[],knownSafe:[],inspected:[],suspicions:{},personality:"analitis",lastGuardTarget:null}}));
          for(let i=0;i<botsN;i++)roster.push({id:"ai_"+(i+1),name:botNames[i%botNames.length],avatar:botAvatars[i%botAvatars.length],isAI:true,alive:true,role:"",memory:{knownWolves:[],knownSafe:[],inspected:[],suspicions:{},personality:["agresif","pendiam","analitis","licik","diplomatis"][i%5],lastGuardTarget:null}});
          const n=roster.length;
          const composition=n<=6?{werewolf:1,seer:1,bodyguard:1,diseased:1,villager:n-4}:{werewolf:2,seer:1,bodyguard:1,diseased:1,hunter:1,villager:n-6};
          const deck=[];for(const [role,count] of Object.entries(composition))for(let i=0;i<count;i++)deck.push(role);
          for(let i=deck.length-1;i>0;i--){const j=crypto.getRandomValues(new Uint32Array(1))[0]%(i+1);[deck[i],deck[j]]=[deck[j],deck[i]];}
          roster.forEach((p,i)=>p.role=deck[i]||"villager");
          // Hanya bot Werewolf yang diberi daftar rekan satu tim; bot lain tidak menerima peran rahasia pemain.
          for(const bot of roster.filter(p=>p.isAI&&p.role==="werewolf")){
            bot.memory.knownWolves=roster.filter(p=>p.role==="werewolf"&&p.id!==bot.id).map(p=>p.id);
          }
          const game={id:crypto.randomUUID(),phase:"day",round:1,firstDayComplete:false,startedAt:now,updatedAt:now,deadline:Date.now()+30000,players:roster,events:[],privateNotes:{},votes:{},nightActions:{},helpActions:{},lastGuardTarget:null,wolvesFasting:false,winner:null,eventSeq:0};
          wwPush(game,"system","☀️ Hari pertama dimulai! Diskusikan dan kenali pemain lain selama 30 detik. Hari pertama tidak ada voting.");
          wwBotDiscussion(game);
          const started=await env.DB.batch([
            env.DB.prepare("INSERT INTO werewolf_game_state(id,state_json,updated_at) SELECT 1,?,? WHERE EXISTS(SELECT 1 FROM werewolf_lobby_meta WHERE id=1 AND game_status='waiting') ON CONFLICT(id) DO UPDATE SET state_json=excluded.state_json,updated_at=excluded.updated_at").bind(JSON.stringify(game),now),
            env.DB.prepare("UPDATE werewolf_lobby_meta SET game_status='active',started_at=? WHERE id=1 AND game_status='waiting'").bind(now)
          ]);
          if(Number(started?.[0]?.meta?.changes||0)===0)return response({error:"Permainan sudah dimulai oleh Host."},409,origin);
          return response({success:true,gameId:game.id,phase:game.phase},200,origin);
        }
        if (pathname === "/werewolf/game" && request.method === "GET") {
          if(!token)return response({error:"Sesi pemain tidak ditemukan."},401,origin);
          const me=await env.DB.prepare("SELECT id FROM werewolf_lobby_players WHERE session_token=?").bind(token).first();
          if(!me)return response({error:"Sesi pemain tidak ditemukan."},401,origin);
          await env.DB.prepare("UPDATE werewolf_lobby_players SET last_seen=? WHERE id=?").bind(now,me.id).run();
          const row=await env.DB.prepare("SELECT state_json FROM werewolf_game_state WHERE id=1").first();
          if(!row)return response({error:"Permainan belum dimulai."},404,origin);
          const originalJson=row.state_json,game=JSON.parse(originalJson),self=game.players.find(p=>p.id===me.id);
          if(!self)return response({error:"Kamu tidak terdaftar dalam permainan ini."},403,origin);
          const changed=wwAdvance(game);
          if(changed&&!await wwSave(game,originalJson))return response({error:"Permainan sedang diperbarui pemain lain. Muat ulang sebentar lagi."},409,origin);
          const wolves=self.role==="werewolf"?game.players.filter(p=>p.role==="werewolf").map(p=>p.id):[];
          const players=game.players.map(p=>({id:p.id,name:p.name,avatar:p.avatar,isAI:p.isAI,alive:p.alive,role:(!p.alive||game.phase==="gameover"||wolves.includes(p.id))?p.role:null,isSelf:p.id===self.id}));
          const events=game.events.filter(ev=>(!ev.privateTo&&!ev.privatePlayerId)||(ev.privateTo==="werewolf"&&self.role==="werewolf")||ev.privatePlayerId===self.id).slice(-80);
          const lobbyMeta=await env.DB.prepare("SELECT host_player_id FROM werewolf_lobby_meta WHERE id=1").first();
          return response({success:true,game:{id:game.id,phase:game.phase,round:game.round,deadline:game.deadline,winner:game.winner,isHost:lobbyMeta?.host_player_id===self.id,wolvesFasting:game.wolvesFasting===true,players,events,votes:game.votes,self:{id:self.id,role:self.role,alive:self.alive,memory:self.role==="seer"?{knownWolves:self.memory.knownWolves,knownSafe:self.memory.knownSafe}:{}},privateNotes:(game.privateNotes?.[self.id]||[]),nightActions:{self:game.nightActions[self.id]||null},helpAction:game.helpActions?.[self.id]||null,lastGuardTarget:game.lastGuardTarget}},200,origin);
        }
        if (pathname === "/werewolf/action" && request.method === "POST") {
          if(!token)return response({error:"Sesi pemain tidak ditemukan."},401,origin);
          const me=await env.DB.prepare("SELECT id FROM werewolf_lobby_players WHERE session_token=?").bind(token).first();
          if(!me)return response({error:"Sesi pemain tidak ditemukan."},401,origin);
          await env.DB.prepare("UPDATE werewolf_lobby_players SET last_seen=? WHERE id=?").bind(now,me.id).run();
          const row=await env.DB.prepare("SELECT state_json FROM werewolf_game_state WHERE id=1").first();
          if(!row)return response({error:"Permainan belum dimulai."},404,origin);
          const originalJson=row.state_json,game=JSON.parse(originalJson),self=game.players.find(p=>p.id===me.id);
          if(!self||!self.alive)return response({error:"Kamu sudah gugur atau tidak berada dalam permainan."},403,origin);
          if(wwAdvance(game)){
            if(!await wwSave(game,originalJson))return response({error:"Fase sedang diperbarui. Coba lagi."},409,origin);
            return response({error:"Waktu fase sebelumnya telah habis. Pilihan tidak diterima."},409,origin);
          }
          const body=await request.json().catch(()=>({})),type=String(body.type||""),targetId=String(body.targetId||"");
          const target=game.players.find(p=>p.id===targetId&&p.alive);
          if(type==="chat"){
            const message=String(body.message||"").trim().replace(/[<>]/g,"").slice(0,180);
            if(!message)return response({error:"Pesan tidak boleh kosong."},400,origin);
            if(game.phase==="day"&&self.alive)wwPush(game,"chat",self.name+": "+message);
            else if(game.phase==="night"&&self.alive&&self.role==="werewolf")wwPush(game,"chat",self.name+": "+message,{privateTo:"werewolf"});
            else return response({error:"Kamu belum dapat berbicara pada fase ini."},409,origin);
          }else if(type==="night"){
            if(game.phase!=="night"||!["werewolf","seer","bodyguard"].includes(self.role)||!target||target.id===self.id)return response({error:"Aksi malam tidak valid."},400,origin);
            if(self.role==="werewolf"&&target.role==="werewolf")return response({error:"Werewolf tidak boleh menyerang rekannya."},400,origin);
            if(self.role==="seer"&&self.memory.inspected.includes(target.id))return response({error:"Pemain ini sudah pernah kamu terawang."},400,origin);
            if(self.role==="bodyguard"&&target.id===game.lastGuardTarget)return response({error:"Kamu tidak boleh melindungi target yang sama dua malam berturut-turut."},400,origin);
            game.nightActions[self.id]=target.id;
            if(self.role==="bodyguard")self.memory.lastGuardTarget=target.id;
            wwPush(game,"action",self.name+" telah menentukan aksi malam.",{privatePlayerId:self.id});
          }else if(type==="help"){
            if(game.phase!=="night"||self.role!=="villager"||!target||target.id===self.id)return response({error:"Bantuan malam hanya dapat dilakukan warga hidup kepada satu pemain lain yang masih hidup."},400,origin);
            game.helpActions=game.helpActions||{};
            if(game.helpActions[self.id])return response({error:"Kamu sudah membantu satu pemain malam ini."},409,origin);
            const tasks=["mengantarkan persediaan makanan","membawakan kayu bakar","menyalakan lentera di rumahnya","membantu merapikan pagar rumahnya"];
            const task=String(body.task||"");
            if(!tasks.includes(task))return response({error:"Tugas bantuan tidak valid."},400,origin);
            game.helpActions[self.id]={targetId:target.id,task};
            game.privateNotes=game.privateNotes||{};
            game.privateNotes[target.id]=game.privateNotes[target.id]||[];
            game.privateNotes[target.id].push("🤝 Seseorang diam-diam membantumu: "+task+". Identitasnya dirahasiakan.");
          }else if(type==="vote"){
            if(game.phase!=="voting"||!self.alive||!target||!target.alive||target.id===self.id)return response({error:"Voting hanya tersedia selama sesi voting dan harus memilih pemain lain yang masih hidup."},400,origin);
            game.votes[self.id]=target.id;
            wwPush(game,"vote",self.name+" telah memberikan suara.");
          }else return response({error:"Jenis aksi tidak dikenal."},400,origin);
          wwAdvance(game);
          if(!await wwSave(game,originalJson))return response({error:"Aksi bersamaan sedang diproses. Silakan kirim ulang."},409,origin);
          return response({success:true},200,origin);
        }
        if (pathname === "/werewolf/ready" && request.method === "POST") {
          if (!token) return response({error:"Sesi pemain tidak ditemukan."},401,origin);
          const player = await env.DB.prepare("SELECT id FROM werewolf_lobby_players WHERE session_token=? AND last_seen>=?").bind(token,activeSince).first();
          if(player) await env.DB.prepare("UPDATE werewolf_lobby_players SET last_seen=? WHERE id=?").bind(now,player.id).run();
          if (!player) return response({error:"Pemain tidak ditemukan di lobby."},401,origin);
          const meta = await env.DB.prepare("SELECT game_status FROM werewolf_lobby_meta WHERE id=1").first();
          if (meta?.game_status === "active") return response({error:"Permainan sudah dimulai."},409,origin);
          const body = await request.json().catch(() => ({}));
          const ready = body.ready === true ? 1 : 0;
          await env.DB.prepare("UPDATE werewolf_lobby_players SET is_ready=? WHERE id=?").bind(ready,player.id).run();
          const counts = await env.DB.prepare("SELECT COUNT(*) AS total, SUM(is_ready) AS ready FROM werewolf_lobby_players WHERE last_seen>=?").bind(activeSince).first();
          const settings = await env.DB.prepare("SELECT capacity,bot_count AS botCount FROM werewolf_lobby_settings WHERE id=1").first();
          const humans = Number(counts?.total||0), readyCount = Number(counts?.ready||0);
          const bots = Math.max(0,Math.min(Number(settings?.capacity||12)-humans,Number(settings?.botCount||0)));
          const total = humans + bots;
          // Semua pemain siap hanya membuka tombol Mulai milik Host.
          // Status aktif baru ditetapkan oleh endpoint /werewolf/start.
          const state = await makeState(true,token);
          return response({...state,readyCount,totalPlayers:total,humanPlayers:humans,botPlayers:bots},200,origin);
        }
        if (pathname === "/werewolf/lobby" && request.method === "GET") {
          if (!token) return response({error:"Sesi pemain tidak ditemukan."},401,origin);
          const player = await env.DB.prepare("SELECT id FROM werewolf_lobby_players WHERE session_token=?").bind(token).first();
          if (!player) return response({error:"Sesi pemain sudah berakhir. Silakan masuk kembali."},401,origin);
          await env.DB.prepare("UPDATE werewolf_lobby_players SET last_seen=? WHERE id=?").bind(now,player.id).run();
          const state = await makeState(true,token);
          return response(state,200,origin);
        }
        if (pathname === "/werewolf/leave" && request.method === "POST") {
          if (token) await env.DB.prepare("DELETE FROM werewolf_lobby_players WHERE session_token=?").bind(token).run();
          const remaining = await env.DB.prepare("SELECT COUNT(*) AS total FROM werewolf_lobby_players WHERE last_seen>=?").bind(activeSince).first();
          const currentMeta = await env.DB.prepare("SELECT game_status FROM werewolf_lobby_meta WHERE id=1").first();
          if (Number(remaining?.total||0) === 0) {
            await env.DB.batch([
              env.DB.prepare("DELETE FROM werewolf_game_state WHERE id=1"),
              env.DB.prepare("UPDATE werewolf_lobby_meta SET game_status='waiting',started_at=NULL,host_player_id=NULL WHERE id=1"),
              env.DB.prepare("UPDATE werewolf_lobby_settings SET bot_count=0 WHERE id=1")
            ]);
          } else if (currentMeta?.game_status !== "active") {
            await env.DB.prepare("UPDATE werewolf_lobby_players SET is_ready=0").run();
          }
          const hostFreshness=new Date(Date.now()-45000).toISOString();
        await env.DB.prepare("UPDATE werewolf_lobby_meta SET host_player_id=(SELECT id FROM werewolf_lobby_players WHERE last_seen>=? ORDER BY joined_at,id LIMIT 1) WHERE id=1 AND (host_player_id IS NULL OR NOT EXISTS (SELECT 1 FROM werewolf_lobby_players WHERE id=host_player_id AND last_seen>=?))").bind(hostFreshness,hostFreshness).run();
          await env.DB.prepare("UPDATE werewolf_lobby_players SET role=CASE WHEN id=(SELECT host_player_id FROM werewolf_lobby_meta WHERE id=1) THEN 'host' ELSE 'player' END").run();
          return response({success:true},200,origin);
        }
        if (pathname === "/werewolf/chat" && request.method === "POST") {
          const player = token ? await env.DB.prepare("SELECT nickname FROM werewolf_lobby_players WHERE session_token=?").bind(token).first() : null;
          if (!player) return response({error:"Masuk ke room sebelum mengirim pesan."},401,origin);
          const body = await request.json().catch(() => ({}));
          const message = String(body.message || "").trim().replace(/[<>]/g,"").slice(0,180);
          if (!message) return response({error:"Pesan tidak boleh kosong."},400,origin);
          await env.DB.prepare("INSERT INTO werewolf_lobby_chat(nickname,message,created_at) VALUES(?,?,?)").bind(player.nickname,message,now).run();
          await env.DB.prepare("DELETE FROM werewolf_lobby_chat WHERE id NOT IN (SELECT id FROM werewolf_lobby_chat ORDER BY id DESC LIMIT 40)").run();
          return response({success:true},201,origin);
        }
        return response({error:"Endpoint Werewolf tidak ditemukan."},404,origin);
      } catch (error) {
        console.error("Werewolf lobby error:",error);
        return response({error:"Global Lobby gagal diproses: "+String(error.message||error)},500,origin);
      }
    }

    // VEXEL QUIZ Durable Object WebSocket endpoint (one object per numeric room code).
    if (pathname === "/quiz/connect" && request.method === "GET") {
      const code = String(new URL(request.url).searchParams.get("code") || "").replace(/[^0-9]/g, "").slice(0, 6);
      if (!/^\\d{6}$/.test(code)) return response({ error: "Kode room tidak valid." }, 400, origin);
      if (!env.QUIZ_ROOM) return response({ error: "Durable Object QUIZ_ROOM belum terpasang." }, 503, origin);
      const id = env.QUIZ_ROOM.idFromName(code);
      return env.QUIZ_ROOM.get(id).fetch("https://quiz-room/connect", request);
    }

    // Fast path: shared bank reads bypass per-request schema migrations and room cleanup.
    if (pathname === "/quiz/bank" && request.method === "GET") {
      if (!env.DB) return response({error:"Database bank soal belum tersedia."},503,origin);
      try {
        // Pastikan kolom metadata tersedia pada database lama sebelum jalur cepat membaca bank.
        try { await env.DB.prepare("ALTER TABLE quiz_question_bank ADD COLUMN class_level TEXT").run(); } catch (_) {}
        try { await env.DB.prepare("ALTER TABLE quiz_question_bank ADD COLUMN subject TEXT").run(); } catch (_) {}
        const params=new URL(request.url).searchParams;
        const id=String(params.get("id")||"").slice(0,80);
        if(id){
          const row=await env.DB.prepare("SELECT id,title,questions_json AS questions,author,class_level AS classLevel,subject,created_at AS createdAt FROM quiz_question_bank WHERE id=?").bind(id).first();
          if(!row)return response({error:"Paket soal tidak ditemukan."},404,origin);
          return response({success:true,pack:{...row,questions:JSON.parse(row.questions)}},200,origin);
        }
        const paged=params.has("limit"),limit=paged?Math.max(1,Math.min(5,Number(params.get("limit"))||5)):100,offset=paged?Math.max(0,Number(params.get("offset"))||0):0;
        const totalRow=paged?await env.DB.prepare("SELECT COUNT(*) AS total FROM quiz_question_bank").first():null;
        const rows=await env.DB.prepare("SELECT id,title,author,class_level AS classLevel,subject,created_at AS createdAt FROM quiz_question_bank ORDER BY updated_at DESC LIMIT ? OFFSET ?").bind(limit,offset).all();
        return response({success:true,packs:rows.results||[],...(paged?{total:Number(totalRow?.total||0),limit,offset}: {})},200,origin);
      } catch(error) { return response({error:"Bank Soal gagal dimuat: "+(error.message||"Kesalahan database.")},500,origin); }
    }

    // VEXEL QUIZ LOBBY API — D1 persistence + Durable Objects live notifications.
    if (pathname.startsWith("/quiz/")) {
      if (!env.DB) return response({error:"Database lobby belum tersedia pada Worker."},503,origin);
      try {

        await env.DB.prepare("CREATE TABLE IF NOT EXISTS quiz_question_bank (id TEXT PRIMARY KEY, title TEXT NOT NULL, questions_json TEXT NOT NULL, author TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)").run();
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS quiz_sound_settings (owner_sub TEXT PRIMARY KEY, correct_audio TEXT, wrong_audio TEXT, correct_name TEXT, wrong_name TEXT, updated_at TEXT NOT NULL)").run();
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS quiz_rooms (code TEXT PRIMARY KEY, room_name TEXT NOT NULL, host_name TEXT NOT NULL, host_token TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'waiting', created_at TEXT NOT NULL, updated_at TEXT NOT NULL, expires_at TEXT NOT NULL, pack_id TEXT, class_level TEXT, subject TEXT, duration_minutes INTEGER, owner_sub TEXT, share_token TEXT)").run();
        try { await env.DB.prepare("ALTER TABLE quiz_rooms ADD COLUMN share_token TEXT").run(); } catch (_) {}
        try { await env.DB.prepare("ALTER TABLE quiz_rooms ADD COLUMN selected_questions_json TEXT").run(); } catch (_) {}
        await env.DB.prepare("CREATE UNIQUE INDEX IF NOT EXISTS idx_quiz_rooms_share_token ON quiz_rooms(share_token) WHERE share_token IS NOT NULL").run();
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS quiz_room_players (id TEXT PRIMARY KEY, room_code TEXT NOT NULL, player_name TEXT NOT NULL, role TEXT NOT NULL, session_token TEXT NOT NULL UNIQUE, joined_at TEXT NOT NULL, last_seen TEXT NOT NULL)").run();
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS quiz_attack_choices (room_code TEXT NOT NULL, player_id TEXT NOT NULL, milestone INTEGER NOT NULL, power_type TEXT NOT NULL, target_id TEXT, created_at TEXT NOT NULL, PRIMARY KEY(room_code,player_id,milestone))").run();
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS quiz_attack_state (room_code TEXT NOT NULL, player_id TEXT NOT NULL, shields INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(room_code,player_id))").run();
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS quiz_attack_events (id TEXT PRIMARY KEY, room_code TEXT NOT NULL, actor_id TEXT NOT NULL, target_id TEXT NOT NULL, milestone INTEGER NOT NULL, event_type TEXT NOT NULL, created_at TEXT NOT NULL)").run();
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS quiz_attack_asset_ready (room_code TEXT NOT NULL, player_id TEXT NOT NULL, asset_version TEXT NOT NULL, ready_at TEXT NOT NULL, PRIMARY KEY(room_code,player_id))").run();
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS quiz_attack_health (room_code TEXT NOT NULL, player_id TEXT NOT NULL, hp INTEGER NOT NULL DEFAULT 500, ko_until TEXT, PRIMARY KEY(room_code,player_id))").run();
        await env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_quiz_players_room ON quiz_room_players(room_code,joined_at)").run();
        try { await env.DB.prepare("ALTER TABLE quiz_room_players ADD COLUMN answers_json TEXT").run(); } catch (_) {}
        try { await env.DB.prepare("ALTER TABLE quiz_room_players ADD COLUMN score INTEGER").run(); } catch (_) {}
        try { await env.DB.prepare("ALTER TABLE quiz_room_players ADD COLUMN submitted_at TEXT").run(); } catch (_) {}
        await env.DB.prepare("DELETE FROM quiz_room_players WHERE room_code IN (SELECT code FROM quiz_rooms WHERE expires_at < ?)").bind(new Date().toISOString()).run();
        await env.DB.prepare("DELETE FROM quiz_rooms WHERE expires_at < ?").bind(new Date().toISOString()).run();


        // Kolom metadata paket ditambahkan secara aman untuk database lama.
        try { await env.DB.prepare("ALTER TABLE quiz_question_bank ADD COLUMN class_level TEXT").run(); } catch (_) {}
        try { await env.DB.prepare("ALTER TABLE quiz_question_bank ADD COLUMN subject TEXT").run(); } catch (_) {}
        try { await env.DB.prepare("ALTER TABLE quiz_rooms ADD COLUMN pack_id TEXT").run(); } catch (_) {}
        try { await env.DB.prepare("ALTER TABLE quiz_rooms ADD COLUMN class_level TEXT").run(); } catch (_) {}
        try { await env.DB.prepare("ALTER TABLE quiz_rooms ADD COLUMN subject TEXT").run(); } catch (_) {}
        try { await env.DB.prepare("ALTER TABLE quiz_rooms ADD COLUMN duration_minutes INTEGER").run(); } catch (_) {}
        try { await env.DB.prepare("ALTER TABLE quiz_rooms ADD COLUMN owner_sub TEXT").run(); } catch (_) {}
        try { await env.DB.prepare("ALTER TABLE quiz_rooms ADD COLUMN start_at TEXT").run(); } catch (_) {}
        try { await env.DB.prepare("ALTER TABLE quiz_rooms ADD COLUMN class_id TEXT").run(); } catch (_) {}
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS quiz_assignments (id TEXT PRIMARY KEY, title TEXT NOT NULL, pack_title TEXT NOT NULL, questions_json TEXT NOT NULL, class_level TEXT NOT NULL, subject TEXT NOT NULL, duration_minutes INTEGER NOT NULL, start_at TEXT NOT NULL, due_at TEXT, owner_key TEXT NOT NULL, created_at TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'published')").run();
        try { await env.DB.prepare("ALTER TABLE quiz_assignments ADD COLUMN creator_nickname TEXT").run(); } catch (_) {}
        try { await env.DB.prepare("ALTER TABLE quiz_assignments ADD COLUMN class_id TEXT").run(); } catch (_) {}
        try { await env.DB.prepare("ALTER TABLE quiz_assignments ADD COLUMN owner_sub TEXT").run(); } catch (_) {}
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS quiz_classes (id TEXT PRIMARY KEY, name TEXT NOT NULL, class_level TEXT NOT NULL, join_code TEXT NOT NULL UNIQUE, owner_sub TEXT NOT NULL, owner_nickname TEXT NOT NULL, created_at TEXT NOT NULL)").run();
        try { await env.DB.prepare("ALTER TABLE quiz_classes ADD COLUMN invite_token TEXT").run(); } catch (_) {}
        try { await env.DB.prepare("ALTER TABLE quiz_classes ADD COLUMN invite_enabled INTEGER NOT NULL DEFAULT 1").run(); } catch (_) {}
        try { await env.DB.prepare("ALTER TABLE quiz_classes ADD COLUMN password_hash TEXT").run(); } catch (_) {}
        try { await env.DB.prepare("ALTER TABLE quiz_classes ADD COLUMN password_encrypted TEXT").run(); } catch (_) {}
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS quiz_class_members (id TEXT PRIMARY KEY, class_id TEXT NOT NULL, student_sub TEXT NOT NULL, student_nickname TEXT NOT NULL, joined_at TEXT NOT NULL, UNIQUE(class_id,student_sub))").run();
        await env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_quiz_classes_owner ON quiz_classes(owner_sub,created_at)").run();
        await env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_quiz_class_members_student ON quiz_class_members(student_sub)").run();
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS quiz_assignment_attempts (id TEXT PRIMARY KEY, assignment_id TEXT NOT NULL, student_name TEXT NOT NULL, started_at TEXT NOT NULL, ends_at TEXT NOT NULL, submitted_at TEXT, answers_json TEXT, score INTEGER, status TEXT NOT NULL DEFAULT 'in_progress')").run();
        await env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_assignment_attempts ON quiz_assignment_attempts(assignment_id,started_at)").run();
        try { await env.DB.prepare("ALTER TABLE quiz_rooms ADD COLUMN started_at TEXT").run(); } catch (_) {}
        try { await env.DB.prepare("ALTER TABLE quiz_rooms ADD COLUMN ends_at TEXT").run(); } catch (_) {}
        try { await env.DB.prepare("ALTER TABLE quiz_rooms ADD COLUMN game_mode TEXT NOT NULL DEFAULT 'competition'").run(); } catch (_) {}
        try { await env.DB.prepare("ALTER TABLE quiz_rooms ADD COLUMN question_index INTEGER NOT NULL DEFAULT 0").run(); } catch (_) {}
        try { await env.DB.prepare("ALTER TABLE quiz_rooms ADD COLUMN question_started_at TEXT").run(); } catch (_) {}
        try { await env.DB.prepare("ALTER TABLE quiz_rooms ADD COLUMN question_ends_at TEXT").run(); } catch (_) {}
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS quiz_room_settings (room_code TEXT PRIMARY KEY, question_order TEXT NOT NULL DEFAULT 'ordered', allow_late_join INTEGER NOT NULL DEFAULT 1)").run();
        try { await env.DB.prepare("ALTER TABLE quiz_room_settings ADD COLUMN allow_late_join INTEGER NOT NULL DEFAULT 1").run(); } catch (_) {}
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS quiz_question_answers (id TEXT PRIMARY KEY,room_code TEXT NOT NULL,player_id TEXT NOT NULL,question_index INTEGER NOT NULL,selected_option INTEGER NOT NULL,is_correct INTEGER NOT NULL,submitted_at TEXT NOT NULL,UNIQUE(room_code,player_id,question_index))").run();
        await env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_quiz_answers_room_question ON quiz_question_answers(room_code,question_index)").run();

        const hashClassPassword=async value=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(String(value))))).map(b=>b.toString(16).padStart(2,"0")).join("");
        const classPasswordKey=async()=>crypto.subtle.importKey("raw",await crypto.subtle.digest("SHA-256",new TextEncoder().encode(String(env.AUTH_SECRET||""))),"AES-GCM",false,["encrypt","decrypt"]);
        const encryptClassPassword=async value=>{const iv=crypto.getRandomValues(new Uint8Array(12)),key=await classPasswordKey(),data=await crypto.subtle.encrypt({name:"AES-GCM",iv},key,new TextEncoder().encode(String(value)));return btoa(String.fromCharCode(...iv,...new Uint8Array(data)))};
        const decryptClassPassword=async value=>{if(!value)return "";try{const raw=Uint8Array.from(atob(value),c=>c.charCodeAt(0)),iv=raw.slice(0,12),data=raw.slice(12),key=await classPasswordKey(),plain=await crypto.subtle.decrypt({name:"AES-GCM",iv},key,data);return new TextDecoder().decode(plain)}catch(_){return ""}};
        if (pathname === "/quiz/classes/invite" && request.method === "GET") {
          const token=String(new URL(request.url).searchParams.get("token")||"").trim().slice(0,100);
          if(!/^[A-Za-z0-9_-]{24,100}$/.test(token))return response({error:"Tautan undangan tidak valid."},400,origin);
          const klass=await env.DB.prepare("SELECT id,name,class_level AS classLevel,owner_nickname AS teacherName,invite_enabled AS inviteEnabled FROM quiz_classes WHERE invite_token=?").bind(token).first();
          if(!klass)return response({error:"Tautan undangan tidak ditemukan atau sudah diganti."},404,origin);
          if(Number(klass.inviteEnabled)!==1)return response({error:"Undangan kelas ini sedang dinonaktifkan oleh guru."},410,origin);
          return response({success:true,class:{id:klass.id,name:klass.name,classLevel:klass.classLevel,teacherName:klass.teacherName}},200,origin);
        }
        if (pathname === "/quiz/classes/invite/manage" && request.method === "POST") {
          const accountSession=await verifyGoogleSession(suppliedToken,env.AUTH_SECRET);
          if(!accountSession||!["player","admin"].includes(accountSession.role))return response({error:"Login akun guru diperlukan untuk mengatur undangan."},401,origin);
          const body=await request.json().catch(()=>({}));
          const classId=String(body.classId||"").trim().slice(0,80),enabled=body.enabled===true;
          if(!classId)return response({error:"ID kelas diperlukan."},400,origin);
          const klass=await env.DB.prepare("SELECT id,invite_token FROM quiz_classes WHERE id=? AND owner_sub=?").bind(classId,accountSession.sub).first();
          if(!klass)return response({error:"Kelas tidak ditemukan atau bukan milik akun ini."},404,origin);
          let inviteToken=klass.invite_token;
          if(!inviteToken){inviteToken=randomString(40);await env.DB.prepare("UPDATE quiz_classes SET invite_token=? WHERE id=? AND owner_sub=?").bind(inviteToken,classId,accountSession.sub).run();}
          await env.DB.prepare("UPDATE quiz_classes SET invite_enabled=? WHERE id=? AND owner_sub=?").bind(enabled?1:0,classId,accountSession.sub).run();
          return response({success:true,inviteToken,inviteEnabled:enabled?1:0,message:enabled?"Link undangan berhasil diaktifkan.":"Link undangan berhasil dinonaktifkan."},200,origin);
        }
        if (pathname === "/quiz/classes/invite/join" && request.method === "POST") {
          const accountSession=await verifyGoogleSession(suppliedToken,env.AUTH_SECRET);
          const body=await request.json().catch(()=>({}));
          const token=String(body.token||"").trim().slice(0,100);
          const studentName=String(body.studentName||"").trim().replace(/[<>]/g,"").replace(/\s+/g," ").slice(0,80);
          const guestId=String(body.guestId||"").trim();
          const studentSub=accountSession?.sub||guestId;
          if(!/^[A-Za-z0-9_-]{24,100}$/.test(token))return response({error:"Tautan undangan tidak valid."},400,origin);
          if(!studentName||studentName.length<3||!/[A-Za-zÀ-ž]/.test(studentName))return response({error:"Masukkan nama murid minimal 3 karakter."},400,origin);
          if(!accountSession&&!/^guest_[A-Za-z0-9_-]{16,80}$/.test(guestId))return response({error:"Identitas murid tidak valid. Muat ulang halaman."},400,origin);
          const klass=await env.DB.prepare("SELECT id,name,class_level AS classLevel,owner_nickname AS teacherName,owner_sub,invite_enabled AS inviteEnabled FROM quiz_classes WHERE invite_token=?").bind(token).first();
          if(!klass)return response({error:"Tautan undangan tidak ditemukan atau sudah diganti."},404,origin);
          if(Number(klass.inviteEnabled)!==1)return response({error:"Undangan kelas ini sedang dinonaktifkan oleh guru."},410,origin);
          if(accountSession&&klass.owner_sub===accountSession.sub)return response({error:"Guru tidak dapat bergabung ke kelas miliknya sendiri sebagai murid."},400,origin);
          const existing=await env.DB.prepare("SELECT id FROM quiz_class_members WHERE class_id=? AND student_sub=?").bind(klass.id,studentSub).first();
          if(!existing)await env.DB.prepare("INSERT INTO quiz_class_members(id,class_id,student_sub,student_nickname,joined_at) VALUES(?,?,?,?,?)").bind("mem_"+randomString(14),klass.id,studentSub,studentName,new Date().toISOString()).run();
          return response({success:true,alreadyJoined:Boolean(existing),class:{id:klass.id,name:klass.name,classLevel:klass.classLevel,teacherName:klass.teacherName},message:existing?"Kamu sudah tergabung di kelas ini.":"Berhasil bergabung ke kelas "+klass.name+"."},200,origin);
        }
        if (pathname === "/quiz/classes/search" && request.method === "GET") {
          const url=new URL(request.url);
          const query=String(url.searchParams.get("q")||"").trim().slice(0,80);
          const page=Math.max(1,Math.min(10000,Number.parseInt(url.searchParams.get("page")||"1",10)||1));
          const pageSize=10;
          const offset=(page-1)*pageSize;
          let count,rows;
          if(query.length>=2){
            const pattern="%"+query+"%";
            count=await env.DB.prepare("SELECT COUNT(*) AS total FROM quiz_classes WHERE (name LIKE ? OR class_level LIKE ? OR owner_nickname LIKE ?)").bind(pattern,pattern,pattern).first();
            rows=await env.DB.prepare("SELECT id,name,class_level AS classLevel,owner_nickname AS teacherName FROM quiz_classes WHERE (name LIKE ? OR class_level LIKE ? OR owner_nickname LIKE ?) ORDER BY created_at DESC LIMIT ? OFFSET ?").bind(pattern,pattern,pattern,pageSize,offset).all();
          }else{
            count=await env.DB.prepare("SELECT COUNT(*) AS total FROM quiz_classes").first();
            rows=await env.DB.prepare("SELECT id,name,class_level AS classLevel,owner_nickname AS teacherName FROM quiz_classes ORDER BY created_at DESC LIMIT ? OFFSET ?").bind(pageSize,offset).all();
          }
          const total=Number(count?.total||0);
          return response({success:true,classes:rows.results||[],page,pageSize,total,totalPages:Math.max(1,Math.ceil(total/pageSize))},200,origin);
        }
        if ((pathname === "/quiz/classes" || pathname === "/quiz/classes/my") && request.method === "GET") {
          const accountSession=await verifyGoogleSession(suppliedToken,env.AUTH_SECRET);
          if(pathname==="/quiz/classes"){
            if(!accountSession||!["player","admin"].includes(accountSession.role))return response({error:"Login Google guru diperlukan untuk mengelola kelas."},401,origin);
            const rows=await env.DB.prepare("SELECT c.id,c.name,c.class_level AS classLevel,c.join_code AS joinCode,c.password_encrypted AS passwordEncrypted,c.invite_token AS inviteToken,c.invite_enabled AS inviteEnabled,c.created_at AS createdAt,(SELECT COUNT(*) FROM quiz_class_members m WHERE m.class_id=c.id) AS studentCount FROM quiz_classes c WHERE c.owner_sub=? ORDER BY c.created_at DESC").bind(accountSession.sub).all();
            const classes=await Promise.all((rows.results||[]).map(async c=>{
              if(!c.inviteToken){
                c.inviteToken=randomString(40);
                await env.DB.prepare("UPDATE quiz_classes SET invite_token=? WHERE id=? AND owner_sub=?").bind(c.inviteToken,c.id,accountSession.sub).run();
              }
              return {...c,password:await decryptClassPassword(c.passwordEncrypted),passwordEncrypted:undefined};
            }));
            return response({success:true,classes},200,origin);
          }
          const guestId=String(new URL(request.url).searchParams.get("guestId")||"").trim();
          const studentSub=accountSession?.sub || guestId;
          if(!studentSub || (!accountSession && !/^guest_[A-Za-z0-9_-]{16,80}$/.test(guestId)))return response({error:"Identitas murid tidak valid. Muat ulang halaman."},400,origin);
          const rows=await env.DB.prepare("SELECT c.id,c.name,c.class_level AS classLevel,c.join_code AS joinCode,c.owner_nickname AS teacherName,c.created_at AS createdAt,m.joined_at AS joinedAt FROM quiz_class_members m JOIN quiz_classes c ON c.id=m.class_id WHERE m.student_sub=? ORDER BY m.joined_at DESC").bind(studentSub).all();
          return response({success:true,classes:rows.results||[]},200,origin);
        }
        if (pathname === "/quiz/classes" && request.method === "DELETE") {
          const accountSession=await verifyGoogleSession(suppliedToken,env.AUTH_SECRET);
          if(!accountSession||!["player","admin"].includes(accountSession.role))return response({error:"Silakan login ke akun VEXEL GAMES terlebih dahulu."},401,origin);
          const id=String(new URL(request.url).searchParams.get("id")||"").slice(0,80);
          if(!id)return response({error:"ID kelas diperlukan."},400,origin);
          const klass=await env.DB.prepare("SELECT id FROM quiz_classes WHERE id=? AND owner_sub=?").bind(id,accountSession.sub).first();
          if(!klass)return response({error:"Kelas tidak ditemukan atau bukan milik akun ini."},404,origin);
          await env.DB.prepare("DELETE FROM quiz_class_members WHERE class_id=?").bind(id).run();
          await env.DB.prepare("DELETE FROM quiz_classes WHERE id=? AND owner_sub=?").bind(id,accountSession.sub).run();
          return response({success:true,message:"Kelas berhasil dihapus."},200,origin);
        }
        if (pathname === "/quiz/classes/detail" && request.method === "GET") {
          const accountSession=await verifyGoogleSession(suppliedToken,env.AUTH_SECRET);
          if(!accountSession||!["player","admin"].includes(accountSession.role))return response({error:"Silakan login ke akun VEXEL GAMES terlebih dahulu."},401,origin);
          const id=String(new URL(request.url).searchParams.get("id")||"").slice(0,80);
          if(!id)return response({error:"ID kelas diperlukan."},400,origin);
          const klass=await env.DB.prepare("SELECT id,name,class_level AS classLevel,owner_nickname AS teacherName,password_encrypted AS passwordEncrypted,invite_token AS inviteToken,invite_enabled AS inviteEnabled,created_at AS createdAt FROM quiz_classes WHERE id=? AND owner_sub=?").bind(id,accountSession.sub).first();
          if(!klass)return response({error:"Kelas tidak ditemukan atau bukan milik akun ini."},404,origin);
          const members=await env.DB.prepare("SELECT m.id AS memberId,COALESCE(NULLIF(u.full_name,''),m.student_nickname) AS nickname,m.joined_at AS joinedAt FROM quiz_class_members m LEFT JOIN users u ON u.google_sub=m.student_sub WHERE m.class_id=? ORDER BY nickname COLLATE NOCASE").bind(id).all();
          return response({success:true,class:{...klass,password:await decryptClassPassword(klass.passwordEncrypted),passwordEncrypted:undefined,students:members.results||[],studentCount:(members.results||[]).length}},200,origin);
        }
        if (pathname === "/quiz/classes/members" && request.method === "DELETE") {
          const accountSession=await verifyGoogleSession(suppliedToken,env.AUTH_SECRET);
          if(!accountSession||!["player","admin"].includes(accountSession.role))return response({error:"Silakan login ke akun VEXEL GAMES terlebih dahulu."},401,origin);
          const body=await request.json().catch(()=>({}));
          const classId=String(body.classId||"").trim().slice(0,80);
          const memberId=String(body.memberId||"").trim().slice(0,80);
          if(!classId||!memberId)return response({error:"ID kelas dan anggota diperlukan."},400,origin);
          const klass=await env.DB.prepare("SELECT id FROM quiz_classes WHERE id=? AND owner_sub=?").bind(classId,accountSession.sub).first();
          if(!klass)return response({error:"Kelas tidak ditemukan atau bukan milik akun ini."},404,origin);
          const member=await env.DB.prepare("SELECT id FROM quiz_class_members WHERE id=? AND class_id=?").bind(memberId,classId).first();
          if(!member)return response({error:"Murid tidak ditemukan sebagai anggota kelas ini."},404,origin);
          await env.DB.prepare("DELETE FROM quiz_class_members WHERE id=? AND class_id=?").bind(memberId,classId).run();
          return response({success:true,message:"Murid berhasil dikeluarkan dari kelas. Akun siswa tetap aktif."},200,origin);
        }
        if (pathname === "/quiz/classes" && request.method === "POST") {
          const accountSession=await verifyGoogleSession(suppliedToken,env.AUTH_SECRET);
          if(!accountSession||!["player","admin"].includes(accountSession.role))return response({error:"Silakan login ke akun VEXEL GAMES terlebih dahulu."},401,origin);
          const body=await request.json().catch(()=>({}));
          const name=String(body.name||"").trim().replace(/[<>]/g,"").slice(0,60);
          const classLevel=String(body.classLevel||"").trim().slice(0,20);
          const classPassword=String(body.password||"");
          if(!name||!classLevel||classPassword.length<4||classPassword.length>32)return response({error:"Nama kelas, tingkat kelas, dan password 4–32 karakter wajib diisi."},400,origin);
          const passwordHash=await hashClassPassword(classPassword);
          if(await env.DB.prepare("SELECT id FROM quiz_classes WHERE password_hash=?").bind(passwordHash).first())return response({error:"Password ini sudah digunakan kelas lain. Buat password yang berbeda agar murid masuk ke kelas yang tepat."},409,origin);
          const account=await env.DB.prepare("SELECT nickname,display_name AS displayName FROM users WHERE google_sub=? AND role IN ('player','admin')").bind(accountSession.sub).first();
          const nickname=String(account?.nickname||account?.displayName||"Guru").trim().slice(0,40);
          let joinCode="",exists=true;
          for(let i=0;i<8&&exists;i++){
            joinCode=String(Math.floor(100000+Math.random()*900000));
            exists=Boolean(await env.DB.prepare("SELECT id FROM quiz_classes WHERE join_code=?").bind(joinCode).first());
          }
          if(exists)return response({error:"Kode kelas belum dapat dibuat. Silakan coba lagi."},503,origin);
          const id="cls_"+randomString(14),createdAt=new Date().toISOString(),inviteToken=randomString(40);
          const passwordEncrypted=await encryptClassPassword(classPassword);
          await env.DB.prepare("INSERT INTO quiz_classes(id,name,class_level,join_code,owner_sub,owner_nickname,created_at,password_hash,password_encrypted,invite_token,invite_enabled) VALUES(?,?,?,?,?,?,?,?,?,?,1)").bind(id,name,classLevel,joinCode,accountSession.sub,nickname,createdAt,passwordHash,passwordEncrypted,inviteToken).run();
          return response({success:true,class:{id,name,classLevel,joinCode,inviteToken,inviteEnabled:1,studentCount:0,students:[],createdAt}},201,origin);
        }
        if (pathname === "/quiz/classes/join" && request.method === "POST") {
          const accountSession=await verifyGoogleSession(suppliedToken,env.AUTH_SECRET);
          const body=await request.json().catch(()=>({}));
          const guestId=String(body.guestId||"").trim();
          const studentName=String(body.studentName||"").trim().replace(/[<>]/g,"").slice(0,40);
          const studentSub=accountSession?.sub || guestId;
          if(!accountSession && !/^guest_[A-Za-z0-9_-]{16,80}$/.test(guestId))return response({error:"Identitas murid tidak valid. Muat ulang halaman."},400,origin);
          if(!studentName || studentName.length<3)return response({error:"Nama lengkap murid wajib diisi."},400,origin);
          const classPassword=String(body.password||"");
          const classId=String(body.classId||"").trim().slice(0,80);
          if(classPassword.length<4||classPassword.length>32)return response({error:"Masukkan password kelas yang valid."},400,origin);
          const passwordHash=await hashClassPassword(classPassword);
          const matches=classId
            ? await env.DB.prepare("SELECT id,name,class_level AS classLevel,owner_nickname AS teacherName,owner_sub,password_hash AS passwordHash FROM quiz_classes WHERE id=? AND password_hash=?").bind(classId,passwordHash).all()
            : await env.DB.prepare("SELECT id,name,class_level AS classLevel,owner_nickname AS teacherName,owner_sub,password_hash AS passwordHash FROM quiz_classes WHERE password_hash=?").bind(passwordHash).all();
          if(!matches.results||matches.results.length===0)return response({error:classId?"Password tidak sesuai dengan kelas yang dipilih. Periksa kembali password dari guru.":"Password kelas tidak ditemukan. Periksa kembali password dari guru."},404,origin);
          if(matches.results.length>1)return response({error:"Password ini digunakan lebih dari satu kelas. Minta guru mengganti password kelas."},409,origin);
          const klass=matches.results[0];
          if(accountSession && klass.owner_sub===accountSession.sub)return response({error:"Guru tidak dapat bergabung ke kelas miliknya sendiri sebagai murid."},400,origin);
          const existing=await env.DB.prepare("SELECT id FROM quiz_class_members WHERE class_id=? AND student_sub=?").bind(klass.id,studentSub).first();
          if(!existing)await env.DB.prepare("INSERT INTO quiz_class_members(id,class_id,student_sub,student_nickname,joined_at) VALUES(?,?,?,?,?)").bind("mem_"+randomString(14),klass.id,studentSub,studentName,new Date().toISOString()).run();
          return response({success:true,alreadyJoined:Boolean(existing),class:klass,message:existing?"Kamu sudah tergabung di kelas ini.":"Berhasil bergabung ke kelas "+klass.name+"."},200,origin);
        }

        if (pathname === "/quiz/assignments/mine" && request.method === "GET") {
          const session=await verifyGoogleSession(suppliedToken,env.AUTH_SECRET);
          if(!session||!["player","admin"].includes(session.role))return response({error:"Silakan login sebagai guru terlebih dahulu."},401,origin);
          const url=new URL(request.url),legacyOwnerKey=String(url.searchParams.get("ownerKey")||"").trim();
          const rows=await env.DB.prepare("SELECT id,title,pack_title AS packTitle,subject,class_id AS classId,start_at AS startAt,due_at AS dueAt,created_at AS createdAt,(SELECT COUNT(*) FROM quiz_assignment_attempts a WHERE a.assignment_id=quiz_assignments.id) AS attemptCount,(SELECT COUNT(*) FROM quiz_assignment_attempts a WHERE a.assignment_id=quiz_assignments.id AND a.status='submitted') AS submittedCount FROM quiz_assignments WHERE owner_sub=? OR (?<>'' AND owner_key=?) ORDER BY created_at DESC LIMIT 100").bind(session.sub,legacyOwnerKey,legacyOwnerKey).all();
          return response({success:true,assignments:rows.results||[]},200,origin);
        }
        if (pathname === "/quiz/assignments" && request.method === "GET") {
          const now=new Date().toISOString();
          const archiveCutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
          await env.DB.prepare("DELETE FROM quiz_assignment_attempts WHERE assignment_id IN (SELECT id FROM quiz_assignments WHERE due_at IS NOT NULL AND due_at <= ?)").bind(archiveCutoff).run();
          await env.DB.prepare("DELETE FROM quiz_assignments WHERE due_at IS NOT NULL AND due_at <= ?").bind(archiveCutoff).run();
          // Daftar tugas aktif ditampilkan untuk semua murid. Status pengumpulan dicek saat murid memilih dan memulai tugas.
          const sql="SELECT id,title,pack_title AS packTitle,class_level AS classLevel,subject,class_id AS classId,duration_minutes AS durationMinutes,start_at AS startAt,due_at AS dueAt,created_at AS createdAt,COALESCE(NULLIF(creator_nickname,''),'Guru') AS creatorNickname,(SELECT COUNT(*) FROM quiz_assignment_attempts a WHERE a.assignment_id=quiz_assignments.id AND a.status='submitted') AS submittedCount FROM quiz_assignments WHERE status='published' AND start_at<=? AND (due_at IS NULL OR due_at>?) ORDER BY created_at DESC LIMIT 100";
          const rows=await env.DB.prepare(sql).bind(now,now).all();
          return response({success:true,assignments:rows.results||[]},200,origin);
        }
        if (pathname === "/quiz/assignments/create" && request.method === "POST") {
          const body=await request.json().catch(()=>({}));
          const ownerKey=String(body.ownerKey||"").trim();
          const packId=String(body.packId||"").trim().slice(0,80);
          const title=String(body.title||"").trim().replace(/[<>]/g,"").slice(0,80);
          const duration=Number(body.durationMinutes);
          const startAt=body.startAt?new Date(body.startAt):new Date();
          const dueAt=body.dueAt?new Date(body.dueAt):null;
          if(ownerKey.length<24||!title||!packId||!Number.isInteger(duration)||duration<1||duration>240||!Number.isFinite(startAt.getTime())||startAt.getTime()<Date.now()-30000) return response({error:"Judul, paket soal, durasi, kunci guru, dan waktu mulai yang valid wajib diisi."},400,origin);
          if(dueAt&&(!Number.isFinite(dueAt.getTime())||dueAt<=startAt)) return response({error:"Batas akhir harus setelah waktu mulai."},400,origin);
          const pack=await env.DB.prepare("SELECT title,questions_json,class_level,subject FROM quiz_question_bank WHERE id=?").bind(packId).first();
          if(!pack)return response({error:"Paket soal tidak ditemukan."},404,origin);
          const questions=JSON.parse(pack.questions_json||"[]");
          if(!Array.isArray(questions)||!questions.length)return response({error:"Paket soal tidak memiliki pertanyaan."},400,origin);
          const token=suppliedToken;
          const session=await verifyGoogleSession(token,env.AUTH_SECRET);
          if(!session||!["player","admin"].includes(session.role))return response({error:"Silakan login ke VEXEL GAMES terlebih dahulu untuk membuat tugas."},401,origin);
          const account=await env.DB.prepare("SELECT nickname FROM users WHERE google_sub=? AND role IN ('player','admin')").bind(session.sub).first();
          const accountNickname=String(account?.nickname||"").trim().slice(0,16);
          const creatorNickname=String(body.creatorNickname||"").trim().slice(0,16);
          const classId=String(body.classId||"").trim().slice(0,100);
          if(classId){const ownedClass=await env.DB.prepare("SELECT id FROM quiz_classes WHERE id=? AND owner_sub=?").bind(classId,session.sub).first();if(!ownedClass)return response({error:"Kelas tidak ditemukan atau bukan milik akun guru ini."},403,origin);}
          if(!accountNickname)return response({error:"Nickname akun belum diatur. Atur nickname di profil sebelum membuat tugas."},400,origin);
          if(!creatorNickname||creatorNickname!==accountNickname)return response({error:"Nickname pemberi tugas tidak cocok dengan akun yang sedang login. Muat ulang halaman dan coba lagi."},400,origin);
          const id="task_"+randomString(12),now=new Date().toISOString();
          await env.DB.prepare("INSERT INTO quiz_assignments(id,title,pack_title,questions_json,class_level,subject,duration_minutes,start_at,due_at,owner_key,created_at,status,creator_nickname,class_id,owner_sub) VALUES(?,?,?,?,?,?,?,?,?,?,?,'published',?,?,?)").bind(id,title,pack.title,JSON.stringify(questions),pack.class_level||"Umum",pack.subject||"",duration,startAt.toISOString(),dueAt?dueAt.toISOString():null,ownerKey,now,creatorNickname,classId||null,session.sub).run();
          return response({success:true,assignment:{id,title,packTitle:pack.title,classLevel:pack.class_level,subject:pack.subject,durationMinutes:duration,startAt:startAt.toISOString(),dueAt:dueAt?dueAt.toISOString():null,creatorNickname}},201,origin);
        }
        if (pathname === "/quiz/assignments/start" && request.method === "POST") {
          const body=await request.json().catch(()=>({}));
          const id=String(body.assignmentId||"").slice(0,80),studentName=String(body.studentName||"").trim().replace(/[<>]/g,"").slice(0,40);
          if(!id||!studentName)return response({error:"Nama siswa wajib diisi."},400,origin);
          const now=new Date(),nowIso=now.toISOString();
          const task=await env.DB.prepare("SELECT id,title,questions_json,duration_minutes AS durationMinutes,start_at AS startAt,due_at AS dueAt FROM quiz_assignments WHERE id=? AND status='published'").bind(id).first();
          if(!task)return response({error:"Tugas tidak ditemukan atau sudah ditutup."},404,origin);
          if(task.startAt>nowIso)return response({error:"Tugas belum tersedia. Periksa kembali jadwal mulai."},409,origin);
          if(task.dueAt&&task.dueAt<=nowIso)return response({error:"Batas pengumpulan tugas sudah berakhir."},409,origin);
          const questions=JSON.parse(task.questions_json||"[]").map(q=>({question:q.question,options:q.options}));
          const previous=await env.DB.prepare("SELECT id,started_at AS startedAt,ends_at AS endsAt,answers_json AS answersJson,status FROM quiz_assignment_attempts WHERE assignment_id=? AND lower(student_name)=lower(?) ORDER BY started_at DESC LIMIT 1").bind(id,studentName).first();
          if(previous){
            if(previous.status!=="in_progress")return response({error:"Tugas dengan nama ini sudah dikumpulkan. Hubungi guru jika merasa ini bukan hasil pengerjaanmu."},409,origin);
            if(previous.endsAt<=nowIso)return response({error:"Waktu pengerjaan sesi ini sudah berakhir."},409,origin);
            return response({success:true,resumed:true,attempt:{id:previous.id,assignmentId:id,title:task.title,studentName,startedAt:previous.startedAt,endsAt:previous.endsAt,answers:previous.answersJson?JSON.parse(previous.answersJson):[],questions}},200,origin);
          }
          const ends=new Date(now.getTime()+Number(task.durationMinutes)*60000);
          const endAt=task.dueAt&&task.dueAt<ends.toISOString()?task.dueAt:ends.toISOString();
          const attemptId="att_"+randomString(16);
          await env.DB.prepare("INSERT INTO quiz_assignment_attempts(id,assignment_id,student_name,started_at,ends_at,status) VALUES(?,?,?,?,?,'in_progress')").bind(attemptId,id,studentName,nowIso,endAt).run();
          return response({success:true,resumed:false,attempt:{id:attemptId,assignmentId:id,title:task.title,studentName,startedAt:nowIso,endsAt:endAt,answers:[],questions}},201,origin);
        }
        if (pathname === "/quiz/assignments/progress" && request.method === "POST") {
          const body=await request.json().catch(()=>({}));
          const attemptId=String(body.attemptId||"").slice(0,100),answers=Array.isArray(body.answers)?body.answers:[];
          if(!attemptId)return response({error:"Sesi pengerjaan tidak valid."},400,origin);
          const attempt=await env.DB.prepare("SELECT a.id,a.status,a.ends_at AS endsAt,t.questions_json AS questions FROM quiz_assignment_attempts a JOIN quiz_assignments t ON t.id=a.assignment_id WHERE a.id=?").bind(attemptId).first();
          if(!attempt)return response({error:"Sesi pengerjaan tidak ditemukan."},404,origin);
          if(attempt.status!=="in_progress")return response({error:"Tugas sudah dikumpulkan."},409,origin);
          if(attempt.endsAt<=new Date().toISOString())return response({error:"Waktu pengerjaan sudah habis."},409,origin);
          const questions=JSON.parse(attempt.questions||"[]");
          const normalized=questions.map((q,i)=>Number.isInteger(Number(answers[i]))&&Number(answers[i])>=0&&Number(answers[i])<q.options.length?Number(answers[i]):-1);
          await env.DB.prepare("UPDATE quiz_assignment_attempts SET answers_json=? WHERE id=? AND status='in_progress'").bind(JSON.stringify(normalized),attemptId).run();
          return response({success:true,saved:true},200,origin);
        }
        if (pathname === "/quiz/assignments/submit" && request.method === "POST") {
          const body=await request.json().catch(()=>({}));
          const attemptId=String(body.attemptId||"").slice(0,100),answers=Array.isArray(body.answers)?body.answers:[];
          const attempt=await env.DB.prepare("SELECT a.id,a.assignment_id AS assignmentId,a.ends_at AS endsAt,a.status,t.questions_json AS questions FROM quiz_assignment_attempts a JOIN quiz_assignments t ON t.id=a.assignment_id WHERE a.id=?").bind(attemptId).first();
          if(!attempt)return response({error:"Sesi pengerjaan tidak ditemukan."},404,origin);
          if(attempt.status!=="in_progress")return response({error:"Jawaban tugas ini sudah dikumpulkan."},409,origin);
          // Pengiriman otomatis dari browser tetap diterima setelah timer mencapai nol; skor tetap dihitung di server.
          const questions=JSON.parse(attempt.questions||"[]");
          const normalized=questions.map((q,i)=>Number.isInteger(Number(answers[i]))&&Number(answers[i])>=0&&Number(answers[i])<q.options.length?Number(answers[i]):-1);
          const correct=questions.reduce((n,q,i)=>n+(normalized[i]===Number(q.correct)?1:0),0);
          const score=questions.length?Math.round(correct/questions.length*100):0,now=new Date().toISOString();
          await env.DB.prepare("UPDATE quiz_assignment_attempts SET answers_json=?,score=?,submitted_at=?,status='submitted' WHERE id=? AND status='in_progress'").bind(JSON.stringify(normalized),score,now,attemptId).run();
          return response({success:true,score,correct,total:questions.length,submittedAt:now},200,origin);
        }
        if (pathname === "/quiz/assignments/unlinked" && request.method === "GET") {
          const url=new URL(request.url),classId=String(url.searchParams.get("classId")||"").trim().slice(0,100);
          const session=await verifyGoogleSession(suppliedToken,env.AUTH_SECRET);
          if(!session||!["player","admin"].includes(session.role))return response({error:"Silakan login sebagai guru terlebih dahulu."},401,origin);
          if(!classId)return response({error:"ID kelas diperlukan."},400,origin);
          const klass=await env.DB.prepare("SELECT id FROM quiz_classes WHERE id=? AND owner_sub=?").bind(classId,session.sub).first();
          if(!klass)return response({error:"Kelas tidak ditemukan atau bukan milik akun guru ini."},403,origin);
          const rows=await env.DB.prepare("SELECT id,title,pack_title AS packTitle,subject,start_at AS startAt,due_at AS dueAt FROM quiz_assignments WHERE owner_sub=? AND (class_id IS NULL OR class_id='') ORDER BY created_at DESC LIMIT 100").bind(session.sub).all();
          return response({success:true,assignments:rows.results||[]},200,origin);
        }
        if (pathname === "/quiz/assignments/link" && request.method === "POST") {
          const body=await request.json().catch(()=>({}));
          const assignmentId=String(body.assignmentId||"").trim().slice(0,100);
          const classId=String(body.classId||"").trim().slice(0,100);
          const session=await verifyGoogleSession(suppliedToken,env.AUTH_SECRET);
          if(!session||!["player","admin"].includes(session.role))return response({error:"Silakan login sebagai guru terlebih dahulu."},401,origin);
          if(!assignmentId||!classId)return response({error:"Tugas dan kelas harus dipilih."},400,origin);
          const klass=await env.DB.prepare("SELECT id FROM quiz_classes WHERE id=? AND owner_sub=?").bind(classId,session.sub).first();
          if(!klass)return response({error:"Kelas tidak ditemukan atau bukan milik akun guru ini."},403,origin);
          const task=await env.DB.prepare("SELECT id,title FROM quiz_assignments WHERE id=? AND owner_sub=? AND (class_id IS NULL OR class_id='')").bind(assignmentId,session.sub).first();
          if(!task)return response({error:"Tugas tidak ditemukan, bukan milik akun ini, atau sudah terhubung ke kelas lain."},404,origin);
          const updated=await env.DB.prepare("UPDATE quiz_assignments SET class_id=? WHERE id=? AND owner_sub=? AND (class_id IS NULL OR class_id='')").bind(classId,assignmentId,session.sub).run();
          if(!updated.meta||updated.meta.changes!==1)return response({error:"Tugas gagal dihubungkan. Muat ulang daftar lalu coba lagi."},409,origin);
          return response({success:true,message:'Tugas "'+task.title+'" berhasil dihubungkan ke kelas.'},200,origin);
        }
        if (pathname === "/quiz/assignments" && request.method === "DELETE") {
          const body=await request.json().catch(()=>({}));
          const assignmentId=String(body.assignmentId||"").trim().slice(0,100);
          if(!assignmentId)return response({error:"ID tugas diperlukan."},400,origin);
          const session=await verifyGoogleSession(suppliedToken,env.AUTH_SECRET);
          if(!session||!["player","admin"].includes(session.role))return response({error:"Silakan login sebagai guru terlebih dahulu."},401,origin);
          const legacyOwnerKey=String(body.ownerKey||"").trim();
          const task=await env.DB.prepare("SELECT id,title FROM quiz_assignments WHERE id=? AND (owner_sub=? OR (?<>'' AND owner_key=?))").bind(assignmentId,session.sub,legacyOwnerKey,legacyOwnerKey).first();
          if(!task)return response({error:"Tugas tidak ditemukan atau bukan milik akun guru ini."},404,origin);
          await env.DB.prepare("DELETE FROM quiz_assignment_attempts WHERE assignment_id=?").bind(assignmentId).run();
          await env.DB.prepare("DELETE FROM quiz_assignments WHERE id=?").bind(assignmentId).run();
          return response({success:true,message:"Tugas berhasil dihapus beserta seluruh data pengerjaan dan hasil siswanya.",assignmentId},200,origin);
        }

        if (pathname === "/quiz/classes/reports" && request.method === "GET") {
          const url=new URL(request.url),classId=String(url.searchParams.get("id")||"").trim().slice(0,100),taskId=String(url.searchParams.get("taskId")||"").trim().slice(0,100);
          const session=await verifyGoogleSession(suppliedToken,env.AUTH_SECRET);
          if(!session||!["player","admin"].includes(session.role))return response({error:"Silakan login sebagai guru terlebih dahulu."},401,origin);
          if(!classId)return response({error:"ID kelas diperlukan."},400,origin);
          const klass=await env.DB.prepare("SELECT id,name,class_level AS classLevel FROM quiz_classes WHERE id=? AND owner_sub=?").bind(classId,session.sub).first();
          if(!klass)return response({error:"Kelas tidak ditemukan atau bukan milik akun guru ini."},403,origin);
          const taskRows=await env.DB.prepare("SELECT q.id,q.title,q.pack_title AS packTitle,q.subject,q.class_level AS classLevel,q.duration_minutes AS durationMinutes,q.start_at AS startAt,q.due_at AS dueAt,q.created_at AS createdAt,(SELECT COUNT(*) FROM quiz_assignment_attempts a WHERE a.assignment_id=q.id) AS attemptCount,(SELECT COUNT(*) FROM quiz_assignment_attempts a WHERE a.assignment_id=q.id AND a.status='submitted') AS submittedCount FROM quiz_assignments q WHERE q.class_id=? AND q.owner_sub=? AND (?='' OR q.id=?) ORDER BY q.created_at DESC LIMIT 100").bind(classId,session.sub,taskId,taskId).all();
          if(!taskId)return response({success:true,class:klass,tasks:taskRows.results||[]},200,origin);
          const task=taskRows.results?.[0];
          if(!task)return response({error:"Tugas tidak ditemukan pada kelas ini."},404,origin);
          const [members,attempts]=await Promise.all([
            env.DB.prepare("SELECT COALESCE(NULLIF(u.full_name,''),m.student_nickname) AS nickname FROM quiz_class_members m LEFT JOIN users u ON u.google_sub=m.student_sub WHERE m.class_id=? ORDER BY nickname COLLATE NOCASE").bind(classId).all(),
            env.DB.prepare("SELECT id,student_name AS studentName,started_at AS startedAt,ends_at AS endsAt,submitted_at AS submittedAt,answers_json AS answersJson,score,status FROM quiz_assignment_attempts WHERE assignment_id=? ORDER BY student_name COLLATE NOCASE").bind(task.id).all()
          ]);
          const questionsRow=await env.DB.prepare("SELECT questions_json AS questionsJson FROM quiz_assignments WHERE id=?").bind(task.id).first();
          const questions=JSON.parse(questionsRow?.questionsJson||"[]");
          const results=(attempts.results||[]).map(row=>({...row,answers:row.answersJson?JSON.parse(row.answersJson):[],answersJson:undefined}));
          const attemptedNames=new Set(results.map(row=>String(row.studentName||"").trim().toLocaleLowerCase("id-ID")));
          for(const member of (members.results||[])){
            const nickname=String(member.nickname||"").trim();
            if(nickname&&!attemptedNames.has(nickname.toLocaleLowerCase("id-ID")))results.push({studentName:nickname,startedAt:null,endsAt:null,submittedAt:null,answers:[],score:null,status:"not_started"});
          }
          return response({success:true,class:klass,task:{...task,questions},results},200,origin);
        }
        if (pathname === "/quiz/assignments/results" && request.method === "GET") {
          const url=new URL(request.url),ownerKey=String(url.searchParams.get("ownerKey")||"").trim(),id=String(url.searchParams.get("id")||"").slice(0,80),summary=url.searchParams.get("summary")==="1";
          if(ownerKey.length<24||!id)return response({error:"Kunci guru dan ID tugas diperlukan."},400,origin);
          const task=await env.DB.prepare("SELECT id,title,pack_title AS packTitle,class_level AS classLevel,subject,duration_minutes AS durationMinutes,start_at AS startAt,due_at AS dueAt,created_at AS createdAt,class_id AS classId,questions_json AS questionsJson FROM quiz_assignments WHERE id=? AND owner_key=?").bind(id,ownerKey).first();
          if(!task)return response({error:"Tugas tidak ditemukan atau akses guru tidak valid."},404,origin);
          if(summary){
            const counts=await env.DB.prepare("SELECT COUNT(*) AS attemptCount,SUM(CASE WHEN status='submitted' THEN 1 ELSE 0 END) AS submittedCount FROM quiz_assignment_attempts WHERE assignment_id=?").bind(id).first();
            return response({success:true,summary:true,task:{...task,questionsJson:undefined,attemptCount:Number(counts?.attemptCount||0),submittedCount:Number(counts?.submittedCount||0)}},200,origin);
          }
          const rows=await env.DB.prepare("SELECT id,student_name AS studentName,started_at AS startedAt,ends_at AS endsAt,submitted_at AS submittedAt,answers_json AS answersJson,score,status FROM quiz_assignment_attempts WHERE assignment_id=? ORDER BY CASE WHEN status='submitted' THEN 0 ELSE 1 END,score DESC,started_at").bind(id).all();
          const questions=JSON.parse(task.questionsJson||"[]");
          const results=(rows.results||[]).map(row=>({...row,answers:row.answersJson?JSON.parse(row.answersJson):[],answersJson:undefined}));
          const questionAnalysis=questions.map((q,index)=>{
            const submitted=results.filter(r=>r.status==="submitted");
            const correct=submitted.filter(r=>Number(r.answers[index])===Number(q.correct)).length;
            return {number:index+1,question:q.question,options:q.options,correctAnswer:Number(q.correct),submitted:submitted.length,correct,incorrect:submitted.length-correct,accuracy:submitted.length?Math.round(correct/submitted.length*100):0};
          });
          return response({success:true,task:{...task,questions:questions.map(q=>({question:q.question,options:q.options,correct:Number(q.correct)})),questionsJson:undefined},results,questionAnalysis},200,origin);
        }

        if (pathname === "/quiz/bank" && request.method === "GET") {
          const id=String(new URL(request.url).searchParams.get("id")||"").slice(0,80);
          if(id){const row=await env.DB.prepare("SELECT id,title,questions_json AS questions,author,class_level AS classLevel,subject,created_at AS createdAt FROM quiz_question_bank WHERE id=?").bind(id).first();if(!row)return response({error:"Paket soal tidak ditemukan."},404,origin);return response({success:true,pack:{...row,questions:JSON.parse(row.questions)}},200,origin);}
          const params=new URL(request.url).searchParams;
          const paged=params.has("limit");
          const totalRow=paged?await env.DB.prepare("SELECT COUNT(*) AS total FROM quiz_question_bank").first():null;
          const limit=paged?Math.max(1,Math.min(5,Number(params.get("limit"))||5)):100;
          const offset=paged?Math.max(0,Number(params.get("offset"))||0):0;
          const rows=await env.DB.prepare("SELECT id,title,author,class_level AS classLevel,subject,created_at AS createdAt FROM quiz_question_bank ORDER BY updated_at DESC LIMIT ? OFFSET ?").bind(limit,offset).all();
          return response({success:true,packs:rows.results||[],...(paged?{total:Number(totalRow?.total||0),limit,offset}: {})},200,origin);
        }

        if (pathname === "/quiz/bank" && request.method === "DELETE") {
          const token=String(request.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");
          const session=await verifyGoogleSession(token,env.AUTH_SECRET);
          if(!session||!["player","admin"].includes(session.role))return response({error:"Login VEXEL GAMES diperlukan untuk menghapus paket."},401,origin);
          const account=await env.DB.prepare("SELECT display_name AS displayName,nickname FROM users WHERE google_sub=? AND role IN ('player','admin')").bind(session.sub).first();
          if(!account)return response({error:"Akun VEXEL GAMES tidak ditemukan."},403,origin);
          const id=String(new URL(request.url).searchParams.get("id")||"").trim().slice(0,80);
          if(!id)return response({error:"ID paket yang akan dihapus belum diberikan."},400,origin);
          const pack=await env.DB.prepare("SELECT id,title,questions_json,author,created_at,updated_at,class_level,subject FROM quiz_question_bank WHERE id=?").bind(id).first();
          if(!pack)return response({error:"Paket soal tidak ditemukan atau sudah dihapus."},404,origin);
          const nickname=String(account.nickname||"").trim().toLocaleLowerCase("id");
          const displayName=String(account.displayName||"").trim().toLocaleLowerCase("id");
          const author=String(pack.author||"").trim().toLocaleLowerCase("id");
          if(session.role!=="admin"&&author!==nickname&&author!==displayName)return response({error:"Anda hanya boleh menghapus paket yang Anda buat."},403,origin);
          const active=await env.DB.prepare("SELECT COUNT(*) AS total FROM quiz_rooms WHERE pack_id=? AND expires_at>?").bind(id,new Date().toISOString()).first();
          if(Number(active?.total||0)>0)return response({error:"Paket sedang digunakan pada room yang masih aktif. Tunggu room berakhir sebelum menghapusnya."},409,origin);
          await env.DB.prepare("CREATE TABLE IF NOT EXISTS quiz_question_bank_archive (id TEXT PRIMARY KEY,title TEXT NOT NULL,questions_json TEXT NOT NULL,author TEXT NOT NULL,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,class_level TEXT,subject TEXT,deleted_at TEXT NOT NULL)").run();
          const deletedAt=new Date().toISOString();
          await env.DB.prepare("INSERT OR REPLACE INTO quiz_question_bank_archive(id,title,questions_json,author,created_at,updated_at,class_level,subject,deleted_at) VALUES(?,?,?,?,?,?,?,?,?)").bind(pack.id,pack.title,pack.questions_json,pack.author,pack.created_at,pack.updated_at,pack.class_level||null,pack.subject||null,deletedAt).run();
          const result=await env.DB.prepare("DELETE FROM quiz_question_bank WHERE id=?").bind(id).run();
          if(!result.meta?.changes)return response({error:"Paket tidak terhapus. Silakan muat ulang bank soal."},409,origin);
          return response({success:true,id,message:"Paket berhasil dihapus. Salinan soal lama tersimpan sebagai cadangan."},200,origin);
        }

        if (pathname === "/quiz/bank" && request.method === "POST") {
          const body=await request.json().catch(()=>({}));
          const token=String(request.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");
          const session=await verifyGoogleSession(token,env.AUTH_SECRET);
          if(!session||!["player","admin"].includes(session.role))return response({error:"Login akun VEXEL GAMES diperlukan untuk menyimpan paket soal."},401,origin);
          const account=await env.DB.prepare("SELECT display_name AS displayName,nickname FROM users WHERE google_sub=? AND role IN ('player','admin')").bind(session.sub).first();
          if(!account)return response({error:"Akun VEXEL GAMES tidak ditemukan."},403,origin);
          const title=String(body.title||"").trim().replace(/[<>]/g,"").slice(0,60);
          const classLevel=String(body.classLevel||"").trim().slice(0,20);
          const subject=String(body.subject||"").trim().replace(/[<>]/g,"").slice(0,80);
          const questions=Array.isArray(body.questions)?body.questions:[];
          if(!title||!classLevel||!subject||questions.length<1)return response({error:"Nama paket, kelas, mata pelajaran, dan minimal satu soal wajib diisi."},400,origin);
          for(let i=0;i<questions.length;i++){const q=questions[i];if(!q||typeof q.question!=="string"||!q.question.trim()||q.question.length>500||!Array.isArray(q.options)||q.options.length<2||q.options.length>4||q.options.some(v=>typeof v!=="string"||!v.trim()||v.length>180)||!Number.isInteger(q.correct)||q.correct<0||q.correct>=q.options.length)return response({error:"Format soal nomor "+(i+1)+" tidak valid. Setiap soal wajib memiliki 2 sampai 4 pilihan dan kunci jawaban yang sesuai."},400,origin);}
          const now=new Date().toISOString(),id="qb_"+randomString(12),author=account.nickname||account.displayName||session.email;
          await env.DB.prepare("INSERT INTO quiz_question_bank(id,title,questions_json,author,created_at,updated_at,class_level,subject) VALUES(?,?,?,?,?,?,?,?)").bind(id,title,JSON.stringify(questions),author,now,now,classLevel,subject).run();
          return response({success:true,id,message:"Paket soal berhasil disimpan ke Bank Soal."},201,origin);
        }


        // Pustaka sound effect: file audio disimpan sebagai aset statis di GitHub.
        if (pathname === "/quiz/sound-library") {
          const accountSession=await verifyGoogleSession(suppliedToken,env.AUTH_SECRET);
          if(!accountSession||!["player","admin"].includes(accountSession.role))return response({error:"Login akun guru diperlukan."},401,origin);
          if(!env.GITHUB_TOKEN)return response({error:"GITHUB_TOKEN belum dipasang pada Cloudflare Worker."},500,origin);
          const basePath="vexel-quiz/assets/sounds";
          const headers={"Authorization":`Bearer ${env.GITHUB_TOKEN}`,"Accept":"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28","User-Agent":"VEXEL-QUIZ-Sounds"};
          const apiUrl="https://api.github.com/repos/"+OWNER+"/"+REPO+"/contents/";
          const safeAudioName=value=>String(value||"").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9._-]+/g,"-").replace(/^-+|-+$/g,"").slice(0,90);
          if(request.method==="GET"){
            const r=await fetch(apiUrl+basePath+"?ref="+BRANCH,{headers});
            if(r.status===404)return response({success:true,files:[]},200,origin);
            const d=await r.json().catch(()=>[]);
            if(!r.ok)return response({error:d.message||"Pustaka suara gagal dibaca dari GitHub."},502,origin);
            const files=(Array.isArray(d)?d:[]).filter(x=>x.type==="file"&&/\.(mp3|wav|ogg|webm)$/i.test(x.name)).map(x=>({name:x.name,path:x.path,url:"https://vexelgamepai.pages.dev/"+x.path,size:x.size||0}));
            return response({success:true,files},200,origin);
          }
          if(request.method==="POST"){
            const body=await request.json().catch(()=>({}));
            const original=String(body.name||"").trim();
            const name=safeAudioName(original);
            const encoded=String(body.contentBase64||"").replace(/^data:audio\/[^;]+;base64,/i,"");
            const ext=(name.match(/\.(mp3|wav|ogg|webm)$/i)||[])[1];
            const bytes=Math.floor(encoded.length*3/4);
            if(!name||!ext||!encoded||bytes<1||bytes>300*1024||!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded))return response({error:"File harus MP3, WAV, OGG, atau WebM dan maksimal 300 KB."},400,origin);
            const path=basePath+"/"+name,encodedPath=path.split("/").map(encodeURIComponent).join("/");
            const existing=await fetch(apiUrl+encodedPath+"?ref="+BRANCH,{headers});
            let sha=null;if(existing.ok){const old=await existing.json();sha=old.sha;}else if(existing.status!==404)return response({error:"Tidak dapat memeriksa file di GitHub."},502,origin);
            const put={message:"quiz: "+(sha?"perbarui":"tambah")+" sound effect "+name,content:encoded,branch:BRANCH};if(sha)put.sha=sha;
            const saved=await fetch(apiUrl+encodedPath,{method:"PUT",headers:{...headers,"Content-Type":"application/json"},body:JSON.stringify(put)});
            const result=await saved.json().catch(()=>({}));
            if(!saved.ok)return response({error:result.message||"Upload ke GitHub gagal."},502,origin);
            return response({success:true,file:{name,path,url:"https://vexelgamepai.pages.dev/"+path,size:bytes}},200,origin);
          }
          if(request.method==="DELETE"){
            const body=await request.json().catch(()=>({}));
            const path=String(body.path||"");
            if(!path.startsWith(basePath+"/")||path.includes("..")||! /\.(mp3|wav|ogg|webm)$/i.test(path))return response({error:"File sound tidak valid."},400,origin);
            const encodedPath=path.split("/").map(encodeURIComponent).join("/");
            const existing=await fetch(apiUrl+encodedPath+"?ref="+BRANCH,{headers});
            const old=await existing.json().catch(()=>({}));
            if(existing.status===404)return response({success:true},200,origin);
            if(!existing.ok||!old.sha)return response({error:"File tidak dapat dibaca dari GitHub."},502,origin);
            const deleted=await fetch(apiUrl+encodedPath,{method:"DELETE",headers:{...headers,"Content-Type":"application/json"},body:JSON.stringify({message:"quiz: hapus sound effect "+old.name,sha:old.sha,branch:BRANCH})});
            const result=await deleted.json().catch(()=>({}));
            if(!deleted.ok)return response({error:result.message||"File gagal dihapus dari GitHub."},502,origin);
            return response({success:true},200,origin);
          }
        }
        if (pathname === "/quiz/room-sounds" && (request.method==="GET"||request.method==="POST")) {
          const code=String(new URL(request.url).searchParams.get("code")||"").replace(/[^0-9]/g,"").slice(0,6);
          const roomToken=String(request.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");
          if(!/^\d{6}$/.test(code)||!roomToken)return response({error:"Sesi room tidak valid."},400,origin);
          const member=await env.DB.prepare("SELECT p.role,r.owner_sub AS ownerSub FROM quiz_room_players p JOIN quiz_rooms r ON r.code=p.room_code WHERE p.room_code=? AND p.session_token=?").bind(code,roomToken).first();
          if(!member)return response({error:"Sesi room tidak valid."},403,origin);
          await env.DB.prepare("CREATE TABLE IF NOT EXISTS quiz_room_sound_selection (room_code TEXT PRIMARY KEY,correct_path TEXT,wrong_path TEXT,updated_at TEXT NOT NULL)").run();
          if(request.method==="POST"){
            if(member.role!=="host")return response({error:"Hanya guru pemilik room yang dapat memilih sound effect."},403,origin);
            const body=await request.json().catch(()=>({}));
            const validPath=value=>!value||(String(value).startsWith("vexel-quiz/assets/sounds/")&&!String(value).includes("..")&&/\.(mp3|wav|ogg|webm)$/i.test(String(value)));
            const correct=String(body.correctPath||""),wrong=String(body.wrongPath||"");
            if(!validPath(correct)||!validPath(wrong))return response({error:"Pilihan sound effect tidak valid."},400,origin);
            const now=new Date().toISOString();
            await env.DB.prepare("INSERT INTO quiz_room_sound_selection(room_code,correct_path,wrong_path,updated_at) VALUES(?,?,?,?) ON CONFLICT(room_code) DO UPDATE SET correct_path=excluded.correct_path,wrong_path=excluded.wrong_path,updated_at=excluded.updated_at").bind(code,correct||null,wrong||null,now).run();
            return response({success:true,updatedAt:now},200,origin);
          }
          const selection=await env.DB.prepare("SELECT correct_path AS correctPath,wrong_path AS wrongPath,updated_at AS updatedAt FROM quiz_room_sound_selection WHERE room_code=?").bind(code).first();
          const toUrl=path=>path?"https://vexelgamepai.pages.dev/"+path:"";
          return response({success:true,correctPath:selection?.correctPath||"",wrongPath:selection?.wrongPath||"",correctAudio:toUrl(selection?.correctPath),wrongAudio:toUrl(selection?.wrongPath),updatedAt:selection?.updatedAt||""},200,origin);
        }

        if (pathname === "/quiz/sound-settings" && request.method === "POST") {
          const accountSession=await verifyGoogleSession(suppliedToken,env.AUTH_SECRET);
          if(!accountSession||!["player","admin"].includes(accountSession.role))return response({error:"Login akun guru diperlukan untuk menyimpan sound effect."},401,origin);
          const body=await request.json().catch(()=>({}));
          const correctAudio=String(body.correctAudio||"");
          const wrongAudio=String(body.wrongAudio||"");
          const validAudio=value=>!value||(/^data:audio\/(?:mpeg|mp3|wav|x-wav|ogg|webm);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)&&value.length<=420000);
          if(!validAudio(correctAudio)||!validAudio(wrongAudio))return response({error:"File audio tidak valid atau melebihi batas 300 KB per file."},400,origin);
          const correctName=String(body.correctName||"").replace(/[<>]/g,"").slice(0,120);
          const wrongName=String(body.wrongName||"").replace(/[<>]/g,"").slice(0,120);
          const now=new Date().toISOString();
          if(!correctAudio&&!wrongAudio){
            await env.DB.prepare("DELETE FROM quiz_sound_settings WHERE owner_sub=?").bind(accountSession.sub).run();
          }else{
            await env.DB.prepare("INSERT INTO quiz_sound_settings(owner_sub,correct_audio,wrong_audio,correct_name,wrong_name,updated_at) VALUES(?,?,?,?,?,?) ON CONFLICT(owner_sub) DO UPDATE SET correct_audio=excluded.correct_audio,wrong_audio=excluded.wrong_audio,correct_name=excluded.correct_name,wrong_name=excluded.wrong_name,updated_at=excluded.updated_at").bind(accountSession.sub,correctAudio||null,wrongAudio||null,correctName,wrongName,now).run();
          }
          return response({success:true,message:"Pengaturan sound effect berhasil disimpan."},200,origin);
        }
        if (pathname === "/quiz/sound-settings" && request.method === "GET") {
          const code=String(new URL(request.url).searchParams.get("code")||"").replace(/[^0-9]/g,"").slice(0,6);
          const token=String(request.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");
          if(!/^\d{6}$/.test(code)||!token)return response({error:"Sesi room tidak valid."},400,origin);
          const member=await env.DB.prepare("SELECT p.role,r.owner_sub AS ownerSub FROM quiz_room_players p JOIN quiz_rooms r ON r.code=p.room_code WHERE p.room_code=? AND p.session_token=?").bind(code,token).first();
          if(!member)return response({error:"Sesi room tidak valid."},403,origin);
          if(!member.ownerSub)return response({success:true,updatedAt:"",correctAudio:"",wrongAudio:"",correctName:"",wrongName:""},200,origin);
          const settings=await env.DB.prepare("SELECT correct_audio AS correctAudio,wrong_audio AS wrongAudio,correct_name AS correctName,wrong_name AS wrongName,updated_at AS updatedAt FROM quiz_sound_settings WHERE owner_sub=?").bind(member.ownerSub).first();
          if(!settings)return response({success:true,updatedAt:"",correctAudio:"",wrongAudio:"",correctName:"",wrongName:""},200,origin);
          const since=String(new URL(request.url).searchParams.get("since")||"");
          if(since&&since===String(settings.updatedAt||""))return response({success:true,unchanged:true,updatedAt:settings.updatedAt},200,origin);
          return response({success:true,...settings},200,origin);
        }

        if (pathname === "/quiz/rooms" && request.method === "GET") {
          const now=new Date().toISOString(), activeSince=new Date(Date.now()-45000).toISOString();
          const found = await env.DB.prepare("SELECT r.code,r.room_name AS roomName,r.host_name AS hostName,r.status,r.created_at AS createdAt,(SELECT COUNT(*) FROM quiz_room_players p WHERE p.room_code=r.code) AS playerCount FROM quiz_rooms r JOIN quiz_room_players h ON h.room_code=r.code AND h.role='host' WHERE r.status='waiting' AND r.class_id IS NULL AND (r.start_at IS NULL OR r.start_at<=?) AND r.expires_at>? AND h.last_seen>=? ORDER BY r.created_at DESC LIMIT 40").bind(now,now,activeSince).all();
          return response({success:true,rooms:found.results||[]},200,origin);
        }
        if (pathname === "/quiz/claim-rooms" && request.method === "POST") {
          const token=String(request.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");
          const account=await verifyGoogleSession(token,env.AUTH_SECRET);
          if(!account||!["player","admin"].includes(account.role))return response({error:"Login akun VEXEL GAMES diperlukan."},401,origin);
          const body=await request.json().catch(()=>({}));
          const rooms=Array.isArray(body.rooms)?body.rooms.slice(0,30):[];
          let claimed=0;
          for(const item of rooms){
            const code=String(item?.code||"").replace(/[^A-Z0-9]/gi,"").slice(0,6);
            const hostToken=String(item?.token||"").slice(0,100);
            if(!code||!hostToken)continue;
            const result=await env.DB.prepare("UPDATE quiz_rooms SET owner_sub=? WHERE code=? AND host_token=? AND expires_at>? AND (owner_sub IS NULL OR owner_sub=?)").bind(account.sub,code,hostToken,new Date().toISOString(),account.sub).run();
            claimed+=result.meta?.changes||0;
          }
          return response({success:true,claimed},200,origin);
        }
        if (pathname === "/quiz/my-rooms" && request.method === "GET") {
          const token=String(request.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");
          const account=await verifyGoogleSession(token,env.AUTH_SECRET);
          if(!account||!["player","admin"].includes(account.role))return response({error:"Login akun VEXEL GAMES diperlukan untuk melihat Room Anda."},401,origin);
          const now=new Date().toISOString(),activeSince=new Date(Date.now()-45000).toISOString();
          const found=await env.DB.prepare("SELECT r.code,r.room_name AS roomName,r.host_name AS hostName,r.status,r.created_at AS createdAt,r.expires_at AS expiresAt,r.class_level AS classLevel,r.subject,r.host_token AS token,(SELECT COUNT(*) FROM quiz_room_players p WHERE p.room_code=r.code AND p.role='player') AS playerCount,CASE WHEN h.last_seen>=? THEN 1 ELSE 0 END AS hostOnline FROM quiz_rooms r JOIN quiz_room_players h ON h.room_code=r.code AND h.role='host' WHERE r.owner_sub=? AND r.expires_at>? ORDER BY r.created_at DESC LIMIT 50").bind(activeSince,account.sub,now).all();
          return response({success:true,rooms:found.results||[]},200,origin);
        }
        if (pathname === "/quiz/create" && request.method === "POST") {
          const body=await request.json().catch(()=>({}));
          const accountToken=String(request.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");
          const account=accountToken?await verifyGoogleSession(accountToken,env.AUTH_SECRET):null;
          const ownerSub=account&&["player","admin"].includes(account.role)?account.sub:null;
          const classId=String(body.classId||"").trim().slice(0,80);
          const hostName=String(body.hostName||"").trim().replace(/[<>]/g,"").slice(0,20);
          const roomName=String(body.roomName||"").trim().replace(/[<>]/g,"").slice(0,36)||"Kuis VEXEL";
          const packId=String(body.packId||"").trim().slice(0,80);
          const classLevel=String(body.classLevel||"").trim().slice(0,20);
          const subject=String(body.subject||"").trim().replace(/[<>]/g,"").slice(0,80);
          if(!hostName) return response({error:"Nama host wajib diisi."},400,origin);
          if(!packId||!classLevel||!subject) return response({error:"Paket soal, kelas, dan mata pelajaran wajib diatur."},400,origin);
          if(classId){
            if(!ownerSub)return response({error:"Login akun guru diperlukan untuk membuat permainan dari kelas."},401,origin);
            const ownedClass=await env.DB.prepare("SELECT id FROM quiz_classes WHERE id=? AND owner_sub=?").bind(classId,ownerSub).first();
            if(!ownedClass)return response({error:"Kelas tidak ditemukan atau bukan milik akun guru ini."},403,origin);
          }
          const durationMinutes=null;
          await env.DB.prepare("CREATE TABLE IF NOT EXISTS quiz_room_settings (room_code TEXT PRIMARY KEY, question_order TEXT NOT NULL DEFAULT 'ordered', allow_late_join INTEGER NOT NULL DEFAULT 1)").run();
          await env.DB.prepare("CREATE TABLE IF NOT EXISTS quiz_attack_asset_ready (room_code TEXT NOT NULL, player_id TEXT NOT NULL, asset_version TEXT NOT NULL, ready_at TEXT NOT NULL, PRIMARY KEY(room_code,player_id))").run();
          await env.DB.prepare("CREATE TABLE IF NOT EXISTS quiz_attack_health (room_code TEXT NOT NULL, player_id TEXT NOT NULL, hp INTEGER NOT NULL DEFAULT 500, ko_until TEXT, PRIMARY KEY(room_code,player_id))").run();
          try { await env.DB.prepare("ALTER TABLE quiz_room_settings ADD COLUMN allow_late_join INTEGER NOT NULL DEFAULT 1").run(); } catch (_) {}
          const questionOrderMode=String(body.questionOrder||"ordered")==="random"?"random":"ordered";
          const allowLateJoin=body.allowLateJoin===false?0:1;
          const allowedGameModes=["race","attack","plane"];
          const gameMode=allowedGameModes.includes(String(body.gameMode||""))?String(body.gameMode):"race";
          const pack=await env.DB.prepare("SELECT id,questions_json FROM quiz_question_bank WHERE id=?").bind(packId).first();
          if(!pack) return response({error:"Paket soal yang dipilih tidak ditemukan di Bank Soal."},404,origin);
          let sourceQuestions=[];
          try { sourceQuestions=JSON.parse(pack.questions_json||"[]"); } catch (_) { sourceQuestions=[]; }
          if(!Array.isArray(sourceQuestions)||!sourceQuestions.length) return response({error:"Paket soal kosong atau tidak valid."},409,origin);
          const requestedIndices=Array.isArray(body.selectedQuestionIndices)?body.selectedQuestionIndices:null;
          const selectedIndices=requestedIndices===null?sourceQuestions.map((_,i)=>i):[...new Set(requestedIndices.map(Number).filter(i=>Number.isInteger(i)&&i>=0&&i<sourceQuestions.length))].sort((x,y)=>x-y);
          if(!selectedIndices.length) return response({error:"Pilih minimal satu pertanyaan sebelum membuat room."},400,origin);
          const selectedQuestionsJson=JSON.stringify(selectedIndices.map(i=>sourceQuestions[i]));
          try { await env.DB.prepare("ALTER TABLE quiz_rooms ADD COLUMN selected_questions_json TEXT").run(); } catch (_) {}
          const now=new Date().toISOString(), expiry=new Date(Date.now()+24*60*60*1000).toISOString();
          const requestedStart=body.scheduledAt?new Date(body.scheduledAt):new Date(now);
          if(!Number.isFinite(requestedStart.getTime())||requestedStart.getTime()<Date.now()-30000||requestedStart.toISOString()>=expiry) return response({error:"Waktu mulai harus sekarang atau waktu mendatang sebelum pukul 00.00 WIB."},400,origin);
          const startAt=requestedStart.toISOString();
          let code="",saved=false,hostToken=randomString(24),shareToken="";
          for(let attempt=0;attempt<20&&!saved;attempt++){
            const codeRandom = new Uint32Array(1);
            crypto.getRandomValues(codeRandom);
            code = String(codeRandom[0] % 1000000).padStart(6,"0");
            // Satu angka dipakai sebagai kode room sekaligus token tautan.
            shareToken = code;
            const tokenUsed = await env.DB.prepare("SELECT code FROM quiz_rooms WHERE share_token=?").bind(shareToken).first();
            if(tokenUsed) continue;
            try{
              await env.DB.prepare("INSERT INTO quiz_rooms(code,room_name,host_name,host_token,status,created_at,updated_at,expires_at,pack_id,class_level,subject,duration_minutes,owner_sub,start_at,game_mode,class_id,share_token,selected_questions_json) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").bind(code,roomName,hostName,hostToken,"waiting",now,now,expiry,packId,classLevel,subject,durationMinutes,ownerSub,startAt,gameMode,classId||null,shareToken,selectedQuestionsJson).run();
              saved=true;
            }catch(e){ if(attempt===19) throw e; }
          }
          if(!saved) return response({error:"Token link unik belum berhasil dibuat. Coba lagi."},503,origin);
          await env.DB.prepare("INSERT INTO quiz_room_settings(room_code,question_order,allow_late_join) VALUES(?,?,?)").bind(code,questionOrderMode,allowLateJoin).run();
          const playerId="qp_"+randomString(12);

          await env.DB.prepare("INSERT INTO quiz_room_players(id,room_code,player_name,role,session_token,joined_at,last_seen) VALUES(?,?,?,?,?,?,?)").bind(playerId,code,hostName,"host",hostToken,now,now).run();
          await notifyQuizRoom(env, code, "created");
          return response({success:true,code,token:hostToken,shareToken,role:"host"},201,origin);
        }
        if (pathname === "/quiz/join" && request.method === "POST") {
          const body=await request.json().catch(()=>({}));
          const code=String(body.code||"").toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,6);
          const shareToken=String(body.shareToken||"").trim().slice(0,100);
          let playerName=String(body.playerName||"").trim().replace(/[<>]/g,"").replace(/\s+/g," ").slice(0,60);
          if(!code&&!shareToken) return response({error:"Link atau kode room wajib diisi."},400,origin);
          if(shareToken&&!/^\d{6}$/.test(shareToken)) return response({error:"Token link permainan tidak valid."},400,origin);
          const room=shareToken ? await env.DB.prepare("SELECT code,status,expires_at,start_at AS startAt,class_id AS classId,COALESCE(game_mode,'competition') AS gameMode FROM quiz_rooms WHERE share_token=?").bind(shareToken).first() : await env.DB.prepare("SELECT code,status,expires_at,start_at AS startAt,class_id AS classId,COALESCE(game_mode,'competition') AS gameMode FROM quiz_rooms WHERE code=?").bind(code).first();
          if(!room||room.expires_at<=new Date().toISOString()) return response({error:"Room tidak ditemukan atau sudah kedaluwarsa."},404,origin);
          if(room.classId){
            const accountSession=await verifyGoogleSession(suppliedToken,env.AUTH_SECRET);
            if(!accountSession||!["player","admin"].includes(accountSession.role))return response({error:"Login akun siswa diperlukan untuk masuk ke permainan kelas."},401,origin);
            const membership=await env.DB.prepare("SELECT student_nickname AS nickname FROM quiz_class_members WHERE class_id=? AND student_sub=?").bind(room.classId,accountSession.sub).first();
            if(!membership)return response({error:"Kamu bukan anggota kelas ini. Hanya siswa yang terdaftar di kelas guru yang dapat bergabung."},403,origin);
            playerName=String(membership.nickname||"").trim().slice(0,60);
            if(playerName.length<3)return response({error:"Profil siswa belum memiliki nama yang valid."},400,origin);
          }else if(playerName.length<3){
            return response({error:"Nama lengkap (minimal 3 karakter) wajib diisi."},400,origin);
          }
          const joinSetting=await env.DB.prepare("SELECT allow_late_join AS allowLateJoin FROM quiz_room_settings WHERE room_code=?").bind(room.code).first();
          const allowLateJoin=Number(joinSetting?.allowLateJoin??1)===1;
          if(room.status!=="waiting"&&!(room.status==="started"&&allowLateJoin)) return response({error:"Room sudah dimulai dan dikunci oleh guru. Peserta baru tidak bisa bergabung."},409,origin);
          if(room.startAt&&room.startAt>new Date().toISOString()) return response({error:"Tugas belum dimulai. Silakan bergabung sesuai jadwal yang ditentukan guru."},409,origin);
          // Gunakan kode room hasil resolusi token atau kode manual untuk seluruh proses berikutnya.
          const roomCode=String(room.code||"");
          const duplicate=await env.DB.prepare("SELECT id FROM quiz_room_players WHERE room_code=? AND lower(player_name)=lower(?)").bind(roomCode,playerName).first();
          if(duplicate) return response({error:"Nama tersebut sudah digunakan di room ini."},409,origin);
          const token=randomString(24),now=new Date().toISOString();
          const inserted=await env.DB.prepare("INSERT INTO quiz_room_players(id,room_code,player_name,role,session_token,joined_at,last_seen) SELECT ?,?,?, 'player',?,?,? WHERE (SELECT COUNT(*) FROM quiz_room_players WHERE room_code=?)<41 AND ((SELECT status FROM quiz_rooms WHERE code=?)='waiting' OR ((SELECT status FROM quiz_rooms WHERE code=?)='started' AND ?=1))").bind("qp_"+randomString(12),roomCode,playerName,token,now,now,roomCode,roomCode,roomCode,allowLateJoin?1:0).run();
          if(!inserted.meta?.changes) return response({error:"Room sudah penuh atau baru saja dimulai."},409,origin);
          if(room.gameMode==="attack") await env.DB.prepare("INSERT INTO quiz_attack_health(room_code,player_id,hp,ko_until) SELECT room_code,id,500,NULL FROM quiz_room_players WHERE room_code=? AND role='player' AND id=(SELECT id FROM quiz_room_players WHERE room_code=? AND session_token=?) ON CONFLICT(room_code,player_id) DO NOTHING").bind(roomCode,roomCode,token).run();
          await env.DB.prepare("UPDATE quiz_rooms SET updated_at=? WHERE code=?").bind(now,roomCode).run();
          await notifyQuizRoom(env, roomCode, "joined");
          return response({success:true,code:roomCode,token,role:"player",playerName},201,origin);
        }
        if (pathname === "/quiz/room" && request.method === "GET") {
          const code=String(new URL(request.url).searchParams.get("code")||"").toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,6);
          const token=String(request.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");
          const viewer=await env.DB.prepare("SELECT id,role FROM quiz_room_players WHERE room_code=? AND session_token=?").bind(code,token).first();
          if(!viewer)return response({error:"Sesi room tidak valid."},401,origin);
          const room=await env.DB.prepare("SELECT code,room_name AS roomName,host_name AS hostName,status,created_at AS createdAt,expires_at AS expiresAt,pack_id AS packId,selected_questions_json AS selectedQuestionsJson,class_level AS classLevel,subject,start_at AS scheduledAt,started_at AS startedAt,COALESCE(game_mode,'competition') AS gameMode FROM quiz_rooms WHERE code=?").bind(code).first();
          if(!room) return response({error:"Room tidak ditemukan."},404,origin);
          const pack=room.packId?await env.DB.prepare("SELECT questions_json FROM quiz_question_bank WHERE id=?").bind(room.packId).first():null;
          let allQuestions=JSON.parse(pack?.questions_json||"[]");
          if(room.selectedQuestionsJson){try{const chosen=JSON.parse(room.selectedQuestionsJson);if(Array.isArray(chosen)&&chosen.length)allQuestions=chosen;}catch(_){}}
          // quiz_room_settings dibuat saat room dibuat; hindari DDL pada setiap refresh room.
           
          const setting=await env.DB.prepare("SELECT question_order AS questionOrder,allow_late_join AS allowLateJoin FROM quiz_room_settings WHERE room_code=?").bind(code).first();
          const questionOrderMode=setting?.questionOrder==="random"?"random":"ordered";
          room.questionOrder=questionOrderMode;
          room.allowLateJoin=Number(setting?.allowLateJoin??1)===1;
          const rawPeople=await env.DB.prepare("SELECT p.id,p.player_name AS name,p.role,p.joined_at AS joinedAt,p.score,p.game_score AS gameScore,p.submitted_at AS submittedAt,(SELECT COUNT(*) FROM quiz_question_answers a WHERE a.room_code=p.room_code AND a.player_id=p.id) AS answeredCount,(SELECT COUNT(*) FROM quiz_question_answers a WHERE a.room_code=p.room_code AND a.player_id=p.id AND a.is_correct=1) AS correctCount,(SELECT COUNT(*)*10 FROM quiz_attack_events e WHERE e.room_code=p.room_code AND e.target_id=p.id AND e.event_type='hit') AS attackPenalty FROM quiz_room_players p WHERE p.room_code=? ORDER BY CASE p.role WHEN 'host' THEN 0 ELSE 1 END,p.joined_at").bind(code).all();
          const people=(rawPeople.results||[]).map(p=>{
            const answeredCount=Number(p.answeredCount||0),correctCount=Number(p.correctCount||0);
            const baseScore=allQuestions.length?Math.round(correctCount*100/allQuestions.length):0;
            const score=room.gameMode==="attack"?Math.max(0,Number(p.gameScore??p.score??0)):baseScore;
            return {...p,answeredCount,completed:p.role==="player"&&answeredCount>=allQuestions.length,score};
          });
          const studentCount=people.filter(p=>p.role==="player").length;
          const me=people.find(p=>p.id===viewer.id);
          const myProgress=viewer.role==="player"?Number(me?.answeredCount||0):0;
          const myCompleted=viewer.role==="player"&&myProgress>=allQuestions.length;
          const myScore=Number(me?.score||0);
          const myGameScore=Number(me?.game_score??me?.score??0);
          const myExamScore=me?.exam_score==null?null:Number(me.exam_score);
          const resultSubmitted=!!me?.result_submitted_at;
          let questions=[];
          let cachedQuestions=[];
          if(viewer.role==="player"){
            const order=await quizPlayerOrder(env,code,viewer.id,allQuestions,questionOrderMode);
            if(room.status==="started"&&!myCompleted&&myProgress<allQuestions.length){
              const params=new URL(request.url).searchParams;
              const needsCache=params.get("includeQuestionCache")==="1";
              const clientHasCache=params.get("hasQuestionCache")==="1";
              const deferCache=params.get("deferQuestionCache")==="1";
              // Saat belum menekan layar penuh, jangan unduh paket soal lengkap dulu.
              if(!needsCache&&!clientHasCache&&!deferCache)questions=[quizPresentQuestion(allQuestions,order,myProgress,false)];
              // Paket lengkap berisi soal dan opsi saja. Kunci jawaban tetap di server.
              if(needsCache)cachedQuestions=order.questionOrder.map((_,i)=>quizPresentQuestion(allQuestions,order,i,room.gameMode!=="attack")).filter(Boolean);
            }
            if(room.status==="completed")questions=order.questionOrder.map((_,i)=>quizPresentQuestion(allQuestions,order,i,true)).filter(Boolean);
          }else if(room.status==="completed"){
            questions=allQuestions.map((q,i)=>({index:i,question:q.question,options:q.options,correct:Number(q.correct),explanation:String(q.explanation||q.explain||"")}));
          }
          const answerCount=people.filter(p=>p.role==="player").reduce((sum,p)=>sum+Number(p.answeredCount||0),0);
          let attack={shields:[],myChoices:[],events:[]};
          if(room.gameMode==="attack"){
            const shieldRows=await env.DB.prepare("SELECT player_id AS playerId,shields FROM quiz_attack_state WHERE room_code=? AND player_id=?").bind(code,viewer.id).all();
            const choiceRows=await env.DB.prepare("SELECT milestone,power_type AS powerType,target_id AS targetId FROM quiz_attack_choices WHERE room_code=? AND player_id=? ORDER BY milestone").bind(code,viewer.id).all();
            const eventRows=await env.DB.prepare("SELECT e.id,e.actor_id AS actorId,a.player_name AS actorName,e.target_id AS targetId,t.player_name AS targetName,e.milestone,e.event_type AS eventType,e.created_at AS createdAt FROM quiz_attack_events e JOIN quiz_room_players a ON a.id=e.actor_id JOIN quiz_room_players t ON t.id=e.target_id WHERE e.room_code=? ORDER BY e.created_at DESC LIMIT 8").bind(code).all();
            attack={shields:shieldRows.results||[],myChoices:choiceRows.results||[],events:(eventRows.results||[]).reverse()};
          }
          return response({success:true,room,questions,cachedQuestions,players:people,answerCount,studentCount,questionCount:allQuestions.length,myProgress,myCompleted,myScore,myGameScore,myExamScore,resultSubmitted,viewerRole:viewer.role,viewerPlayerId:viewer.id,attack},200,origin);
        }
        if (pathname === "/quiz/arena" && request.method === "GET") {
          const url=new URL(request.url);
          const code=String(url.searchParams.get("code")||"").toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,6);
          const token=String(request.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");
          const viewer=await env.DB.prepare("SELECT id,role FROM quiz_room_players WHERE room_code=? AND session_token=?").bind(code,token).first();
          if(!viewer)return response({error:"Sesi room tidak valid."},401,origin);
          const room=await env.DB.prepare("SELECT status,COALESCE(game_mode,'competition') AS gameMode,pack_id AS packId FROM quiz_rooms WHERE code=?").bind(code).first();
          if(!room)return response({error:"Room tidak ditemukan."},404,origin);
          if(room.gameMode!=="attack")return response({error:"Endpoint arena hanya untuk mode Serang dan Bertahan."},409,origin);
          const nowIso=new Date().toISOString();
          const since=String(url.searchParams.get("since")||"");
          const sinceId=String(url.searchParams.get("eventId")||"");
          if(url.searchParams.get("eventsOnly")==="1"&&since){
            const [rows,shields,choices,health]=await Promise.all([
              env.DB.prepare("SELECT e.id,e.actor_id AS actorId,a.player_name AS actorName,e.target_id AS targetId,t.player_name AS targetName,e.milestone,e.event_type AS eventType,e.created_at AS createdAt FROM quiz_attack_events e JOIN quiz_room_players a ON a.id=e.actor_id JOIN quiz_room_players t ON t.id=e.target_id WHERE e.room_code=? AND (e.created_at>? OR (e.created_at=? AND e.id>?)) ORDER BY e.created_at,e.id LIMIT 40").bind(code,since,since,sinceId).all(),
              env.DB.prepare("SELECT player_id AS playerId,shields FROM quiz_attack_state WHERE room_code=? AND player_id=?").bind(code,viewer.id).all(),
              env.DB.prepare("SELECT milestone,power_type AS powerType,target_id AS targetId FROM quiz_attack_choices WHERE room_code=? AND player_id=? ORDER BY milestone").bind(code,viewer.id).all(),
              env.DB.prepare("SELECT player_id AS playerId,CASE WHEN ko_until IS NOT NULL AND ko_until<=? THEN 500 ELSE hp END AS hp,CASE WHEN ko_until IS NOT NULL AND ko_until<=? THEN NULL ELSE ko_until END AS koUntil FROM quiz_attack_health WHERE room_code=?").bind(nowIso,nowIso,code).all()
            ]);
            return response({success:true,eventsOnly:true,events:rows.results||[],shields:shields.results||[],myChoices:choices.results||[],health:health.results||[]},200,origin);
          }
          const pack=await env.DB.prepare("SELECT questions_json FROM quiz_question_bank WHERE id=?").bind(room.packId||"").first();
          const questionCount=JSON.parse(pack?.questions_json||"[]").length;
          const healthRows=await env.DB.prepare("SELECT player_id AS playerId,CASE WHEN ko_until IS NOT NULL AND ko_until<=? THEN 500 ELSE hp END AS hp,CASE WHEN ko_until IS NOT NULL AND ko_until<=? THEN NULL ELSE ko_until END AS koUntil FROM quiz_attack_health WHERE room_code=?").bind(nowIso,nowIso,code).all();
          const healthByPlayer=new Map((healthRows.results||[]).map(row=>[String(row.playerId),row]));
          const rawPeople=await env.DB.prepare("SELECT p.id,p.player_name AS name,p.role,p.score,p.game_score AS gameScore,p.submitted_at AS submittedAt,(SELECT COUNT(*) FROM quiz_question_answers a WHERE a.room_code=p.room_code AND a.player_id=p.id) AS answeredCount,(SELECT COUNT(*) FROM quiz_question_answers a WHERE a.room_code=p.room_code AND a.player_id=p.id AND a.is_correct=1) AS correctCount,(SELECT COUNT(*)*10 FROM quiz_attack_events e WHERE e.room_code=p.room_code AND e.target_id=p.id AND e.event_type='hit') AS attackPenalty FROM quiz_room_players p WHERE p.room_code=? ORDER BY CASE p.role WHEN 'host' THEN 0 ELSE 1 END,p.joined_at").bind(code).all();
          const players=(rawPeople.results||[]).map(p=>{
            const answeredCount=Number(p.answeredCount||0),correctCount=Number(p.correctCount||0),health=healthByPlayer.get(String(p.id));
            const baseScore=questionCount?Math.round(correctCount*100/questionCount):0;
            return {...p,answeredCount,completed:p.role==="player"&&answeredCount>=questionCount,hp:Number(health?.hp??500),koUntil:health?.koUntil||null,score:Math.max(0,Number(p.gameScore??p.score??0))};
          });
          const me=players.find(p=>p.id===viewer.id);
          const myProgress=viewer.role==="player"?Number(me?.answeredCount||0):0;
          const shieldRows=await env.DB.prepare("SELECT player_id AS playerId,shields FROM quiz_attack_state WHERE room_code=? AND player_id=?").bind(code,viewer.id).all();
          const choiceRows=await env.DB.prepare("SELECT milestone,power_type AS powerType,target_id AS targetId FROM quiz_attack_choices WHERE room_code=? AND player_id=? ORDER BY milestone").bind(code,viewer.id).all();
          const eventRows=await env.DB.prepare("SELECT e.id,e.actor_id AS actorId,a.player_name AS actorName,e.target_id AS targetId,t.player_name AS targetName,e.milestone,e.event_type AS eventType,e.created_at AS createdAt FROM quiz_attack_events e JOIN quiz_room_players a ON a.id=e.actor_id JOIN quiz_room_players t ON t.id=e.target_id WHERE e.room_code=? ORDER BY e.created_at DESC LIMIT 8").bind(code).all();
          return response({success:true,room:{status:room.status,gameMode:room.gameMode},players,questionCount,myProgress,myCompleted:viewer.role==="player"&&myProgress>=questionCount,myScore:Number(me?.score||0),viewerPlayerId:viewer.id,attack:{shields:shieldRows.results||[],health:healthRows.results||[],myChoices:choiceRows.results||[],events:(eventRows.results||[]).reverse()}},200,origin);
        }
        if (pathname === "/quiz/heartbeat" && request.method === "POST") {
          const body=await request.json().catch(()=>({}));
          const code=String(body.code||"").toUpperCase().slice(0,6);
          const token=String(request.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");
          if(!token) return response({error:"Sesi room tidak ditemukan."},401,origin);
          const touched=await env.DB.prepare("UPDATE quiz_room_players SET last_seen=? WHERE room_code=? AND session_token=?").bind(new Date().toISOString(),code,token).run();
          if(!touched.meta?.changes) return response({error:"Sesi peserta tidak valid."},401,origin);
          return response({success:true},200,origin);
        }
        if (pathname === "/quiz/submit-result" && request.method === "POST") {
          const body=await request.json().catch(()=>({}));
          const code=String(body.code||"").replace(/[^0-9]/g,"").slice(0,6);
          const token=String(request.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");
          await env.DB.prepare("ALTER TABLE quiz_room_players ADD COLUMN exam_score INTEGER").run().catch(()=>{});
          await env.DB.prepare("ALTER TABLE quiz_room_players ADD COLUMN game_score INTEGER").run().catch(()=>{});
          await env.DB.prepare("ALTER TABLE quiz_room_players ADD COLUMN result_submitted_at TEXT").run().catch(()=>{});
          const member=await env.DB.prepare("SELECT p.id,p.role,p.submitted_at AS submittedAt,p.exam_score AS examScore,p.game_score AS gameScore,p.result_submitted_at AS resultSubmittedAt,r.pack_id AS packId FROM quiz_room_players p JOIN quiz_rooms r ON r.code=p.room_code WHERE p.room_code=? AND p.session_token=?").bind(code,token).first();
          if(!member||member.role!=="player")return response({error:"Sesi peserta tidak valid."},403,origin);
          if(!member.submittedAt)return response({error:"Selesaikan seluruh soal terlebih dahulu."},409,origin);
          const pack=await env.DB.prepare("SELECT questions_json FROM quiz_question_bank WHERE id=?").bind(member.packId).first();
          const total=JSON.parse(pack?.questions_json||"[]").length;
          const counts=await env.DB.prepare("SELECT COUNT(*) AS answered,SUM(is_correct) AS correct FROM quiz_question_answers WHERE room_code=? AND player_id=?").bind(code,member.id).first();
          if(Number(counts?.answered||0)!==total||!total)return response({error:"Data jawaban belum lengkap. Nilai belum dapat dikirim."},409,origin);
          const verifiedGrade=Math.round(Number(counts.correct||0)*100/total);
          const sentGrade=Number(body.examScore);
          if(!Number.isInteger(sentGrade)||sentGrade<0||sentGrade>100||sentGrade!==verifiedGrade)return response({error:"Nilai lokal tidak cocok dengan hasil verifikasi server. Muat ulang hasil untuk menyinkronkan nilai."},409,origin);
          const now=new Date().toISOString();
          await env.DB.prepare("UPDATE quiz_room_players SET exam_score=?,result_submitted_at=COALESCE(result_submitted_at,?) WHERE id=?").bind(verifiedGrade,now,member.id).run();
          const saved=await env.DB.prepare("SELECT exam_score AS examScore,game_score AS gameScore,result_submitted_at AS resultSubmittedAt FROM quiz_room_players WHERE id=?").bind(member.id).first();
          if(Number(saved?.examScore)!==verifiedGrade||!saved?.resultSubmittedAt)return response({error:"Nilai belum berhasil dikonfirmasi server. Silakan coba lagi."},503,origin);
          return response({success:true,examScore:Number(saved.examScore),gameScore:Number(saved.gameScore??0),resultSubmitted:true},200,origin);
        }
        if (pathname === "/quiz/race-sync" && request.method === "POST") {
          const body=await request.json().catch(()=>({}));
          const code=String(body.code||"").replace(/[^0-9]/g,"").slice(0,6);
          const token=String(request.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");
          const answers=Array.isArray(body.answers)?body.answers.slice(0,40):[];
          if(!code||!token||!answers.length)return response({error:"Data sinkronisasi balapan tidak lengkap."},400,origin);
          const member=await env.DB.prepare("SELECT p.id,p.role,p.score,p.game_score AS gameScore,p.submitted_at AS submittedAt,r.status,r.pack_id AS packId,r.selected_questions_json AS selectedQuestionsJson,r.game_mode AS gameMode FROM quiz_room_players p JOIN quiz_rooms r ON r.code=p.room_code WHERE p.room_code=? AND p.session_token=?").bind(code,token).first();
          if(!member||member.role!=="player")return response({error:"Sesi peserta tidak valid."},403,origin);
          if(member.gameMode!=="race")return response({error:"Sinkronisasi ini hanya untuk Balapan Siput."},400,origin);
          if(member.status!=="started"&&!member.submittedAt)return response({error:"Balapan sudah selesai untuk akun ini."},409,origin);
          const pack=await env.DB.prepare("SELECT questions_json FROM quiz_question_bank WHERE id=?").bind(member.packId).first();
          let all=JSON.parse(pack?.questions_json||"[]");
          if(member.selectedQuestionsJson){try{const chosen=JSON.parse(member.selectedQuestionsJson);if(Array.isArray(chosen)&&chosen.length)all=chosen;}catch(_){}}
          if(!all.length)return response({error:"Paket soal tidak ditemukan."},404,origin);
          if(member.submittedAt){
            const saved=await env.DB.prepare("SELECT COUNT(*) AS answered,SUM(is_correct) AS correct FROM quiz_question_answers WHERE room_code=? AND player_id=?").bind(code,member.id).first();
            // Jangan menganggap hasil final valid jika penanda submitted_at tersimpan
            // tetapi sebagian jawaban belum masuk. Izinkan sinkronisasi melengkapi data.
            if(Number(saved?.answered||0)>=all.length){
              return response({success:true,saved:true,progress:Number(saved?.answered||0),total:all.length,completed:true,score:Number(member.score??member.gameScore??0),correctCount:Number(saved?.correct||0),roomCompleted:member.status==="completed"},200,origin);
            }
          }
          await env.DB.prepare("CREATE TABLE IF NOT EXISTS quiz_room_settings (room_code TEXT PRIMARY KEY, question_order TEXT NOT NULL DEFAULT 'ordered')").run();
          const setting=await env.DB.prepare("SELECT question_order AS questionOrder FROM quiz_room_settings WHERE room_code=?").bind(code).first();
          const mode=setting?.questionOrder==="random"?"random":"ordered";
          const order=await quizPlayerOrder(env,code,member.id,all,mode);
          const countRow=await env.DB.prepare("SELECT COUNT(*) AS total FROM quiz_question_answers WHERE room_code=? AND player_id=?").bind(code,member.id).first();
          let progress=Number(countRow?.total||0),expected=progress;
          const now=new Date().toISOString(),statements=[];
          for(const item of answers){
            const index=Number(item?.index),selected=Number(item?.answer);
            if(!Number.isInteger(index)||!Number.isInteger(selected)||index<0)return response({error:"Format jawaban balapan tidak valid."},400,origin);
            if(index<progress)continue;
            if(index!==expected)return response({error:"Urutan jawaban tidak berurutan. Sinkronisasi dibatalkan agar nilai tetap akurat."},409,origin);
            const originalIndex=order.questionOrder[index],q=all[originalIndex];
            if(!q||selected<0||selected>=(q.options||[]).length)return response({error:"Pilihan jawaban tidak valid pada soal nomor "+(index+1)+"."},400,origin);
            const optionOrder=order.optionOrders[originalIndex]||q.options.map((_,i)=>i);
            const correct=optionOrder[selected]===Number(q.correct)?1:0;
            statements.push(env.DB.prepare("INSERT INTO quiz_question_answers(id,room_code,player_id,question_index,selected_option,is_correct,submitted_at) VALUES(?,?,?,?,?,?,?) ON CONFLICT(room_code,player_id,question_index) DO NOTHING").bind("qa_"+randomString(12),code,member.id,index,selected,correct,now));
            expected++;
          }
          if(statements.length)await env.DB.batch(statements);
          const savedCount=await env.DB.prepare("SELECT COUNT(*) AS answered,SUM(is_correct) AS correct FROM quiz_question_answers WHERE room_code=? AND player_id=?").bind(code,member.id).first();
          progress=Number(savedCount?.answered||0);
          let completed=false,score=null,roomCompleted=false;
          if(progress>=all.length){
            await env.DB.prepare("ALTER TABLE quiz_room_players ADD COLUMN game_score INTEGER").run().catch(()=>{});
            await env.DB.prepare("ALTER TABLE quiz_room_players ADD COLUMN exam_score INTEGER").run().catch(()=>{});
            await env.DB.prepare("ALTER TABLE quiz_room_players ADD COLUMN result_submitted_at TEXT").run().catch(()=>{});
            score=Math.round(Number(savedCount?.correct||0)*100/all.length);
            await env.DB.prepare("UPDATE quiz_room_players SET last_seen=?,score=?,game_score=?,exam_score=?,result_submitted_at=COALESCE(result_submitted_at,?),submitted_at=COALESCE(submitted_at,?) WHERE id=?").bind(now,score,score,score,now,now,member.id).run();
            const persisted=await env.DB.prepare("SELECT score,submitted_at AS submittedAt FROM quiz_room_players WHERE id=?").bind(member.id).first();
            if(!persisted?.submittedAt||Number(persisted.score)!==score)return response({success:false,progress,total:all.length,error:"Jawaban tersimpan, tetapi konfirmasi nilai server belum berhasil. Sinkronisasi akan dicoba kembali."},503,origin);
            completed=true;
            const remaining=await env.DB.prepare("SELECT COUNT(*) AS total FROM quiz_room_players WHERE room_code=? AND role='player' AND submitted_at IS NULL").bind(code).first();
            if(Number(remaining?.total||0)===0){
              const finished=await env.DB.prepare("UPDATE quiz_rooms SET status='completed',updated_at=? WHERE code=? AND status='started'").bind(now,code).run();
              roomCompleted=!!finished.meta?.changes;
            }
          }else{
            await env.DB.prepare("UPDATE quiz_room_players SET last_seen=? WHERE id=?").bind(now,member.id).run();
          }
          await notifyQuizRoom(env,code,completed?"player_completed":"answer_submitted");
          if(roomCompleted)await notifyQuizRoom(env,code,"completed");
          return response({success:true,saved:true,progress,total:all.length,completed,score,roomCompleted,correctCount:Number(savedCount?.correct||0)},200,origin);
        }
        if (pathname === "/quiz/answer" && request.method === "POST") {
          const body=await request.json().catch(()=>({}));
          const code=String(body.code||"").replace(/[^0-9]/g,"").slice(0,6);
          const token=String(request.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");
          await env.DB.prepare("ALTER TABLE quiz_room_players ADD COLUMN game_score INTEGER").run().catch(()=>{});
          await env.DB.prepare("ALTER TABLE quiz_room_players ADD COLUMN exam_score INTEGER").run().catch(()=>{});
          await env.DB.prepare("ALTER TABLE quiz_room_players ADD COLUMN result_submitted_at TEXT").run().catch(()=>{});
          const member=await env.DB.prepare("SELECT p.id,p.role,p.score,p.game_score AS gameScore,p.submitted_at AS submittedAt,r.status,r.pack_id AS packId,r.game_mode AS gameMode FROM quiz_room_players p JOIN quiz_rooms r ON r.code=p.room_code WHERE p.room_code=? AND p.session_token=?").bind(code,token).first();
          if(!member||member.role!=="player")return response({error:"Sesi peserta tidak valid."},403,origin);
          if(member.status!=="started"||member.submittedAt)return response({error:"Kuis sudah selesai untuk akun ini."},409,origin);
          const pack=await env.DB.prepare("SELECT questions_json FROM quiz_question_bank WHERE id=?").bind(member.packId).first();
          const all=JSON.parse(pack?.questions_json||"[]");
          await env.DB.prepare("CREATE TABLE IF NOT EXISTS quiz_room_settings (room_code TEXT PRIMARY KEY, question_order TEXT NOT NULL DEFAULT 'ordered')").run();
          const setting=await env.DB.prepare("SELECT question_order AS questionOrder FROM quiz_room_settings WHERE room_code=?").bind(code).first();
          const mode=setting?.questionOrder==="random"?"random":"ordered";
          const order=await quizPlayerOrder(env,code,member.id,all,mode);
          const progress=await env.DB.prepare("SELECT COUNT(*) AS total FROM quiz_question_answers WHERE room_code=? AND player_id=?").bind(code,member.id).first();
          const index=Number(progress?.total||0),originalIndex=order.questionOrder[index],q=all[originalIndex];
          if(!q)return response({error:"Seluruh soal sudah dikerjakan."},409,origin);
          if(member.gameMode==="attack"&&index>0){
            const requiredMilestone=Math.floor(index*10/Math.max(1,all.length));
            if(requiredMilestone>0){
              const selectedPower=await env.DB.prepare("SELECT milestone FROM quiz_attack_choices WHERE room_code=? AND player_id=? AND milestone=?").bind(code,member.id,requiredMilestone).first();
              if(!selectedPower)return response({error:"Pilih kekuatan Serang atau Bertahan terlebih dahulu sebelum menjawab soal berikutnya."},409,origin);
            }
          }
          const optionOrder=order.optionOrders[originalIndex]||q.options.map((_,i)=>i);
          const selected=Number(body.answer);
          if(!Number.isInteger(selected)||selected<0||selected>=q.options.length)return response({error:"Pilihan jawaban tidak valid."},400,origin);
          const now=new Date().toISOString(),correct=optionOrder[selected]===Number(q.correct)?1:0;
          const saved=await env.DB.prepare("INSERT INTO quiz_question_answers(id,room_code,player_id,question_index,selected_option,is_correct,submitted_at) VALUES(?,?,?,?,?,?,?) ON CONFLICT(room_code,player_id,question_index) DO NOTHING").bind("qa_"+randomString(12),code,member.id,index,selected,correct,now).run();
          if(!saved.meta?.changes)return response({error:"Jawaban soal ini sudah tersimpan. Soal berikutnya sedang dimuat."},409,origin);
          const nextProgress=index+1;
          let completed=false,score=null,roomCompleted=false;
          if(nextProgress>=all.length){
            const correctTotal=await env.DB.prepare("SELECT COUNT(*) AS total FROM quiz_question_answers WHERE room_code=? AND player_id=? AND is_correct=1").bind(code,member.id).first();
            score=Math.round(Number(correctTotal?.total||0)*100/all.length);
            const gameScore=member.gameMode==="attack"?Math.max(0,Number(member.gameScore??member.score??0)):score;
            score=gameScore;
            await env.DB.prepare("UPDATE quiz_room_players SET last_seen=?,score=?,game_score=?,submitted_at=? WHERE id=?").bind(now,gameScore,gameScore,now,member.id).run();
            // Baca ulang dari D1: jangan pernah mengirim status selesai sebelum nilai
            // dan submitted_at benar-benar dapat dibaca kembali dari penyimpanan.
            const persisted=await env.DB.prepare("SELECT score,submitted_at AS submittedAt FROM quiz_room_players WHERE id=?").bind(member.id).first();
            if(!persisted?.submittedAt || Number(persisted.score)!==score){
              return response({success:false,saved:true,completed:false,error:"Jawaban terakhir tersimpan, tetapi konfirmasi nilai dari server belum berhasil. Silakan tunggu sebentar dan muat ulang room."},503,origin);
            }
            completed=true;
            const remaining=await env.DB.prepare("SELECT COUNT(*) AS total FROM quiz_room_players WHERE room_code=? AND role='player' AND submitted_at IS NULL").bind(code).first();
            if(Number(remaining?.total||0)===0){
              const finished=await env.DB.prepare("UPDATE quiz_rooms SET status='completed',updated_at=? WHERE code=? AND status='started'").bind(now,code).run();
              roomCompleted=!!finished.meta?.changes;
            }
          }else{
            await env.DB.prepare("UPDATE quiz_room_players SET last_seen=? WHERE id=?").bind(now,member.id).run();
          }
          await notifyQuizRoom(env,code,completed?"player_completed":"answer_submitted");
          if(roomCompleted)await notifyQuizRoom(env,code,"completed");
          const nextQuestion=member.gameMode!=="race"&&!body.useQuestionCache&&!completed&&nextProgress<all.length?quizPresentQuestion(all,order,nextProgress,false):null;
          const correctCount=await env.DB.prepare("SELECT COUNT(*) AS total FROM quiz_question_answers WHERE room_code=? AND player_id=? AND is_correct=1").bind(code,member.id).first();
          return response({success:true,saved:true,progress:nextProgress,total:all.length,completed,score,roomCompleted,isCorrect:!!correct,correctCount:Number(correctCount?.total||0),nextQuestion},200,origin);
        }
        if (pathname === "/quiz/next" && request.method === "POST") {
          const body=await request.json().catch(()=>({}));
          const code=String(body.code||"").replace(/[^0-9]/g,"").slice(0,6);
          const token=String(request.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");
          const host=await env.DB.prepare("SELECT p.id,r.status,r.game_mode AS gameMode FROM quiz_room_players p JOIN quiz_rooms r ON r.code=p.room_code WHERE p.room_code=? AND p.session_token=? AND p.role='host'").bind(code,token).first();
          if(!host)return response({error:"Hanya guru/host room yang dapat melanjutkan soal."},403,origin);
          if(host.status!=="started"||host.gameMode!=="together")return response({error:"Perpindahan manual hanya berlaku pada mode Kuis Bersama."},409,origin);
          const moved=await advanceQuizRoom(env,code,true);
          if(!moved)return response({error:"Soal belum dapat dilanjutkan atau room sudah selesai."},409,origin);
          return response({success:true},200,origin);
        }
        if (pathname === "/quiz/power" && request.method === "POST") {
          const body=await request.json().catch(()=>({}));
          const code=String(body.code||"").replace(/[^0-9]/g,"").slice(0,6);
          const token=String(request.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");
          const type=String(body.powerType||"");
          const targetId=String(body.targetId||"").slice(0,100);
          const member=await env.DB.prepare("SELECT p.id,p.role,p.score,p.game_score AS gameScore,p.submitted_at AS submittedAt,r.status,r.game_mode AS gameMode FROM quiz_room_players p JOIN quiz_rooms r ON r.code=p.room_code WHERE p.room_code=? AND p.session_token=?").bind(code,token).first();
          if(!member||member.role!=="player")return response({error:"Hanya murid di dalam room yang dapat memakai kekuatan."},403,origin);
          if(member.gameMode!=="attack")return response({error:"Kekuatan ini hanya tersedia pada mode Serang & Bertahan."},409,origin);
          if(member.status!=="started"&&!(member.status==="completed"&&member.submittedAt))return response({error:"Permainan belum dimulai atau sudah selesai."},409,origin);
          if(type!=="attack"&&type!=="defend")return response({error:"Pilih Serang atau Bertahan."},400,origin);
          await env.DB.prepare("INSERT INTO quiz_attack_health(room_code,player_id,hp,ko_until) VALUES(?,?,500,NULL) ON CONFLICT(room_code,player_id) DO NOTHING").bind(code,targetId).run();
          const pack=await env.DB.prepare("SELECT r.pack_id AS packId FROM quiz_rooms r WHERE r.code=?").bind(code).first();
          const packData=await env.DB.prepare("SELECT questions_json FROM quiz_question_bank WHERE id=?").bind(pack?.packId||"").first();
          const questions=JSON.parse(packData?.questions_json||"[]");
          const progress=await env.DB.prepare("SELECT COUNT(*) AS total FROM quiz_question_answers WHERE room_code=? AND player_id=?").bind(code,member.id).first();
          const answered=Number(progress?.total||0);
          const milestone=Math.floor(answered*10/Math.max(1,questions.length));
          if(milestone<1||milestone>10||Number(body.milestone)!==milestone)return response({error:"Kekuatan baru tersedia setiap 10% progres jawaban."},409,origin);
          if(member.status==="completed"&&(answered!==questions.length||milestone!==10))return response({error:"Kesempatan kekuatan terakhir hanya tersedia setelah semua soal selesai."},409,origin);
          let target=null;
          if(type==="attack"){
            if(!targetId||targetId===member.id)return response({error:"Pilih pemain lain sebagai sasaran bom."},400,origin);
            target=await env.DB.prepare("SELECT id FROM quiz_room_players WHERE id=? AND room_code=? AND role='player'").bind(targetId,code).first();
            if(!target)return response({error:"Pemain sasaran tidak ditemukan."},404,origin);
          }
          const submittedGameScore=Number(body.gameScore);
          if(!Number.isSafeInteger(submittedGameScore)||submittedGameScore<0||submittedGameScore>1000000)return response({error:"Score permainan tidak valid."},400,origin);
          const now=new Date().toISOString();
          if(type==="attack"){
            await env.DB.prepare("UPDATE quiz_attack_health SET hp=500,ko_until=NULL WHERE room_code=? AND player_id=? AND ko_until IS NOT NULL AND ko_until<=?").bind(code,targetId,now).run();
            const targetHealth=await env.DB.prepare("SELECT hp,ko_until AS koUntil FROM quiz_attack_health WHERE room_code=? AND player_id=?").bind(code,targetId).first();
            if(targetHealth?.koUntil&&targetHealth.koUntil>now)return response({error:"Pemain tersebut sedang KO. Pilih pemain lain."},409,origin);
          }
          const choice=await env.DB.prepare("INSERT INTO quiz_attack_choices(room_code,player_id,milestone,power_type,target_id,created_at) SELECT ?,?,?,?,?,? WHERE ?<>'defend' OR NOT EXISTS (SELECT 1 FROM quiz_attack_choices WHERE room_code=? AND player_id=? AND power_type='defend') ON CONFLICT(room_code,player_id,milestone) DO NOTHING").bind(code,member.id,milestone,type,type==="attack"?targetId:null,now,type,code,member.id).run();
          if(!choice.meta?.changes)return response({error:type==="defend"?"Bertahan hanya dapat digunakan satu kali selama permainan.":"Kekuatan pada kesempatan ini sudah digunakan."},409,origin);
          await env.DB.prepare("UPDATE quiz_room_players SET score=?,game_score=?,last_seen=? WHERE id=? AND room_code=?").bind(submittedGameScore,submittedGameScore,now,member.id,code).run();
          let attackEventId=null,attackEventType="",targetHp=null,targetKoUntil=null;
          let eventActorId=member.id,eventTargetId=targetId,damage=0;
          if(type==="defend"){
            await env.DB.prepare("INSERT INTO quiz_attack_state(room_code,player_id,shields) VALUES(?,?,1) ON CONFLICT(room_code,player_id) DO UPDATE SET shields=shields+1").bind(code,member.id).run();
          }else{
            const consumed=await env.DB.prepare("UPDATE quiz_attack_state SET shields=shields-1 WHERE room_code=? AND player_id=? AND shields>0").bind(code,targetId).run();
            const reflected=!!consumed.meta?.changes;
            attackEventId="qe_"+randomString(12);
            const damagedPlayerId=reflected?member.id:targetId;
            damage=reflected?50:100;
            await env.DB.prepare("INSERT INTO quiz_attack_health(room_code,player_id,hp,ko_until) VALUES(?,?,500,NULL) ON CONFLICT(room_code,player_id) DO NOTHING").bind(code,damagedPlayerId).run();
            await env.DB.prepare("UPDATE quiz_attack_health SET hp=500,ko_until=NULL WHERE room_code=? AND player_id=? AND ko_until IS NOT NULL AND ko_until<=?").bind(code,damagedPlayerId,now).run();
            const koAt=new Date(Date.now()+3500).toISOString();
            const afterHit=await env.DB.prepare("UPDATE quiz_attack_health SET hp=MAX(0,hp-?),ko_until=CASE WHEN hp<=? THEN ? ELSE NULL END WHERE room_code=? AND player_id=? RETURNING hp,ko_until AS koUntil").bind(damage,damage,koAt,code,damagedPlayerId).first();
            targetHp=Math.max(0,Number(afterHit?.hp??500));
            targetKoUntil=afterHit?.koUntil||null;
            if(reflected){
              eventActorId=targetId;eventTargetId=member.id;
              attackEventType=targetHp===0?"reflected_ko":"reflected";
            }else{
              attackEventType=targetHp===0?"ko":"hit";
            }
            await env.DB.prepare("INSERT INTO quiz_attack_events(id,room_code,actor_id,target_id,milestone,event_type,created_at) VALUES(?,?,?,?,?,?,?)").bind(attackEventId,code,eventActorId,eventTargetId,milestone,attackEventType,now).run();
          }
          await notifyQuizRoom(env,code,"power_action",type==="attack"?{
            type:"ATTACK",eventId:attackEventId,actorId:eventActorId,targetId:eventTargetId,originalThrowerId:member.id,milestone,eventType:attackEventType,targetHp,targetKoUntil,damage,createdAt:now
          }:{type:"DEFEND",actorId:member.id,milestone,createdAt:now});
          return response({success:true,powerType:type,milestone,targetId:type==="attack"?targetId:null,gameScore:submittedGameScore,eventId:type==="attack"?attackEventId:null,targetHp,targetKoUntil},200,origin);
        }
        if (pathname === "/quiz/attack-assets-ready" && request.method === "POST") {
          const body=await request.json().catch(()=>({}));
          const code=String(body.code||"").toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,6);
          const assetVersion=String(body.assetVersion||"").slice(0,80);
          const token=String(request.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");
          if(!code||assetVersion!=="vexel-attack-assets-v1")return response({error:"Versi aset Serang dan Bertahan tidak valid."},400,origin);
          const member=await env.DB.prepare("SELECT p.id,p.role,r.status,r.game_mode AS gameMode FROM quiz_room_players p JOIN quiz_rooms r ON r.code=p.room_code WHERE p.room_code=? AND p.session_token=?").bind(code,token).first();
          if(!member)return response({error:"Sesi room tidak valid."},401,origin);
          if(member.gameMode!=="attack")return response({error:"Konfirmasi cache hanya untuk mode Serang dan Bertahan."},409,origin);
          if(!["waiting","started"].includes(member.status))return response({error:"Room sudah selesai; kesiapan aset tidak dapat diperbarui."},409,origin);

          const readyAt=new Date().toISOString();
          await env.DB.prepare("INSERT INTO quiz_attack_asset_ready(room_code,player_id,asset_version,ready_at) VALUES(?,?,?,?) ON CONFLICT(room_code,player_id) DO UPDATE SET asset_version=excluded.asset_version,ready_at=excluded.ready_at").bind(code,member.id,assetVersion,readyAt).run();
          await notifyQuizRoom(env,code,"assets_ready",{type:"ASSETS_READY",playerId:member.id,assetVersion,readyAt});
          return response({success:true,ready:true,assetVersion,readyAt},200,origin);
        }
        if (pathname === "/quiz/start" && request.method === "POST") {
          const body=await request.json().catch(()=>({}));
          const code=String(body.code||"").toUpperCase().slice(0,6);
          const token=String(request.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");
          const host=await env.DB.prepare("SELECT p.id,r.start_at AS startAt,r.pack_id AS packId FROM quiz_room_players p JOIN quiz_rooms r ON r.code=p.room_code WHERE p.room_code=? AND p.session_token=? AND p.role='host'").bind(code,token).first();
          if(!host) return response({error:"Hanya host room yang boleh memulai."},403,origin);
          if(host.startAt&&host.startAt>new Date().toISOString()) return response({error:"Kuis belum waktunya dimulai. Tunggu sampai jadwal mulai."},409,origin);
          const pack=await env.DB.prepare("SELECT questions_json FROM quiz_question_bank WHERE id=?").bind(host.packId).first();
          const questions=JSON.parse(pack?.questions_json||"[]");
          if(!questions.length)return response({error:"Paket soal kosong."},409,origin);
          const startedIso=new Date().toISOString();
          // Masa aktif room diperpanjang setelah mulai; ini hanya masa simpan room,
          // bukan batas waktu pengerjaan siswa.
          const roomExpiry=new Date(Date.now()+30*24*60*60*1000).toISOString();
          const result=await env.DB.prepare("UPDATE quiz_rooms SET status='started',started_at=?,ends_at=NULL,question_index=0,question_started_at=?,question_ends_at=NULL,expires_at=?,updated_at=? WHERE code=? AND status='waiting' AND (COALESCE(game_mode,'')<>'attack' OR EXISTS (SELECT 1 FROM quiz_room_players p WHERE p.room_code=quiz_rooms.code AND p.role='player'))").bind(startedIso,startedIso,roomExpiry,startedIso,code).run();
          if(!result.meta?.changes) return response({error:"Room sudah dimulai atau tidak tersedia."},409,origin);
          await notifyQuizRoom(env,code,"started");
          return response({success:true,status:"started"},200,origin);
        }
        if (pathname === "/quiz/leave" && request.method === "POST") {
          const body=await request.json().catch(()=>({}));
          const code=String(body.code||"").toUpperCase().slice(0,6);
          const token=String(request.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");
          const member=await env.DB.prepare("SELECT role FROM quiz_room_players WHERE room_code=? AND session_token=?").bind(code,token).first();
          if(!member) return response({success:true},200,origin);
          if(member.role==="host"){
            await env.DB.prepare("DELETE FROM quiz_room_players WHERE room_code=?").bind(code).run();
            await env.DB.prepare("DELETE FROM quiz_rooms WHERE code=?").bind(code).run();
          }else{
            await env.DB.prepare("DELETE FROM quiz_room_players WHERE room_code=? AND session_token=?").bind(code,token).run();
          }
          await notifyQuizRoom(env, code, "left");
          return response({success:true},200,origin);
        }
        return response({error:"Endpoint lobby VEXEL QUIZ tidak ditemukan."},404,origin);
      } catch(error) {
        return response({error:"Lobby gagal memproses permintaan: "+String(error.message||error).slice(0,180)},500,origin);
      }
    }

    // SOCIAL + DIRECT MESSAGE API (existing D1 database)
    if(pathname.startsWith("/admin/social/")){
      const adminOk=Boolean((env.UPLOAD_KEY&&await verifyAdminSession(suppliedToken,env.UPLOAD_KEY))||await verifyGoogleSession(suppliedToken,env.AUTH_SECRET,"admin"));
      if(!adminOk)return response({error:"Akses moderator diperlukan."},401,origin);
      if(!env.DB)return response({error:"Database belum tersedia."},503,origin);
      try{
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS social_reports (id INTEGER PRIMARY KEY AUTOINCREMENT, reporter_id TEXT NOT NULL, target_type TEXT NOT NULL, target_id TEXT NOT NULL, reason TEXT NOT NULL, created_at TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open')").run();
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS social_suspensions (user_id TEXT PRIMARY KEY, reason TEXT NOT NULL, created_at TEXT NOT NULL, admin_email TEXT)").run();
        if(pathname==="/admin/social/users"&&request.method==="GET"){
          const q=String(new URL(request.url).searchParams.get("q")||"").trim().slice(0,50);
          const rows=await env.DB.prepare("SELECT u.id,u.nickname,u.avatar_url AS avatarUrl,u.email,COALESCE((SELECT COUNT(*) FROM social_posts p WHERE p.user_id=u.id),0) AS postCount,COALESCE((SELECT COUNT(*) FROM social_follows f WHERE f.following_id=u.id),0) AS followerCount,CASE WHEN s.user_id IS NULL THEN 0 ELSE 1 END AS suspended,s.reason AS suspensionReason FROM users u LEFT JOIN social_suspensions s ON s.user_id=u.id WHERE u.role='player' AND (?='' OR u.nickname LIKE '%'||?||'%' OR u.email LIKE '%'||?||'%') ORDER BY u.id DESC LIMIT 100").bind(q,q,q).all();
          return response({success:true,players:rows.results||[]},200,origin);
        }
        const userMatch=pathname.match(/^\/admin\/social\/users\/([^/]+)\/(suspend|restore)$/);
        if(userMatch&&request.method==="POST"){
          const userId=decodeURIComponent(userMatch[1]).slice(0,64),action=userMatch[2],body=await request.json().catch(()=>({}));
          const target=await env.DB.prepare("SELECT id FROM users WHERE id=? AND role='player'").bind(userId).first();
          if(!target)return response({error:"Akun pemain tidak ditemukan."},404,origin);
          if(action==="suspend"){
            const reason=String(body.reason||"Pelanggaran pedoman komunitas").trim().slice(0,250);
            await env.DB.prepare("INSERT INTO social_suspensions(user_id,reason,created_at,admin_email) VALUES(?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET reason=excluded.reason,created_at=excluded.created_at,admin_email=excluded.admin_email").bind(userId,reason,socialNow(),ADMIN_EMAIL).run();
          }else await env.DB.prepare("DELETE FROM social_suspensions WHERE user_id=?").bind(userId).run();
          return response({success:true,suspended:action==="suspend"},200,origin);
        }
        const removeMatch=pathname.match(/^\/admin\/social\/content\/(post|comment)\/(\d+)$/);
        if(removeMatch&&request.method==="DELETE"){
          const type=removeMatch[1],id=Number(removeMatch[2]);
          if(type==="post"){
            const post=await env.DB.prepare("SELECT id FROM social_posts WHERE id=?").bind(id).first();
            if(!post)return response({error:"Postingan tidak ditemukan."},404,origin);
            await env.DB.prepare("DELETE FROM social_comments WHERE post_id=?").bind(id).run();
            await env.DB.prepare("DELETE FROM social_likes WHERE post_id=?").bind(id).run();
            await env.DB.prepare("DELETE FROM social_posts WHERE id=?").bind(id).run();
          }else{
            const result=await env.DB.prepare("DELETE FROM social_comments WHERE id=?").bind(id).run();
            if(!result.meta?.changes)return response({error:"Komentar tidak ditemukan."},404,origin);
          }
          return response({success:true,deleted:true},200,origin);
        }
        if(pathname==="/admin/social/reports"&&request.method==="GET"){
          const status=new URL(request.url).searchParams.get("status")==="all"?"all":"open";
          const rows=await env.DB.prepare("SELECT r.id,r.target_type AS targetType,r.target_id AS targetId,r.reason,r.created_at AS createdAt,r.status,u.nickname AS reporterNickname FROM social_reports r LEFT JOIN users u ON u.id=r.reporter_id WHERE (?='all' OR r.status='open') ORDER BY r.id DESC LIMIT 100").bind(status).all();
          return response({success:true,reports:rows.results||[]},200,origin);
        }
        const match=pathname.match(/^\/admin\/social\/reports\/(\d+)$/);
        if(match&&request.method==="POST"){
          const body=await request.json().catch(()=>({})),status=String(body.status||"");
          if(!["resolved","dismissed"].includes(status))return response({error:"Status harus resolved atau dismissed."},400,origin);
          const result=await env.DB.prepare("UPDATE social_reports SET status=? WHERE id=?").bind(status,Number(match[1])).run();
          if(!result.meta?.changes)return response({error:"Laporan tidak ditemukan."},404,origin);
          return response({success:true,status},200,origin);
        }
        return response({error:"Endpoint moderasi tidak ditemukan."},404,origin);
      }catch(error){return response({error:"Moderasi sosial gagal diproses."},500,origin);}
    }

    if (pathname.startsWith("/social/") || pathname.startsWith("/dm/")) {
      const playerSession = await verifyGoogleSession(suppliedToken, env.AUTH_SECRET, "player");
      if (!playerSession) return response({ error: "Login pemain diperlukan untuk menggunakan Sosial dan DM." }, 401, origin);
      if (!env.DB) return response({ error: "Database pemain belum tersedia." }, 503, origin);
      try {
        const account = await env.DB.prepare(
          "SELECT id,nickname,avatar_url AS avatarUrl FROM users WHERE google_sub=? AND role='player'"
        ).bind(playerSession.sub).first();
        if (!account || !account.nickname) return response({ error: "Lengkapi nickname profil terlebih dahulu." }, 403, origin);
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS social_suspensions (user_id TEXT PRIMARY KEY, reason TEXT NOT NULL, created_at TEXT NOT NULL, admin_email TEXT)").run();
        const suspension=await env.DB.prepare("SELECT reason FROM social_suspensions WHERE user_id=?").bind(account.id).first();
        if(suspension)return response({error:"Akses VEXEL SOCIAL akun ini sedang dibatasi moderator. Alasan: "+suspension.reason},403,origin);
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS player_presence (user_id TEXT PRIMARY KEY, last_seen TEXT NOT NULL, activity TEXT NOT NULL DEFAULT 'online')").run();
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS direct_messages (id INTEGER PRIMARY KEY AUTOINCREMENT, sender_id TEXT NOT NULL, recipient_id TEXT NOT NULL, body TEXT NOT NULL, created_at TEXT NOT NULL, read_at TEXT)").run();
        await env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_dm_pair ON direct_messages(sender_id,recipient_id,id)").run();
        await env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_dm_recipient ON direct_messages(recipient_id,read_at,id)").run();


        await env.DB.prepare("CREATE TABLE IF NOT EXISTS social_posts (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, body TEXT NOT NULL CHECK(length(body)<=500), created_at TEXT NOT NULL, updated_at TEXT NOT NULL)").run();
        await env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_social_posts_created ON social_posts(id DESC)").run();
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS social_likes (post_id INTEGER NOT NULL, user_id TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY(post_id,user_id))").run();
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS social_comments (id INTEGER PRIMARY KEY AUTOINCREMENT, post_id INTEGER NOT NULL, user_id TEXT NOT NULL, body TEXT NOT NULL CHECK(length(body)<=500), created_at TEXT NOT NULL)").run();
        await env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_social_comments_post ON social_comments(post_id,id)").run();
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS social_follows (follower_id TEXT NOT NULL, following_id TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY(follower_id,following_id), CHECK(follower_id<>following_id))").run();
        await env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_social_following ON social_follows(follower_id,created_at DESC)").run();
        await env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_social_followers ON social_follows(following_id,created_at DESC)").run();
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS social_blocks (blocker_id TEXT NOT NULL, blocked_id TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY(blocker_id,blocked_id), CHECK(blocker_id<>blocked_id))").run();
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS social_reports (id INTEGER PRIMARY KEY AUTOINCREMENT, reporter_id TEXT NOT NULL, target_type TEXT NOT NULL, target_id TEXT NOT NULL, reason TEXT NOT NULL, created_at TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open')").run();
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS social_notifications (id INTEGER PRIMARY KEY AUTOINCREMENT, recipient_id TEXT NOT NULL, actor_id TEXT NOT NULL, type TEXT NOT NULL, target_id TEXT, created_at TEXT NOT NULL, read_at TEXT)").run();
        await env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_social_notifications_recipient ON social_notifications(recipient_id,id DESC)").run();
        const socialNow = () => new Date().toISOString();
        const socialPlayer = async (id) => env.DB.prepare("SELECT id,nickname,avatar_url AS avatarUrl FROM users WHERE id=? AND role='player' AND nickname IS NOT NULL").bind(id).first();
        const socialBlocked = async (otherId) => !!(await env.DB.prepare("SELECT 1 FROM social_blocks WHERE (blocker_id=? AND blocked_id=?) OR (blocker_id=? AND blocked_id=?)").bind(account.id,otherId,otherId,account.id).first());

        if(pathname==="/social/user-posts" && request.method==="GET"){
          const url=new URL(request.url),userId=String(url.searchParams.get("userId")||account.id).slice(0,64);
          if(await socialBlocked(userId))return response({error:"Postingan pemain ini tidak tersedia."},403,origin);
          const limit=Math.min(30,Math.max(1,Number(url.searchParams.get("limit")||20)));
          const rows=await env.DB.prepare("SELECT p.id,p.body,p.created_at AS createdAt,u.id AS userId,u.nickname,u.avatar_url AS avatarUrl,(SELECT COUNT(*) FROM social_likes l WHERE l.post_id=p.id) AS likeCount,(SELECT COUNT(*) FROM social_comments c WHERE c.post_id=p.id) AS commentCount,EXISTS(SELECT 1 FROM social_likes mine WHERE mine.post_id=p.id AND mine.user_id=?) AS liked FROM social_posts p JOIN users u ON u.id=p.user_id WHERE p.user_id=? ORDER BY p.id DESC LIMIT ?").bind(account.id,userId,limit).all();
          return response({success:true,posts:rows.results||[]},200,origin);
        }
        if (pathname === "/social/posts" && request.method === "GET") {
          const url = new URL(request.url);
          const scope = url.searchParams.get("scope") === "following" ? "following" : "all";
          const requestedLimit = Number(url.searchParams.get("limit") || 10);
          const limit = Number.isFinite(requestedLimit) ? Math.min(20, Math.max(1, Math.floor(requestedLimit))) : 10;
          const requestedBefore = Number(url.searchParams.get("before") || 0);
          const before = Number.isSafeInteger(requestedBefore) && requestedBefore > 0 ? requestedBefore : 0;
          // Build only active filters so D1 placeholders always match bindings.
          const feedFilters = [
            "NOT EXISTS (SELECT 1 FROM social_blocks b WHERE (b.blocker_id=? AND b.blocked_id=p.user_id) OR (b.blocker_id=p.user_id AND b.blocked_id=?))"
          ];
          const feedBindings = [account.id, account.id];
          if (scope === "following") {
            feedFilters.push("EXISTS (SELECT 1 FROM social_follows f WHERE f.follower_id=? AND f.following_id=p.user_id)");
            feedBindings.push(account.id);
          }
          if (before > 0) {
            feedFilters.push("p.id < ?");
            feedBindings.push(before);
          }
          feedBindings.push(limit);
          const rows = await env.DB.prepare(
            "SELECT p.id,p.body,p.created_at AS createdAt,u.id AS userId,u.nickname,u.avatar_url AS avatarUrl,(SELECT COUNT(*) FROM social_likes l WHERE l.post_id=p.id) AS likeCount,(SELECT COUNT(*) FROM social_comments c WHERE c.post_id=p.id) AS commentCount,EXISTS(SELECT 1 FROM social_likes mine WHERE mine.post_id=p.id AND mine.user_id=?) AS liked FROM social_posts p JOIN users u ON u.id=p.user_id WHERE " + feedFilters.join(" AND ") + " ORDER BY p.id DESC LIMIT ?"
          ).bind(account.id, ...feedBindings).all();
          const posts = rows.results || [];
          return response({success:true,posts,nextBefore:posts.length ? posts[posts.length-1].id : null},200,origin);
        }
        if (pathname === "/social/posts" && request.method === "POST") {
          const body=await request.json().catch(()=>({}));
          const content=String(body.body||"").trim();
          if(!content||content.length>500)return response({error:"Postingan wajib diisi dan maksimal 500 karakter."},400,origin);
          const now=socialNow();
          const saved=await env.DB.prepare("INSERT INTO social_posts(user_id,body,created_at,updated_at) VALUES(?,?,?,?)").bind(account.id,content,now,now).run();
          return response({success:true,post:{id:saved.meta?.last_row_id||null,body:content,createdAt:now,userId:account.id,nickname:account.nickname}},201,origin);
        }
        const postLikeMatch=pathname.match(/^\/social\/posts\/(\d+)\/like$/);
        if(postLikeMatch && request.method==="POST"){
          const postId=Number(postLikeMatch[1]);
          const exists=await env.DB.prepare("SELECT id FROM social_posts WHERE id=?").bind(postId).first();
          if(!exists)return response({error:"Postingan tidak ditemukan."},404,origin);
          const likeOwner=await env.DB.prepare("SELECT user_id FROM social_posts WHERE id=?").bind(postId).first();
          if(likeOwner&&await socialBlocked(likeOwner.user_id))return response({error:"Postingan tidak tersedia."},403,origin);
          const old=await env.DB.prepare("SELECT 1 FROM social_likes WHERE post_id=? AND user_id=?").bind(postId,account.id).first();
          if(old){await env.DB.prepare("DELETE FROM social_likes WHERE post_id=? AND user_id=?").bind(postId,account.id).run();}
          else{
            await env.DB.prepare("INSERT INTO social_likes(post_id,user_id,created_at) VALUES(?,?,?)").bind(postId,account.id,socialNow()).run();
            const owner=await env.DB.prepare("SELECT user_id FROM social_posts WHERE id=?").bind(postId).first();
            if(owner&&owner.user_id!==account.id)await env.DB.prepare("INSERT INTO social_notifications(recipient_id,actor_id,type,target_id,created_at) VALUES(?,?,?,?,?)").bind(owner.user_id,account.id,"like",String(postId),socialNow()).run();
          }
          const count=await env.DB.prepare("SELECT COUNT(*) AS total FROM social_likes WHERE post_id=?").bind(postId).first();
          return response({success:true,liked:!old,likeCount:count?.total||0},200,origin);
        }
        const postCommentsMatch=pathname.match(/^\/social\/posts\/(\d+)\/comments$/);
        if(postCommentsMatch){
          const postId=Number(postCommentsMatch[1]);
          const post=await env.DB.prepare("SELECT user_id FROM social_posts WHERE id=?").bind(postId).first();
          if(!post)return response({error:"Postingan tidak ditemukan."},404,origin);
          if(await socialBlocked(post.user_id))return response({error:"Postingan tidak tersedia."},403,origin);
          if(request.method==="GET"){
            const rows=await env.DB.prepare("SELECT c.id,c.body,c.created_at AS createdAt,u.id AS userId,u.nickname,u.avatar_url AS avatarUrl FROM social_comments c JOIN users u ON u.id=c.user_id WHERE c.post_id=? ORDER BY c.id ASC LIMIT 100").bind(postId).all();
            return response({success:true,comments:rows.results||[]},200,origin);
          }
          if(request.method==="POST"){
            const body=await request.json().catch(()=>({}));
            const content=String(body.body||"").trim();
            if(!content||content.length>500)return response({error:"Komentar wajib diisi dan maksimal 500 karakter."},400,origin);
            const now=socialNow();
            const saved=await env.DB.prepare("INSERT INTO social_comments(post_id,user_id,body,created_at) VALUES(?,?,?,?)").bind(postId,account.id,content,now).run();
            if(post.user_id!==account.id)await env.DB.prepare("INSERT INTO social_notifications(recipient_id,actor_id,type,target_id,created_at) VALUES(?,?,?,?,?)").bind(post.user_id,account.id,"comment",String(postId),now).run();
            return response({success:true,comment:{id:saved.meta?.last_row_id||null,body:content,createdAt:now,userId:account.id,nickname:account.nickname}},201,origin);
          }
        }
        const postDeleteMatch=pathname.match(/^\/social\/posts\/(\d+)$/);
        if(postDeleteMatch && ["DELETE","PUT"].includes(request.method)){
          const postId=Number(postDeleteMatch[1]);
          const post=await env.DB.prepare("SELECT user_id FROM social_posts WHERE id=?").bind(postId).first();
          if(!post)return response({error:"Postingan tidak ditemukan."},404,origin);
          if(post.user_id!==account.id)return response({error:"Kamu hanya dapat mengubah postingan sendiri."},403,origin);
        if(request.method==="PUT"){
          const body=await request.json().catch(()=>({}));
          const content=String(body.body||"").trim();
          if(!content||content.length>500)return response({error:"Postingan wajib diisi dan maksimal 500 karakter."},400,origin);
          const updatedAt=socialNow();
          await env.DB.prepare("UPDATE social_posts SET body=?,updated_at=? WHERE id=? AND user_id=?").bind(content,updatedAt,postId,account.id).run();
          return response({success:true,post:{id:postId,body:content,updatedAt}},200,origin);
        }
        if(post.user_id!==account.id)return response({error:"Kamu hanya dapat menghapus postingan sendiri."},403,origin);
          await env.DB.prepare("DELETE FROM social_comments WHERE post_id=?").bind(postId).run();
          await env.DB.prepare("DELETE FROM social_likes WHERE post_id=?").bind(postId).run();
          await env.DB.prepare("DELETE FROM social_posts WHERE id=?").bind(postId).run();
          return response({success:true},200,origin);
        }
        const commentDeleteMatch=pathname.match(/^\/social\/comments\/(\d+)$/);
        if(commentDeleteMatch && request.method==="DELETE"){
          const commentId=Number(commentDeleteMatch[1]);
          const comment=await env.DB.prepare("SELECT user_id FROM social_comments WHERE id=?").bind(commentId).first();
          if(!comment)return response({error:"Komentar tidak ditemukan."},404,origin);
          if(comment.user_id!==account.id)return response({error:"Kamu hanya dapat menghapus komentar sendiri."},403,origin);
          await env.DB.prepare("DELETE FROM social_comments WHERE id=?").bind(commentId).run();
          return response({success:true},200,origin);
        }
        const followMatch=pathname.match(/^\/social\/follow\/([^/]+)$/);
        if(followMatch && ["POST","DELETE"].includes(request.method)){
          const otherId=decodeURIComponent(followMatch[1]).slice(0,64);
          if(otherId===account.id)return response({error:"Kamu tidak dapat mengikuti akun sendiri."},400,origin);
          const other=await socialPlayer(otherId);
          if(!other)return response({error:"Pemain tidak ditemukan."},404,origin);
          if(await socialBlocked(otherId))return response({error:"Relasi tidak tersedia karena pemblokiran akun."},403,origin);
          if(request.method==="POST"){
            const prior=await env.DB.prepare("SELECT 1 FROM social_follows WHERE follower_id=? AND following_id=?").bind(account.id,otherId).first();
            await env.DB.prepare("INSERT OR IGNORE INTO social_follows(follower_id,following_id,created_at) VALUES(?,?,?)").bind(account.id,otherId,socialNow()).run();
            if(!prior)await env.DB.prepare("INSERT INTO social_notifications(recipient_id,actor_id,type,target_id,created_at) VALUES(?,?,?,?,?)").bind(otherId,account.id,"follow",otherId,socialNow()).run();
          }else await env.DB.prepare("DELETE FROM social_follows WHERE follower_id=? AND following_id=?").bind(account.id,otherId).run();
          const state=await env.DB.prepare("SELECT 1 FROM social_follows WHERE follower_id=? AND following_id=?").bind(account.id,otherId).first();
          return response({success:true,following:!!state},200,origin);
        }
        if(pathname==="/social/search" && request.method==="GET"){
          const q=String(new URL(request.url).searchParams.get("q")||"").trim().replace(/[\\%_]/g,"").slice(0,32);
          const rows=await env.DB.prepare("SELECT u.id,u.nickname,u.avatar_url AS avatarUrl,EXISTS(SELECT 1 FROM social_follows f WHERE f.follower_id=? AND f.following_id=u.id) AS following,(SELECT COUNT(*) FROM social_follows x WHERE x.following_id=u.id) AS followerCount FROM users u WHERE u.role='player' AND u.nickname IS NOT NULL AND u.id<>? AND (?='' OR u.nickname LIKE ?) AND NOT EXISTS(SELECT 1 FROM social_blocks b WHERE (b.blocker_id=? AND b.blocked_id=u.id) OR (b.blocker_id=u.id AND b.blocked_id=?)) ORDER BY u.nickname LIMIT 50").bind(account.id,account.id,q,q?"%"+q+"%":"",account.id,account.id).all();
          return response({success:true,players:rows.results||[]},200,origin);
        }
        if(pathname==="/social/profile" && request.method==="GET"){
          const userId=String(new URL(request.url).searchParams.get("id")||"").slice(0,64);
          const target=await socialPlayer(userId);
          if(!target)return response({error:"Profil pemain tidak ditemukan."},404,origin);
          if(await socialBlocked(userId))return response({error:"Profil tidak tersedia."},403,origin);
          const counts=await env.DB.prepare("SELECT (SELECT COUNT(*) FROM social_posts WHERE user_id=?) AS postCount,(SELECT COUNT(*) FROM social_follows WHERE following_id=?) AS followerCount,(SELECT COUNT(*) FROM social_follows WHERE follower_id=?) AS followingCount,(SELECT COUNT(*) FROM social_follows WHERE follower_id=? AND following_id=?) AS isFollowing").bind(userId,userId,userId,account.id,userId).first();
          return response({success:true,profile:{...target,...counts}},200,origin);
        }
        if(pathname==="/social/followers" || pathname==="/social/following"){
          if(request.method!=="GET")return response({error:"Gunakan metode GET."},405,origin);
          const userId=String(new URL(request.url).searchParams.get("userId")||account.id).slice(0,64);
          const column=pathname.endsWith("/followers")?"following_id":"follower_id";
          const joinColumn=pathname.endsWith("/followers")?"follower_id":"following_id";
          const rows=await env.DB.prepare("SELECT u.id,u.nickname,u.avatar_url AS avatarUrl FROM social_follows f JOIN users u ON u.id=f."+joinColumn+" WHERE f."+column+"=? AND NOT EXISTS(SELECT 1 FROM social_blocks b WHERE (b.blocker_id=? AND b.blocked_id=u.id) OR (b.blocker_id=u.id AND b.blocked_id=?)) ORDER BY f.created_at DESC LIMIT 100").bind(userId,account.id,account.id).all();
          return response({success:true,players:rows.results||[]},200,origin);
        }
        if(pathname==="/social/notifications" && request.method==="GET"){
          const rows=await env.DB.prepare("SELECT n.id,n.type,n.target_id AS targetId,n.created_at AS createdAt,n.read_at AS readAt,u.id AS actorId,u.nickname,u.avatar_url AS avatarUrl FROM social_notifications n JOIN users u ON u.id=n.actor_id WHERE n.recipient_id=? ORDER BY n.id DESC LIMIT 50").bind(account.id).all();
          return response({success:true,notifications:rows.results||[]},200,origin);
        }
        if(pathname==="/social/notifications/read" && request.method==="POST"){
          await env.DB.prepare("UPDATE social_notifications SET read_at=? WHERE recipient_id=? AND read_at IS NULL").bind(socialNow(),account.id).run();
          return response({success:true},200,origin);
        }
        const blockMatch=pathname.match(/^\/social\/block\/([^/]+)$/);
        if(blockMatch && ["POST","DELETE"].includes(request.method)){
          const otherId=decodeURIComponent(blockMatch[1]).slice(0,64);
          if(otherId===account.id)return response({error:"Tidak dapat memblokir akun sendiri."},400,origin);
          if(!await socialPlayer(otherId))return response({error:"Pemain tidak ditemukan."},404,origin);
          if(request.method==="POST"){
            await env.DB.prepare("INSERT OR IGNORE INTO social_blocks(blocker_id,blocked_id,created_at) VALUES(?,?,?)").bind(account.id,otherId,socialNow()).run();
            await env.DB.prepare("DELETE FROM social_follows WHERE (follower_id=? AND following_id=?) OR (follower_id=? AND following_id=?)").bind(account.id,otherId,otherId,account.id).run();
          }else await env.DB.prepare("DELETE FROM social_blocks WHERE blocker_id=? AND blocked_id=?").bind(account.id,otherId).run();
          return response({success:true,blocked:request.method==="POST"},200,origin);
        }
        if(pathname==="/social/report" && request.method==="POST"){
          const body=await request.json().catch(()=>({}));
          const type=String(body.targetType||"").slice(0,20);
          const targetId=String(body.targetId||"").slice(0,64);
          const reason=String(body.reason||"").trim().slice(0,300);
          if(!["post","comment","user"].includes(type)||!targetId||!reason)return response({error:"Jenis, target, dan alasan laporan wajib diisi."},400,origin);
          await env.DB.prepare("INSERT INTO social_reports(reporter_id,target_type,target_id,reason,created_at) VALUES(?,?,?,?,?)").bind(account.id,type,targetId,reason,socialNow()).run();
          return response({success:true},201,origin);
        }
        if (pathname === "/social/heartbeat") {
          if (request.method !== "POST") return response({ error: "Gunakan metode POST." }, 405, origin);
          await env.DB.prepare("INSERT INTO player_presence (user_id,last_seen,activity) VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET last_seen=excluded.last_seen,activity=excluded.activity")
            .bind(account.id, new Date().toISOString(), "online").run();
          return response({ success: true }, 200, origin);
        }
        if (pathname === "/social/online" && request.method === "GET") {
          const result = await env.DB.prepare(
            "SELECT u.id,u.nickname,u.avatar_url AS avatarUrl,p.last_seen AS lastSeen FROM player_presence p JOIN users u ON u.id=p.user_id WHERE u.role='player' AND u.nickname IS NOT NULL AND u.id<>? AND p.last_seen>=? AND NOT EXISTS(SELECT 1 FROM social_blocks b WHERE (b.blocker_id=? AND b.blocked_id=u.id) OR (b.blocker_id=u.id AND b.blocked_id=?)) ORDER BY p.last_seen DESC LIMIT 100"
          ).bind(account.id, new Date(Date.now()-90000).toISOString(),account.id,account.id).all();
          return response({ success: true, players: result.results || [] }, 200, origin);
        }
        if (pathname === "/dm/inbox" && request.method === "GET") {
          const result = await env.DB.prepare(
            "SELECT u.id AS userId,u.nickname,u.avatar_url AS avatarUrl,m.body AS lastMessage,m.created_at AS lastMessageAt,m.sender_id AS lastSenderId,(SELECT COUNT(*) FROM direct_messages unread WHERE unread.sender_id=u.id AND unread.recipient_id=? AND unread.read_at IS NULL) AS unreadCount FROM direct_messages m JOIN users u ON u.id=CASE WHEN m.sender_id=? THEN m.recipient_id ELSE m.sender_id END WHERE (m.sender_id=? OR m.recipient_id=?) AND NOT EXISTS(SELECT 1 FROM social_blocks b WHERE (b.blocker_id=? AND b.blocked_id=u.id) OR (b.blocker_id=u.id AND b.blocked_id=?)) AND m.id IN (SELECT MAX(id) FROM direct_messages WHERE sender_id=? OR recipient_id=? GROUP BY CASE WHEN sender_id=? THEN recipient_id ELSE sender_id END) ORDER BY m.id DESC LIMIT 100"
          ).bind(account.id,account.id,account.id,account.id,account.id,account.id,account.id,account.id,account.id).all();
          return response({ success: true, conversations: result.results || [] }, 200, origin);
        }
        if (pathname === "/dm/messages" && request.method === "GET") {
          const otherId = String(new URL(request.url).searchParams.get("with") || "").slice(0,64);
          if (!otherId || otherId === account.id) return response({ error: "Penerima pesan tidak valid." }, 400, origin);
          if(await socialBlocked(otherId))return response({error:"Percakapan tidak tersedia karena pemblokiran akun."},403,origin);
          const other = await env.DB.prepare("SELECT id,nickname,avatar_url AS avatarUrl FROM users WHERE id=? AND role='player' AND nickname IS NOT NULL").bind(otherId).first();
          if (!other) return response({ error: "Pemain tidak ditemukan." }, 404, origin);
          const result = await env.DB.prepare(
            "SELECT id,sender_id AS senderId,recipient_id AS recipientId,body,created_at AS createdAt,read_at AS readAt FROM direct_messages WHERE (sender_id=? AND recipient_id=?) OR (sender_id=? AND recipient_id=?) ORDER BY id DESC LIMIT 100"
          ).bind(account.id,otherId,otherId,account.id).all();
          await env.DB.prepare("UPDATE direct_messages SET read_at=? WHERE sender_id=? AND recipient_id=? AND read_at IS NULL").bind(new Date().toISOString(),otherId,account.id).run();
          return response({ success: true, player: other, messages: (result.results || []).reverse() }, 200, origin);
        }
        if (pathname === "/dm/send" && request.method === "POST") {
          const body = await request.json().catch(()=>({}));
          const recipientId = String(body.recipientId || "").slice(0,64);
          const message = String(body.message || "").trim();
          if (!recipientId || recipientId === account.id) return response({ error: "Penerima pesan tidak valid." }, 400, origin);
          if (!message || message.length > 2000) return response({ error: "Pesan wajib diisi dan maksimal 2.000 karakter." }, 400, origin);
          if(await socialBlocked(recipientId))return response({error:"Pesan tidak dapat dikirim karena pemblokiran akun."},403,origin);
          const recipient = await env.DB.prepare("SELECT id FROM users WHERE id=? AND role='player' AND nickname IS NOT NULL").bind(recipientId).first();
          if (!recipient) return response({ error: "Pemain tujuan tidak ditemukan." }, 404, origin);
          const createdAt = new Date().toISOString();
          const saved = await env.DB.prepare("INSERT INTO direct_messages (sender_id,recipient_id,body,created_at) VALUES (?,?,?,?)").bind(account.id,recipientId,message,createdAt).run();
          return response({ success: true, message: { id: saved.meta?.last_row_id || null, senderId: account.id, recipientId, body: message, createdAt, readAt: null } }, 201, origin);
        }
        return response({ error: "Endpoint Sosial/DM tidak ditemukan." }, 404, origin);
      } catch (error) {
        return response({ error: "Layanan Sosial belum berhasil memproses permintaan." }, 500, origin);
      }
    }

    // DEAD CITY: penyimpanan dunia zombie per akun siswa (server-side, dunia offline dibekukan).
    if (pathname.startsWith("/zombie/")) {
      const playerSession = await verifyGoogleSession(suppliedToken, env.AUTH_SECRET, "player");
      if (!playerSession) return response({ error: "Login akun siswa diperlukan untuk menyimpan dunia zombie." }, 401, origin);
      if (!env.DB) return response({ error: "Database penyimpanan game belum tersedia." }, 503, origin);
      try {
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS zombie_worlds (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, world_number INTEGER NOT NULL, status TEXT NOT NULL CHECK(status IN ('active','archived')), save_json TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, UNIQUE(user_id,world_number))").run();
        await env.DB.prepare("CREATE UNIQUE INDEX IF NOT EXISTS idx_zombie_one_active_world ON zombie_worlds(user_id) WHERE status='active'").run();
        const account = await env.DB.prepare("SELECT id FROM users WHERE google_sub=? AND role='player'").bind(playerSession.sub).first();
        if (!account) return response({ error: "Akun siswa tidak ditemukan." }, 404, origin);
        const now = new Date().toISOString();

        if (pathname === "/zombie/save" && request.method === "GET") {
          const world = await env.DB.prepare("SELECT id,world_number AS worldNumber,save_json AS saveJson,updated_at AS updatedAt FROM zombie_worlds WHERE user_id=? AND status='active' LIMIT 1").bind(account.id).first();
          if (!world) return response({ success: true, hasSave: false, save: null }, 200, origin);
          let save;
          try { save = JSON.parse(world.saveJson); } catch (_) { return response({ error: "Data dunia tersimpan rusak dan tidak dapat dibaca." }, 500, origin); }
          return response({ success: true, hasSave: true, worldId: world.id, worldNumber: world.worldNumber, updatedAt: world.updatedAt, save }, 200, origin);
        }

        if (pathname === "/zombie/save" && request.method === "POST") {
          const body = await request.json().catch(() => ({}));
          if (!body.save || typeof body.save !== "object" || body.save.v !== 1) return response({ error: "Format penyimpanan dunia tidak valid." }, 400, origin);
          const saveJson = JSON.stringify(body.save);
          if (saveJson.length > 1800000) return response({ error: "Ukuran data dunia terlalu besar untuk disimpan." }, 413, origin);
          let world = await env.DB.prepare("SELECT id FROM zombie_worlds WHERE user_id=? AND status='active' LIMIT 1").bind(account.id).first();
          if (world) {
            await env.DB.prepare("UPDATE zombie_worlds SET save_json=?,updated_at=? WHERE id=? AND user_id=? AND status='active'").bind(saveJson,now,world.id,account.id).run();
          } else {
            const numberRow = await env.DB.prepare("SELECT COALESCE(MAX(world_number),0)+1 AS nextNumber FROM zombie_worlds WHERE user_id=?").bind(account.id).first();
            const id = "zw_" + randomString(18);
            await env.DB.prepare("INSERT INTO zombie_worlds(id,user_id,world_number,status,save_json,created_at,updated_at) VALUES(?,?,?,'active',?,?,?)").bind(id,account.id,Number(numberRow?.nextNumber||1),saveJson,now,now).run();
            world = { id };
          }
          return response({ success: true, worldId: world.id, savedAt: now }, 200, origin);
        }

        if (pathname === "/zombie/new-world" && request.method === "POST") {
          const current = await env.DB.prepare("SELECT id FROM zombie_worlds WHERE user_id=? AND status='active' LIMIT 1").bind(account.id).first();
          const numberRow = await env.DB.prepare("SELECT COALESCE(MAX(world_number),0)+1 AS nextNumber FROM zombie_worlds WHERE user_id=?").bind(account.id).first();
          const id = "zw_" + randomString(18);
          const statements = [];
          if (current) statements.push(env.DB.prepare("UPDATE zombie_worlds SET status='archived',updated_at=? WHERE id=? AND user_id=? AND status='active'").bind(now,current.id,account.id));
          statements.push(env.DB.prepare("INSERT INTO zombie_worlds(id,user_id,world_number,status,save_json,created_at,updated_at) VALUES(?,?,?,'active',?,?,?)").bind(id,account.id,Number(numberRow?.nextNumber||1),JSON.stringify({v:1,newWorld:true}),now,now));
          await env.DB.batch(statements);
          return response({ success: true, worldId: id, worldNumber: Number(numberRow?.nextNumber||1), archivedPreviousWorld: Boolean(current) }, 201, origin);
        }

        return response({ error: "Endpoint penyimpanan zombie tidak ditemukan." }, 404, origin);
      } catch (error) {
        console.error("Zombie cloud save failed:", error?.stack || error?.message || error);
        return response({ error: "Penyimpanan dunia zombie gagal diproses." }, 500, origin);
      }
    }

    if (pathname === "/auth/register" && request.method === "POST") {
      if (!env.DB || !env.AUTH_SECRET) return response({error:"Layanan pendaftaran belum tersedia."},503,origin);
      try {
        await ensurePlayerCredentialTable(env);
        try { await env.DB.prepare("ALTER TABLE users ADD COLUMN full_name TEXT NOT NULL DEFAULT ''").run(); } catch (_) {}
        try { await env.DB.prepare("ALTER TABLE users ADD COLUMN nickname_norm TEXT").run(); } catch (_) {}
        const body=await request.json();
        const fullName=String(body.fullName||"").trim().replace(/[<>]/g,"").replace(/\s+/g," ").slice(0,80);
        const nickname=String(body.nickname||"").trim();
        const password=String(body.password||"");
        if(fullName.length<3)return response({error:"Nama lengkap minimal 3 karakter."},400,origin);
        if(!/^[A-Za-z0-9_]{3,16}$/.test(nickname))return response({error:"Nickname harus 3–16 karakter dan hanya boleh memakai huruf, angka, atau garis bawah."},400,origin);
        if(password.length<8 || password.length>128)return response({error:"Password harus terdiri dari 8–128 karakter."},400,origin);
        const normalized=nickname.toLowerCase();
        const exists=await env.DB.prepare("SELECT id FROM users WHERE nickname_norm=?").bind(normalized).first();
        if(exists)return response({error:"Nickname sudah digunakan. Silakan pilih nickname lain."},409,origin);
        const id="player_"+randomString(18);
        const googleSub="local_"+id;
        const email=id+"@player.vexel.local";
        const now=new Date().toISOString();
        const salt=randomString(16);
        const passwordHash=await hashPlayerPassword(password,salt);
        await env.DB.prepare("INSERT INTO users (id,google_sub,email,display_name,full_name,avatar_url,nickname,nickname_norm,role,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)")
          .bind(id,googleSub,email,fullName,fullName,"",nickname,normalized,"player",now,now).run();
        await env.DB.prepare("INSERT INTO player_credentials (user_id,password_salt,password_hash,created_at) VALUES (?,?,?,?)")
          .bind(id,salt,passwordHash,now).run();
        const user={id,email,displayName:fullName,fullName,avatarUrl:"",nickname,role:"player"};
        const token=await issueLocalPlayerSession({google_sub:googleSub,email},env.AUTH_SECRET);
        return response({success:true,token,user},201,origin);
      } catch(error) {
        console.error("Manual player registration failed:", error?.stack || error?.message || error);
        return response({error:"Akun belum berhasil dibuat. Silakan coba lagi."},500,origin);
      }
    }
    if (pathname === "/auth/login" && request.method === "POST") {
      if (!env.DB || !env.AUTH_SECRET) return response({error:"Layanan login belum tersedia."},503,origin);
      try {
        await ensurePlayerCredentialTable(env);
        const body=await request.json();
        const nickname=String(body.nickname||"").trim();
        const password=String(body.password||"");
        if(!nickname || !password)return response({error:"Masukkan nickname dan password."},400,origin);
        const matches=await env.DB.prepare("SELECT u.id,u.google_sub,u.email,u.display_name AS displayName,u.full_name AS fullName,u.avatar_url AS avatarUrl,u.nickname,u.role,c.password_salt AS passwordSalt,c.password_hash AS passwordHash FROM users u INNER JOIN player_credentials c ON c.user_id=u.id WHERE (u.nickname_norm=? OR lower(u.full_name)=?) AND u.role='player' LIMIT 2").bind(nickname.toLowerCase(),nickname.toLowerCase()).all();
        const candidates=matches.results||[];
        if(candidates.length>1)return response({error:"Nama lengkap ini digunakan lebih dari satu akun. Silakan masuk menggunakan nickname."},409,origin);
        const row=candidates[0];
        if(!row)return response({error:"Nama/nickname atau password salah."},401,origin);
        const candidate=await hashPlayerPassword(password,row.passwordSalt);
        const a=new TextEncoder().encode(candidate),b=new TextEncoder().encode(row.passwordHash);
        let diff=a.length^b.length;for(let i=0;i<Math.min(a.length,b.length);i++)diff|=a[i]^b[i];
        if(diff)return response({error:"Nickname atau password salah."},401,origin);
        const token=await issueLocalPlayerSession({google_sub:row.google_sub,email:row.email},env.AUTH_SECRET);
        delete row.passwordSalt;delete row.passwordHash;
        return response({success:true,token,user:row},200,origin);
      } catch(error) {
        return response({error:"Login belum berhasil diproses. Silakan coba lagi."},500,origin);
      }
    }
    if (pathname === "/auth/me" && request.method === "GET") {
      const session = await verifyGoogleSession(suppliedToken, env.AUTH_SECRET);
      if (!session) return response({ error: "Sesi login tidak valid atau sudah berakhir." }, 401, origin);
      if (!env.DB) return response({ error: "Database akun belum tersedia." }, 503, origin);
      try { await env.DB.prepare("ALTER TABLE users ADD COLUMN full_name TEXT NOT NULL DEFAULT ''").run(); } catch (_) {}
      const user = await env.DB.prepare(
        "SELECT id,email,display_name AS displayName,full_name AS fullName,avatar_url AS avatarUrl,nickname,role,created_at AS createdAt FROM users WHERE google_sub=?"
      ).bind(session.sub).first();
      if (!user) return response({ error: "Akun tidak ditemukan." }, 404, origin);
      return response({ success: true, user }, 200, origin);
    }
    if (pathname === "/auth/profile") {
      if (request.method !== "POST") return response({ error: "Gunakan metode POST." }, 405, origin);
      const session = await verifyGoogleSession(suppliedToken, env.AUTH_SECRET, "player");
      if (!session) return response({ error: "Login pemain diperlukan." }, 401, origin);
      if (!env.DB) return response({ error: "Database akun belum tersedia." }, 503, origin);
      try {
        try { await env.DB.prepare("ALTER TABLE users ADD COLUMN full_name TEXT NOT NULL DEFAULT ''").run(); } catch (_) {}
        const body = await request.json();
        const fullName = String(body.fullName || "").trim().replace(/[<>]/g, "").replace(/\s+/g, " ").slice(0, 80);
        const nickname = String(body.nickname || "").trim();
        if (fullName.length < 3) return response({ error: "Nama lengkap minimal 3 karakter." }, 400, origin);
        if (!/^[A-Za-z0-9_]{3,16}$/.test(nickname)) {
          return response({ error: "Nickname harus 3–16 karakter dan hanya boleh memakai huruf, angka, atau garis bawah." }, 400, origin);
        }
        const current = await env.DB.prepare("SELECT full_name AS fullName FROM users WHERE google_sub=? AND role='player'").bind(session.sub).first();
        if (!current) return response({ error: "Akun pemain tidak ditemukan." }, 404, origin);
        if (current.fullName && current.fullName !== fullName) return response({ error: "Nama lengkap hanya dapat diubah oleh guru atau admin." }, 403, origin);
        const normalized = nickname.toLowerCase();
        const existing = await env.DB.prepare(
          "SELECT id FROM users WHERE nickname_norm=? AND google_sub<>?"
        ).bind(normalized, session.sub).first();
        if (existing) return response({ error: "Nickname sudah digunakan. Silakan pilih yang lain." }, 409, origin);
        await env.DB.prepare(
          "UPDATE users SET full_name=CASE WHEN full_name='' THEN ? ELSE full_name END,nickname=?,nickname_norm=?,updated_at=? WHERE google_sub=? AND role='player'"
        ).bind(fullName, nickname, normalized, new Date().toISOString(), session.sub).run();
        const user = await env.DB.prepare(
          "SELECT id,email,display_name AS displayName,full_name AS fullName,avatar_url AS avatarUrl,nickname,role FROM users WHERE google_sub=?"
        ).bind(session.sub).first();
        return response({ success: true, user }, 200, origin);
      } catch (error) {
        return response({ error: "Profil belum berhasil disimpan." }, 500, origin);
      }
    }
    const adminNameMatch = pathname.match(/^\/admin\/users\/([^/]+)\/full-name$/);
    if (adminNameMatch && request.method === "POST") {
      const session = await verifyGoogleSession(suppliedToken, env.AUTH_SECRET);
      if (!session || !["player", "admin"].includes(session.role)) return response({ error: "Login guru atau admin diperlukan." }, 401, origin);
      if (!env.DB) return response({ error: "Database akun belum tersedia." }, 503, origin);
      try {
        const targetId = decodeURIComponent(adminNameMatch[1]).slice(0, 64);
        const body = await request.json().catch(() => ({}));
        const fullName = String(body.fullName || "").trim().replace(/[<>]/g, "").replace(/\s+/g, " ").slice(0, 80);
        if (fullName.length < 3) return response({ error: "Nama lengkap minimal 3 karakter." }, 400, origin);
        const target = await env.DB.prepare("SELECT google_sub FROM users WHERE id=? AND role='player'").bind(targetId).first();
        if (!target) return response({ error: "Akun siswa tidak ditemukan." }, 404, origin);
        if (session.role !== "admin") {
          const teacherAccess = await env.DB.prepare("SELECT c.id FROM quiz_classes c JOIN quiz_class_members m ON m.class_id=c.id WHERE c.owner_sub=? AND m.student_sub=? LIMIT 1").bind(session.sub, target.google_sub).first();
          if (!teacherAccess) return response({ error: "Guru hanya dapat mengubah nama siswa yang tergabung dalam kelas miliknya." }, 403, origin);
        }
        await env.DB.prepare("UPDATE users SET full_name=?,updated_at=? WHERE id=? AND role='player'").bind(fullName, new Date().toISOString(), targetId).run();
        return response({ success: true, message: "Nama lengkap siswa berhasil diperbarui." }, 200, origin);
      } catch (_) {
        return response({ error: "Nama lengkap belum berhasil diperbarui." }, 500, origin);
      }
    }

    if (pathname === "/session") {
      if (request.method !== "POST") return response({ error: "Gunakan metode POST." }, 405, origin);
      const valid = (env.UPLOAD_KEY && await verifyAdminSession(suppliedToken, env.UPLOAD_KEY)) || Boolean(await verifyGoogleSession(suppliedToken, env.AUTH_SECRET, "admin"));
      return valid ? response({success:true,authenticated:true},200,origin)
        : response({error:"Session admin sudah berakhir. Silakan login kembali."},401,origin);
    }

    // GAME PLAY STATS API — penghitung jumlah game dimainkan (D1: DB)
    if (pathname === "/game-stats" && request.method === "GET") {
      if (!env.DB) return response({ error: "Database statistik game belum dihubungkan." }, 503, origin);
      try {
        await env.DB.prepare(
          "CREATE TABLE IF NOT EXISTS game_stats (game_id TEXT PRIMARY KEY, play_count INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)"
        ).run();
        const result = await env.DB.prepare(
          "SELECT game_id AS gameId, play_count AS playCount FROM game_stats ORDER BY play_count DESC"
        ).all();
        return response({ success: true, stats: result.results || [] }, 200, origin);
      } catch (error) {
        return response({ error: "Gagal membaca statistik permainan: " + String(error.message || error) }, 500, origin);
      }
    }

    if (pathname === "/game-play" && request.method === "POST") {
      if (!env.DB) return response({ error: "Database statistik game belum dihubungkan." }, 503, origin);
      try {
        const body = await request.json().catch(() => ({}));
        const gameId = safeSlug(body.gameId || "");
        if (!gameId) return response({ error: "gameId wajib diisi." }, 400, origin);
        await env.DB.prepare(
          "CREATE TABLE IF NOT EXISTS game_stats (game_id TEXT PRIMARY KEY, play_count INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)"
        ).run();
        await env.DB.prepare(
          "INSERT INTO game_stats (game_id, play_count, updated_at) VALUES (?, 1, CURRENT_TIMESTAMP) ON CONFLICT(game_id) DO UPDATE SET play_count = game_stats.play_count + 1, updated_at = CURRENT_TIMESTAMP"
        ).bind(gameId).run();
        const saved = await env.DB.prepare(
          "SELECT play_count AS playCount FROM game_stats WHERE game_id = ?"
        ).bind(gameId).first();
        return response({ success: true, gameId, playCount: Number(saved?.playCount || 0) }, 200, origin);
      } catch (error) {
        return response({ error: "Gagal mencatat permainan: " + String(error.message || error) }, 500, origin);
      }
    }

    // LEADERBOARD API — memakai Cloudflare D1 (binding: DB)
    if (pathname === "/leaderboard" && request.method === "GET") {
      if (!env.DB) return response({ error: "Database leaderboard belum dihubungkan." }, 503, origin);
      const gameId = safeSlug(new URL(request.url).searchParams.get("gameId") || "");
      if (!gameId) return response({ error: "gameId wajib diisi." }, 400, origin);
      try {
        const result = await env.DB.prepare(
          "SELECT player_name AS playerName, best_score AS score, updated_at AS updatedAt FROM leaderboard WHERE game_id = ? ORDER BY best_score DESC, updated_at ASC LIMIT 100"
        ).bind(gameId).all();
        return response({ success: true, gameId, rankings: result.results || [] }, 200, origin);
      } catch (error) {
        return response({ error: "Gagal membaca papan peringkat. Pastikan tabel leaderboard sudah dibuat." }, 500, origin);
      }
    }

    if (pathname === "/leaderboard/submit") {
      if (request.method !== "POST") return response({ error: "Gunakan metode POST." }, 405, origin);
      if (!env.DB) return response({ error: "Database leaderboard belum dihubungkan." }, 503, origin);
      try {
        // Identitas skor wajib berasal dari sesi Google dan nickname resmi di database.
        const playerSession = await verifyGoogleSession(suppliedToken, env.AUTH_SECRET, "player");
        if (!playerSession) return response({ error: "Login pemain diperlukan untuk mengirim skor." }, 401, origin);
        const account = await env.DB.prepare(
          "SELECT id,nickname FROM users WHERE google_sub=? AND role='player'"
        ).bind(playerSession.sub).first();
        if (!account || !account.nickname) {
          return response({ error: "Nickname akun belum tersedia. Lengkapi profil pemain terlebih dahulu." }, 403, origin);
        }
        const body = await request.json();
        const gameId = safeSlug(body.gameId || "");
        const playerId = account.id;
        const playerName = String(account.nickname).trim().replace(/[<>]/g, "").slice(0, 16);
        const score = Number(body.score);
        if (!gameId || !playerId || !playerName || !Number.isSafeInteger(score) || score < 0 || score > 100000000) {
          return response({ error: "Data skor tidak valid." }, 400, origin);
        }
        await env.DB.prepare(
          "INSERT INTO leaderboard (game_id, player_id, player_name, best_score, updated_at) VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP) ON CONFLICT(game_id, player_id) DO UPDATE SET player_name = excluded.player_name, best_score = MAX(leaderboard.best_score, excluded.best_score), updated_at = CASE WHEN excluded.best_score > leaderboard.best_score THEN CURRENT_TIMESTAMP ELSE leaderboard.updated_at END"
        ).bind(gameId, playerId, playerName, score).run();
        const saved = await env.DB.prepare(
          "SELECT player_name AS playerName, best_score AS bestScore FROM leaderboard WHERE game_id = ? AND player_id = ?"
        ).bind(gameId, playerId).first();
        return response({ success: true, message: "Skor berhasil dikirim.", bestScore: saved.bestScore, playerName: saved.playerName }, 200, origin);
      } catch (error) {
        return response({ error: "Skor gagal disimpan. Pastikan tabel leaderboard sudah dibuat." }, 500, origin);
      }
    }

    if (request.method !== "POST") return response({ error: "Gunakan metode POST." }, 405, origin);
    const suppliedKey = auth.startsWith("Bearer ") ? auth.slice(7) : "";
    if (pathname === "/login") {
      if (!env.UPLOAD_KEY || suppliedKey !== env.UPLOAD_KEY) {
        return response({ error: "Username atau password admin salah." }, 401, origin);
      }
      const loginBody = await request.json().catch(() => ({}));
      if (String(loginBody.username || "").trim() !== "admin") {
        return response({ error: "Username admin tidak dikenal." }, 401, origin);
      }
      const token = await createAdminSession(env.UPLOAD_KEY);
      return response({success:true,message:"Login admin berhasil.",token,expiresIn:28800},200,origin);
    }


    if (pathname !== "/" && pathname !== "/upload" && pathname !== "/publish-url" && pathname !== "/delete" && pathname !== "/asset" && pathname !== "/manage/update" && pathname !== "/manage/thumbnail") {
      return response({ error: "Endpoint tidak ditemukan." }, 404, origin);
    }
    if (!((env.UPLOAD_KEY && await verifyAdminSession(suppliedKey, env.UPLOAD_KEY)) || await verifyGoogleSession(suppliedKey, env.AUTH_SECRET, "admin"))) {
      return response({ error: "Session admin tidak valid atau sudah berakhir. Silakan login kembali." }, 401, origin);
    }
    if (!env.GITHUB_TOKEN) {
      return response({ error: "GITHUB_TOKEN belum dipasang pada Cloudflare Worker." }, 500, origin);
    }

    if (pathname === "/publish-url") {
      try {
        const length = Number(request.headers.get("Content-Length") || 0);
        if (length > 2_200_000) return response({ error: "Permintaan terlalu besar. Thumbnail maksimal 1,5 MB." }, 413, origin);
        const body = await request.json().catch(() => ({}));
        const name = String(body.name || "").trim().slice(0, 80);
        const description = String(body.description || "").trim().slice(0, 240);
        const categories = [...new Set((Array.isArray(body.categories) ? body.categories : []).map(x => String(x || "").trim()).filter(Boolean))];
        let gameUrl;
        try { gameUrl = new URL(String(body.url || "").trim()); } catch (_) { return response({ error: "Link URL game tidak valid." }, 400, origin); }
        if (gameUrl.protocol !== "https:" || !gameUrl.hostname || gameUrl.username || gameUrl.password) return response({ error: "URL game harus menggunakan HTTPS dan tidak boleh berisi kredensial." }, 400, origin);
        const imageBase64 = String(body.imageBase64 || "").replace(/\s/g, "");
        const imageType = String(body.imageType || "").toLowerCase();
        const extensions = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
        if (!name || categories.length < 1 || categories.length > 3 || categories.some(x => !CATEGORIES.includes(x))) return response({ error: "Nama game dan 1 sampai 3 kategori yang valid wajib diisi." }, 400, origin);
        if (!extensions[imageType] || !imageBase64 || !/^[A-Za-z0-9+/]+={0,2}$/.test(imageBase64)) return response({ error: "Thumbnail harus JPG, PNG, atau WEBP." }, 400, origin);
        const imageBytes = Math.floor(imageBase64.length * 3 / 4);
        if (imageBytes < 1 || imageBytes > 1_500_000) return response({ error: "Ukuran thumbnail maksimal 1,5 MB." }, 413, origin);
        const slug = safeSlug(name);
        if (!slug) return response({ error: "Nama game tidak dapat dijadikan ID." }, 400, origin);

        const headers = {
          "Authorization": `Bearer ${env.GITHUB_TOKEN}`,
          "Accept": "application/vnd.github+json",
          "X-GitHub-Api-Version": "2022-11-28",
          "User-Agent": "VEXEL-GAMES-Uploader"
        };
        const apiBase = `https://api.github.com/repos/${OWNER}/${REPO}/contents/`;
        const catalogResponse = await fetch(apiBase + "games.json?ref=" + BRANCH, { headers });
        const catalogFile = await catalogResponse.json().catch(() => ({}));
        if (!catalogResponse.ok || !catalogFile.content || !catalogFile.sha) return response({ error: "Katalog games.json tidak dapat dibaca dari GitHub." }, 502, origin);
        let catalog;
        try {
          const raw = atob(String(catalogFile.content).replace(/\\s/g, ""));
          const bytes = Uint8Array.from(raw, c => c.charCodeAt(0));
          catalog = JSON.parse(new TextDecoder().decode(bytes));
        } catch (_) { return response({ error: "Format katalog games.json tidak valid." }, 422, origin); }
        if (!Array.isArray(catalog)) return response({ error: "Katalog game bukan daftar yang valid." }, 422, origin);
        const duplicate = catalog.some(item => safeSlug(item.id || item.name || "") === slug);
        if (duplicate) return response({ error: "Nama game tersebut sudah digunakan. Gunakan nama yang berbeda." }, 409, origin);

        const extension = extensions[imageType];
        const imagePath = `assets/url-game-thumbnails/${slug}.${extension}`
        await githubPut(imagePath, imageBase64, env.GITHUB_TOKEN, `game: thumbnail game URL ${slug}`);
        const entry = {
          id: slug,
          name,
          category: categories[0],
          categories,
          description,
          image: imagePath,
          emoji: "🎮",
          url: gameUrl.toString(),
          sourceType: "url"
        };
        const nextCatalog = [...catalog, entry];
        const encodedCatalog = utf8Base64(JSON.stringify(nextCatalog, null, 2) + "\n");
        const updateResponse = await fetch(apiBase + "games.json", {
          method: "PUT",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({ message: `catalog: tambah game URL ${slug}`, content: encodedCatalog, sha: catalogFile.sha, branch: BRANCH })
        });
        const updateData = await updateResponse.json().catch(() => ({}));
        if (!updateResponse.ok) return response({ error: updateData.message || "Thumbnail tersimpan, tetapi katalog gagal diperbarui. Silakan coba lagi." }, 502, origin);
        return response({ success: true, slug, url: gameUrl.toString(), image: imagePath, message: "Game URL berhasil ditambahkan ke katalog." }, 200, origin);
      } catch (error) {
        return response({ error: error.message || "Gagal menerbitkan game melalui URL." }, error.status || 500, origin);
      }
    }

    if (pathname === "/asset") {
      try {
        const length = Number(request.headers.get("Content-Length") || 0);
        if (length > 5_500_000) return response({ error: "File aset terlalu besar untuk satu kali kirim (maksimal 4 MB)." }, 413, origin);
        const body = await request.json().catch(() => ({}));
        const slug = String(body.slug || "").trim();
        const relativePath = String(body.path || "").replace(/\\/g, "/").trim();
        const contentBase64 = String(body.contentBase64 || "");
        if (!slug || slug !== safeSlug(slug) || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
          return response({ error: "ID game tidak valid." }, 400, origin);
        }
        const parts = relativePath.split("/");
        if (!relativePath || relativePath.length > 220 || relativePath.startsWith("/") ||
            parts.some(part => !part || part === "." || part === ".." || !/^[A-Za-z0-9._ -]+$/.test(part)) ||
            /^(?:game\.json|index\.html)$/i.test(relativePath)) {
          return response({ error: "Jalur file ZIP tidak aman atau dicadangkan." }, 400, origin);
        }
        const bytes = Math.floor(contentBase64.length * 3 / 4);
        if (!contentBase64 || bytes > 4_000_000) return response({ error: "Ukuran satu file aset maksimal 4 MB." }, 413, origin);
        const basePath = `games/${slug}`;
        const existingMain = await fetch(`https://api.github.com/repos/${OWNER}/${REPO}/contents/${basePath}/index.html?ref=${BRANCH}`, {
          headers: { "Authorization": `Bearer ${env.GITHUB_TOKEN}`, "Accept": "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "VEXEL-GAMES-Uploader" }
        });
        if (existingMain.status === 200) return response({ error: "Game dengan ID tersebut sudah ada. Gunakan nama game yang berbeda." }, 409, origin);
        if (existingMain.status !== 404) return response({ error: "Tidak dapat memeriksa folder game di GitHub." }, 502, origin);
        const target = `${basePath}/${relativePath}`;
        const apiPath = target.split("/").map(encodeURIComponent).join("/");
        const githubUrl = `https://api.github.com/repos/${OWNER}/${REPO}/contents/${apiPath}?ref=${BRANCH}`;
        const githubHeaders = {
          "Authorization": `Bearer ${env.GITHUB_TOKEN}`,
          "Accept": "application/vnd.github+json",
          "X-GitHub-Api-Version": "2022-11-28",
          "User-Agent": "VEXEL-GAMES-Uploader"
        };
        // Upload ZIP dapat gagal di tengah jalan. Izinkan aset sisa percobaan
        // sebelumnya diperbarui selama index.html game belum diterbitkan.
        const priorAssetResponse = await fetch(githubUrl, { headers: githubHeaders });
        let priorAsset = null;
        if (priorAssetResponse.status === 200) {
          priorAsset = await priorAssetResponse.json().catch(() => ({}));
          if (!priorAsset.sha) return response({ error: "Tidak dapat membaca versi aset yang sudah ada di GitHub." }, 502, origin);
        } else if (priorAssetResponse.status !== 404) {
          return response({ error: "Tidak dapat memeriksa aset di GitHub." }, 502, origin);
        }
        const putBody = { message: `game: ${priorAsset ? "perbarui" : "tambah"} aset ${slug}/${relativePath}`, content: contentBase64, branch: BRANCH };
        if (priorAsset) putBody.sha = priorAsset.sha;
        const result = await fetch(`https://api.github.com/repos/${OWNER}/${REPO}/contents/${apiPath}`, {
          method: "PUT",
          headers: { ...githubHeaders, "Content-Type": "application/json" },
          body: JSON.stringify(putBody)
        });
        const data = await result.json().catch(() => ({}));
        if (!result.ok) return response({ error: data.message || "Gagal menyimpan file aset ke GitHub." }, result.status, origin);
        return response({ success: true, path: target, updated: Boolean(priorAsset) }, 200, origin);
      } catch (error) {
        return response({ error: error.message || "Gagal mengunggah aset game." }, error.status || 500, origin);
      }
    }

    if (pathname === "/manage/update") {
      try {
        const body = await request.json().catch(() => ({}));
        const slug = String(body.slug || "").trim();
        const name = String(body.name || "").trim().slice(0, 80);
        const description = String(body.description || "").trim().slice(0, 240);
        const categories = [...new Set((Array.isArray(body.categories) ? body.categories : []).map(x => String(x || "").trim()).filter(Boolean))];
        if (!slug || slug !== safeSlug(slug) || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return response({ error: "ID game tidak valid." }, 400, origin);
        if (!name || categories.length < 1 || categories.length > 3 || categories.some(x => !CATEGORIES.includes(x))) return response({ error: "Nama game dan 1 sampai 3 kategori yang valid wajib diisi." }, 400, origin);

        const headers = {
          "Authorization": `Bearer ${env.GITHUB_TOKEN}`,
          "Accept": "application/vnd.github+json",
          "X-GitHub-Api-Version": "2022-11-28",
          "User-Agent": "VEXEL-GAMES-Uploader"
        };
        const apiBase = `https://api.github.com/repos/${OWNER}/${REPO}/contents/`;
        const getFile = async path => {
          const res = await fetch(apiBase + path.split("/").map(encodeURIComponent).join("/") + `?ref=${BRANCH}`, { headers });
          const data = await res.json().catch(() => ({}));
          if (res.status === 404) return { sha: null, data: null };
          if (!res.ok) throw new Error(data.message || `Gagal membaca ${path} dari GitHub.`);
          return { sha: data.sha || null, data };
        };
        const encodeText = value => btoa(String.fromCharCode(...new TextEncoder().encode(value)));
        const decodeText = value => new TextDecoder().decode(Uint8Array.from(atob(value.split("\n").join("").split(" ").join("")), c => c.charCodeAt(0)));
        const putFile = async (path, content, sha, message) => {
          const res = await fetch(apiBase + path.split("/").map(encodeURIComponent).join("/"), {
            method: "PUT",
            headers: { ...headers, "Content-Type": "application/json" },
            body: JSON.stringify({ message, content, ...(sha ? { sha } : {}), branch: BRANCH })
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data.message || `Gagal menyimpan ${path} ke GitHub.`);
          return data;
        };

        const catalogFile = await getFile("games.json");
        if (!catalogFile.data?.content) return response({ error: "Katalog games.json tidak ditemukan atau tidak dapat dibaca." }, 502, origin);
        let catalog;
        try { catalog = JSON.parse(decodeText(catalogFile.data.content)); }
        catch (_) { return response({ error: "Katalog games.json tidak valid." }, 422, origin); }
        const game = catalog.find(item => item.sourceType === "url"
          ? safeSlug(item.id || item.name || "") === slug
          : String(item.url || "").split("?")[0].split("#")[0] === "games/" + slug + "/index.html");
        if (!game) return response({ error: "Game tidak ditemukan di katalog games.json." }, 404, origin);
        if (game.sourceType === "url") {
          const nextCatalog = catalog.map(item => item === game ? { ...item, name, category: categories[0], categories, description } : item);
          await putFile("games.json", encodeText(JSON.stringify(nextCatalog, null, 2) + "\n"), catalogFile.sha, `catalog: perbarui game URL ${slug}`);
          return response({ success: true, slug, message: "Informasi game URL berhasil diperbarui." }, 200, origin);
        }
        const metaPath = `games/${slug}/game.json`;
        const metaFile = await getFile(metaPath);
        let metadata = {};
        if (metaFile.data?.content) {
          try { metadata = JSON.parse(decodeText(metaFile.data.content)); }
          catch (_) { return response({ error: "Metadata game tidak dapat dibaca. Tidak ada perubahan yang disimpan." }, 422, origin); }
        }
        const nextMetadata = { ...metadata, name, category: categories[0], categories, description, image: metadata.image || game.image || "", emoji: metadata.emoji || game.emoji || "🎮" };
        const nextCatalog = catalog.map(item => item === game ? { ...item, name, category: categories[0], categories, description } : item);
        await putFile(metaPath, encodeText(JSON.stringify(nextMetadata, null, 2) + "\n"), metaFile.sha, `game: perbarui metadata ${slug}`);
        await putFile("games.json", encodeText(JSON.stringify(nextCatalog, null, 2) + "\n"), catalogFile.sha, `catalog: perbarui informasi ${slug}`);
        return response({ success: true, slug, message: "Informasi game berhasil diperbarui." }, 200, origin);
      } catch (error) {
        return response({ error: error.message || "Gagal memperbarui informasi game." }, error.status || 500, origin);
      }
    }

    if (pathname === "/manage/thumbnail") {
      try {
        const contentLength = Number(request.headers.get("Content-Length") || 0);
        if (contentLength > 2_200_000) return response({ error: "Ukuran thumbnail maksimal 1,5 MB." }, 413, origin);
        const body = await request.json().catch(() => ({}));
        const slug = String(body.slug || "").trim();
        const imageBase64 = String(body.imageBase64 || "").replace(/\s/g, "");
        const imageType = String(body.imageType || "").toLowerCase();
        const extensions = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
        if (!slug || slug !== safeSlug(slug) || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return response({ error: "ID game tidak valid." }, 400, origin);
        if (!extensions[imageType] || !imageBase64 || !/^[A-Za-z0-9+/]+={0,2}$/.test(imageBase64)) return response({ error: "Format gambar tidak valid. Gunakan JPG, PNG, atau WEBP." }, 400, origin);
        const imageBytes = Math.floor(imageBase64.length * 3 / 4);
        if (imageBytes < 1 || imageBytes > 1_500_000) return response({ error: "Ukuran thumbnail maksimal 1,5 MB." }, 413, origin);

        const headers = {
          "Authorization": `Bearer ${env.GITHUB_TOKEN}`,
          "Accept": "application/vnd.github+json",
          "X-GitHub-Api-Version": "2022-11-28",
          "User-Agent": "VEXEL-GAMES-Uploader"
        };
        const apiBase = `https://api.github.com/repos/${OWNER}/${REPO}/contents/`;
        const getFile = async path => {
          const res = await fetch(apiBase + path.split("/").map(encodeURIComponent).join("/") + `?ref=${BRANCH}`, { headers });
          const data = await res.json().catch(() => ({}));
          if (res.status === 404) return { sha: null, data: null };
          if (!res.ok) throw new Error(data.message || `Gagal membaca ${path} dari GitHub.`);
          return { sha: data.sha || null, data };
        };
        const encodeText = value => btoa(String.fromCharCode(...new TextEncoder().encode(value)));
        const decodeText = value => new TextDecoder().decode(Uint8Array.from(atob(value.split("\n").join("").split(" ").join("")), c => c.charCodeAt(0)));
        const putFile = async (path, content, sha, message) => {
          const res = await fetch(apiBase + path.split("/").map(encodeURIComponent).join("/"), {
            method: "PUT",
            headers: { ...headers, "Content-Type": "application/json" },
            body: JSON.stringify({ message, content, ...(sha ? { sha } : {}), branch: BRANCH })
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data.message || `Gagal menyimpan ${path} ke GitHub.`);
          return data;
        };

        const catalogFile = await getFile("games.json");
        if (!catalogFile.data?.content) return response({ error: "Katalog games.json tidak ditemukan atau tidak dapat dibaca." }, 502, origin);
        let catalog;
        try { catalog = JSON.parse(decodeText(catalogFile.data.content)); }
        catch (_) { return response({ error: "Katalog games.json tidak valid." }, 422, origin); }
        const game = catalog.find(item => item.sourceType === "url"
          ? safeSlug(item.id || item.name || "") === slug
          : String(item.url || "").split("?")[0].split("#")[0] === "games/" + slug + "/index.html");
        if (!game) return response({ error: "Game tidak ditemukan di katalog games.json." }, 404, origin);
        if (game.sourceType === "url") {
          const extension = extensions[imageType];
          const imagePath = `assets/url-game-thumbnails/${slug}-${Date.now()}.${extension}`;
          await githubPut(imagePath, imageBase64, env.GITHUB_TOKEN, `game: ganti thumbnail URL ${slug}`);
          const nextCatalog = catalog.map(item => item === game ? { ...item, image: imagePath } : item);
          await putFile("games.json", encodeText(JSON.stringify(nextCatalog, null, 2) + "\n"), catalogFile.sha, `catalog: perbarui thumbnail URL ${slug}`);
          return response({ success: true, slug, image: imagePath, message: "Thumbnail game URL berhasil diperbarui." }, 200, origin);
        }
        const metaPath = `games/${slug}/game.json`;
        const metaFile = await getFile(metaPath);
        let metadata = {};
        if (metaFile.data?.content) {
          try { metadata = JSON.parse(decodeText(metaFile.data.content)); }
          catch (_) { return response({ error: "Metadata game tidak dapat dibaca." }, 422, origin); }
        }
        const imagePath = `games/${slug}/thumbnail.${extensions[imageType]}`;
        const imageUrl = apiBase + imagePath.split("/").map(encodeURIComponent).join("/");
        const priorResponse = await fetch(imageUrl + `?ref=${BRANCH}`, { headers });
        let prior = null;
        if (priorResponse.status === 200) {
          prior = await priorResponse.json().catch(() => ({}));
          if (!prior.sha) return response({ error: "Versi thumbnail lama tidak dapat dibaca." }, 502, origin);
        } else if (priorResponse.status !== 404) {
          const errorData = await priorResponse.json().catch(() => ({}));
          return response({ error: errorData.message || "Tidak dapat memeriksa thumbnail di GitHub." }, 502, origin);
        }
        const uploadResponse = await fetch(imageUrl, {
          method: "PUT",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({ message: `game: ganti thumbnail ${slug}`, content: imageBase64, ...(prior ? { sha: prior.sha } : {}), branch: BRANCH })
        });
        const uploadData = await uploadResponse.json().catch(() => ({}));
        if (!uploadResponse.ok) return response({ error: uploadData.message || "Gagal mengunggah thumbnail ke GitHub." }, 502, origin);
        const nextMetadata = { ...metadata, name: metadata.name || game.name, category: metadata.category || game.category, categories: metadata.categories || game.categories || [game.category], description: metadata.description ?? game.description ?? "", image: imagePath, emoji: metadata.emoji || game.emoji || "🎮" };
        const nextCatalog = catalog.map(item => item === game ? { ...item, image: imagePath } : item);
        await putFile(metaPath, encodeText(JSON.stringify(nextMetadata, null, 2) + "\n"), metaFile.sha, `game: perbarui metadata thumbnail ${slug}`);
        await putFile("games.json", encodeText(JSON.stringify(nextCatalog, null, 2) + "\n"), catalogFile.sha, `catalog: perbarui thumbnail ${slug}`);
        return response({ success: true, slug, image: imagePath, message: "Thumbnail game berhasil diperbarui." }, 200, origin);
      } catch (error) {
        return response({ error: error.message || "Gagal mengganti thumbnail game." }, error.status || 500, origin);
      }
    }

    if (pathname === "/delete") {
      try {
        const body = await request.json().catch(() => ({}));
        const slug = String(body.slug || "").trim();
        if (!slug || slug !== safeSlug(slug) || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
          return response({ error: "ID game tidak valid." }, 400, origin);
        }
        const headers = {
          "Authorization": `Bearer ${env.GITHUB_TOKEN}`,
          "Accept": "application/vnd.github+json",
          "X-GitHub-Api-Version": "2022-11-28",
          "User-Agent": "VEXEL-GAMES-Uploader"
        };
        const catalogUrl = `https://api.github.com/repos/${OWNER}/${REPO}/contents/games.json?ref=${BRANCH}`;
        const catalogResponse = await fetch(catalogUrl, { headers });
        const catalogFile = await catalogResponse.json().catch(() => ({}));
        if (catalogResponse.ok && catalogFile.content && catalogFile.sha) {
          let catalog = [];
          try {
            const raw = atob(String(catalogFile.content).replace(/\\s/g, ""));
            catalog = JSON.parse(new TextDecoder().decode(Uint8Array.from(raw, c => c.charCodeAt(0))));
          } catch (_) { return response({ error: "Katalog games.json tidak valid." }, 422, origin); }
          const urlGame = catalog.find(item => item.sourceType === "url" && safeSlug(item.id || item.name || "") === slug);
          if (urlGame) {
            const nextCatalog = catalog.filter(item => item !== urlGame);
            const encoded = utf8Base64(JSON.stringify(nextCatalog, null, 2) + "\n");
            const save = await fetch(`https://api.github.com/repos/${OWNER}/${REPO}/contents/games.json`, {
              method: "PUT",
              headers: { ...headers, "Content-Type": "application/json" },
              body: JSON.stringify({ message: `catalog: hapus game URL ${slug}`, content: encoded, sha: catalogFile.sha, branch: BRANCH })
            });
            const saved = await save.json().catch(() => ({}));
            if (!save.ok) return response({ error: saved.message || "Game URL gagal dihapus dari katalog." }, 502, origin);
            const imagePath = String(urlGame.image || "");
            if (imagePath.startsWith("assets/url-game-thumbnails/")) {
              const imageResponse = await fetch(`https://api.github.com/repos/${OWNER}/${REPO}/contents/${imagePath.split("/").map(encodeURIComponent).join("/")}?ref=${BRANCH}`, { headers });
              const imageData = await imageResponse.json().catch(() => ({}));
              if (imageResponse.ok && imageData.sha) {
                try { await githubDelete(imagePath, imageData.sha, env.GITHUB_TOKEN, `game: hapus thumbnail URL ${slug}`); } catch (_) {}
              }
            }
            return response({ success: true, message: `Game URL ${slug} berhasil dihapus.`, slug }, 200, origin);
          }
        }
        const refResponse = await fetch(`https://api.github.com/repos/${OWNER}/${REPO}/git/ref/heads/${BRANCH}`, { headers });
        const refData = await refResponse.json().catch(() => ({}));
        if (!refResponse.ok || !refData.object?.sha) return response({ error: "Tidak dapat membaca branch GitHub." }, 502, origin);
        const commitInfoResponse = await fetch(`https://api.github.com/repos/${OWNER}/${REPO}/git/commits/${refData.object.sha}`, { headers });
        const commitInfo = await commitInfoResponse.json().catch(() => ({}));
        if (!commitInfoResponse.ok || !commitInfo.tree?.sha) return response({ error: "Tidak dapat membaca struktur commit GitHub." }, 502, origin);
        const treeResponse = await fetch(`https://api.github.com/repos/${OWNER}/${REPO}/git/trees/${commitInfo.tree.sha}?recursive=1`, { headers });
        const treeData = await treeResponse.json().catch(() => ({}));
        if (!treeResponse.ok || !Array.isArray(treeData.tree)) return response({ error: "Tidak dapat membaca daftar file game di GitHub." }, 502, origin);
        const prefix = `games/${slug}/`;
        const files = treeData.tree.filter(item => item.type === "blob" && item.path.startsWith(prefix));
        if (!files.some(item => item.path === prefix + "index.html")) return response({ error: "Game tidak ditemukan atau file utama tidak ada." }, 404, origin);
        if (files.length > 150) return response({ error: "Game memiliki lebih dari 150 file. Penghapusan otomatis dibatalkan." }, 413, origin);
        const deleteTree = files.map(item => ({ path: item.path, mode: "100644", type: "blob", sha: null }));
        const newTreeResponse = await fetch(`https://api.github.com/repos/${OWNER}/${REPO}/git/trees`, {
          method: "POST", headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({ base_tree: commitInfo.tree.sha, tree: deleteTree })
        });
        const newTree = await newTreeResponse.json().catch(() => ({}));
        if (!newTreeResponse.ok || !newTree.sha) return response({ error: newTree.message || "Gagal menyiapkan penghapusan file game." }, 502, origin);
        const commitResponse = await fetch(`https://api.github.com/repos/${OWNER}/${REPO}/git/commits`, {
          method: "POST", headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({ message: `game: hapus ${slug} beserta seluruh aset`, tree: newTree.sha, parents: [refData.object.sha] })
        });
        const commit = await commitResponse.json().catch(() => ({}));
        if (!commitResponse.ok || !commit.sha) return response({ error: commit.message || "Gagal membuat commit penghapusan game." }, 502, origin);
        const updateResponse = await fetch(`https://api.github.com/repos/${OWNER}/${REPO}/git/refs/heads/${BRANCH}`, {
          method: "PATCH", headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({ sha: commit.sha, force: false })
        });
        if (!updateResponse.ok) return response({ error: "File sudah disiapkan untuk dihapus, tetapi branch GitHub belum berhasil diperbarui. Periksa GitHub sebelum mencoba lagi." }, 502, origin);
        return response({ success: true, message: `Game ${slug} dan seluruh ${files.length} file aset berhasil dihapus.`, slug, deletedFiles: files.length }, 200, origin);
      } catch (error) {
        return response({ error: error.message || "Terjadi kesalahan saat menghapus game." }, error.status || 500, origin);
      }
    }

    try {
      const length = Number(request.headers.get("Content-Length") || 0);
      if (length > 6_000_000) return response({ error: "Ukuran permintaan terlalu besar (maksimal 6 MB)." }, 413, origin);
      const body = await request.json();
      const name = String(body.name || "").trim().slice(0, 80);
      const rawCategories = Array.isArray(body.categories) ? body.categories : [body.category || ""];
      const categories = [...new Set(rawCategories.map(value => String(value || "").trim()).filter(Boolean))];
      const description = String(body.description || "").trim().slice(0, 240);
      const htmlBase64 = String(body.htmlBase64 || "");
      const imageBase64 = String(body.imageBase64 || "");
      const imageType = String(body.imageType || "").toLowerCase();

      if (!name || categories.length < 1 || categories.length > 3 || categories.some(category => !CATEGORIES.includes(category)) || !htmlBase64 || !imageBase64) {
        return response({ error: "Nama, 1 sampai 3 kategori yang valid, file HTML, dan thumbnail wajib diisi." }, 400, origin);
      }
      if (!["image/png", "image/jpeg", "image/webp"].includes(imageType)) {
        return response({ error: "Thumbnail harus PNG, JPG, atau WEBP." }, 400, origin);
      }
      const htmlBytes = Math.floor(htmlBase64.length * 3 / 4);
      const imageBytes = Math.floor(imageBase64.length * 3 / 4);
      if (htmlBytes > 2_500_000 || imageBytes > 1_500_000) {
        return response({ error: "Maksimal ukuran HTML 2,5 MB dan thumbnail 1,5 MB." }, 413, origin);
      }
      const html = new TextDecoder().decode(Uint8Array.from(atob(htmlBase64), c => c.charCodeAt(0)));
      if (!/<!doctype html|<html[\s>]/i.test(html)) {
        return response({ error: "File yang dipilih bukan dokumen HTML yang valid." }, 400, origin);
      }

      const slug = safeSlug(body.slug || name);
      if (!slug) return response({ error: "Nama game tidak dapat dijadikan nama folder." }, 400, origin);
      const extension = imageType === "image/png" ? "png" : imageType === "image/webp" ? "webp" : "jpg";
      const basePath = `games/${slug}`;

      // Jangan menimpa game yang sudah ada.
      const existing = await fetch(`https://api.github.com/repos/${OWNER}/${REPO}/contents/${basePath}/index.html?ref=${BRANCH}`, {
        headers: {
          "Authorization": `Bearer ${env.GITHUB_TOKEN}`,
          "Accept": "application/vnd.github+json",
          "X-GitHub-Api-Version": "2022-11-28",
          "User-Agent": "VEXEL-GAMES-Uploader"
        }
      });
      if (existing.status === 200) {
        return response({ error: `Folder game "${slug}" sudah ada. Gunakan nama game yang berbeda.` }, 409, origin);
      }
      if (existing.status !== 404) {
        return response({ error: "Tidak dapat memeriksa folder game di GitHub." }, 502, origin);
      }

      // Sampul katalog dipisahkan dari aset ZIP agar tidak menimpa file game bernama thumbnail/cover.
      const coverPath = `__vexel/cover.${extension}`;
      const metadata = {
        name,
        category: categories[0],
        categories,
        description,
        image: `${basePath}/${coverPath}`,
        emoji: "🎮"
      };

      // index.html diunggah terakhir agar katalog hanya mendeteksi game yang lengkap.
      await githubPut(`${basePath}/game.json`, utf8Base64(JSON.stringify(metadata, null, 2)), env.GITHUB_TOKEN, `game: tambah metadata ${slug}`);
      await githubPut(`${basePath}/${coverPath}`, imageBase64, env.GITHUB_TOKEN, `game: tambah sampul ${slug}`);
      // Pasang SDK leaderboard universal secara otomatis pada setiap game baru.
      const sdkTag = '<script src="/vexel-leaderboard.js" data-game-id="' + slug + '" defer></scr' + 'ipt>';
      let publishedHtml = html;
      if (!/vexel-leaderboard\.js/.test(publishedHtml)) {
        if (/<\/body>/i.test(publishedHtml)) publishedHtml = publishedHtml.replace(/<\/body>/i, sdkTag + '</body>');
        else publishedHtml += sdkTag;
      }
      const publishedHtmlBase64 = utf8Base64(publishedHtml);
      const committed = await githubPut(`${basePath}/index.html`, publishedHtmlBase64, env.GITHUB_TOKEN, `game: terbitkan ${slug}`);

      return response({
        success: true,
        message: "Game berhasil diunggah. SDK leaderboard otomatis dipasang; kirim event vexel:gameover dari game agar skor tercatat. Katalog dan beranda akan diperbarui otomatis.",
        slug,
        url: `${ALLOWED_ORIGIN}/${basePath}/index.html`,
        commit: committed.commit && committed.commit.sha ? committed.commit.sha : null
      }, 200, origin);
    } catch (error) {
      return response({ error: error.message || "Terjadi kesalahan saat mengunggah game." }, error.status || 500, origin);
    }
  }
};
