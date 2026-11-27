import type { Project } from "../api";
import { ShotBoard } from "../components/ShotBoard";

/** Step 4: high-quality finals from approved storyboard panels — no review / guide loop. */
export function RenderStep({ project, onContinue }: { project: Project; onContinue: () => void }) {
  return (
    <ShotBoard
      project={project}
      kind="renders"
      label="Step 4"
      title="Render shots"
      subtitle="Delivery-quality frames from the approved storyboard. Staging stays locked; this pass only paints higher fidelity for the library and zip export."
      reviewable={false}
      showReel={false}
      onContinue={onContinue}
    />
  );
}
