import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { AnimatePresence, motion } from "framer-motion";
import type { GateName, Project } from "../api";
import { DualToneIcon, type IconMotion } from "../icons/DualToneIcon";
import type { IconName } from "../icons/register";
import { plural, referenceStats, shotStats } from "../derive";
import { tokens } from "../theme";

export type StepId = "input" | "references" | "storyboard" | "render" | "library";

interface StepView {
  id: StepId;
  label: string;
  title: string;
  blurb: string;
  status: string;
  locked: string | null;
  done: boolean;
  busy: boolean;
  progress?: number;
  icon: IconName;
  gate?: { name: GateName; label: string };
}

const rail = {
  bg: "#07111F",
  bgSoft: "#101C2E",
  line: "rgba(145, 158, 171, 0.22)",
  text: "rgba(255,255,255,0.78)",
  textMuted: "rgba(255,255,255,0.45)",
  textStrong: "#FFFFFF",
};

const NODE = 44;

/** The six stops of the pipeline with their live status, in order. */
export function describeSteps(project: Project): StepView[] {
  const ready = project.status === "ready";
  const refs = referenceStats(project);
  const panels = shotStats(project, "panels");
  const renders = shotStats(project, "renders");
  const { gates } = project;

  const needPlan = ready ? null : "The plan has not been read yet";
  const needRefs = gates.references ? null : "Approve the references first";
  const needBoards = gates.boards ? null : "Approve the boards first";
  const needShots = gates.shots ? null : "Approve the shots first";

  return [
    {
      id: "input",
      label: "01",
      title: "Shot Planner",
      blurb: "Read the approved PDF",
      status:
        project.status === "parsing"
          ? "Reading the PDF"
          : ready
            ? `${plural(panels.total, "shot")} · ${plural(project.plan?.scenes.length ?? 0, "scene")}`
            : "Could not be read",
      locked: null,
      done: ready,
      busy: project.status === "parsing",
      progress: ready ? 1 : project.status === "parsing" ? 0.45 : 0,
      icon: "document-text-bold-duotone",
    },
    {
      id: "references",
      label: "02",
      title: "References",
      blurb: "3D models & locations",
      status: gates.references
        ? "References approved"
        : ready
          ? `${refs.ready}/${refs.total} sheets`
          : "3D models & locations",
      locked: needPlan,
      done: gates.references,
      busy: refs.busy > 0,
      progress: refs.total ? refs.ready / refs.total : 0,
      icon: "users-group-rounded-bold-duotone",
      gate: { name: "references", label: "References approved" },
    },
    {
      id: "storyboard",
      label: "03",
      title: "Storyboard",
      blurb: "Quick panels · review · fix",
      status: gates.boards
        ? "Boards approved"
        : gates.references
          ? panels.failing
            ? `${panels.drawn}/${panels.total} · ${plural(panels.failing, "fix")}`
            : `${panels.drawn}/${panels.total} panels`
          : "Quick panels · review · fix",
      locked: needPlan ?? needRefs,
      done: gates.boards,
      busy: panels.busy > 0,
      progress: panels.total ? (gates.boards ? 1 : panels.drawn / panels.total) : 0,
      icon: "widget-2-bold-duotone",
      gate: { name: "boards", label: "Boards approved" },
    },
    {
      id: "render",
      label: "04",
      title: "Render",
      blurb: "Final polished frames",
      status: gates.shots
        ? "Shots approved"
        : gates.boards
          ? `${renders.drawn}/${renders.total} shots`
          : "Final polished frames",
      locked: needPlan ?? needRefs ?? needBoards,
      done: gates.shots,
      busy: renders.busy > 0,
      progress: renders.total ? (gates.shots ? 1 : renders.drawn / renders.total) : 0,
      icon: "camera-bold-duotone",
      gate: { name: "shots", label: "Shots approved" },
    },
    {
      id: "library",
      label: "05",
      title: "Library",
      blurb: "Download the pack",
      status: gates.shots ? "Ready to download" : "References + final shots",
      locked: needPlan ?? needRefs ?? needBoards ?? needShots,
      done: gates.shots,
      busy: false,
      progress: gates.shots ? 1 : 0,
      icon: "folder-with-files-bold-duotone",
    },
  ];
}

