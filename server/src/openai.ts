import OpenAI, { toFile } from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import type { ResponseInputContent } from "openai/resources/responses/responses";
import pLimit from "p-limit";
import sharp from "sharp";
import type { z } from "zod";
import { readVisionCache, writeVisionCache } from "./cache";
import { HttpError } from "./store";
import {
  COST_OPTIMIZATIONS,
  estimateImageUsd,
  estimateVisionUsd,
  hashPayload,
  recordUsage,
} from "./usage";

const env = (name: string, fallback: string): string => process.env[name]?.trim() || fallback;

export type ImageQuality = "low" | "medium" | "high" | "xhigh" | "max" | "auto";

export const config = {
  imageModel: env("IMAGE_MODEL", "gpt-image-2.6-sunburst"),
  visionModel: env("VISION_MODEL", "gpt-6.2-sol"),
  // Medium defaults keep a full film run affordable; raise in .env when you need max fidelity.
  sheetQuality: env("SHEET_QUALITY", "medium") as ImageQuality,
  panelSize: env("PANEL_SIZE", "1280x720"),
  panelQuality: env("PANEL_QUALITY", "low") as ImageQuality,
  renderSize: env("RENDER_SIZE", "1920x1088"),
  renderQuality: env("RENDER_QUALITY", "medium") as ImageQuality,
  concurrency: Math.max(1, Number(env("CONCURRENCY", "4")) || 4),
  /** Long-edge cap for images sent to the vision model. */
  visionMaxEdge: Math.max(512, Number(env("VISION_MAX_EDGE", "1280")) || 1280),
  get hasKey(): boolean {
    return Boolean(process.env.OPENAI_API_KEY?.trim());
  },
  optimizations: COST_OPTIMIZATIONS,
};

let client: OpenAI | null = null;

function openai(): OpenAI {
  if (!config.hasKey) {
    throw new HttpError(400, "OPENAI_API_KEY is not set. Add it to .env at the repo root and restart the server.");
  }
  // The SDK retries rate limits and server errors itself, with exponential backoff.
  client ??= new OpenAI({ maxRetries: 5, timeout: 10 * 60 * 1000 });
  return client;
}

const imageLimit = pLimit(config.concurrency);
const visionLimit = pLimit(8);

/** A readable one-line message for anything the OpenAI SDK (or anything else) throws. */
export function describeError(err: unknown): string {
  if (err instanceof OpenAI.APIError) {
    const status = err.status ? `${err.status}: ` : "";
    return `OpenAI ${status}${err.message}`;
  }
  return err instanceof Error ? err.message : String(err);
}

export function isBadRequest(err: unknown): boolean {
  return err instanceof OpenAI.APIError && err.status === 400;
}

/* --------------------------------- images --------------------------------- */

export interface ImageInput {
  /** File name including extension; the extension decides the MIME type. */
  name: string;
  data: Buffer;
}

export interface ImageRequest {
  prompt: string;
  size: string;
  quality: ImageQuality;
  format: "png" | "jpeg";
  /** Reference images. When present the edit endpoint is used so the model can see them. */
  references?: ImageInput[];
  /** Short label for the cost ledger. */
  label?: string;
}

function mimeOf(name: string): string {
  if (/\.jpe?g$/i.test(name)) return "image/jpeg";
  if (/\.webp$/i.test(name)) return "image/webp";
  return "image/png";
}

/** Downscale large style/reference attachments so image-input tokens stay smaller. */
export async function compactImageForModel(data: Buffer, maxEdge = 1024): Promise<Buffer> {
  return sharp(data)
    .resize({ width: maxEdge, height: maxEdge, fit: "inside", withoutEnlargement: true })
    .png({ compressionLevel: 8 })
    .toBuffer();
}

export function generateImage(request: ImageRequest): Promise<Buffer> {
  return imageLimit(async () => {
    const common = {
      model: config.imageModel,
      prompt: request.prompt,
      size: request.size,
      quality: request.quality,
      output_format: request.format,
      n: 1,
    } as const;

    const references = request.references ?? [];
    const response = references.length
      ? await openai().images.edit({
          ...common,
          image: await Promise.all(references.map((r) => toFile(r.data, r.name, { type: mimeOf(r.name) }))),
        })
      : await openai().images.generate(common);

    const b64 = response.data?.[0]?.b64_json;
    if (!b64) throw new Error("The image model returned no image.");

    const usage = response.usage;
    const inputTokens = usage?.input_tokens ?? 0;
    const outputTokens = usage?.output_tokens ?? 0;
    const totalTokens = usage?.total_tokens ?? inputTokens + outputTokens;
    recordUsage({
      kind: "image",
      model: config.imageModel,
      label: request.label ?? `image ${request.size} ${request.quality}`,
      inputTokens,
      outputTokens,
      totalTokens,
      cachedInputTokens: 0,
      estimatedUsd: estimateImageUsd({ inputTokens, outputTokens, quality: request.quality }),
      savedUsd: 0,
      cacheHit: false,
    });

    return Buffer.from(b64, "base64");
  });
}

