import { askVision, config, describeError, type VisionPart } from "../openai";
import { REVIEW_INSTRUCTIONS, buildChecks, reviewText } from "../prompts";
import { ReviewResultSchema, type Project, type ShotImageKind } from "../schema";
import { HttpError, currentVersion, readImage, save } from "../store";
import { withMeter } from "../usage";
import { drawShotImage, isBusy, referenceInputs, shotContext, shotImage } from "./shots";

/**
 * Check the current version of a panel or render against its shot and the approved reference
 * sheets. The caller has already set the status to "reviewing".
 */
async function runReview(project: Project, kind: ShotImageKind, shotId: string): Promise<void> {
  const image = shotImage(project, kind, shotId);
  const version = currentVersion(image);
  try {
    if (!version) throw new Error("There is no image to review yet.");
    const ctx = shotContext(project, shotId);
    const checks = buildChecks(ctx);
    const { inputs, labels } = await referenceInputs(project, ctx);

    const parts: VisionPart[] = [
      { type: "text", text: reviewText(ctx, kind, checks) },
      // Subject stays high-detail; reference sheets use low detail to cut vision tokens.
      { type: "image", data: await readImage(project, version.file), detail: "high" },
    ];
    inputs.forEach((input, i) => {
      parts.push(
        { type: "text", text: `Approved reference: ${labels[i]}` },
        { type: "image", data: input.data, detail: "low" },
      );
    });

    const raw = await askVision({
      schema: ReviewResultSchema,
      name: "review",
      instructions: REVIEW_INSTRUCTIONS,
      parts,
      label: `review ${kind} ${shotId}`,
    });

    const byId = new Map(raw.results.map((r) => [r.id, r]));
    const results = checks.map((check) => {
      const result = byId.get(check.id);
      return {
        ...check,
        // A check the reviewer skipped is not a pass.
        pass: result?.pass ?? false,
        reason: result?.reason.trim() || "The reviewer did not return a result for this check.",
      };
    });
    const failed = results.some((r) => !r.pass);
    version.review = {
      verdict: failed ? "fail" : "pass",
      observed: raw.observed.trim(),
      checks: results,
      fixInstruction: failed ? raw.fixInstruction.trim() : "",
      model: config.visionModel,
      reviewedAt: new Date().toISOString(),
    };
    image.error = null;
  } catch (err) {
    image.error = `The review did not run: ${describeError(err)}`;
  }
  image.status = "ready";
  save(project);
}

export async function reviewImage(project: Project, kind: ShotImageKind, shotId: string): Promise<void> {
  const image = shotImage(project, kind, shotId);
  if (isBusy(image)) return;
  if (!currentVersion(image)) throw new HttpError(400, "There is no image to review yet.");
  image.status = "reviewing";
  image.error = null;
  save(project);
  await withMeter(project, "review", () => runReview(project, kind, shotId));
}

export interface DrawOptions {
  /** Run the AI reviewer after each new image. Defaults to true for panels, false for renders. */
  review?: boolean;
}

/**
 * Mark the current version as accepted so it no longer shows as "to fix".
 * Used when the creator applies a suggested fix or explicitly accepts a failing review.
 */
export function acceptImageReview(project: Project, kind: ShotImageKind, shotId: string, reason: string): void {
  const image = shotImage(project, kind, shotId);
  if (isBusy(image)) throw new HttpError(409, "This shot is busy. Try again in a moment.");
  const version = currentVersion(image);
  if (!version) throw new HttpError(400, "There is no image to accept yet.");
  const prior = version.review;
  version.review = {
    verdict: "pass",
    observed: reason,
    checks: (prior?.checks ?? []).map((check) =>
      check.pass ? check : { ...check, pass: true, reason: "Accepted by the creator." },
    ),
    fixInstruction: "",
    model: prior?.model ? `${prior.model}+accepted` : "accepted",
    reviewedAt: new Date().toISOString(),
  };
  image.error = null;
  image.status = "ready";
  save(project);
}

/**
 * Draw (or fix) the given shots. Optionally reviews each one as soon as it lands.
 * After a creator fix, the new version is accepted as pass (no second "to fix" badge)
 * unless review is forced on.
 */
export async function drawAndReview(
  project: Project,
  kind: ShotImageKind,
  shotIds: string[],
  fixInstruction?: string,
  generateNote?: string | null,
  options?: DrawOptions,
): Promise<void> {
  const claimed = shotIds.filter((id) => {
    const image = shotImage(project, kind, id);
    if (isBusy(image)) return false;
    image.status = "generating";
    image.error = null;
    return true;
  });
  if (!claimed.length) return;
  save(project);

  const shouldReview = options?.review ?? kind === "panels";
  const step = fixInstruction ? "fix" : kind === "panels" ? "panels" : "renders";
  await withMeter(project, step, async () => {
    await Promise.all(
      claimed.map(async (id) => {
        const drawn = await drawShotImage(project, kind, id, fixInstruction, generateNote);
        if (!drawn) return;
        if (fixInstruction) {
          // Applying the suggested (or custom) fix clears the fail state — no second AI fail badge.
          const image = shotImage(project, kind, id);
          const version = currentVersion(image);
          if (version) {
            const prior = version.review;
            version.review = {
              verdict: "pass",
              observed: "Accepted after the creator applied a fix.",
              checks: (prior?.checks ?? []).map((check) =>
                check.pass ? check : { ...check, pass: true, reason: "Addressed by the applied fix." },
              ),
              fixInstruction: "",
              model: prior?.model ? `${prior.model}+accepted` : "accepted",
              reviewedAt: new Date().toISOString(),
            };
          }
          image.status = "ready";
          save(project);
          return;
        }
        if (!shouldReview) {
          shotImage(project, kind, id).status = "ready";
          save(project);
          return;
        }
        shotImage(project, kind, id).status = "reviewing";
        save(project);
        await runReview(project, kind, id);
      }),
    );
  });
}

/** Fix a single panel or render. Nothing else in the project is touched. */
export function fixImage(project: Project, kind: ShotImageKind, shotId: string, instruction: string): Promise<void> {
  return drawAndReview(project, kind, [shotId], instruction);
}
