import type { Plan, Reference, Scene, Shot, ShotImageKind } from "./schema";

/** Everything a prompt needs to know about one shot. */
export interface ShotContext {
  shot: Shot;
  scene: Scene;
  /** References for the shot's cast, in cast order. */
  cast: Reference[];
  location: Reference | null;
  styleLine: string;
  /** Named characters in the plan who are not in this shot. */
  absent: string[];
}

export interface CheckSpec {
  id: string;
  label: string;
  criterion: string;
}

/* ------------------------------ plan parsing ------------------------------ */

export const PARSE_INSTRUCTIONS = `You are reading an approved Shot Planner document for a short animated film. Extract it into the schema exactly.

Copy text faithfully. Do not summarise, reword, or invent anything. Fix only obvious PDF artifacts: letter-spaced headings ("S H O T S" is "SHOTS") and stray spaces before punctuation ("Wolf !" is "Wolf!").

Layout notes:
- The header shows totals for scenes, shots, dialogue lines, running time in seconds, and the format (aspect ratio and fps). Copy the totals as printed; do not recount them.
- A scene heading looks like "S01 · The first cry   Hillside pasture and village square · morning". That is id "S01", title "The first cry", setting "Hillside pasture and village square", timeOfDay "morning".
- Each shot row has these columns: SHOT, SEC, FRAMING · CAMERA, CHARACTERS · LOCATION, WHAT WE SEE, DIALOGUE, EMOTION, SOUND.
- The FRAMING · CAMERA cell has the framing first ("Wide", "Medium", "Close-up", "Medium-wide") and the camera note after it ("Static", "Slow push-in", "Static, low angle").
- The CHARACTERS · LOCATION cell lists the cast first and the location last. Put each cast member in its own entry. Keep group words such as "villagers" as their own entry.
- A DIALOGUE cell has the speaker in capitals, the line in quotation marks, and a delivery note beneath. Use null when the cell says "None".
- Include every shot of every scene, in order.`;

/* ------------------------------ locked looks ------------------------------ */

export const LOOKS_INSTRUCTIONS = `You are the art director locking the look of an animated film before any image is drawn. You are given the creator's intent and a list of entries: characters, groups and locations.

Return:
- styleLine: one sentence, at most 40 words, describing the film's visual style, taken from the creator's intent. It is pasted into every image prompt. No story content.
- For every entry, in the order given, with its id unchanged:
  - look: 35 to 70 words of purely visual description that can be pasted verbatim into an image prompt. Keep every visual fact from the plan (colours, clothing, props, hair, age, build) in the plan's own words where possible. Never contradict the plan. Leave out personality, voice and story. Add detail only where the plan leaves something open that would make two drawings differ.
  - traits: 3 to 6 short checkable visual traits, at most 8 words each, most identifying first. A reviewer will verify them in a single frame. For locations, the traits are its landmarks.

Some entries are named in the shots but not described in the plan (marked "not described in the plan"). Invent a simple look for those that fits the world and era of the described characters and locations, and keep it clearly distinct from every named character.`;

export function looksInput(plan: Plan, entries: { id: string; kind: string; name: string; text: string }[]): string {
  return [
    `Film: ${plan.title}`,
    `Logline: ${plan.logline}`,
    `Creator's intent: ${plan.creatorIntent}`,
    `Format: ${plan.aspectRatio}`,
    "",
    "Entries:",
    ...entries.map((e) => `- id: ${e.id} | ${e.kind} | ${e.name} | ${e.text}`),
  ].join("\n");
}

export const ART_LOOK_INSTRUCTIONS = `The attached image is existing art supplied by the film's creator. It now defines the fixed look of one character, group or location, and overrides the written description wherever they differ.

Return:
- look: 35 to 70 words of purely visual description of what the art shows (colours, clothing, props, hair, age, build, or for a location its landmarks), written so it can be pasted verbatim into an image prompt. Keep facts from the written description that the art does not show or contradict.
- traits: 3 to 6 short checkable visual traits, at most 8 words each, most identifying first.`;

