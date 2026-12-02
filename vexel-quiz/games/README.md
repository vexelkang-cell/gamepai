# VEXEL QUIZ — Game Modules

Each room game has its own folder and `config.js`. The central `registry.js`
is the single source of truth for game identity and the options shown in the
teacher's room-creation screen.

Current folders:
- `siput/` — Balapan Siput (`race`)
- `serang-bertahan/` — Serang dan Bertahan (`attack`)
- `pesawat-terbang/` — Pesawat Terbang (`plane`)

## Runtime migration

The existing multiplayer room runtime is still hosted in
`../murid/masuk/index.html`. The game-specific runtime code has not yet been
moved, because it currently shares room/session/server functions with the
common room engine. Keep the existing runtime as the source of truth until
each game's adapter can be extracted and tested without changing gameplay.

Next migration step: extract each game's rendering, styles, and interactions
into its own `game.js` / `style.css`, while passing room data and shared
services through a documented adapter interface. Do not duplicate room,
question, authentication, or server logic inside a game folder.
