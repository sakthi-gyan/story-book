import sharp from "sharp";
import { askVision, compactImageForModel, config, describeError, generateImage } from "../openai";
import { ART_LOOK_INSTRUCTIONS, sheetPrompt, type CharacterSheetMode } from "../prompts";
import { ArtLookSchema, type Project, type Reference, type TurntableView } from "../schema";
import { HttpError, currentVersion, readImage, save, saveImage } from "../store";
import { withMeter } from "../usage";
import { requirePlan } from "./shots";

/** Eight equal yaw steps for the character 360° viewer (0°…315°). A 360° wrap frame is appended after extract. */
export const TURNTABLE_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315] as const;
const TURNTABLE_FRAMES = TURNTABLE_ANGLES.length;

// Character turntables are wide (8 panels); groups stay 3:2; locations are 16:9.
const SHEET_SIZE: Record<Reference["kind"], string> = {
  character: "1536x1024",
  group: "1536x1024",
  location: "1536x864",
};

export function findReference(project: Project, refId: string): Reference {
  const ref = project.references.find((r) => r.id === refId);
  if (!ref) throw new HttpError(404, "Reference not found");
  return ref;
}

/**
 * Sheets are drawn separately, so without help their painting styles drift apart. The first
 * finished sheet (a character if there is one) is attached to every later sheet as a style guide.
 */
function styleAnchor(project: Project, except: Reference | null): Reference | null {
  const ready = project.references.filter((r) => r !== except && r.status === "ready" && currentVersion(r));
  return ready.find((r) => r.kind === "character") ?? ready[0] ?? null;
}

/**
 * Slice a horizontal 8-panel turntable strip into individual yaw frames for the 360° viewer.
 * Returns [] if the image cannot be divided cleanly.
 */
async function extractTurntableViews(project: Project, refId: string, data: Buffer): Promise<TurntableView[]> {
  try {
    const meta = await sharp(data).metadata();
    const width = meta.width ?? 0;
    const height = meta.height ?? 0;
    // Only slice sheets that look like a wide multi-panel strip (not a single portrait).
    if (width < TURNTABLE_FRAMES * 48 || height < 64 || width / height < 1.25) return [];

    const frameW = Math.floor(width / TURNTABLE_FRAMES);
    const views: TurntableView[] = [];
    for (let i = 0; i < TURNTABLE_FRAMES; i++) {
      const frame = await sharp(data)
        .extract({ left: i * frameW, top: 0, width: frameW, height })
        .png()
        .toBuffer();
      const saved = await saveImage(project, "references/views", `${refId}-a${TURNTABLE_ANGLES[i]}`, frame, "png");
      views.push({ angle: TURNTABLE_ANGLES[i], file: saved.file, thumb: saved.thumb });
    }
    // Close the loop: 360° reuses the front frame so the scrubber reaches a full turn.
    if (views.length) {
      const front = views[0];
      views.push({ angle: 360, file: front.file, thumb: front.thumb });
    }
    return views;
  } catch (err) {
    console.warn(`Turntable extract failed for ${refId}:`, describeError(err));
    return [];
  }
}

async function renderSheetImage(
  project: Project,
  ref: Reference,
  note: string | null,
  mode: CharacterSheetMode,
  references: { name: string; data: Buffer }[],
): Promise<Buffer> {
  return generateImage({
    prompt: sheetPrompt(ref, project.styleLine, references.length > 0, note, mode),
    size: SHEET_SIZE[ref.kind],
    quality: config.sheetQuality,
    format: "png",
    label: `sheet ${mode === "sheet2d" ? "2d" : ref.kind} ${ref.name}`,
    references,
  });
}

/**
 * Draw one sheet. Characters try a 3D turntable first; if that image call fails, one 2D sheet is
 * drawn instead (never both on success). The caller has already set status to "generating".
 */