/* ----------------------------- reference sheets ---------------------------- */

const NO_TEXT = "No text, no labels, no captions, no borders, no watermark.";

export type CharacterSheetMode = "turntable3d" | "sheet2d";

export function sheetPrompt(
  ref: Reference,
  styleLine: string,
  hasStyleReference: boolean,
  note?: string | null,
  mode: CharacterSheetMode = "turntable3d",
): string {
  const lines: string[] = [];
  if (ref.kind === "character" && mode === "sheet2d") {
    lines.push(
      "2D character reference sheet for an animated film — a clear hand-painted model sheet, not a 3D render.",
      `Art style: ${styleLine}`,
      `Character: ${ref.name}${ref.role ? `, ${ref.role}` : ""}.`,
      `Look (match exactly): ${ref.look}`,
      "Layout: one sheet on a plain warm off-white background with three full-body views side by side — front, three-quarter, and side profile — plus a head close-up. Even, neutral lighting. Identical costume and proportions in every view.",
    );
  } else if (ref.kind === "character") {
    lines.push(
      "3D character model turntable for an animated film — rendered as a polished CGI / game-engine character model, not a flat 2D drawing or paper cut-out.",
      `Art style: ${styleLine}, expressed as a fully modelled 3D character with soft studio lighting, subtle subsurface skin, and clean material definition.`,
      `Character: ${ref.name}${ref.role ? `, ${ref.role}` : ""}.`,
      `Look (match exactly): ${ref.look}`,
      "Layout: one wide image divided into exactly eight equal vertical panels side by side (no gaps, no borders, no labels). Each panel shows the SAME full-body 3D character model on a seamless soft grey studio cyclorama, standing in a neutral T-pose-relaxed stance, camera at eye level.",
      "Panel order left to right is a full 360° yaw turntable: 0° front, 45°, 90° right profile, 135°, 180° back, 225°, 270° left profile, 315° (returning toward front). Identical proportions, costume, colours and lighting in every panel. Slight ground shadow under the feet. No props other than those in the look.",
    );
  } else if (ref.kind === "group") {
    lines.push(
      "Group reference sheet for an animated film.",
      `Art style: ${styleLine}`,
      `Group: ${ref.name}.`,
      `Look (match exactly): ${ref.look}`,
      "Layout: one sheet on a plain warm off-white background showing a line-up of six distinct members of the group standing side by side, full body, front view. Even, neutral lighting.",
    );
  } else {
    lines.push(
      "Location reference painting for an animated film.",
      `Art style: ${styleLine}`,
      `Location: ${ref.name}.`,
      `Look (match exactly): ${ref.look}`,
      "A wide establishing view at eye level in clear, neutral midday light, showing every landmark named above. No people and no named characters; animals the description mentions are fine.",
    );
  }
  if (hasStyleReference) {
    lines.push(
      "The attached image is a style reference only. Match its painting style, line quality, colour warmth and level of detail. Do not copy its subject.",
    );
  }
  if (note?.trim()) lines.push(`Extra direction from the creator: ${note.trim()}`);
  lines.push(NO_TEXT);
  return lines.join("\n");
}

/* ------------------------------ shot prompts ------------------------------ */

export function referenceLabel(ref: Reference): string {
  if (ref.kind === "character") return `3D character model for ${ref.name} (front view of the locked model)`;
  if (ref.kind === "group") return `Group sheet for ${ref.name}`;
  return `Location painting of ${ref.name}`;
}

function referenceList(labels: string[]): string {
  if (!labels.length) return "";
  return ["Reference images attached, in this order:", ...labels.map((label, i) => `${i + 1}. ${label}`)].join("\n");
}

