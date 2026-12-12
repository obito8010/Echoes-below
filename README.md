# ECHOES BELOW

A dark, atmospheric 2D cooperative side-scrolling adventure built with **Phaser 3.90**, **TypeScript**, **Vite**, **Node.js**, and **Colyseus**.

## Project Layout

- `client/` — Browser game frontend (Phaser 3.90 + TypeScript + Vite)
  - `src/game/` — Core Phaser game configuration
  - `src/scenes/` — Phaser scenes (`BootScene`, `GameScene`, and future menu/lobby scenes)
  - `src/lobby/` — Private room creation, join-by-code, and team waiting room logic
  - `src/matchmaking/` — Random 2-player matchmaking and live online player count
  - `src/network/` — Colyseus multiplayer client communication
  - `src/movement/` — Player movement logic (keyboard & touch input handling)
  - `src/animation/` — Player animation state controller
  - `src/physics/` — Collision and physics helpers
  - `src/camera/` — Camera tracking and atmospheric framing
  - `src/enemies/` — Enemy AI behaviors
  - `src/levels/` — Level loading and Tiled map management
  - `src/interactions/` — Cooperative switches, gates, and shared puzzles
  - `src/controls/` — Desktop keyboard and mobile touchscreen controls
  - `src/audio/` — Sound effects and ambient audio
  - `src/ui/` — Menus, HUD, and overlays
- `server/` — Multiplayer server (Node.js + TypeScript + Colyseus)
  - `src/rooms/` — Colyseus room definitions (lobby, waiting room, gameplay)
  - `src/matchmaking/` — Room codes, matchmaking, and player count tracking
  - `src/state/` — Shared synchronized state schemas
  - `src/gameplay/` — Server-side co-op validation and enemy/world sync

## Running the Frontend Locally

```bash
npm run dev:client
```

Then open `http://localhost:5173` in your browser.
