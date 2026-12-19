# ECHOES BELOW — Free Online Deployment Guide ($0/month)

This setup deploys **ECHOES BELOW** across two strict free-tier services:

- **Frontend (Phaser 3.90 + Vite):** Vercel Hobby (`vercel.json`)
- **Backend (Node.js + Colyseus WebSockets):** Render Free Web Service (`render.yaml`)

---

## Architecture

1. Browser loads the static client & `/assets/*` files over HTTPS from Vercel (`*.vercel.app`).
2. `ServerConnection.ts` reads `VITE_GAME_SERVER_URL` (for example `https://echoes-below-server.onrender.com`), routes `/guest` and `/lobby/resolve-code` over HTTPS, and connects `@colyseus/sdk` over secure WebSockets (`wss://`).
3. When `VITE_GAME_SERVER_URL` is unset (local dev), the client automatically connects to `http(s)://<hostname>:2567`.
4. The Colyseus server listens on `0.0.0.0:$PORT`, serves `GET /health` for Render health checks, enforces `ALLOWED_ORIGINS` on both HTTP CORS and WebSocket upgrades, and preserves all rooms (`presence`, `team_room`, `random_queue`, `health_check`) and 20s reconnect holding.

---

## Environment Variables

### Vercel (Client — Project Settings -> Environment Variables)

| Name | Value | Notes |
| --- | --- | --- |
| `VITE_GAME_SERVER_URL` | `https://<your-render-service>.onrender.com` | HTTPS (or WSS) Render service URL without trailing slash. Redeploy client after setting. |

### Render (Server — Environment Variables)

| Name | Value | Notes |
| --- | --- | --- |
| `NODE_ENV` | `production` | Included in `render.yaml`. |
| `HOST` | `0.0.0.0` | Included in `render.yaml`. |
| `ALLOWED_ORIGINS` | `https://<your-vercel-app>.vercel.app` | Comma-separated origins (or wildcard preview pattern e.g. `https://<project>-*.vercel.app`). |
| `ALLOW_LOCALHOST_CORS` | `false` | Restricts production CORS/WSS to `ALLOWED_ORIGINS`. |
| `PORT` | *(managed by Render)* | Automatically injected by Render. |

---

## Deployment Steps (Strictly $0 Plans)

### Step 1: Push to GitHub

Commit and push this repository to a GitHub repository (`main` or `master`). Make sure no `.env` files are committed (`.gitignore` already excludes `.env` and `.env.local`).

### Step 2: Deploy Backend on Render Free

1. Log into Render and click **New + -> Web Service** (or **Blueprint** using `render.yaml`).
2. Connect your GitHub repository.
3. Verify the settings (or let `render.yaml` fill them):
   - **Instance Type / Plan:** **Free ($0/month)** *(never choose Starter or paid tiers)*
   - **Root Directory:** `server`
   - **Build Command:** `npm ci && npm run build`
   - **Start Command:** `npm run start`
   - **Health Check Path:** `/health`
4. Deploy and copy your live Render URL (e.g. `https://echoes-below-server.onrender.com`).
5. Open `https://<your-render-service>.onrender.com/health` in your browser and confirm `{ "ok": true, "service": "echoes-below-server" }`.

### Step 3: Deploy Frontend on Vercel Hobby

1. Log into Vercel (**Hobby — Free tier**) and click **Add New... -> Project**.
2. Import your GitHub repository.
3. Keep **Root Directory** at the repository root (`.`) so `vercel.json` builds `client/dist`.
4. Under **Environment Variables**, add:
   - `VITE_GAME_SERVER_URL` = `https://<your-render-service>.onrender.com`
5. Click **Deploy** and copy your live Vercel URL (e.g. `https://echoes-below.vercel.app`).

### Step 4: Lock Down Production Origins on Render

1. Return to Render -> **Environment**.
2. Set `ALLOWED_ORIGINS` = `https://<your-vercel-app>.vercel.app` (you can include comma-separated preview URLs too).
3. Save changes so Render restarts with strict origin protection.

---

## Free-Tier Notes & Sleep Behavior

- **Render Free Cold Starts:** Render Free web services spin down after 15 minutes of inactivity. The next player to open the menu may wait ~30–60 seconds while Render boots; `MainMenuScene`, `LobbyScene`, `LobbyService`, and `MatchmakingService` automatically display `"Waking server..."` and poll `/health` until the server responds.
- **Render WebSockets:** Once awake and inside a room or expedition, active WebSocket traffic keeps the instance responsive. Render restarts services periodically during platform maintenance, and all room state is held in memory (`$0` tier has no paid Redis/Postgres).
- **Vercel Hobby Limits:** Static CDN hosting with generous bandwidth and zero paid add-ons enabled.
