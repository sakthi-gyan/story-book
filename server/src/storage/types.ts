export type StorageKind = "local" | "cloud";

export interface BlobStore {
  readonly kind: StorageKind;
  /** Read bytes for a key relative to the data root, e.g. `abc123/project.json`. */
  read(key: string): Promise<Buffer>;
  /** Write bytes; creates parent folders as needed for local mirrors. */
  write(key: string, data: Buffer, contentType?: string): Promise<void>;
  /** True if the key exists (local or remote). */
  exists(key: string): Promise<boolean>;
  /** List object keys under a prefix (no leading slash). */
  list(prefix?: string): Promise<string[]>;
  /** Delete every object under `projectId/`. */
  removePrefix(projectId: string): Promise<void>;
  /** Absolute local path for a key (working cache). */
  localPath(key: string): string;
}
