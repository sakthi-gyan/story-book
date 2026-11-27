---
title: Shot Image Pipeline
sdk: docker
app_port: 7860
---

# Shot Image Pipeline (Hugging Face Space)

Optional Docker Space host. **Primary deploy target is [Render](https://render.com)** via `render.yaml` — use this Space only if you prefer Hugging Face hosting.

## Secrets (Space Settings → Variables and secrets)

| Name | Required | Purpose |
|------|----------|---------|
| `OPENAI_API_KEY` | Yes (for generation) | OpenAI API |
| `HF_TOKEN` | Recommended | Write token for durable storage |
| `HF_DATASET_REPO` | Recommended | e.g. `Sakthivel434/shot-storage` |

Without `HF_TOKEN` + `HF_DATASET_REPO`, files stay in the container `data/` folder (may reset when the Space sleeps/rebuilds).
