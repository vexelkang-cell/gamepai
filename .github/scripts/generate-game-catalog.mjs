import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const gamesRoot = path.join(root, "games");
const output = path.join(root, "games.json");

const categoryEmoji = {
  "Game Score": "🏆",
  "Edukasi": "📚",
  "PAI": "🕌",
  "Petualangan": "🗺️",
  "Aksi": "🥊",
  "Puzzle": "🧩",
  "Olahraga": "⚽",
  "Multiplayer": "🎮",
  "Layar IFP": "🖥️",
  "Lainnya": "🕹️"
};

function titleFromHtml(html, fallback) {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (!match) return fallback;
  return match[1].replace(/\s+/g, " ").replace(/&amp;/g, "&").trim() || fallback;
}

function inferCategory(folderName, title) {
  const value = (folderName + " " + title).toLowerCase();
  if (/pai|islam|quran|alquran|agama|wudhu|shalat|salat/.test(value)) return "Edukasi";
  if (/fighter|fight|battle|tank|war|perang|aksi/.test(value)) return "Aksi";
  if (/adventure|petualang|quest|world|mario/.test(value)) return "Petualangan";
  if (/puzzle|teka|susun|memory/.test(value)) return "Puzzle";
  if (/sport|bola|basket|football|soccer/.test(value)) return "Olahraga";
  if (/2p|duel|multiplayer|versus|\bpvp\b/.test(value)) return "Multiplayer";
  return "Lainnya";
}

function readMetadata(folder) {
  const metadataPath = path.join(folder, "game.json");
  if (!fs.existsSync(metadataPath)) return {};
  try {
    return JSON.parse(fs.readFileSync(metadataPath, "utf8"));
  } catch (error) {
    console.warn("Metadata tidak valid:", metadataPath, error.message);
    return {};
  }
}

// Game berbasis URL memiliki sumber data terpisah agar tidak hilang
// ketika katalog lokal dibuat ulang oleh GitHub Actions.
const externalCatalogPath = path.join(root, "external-games.json");
if (!fs.existsSync(externalCatalogPath)) {
  throw new Error("external-games.json tidak ditemukan. Katalog dihentikan agar game eksternal tidak terhapus.");
}

let externalGames;
try {
  externalGames = JSON.parse(fs.readFileSync(externalCatalogPath, "utf8"));
} catch (error) {
  throw new Error("external-games.json bukan JSON yang valid: " + error.message);
}

if (!Array.isArray(externalGames)) {
  throw new Error("external-games.json harus berisi array JSON.");
}

const externalIds = new Set();
const externalUrls = new Set();
for (const [index, game] of externalGames.entries()) {
  if (!game || typeof game !== "object" || Array.isArray(game)) {
    throw new Error(`Entri external-games.json nomor ${index + 1} bukan objek yang valid.`);
  }
  if (typeof game.id !== "string" || !game.id.trim()) {
    throw new Error(`Entri eksternal nomor ${index + 1} wajib memiliki id.`);
  }
  if (typeof game.name !== "string" || !game.name.trim()) {
    throw new Error(`Entri eksternal ${game.id} wajib memiliki name.`);
  }
  if (typeof game.url !== "string" || !/^https?:\/\//i.test(game.url)) {
    throw new Error(`URL eksternal ${game.id} harus menggunakan HTTP atau HTTPS.`);
  }
  if (externalIds.has(game.id)) {
    throw new Error(`ID eksternal duplikat: ${game.id}`);
  }
  if (externalUrls.has(game.url)) {
    throw new Error(`URL eksternal duplikat: ${game.url}`);
  }
  externalIds.add(game.id);
  externalUrls.add(game.url);
  game.sourceType = "url";
}

const games = [];
if (fs.existsSync(gamesRoot)) {
  for (const entry of fs.readdirSync(gamesRoot, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const folder = path.join(gamesRoot, entry.name);
    const htmlPath = path.join(folder, "index.html");
    if (!fs.existsSync(htmlPath)) continue;

    const html = fs.readFileSync(htmlPath, "utf8");
    const meta = readMetadata(folder);
    const title = meta.name || titleFromHtml(html, entry.name.replace(/[-_]/g, " "));
    const categories = Array.isArray(meta.categories) && meta.categories.length
      ? [...new Set(meta.categories.filter(category => typeof category === "string" && category.trim()))]
      : [meta.category || inferCategory(entry.name, title)];
    if (categories.includes("Game Score")) {
      categories.splice(categories.indexOf("Game Score"), 1);
      categories.unshift("Game Score");
    }
    const category = categories[0] || inferCategory(entry.name, title);
    const metadataImage = typeof meta.image === "string" ? meta.image.replace(/\\/g, "/") : "";
    const metadataImagePath = metadataImage.startsWith(`games/${entry.name}/`) ? path.join(root, metadataImage) : "";
    const metadataImageExists = Boolean(metadataImagePath && fs.existsSync(metadataImagePath) && fs.statSync(metadataImagePath).isFile());
    const thumbnailCandidates = ["thumbnail.webp", "thumbnail.png", "thumbnail.jpg", "cover.webp", "cover.png", "cover.jpg"];
    const fallbackThumbnail = thumbnailCandidates.find(file => fs.existsSync(path.join(folder, file)));
    const thumbnail = metadataImageExists ? metadataImage : (fallbackThumbnail ? `games/${entry.name}/${fallbackThumbnail}` : "");

    games.push({
      name: title,
      category,
      categories,
      description: meta.description || "Game seru untuk dimainkan langsung di browser.",
      image: thumbnail,
      emoji: meta.emoji || categoryEmoji[category] || "🎮",
      url: fs.existsSync(path.join(folder, "build", "index.html")) ? `games/${entry.name}/build/index.html` : `games/${entry.name}/index.html`
    });
  }
}

// Gabungkan katalog eksternal yang dikelola manual dengan katalog lokal.
const knownIds = new Set(games.map(game => game.id).filter(Boolean));
const knownUrls = new Set(games.map(game => game.url).filter(Boolean));
for (const game of externalGames) {
  if (knownIds.has(game.id) || knownUrls.has(game.url)) {
    throw new Error(`Game eksternal ${game.id} bertabrakan dengan entri lokal. Periksa ID/URL sebelum melanjutkan.`);
  }
  games.push(game);
  knownIds.add(game.id);
  knownUrls.add(game.url);
}

games.sort((a, b) => a.name.localeCompare(b.name, "id"));
fs.writeFileSync(output, JSON.stringify(games, null, 2) + "\n");
console.log(`Katalog VEXEL GAMES dibuat: ${games.length} game.`);