async function drawSheet(project: Project, ref: Reference, note: string | null): Promise<void> {
  try {
    const anchor = styleAnchor(project, ref);
    const anchorVersion = anchor && currentVersion(anchor);
    const references = anchorVersion
      ? [
          {
            name: "style-reference.png",
            // Style anchor only needs painting style — a compact copy cuts image-input tokens.
            data: await compactImageForModel(await readImage(project, anchorVersion.file), 768),
          },
        ]
      : [];

    let mode: CharacterSheetMode = "turntable3d";
    let data: Buffer;
    let fallbackNote: string | null = null;

    if (ref.kind === "character") {
      try {
        data = await renderSheetImage(project, ref, note, "turntable3d", references);
      } catch (err) {
        console.warn(`3D turntable failed for ${ref.name}; generating 2D sheet instead:`, describeError(err));
        data = await renderSheetImage(project, ref, note, "sheet2d", references);
        mode = "sheet2d";
        fallbackNote = "2D fallback after 3D failed";
      }
    } else {
      data = await renderSheetImage(project, ref, note, "turntable3d", references);
    }

    const saved = await saveImage(project, "references", ref.id, data, "png");
    const versionNote = [note, fallbackNote].filter(Boolean).join(" · ") || null;
    ref.versions.push({
      ...saved,
      createdAt: new Date().toISOString(),
      origin: "generated",
      note: versionNote,
      review: null,
    });
    ref.current = ref.versions.length - 1;
    // Slice only successful 3D strips. Empty views → UI shows the sheet as a flat image.
    ref.views = ref.kind === "character" && mode === "turntable3d" ? await extractTurntableViews(project, ref.id, data) : [];
    ref.error = null;
    ref.status = "ready";
  } catch (err) {
    ref.status = ref.versions.length ? "ready" : "error";
    ref.error = describeError(err);
  }
  save(project);
}

/**
 * Step 1: a sheet for every character, group and location. With no ids, draws every entry that
 * has no sheet yet; with ids, redraws exactly those sheets.
 */
export async function generateReferences(project: Project, ids?: string[], note?: string): Promise<void> {
  requirePlan(project);
  const wanted = ids ? project.references.filter((r) => ids.includes(r.id)) : project.references.filter((r) => !r.versions.length);
  const targets = wanted.filter((r) => r.status !== "generating");
  if (!targets.length) return;
  for (const ref of targets) {
    ref.status = "generating";
    ref.error = null;
  }
  save(project);

  const extra = note?.trim() || null;
  await withMeter(project, "references", async () => {
    let rest = targets;
    if (!styleAnchor(project, null)) {
      const first = targets.find((r) => r.kind === "character") ?? targets[0];
      await drawSheet(project, first, extra);
      rest = targets.filter((r) => r !== first);
    }
    await Promise.all(rest.map((ref) => drawSheet(project, ref, extra)));
  });
}

/**
 * Existing art replaces generation for one entry. The art becomes the sheet, and its look and
 * traits are re-read from the art so prompts and reviews agree with what the art shows.
 */
export async function uploadArt(project: Project, refId: string, upload: Buffer): Promise<void> {
  requirePlan(project);
  const ref = findReference(project, refId);
  if (ref.status === "generating") throw new HttpError(409, "This reference is busy. Try again in a moment.");

  let png: Buffer;
  try {
    png = await sharp(upload)
      .rotate()
      .resize({ width: 2048, height: 2048, fit: "inside", withoutEnlargement: true })
      .png()
      .toBuffer();
  } catch {
    throw new HttpError(400, "That file could not be read as an image. Use a PNG, JPEG or WebP.");
  }

  const saved = await saveImage(project, "references", ref.id, png, "png");
  ref.versions.push({ ...saved, createdAt: new Date().toISOString(), origin: "uploaded", note: null, review: null });
  ref.current = ref.versions.length - 1;
  // Uploaded art is a single image — try a turntable split only when it looks like an 8-panel strip.
  ref.views = ref.kind === "character" ? await extractTurntableViews(project, ref.id, png) : [];
  ref.status = "generating";
  ref.error = null;
  save(project);

  try {
    const art = await withMeter(project, "art", () =>
      askVision({
        schema: ArtLookSchema,
        name: "art_look",
        instructions: ART_LOOK_INSTRUCTIONS,
        parts: [
          {
            type: "text",
            text: `Entry: ${ref.kind} "${ref.name}"${ref.role ? ` (${ref.role})` : ""}.\nWritten description: ${ref.look}`,
          },
          { type: "image", data: png, detail: "high" },
        ],
        label: `art look ${ref.name}`,
      }),
    );
    if (art.look.trim()) ref.look = art.look.trim();
    const traits = art.traits.map((t) => t.trim()).filter(Boolean);
    if (traits.length) ref.traits = traits;
  } catch (err) {
    ref.error = `The art was saved, but its look could not be read from it: ${describeError(err)}`;
  }
  ref.status = "ready";
  save(project);
}
