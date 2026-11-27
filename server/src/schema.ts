import { z } from "zod";

/* -------------------------------------------------------------------------- */
/* The shot plan, as extracted from the Shot Planner PDF.                      */
/* These schemas are also sent to the model as strict structured-output        */
/* formats, so every field is required and "missing" is expressed as null.     */
/* -------------------------------------------------------------------------- */

export const DialogueSchema = z.object({
  speaker: z.string().describe("Who speaks, as written in the plan, e.g. THEO"),
  line: z.string().describe("The spoken line, without quotation marks"),
  delivery: z.string().describe("The delivery note under the line, e.g. 'bored sigh, flat'. Empty string if none."),
});

export const ShotSchema = z.object({
  id: z.string().describe("Shot id exactly as written, e.g. S01_SH01"),
  seconds: z.number().describe("Duration in seconds"),
  framing: z.string().describe("Framing, e.g. Wide, Medium, Medium-wide, Close-up"),
  camera: z.string().describe("Camera note, e.g. 'Static', 'Slow push-in', 'Static, low angle'"),
  cast: z
    .array(z.string())
    .describe("Each character or group in the shot as a separate entry, e.g. ['Theo', 'Ben', 'villagers']"),
  location: z.string().describe("Location name for this shot, matching the Locations table"),
  action: z.string().describe("The 'What we see' text, complete and unedited"),
  dialogue: DialogueSchema.nullable().describe("null when the plan says None"),
  emotion: z.string(),
  sound: z.string(),
});

export const SceneSchema = z.object({
  id: z.string().describe("Scene id, e.g. S01"),
  title: z.string().describe("Scene title, e.g. 'The first cry'"),
  setting: z.string().describe("The scene's setting line, e.g. 'Hillside pasture and village square'"),
  timeOfDay: z.string().describe("Time of day from the scene heading, e.g. 'morning', 'dusk into night'"),
  shots: z.array(ShotSchema),
});

export const PlanCharacterSchema = z.object({
  name: z.string(),
  role: z.string(),
  look: z.string().describe("The LOOK column, complete and unedited"),
  personality: z.string().describe("The PERSONALITY AND VOICE column, complete and unedited"),
});

export const PlanLocationSchema = z.object({
  name: z.string(),
  description: z.string().describe("The DESCRIPTION column, complete and unedited"),
});

export const PlanSchema = z.object({
  title: z.string(),
  logline: z.string().describe("The one-sentence summary under the title"),
  creatorIntent: z.string().describe("The 'Creator's intent' text, complete"),
  aspectRatio: z.string().describe("e.g. 16:9"),
  fps: z.number().nullable(),
  header: z
    .object({
      scenes: z.number().nullable(),
      shots: z.number().nullable(),
      dialogueLines: z.number().nullable(),
      runningTimeSec: z.number().nullable(),
    })
    .describe("The totals printed in the plan's header. Copy them as printed; do not recount."),
  characters: z.array(PlanCharacterSchema),
  locations: z.array(PlanLocationSchema),
  scenes: z.array(SceneSchema),
});

/** Model output: one locked style line plus a locked look for every reference entry. */
export const LooksSchema = z.object({
  styleLine: z.string(),
  entries: z.array(
    z.object({
      id: z.string().describe("The entry id exactly as given"),
      look: z.string(),
      traits: z.array(z.string()),
    }),
  ),
});

/** Model output: a look and traits read off an uploaded piece of art. */
export const ArtLookSchema = z.object({
  look: z.string(),
  traits: z.array(z.string()),
});

/** Model output: the raw result of one review. */
export const ReviewResultSchema = z.object({
  observed: z.string().describe("Two or three sentences describing what is actually in the image under review"),
  results: z.array(
    z.object({
      id: z.string().describe("The check id exactly as given"),
      pass: z.boolean(),
      reason: z.string().describe("One short sentence naming the specific thing seen"),
    }),
  ),
  fixInstruction: z
    .string()
    .describe("If any check fails: one or two imperative sentences an image editor can act on. Empty string if all pass."),
});

/* -------------------------------------------------------------------------- */
/* Project state, as stored in data/<projectId>/project.json                   */
/* -------------------------------------------------------------------------- */

export const ReviewCheckSchema = z.object({
  id: z.string(),
  label: z.string(),
  criterion: z.string(),
  pass: z.boolean(),
  reason: z.string(),
});

export const ReviewSchema = z.object({
  verdict: z.enum(["pass", "fail"]),
  observed: z.string(),
  checks: z.array(ReviewCheckSchema),
  fixInstruction: z.string(),
  model: z.string(),
  reviewedAt: z.string(),
});

export const ImageVersionSchema = z.object({
  file: z.string().describe("Path relative to the project folder"),
  thumb: z.string().describe("Small preview, relative to the project folder"),
  createdAt: z.string(),
  origin: z.enum(["generated", "uploaded", "fix"]),
  note: z.string().nullable().describe("Fix instruction or regenerate note that produced this version"),
  review: ReviewSchema.nullable(),
});

