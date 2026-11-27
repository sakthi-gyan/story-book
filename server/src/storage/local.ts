import fs from "node:fs/promises";
import path from "node:path";
import type { BlobStore } from "./types";

async function walk(dir: string, root: string, out: string[]): Promise<void> {
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "_cache") continue;
      await walk(abs, root, out);
    } else if (entry.isFile()) {
      out.push(path.relative(root, abs).split(path.sep).join("/"));
    }
  }
}

export function createLocalStore(root: string): BlobStore {
  return {
    kind: "local",
    localPath(key: string) {
      return path.join(root, ...key.split("/"));
    },
    async read(key: string) {
      return fs.readFile(this.localPath(key));
    },
    async write(key: string, data: Buffer) {
      const abs = this.localPath(key);
      await fs.mkdir(path.dirname(abs), { recursive: true });
      await fs.writeFile(abs, data);
    },
    async exists(key: string) {
      try {
        await fs.access(this.localPath(key));
        return true;
      } catch {
        return false;
      }
    },
    async list(prefix = "") {
      const out: string[] = [];
      await walk(root, root, out);
      const normalized = prefix.replace(/^\/+|\/+$/g, "");
      return normalized ? out.filter((k) => k === normalized || k.startsWith(`${normalized}/`)) : out;
    },
    async removePrefix(projectId: string) {
      await fs.rm(path.join(root, projectId), { recursive: true, force: true });
    },
  };
}
