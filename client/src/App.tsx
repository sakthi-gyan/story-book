import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Container from "@mui/material/Container";
import Typography from "@mui/material/Typography";
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, type Project } from "./api";
import { ConfirmDialog } from "./components/ConfirmDialog";
import { CostMeter } from "./components/CostMeter";
import { GuideProvider, useProductGuide } from "./components/OnboardingGuide";
import { page } from "./components/Motion";
import { PipelineStepper, describeSteps, type StepId } from "./components/PipelineStepper";
import { isWorking } from "./derive";
import { useProject } from "./hooks";
import { DualToneIcon } from "./icons/DualToneIcon";
import { LibraryStep } from "./steps/LibraryStep";
import { ReferencesStep } from "./steps/ReferencesStep";
import { RenderStep } from "./steps/RenderStep";
import { StoryboardStep } from "./steps/StoryboardStep";
import { AgentGuidePage } from "./pages/AgentGuidePage";
import { Landing, UploadStep } from "./steps/UploadStep";
import { canvasAtmosphere, tokens } from "./theme";

type AppRoute = { kind: "home" } | { kind: "agent" } | { kind: "project"; id: string };

/** Routes live in the URL hash: #/, #/agent, #/p/:id */
function useHashRoute(): [AppRoute, (next: AppRoute) => void] {
  const read = (): AppRoute => {
    const hash = window.location.hash || "#/";
    if (hash.startsWith("#/agent")) return { kind: "agent" };
    const project = hash.match(/^#\/p\/([\w-]+)/)?.[1];
    if (project) return { kind: "project", id: project };
    return { kind: "home" };
  };
  const [route, setRoute] = useState<AppRoute>(read);
  useEffect(() => {
    const onChange = () => setRoute(read());
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  const navigate = useCallback((next: AppRoute) => {
    if (next.kind === "home") window.location.hash = "#/";
    else if (next.kind === "agent") window.location.hash = "#/agent";
    else window.location.hash = `#/p/${next.id}`;
  }, []);
  return [route, navigate];
}

/** Where to land when a project is opened: the furthest step it has reached. */
function furthestStep(project: Project): StepId {
  if (project.status !== "ready") return "input";
  if (project.gates.shots) return "library";
  if (project.gates.boards) return "render";
  if (project.gates.references) return "storyboard";
  if (project.references.some((r) => r.versions.length)) return "references";
  return "input";
}

function BrandMark({ onClick }: { onClick?: () => void }) {
  return (
    <Box
      component={onClick ? "button" : "div"}
      type={onClick ? "button" : undefined}
      onClick={onClick}
      aria-label={onClick ? "Back to home" : undefined}
      sx={{
        display: "flex",
        alignItems: "center",
        gap: 1.25,
        border: 0,
        bgcolor: "transparent",
        p: 0,
        m: 0,
        cursor: onClick ? "pointer" : "default",
        textAlign: "left",
        borderRadius: 1.5,
        "&:hover": onClick
          ? {
              opacity: 0.9,
            }
          : undefined,
        "&:focus-visible": onClick
          ? {
              outline: `2px solid ${tokens.accent}`,
              outlineOffset: 3,
            }
          : undefined,
      }}
    >
      <Box
        sx={{
          width: 38,
          height: 38,
          borderRadius: 1.5,
          display: "grid",
          placeItems: "center",
          background: `linear-gradient(145deg, ${tokens.accent} 0%, #00C48A 48%, ${tokens.sky} 120%)`,
          boxShadow: tokens.shadowPrimary,
          position: "relative",
          overflow: "hidden",
          "&::after": {
            content: '""',
            position: "absolute",
            inset: 0,
            background: "linear-gradient(135deg, rgba(255,255,255,0.35) 0%, transparent 48%)",
          },
        }}
      >
        <DualToneIcon name="clapperboard-bold-duotone" size={20} color="#fff" softOpacity={0.35} animate="none" />
      </Box>
      <Box sx={{ lineHeight: 1.1, display: { xs: "none", sm: "block" } }}>
        <Typography sx={{ fontWeight: 800, fontSize: "0.95rem", letterSpacing: "-0.03em" }}>Shot Image</Typography>
        <Typography sx={{ fontWeight: 600, fontSize: "0.68rem", color: "primary.main", letterSpacing: "0.12em", textTransform: "uppercase" }}>
          Pipeline
        </Typography>
      </Box>
    </Box>
  );
}

export default function App() {
  const [route, navigate] = useHashRoute();
  const projectId = route.kind === "project" ? route.id : null;
  const openProject = useCallback((id: string | null) => navigate(id ? { kind: "project", id } : { kind: "home" }), [navigate]);
  const config = useQuery({ queryKey: ["config"], queryFn: api.config });
  const { data: project, error, isLoading } = useProject(projectId);
  const [step, setStep] = useState<StepId>("input");
  const [leaveOpen, setLeaveOpen] = useState(false);
  const landedOn = useRef<string | null>(null);

  useEffect(() => {
    if (!project || landedOn.current === project.id) return;
    landedOn.current = project.id;
    setStep(furthestStep(project));
  }, [project]);

  // Warn on tab close / refresh while AI work is running.
  useEffect(() => {
    if (!project || !isWorking(project)) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [project]);

  const chosen = project ? describeSteps(project).find((s) => s.id === step) : undefined;
  const shown: StepId = project && chosen?.locked ? furthestStep(project) : step;

  const go = (next: StepId) => {
    setStep(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const requestHome = () => {
    if (!projectId) {
      navigate({ kind: "home" });
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    setLeaveOpen(true);
  };

  const confirmHome = () => {
    setLeaveOpen(false);
    openProject(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const working = Boolean(project && isWorking(project));

  return (
    <GuideProvider
      surface={route.kind === "project" ? "project" : "home"}
      onFocusStep={(id) => {
        if (!project) return;
        const view = describeSteps(project).find((s) => s.id === id);
        if (view && !view.locked) go(id);
      }}
    >
    <Box sx={{ minHeight: "100vh", ...canvasAtmosphere }}>
      <Box
        component="header"
        sx={{
          position: "sticky",
          top: 0,
          zIndex: 10,
          bgcolor: "rgba(255,255,255,0.72)",
          backdropFilter: "blur(16px) saturate(1.4)",
          borderBottom: `1px solid ${tokens.line}`,
        }}
      >
        <Container
          maxWidth="xl"
          sx={{
            display: "flex",
            alignItems: "center",
            gap: { xs: 1, sm: 1.5 },
            minHeight: { xs: 56, sm: 68 },
            py: { xs: 0.75, sm: 0 },
            px: { xs: 1.5, sm: 3 },
          }}
        >
          <BrandMark onClick={requestHome} />
          {project?.plan && (
            <Typography
              color="text.secondary"
              noWrap
              sx={{
                flex: 1,
                minWidth: 0,
                display: { xs: "none", sm: "block" },
                pl: 2,
                ml: 0.5,
                borderLeft: `1px solid ${tokens.lineStrong}`,
                fontSize: "0.875rem",
                fontWeight: 500,
              }}
            >
              {project.plan.title}
            </Typography>
          )}
          <Box
            sx={{
              flex: 1,
              display: "flex",
              justifyContent: "flex-end",
              alignItems: "center",
              gap: { xs: 0.5, sm: 1.25 },
              minWidth: 0,
              ml: { xs: "auto", sm: 0 },
            }}
          >
            {project && (
              <Box data-guide="cost-meter" sx={{ display: "inline-flex" }}>
                <CostMeter project={project} optimizations={config.data?.optimizations ?? []} compact />
              </Box>
            )}
            {route.kind !== "project" && (
              <Button
                size="small"
                color="inherit"
                aria-label="Agent guide"
                onClick={() => navigate({ kind: "agent" })}
                startIcon={<DualToneIcon name="magic-stick-3-bold-duotone" size={18} color="currentColor" />}
                sx={{
                  minWidth: { xs: 40, sm: "auto" },
                  px: { xs: 1, sm: 1.25 },
                  "& .MuiButton-startIcon": { m: { xs: 0, sm: undefined } },
                }}
              >
                <Box component="span" sx={{ display: { xs: "none", sm: "inline" } }}>
                  Agent
                </Box>
              </Button>
            )}
            <GuideLaunchButton />
            {config.data && (
              <Box
                sx={{
                  display: { xs: "none", md: "inline-flex" },
                  alignItems: "center",
                  gap: 0.75,
                  px: 1.25,
                  py: 0.55,
                  borderRadius: 999,
                  bgcolor: "rgba(255,255,255,0.8)",
                  border: `1px solid ${tokens.line}`,
                  color: "text.secondary",
                  typography: "caption",
                  fontWeight: 600,
                }}
              >
                <Box
                  sx={{
                    width: 6,
                    height: 6,
                    borderRadius: "50%",
                    bgcolor: config.data.hasKey ? tokens.accent : tokens.warning,
                    boxShadow: `0 0 0 3px ${config.data.hasKey ? tokens.accentWash : "rgba(255, 171, 0, 0.18)"}`,
                  }}
                />
                {config.data.hasKey ? config.data.imageModel : "No API key"}
              </Box>
            )}
            {projectId && (
              <Button
                size="small"
                color="inherit"
                aria-label="All projects"
                startIcon={<DualToneIcon name="alt-arrow-left-bold-duotone" size={18} color="currentColor" />}
                onClick={requestHome}
                sx={{
                  minWidth: { xs: 40, sm: "auto" },
                  px: { xs: 1, sm: 1.5 },
                  ml: { xs: 0.5, sm: 0 },
                  "& .MuiButton-startIcon": { m: { xs: 0, sm: undefined } },
                }}
              >
                <Box component="span" sx={{ display: { xs: "none", sm: "inline" } }}>
                  All projects
                </Box>
              </Button>
            )}
          </Box>
        </Container>
      </Box>

      <Container
        maxWidth="xl"
        component="main"
        sx={{
          pt: { xs: projectId ? 0 : 1.5, sm: 3 },
          pb: { xs: projectId ? 2 : 6, sm: 10 },
          px: { xs: projectId ? 0 : 1.5, sm: 3 },
        }}
      >
        {config.data && !config.data.hasKey && route.kind !== "agent" && (
          <Alert severity="warning" sx={{ mb: 3, mx: { xs: 1.5, sm: 0 } }}>
            <strong>OPENAI_API_KEY is not set.</strong> Add it to <code>.env</code> at the repo root (see{" "}
            <code>.env.example</code>) and restart the server. Real image + vision models will not run until then.
          </Alert>
        )}

        {route.kind === "agent" ? (
          <AgentGuidePage onHome={() => navigate({ kind: "home" })} />
        ) : !projectId ? (
          <Landing onOpen={openProject} onOpenAgent={() => navigate({ kind: "agent" })} />
        ) : isLoading ? (
          <Box sx={{ display: "grid", placeItems: "center", py: 16 }}>
            <CircularProgress color="primary" />
          </Box>
        ) : !project ? (
          <Alert
            severity="error"
            sx={{ maxWidth: 640, mx: "auto", mt: 8 }}
            action={
              <Button color="inherit" size="small" onClick={requestHome}>
                All projects
              </Button>
            }
          >
            {error instanceof Error ? error.message : "This project could not be loaded."}
          </Alert>
        ) : (
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "1fr", md: "272px minmax(0, 1fr)" },
              gridTemplateRows: { xs: "auto 1fr", md: "1fr" },
              rowGap: { xs: 2, md: 0 },
              borderRadius: { xs: 0, sm: 2.5, md: 3.5 },
              overflow: { xs: "visible", md: "hidden" },
              bgcolor: { xs: "#F7F9F8", md: "background.paper" },
              border: { xs: "none", sm: `1px solid ${tokens.line}` },
              borderTop: { xs: `1px solid ${tokens.line}`, sm: undefined },
              boxShadow: { xs: "none", sm: tokens.shadowLift },
              minHeight: { xs: "auto", md: "calc(100vh - 132px)" },
              maxWidth: "100%",
            }}
          >
            <Box
              data-guide="pipeline-rail"
              sx={{
                position: { xs: "sticky", md: "static" },
                top: { xs: 56, sm: 68 },
                zIndex: 6,
                gridColumn: { xs: "1", md: "auto" },
              }}
            >
              <PipelineStepper project={project} active={shown} onSelect={go} />
            </Box>
            <Box
              data-guide="pipeline-canvas"
              sx={{
                position: "relative",
                bgcolor: "#F7F9F8",
                px: { xs: 1.5, sm: 2, md: 3 },
                pt: { xs: 2.5, sm: 2, md: 3 },
                pb: { xs: 1.5, sm: 2, md: 3 },
                overflowX: "hidden",
                overflowY: { xs: "visible", md: "auto" },
                minWidth: 0,
                minHeight: { xs: "auto", md: 0 },
                WebkitOverflowScrolling: "touch",
              }}
            >
              {project.plan && (
                <Typography
                  variant="subtitle2"
                  noWrap
                  sx={{ display: { xs: "block", sm: "none" }, mb: 1.5, fontWeight: 700, color: "text.secondary" }}
                >
                  {project.plan.title}
                </Typography>
              )}
              <AnimatePresence mode="wait" initial={false}>
                <motion.div key={`${project.id}:${shown}`} variants={page} initial="hidden" animate="show" exit="exit">
                  {shown === "input" && <UploadStep project={project} onContinue={() => go("references")} />}
                  {shown === "references" && <ReferencesStep project={project} onContinue={() => go("storyboard")} />}
                  {shown === "storyboard" && <StoryboardStep project={project} onContinue={() => go("render")} />}
                  {shown === "render" && <RenderStep project={project} onContinue={() => go("library")} />}
                  {shown === "library" && <LibraryStep project={project} />}
                </motion.div>
              </AnimatePresence>
            </Box>
          </Box>
        )}
      </Container>

      <ConfirmDialog
        open={leaveOpen}
        title="Leave this project?"
        description={
          working
            ? "AI work is still running on this project. Leaving now can interrupt in-flight draws and reviews. Progress already saved on disk will remain."
            : "Go back to the home screen? Your project stays on disk — you can reopen it anytime."
        }
        confirmLabel="Leave project"
        cancelLabel="Stay"
        danger={working}
        onCancel={() => setLeaveOpen(false)}
        onConfirm={confirmHome}
      />
    </Box>
    </GuideProvider>
  );
}

function GuideLaunchButton() {
  const { openGuide } = useProductGuide();
  return (
    <Button
      size="small"
      color="inherit"
      aria-label="Product guide"
      onClick={openGuide}
      startIcon={<DualToneIcon name="info-circle-bold-duotone" size={18} color="currentColor" />}
      sx={{
        minWidth: { xs: 40, sm: "auto" },
        px: { xs: 1, sm: 1.25 },
        "& .MuiButton-startIcon": { m: { xs: 0, sm: undefined } },
      }}
    >
      <Box component="span" sx={{ display: { xs: "none", sm: "inline" } }}>
        Guide
      </Box>
    </Button>
  );
}
