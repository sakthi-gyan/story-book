# Shot Pipeline Agent

Interactive command-line agent for the same Shot Image pipeline as the web app.
Use this when you prefer a conversation over the UI: the agent asks before each
stage, waits for your answers, then runs the work on the Story Book server.

## Requirements

- Node.js 22+
- A running Story Book server (the app you downloaded this from, or your own deploy)
- `OPENAI_API_KEY` must be set on **that server** (not in this folder)

## Quick start

```bash
# optional — override the baked-in server URL
export STORY_BOOK_API_URL="https://your-story-book-host"

node cli.mjs
```

Or pass the planner PDF on the command line:

```bash
node cli.mjs ./Shot-Planner.pdf
```

## What it asks

1. **Shot Planner** — path to the PDF; optional note before re-read  
2. **References** — generate all sheets? optional direction note; approve gate?  
3. **Storyboard** — draw panels? review failures; fix notes; approve boards?  
4. **Render** — paint finals? approve shots?  
5. **Library** — where to save the delivery zip?

You can answer `n` / `skip` at any confirm prompt to stop before that stage.

## Config

`config.json` is filled when you download the pack from the app:

```json
{ "apiUrl": "https://…" }
```

`STORY_BOOK_API_URL` overrides that value when set.
