import type { Project } from "../schema";
import { drawAndReview } from "./review";
import { allShots, requirePlan } from "./shots";

/**
 * Step 2: one panel per shot. With no ids, draws every shot that has no panel yet; with ids,
 * redraws exactly those panels from scratch.
 */
export function generatePanels(project: Project, shotIds?: string[], note?: string | null): Promise<void> {
  const plan = requirePlan(project);
  const targets =
    shotIds ??
    allShots(plan)
      .map((s) => s.shot.id)
      .filter((id) => project.panels[id]?.versions.length === 0);
  return drawAndReview(project, "panels", targets, undefined, note);
}
