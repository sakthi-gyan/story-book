import type { Project } from "../api";
import { ShotBoard } from "../components/ShotBoard";

/** Step 3: draft panels, AI review, and fixes — then approve boards before final render. */
export function StoryboardStep({ project, onContinue }: { project: Project; onContinue: () => void }) {
  return (
    <ShotBoard
      project={project}
      kind="panels"
      label="Step 3"
      title="Storyboard"
      subtitle="Fast colour panels for staging — not the final look. Each panel is reviewed against the plan; open one to fix or accept it, then approve the boards to unlock final renders."
      reviewable
      showReel
      onContinue={onContinue}
    />
  );
}