/* --------------------------------- vision --------------------------------- */

export type VisionPart =
  | { type: "text"; text: string }
  | { type: "image"; data: Buffer; detail?: "low" | "high" | "auto" }
  | { type: "pdf"; data: Buffer; filename: string };

async function toContent(part: VisionPart): Promise<ResponseInputContent> {
  if (part.type === "text") return { type: "input_text", text: part.text };
  if (part.type === "pdf") {
    return {
      type: "input_file",
      filename: part.filename,
      file_data: `data:application/pdf;base64,${part.data.toString("base64")}`,
    };
  }
  // Large PNGs cost tokens without helping the review; keep a modest long edge.
  const jpeg = await sharp(part.data)
    .resize({ width: config.visionMaxEdge, height: config.visionMaxEdge, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 80 })
    .toBuffer();
  return {
    type: "input_image",
    detail: part.detail ?? "high",
    image_url: `data:image/jpeg;base64,${jpeg.toString("base64")}`,
  };
}

async function visionCacheKey(options: {
  name: string;
  instructions: string;
  parts: VisionPart[];
}): Promise<string> {
  const chunks: unknown[] = [config.visionModel, options.name, options.instructions];
  for (const part of options.parts) {
    if (part.type === "text") chunks.push("text", part.text);
    else if (part.type === "pdf") chunks.push("pdf", part.filename, part.data);
    else chunks.push("image", part.detail ?? "high", part.data);
  }
  return hashPayload(chunks);
}

/** One structured-output call to the vision model. The reply is validated against `schema`. */
export function askVision<S extends z.ZodType>(options: {
  schema: S;
  name: string;
  instructions: string;
  parts: VisionPart[];
  label?: string;
}): Promise<z.infer<S>> {
  return visionLimit(async () => {
    const key = await visionCacheKey(options);
    const cached = await readVisionCache<z.infer<S>>(key);
    if (cached != null) {
      // Attribute a $0 event so the client can see cache hits cutting spend.
      const wouldHave = estimateVisionUsd(2_000, 0, 400);
      recordUsage({
        kind: "vision",
        model: config.visionModel,
        label: `${options.label ?? options.name} (cache hit)`,
        inputTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
        cachedInputTokens: 0,
        estimatedUsd: 0,
        savedUsd: wouldHave,
        cacheHit: true,
      });
      return cached;
    }

    const content = await Promise.all(options.parts.map(toContent));
    const response = await openai().responses.parse({
      model: config.visionModel,
      instructions: options.instructions,
      input: [{ role: "user", content }],
      text: { format: zodTextFormat(options.schema, options.name) },
    });
    if (response.output_parsed == null) {
      throw new Error(`The vision model returned no usable ${options.name} (status: ${response.status ?? "unknown"}).`);
    }

    const usage = response.usage;
    const inputTokens = usage?.input_tokens ?? 0;
    const outputTokens = usage?.output_tokens ?? 0;
    const totalTokens = usage?.total_tokens ?? inputTokens + outputTokens;
    const cachedInputTokens = usage?.input_tokens_details?.cached_tokens ?? 0;
    const estimatedUsd = estimateVisionUsd(inputTokens, cachedInputTokens, outputTokens);
    const fullInputUsd = estimateVisionUsd(inputTokens, 0, outputTokens);
    recordUsage({
      kind: "vision",
      model: config.visionModel,
      label: options.label ?? options.name,
      inputTokens,
      outputTokens,
      totalTokens,
      cachedInputTokens,
      estimatedUsd,
      savedUsd: Math.max(0, fullInputUsd - estimatedUsd),
      cacheHit: false,
    });

    const parsed = response.output_parsed as z.infer<S>;
    await writeVisionCache(key, parsed);
    return parsed;
  });
}
