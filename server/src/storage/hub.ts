import {
  deleteFiles,
  downloadFile,
  listFiles,
  uploadFile,
} from "@huggingface/hub";
import fs from "node:fs/promises";
import path from "node:path";
import { createLocalStore } from "./local";
import type { BlobStore } from "./types";

function guessContentType(key: string): string {
  const lower = key.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".json")) return "application/json";
  return "application/octet-stream";
}

/**
 * Durable Hugging Face Hub dataset store with a local working mirror under `root`.
 * Reads prefer local cache; misses are fetched from the Hub.
 */
export function createHubStore(opts: {
  root: string;
  token: string;
  repoId: string;
}): BlobStore {
  const local = createLocalStore(opts.root);
  const repo = { type: "dataset" as const, name: opts.repoId };
  const accessToken = opts.token;

  return {
    kind: "cloud",
    localPath: (key) => local.localPath(key),

    async read(key: string) {
      if (await local.exists(key)) return local.read(key);
      const blob = await downloadFile({ repo, path: key, accessToken });
      if (!blob) throw new Error(`Missing remote file: ${key}`);
      const data = Buffer.from(await blob.arrayBuffer());
      await local.write(key, data);
      return data;
    },

    async write(key: string, data: Buffer, contentType?: string) {
      await local.write(key, data);
      await uploadFile({
        repo,
        accessToken,
        file: {
          path: key,
          content: new Blob([new Uint8Array(data)], { type: contentType ?? guessContentType(key) }),
        },
      });
    },

    async exists(key: string) {
      if (await local.exists(key)) return true;
      try {
        const info = await downloadFile({ repo, path: key, accessToken });
        return Boolean(info);
      } catch {
        return false;
      }
    },

    async list(prefix = "") {
      const remote: string[] = [];
      const normalized = prefix.replace(/^\/+|\/+$/g, "");
      for await (const file of listFiles({ repo, accessToken, recursive: true })) {
        if (file.type !== "file") continue;
        const key = file.path;
        if (!normalized || key === normalized || key.startsWith(`${normalized}/`)) {
          remote.push(key);
        }
      }
      const localKeys = await local.list(prefix);
      return [...new Set([...remote, ...localKeys])].sort();
    },

    async removePrefix(projectId: string) {
      const keys = await this.list(projectId);
      if (keys.length) {
        await deleteFiles({ repo, accessToken, paths: keys });
      }
      await local.removePrefix(projectId);
      // Ensure empty project dir is gone even if list was empty remotely.
      await fs.rm(path.join(opts.root, projectId), { recursive: true, force: true });
    },
  };
}
