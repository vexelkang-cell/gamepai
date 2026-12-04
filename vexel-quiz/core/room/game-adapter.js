/**
 * VEXEL QUIZ — Game Adapter Contract
 *
 * This is a dependency-free interface boundary between Global Room and a game.
 * It deliberately does not perform network requests or own room state.
 */

const noop = () => {};

export function createGameAdapter(definition) {
  if (!definition || typeof definition !== "object") {
    throw new TypeError("Game adapter definition must be an object.");
  }

  const id = String(definition.id || "").trim();
  if (!id) {
    throw new TypeError("Game adapter requires a non-empty id.");
  }
  if (typeof definition.mount !== "function") {
    throw new TypeError(`Game adapter "${id}" requires mount(root, context).`);
  }
  if (typeof definition.unmount !== "function") {
    throw new TypeError(`Game adapter "${id}" requires unmount().`);
  }

  const lifecycle = {
    onRoomUpdate: typeof definition.onRoomUpdate === "function" ? definition.onRoomUpdate : noop,
    onStart: typeof definition.onStart === "function" ? definition.onStart : noop,
    onPause: typeof definition.onPause === "function" ? definition.onPause : noop,
    onResume: typeof definition.onResume === "function" ? definition.onResume : noop,
    onEnd: typeof definition.onEnd === "function" ? definition.onEnd : noop
  };

  return Object.freeze({
    id,
    mount: definition.mount,
    ...lifecycle,
    unmount: definition.unmount
  });
}

/**
 * Creates a frozen, shallow room snapshot for game rendering.
 * The Global Room remains the owner of the original mutable room state.
 */
export function createRoomSnapshot({ room, players = [], viewer = null } = {}) {
  if (!room || typeof room !== "object") {
    throw new TypeError("Room snapshot requires room data.");
  }

  const safePlayers = Array.isArray(players)
    ? players.map(player => Object.freeze({ ...player }))
    : [];

  return Object.freeze({
    room: Object.freeze({ ...room }),
    players: Object.freeze(safePlayers),
    viewer: viewer && typeof viewer === "object" ? Object.freeze({ ...viewer }) : null
  });
}
