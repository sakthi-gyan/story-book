import express, { type NextFunction, type Request, type Response } from "express";
import { MulterError } from "multer";
import fs from "node:fs";
import path from "node:path";
import { config, describeError } from "./openai";
import { router } from "./routes";
import { getStore } from "./storage";
import { HttpError, loadAll, storageKind } from "./store";

const app = express();
app.use(express.json({ limit: "1mb" }));

function contentTypeFor(filePath: string): string {
  const lower = filePath.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".json")) return "application/json";
  return "application/octet-stream";
}

/** Stream project assets from the blob store (local cache and/or Hub). */
app.get("/files/*filePath", async (req, res, next) => {
  try {
    const rel = (req.params.filePath as unknown as string[] | string);
    const key = (Array.isArray(rel) ? rel.join("/") : rel).replace(/^\/+/, "");
    if (!key || key.includes("..")) {
      res.status(400).json({ error: "Bad path" });
      return;
    }
    const data = await getStore().read(key);
    res.setHeader("Content-Type", contentTypeFor(key));
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    res.send(data);
  } catch (err) {
    next(err);
  }
});

app.use("/api", router);
app.use("/api", (_req, res) => {
  res.status(404).json({ error: "Not found" });
});

// When the client has been built, serve it from here so one process runs the whole app.
const clientDist = path.resolve(import.meta.dirname, "../../client/dist");
if (fs.existsSync(path.join(clientDist, "index.html"))) {
  app.use(express.static(clientDist));
  app.get("/{*path}", (_req, res) => res.sendFile(path.join(clientDist, "index.html")));
}

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (res.headersSent) {
    res.end();
    return;
  }
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message });
  } else if (err instanceof MulterError) {
    res.status(400).json({ error: err.code === "LIMIT_FILE_SIZE" ? "That file is too large (40 MB limit)." : err.message });
  } else if (err && typeof err === "object" && "code" in err && (err as { code?: string }).code === "ENOENT") {
    res.status(404).json({ error: "File not found" });
  } else {
    console.error(err);
    res.status(500).json({ error: describeError(err) });
  }
});

const port = Number(process.env.PORT) || 8787;
await loadAll();
app.listen(port, () => {
  console.log(`Server listening on http://localhost:${port}`);
  console.log(`Storage: ${storageKind()}. Image model: ${config.imageModel}. Review model: ${config.visionModel}.`);
  if (!config.hasKey) console.warn("OPENAI_API_KEY is not set. Add it to .env at the repo root and restart.");
});
