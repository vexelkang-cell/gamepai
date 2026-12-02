import siput from "./siput/config.js";
import serangBertahan from "./serang-bertahan/config.js";
import pesawatTerbang from "./pesawat-terbang/config.js";

export const GAME_REGISTRY = Object.freeze([
  siput,
  serangBertahan,
  pesawatTerbang
]);

export function getGameConfig(gameId) {
  return GAME_REGISTRY.find(game => game.id === String(gameId || "")) || null;
}
