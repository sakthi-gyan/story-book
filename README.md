# Shot Image Pipeline

Turn a story PDF into style-locked references, storyboard panels, final renders, and downloadable delivery assets with explicit human approval gates.

## Product Details

Shot Image Pipeline is a guided AI workflow that converts a story or shot-breakdown PDF into production-ready visual outputs with human approvals at each major gate.

### What it does

- Parses uploaded PDFs into structured scenes, shots, cast, locations, and runtime
- Generates style-locked references for characters and locations
- Produces storyboard panels for every shot
- Runs AI review and fix loops before final rendering
- Renders final polished frames and packages outputs for download
- Tracks token usage and estimated cost across the full pipeline

## Features Available

- 5-step pipeline: Shot Planner -> References -> Storyboard -> Render -> Library
- Approval gates for references, storyboard boards, and final shots
- Creator direction notes to guide parsing and redraw behavior
- Panel-level fixes: update notes and redraw only selected shots
- Cost transparency in the header (per-project spend and token usage)
- Guide mode for an interactive in-app walkthrough
- Agent mode at `#/agent` for terminal-style guided confirmations
- Recent History / All projects to reopen and resume from last gate
- Library exports including keyframes, storyboards, references, and usage log
- Storage behavior: Cloudflare R2 when configured, local `./data` fallback otherwise

## Setup

1. Use Node 22 (see `.nvmrc`):

```bash
nvm use
```

2. Create env file:

```bash
cp .env.example .env
```

3. Install dependencies:

```bash
npm install
```

4. Start app (client + server):

```bash
npm run dev
```

5. Open:
   - App: `http://localhost:5180`
   - API: `http://localhost:8787`

## Required Keys and Config Names

Only names are listed below (never commit values):

### Required

- `OPENAI_API_KEY`

### Common model/config knobs

- `IMAGE_MODEL`
- `VISION_MODEL`
- `SHEET_QUALITY`
- `PANEL_SIZE`
- `PANEL_QUALITY`
- `RENDER_SIZE`
- `RENDER_QUALITY`
- `VISION_MAX_EDGE`
- `VISION_CACHE`
- `CONCURRENCY`
- `PORT`

### Optional pricing overrides

- `PRICE_VISION_INPUT_PER_MTOK`
- `PRICE_VISION_CACHED_INPUT_PER_MTOK`
- `PRICE_VISION_OUTPUT_PER_MTOK`
- `PRICE_IMAGE_INPUT_PER_MTOK`
- `PRICE_IMAGE_OUTPUT_PER_MTOK`
- `PRICE_IMAGE_FLAT_LOW`
- `PRICE_IMAGE_FLAT_MEDIUM`
- `PRICE_IMAGE_FLAT_HIGH`

### Optional durable storage (Cloudflare R2)

- `R2_ACCOUNT_ID`
- `R2_ACCESS_KEY_ID`
- `R2_SECRET_ACCESS_KEY`
- `R2_BUCKET`
- `R2_ENDPOINT`

### Storage behavior

- If R2 vars are set, storage uses Cloudflare R2.
- If R2 vars are not set, storage falls back to local `./data`.

## Exact Steps for Sample Input (Night Bus to Kovai)

Sample file:
`./demo/nightbus-input/The Night Bus to Kovai — Story & Shot Breakdown.pdf`

1. Run the app with `npm run dev`.
2. Open `http://localhost:5180`.
3. On the landing page, upload the file above.
4. **Shot Planner (Step 1):**
   - Verify parsed scenes/shots/cast/locations.
   - Review warnings/mismatches if shown.
   - Optionally add notes in `Creator direction`.
   - Click **Continue to references**.
5. **References (Step 2):**
   - Generate character + location sheets.
   - Open any sheet to redraw/upload alternatives if needed.
   - Click **Approve references**.
6. **Storyboard (Step 3):**
   - Generate panels for all shots.
   - Review flagged panels (`to fix`) and redraw where needed.
   - Click **Approve boards**.
7. **Render (Step 4):**
   - Generate final polished frames.
   - Review and click **Approve shots**.
8. **Library (Step 5):**
   - Preview final reel.
   - Download export bundle (keyframes, storyboards, references, usage log).
9. Optional modes:
   - **Guide** button for in-product walkthrough.
   - `#/agent` route for terminal-style guided flow with confirmations.
   - **All projects** to reopen from Recent History and resume from last gate.

## Additional Example: Signal in the Static

Included local sample assets:

- Input PDF: `./demo/signal-in-the-static-input/Signal in the Static — Pitch & Shot Log.pdf`
- Example output folder: `./demo/signal-in-the-static-output/`
  - `keyframes/`
  - `library/`
  - `storyboards/`
  - `usage-log.csv`

## Demo Videos

If your markdown viewer supports HTML video tags, these should play inline.

### Night Bus End-to-End

<video controls width="960" src="./demo/nightbus-demo.mp4">
  Your viewer does not support inline video. Open <a href="./demo/nightbus-demo.mp4">nightbus-demo.mp4</a>.
</video>

### Product Demo (Original)

<video controls width="960" src="./demo/product-demo.mp4">
  Your viewer does not support inline video. Open <a href="./demo/product-demo.mp4">product-demo.mp4</a>.
</video>

### Full Generation Demo (same source as Night Bus demo)

<video controls width="960" src="./demo/nightbus-demo.mp4">
  Your viewer does not support inline video. Open <a href="./demo/nightbus-demo.mp4">nightbus-demo.mp4</a>.
</video>

## Useful Commands

- `npm run dev` - run client + server locally
- `npm run build` - build client
- `npm run start` - run production server
- `npm run typecheck` - typecheck client + server
