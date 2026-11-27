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
| `npm run storage:push` | Upload `./data` to the HF dataset |

## Layout

```
client/       React app
server/       Express API and pipeline
data/         Projects and images (git-ignored)
.env          Secrets (git-ignored)
Dockerfile    Container image (Render / HF / any host)
render.yaml   Render Blueprint
```

## Storage

By default files live in `./data`.

On Render the disk is **ephemeral** (lost on redeploy / free-tier sleep). Use a **private Hugging Face dataset** for durable files:

```bash
# .env / Render Environment
HF_TOKEN=hf_…          # write token — https://huggingface.co/settings/tokens
HF_DATASET_REPO=Sakthivel434/shot-storage
```

Push existing local projects once (from your machine):

```bash
npm run storage:push
```

## Deploy on Render (primary)

1. Push this repo to GitHub.
2. [Render Dashboard](https://dashboard.render.com/) → **New** → **Blueprint** → select the repo (uses [`render.yaml`](render.yaml)), **or** **Web Service** → Docker → this repo.
3. Set environment variables (Blueprint marks secrets as fill-in):
   - `OPENAI_API_KEY` (required for generation)
   - `HF_TOKEN` (recommended — durable storage)
   - `HF_DATASET_REPO` = `Sakthivel434/shot-storage` (pre-filled in Blueprint)
4. Deploy. Render sets `PORT`; open the `*.onrender.com` URL.
5. **Free plan:** the service **sleeps after ~15 minutes** idle; first request after sleep is a cold start.

Without `HF_TOKEN` / `HF_DATASET_REPO`, projects only exist on the container disk and will not survive restarts reliably.

## Alternative: Hugging Face Spaces

Docker Space + [`README_SPACE.md`](README_SPACE.md). Same env vars. Default container port `7860`.

## CI

GitHub Actions (`.github/workflows/ci.yml`) runs typecheck + build on push/PR. Prefer `npm run storage:push` locally for Hub sync (`data/` is gitignored).
