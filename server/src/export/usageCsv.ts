import type { Project } from "../schema";
import { ensureUsage } from "../usage";

function csvEscape(value: string | number | boolean): string {
  const text = String(value);
  if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

/** Flat usage log for the delivery zip — one row per metered call. */
export function buildUsageCsv(project: Project): string {
  const usage = ensureUsage(project);
  const header = [
    "at",
    "step",
    "kind",
    "model",
    "label",
    "inputTokens",
    "outputTokens",
    "totalTokens",
    "cachedInputTokens",
    "estimatedUsd",
    "savedUsd",
    "cacheHit",
  ];
  const rows = usage.events.map((event) =>
    [
      event.at,
      event.step,
      event.kind,
      event.model,
      event.label,
      event.inputTokens,
      event.outputTokens,
      event.totalTokens,
      event.cachedInputTokens,
      event.estimatedUsd.toFixed(6),
      event.savedUsd.toFixed(6),
      event.cacheHit,
    ]
      .map(csvEscape)
      .join(","),
  );
  const summary = [
    "",
    `# totalEstimatedUsd,${usage.estimatedUsd.toFixed(6)}`,
    `# totalSavedUsd,${usage.savedUsd.toFixed(6)}`,
    `# totalTokens,${usage.totalTokens}`,
    `# imageCalls,${usage.imageCalls}`,
    `# visionCalls,${usage.visionCalls}`,
    `# cacheHits,${usage.cacheHits}`,
  ];
  return [header.join(","), ...rows, ...summary].join("\n");
}