function stepIconMotion(step: StepView, isActive: boolean): IconMotion {
  if (step.busy) return "spin";
  if (isActive) return "float";
  if (step.done || step.locked) return "none";
  return "breathe";
}

interface PipelineStepperProps {
  project: Project;
  active: StepId;
  onSelect: (step: StepId) => void;
}

/** Desktop: vertical rail. Mobile: compact sticky horizontal step tabs for the project detail page. */
export function PipelineStepper({ project, active, onSelect }: PipelineStepperProps) {
  const steps = describeSteps(project);
  const activeIndex = Math.max(0, steps.findIndex((s) => s.id === active));

  return (
    <Box
      component="nav"
      aria-label="Pipeline steps"
      sx={{
        height: "100%",
        minHeight: { md: 640 },
        bgcolor: rail.bg,
        backgroundImage: `
          radial-gradient(ellipse 90% 55% at 0% -10%, rgba(0, 167, 111, 0.2), transparent 55%),
          radial-gradient(ellipse 70% 45% at 120% 110%, rgba(0, 184, 217, 0.1), transparent 50%)
        `,
        color: rail.text,
        px: { xs: 1, md: 2 },
        py: { xs: 1, md: 2.75 },
        display: "flex",
        flexDirection: "column",
        gap: { xs: 0.75, md: 2 },
        borderBottom: { xs: `1px solid ${rail.line}`, md: "none" },
        boxShadow: { xs: "0 8px 20px rgba(7, 17, 31, 0.35)", md: "none" },
      }}
    >
      {/* Desktop project meta — hidden on mobile (title shows in content pane) */}
      <Box sx={{ px: 1, display: { xs: "none", md: "block" } }}>
        <Typography
          sx={{
            fontSize: "0.68rem",
            fontWeight: 700,
            letterSpacing: "0.16em",
            textTransform: "uppercase",
            color: tokens.accentLight,
          }}
        >
          Pipeline
        </Typography>
        <Typography
          sx={{
            mt: 0.85,
            fontWeight: 800,
            fontSize: "1.05rem",
            color: rail.textStrong,
            letterSpacing: "-0.03em",
            lineHeight: 1.25,
          }}
          noWrap
        >
          {project.plan?.title ?? project.pdfName}
        </Typography>
        <Box
          sx={{
            mt: 1.25,
            display: "inline-flex",
            alignItems: "center",
            gap: 0.75,
            px: 1,
            py: 0.4,
            borderRadius: 999,
            bgcolor: "rgba(255,255,255,0.06)",
            border: `1px solid ${rail.line}`,
          }}
        >
          <Box sx={{ width: 6, height: 6, borderRadius: "50%", bgcolor: tokens.accent, boxShadow: `0 0 0 3px rgba(0,167,111,0.25)` }} />
          <Typography sx={{ fontSize: "0.72rem", fontWeight: 650, color: rail.text }}>
            Step {activeIndex + 1} / {steps.length}
          </Typography>
        </Box>
      </Box>

      {/* Mobile: equal-width icon tabs */}
      <Box
        sx={{
          display: { xs: "grid", md: "none" },
          gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))`,
          gap: 0.35,
        }}
      >
        {steps.map((step) => {
          const isActive = step.id === active;
          const open = step.locked === null;
          return (
            <Tooltip key={step.id} title={step.locked ?? step.title} placement="bottom">
              <Box component="span" data-guide={`pipeline-step-${step.id}`} sx={{ minWidth: 0 }}>
                <ButtonBase
                  onClick={() => onSelect(step.id)}
                  disabled={!open}
                  aria-label={step.title}
                  aria-current={isActive ? "step" : undefined}
                  sx={{
                    width: "100%",
                    flexDirection: "column",
                    gap: 0.35,
                    px: 0.35,
                    py: 0.65,
                    borderRadius: 1.75,
                    opacity: open ? 1 : 0.4,
                    bgcolor: isActive ? "rgba(0, 167, 111, 0.2)" : "transparent",
                    outline: isActive ? `1px solid rgba(0, 167, 111, 0.5)` : "1px solid transparent",
                  }}
                >
                  <Box
                    sx={{
                      width: 32,
                      height: 32,
                      borderRadius: "50%",
                      display: "grid",
                      placeItems: "center",
                      position: "relative",
                      bgcolor: isActive ? tokens.accent : step.done ? "rgba(0, 167, 111, 0.16)" : rail.bgSoft,
                      border: isActive
                        ? `2px solid ${tokens.accentLight}`
                        : step.done
                          ? `1.5px solid rgba(0, 167, 111, 0.55)`
                          : `1px solid ${rail.line}`,
                    }}
                  >
                    <DualToneIcon
                      name={step.icon}
                      size={16}
                      color={isActive ? "#fff" : step.done ? tokens.accentLight : "rgba(255,255,255,0.75)"}
                      softOpacity={0.35}
                      animate={stepIconMotion(step, isActive)}
                      hover={false}
                    />
                    {step.done && (
                      <Box
                        aria-hidden
                        sx={{
                          position: "absolute",
                          top: -2,
                          right: -2,
                          width: 12,
                          height: 12,
                          borderRadius: "50%",
                          bgcolor: tokens.pass,
                          border: `1.5px solid ${rail.bg}`,
                        }}
                      />
                    )}
                  </Box>
                  <Typography
                    sx={{
                      fontSize: "0.58rem",
                      fontWeight: 700,
                      color: isActive ? rail.textStrong : rail.textMuted,
                      letterSpacing: "-0.01em",
                      lineHeight: 1.1,
                      maxWidth: "100%",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {step.title}
                  </Typography>
                </ButtonBase>
              </Box>
            </Tooltip>
          );
        })}
      </Box>

      {/* Desktop: vertical list */}
      <Box sx={{ flex: 1, display: { xs: "none", md: "flex" }, flexDirection: "column", gap: 0 }}>
        {steps.map((step, index) => {
          const isActive = step.id === active;
          const open = step.locked === null;
          const filled = index < activeIndex || (index === activeIndex && step.done);
          const iconColor = !open
            ? "rgba(255,255,255,0.45)"
            : isActive
              ? "#fff"
              : step.done
                ? tokens.accentLight
                : "rgba(255,255,255,0.78)";

          return (
            <Box
              key={step.id}
              data-guide={`pipeline-step-${step.id}`}
              sx={{ position: "relative", display: "flex", flexDirection: "column" }}
            >
              <Tooltip title={step.locked ?? ""} placement="right">
                <Box component="span" sx={{ display: "block", width: "100%" }}>
                  <ButtonBase
                    onClick={() => onSelect(step.id)}
                    disabled={!open}
                    aria-current={isActive ? "step" : undefined}
                    sx={{
                      width: "100%",
                      display: "grid",
                      gridTemplateColumns: `${NODE}px 1fr`,
                      columnGap: 1.35,
                      alignItems: "center",
                      px: 1,
                      py: 1,
                      borderRadius: 2.25,
                      textAlign: "left",
                      opacity: open ? 1 : 0.38,
                      bgcolor: isActive ? "rgba(0, 167, 111, 0.16)" : "transparent",
                      outline: isActive ? `1px solid rgba(0, 167, 111, 0.45)` : "1px solid transparent",
                      boxShadow: isActive
                        ? `inset 0 0 0 1px rgba(0,167,111,0.12), 0 10px 28px rgba(0,167,111,0.12)`
                        : "none",
                      transition: "background-color 160ms ease, box-shadow 160ms ease, outline-color 160ms ease",
                      "&:hover": open
                        ? { bgcolor: isActive ? "rgba(0, 167, 111, 0.2)" : "rgba(255,255,255,0.04)" }
                        : undefined,
                    }}
                  >
                    <Box
                      sx={{
                        width: NODE,
                        height: NODE,
                        borderRadius: "50%",
                        display: "grid",
                        placeItems: "center",
                        position: "relative",
                        zIndex: 1,
                        bgcolor: isActive ? tokens.accent : step.done ? "rgba(0, 167, 111, 0.14)" : rail.bgSoft,
                        border: isActive
                          ? `2px solid ${tokens.accentLight}`
                          : step.done
                            ? `2px solid rgba(0, 167, 111, 0.55)`
                            : `1.5px solid ${rail.line}`,
                        boxShadow: isActive
                          ? `0 0 0 5px rgba(0, 167, 111, 0.18), 0 10px 22px rgba(0, 167, 111, 0.32)`
                          : step.done
                            ? `0 0 0 3px rgba(0, 167, 111, 0.12)`
                            : "none",
                      }}
                    >
                      <AnimatePresence mode="wait" initial={false}>
                        <motion.span
                          key={`${step.id}-${isActive}-${step.busy}`}
                          initial={{ scale: 0.75, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          exit={{ scale: 0.75, opacity: 0 }}
                          transition={{ type: "spring", stiffness: 420, damping: 24 }}
                          style={{ display: "grid" }}
                        >
                          <DualToneIcon
                            name={step.icon}
                            size={20}
                            color={iconColor}
                            softOpacity={0.38}
                            animate={stepIconMotion(step, isActive)}
                            hover={false}
                          />
                        </motion.span>
                      </AnimatePresence>

                      {step.done && (
                        <Box
                          aria-hidden
                          sx={{
                            position: "absolute",
                            top: -3,
                            right: -3,
                            width: 18,
                            height: 18,
                            borderRadius: "50%",
                            display: "grid",
                            placeItems: "center",
                            bgcolor: tokens.pass,
                            border: `2px solid ${rail.bg}`,
                            boxShadow: "0 4px 10px rgba(34, 197, 94, 0.35)",
                          }}
                        >
                          <DualToneIcon name="check-circle-bold-duotone" size={11} color="#fff" softOpacity={0.35} animate="none" />
                        </Box>
                      )}

                      {!open && (
                        <Box
                          aria-hidden
                          sx={{
                            position: "absolute",
                            top: -3,
                            right: -3,
                            width: 18,
                            height: 18,
                            borderRadius: "50%",
                            display: "grid",
                            placeItems: "center",
                            bgcolor: "#454F5B",
                            border: `2px solid ${rail.bg}`,
                          }}
                        >
                          <DualToneIcon name="lock-keyhole-bold-duotone" size={10} color="#fff" softOpacity={0.4} animate="none" />
                        </Box>
                      )}
                    </Box>

                    <Box sx={{ minWidth: 0, pr: 0.5 }}>
                      <Typography
                        sx={{
                          fontWeight: 700,
                          fontSize: "0.9rem",
                          color: isActive || step.done ? rail.textStrong : rail.text,
                          letterSpacing: "-0.015em",
                          lineHeight: 1.2,
                        }}
                        noWrap
                      >
                        {step.title}
                      </Typography>
                      <Typography sx={{ mt: 0.3, fontSize: "0.72rem", color: isActive ? tokens.accentLight : rail.textMuted }} noWrap>
                        {step.status}
                      </Typography>
                    </Box>
                  </ButtonBase>
                </Box>
              </Tooltip>

              {index < steps.length - 1 && (
                <Box
                  aria-hidden
                  sx={{
                    width: 2,
                    height: 14,
                    ml: `${NODE / 2 + 8 - 1}px`,
                    borderRadius: 1,
                    bgcolor: filled || index < activeIndex ? tokens.accent : rail.line,
                    boxShadow: filled || index < activeIndex ? `0 0 8px rgba(0,167,111,0.45)` : "none",
                    flex: "0 0 auto",
                  }}
                />
              )}
            </Box>
          );
        })}
      </Box>
    </Box>
  );
}
