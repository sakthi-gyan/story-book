import type { Project } from "../schema";
import { drawAndReview } from "./review";
import { allShots, requirePlan } from "./shots";

/**
 * Step 4: high-quality finals from approved storyboard panels. No AI review / fix loop —
 * that belongs on the storyboard. With no ids, renders every shot that has no render yet.
 */
export function generateRenders(project: Project, shotIds?: string[], note?: string | null): Promise<void> {
  const plan = requirePlan(project);
  const targets =
    shotIds ??
    allShots(plan)
      .map((s) => s.shot.id)
      .filter((id) => project.renders[id]?.versions.length === 0);
  return drawAndReview(project, "renders", targets, undefined, note, { review: false });
}
