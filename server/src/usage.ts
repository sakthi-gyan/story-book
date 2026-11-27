import { AsyncLocalStorage } from "node:async_hooks";
import { createHash } from "node:crypto";
import type { Project, UsageEvent, UsageLedger, UsageStep } from "./schema";
import { save } from "./store";

const envNum = (name: string, fallback: number) => {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
};

/**
 * Approximate USD pricing (per 1M tokens). Override via env when your account rates differ.
 * Image calls often report token usage; if they don't, we fall back to a flat per-image estimate.
 */
export const pricing = {
  currency: "USD",
  visionInputPerMTok: envNum("PRICE_VISION_INPUT_PER_MTOK", 2.5),
  visionCachedInputPerMTok: envNum("PRICE_VISION_CACHED_INPUT_PER_MTOK", 0.25),
  visionOutputPerMTok: envNum("PRICE_VISION_OUTPUT_PER_MTOK", 10),
  imageInputPerMTok: envNum("PRICE_IMAGE_INPUT_PER_MTOK", 10),
  imageOutputPerMTok: envNum("PRICE_IMAGE_OUTPUT_PER_MTOK", 40),
  imageFlatUsd: {
    low: envNum("PRICE_IMAGE_FLAT_LOW", 0.02),
    medium: envNum("PRICE_IMAGE_FLAT_MEDIUM", 0.07),
    high: envNum("PRICE_IMAGE_FLAT_HIGH", 0.19),
    xhigh: envNum("PRICE_IMAGE_FLAT_XHIGH", 0.3),
    max: envNum("PRICE_IMAGE_FLAT_MAX", 0.4),
    auto: envNum("PRICE_IMAGE_FLAT_MEDIUM", 0.07),
  } as Record<string, number>,
};

export function emptyUsage(): UsageLedger {
  return {
    estimatedUsd: 0,
    savedUsd: 0,
    inputTokens: 0,
    outputTokens: 0,
    totalTokens: 0,
    cachedInputTokens: 0,
    imageCalls: 0,
    visionCalls: 0,
    cacheHits: 0,
    byStep: {},
    events: [],
  };
}

export function ensureUsage(project: Project): UsageLedger {
  if (!project.usage) project.usage = emptyUsage();
  return project.usage;
}

interface MeterStore {
  project: Project;
  step: UsageStep;
}

const meter = new AsyncLocalStorage<MeterStore>();

/** Run a pipeline job while attributing every OpenAI call to this project + step. */
export function withMeter<T>(project: Project, step: UsageStep, fn: () => Promise<T>): Promise<T> {
  ensureUsage(project);
  return meter.run({ project, step }, fn);
}

export function currentMeter(): MeterStore | undefined {
  return meter.getStore();
}

export function hashPayload(parts: unknown[]): string {
  const h = createHash("sha256");
  for (const part of parts) {
    if (Buffer.isBuffer(part)) h.update(part);
    else h.update(typeof part === "string" ? part : JSON.stringify(part));
    h.update("\0");
  }
  return h.digest("hex");
}

export function estimateVisionUsd(inputTokens: number, cachedInputTokens: number, outputTokens: number): number {
  const uncached = Math.max(0, inputTokens - cachedInputTokens);
  return (
    (uncached / 1_000_000) * pricing.visionInputPerMTok +
    (cachedInputTokens / 1_000_000) * pricing.visionCachedInputPerMTok +
    (outputTokens / 1_000_000) * pricing.visionOutputPerMTok
  );
}

export function estimateImageUsd(opts: {
  inputTokens: number;
  outputTokens: number;
  quality: string;
}): number {
  if (opts.inputTokens + opts.outputTokens > 0) {
    return (
      (opts.inputTokens / 1_000_000) * pricing.imageInputPerMTok +
      (opts.outputTokens / 1_000_000) * pricing.imageOutputPerMTok
    );
  }
  return pricing.imageFlatUsd[opts.quality] ?? pricing.imageFlatUsd.medium;
}

export function recordUsage(partial: Omit<UsageEvent, "at" | "step"> & { step?: UsageStep }): void {
  const ctx = meter.getStore();
  if (!ctx) return;
  const ledger = ensureUsage(ctx.project);
  const event: UsageEvent = {
    at: new Date().toISOString(),
    step: partial.step ?? ctx.step,
    kind: partial.kind,
    model: partial.model,
    label: partial.label,
    inputTokens: partial.inputTokens,
    outputTokens: partial.outputTokens,
    totalTokens: partial.totalTokens,
    cachedInputTokens: partial.cachedInputTokens,
    estimatedUsd: partial.estimatedUsd,
    savedUsd: partial.savedUsd,
    cacheHit: partial.cacheHit,
  };

  ledger.events.push(event);
  // Keep the ledger bounded so project.json stays manageable.
  if (ledger.events.length > 400) ledger.events.splice(0, ledger.events.length - 400);

  ledger.inputTokens += event.inputTokens;
  ledger.outputTokens += event.outputTokens;
  ledger.totalTokens += event.totalTokens;
  ledger.cachedInputTokens += event.cachedInputTokens;
  ledger.estimatedUsd += event.estimatedUsd;
  ledger.savedUsd += event.savedUsd;
  if (event.kind === "image") ledger.imageCalls += 1;
  else ledger.visionCalls += 1;
  if (event.cacheHit) ledger.cacheHits += 1;

  const bucket = ledger.byStep[event.step] ?? { estimatedUsd: 0, totalTokens: 0, calls: 0, savedUsd: 0 };
  bucket.estimatedUsd += event.estimatedUsd;
  bucket.totalTokens += event.totalTokens;
  bucket.calls += 1;
  bucket.savedUsd += event.savedUsd;
  ledger.byStep[event.step] = bucket;

  // Round money for stable JSON.
  ledger.estimatedUsd = roundMoney(ledger.estimatedUsd);
  ledger.savedUsd = roundMoney(ledger.savedUsd);
  for (const step of Object.keys(ledger.byStep)) {
    ledger.byStep[step].estimatedUsd = roundMoney(ledger.byStep[step].estimatedUsd);
    ledger.byStep[step].savedUsd = roundMoney(ledger.byStep[step].savedUsd);
  }

  save(ctx.project);
}

function roundMoney(n: number): number {
  return Math.round(n * 1e6) / 1e6;
}

export const COST_OPTIMIZATIONS = [
  "Vision replies (parse, looks, reviews) are disk-cached by input hash — identical retries cost $0.",
  "Review attaches reference sheets at low detail; only the image under review uses high detail.",
  "Shot prompts attach the character's front turntable frame when available, not the full 8-panel strip.",
  "Style-anchor sheets are downscaled before being sent to the image model.",
  "Default render size/quality are medium-tier; raise RENDER_SIZE / RENDER_QUALITY only when needed.",
  "Static review/parse instructions sit in the `instructions` field so the API can reuse prompt cache.",
];