function lockedLooks(ctx: ShotContext): string {
  const lines = ["Characters in this shot (locked looks, match exactly):"];
  for (const ref of ctx.cast) {
    lines.push(`- ${ref.name}${ref.role ? `, ${ref.role}` : ""}: ${ref.look}`);
  }
  if (!ctx.cast.length) lines.push("- none");
  lines.push(
    ctx.location
      ? `Location (locked look, match exactly): ${ctx.location.name}. ${ctx.location.look}`
      : `Location: ${ctx.shot.location}.`,
  );
  return lines.join("\n");
}

function shotBlock(ctx: ShotContext): string {
  const { shot, scene } = ctx;
  const lines = [
    `Shot ${shot.id}, from scene ${scene.id} "${scene.title}".`,
    `Time of day: ${scene.timeOfDay}. If the shot description names a time, follow the shot description.`,
    `Framing: ${shot.framing}. Camera: ${shot.camera}. For a moving camera, draw the opening frame.`,
    `What we see: ${shot.action}`,
    `Emotion: ${shot.emotion}`,
  ];
  if (shot.dialogue) {
    const delivery = shot.dialogue.delivery ? `, ${shot.dialogue.delivery}` : "";
    lines.push(
      `Line spoken in this shot (for acting only, never drawn as text): ${shot.dialogue.speaker}${delivery}: "${shot.dialogue.line}"`,
    );
  }
  return lines.join("\n");
}

const FRAME_RULES =
  "Rules: only the listed characters appear, plus unnamed background animals or objects the location calls for. Each character appears once. One single frame filling the whole image: no split panels, no borders, no text, no speech bubbles, no captions, no watermark.";

function creatorNote(note?: string | null): string {
  const trimmed = note?.trim();
  return trimmed ? `Extra direction from the creator: ${trimmed}` : "";
}

export function panelPrompt(ctx: ShotContext, labels: string[], note?: string | null): string {
  return [
    "Storyboard panel for an animated film: one film frame, 16:9, painted quickly but in the film's final colours.",
    `Art style: ${ctx.styleLine}`,
    referenceList(labels),
    "The references fix the look of each character and place. Do not redesign them.",
    lockedLooks(ctx),
    shotBlock(ctx),
    creatorNote(note),
    FRAME_RULES,
  ]
    .filter(Boolean)
    .join("\n\n");
}

export function renderPrompt(ctx: ShotContext, labels: string[], note?: string | null): string {
  return [
    "Final frame for an animated film: one finished film frame, 16:9, full detail, clean and polished.",
    `Art style: ${ctx.styleLine}`,
    referenceList(labels),
    "The last reference image is the approved storyboard panel for this shot. Keep its composition, staging, poses and camera angle, and paint it at final quality. The other references fix the look of each character and place. Do not redesign them.",
    lockedLooks(ctx),
    shotBlock(ctx),
    creatorNote(note),
    FRAME_RULES,
  ]
    .filter(Boolean)
    .join("\n\n");
}

export function fixPrompt(ctx: ShotContext, kind: ShotImageKind, labels: string[], instruction: string): string {
  const noun = kind === "panels" ? "storyboard panel" : "final frame";
  return [
    `Edit the last attached image, which is the current ${noun} for shot ${ctx.shot.id}. Make only this change:`,
    instruction.trim(),
    "Keep everything else exactly as it is: composition, camera, the other characters, poses, background, painting style and lighting.",
    `Art style: ${ctx.styleLine}`,
    referenceList(labels),
    lockedLooks(ctx),
    shotBlock(ctx),
    FRAME_RULES,
  ]
    .filter(Boolean)
    .join("\n\n");
}

/* --------------------------------- review --------------------------------- */

function framingGloss(framing: string): string {
  const f = framing.toLowerCase();
  if (f.includes("close")) return "a face or a single detail fills most of the frame";
  if (f.includes("medium") && f.includes("wide")) return "full figures with a good amount of the setting around them";
  if (f.includes("medium")) return "figures shown from about the knees or waist up, or one full figure filling much of the frame";
  if (f.includes("wide")) return "a broad view of the setting with full figures small in the frame";
  return "as named";
}

