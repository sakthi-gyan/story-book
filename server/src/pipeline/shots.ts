import { compactImageForModel, config, describeError, generateImage, type ImageInput } from "../openai";
import { fixPrompt, panelPrompt, referenceLabel, renderPrompt, type ShotContext } from "../prompts";
import type { Plan, Project, Reference, Scene, Shot, ShotImage, ShotImageKind } from "../schema";
import { HttpError, currentVersion, readImage, save, saveImage } from "../store";

/** "The wolf" and "the wolf" and "Wolf" are the same cast member. */
export function nameKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/^the /, "");
}

export function slug(name: string): string {
  return nameKey(name).replace(/ /g, "-") || "item";
}

export function allShots(plan: Plan): { shot: Shot; scene: Scene }[] {
  return plan.scenes.flatMap((scene) => scene.shots.map((shot) => ({ shot, scene })));
}

export function requirePlan(project: Project): Plan {
  if (project.status !== "ready" || !project.plan) throw new HttpError(409, "The plan has not been read yet.");
  return project.plan;
}

export function shotContext(project: Project, shotId: string): ShotContext {
  const plan = requirePlan(project);
  const found = allShots(plan).find((s) => s.shot.id === shotId);
  if (!found) throw new HttpError(404, `Shot ${shotId} is not in the plan.`);

  const people = project.references.filter((r) => r.kind !== "location");
  const cast: Reference[] = [];
  for (const name of found.shot.cast) {
    const ref = people.find((r) => nameKey(r.name) === nameKey(name));
    if (ref && !cast.includes(ref)) cast.push(ref);
  }
  const location =
    project.references.find((r) => r.kind === "location" && nameKey(r.name) === nameKey(found.shot.location)) ?? null;
  const absent = people.filter((r) => r.kind === "character" && !cast.includes(r)).map((r) => r.name);

  return { ...found, cast, location, styleLine: project.styleLine, absent };
}

/** The approved sheets for a shot's cast and location, ready to attach to an image or review call. */
export async function referenceInputs(
  project: Project,
  ctx: ShotContext,
): Promise<{ inputs: ImageInput[]; labels: string[] }> {
  const inputs: ImageInput[] = [];
  const labels: string[] = [];
  // The image model takes 16 images; one slot is kept for the panel being edited or followed.
  const refs = [...ctx.cast, ...(ctx.location ? [ctx.location] : [])].slice(0, 15);
  for (const ref of refs) {
    const version = currentVersion(ref);
    if (!version) continue;
    // Prefer the front turntable frame for characters — much cheaper than the full 8-panel strip.
    const front = ref.kind === "character" ? ref.views?.find((v) => v.angle === 0) ?? ref.views?.[0] : null;
    const relative = front?.file ?? version.file;
    const data = await compactImageForModel(await readImage(project, relative), 1024);
    inputs.push({ name: `${ref.id}.png`, data });
    labels.push(referenceLabel(ref));
  }
  return { inputs, labels };
}

export function isBusy(image: ShotImage): boolean {
  return image.status === "generating" || image.status === "reviewing";
}

export function shotImage(project: Project, kind: ShotImageKind, shotId: string): ShotImage {
  const image = project[kind][shotId];
  if (!image) throw new HttpError(404, `Shot ${shotId} is not in the plan.`);
  return image;
}

/**
 * Draw one panel or render, or apply a fix to the current one. The caller has already set the
 * status to "generating". Returns true when a new version was saved.
 */
export async function drawShotImage(
  project: Project,
  kind: ShotImageKind,
  shotId: string,
  fixInstruction?: string,
  generateNote?: string | null,
): Promise<boolean> {
  const image = shotImage(project, kind, shotId);
  const isPanel = kind === "panels";
  try {
    const ctx = shotContext(project, shotId);
    const { inputs, labels } = await referenceInputs(project, ctx);
    let prompt: string;
    const extra = generateNote?.trim() || null;

    if (fixInstruction) {
      const current = currentVersion(image);
      if (!current) throw new Error("There is no image to fix yet.");
      inputs.push({ name: isPanel ? "current.jpg" : "current.png", data: await readImage(project, current.file) });
      labels.push(`The current ${isPanel ? "storyboard panel" : "final frame"}, which is the image to edit`);
      prompt = fixPrompt(ctx, kind, labels, fixInstruction);
    } else if (isPanel) {
      prompt = panelPrompt(ctx, labels, extra);
    } else {
      const panel = currentVersion(shotImage(project, "panels", shotId));
      if (!panel) throw new Error("This shot has no approved storyboard panel.");
      inputs.push({ name: "approved-panel.jpg", data: await readImage(project, panel.file) });
      labels.push("The approved storyboard panel for this shot");
      prompt = renderPrompt(ctx, labels, extra);
    }

    const data = await generateImage({
      prompt,
      size: isPanel ? config.panelSize : config.renderSize,
      quality: isPanel ? config.panelQuality : config.renderQuality,
      format: isPanel ? "jpeg" : "png",
      references: inputs,
      label: fixInstruction
        ? `fix ${kind.slice(0, -1)} ${shotId}`
        : `${isPanel ? "panel" : "render"} ${shotId}`,
    });
    const saved = await saveImage(project, kind, shotId, data, isPanel ? "jpg" : "png");
    image.versions.push({
      ...saved,
      createdAt: new Date().toISOString(),
      origin: fixInstruction ? "fix" : "generated",
      note: fixInstruction ?? extra,
      review: null,
    });
    image.current = image.versions.length - 1;
    image.status = "ready";
    save(project);
    return true;
  } catch (err) {
    image.status = image.versions.length ? "ready" : "error";
    image.error = describeError(err);
    save(project);
    return false;
  }
}