export const TurntableViewSchema = z.object({
  angle: z.number().describe("Yaw in degrees, 0 = front"),
  file: z.string(),
  thumb: z.string(),
});

export const ReferenceSchema = z.object({
  id: z.string(),
  kind: z.enum(["character", "group", "location"]),
  name: z.string(),
  role: z.string().describe("Short subtitle: the character's role, or empty for locations"),
  description: z.string().describe("The source text from the plan"),
  look: z.string().describe("Locked look, pasted verbatim into every prompt that uses this reference"),
  traits: z.array(z.string()).describe("Short checkable traits used by the review"),
  flag: z.string().nullable().describe("Something the creator should know before approving"),
  status: z.enum(["pending", "generating", "ready", "error"]),
  error: z.string().nullable(),
  versions: z.array(ImageVersionSchema),
  current: z.number(),
  /** Cropped yaw frames for the 360° character viewer. Empty for groups/locations and older projects. */
  views: z.array(TurntableViewSchema).default([]),
});

export const ShotImageSchema = z.object({
  shotId: z.string(),
  status: z.enum(["idle", "generating", "reviewing", "ready", "error"]),
  error: z.string().nullable(),
  versions: z.array(ImageVersionSchema),
  current: z.number(),
});

export const GatesSchema = z.object({
  references: z.boolean(),
  boards: z.boolean(),
  shots: z.boolean(),
});

export const UsageStepSchema = z.enum([
  "parse",
  "looks",
  "references",
  "panels",
  "renders",
  "review",
  "fix",
  "art",
  "other",
]);

export const UsageEventSchema = z.object({
  at: z.string(),
  step: UsageStepSchema,
  kind: z.enum(["image", "vision"]),
  model: z.string(),
  label: z.string(),
  inputTokens: z.number(),
  outputTokens: z.number(),
  totalTokens: z.number(),
  cachedInputTokens: z.number(),
  estimatedUsd: z.number(),
  savedUsd: z.number(),
  cacheHit: z.boolean(),
});

export const UsageStepBucketSchema = z.object({
  estimatedUsd: z.number(),
  totalTokens: z.number(),
  calls: z.number(),
  savedUsd: z.number(),
});

export const UsageLedgerSchema = z.object({
  estimatedUsd: z.number(),
  savedUsd: z.number(),
  inputTokens: z.number(),
  outputTokens: z.number(),
  totalTokens: z.number(),
  cachedInputTokens: z.number(),
  imageCalls: z.number(),
  visionCalls: z.number(),
  cacheHits: z.number(),
  byStep: z.record(z.string(), UsageStepBucketSchema),
  events: z.array(UsageEventSchema),
});

export const ProjectSchema = z.object({
  id: z.string(),
  createdAt: z.string(),
  pdfName: z.string(),
  status: z.enum(["parsing", "ready", "error"]),
  statusDetail: z.string().nullable(),
  error: z.string().nullable(),
  plan: PlanSchema.nullable(),
  planWarnings: z.array(z.string()),
  styleLine: z.string(),
  references: z.array(ReferenceSchema),
  panels: z.record(z.string(), ShotImageSchema),
  renders: z.record(z.string(), ShotImageSchema),
  gates: GatesSchema,
  /** AI spend + token meter. Defaulted for older projects. */
  usage: UsageLedgerSchema.default({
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
  }),
});

export type Dialogue = z.infer<typeof DialogueSchema>;
export type Shot = z.infer<typeof ShotSchema>;
export type Scene = z.infer<typeof SceneSchema>;
export type Plan = z.infer<typeof PlanSchema>;
export type ReviewCheck = z.infer<typeof ReviewCheckSchema>;
export type Review = z.infer<typeof ReviewSchema>;
export type ImageVersion = z.infer<typeof ImageVersionSchema>;
export type TurntableView = z.infer<typeof TurntableViewSchema>;
export type Reference = z.infer<typeof ReferenceSchema>;
export type ShotImage = z.infer<typeof ShotImageSchema>;
export type Gates = z.infer<typeof GatesSchema>;
export type UsageStep = z.infer<typeof UsageStepSchema>;
export type UsageEvent = z.infer<typeof UsageEventSchema>;
export type UsageLedger = z.infer<typeof UsageLedgerSchema>;
export type Project = z.infer<typeof ProjectSchema>;

export type GateName = keyof Gates;
export type ShotImageKind = "panels" | "renders";

export interface ProjectSummary {
  id: string;
  createdAt: string;
  pdfName: string;
  title: string | null;
  status: Project["status"];
  gates: Gates;
  estimatedUsd: number;
  totalTokens: number;
  /** Best preview image path relative to the project folder, or null if none yet. */
  thumb: string | null;
}

export interface AppConfig {
  hasKey: boolean;
  imageModel: string;
  visionModel: string;
  panelSize: string;
  renderSize: string;
  sheetQuality: string;
  panelQuality: string;
  renderQuality: string;
  pricingNote: string;
  optimizations: string[];
  /** Where project files are persisted: local disk or cloud object store. */
  storage: "local" | "cloud";
}
