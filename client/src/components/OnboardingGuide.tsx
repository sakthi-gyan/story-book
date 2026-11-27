import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Portal from "@mui/material/Portal";
import Typography from "@mui/material/Typography";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { StepId } from "./PipelineStepper";
import { DualToneIcon } from "../icons/DualToneIcon";
import type { IconName } from "../icons/register";
import { tokens } from "../theme";

type GuideSurface = "home" | "project";

interface GuideStep {
  id: string;
  surface: GuideSurface;
  icon: IconName;
  label: string;
  title: string;
  body: string;
  /** Matches `[data-guide="…"]`. Omit for a centered intro card. */
  target?: string;
  /** Soft pulse on the hotspot so it feels clickable. */
  interactive?: boolean;
  /** Switch the project workspace to this pipeline step when the tip opens. */
  focusStep?: StepId;
}

const STEPS: GuideStep[] = [
  {
    id: "home-welcome",
    surface: "home",
    icon: "magic-stick-3-bold-duotone",
    label: "Product tour",
    title: "From Shot Planner to a delivery pack",
    body: "Follow the glow around real controls, or use Next. Open this tour anytime from Guide or How it works.",
  },
  {
    id: "home-upload",
    surface: "home",
    icon: "document-text-bold-duotone",
    label: "01 · Start",
    title: "Drop the approved plan",
    body: "Upload the Shot Planner PDF here. The app reads scenes, shots, cast, and locations so every later image stays locked to the plan.",
    target: "landing-upload",
    interactive: true,
  },
  {
    id: "home-pipeline",
    surface: "home",
    icon: "checklist-minimalistic-bold-duotone",
    label: "02 · Pipeline",
    title: "Five stages, in order",
    body: "Shot Planner → References → Storyboard → Render → Library. Later stages stay locked until you approve the gate before them.",
    target: "landing-pipeline",
  },
  {
    id: "home-features",
    surface: "home",
    icon: "widget-2-bold-duotone",
    label: "03 · What you get",
    title: "Models, modules, and a library",
    body: "3D character turntables, per-shot boards with vision review, then polished frames you download as a handoff pack.",
    target: "landing-features",
  },
  {
    id: "home-spend",
    surface: "home",
    icon: "wallet-money-bold-duotone",
    label: "04 · Cost",
    title: "Spend stays visible",
    body: "Overall spend across projects lives here. Inside a project, the header meter breaks down tokens and estimated USD as you draw.",
    target: "landing-spend",
  },
  {
    id: "home-recent",
    surface: "home",
    icon: "folder-with-files-bold-duotone",
    label: "05 · Recent",
    title: "Pick up where you left off",
    body: "Click any card to reopen a project. Delete stays on the trash control so you do not lose a project by accident.",
    target: "landing-recent",
  },

  /* —— Project workspace —— */
  {
    id: "project-welcome",
    surface: "project",
    icon: "clapperboard-bold-duotone",
    label: "Project guide",
    title: "How this workspace works",
    body: "You move left-to-right through five stages. Approve a gate to unlock the next. This tour walks each stage with the real controls highlighted.",
  },
  {
    id: "project-rail",
    surface: "project",
    icon: "checklist-minimalistic-bold-duotone",
    label: "01 · Step rail",
    title: "Navigate with the step rail",
    body: "Tap a stage to open it. Dimmed stages are locked until you approve the previous gate — References, then Boards, then Shots.",
    target: "pipeline-rail",
    interactive: true,
  },
  {
    id: "project-input",
    surface: "project",
    icon: "document-text-bold-duotone",
    label: "02 · Shot Planner",
    title: "Confirm what was read from the PDF",
    body: "Check scenes, shots, cast, and locations. If something looks wrong, leave a direction note and re-read the plan before you draw anything.",
    target: "pipeline-step-input",
    focusStep: "input",
  },
  {
    id: "project-refs",
    surface: "project",
    icon: "users-group-rounded-bold-duotone",
    label: "03 · References",
    title: "Lock character and location looks",
    body: "Generate 3D character models and location sheets. Open a card to scrub angles or redraw. When looks feel right, Approve references — that unlocks Storyboard.",
    target: "pipeline-step-references",
    focusStep: "references",
  },
  {
    id: "project-boards",
    surface: "project",
    icon: "widget-2-bold-duotone",
    label: "04 · Storyboard",
    title: "Draw panels, review, then fix",
    body: "Board every shot. Vision review flags misses; open a panel to accept, rewrite the fix note, or redraw. Use guide notes for direction. Approve boards when the story reads cleanly.",
    target: "pipeline-step-storyboard",
    focusStep: "storyboard",
  },
  {
    id: "project-render",
    surface: "project",
    icon: "camera-bold-duotone",
    label: "05 · Render",
    title: "Paint finals from approved panels",
    body: "Render keeps approved staging and raises fidelity for delivery. There is no second vision-review loop here — that work already happened on the storyboard. Approve shots when finals look good.",
    target: "pipeline-step-render",
    focusStep: "render",
  },
  {
    id: "project-library",
    surface: "project",
    icon: "folder-with-files-bold-duotone",
    label: "06 · Library",
    title: "Download the delivery pack",
    body: "Play the reel of finals, browse references, then download the zip: keyframes/, library/characters/, library/Location/, storyboards/ (PNG + review PDF per scene), and usage-log.csv.",
    target: "pipeline-step-library",
    focusStep: "library",
  },
  {
    id: "project-cost",
    surface: "project",
    icon: "bill-list-bold-duotone",
    label: "07 · Cost",
    title: "Track AI spend in the header",
    body: "The meter shows estimated USD and tokens for this project. Open it for a breakdown by pipeline step (parse, references, panels, renders, review, and fixes).",
    target: "cost-meter",
    interactive: true,
  },
];

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

