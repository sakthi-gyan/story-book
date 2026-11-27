import { ZipArchive } from "archiver";
import type { Request, Response } from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const AGENT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../agent");

const PACK_FILES = ["cli.mjs", "README.md", "package.json", "config.example.json"] as const;

function requestApiUrl(req: Request): string {
  const proto = (req.get("x-forwarded-proto") ?? req.protocol ?? "http").split(",")[0]!.trim();
  const host = (req.get("x-forwarded-host") ?? req.get("host") ?? "127.0.0.1:8787").split(",")[0]!.trim();
  return `${proto}://${host}`;
}

/** Stream a portable agent zip with apiUrl baked for the host the user downloaded from. */
export function sendAgentPack(req: Request, res: Response): void {
  if (!fs.existsSync(path.join(AGENT_DIR, "cli.mjs"))) {
    res.status(404).json({ error: "Agent pack is not available on this server." });
    return;
  }

  const apiUrl = requestApiUrl(req);
  const archive = new ZipArchive({ zlib: { level: 6 } });
  archive.on("error", (err) => {
    console.error("Agent pack zip failed:", err);
    res.destroy(err);
  });

  res.attachment("shot-pipeline-agent.zip");
  archive.pipe(res);

  for (const name of PACK_FILES) {
    const full = path.join(AGENT_DIR, name);
    if (fs.existsSync(full)) archive.file(full, { name: `shot-pipeline-agent/${name}` });
  }
  archive.append(`${JSON.stringify({ apiUrl }, null, 2)}\n`, {
    name: "shot-pipeline-agent/config.json",
  });
  void archive.finalize();
}
