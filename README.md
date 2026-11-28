# Shot Image Pipeline

Upload a Shot Planner PDF. The app gives every character and place a fixed look, storyboards each scene panel by panel, reviews panels against the plan (with single-panel fixes), then renders one high-quality image per shot.

```
Shot Planner PDF
      │
      ▼
Build references ──► References approved
      │
      ▼
Storyboard scenes
      │
      ▼
Review and fix ──► Boards approved
      │
      ▼
Render shots ──► Shots approved
      │
      ▼
Library + zip
```

## Stack

- **Frontend:** React + TypeScript (Vite), MUI, Framer Motion, TanStack Query
- **Backend:** Node 22 + Express + TypeScript
- **Models:** `gpt-image-2.6-sunburst` for images, OpenAI vision (`gpt-6.2-sol` by default) for plan parsing and review

## Setup

Node 22 is required (`.nvmrc` is set):

```bash
nvm use
cp .env.example .env
# Put your OpenAI key in .env — do not paste it into chat
npm install
npm run dev
```

Open [http://localhost:5180](http://localhost:5180). The API listens on port `8787`; Vite proxies `/api` and `/files`.

## Using the sample

1. Drop `Shot-Planner_The-Boy-Who-Cried-Wolf.pdf` on the landing page.
2. Check the parsed plan (3 scenes, 17 shots, the villagers warning).
3. **Build references** — draw all 8 sheets, then approve.
4. **Storyboard** — draw the 17 panels; each is reviewed as it lands.
5. **Review and fix** — open a failing panel, edit the fix instruction, fix that panel alone.
6. **Render shots** — one 2560×1440 image per shot, then approve.
7. **Library** — download the delivery zip: `keyframes/`, `library/characters/`, `library/Location/`, `storyboards/` (per-scene PNG + review PDF), and `usage-log.csv`.
8. **Interactive agent (optional)** — open `#/agent` for step-by-step include guidance and a live in-browser terminal, or download `shot-pipeline-agent.zip` and run `node cli.mjs` against this server.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Client + server together |
| `npm run build` | Production client build |
| `npm run start` | Serve API + built client (production) |
| `npm run typecheck` | TypeScript for both packages |

## Layout

```
client/       React app
server/       Express API and pipeline
data/         Local working cache / fallback (git-ignored)
.env          Secrets (git-ignored)
Dockerfile    Container image (Render / any host)
render.yaml   Render Blueprint
```

## Storage

**Runtime order:** Cloudflare R2 when `R2_*` is fully set → otherwise local `./data` only.

On Render the disk is **ephemeral** (lost on redeploy / free-tier sleep). Use a **private R2 bucket**:

```bash
# .env / Render Environment
R2_ACCOUNT_ID=…
R2_ACCESS_KEY_ID=…
R2_SECRET_ACCESS_KEY=…
R2_BUCKET=…
# optional: R2_ENDPOINT=https://{account}.r2.cloudflarestorage.com
```

## Deploy on Render (primary)

1. Push this repo to GitHub.
2. [Render Dashboard](https://dashboard.render.com/) → **New** → **Blueprint** → select the repo (uses [`render.yaml`](render.yaml)), **or** **Web Service** → Docker → this repo.
3. Set environment variables (Blueprint marks secrets as fill-in):
   - `OPENAI_API_KEY` (required for generation)
   - `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` (recommended — durable storage)
4. Deploy. Render sets `PORT`; open the `*.onrender.com` URL.
5. **Free plan:** the service **sleeps after ~15 minutes** idle; first request after sleep is a cold start.

Without R2 env vars, projects only exist on the container disk and will not survive restarts reliably.

## CI

GitHub Actions (`.github/workflows/ci.yml`) runs typecheck + build on push/PR.