function visibleGuideEl(id: string): HTMLElement | null {
  const nodes = document.querySelectorAll<HTMLElement>(`[data-guide="${id}"]`);
  for (const el of nodes) {
    const style = getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden") continue;
    const r = el.getBoundingClientRect();
    if (r.width < 2 && r.height < 2) continue;
    return el;
  }
  return null;
}

function measureTarget(id: string | undefined): Rect | null {
  if (!id) return null;
  const el = visibleGuideEl(id);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { top: r.top, left: r.left, width: r.width, height: r.height };
}

interface GuideContextValue {
  open: boolean;
  surface: GuideSurface;
  openGuide: () => void;
  closeGuide: () => void;
}

const GuideContext = createContext<GuideContextValue | null>(null);

export function GuideProvider({
  surface,
  onFocusStep,
  children,
}: {
  surface: GuideSurface;
  /** Called when a tour tip wants the project canvas on a given pipeline step. */
  onFocusStep?: (step: StepId) => void;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);

  const openGuide = useCallback(() => setOpen(true), []);
  const closeGuide = useCallback(() => setOpen(false), []);

  const value = useMemo(
    () => ({ open, surface, openGuide, closeGuide }),
    [open, surface, openGuide, closeGuide],
  );

  return (
    <GuideContext.Provider value={value}>
      {children}
      <ProductGuide onFocusStep={onFocusStep} />
    </GuideContext.Provider>
  );
}

export function useProductGuide(): GuideContextValue {
  const ctx = useContext(GuideContext);
  if (!ctx) throw new Error("useProductGuide requires GuideProvider");
  return ctx;
}

/** Alias used by the landing page. */
export function useOnboardingGuide() {
  return useProductGuide();
}

