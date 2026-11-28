import {
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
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

async function streamToBuffer(body: unknown): Promise<Buffer> {
  if (!body) return Buffer.alloc(0);
  if (Buffer.isBuffer(body)) return body;
  if (body instanceof Uint8Array) return Buffer.from(body);
  if (typeof body === "string") return Buffer.from(body);
  // AWS SDK v3 body is AsyncIterable / Readable in Node.
  const chunks: Buffer[] = [];
  for await (const chunk of body as AsyncIterable<Uint8Array | string>) {
    chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

export interface R2StoreOptions {
  root: string;
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  /** Override endpoint (defaults to Cloudflare R2 S3 API). */
  endpoint?: string;
}

/**
 * Cloudflare R2 (S3 API) with a local working mirror under `root`.
 * Reads prefer local cache; misses are fetched from R2 then cached.
 */
export function createR2Store(opts: R2StoreOptions): BlobStore {
  const local = createLocalStore(opts.root);
  const endpoint = opts.endpoint?.trim() || `https://${opts.accountId}.r2.cloudflarestorage.com`;
  const client = new S3Client({
    region: "auto",
    endpoint,
    credentials: {
      accessKeyId: opts.accessKeyId,
      secretAccessKey: opts.secretAccessKey,
    },
  });
  const bucket = opts.bucket;

  return {
    kind: "cloud",
    localPath: (key) => local.localPath(key),

    async read(key: string) {
      if (await local.exists(key)) return local.read(key);
      const out = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
      const data = await streamToBuffer(out.Body);
      await local.write(key, data);
      return data;
    },

    async write(key: string, data: Buffer, contentType?: string) {
      await local.write(key, data);
      await client.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: data,
          ContentType: contentType ?? guessContentType(key),
        }),
      );
    },

    async exists(key: string) {
      if (await local.exists(key)) return true;
      try {
        await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
        return true;
      } catch {
        return false;
      }
    },

    async list(prefix = "") {
      const normalized = prefix.replace(/^\/+|\/+$/g, "");
      const remote: string[] = [];
      let token: string | undefined;
      do {
        const page = await client.send(
          new ListObjectsV2Command({
            Bucket: bucket,
            Prefix: normalized || undefined,
            ContinuationToken: token,
          }),
        );
        for (const obj of page.Contents ?? []) {
          if (!obj.Key) continue;
          if (
            !normalized ||
            obj.Key === normalized ||
            obj.Key.startsWith(`${normalized}/`)
          ) {
            remote.push(obj.Key);
          }
        }
        token = page.IsTruncated ? page.NextContinuationToken : undefined;
      } while (token);

      const localKeys = await local.list(prefix);
      return [...new Set([...remote, ...localKeys])].sort();
    },

    async removePrefix(projectId: string) {
      const keys = await this.list(projectId);
      for (let i = 0; i < keys.length; i += 1000) {
        const slice = keys.slice(i, i + 1000);
        if (!slice.length) continue;
        await client.send(
          new DeleteObjectsCommand({
            Bucket: bucket,
            Delete: { Objects: slice.map((Key) => ({ Key })), Quiet: true },
          }),
        );
      }
      await local.removePrefix(projectId);
      await fs.rm(path.join(opts.root, projectId), { recursive: true, force: true });
    },
  };
}

/** True when all required R2 env vars are set. */
export function r2ConfigFromEnv(): R2StoreOptions | null {
  const accountId = process.env.R2_ACCOUNT_ID?.trim() || "";
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim() || "";
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim() || "";
  const bucket = process.env.R2_BUCKET?.trim() || "";
  const endpoint = process.env.R2_ENDPOINT?.trim() || undefined;
  if (!accountId || !accessKeyId || !secretAccessKey || !bucket) return null;
  return { root: "", accountId, accessKeyId, secretAccessKey, bucket, endpoint };
}
