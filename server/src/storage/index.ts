import path from "node:path";
import { createHubStore } from "./hub";
import { createLocalStore } from "./local";
import type { BlobStore, StorageKind } from "./types";

export type { BlobStore, StorageKind } from "./types";

export const DATA_DIR = path.resolve(import.meta.dirname, "../../../data");

let store: BlobStore | null = null;

function env(name: string): string {
  return process.env[name]?.trim() || "";
}

/** Pick Hub cloud storage when token + dataset repo are set; otherwise local data/. */
export function createStore(): BlobStore {
  const token = env("HF_TOKEN");
  const repo = env("HF_DATASET_REPO");
  if (token && repo) {
    console.log(`Storage: cloud (Hugging Face dataset ${repo})`);
    return createHubStore({ root: DATA_DIR, token, repoId: repo });
  }
  console.log(`Storage: local (${DATA_DIR})`);
  return createLocalStore(DATA_DIR);
}

export function getStore(): BlobStore {
  store ??= createStore();
  return store;
}

export function storageKind(): StorageKind {
  return getStore().kind;
}