function ProductGuide({ onFocusStep }: { onFocusStep?: (step: StepId) => void }) {
  const { open, surface, closeGuide } = useProductGuide();
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const [steps, setSteps] = useState(() => STEPS.filter((s) => s.surface === surface));

  useEffect(() => {
    if (!open) return;
    const available = STEPS.filter((s) => {
      if (s.surface !== surface) return false;
      if (!s.target) return true;
      return Boolean(visibleGuideEl(s.target));
    });
    setSteps(available);
    setIndex(0);
  }, [open, surface]);

  const step = steps[Math.min(index, Math.max(steps.length - 1, 0))];
  const last = index >= steps.length - 1;

  useEffect(() => {
    if (!open || !step?.focusStep || !onFocusStep) return;
    onFocusStep(step.focusStep);
  }, [open, step, onFocusStep]);

  useLayoutEffect(() => {
    if (!open || !step) return;

    const sync = () => {
      setRect(measureTarget(step.target));
      if (step.target) visibleGuideEl(step.target)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    };
    sync();
    // Wait a beat after focusStep navigation remounts canvas content.
    const delayed = window.setTimeout(sync, 280);
    window.addEventListener("resize", sync);
    window.addEventListener("scroll", sync, true);
    const timer = window.setInterval(sync, 400);
    return () => {
      window.clearTimeout(delayed);
      window.removeEventListener("resize", sync);
      window.removeEventListener("scroll", sync, true);
      window.clearInterval(timer);
    };
  }, [open, step]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeGuide();
      if (event.key === "ArrowRight" || event.key === "Enter") {
        event.preventDefault();
        setIndex((i) => Math.min(i + 1, steps.length - 1));
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        setIndex((i) => Math.max(i - 1, 0));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, steps.length, closeGuide]);

  if (!open || !step) return null;

  const pad = 10;
  const hole = rect
    ? {
        top: Math.max(8, rect.top - pad),
        left: Math.max(8, rect.left - pad),
        width: Math.min(window.innerWidth - 16, rect.width + pad * 2),
        height: Math.min(window.innerHeight - 16, rect.height + pad * 2),
      }
    : null;

  const cardWidth = Math.min(360, window.innerWidth - 32);
  let cardTop = window.innerHeight / 2 - 120;
  let cardLeft = (window.innerWidth - cardWidth) / 2;
  if (hole) {
    const below = hole.top + hole.height + 16;
    const above = hole.top - 16;
    const preferBelow = below + 220 < window.innerHeight;
    cardTop = preferBelow ? below : Math.max(16, above - 220);
    cardLeft = Math.min(
      Math.max(16, hole.left + hole.width / 2 - cardWidth / 2),
      window.innerWidth - cardWidth - 16,
    );
  }

  const finish = () => closeGuide();
  const next = () => {
    if (last) finish();
    else setIndex((i) => i + 1);
  };

  return (
    <Portal>
      <Box
        role="dialog"
        aria-modal="true"
        aria-label="Product guide"
        sx={{ position: "fixed", inset: 0, zIndex: 1400, pointerEvents: "none" }}
      >
        {!hole && (
          <Box
            onClick={finish}
            sx={{ position: "absolute", inset: 0, pointerEvents: "auto", bgcolor: "rgba(7, 17, 31, 0.62)" }}
          />
        )}

        {hole && (
          <>
            <Box
              onClick={finish}
              sx={{ position: "absolute", inset: 0, pointerEvents: "auto", bgcolor: "transparent" }}
            />
            <Box
              onClick={(event) => {
                event.stopPropagation();
                if (step.interactive) next();
              }}
              sx={{
                position: "absolute",
                top: hole.top,
                left: hole.left,
                width: hole.width,
                height: hole.height,
                borderRadius: 2.5,
                pointerEvents: "auto",
                cursor: step.interactive ? "pointer" : "default",
                boxShadow: `0 0 0 9999px rgba(7, 17, 31, 0.62), 0 0 0 2px ${tokens.accent}, 0 0 0 10px rgba(0,167,111,0.25)`,
                animation: step.interactive ? "guidePulse 1.8s ease-in-out infinite" : "none",
                "@keyframes guidePulse": {
                  "0%, 100%": {
                    boxShadow: `0 0 0 9999px rgba(7, 17, 31, 0.62), 0 0 0 2px ${tokens.accent}, 0 0 0 10px rgba(0,167,111,0.2)`,
                  },
                  "50%": {
                    boxShadow: `0 0 0 9999px rgba(7, 17, 31, 0.62), 0 0 0 2px ${tokens.accentLight}, 0 0 0 16px rgba(0,167,111,0.35)`,
                  },
                },
              }}
            />
          </>
        )}

        <Box
          sx={{
            position: "absolute",
            top: cardTop,
            left: cardLeft,
            width: cardWidth,
            pointerEvents: "auto",
            borderRadius: 3,
            overflow: "hidden",
            bgcolor: "#F7F9F8",
            boxShadow: "0 24px 48px rgba(7, 17, 31, 0.35)",
            border: `1px solid ${tokens.line}`,
          }}
        >
          <Box
            sx={{
              px: 2.25,
              pt: 2,
              pb: 1.5,
              background: `
                radial-gradient(ellipse 80% 70% at 0% 0%, rgba(0, 167, 111, 0.2), transparent 55%),
                linear-gradient(160deg, #07111F 0%, #122033 100%)
              `,
              color: "#fff",
              position: "relative",
            }}
          >
            <IconButton
              aria-label="Close guide"
              onClick={finish}
              size="small"
              sx={{ position: "absolute", top: 6, right: 6, color: "rgba(255,255,255,0.7)" }}
            >
              <DualToneIcon name="close-circle-bold-duotone" size={20} color="currentColor" />
            </IconButton>
            <Typography
              variant="caption"
              sx={{ fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase", color: tokens.accentLight }}
            >
              {step.label}
            </Typography>
            <Box sx={{ display: "flex", gap: 0.5, mt: 1.5 }}>
              {steps.map((s, i) => (
                <Box
                  key={s.id}
                  component="button"
                  type="button"
                  aria-label={`Go to ${s.label}`}
                  onClick={() => setIndex(i)}
                  sx={{
                    flex: 1,
                    height: 4,
                    border: 0,
                    p: 0,
                    borderRadius: 1,
                    cursor: "pointer",
                    bgcolor: i <= index ? tokens.accent : "rgba(255,255,255,0.2)",
                  }}
                />
              ))}
            </Box>
          </Box>

          <Box sx={{ px: 2.25, py: 2 }}>
            <Box sx={{ display: "flex", gap: 1.25, alignItems: "flex-start", mb: 1.25 }}>
              <Box
                sx={{
                  width: 40,
                  height: 40,
                  borderRadius: 1.5,
                  display: "grid",
                  placeItems: "center",
                  bgcolor: tokens.accentWash,
                  flexShrink: 0,
                }}
              >
                <DualToneIcon name={step.icon} size={22} color={tokens.accent} />
              </Box>
              <Typography
                sx={{
                  fontFamily: '"Barlow", "Public Sans Variable", sans-serif',
                  fontWeight: 800,
                  fontSize: "1.15rem",
                  letterSpacing: "-0.02em",
                  lineHeight: 1.2,
                  pt: 0.35,
                }}
              >
                {step.title}
              </Typography>
            </Box>
            <Typography color="text.secondary" sx={{ fontSize: "0.9rem", lineHeight: 1.6 }}>
              {step.body}
            </Typography>
            {step.interactive && hole && (
              <Typography variant="caption" sx={{ display: "block", mt: 1.25, fontWeight: 700, color: "primary.dark" }}>
                Tip: click the highlighted area to continue
              </Typography>
            )}
          </Box>

          <Box sx={{ px: 2.25, pb: 2, display: "flex", gap: 1, alignItems: "center" }}>
            <Button color="inherit" size="small" onClick={finish} sx={{ mr: "auto" }}>
              Close
            </Button>
            {index > 0 && (
              <Button color="inherit" size="small" onClick={() => setIndex((i) => i - 1)}>
                Back
              </Button>
            )}
            <Button variant="contained" color="primary" size="small" onClick={next}>
              {last ? "Done" : "Next"}
            </Button>
          </Box>
        </Box>
      </Box>
    </Portal>
  );
}
