import type { ZipArchive } from "archiver";
import path from "node:path";
import type { Project } from "../schema";
import { allShots, requirePlan, slug } from "../pipeline/shots";
import { currentVersion, ensureLocalFile } from "../store";
import { buildSceneReviewPdf } from "./reviewPdf";
import { buildSceneStoryboardPng } from "./storyboardPng";
import { buildUsageCsv } from "./usageCsv";

/**
 * Delivery layout (hackathon Track 02 style):
 *   keyframes/                 final rendered frames
 *   library/characters/        character (+ group) sheets
 *   library/Location/          location sheets
 *   storyboards/               per-scene PNG + review PDF
 *   usage-log.csv
 */
export function exportRootName(project: Project): string {
  return slug(requirePlan(project).title);
}

export async function appendDeliveryPack(archive: ZipArchive, project: Project, root?: string): Promise<void> {
  const plan = requirePlan(project);
  root ??= slug(plan.title);

  for (const ref of project.references) {
    const version = currentVersion(ref);
    if (!version) continue;
    const folder = ref.kind === "location" ? "library/Location" : "library/characters";
    const name = `${folder}/${slug(ref.name)}${path.extname(version.file)}`;
    archive.file(await ensureLocalFile(project, version.file), { name: `${root}/${name}` });
  }

  for (const { shot } of allShots(plan)) {
    const version = currentVersion(project.renders[shot.id] ?? { versions: [], current: 0 });
    if (!version) continue;
    const name = `keyframes/${shot.id}${path.extname(version.file)}`;
    archive.file(await ensureLocalFile(project, version.file), { name: `${root}/${name}` });
  }

  for (const scene of plan.scenes) {
    const png = await buildSceneStoryboardPng(project, plan, scene);
    archive.append(png, { name: `${root}/storyboards/${scene.id}_storyboard.png` });

    const pdf = await buildSceneReviewPdf(project, plan, scene);
    archive.append(pdf, { name: `${root}/storyboards/${scene.id}_storyboard_review.pdf` });
  }

  archive.append(buildUsageCsv(project), { name: `${root}/usage-log.csv` });
}