/** The checklist for one shot, built from the plan and the locked references. */
export function buildChecks(ctx: ShotContext): CheckSpec[] {
  const { shot, scene } = ctx;
  const castNames = ctx.cast.map((r) => (r.kind === "group" ? `a group of ${r.name}` : r.name));
  const checks: CheckSpec[] = [
    {
      id: "cast",
      label: "Cast",
      criterion:
        `Everyone in the cast is visible: ${castNames.join(", ") || "nobody"}.` +
        (ctx.absent.length ? ` None of these appear: ${ctx.absent.join(", ")}.` : ""),
    },
  ];
  for (const ref of ctx.cast) {
    checks.push({
      id: `on_model:${ref.id}`,
      label: `On model: ${ref.name}`,
      criterion: `${ref.name} matches the reference sheet and these locked traits, wherever they are visible in this framing: ${ref.traits.join("; ")}.`,
    });
  }
  checks.push(
    {
      id: "location",
      label: "Location",
      criterion: ctx.location
        ? `The setting is ${ctx.location.name} and agrees with its reference: ${ctx.location.traits.join("; ")}. A close framing may show only part of it.`
        : `The setting is ${shot.location}.`,
    },
    {
      id: "framing",
      label: "Framing",
      criterion: `Framing is ${shot.framing} (${framingGloss(shot.framing)}). Camera: ${shot.camera}.`,
    },
    { id: "action", label: "Action", criterion: `The frame shows: ${shot.action}` },
    { id: "emotion", label: "Emotion", criterion: `Expressions and mood read as: ${shot.emotion}.` },
    {
      id: "time_of_day",
      label: "Time of day",
      criterion: `Lighting fits the scene's time of day, "${scene.timeOfDay}", and any time the shot description names.`,
    },
    {
      id: "artifacts",
      label: "Clean frame",
      criterion:
        "No drawing mistakes: no extra or missing limbs or fingers, no duplicated characters, no stray text, borders, speech bubbles or split panels.",
    },
  );
  return checks;
}

export const REVIEW_INSTRUCTIONS = `You are a strict continuity reviewer for an animated film. You check one image against the approved shot plan and the approved reference sheets, and you are expected to catch real mistakes.

The first image is the one under review. The images after it are the approved reference sheets, each introduced by a label.

How to review:
1. Look at the image and write "observed": what is actually in it. Name who is there, what they wear and hold, where they are, the light, and how the frame is composed. Describe before you judge.
2. For every check, compare the criterion with what you observed and with the reference sheets, then decide pass or fail.
   - Fail when the image contradicts the criterion: a missing or extra character, a wrong colour or garment, a missing signature prop that the framing should show, the wrong place, the wrong framing, an action that is not happening, the wrong time of day, a drawing mistake.
   - Pass when the image satisfies the criterion. A trait that this framing cannot show (boots in a close-up) is not a failure; say it is out of frame.
   - Do not fail for roughness or lack of polish. Do not pass out of politeness: if you are unsure whether something is wrong, look again at the image and the reference and decide.
3. Give each result a reason of one short sentence that names the specific thing you saw.
4. fixInstruction: if anything failed, write one or two imperative sentences an image editor can act on, covering every failure and nothing else. If everything passed, return an empty string.

Return one result for every check id you were given, using the ids unchanged.`;

export function reviewText(ctx: ShotContext, kind: ShotImageKind, checks: CheckSpec[]): string {
  const noun = kind === "panels" ? "storyboard panel" : "final frame";
  return [
    `Review this ${noun}.`,
    shotBlock(ctx),
    lockedLooks(ctx),
    "Checks:",
    ...checks.map((c) => `- id "${c.id}": ${c.criterion}`),
    "",
    "The image under review follows.",
  ].join("\n");
}
