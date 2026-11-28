import path from "node:path";
import { createLocalStore } from "./local";
import { createR2Store, r2ConfigFromEnv } from "./r2";
import type { BlobStore, StorageKind } from "./types";

export type { BlobStore, StorageKind } from "./types";
export { createR2Store, r2ConfigFromEnv } from "./r2";

export const DATA_DIR = path.resolve(import.meta.dirname, "../../../data");

let store: BlobStore | null = null;

/** Prefer Cloudflare R2 when fully configured; otherwise local `./data`. */
export function createStore(): BlobStore {
  const r2 = r2ConfigFromEnv();
  if (r2) {
    console.log(`Storage: cloud (Cloudflare R2 bucket ${r2.bucket})`);
    return createR2Store({ ...r2, root: DATA_DIR });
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
