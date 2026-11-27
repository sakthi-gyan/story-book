import fs from "node:fs/promises";
import path from "node:path";
import { DATA_DIR } from "./store";

const CACHE_DIR = path.join(DATA_DIR, "_cache", "vision");
const enabled = (process.env.VISION_CACHE ?? "1").trim() !== "0";

async function ensureDir(): Promise<void> {
  await fs.mkdir(CACHE_DIR, { recursive: true });
}

function fileFor(key: string): string {
  return path.join(CACHE_DIR, `${key}.json`);
}

/** Read a cached vision JSON payload, or null on miss/disabled. */
export async function readVisionCache<T>(key: string): Promise<T | null> {
  if (!enabled) return null;
  try {
    const raw = await fs.readFile(fileFor(key), "utf8");
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

/** Persist a vision JSON payload for identical future calls. */
export async function writeVisionCache(key: string, value: unknown): Promise<void> {
  if (!enabled) return;
  try {
    await ensureDir();
    await fs.writeFile(fileFor(key), JSON.stringify(value));
  } catch (err) {
    console.warn("Vision cache write failed:", err);
  }
}

export function visionCacheEnabled(): boolean {
  return enabled;
}
