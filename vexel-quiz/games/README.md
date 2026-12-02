# VEXEL QUIZ — Game Modules

Each room game has its own folder and `config.js`. The central `registry.js`
is the single source of truth for game identity and the options shown in the
teacher's room-creation screen.

Current folders:
- `siput/` — Balapan Siput (`race`), with its own `game.js` renderer and `style.css`
- `serang-bertahan/` — Serang dan Bertahan (`attack`); runtime remains in the shared room page
- `pesawat-terbang/` — Pesawat Terbang (`plane`); runtime remains to be implemented

## Shared room engine

`../murid/masuk/index.html` remains responsible for room/session state,
authentication, server communication, question delivery, answer checking,
scoring, and result submission. Game modules must not duplicate these services
or send their own room/question requests.

## Siput adapter

The shared page dynamically loads `siput/game.js` and passes only the shared
services it needs: the race container, current session, local race progress,
elapsed-clock updater, and text escaping helper. The module owns the snail
track DOM, runner animation, and camera-follow behavior. Its styles live in
`siput/style.css`.

## Migration safety

Only Balapan Siput has been extracted so far. Serang dan Bertahan is
intentionally untouched while it is still being stabilized. Move another
game only after its behavior can be isolated and checked independently.
