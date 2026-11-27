import Accordion from "@mui/material/Accordion";
import AccordionDetails from "@mui/material/AccordionDetails";
import AccordionSummary from "@mui/material/AccordionSummary";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import IconButton from "@mui/material/IconButton";
import LinearProgress from "@mui/material/LinearProgress";
import Paper from "@mui/material/Paper";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { useRef, useState, type DragEvent } from "react";
import { api, fileUrl, type Plan, type Project } from "../api";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { DirectionPanel } from "../components/DirectionPanel";
import { MotionBox, rise, stagger } from "../components/Motion";
import { useProductGuide } from "../components/OnboardingGuide";
import { StepHeader } from "../components/StepHeader";
import { plural, shotList } from "../derive";
import { useNotify, useRun } from "../hooks";
import { DualToneIcon, IconBadge } from "../icons/DualToneIcon";
import { tokens } from "../theme";

/* -------------------------------------------------------------------------- */
/* Landing: no project open yet                                                */
/* -------------------------------------------------------------------------- */

const FEATURES = [
  {
    icon: "users-group-rounded-bold-duotone" as const,
    title: "3D models",
    body: "Full-turn characters you can scrub in 360°.",
    tone: tokens.sky,
    wash: "rgba(0, 184, 217, 0.14)",
  },
  {
    icon: "widget-2-bold-duotone" as const,
    title: "Shot modules",
    body: "One card per panel — draw, review, fix.",
    tone: tokens.accent,
    wash: tokens.accentWash,
  },
  {
    icon: "camera-bold-duotone" as const,
    title: "Shot library",
    body: "Approve, render, download the pack.",
    tone: tokens.warning,
    wash: "rgba(255, 171, 0, 0.14)",
  },
];

const PIPELINE = [
  { name: "Plan", icon: "document-text-bold-duotone" as const },
  { name: "Refs", icon: "users-group-rounded-bold-duotone" as const },
  { name: "Board", icon: "widget-2-bold-duotone" as const },
  { name: "Render", icon: "camera-bold-duotone" as const },
  { name: "Library", icon: "folder-with-files-bold-duotone" as const },
] as const;

/** How far a summary card has progressed through the five pipeline stages (0–5 complete). */
function projectStatus(p: { status: string; gates: { shots: boolean; boards: boolean; references: boolean } }) {
  if (p.status === "error") return { label: "Could not be read", done: 0, current: -1 };
  if (p.status === "parsing") return { label: "Reading the plan", done: 0, current: 0 };
  if (p.gates.shots) return { label: "Ready to download", done: 5, current: 4 };
  if (p.gates.boards) return { label: "Ready to render", done: 3, current: 3 };
  if (p.gates.references) return { label: "Ready to storyboard", done: 2, current: 2 };
  return { label: "Ready for references", done: 1, current: 1 };
}

export function Landing({ onOpen, onOpenAgent }: { onOpen: (id: string) => void; onOpenAgent?: () => void }) {
  const client = useQueryClient();
  const notify = useNotify();
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<{ id: string; name: string } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const guide = useProductGuide();
  const projects = useQuery({ queryKey: ["projects"], queryFn: api.projects });
  const overallSpent = (projects.data ?? []).reduce((sum, p) => sum + (p.estimatedUsd ?? 0), 0);
  const overallTokens = (projects.data ?? []).reduce((sum, p) => sum + (p.totalTokens ?? 0), 0);
  const money = (n: number) => (n < 0.01 && n > 0 ? `$${n.toFixed(4)}` : `$${n.toFixed(2)}`);
  const tokLabel = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));

  const start = async (file: File | undefined) => {
    if (!file || uploading) return;
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      notify("That file is not a PDF. Drop the Shot Planner PDF.");
      return;
    }
    setUploading(true);
    try {
      const project = await api.createProject(file);
      client.setQueryData(["project", project.id], project);
      void client.invalidateQueries({ queryKey: ["projects"] });
      onOpen(project.id);
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err));
    } finally {
      setUploading(false);
    }
  };

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    void start(event.dataTransfer.files[0]);
  };

  const confirmRemove = async () => {
    if (!pendingDelete || deleting) return;
    setDeleting(true);
    try {
      await api.deleteProject(pendingDelete.id);
      await client.invalidateQueries({ queryKey: ["projects"] });
      setPendingDelete(null);
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <MotionBox variants={stagger} initial="hidden" animate="show" sx={{ pt: { xs: 1, md: 3 }, pb: 10 }}>
      <Box
        sx={{
          display: "grid",
          gap: { xs: 3.5, lg: 5 },
          gridTemplateColumns: { xs: "1fr", lg: "1.05fr 0.95fr" },
          alignItems: "stretch",
        }}
      >
        <MotionBox variants={rise} sx={{ display: "flex", flexDirection: "column", gap: 3 }}>
          <Box
            sx={{
              display: "inline-flex",
              alignItems: "center",
              gap: 1,
              alignSelf: "flex-start",
              px: 1.25,
              py: 0.55,
              borderRadius: 999,
              bgcolor: "rgba(255,255,255,0.72)",
              border: `1px solid ${tokens.line}`,
              backdropFilter: "blur(8px)",
            }}
          >
            <Box sx={{ width: 7, height: 7, borderRadius: "50%", bgcolor: tokens.accent, boxShadow: `0 0 0 4px ${tokens.accentWash}` }} />
            <Typography variant="caption" sx={{ fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: "text.secondary" }}>
              Script → screen
            </Typography>
          </Box>

          <Typography
            variant="h2"
            component="h1"
            sx={{
              fontFamily: '"Barlow", "Public Sans Variable", sans-serif',
              fontWeight: 800,
              fontSize: { xs: "2rem", sm: "2.55rem", md: "3.4rem" },
              letterSpacing: "-0.045em",
              lineHeight: 1.05,
              maxWidth: 560,
            }}
          >
            From Shot Planner PDF to{" "}
            <Box
              component="span"
              sx={{
                background: `linear-gradient(120deg, ${tokens.accent} 0%, #00C48A 45%, ${tokens.sky} 100%)`,
                WebkitBackgroundClip: "text",
                backgroundClip: "text",
                color: "transparent",
              }}
            >
              locked images
            </Box>
          </Typography>

          <Typography
            color="text.secondary"
            sx={{ maxWidth: 460, fontSize: { xs: "0.95rem", sm: "1.05rem" }, lineHeight: 1.65 }}
          >
            Drop the approved plan. Spin 3D character models, board every shot, and ship a downloadable library — stage by stage.
          </Typography>

          <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, alignSelf: "flex-start" }}>
            <Button
              size="small"
              color="inherit"
              onClick={guide.openGuide}
              startIcon={<DualToneIcon name="info-circle-bold-duotone" size={18} color="currentColor" />}
              sx={{ borderRadius: 2 }}
            >
              How it works
            </Button>
            <Button
              size="small"
              color="inherit"
              onClick={onOpenAgent}
              startIcon={<DualToneIcon name="magic-stick-3-bold-duotone" size={18} color="currentColor" />}
              sx={{ borderRadius: 2 }}
            >
              Agent guide
            </Button>
            <Button
              size="small"
              color="inherit"
              href={api.agentPackUrl()}
              startIcon={<DualToneIcon name="download-minimalistic-bold-duotone" size={18} color="currentColor" />}
              sx={{ borderRadius: 2 }}
            >
              Download agent
            </Button>
          </Box>

          <Paper
            elevation={0}
            data-guide="landing-spend"
            sx={{
              alignSelf: "flex-start",
              px: 2,
              py: 1.5,
              borderRadius: 2.5,
              bgcolor: "rgba(255,255,255,0.82)",
              border: `1px solid ${tokens.line}`,
              backdropFilter: "blur(10px)",
              minWidth: { sm: 220 },
            }}
          >
            <Typography variant="caption" sx={{ fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: "text.secondary" }}>
              Overall spent
            </Typography>
            <Typography
              sx={{
                mt: 0.35,
                fontFamily: '"Barlow", "Public Sans Variable", sans-serif',
                fontWeight: 800,
                fontSize: "1.65rem",
                letterSpacing: "-0.03em",
                color: "primary.dark",
                lineHeight: 1.1,
              }}
            >
              {money(overallSpent)}
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
              Across {(projects.data ?? []).length} project{(projects.data ?? []).length === 1 ? "" : "s"}
              {overallTokens > 0 ? ` · ${tokLabel(overallTokens)} tok` : ""}
            </Typography>
          </Paper>

          <Box
            data-guide="landing-features"
            sx={{
              display: "grid",
              gap: 1.25,
              gridTemplateColumns: { xs: "1fr", sm: "repeat(3, 1fr)" },
              mt: 0.5,
            }}
          >
            {FEATURES.map((feature) => (
              <Paper
                key={feature.title}
                elevation={0}
                sx={{
                  p: 1.75,
                  borderRadius: 2.5,
                  bgcolor: "rgba(255,255,255,0.78)",
                  border: `1px solid ${tokens.line}`,
                  backdropFilter: "blur(10px)",
                  transition: "transform 180ms ease, box-shadow 180ms ease",
                  "&:hover": { transform: "translateY(-3px)", boxShadow: tokens.shadowLift },
                }}
              >
                <IconBadge
                  name={feature.icon}
                  size={20}
                  badgeSize={40}
                  color={feature.tone}
                  bgcolor={feature.wash}
                  animate="breathe"
                  hover={false}
                />
                <Typography variant="subtitle2" sx={{ mt: 1.25 }}>
                  {feature.title}
                </Typography>
                <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 0.35, lineHeight: 1.45 }}>
                  {feature.body}
                </Typography>
              </Paper>
            ))}
          </Box>
        </MotionBox>

        <MotionBox variants={rise}>
          <motion.div animate={{ scale: dragging ? 1.012 : 1 }} transition={{ type: "spring", stiffness: 320, damping: 24 }}>
            <Paper
              elevation={0}
              data-guide="landing-upload"
              onDragOver={(event) => {
                event.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              sx={{
                position: "relative",
                overflow: "hidden",
                p: { xs: 2.5, md: 3 },
                borderRadius: 3.5,
                bgcolor: "rgba(255,255,255,0.88)",
                border: `1px solid ${tokens.line}`,
                boxShadow: tokens.shadowLift,
                backdropFilter: "blur(14px)",
                "&::before": {
                  content: '""',
                  position: "absolute",
                  inset: 0,
                  background: `radial-gradient(ellipse 80% 60% at 100% 0%, ${tokens.accentWash}, transparent 55%)`,
                  pointerEvents: "none",
                },
              }}
            >
              <Box sx={{ position: "relative", display: "flex", alignItems: "center", justifyContent: "space-between", mb: 2 }}>
                <Box>
                  <Typography variant="h5" sx={{ letterSpacing: "-0.02em" }}>
                    Start a project
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Upload the Shot Planner PDF
                  </Typography>
                </Box>
                <Chip
                  size="small"
                  label="PDF"
                  sx={{ bgcolor: tokens.accentWash, color: "primary.dark", fontWeight: 700, borderRadius: 1 }}
                />
              </Box>

              <Box
                sx={{
                  position: "relative",
                  p: { xs: 3, md: 4 },
                  borderRadius: 3,
                  border: `1.5px dashed ${dragging ? tokens.accent : tokens.lineStrong}`,
                  bgcolor: dragging ? tokens.accentWash : "rgba(249, 250, 251, 0.9)",
                  textAlign: "center",
                  transition: "background-color 200ms ease, border-color 200ms ease, box-shadow 200ms ease",
                  boxShadow: dragging ? `inset 0 0 0 1px ${tokens.accent}` : "none",
                }}
              >
                <Box sx={{ display: "flex", justifyContent: "center" }}>
                  <IconBadge
                    name="cloud-upload-bold-duotone"
                    size={34}
                    badgeSize={76}
                    animate={uploading ? "spin" : "float"}
                    hover={!uploading}
                  />
                </Box>
                <Typography variant="h6" sx={{ mt: 2, letterSpacing: "-0.02em" }}>
                  {uploading ? "Uploading the plan…" : "Drop PDF here"}
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                  or choose a file · characters, locations, scenes, shots
                </Typography>
                <Button
                  variant="contained"
                  color="primary"
                  size="large"
                  fullWidth
                  sx={{ mt: 3, borderRadius: 2, py: 1.25 }}
                  disabled={uploading}
                  startIcon={<DualToneIcon name="upload-minimalistic-bold-duotone" size={18} color="currentColor" softOpacity={0.55} />}
                  onClick={() => input.current?.click()}
                >
                  Select PDF
                </Button>
                <input
                  ref={input}
                  type="file"
                  accept="application/pdf,.pdf"
                  hidden
                  onChange={(event) => {
                    void start(event.target.files?.[0]);
                    event.target.value = "";
                  }}
                />
              </Box>

              <Box
                data-guide="landing-pipeline"
                sx={{ position: "relative", mt: 2.5, display: "flex", flexWrap: "wrap", gap: 0.75 }}
              >
                {PIPELINE.map((step, i) => (
                  <Box
                    key={step.name}
                    sx={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 0.6,
                      px: 1,
                      py: 0.45,
                      borderRadius: 999,
                      bgcolor: tokens.mistDeep,
                      typography: "caption",
                      fontWeight: 700,
                      color: "text.secondary",
                    }}
                  >
                    <Box
                      sx={{
                        width: 16,
                        height: 16,
                        borderRadius: "50%",
                        display: "grid",
                        placeItems: "center",
                        bgcolor: i === 0 ? tokens.accent : "transparent",
                        color: i === 0 ? "#fff" : "text.disabled",
                        border: i === 0 ? "none" : `1px solid ${tokens.lineStrong}`,
                        fontSize: "0.62rem",
                        fontWeight: 800,
                      }}
                    >
                      {i + 1}
                    </Box>
                    {step.name}
                  </Box>
                ))}
              </Box>
            </Paper>
          </motion.div>
        </MotionBox>
      </Box>

      {projects.data && projects.data.length > 0 && (
        <MotionBox variants={rise} data-guide="landing-recent" sx={{ mt: 5 }}>
          <Box sx={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", mb: 2 }}>
            <Typography
              variant="h6"
              sx={{ fontFamily: '"Barlow", "Public Sans Variable", sans-serif', fontWeight: 700, letterSpacing: "-0.02em" }}
            >
              Recent projects
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
              {projects.data.length} total
            </Typography>
          </Box>
          <Box
            sx={{
              display: "grid",
              gap: 2,
              gridTemplateColumns: {
                xs: "1fr",
                sm: "repeat(2, 1fr)",
                md: "repeat(4, 1fr)",
              },
            }}
          >
            <AnimatePresence initial={false}>
              {projects.data.map((p) => {
                const status = projectStatus(p);
                return (
                  <motion.div
                    key={p.id}
                    layout
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.96 }}
                  >
                    <Paper
                      elevation={0}
                      role="button"
                      tabIndex={0}
                      aria-label={`Open ${p.title ?? p.pdfName}`}
                      onClick={() => onOpen(p.id)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          onOpen(p.id);
                        }
                      }}
                      sx={{
                        height: "100%",
                        borderRadius: 3,
                        overflow: "hidden",
                        bgcolor: "rgba(255,255,255,0.88)",
                        border: `1px solid ${tokens.line}`,
                        backdropFilter: "blur(10px)",
                        cursor: "pointer",
                        transition: "transform 180ms ease, box-shadow 180ms ease",
                        "&:hover": { transform: "translateY(-4px)", boxShadow: tokens.shadowLift },
                        "&:focus-visible": {
                          outline: `2px solid ${tokens.accent}`,
                          outlineOffset: 2,
                        },
                      }}
                    >
                      <Box
                        sx={{
                          position: "relative",
                          aspectRatio: "16 / 9",
                          bgcolor: tokens.mistDeep,
                          background: p.thumb
                            ? undefined
                            : `linear-gradient(135deg, ${tokens.accent} 0%, #00C48A 40%, ${tokens.sky} 100%)`,
                          overflow: "hidden",
                        }}
                      >
                        {p.thumb && (
                          <Box
                            component="img"
                            src={fileUrl(p.id, p.thumb)}
                            alt=""
                            sx={{
                              position: "absolute",
                              inset: 0,
                              width: "100%",
                              height: "100%",
                              objectFit: "cover",
                            }}
                          />
                        )}
                        <Box
                          sx={{
                            position: "absolute",
                            inset: 0,
                            background: p.thumb
                              ? "linear-gradient(180deg, rgba(15,23,42,0.05) 35%, rgba(15,23,42,0.72))"
                              : "linear-gradient(180deg, transparent 30%, rgba(0,0,0,0.22))",
                          }}
                        />
                        {!p.thumb && (
                          <Box
                            sx={{
                              position: "absolute",
                              inset: 0,
                              display: "grid",
                              placeItems: "center",
                              opacity: 0.55,
                            }}
                          >
                            <DualToneIcon name="clapperboard-bold-duotone" size={36} color="#fff" softOpacity={0.5} />
                          </Box>
                        )}
                        <Typography
                          variant="subtitle2"
                          noWrap
                          sx={{
                            position: "absolute",
                            left: 14,
                            right: 14,
                            bottom: 12,
                            color: "#fff",
                            fontWeight: 700,
                            letterSpacing: "-0.01em",
                            textShadow: "0 1px 8px rgba(0,0,0,0.35)",
                          }}
                        >
                          {p.title ?? p.pdfName}
                        </Typography>
                      </Box>
                      <Box sx={{ p: 2, display: "flex", flexDirection: "column", gap: 1.25 }}>
                        <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1 }}>
                          <Typography variant="caption" color="text.secondary">
                            {new Date(p.createdAt).toLocaleString()}
                          </Typography>
                          <Tooltip title="Delete this project and its images">
                            <IconButton
                              size="small"
                              aria-label={`Delete ${p.title ?? p.pdfName}`}
                              onClick={(event) => {
                                event.stopPropagation();
                                setPendingDelete({ id: p.id, name: p.title ?? p.pdfName });
                              }}
                            >
                              <DualToneIcon name="trash-bin-trash-bold-duotone" size={16} color={tokens.inkSoft} hover />
                            </IconButton>
                          </Tooltip>
                        </Box>
                        {(p.estimatedUsd > 0 || p.totalTokens > 0) && (
                          <Typography variant="caption" sx={{ fontWeight: 700, color: "primary.dark" }}>
                            AI ≈ ${p.estimatedUsd < 0.01 && p.estimatedUsd > 0 ? p.estimatedUsd.toFixed(4) : p.estimatedUsd.toFixed(2)}
                            <Box component="span" sx={{ color: "text.secondary", fontWeight: 600 }}>
                              {" "}
                              · {p.totalTokens >= 1000 ? `${(p.totalTokens / 1000).toFixed(1)}k` : p.totalTokens} tok
                            </Box>
                          </Typography>
                        )}
                        <Box
                          sx={{ display: "flex", gap: 0.35 }}
                          aria-label={`Pipeline: ${status.label}`}
                        >
                          {PIPELINE.map((stage, i) => {
                            const complete = i < status.done;
                            const current = i === status.current && status.done < 5;
                            const active = complete || current;
                            return (
                              <Tooltip key={stage.name} title={stage.name} placement="top">
                                <Box
                                  sx={{
                                    flex: 1,
                                    minWidth: 0,
                                    display: "flex",
                                    flexDirection: "column",
                                    alignItems: "center",
                                    gap: 0.4,
                                  }}
                                >
                                  <Box
                                    sx={{
                                      width: 28,
                                      height: 28,
                                      borderRadius: "50%",
                                      display: "grid",
                                      placeItems: "center",
                                      bgcolor: complete
                                        ? tokens.accentWash
                                        : current
                                          ? "rgba(0, 167, 111, 0.1)"
                                          : tokens.mistDeep,
                                      border: complete
                                        ? `1.5px solid ${tokens.accent}`
                                        : current
                                          ? `1.5px solid ${tokens.accent}`
                                          : `1px solid ${tokens.line}`,
                                    }}
                                  >
                                    <DualToneIcon
                                      name={stage.icon}
                                      size={15}
                                      color={active ? tokens.accent : tokens.inkSoft}
                                      softOpacity={0.35}
                                      hover={false}
                                    />
                                  </Box>
                                  <Typography
                                    sx={{
                                      fontSize: "0.58rem",
                                      fontWeight: active ? 700 : 600,
                                      color: active ? "primary.dark" : "text.disabled",
                                      letterSpacing: "-0.01em",
                                      lineHeight: 1,
                                      maxWidth: "100%",
                                      overflow: "hidden",
                                      textOverflow: "ellipsis",
                                      whiteSpace: "nowrap",
                                    }}
                                  >
                                    {stage.name}
                                  </Typography>
                                </Box>
                              </Tooltip>
                            );
                          })}
                        </Box>
                        <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                          {status.label}
                        </Typography>
                      </Box>
                    </Paper>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </Box>
        </MotionBox>
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Delete this project?"
        description={
          <>
            <strong>{pendingDelete?.name}</strong> and every generated image will be permanently removed. This cannot be
            undone.
          </>
        }
        confirmLabel="Delete project"
        danger
        pending={deleting}
        onCancel={() => {
          if (!deleting) setPendingDelete(null);
        }}
        onConfirm={() => void confirmRemove()}
      />

    </MotionBox>
  );
}

/* -------------------------------------------------------------------------- */
/* Input step: the plan as it was read from the PDF                            */
/* -------------------------------------------------------------------------- */

interface Stat {
  label: string;
  value: string;
  /** What the PDF's header printed, when it differs from what was read. */
  mismatch: string | null;
  /** True when the header printed a total and it matches. */
  verified: boolean;
}

function planStats(plan: Plan): Stat[] {
  const shots = plan.scenes.flatMap((s) => s.shots);
  const stat = (label: string, found: number, printed: number | null, unit = ""): Stat => ({
    label,
    value: `${found}${unit}`,
    mismatch: printed != null && printed !== found ? `The plan's header says ${printed}${unit}` : null,
    verified: printed != null && printed === found,
  });
  return [
    stat("Scenes", plan.scenes.length, plan.header.scenes),
    stat("Shots", shots.length, plan.header.shots),
    stat("Dialogue lines", shots.filter((s) => s.dialogue).length, plan.header.dialogueLines),
    stat(
      "Running time",
      shots.reduce((sum, s) => sum + s.seconds, 0),
      plan.header.runningTimeSec,
      " s",
    ),
    {
      label: "Format",
      value: plan.fps ? `${plan.aspectRatio} · ${plan.fps} fps` : plan.aspectRatio,
      mismatch: null,
      verified: false,
    },
  ];
}

export function UploadStep({ project, onContinue }: { project: Project; onContinue: () => void }) {
  const { run, pending } = useRun();
  const [note, setNote] = useState("");
  const plan = project.plan;

  if (project.status === "parsing") {
    return (
      <Paper variant="outlined" sx={{ maxWidth: 560, mx: "auto", mt: 6, p: 5, textAlign: "center" }}>
        <Box sx={{ display: "flex", justifyContent: "center" }}>
          <IconBadge name="document-text-bold-duotone" size={28} badgeSize={56} animate="spin" hover={false} />
        </Box>
        <Typography variant="h5" sx={{ mt: 1.5 }}>
          {project.statusDetail ?? "Reading the plan"}
        </Typography>
        <Typography color="text.secondary" sx={{ mt: 0.5 }} noWrap>
          {project.pdfName}
        </Typography>
        <LinearProgress color="primary" sx={{ mt: 3, borderRadius: 4, height: 5 }} />
        <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 2 }}>
          This usually takes under a minute.
        </Typography>
      </Paper>
    );
  }

  if (project.status === "error" || !plan) {
    return (
      <Box sx={{ maxWidth: 720, mx: "auto", mt: 6 }}>
        <Alert severity="error" sx={{ mb: 2 }}>
          <Typography variant="subtitle2">The plan could not be read.</Typography>
          {project.error}
        </Alert>
        <Paper elevation={0} sx={{ p: 2, borderRadius: 2.5, border: `1px solid ${tokens.line}` }}>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
            Add optional direction, then retry. The PDF on disk is re-read — a different upload creates a new project.
          </Typography>
          <TextField
            fullWidth
            multiline
            minRows={2}
            size="small"
            label="Creator direction (optional)"
            placeholder="e.g. keep the colder night look; treat the second cast as a crowd…"
            value={note}
            disabled={pending}
            onChange={(event) => setNote(event.target.value)}
            sx={{ mb: 1.5 }}
          />
          <Button
            variant="contained"
            color="primary"
            disabled={pending}
            onClick={() => void run(() => api.retryParse(project.id, note || undefined))}
          >
            Retry reading the plan
          </Button>
        </Paper>
      </Box>
    );
  }

  const stats = planStats(plan);
  const groups = project.references.filter((r) => r.flag);
  const locked = project.gates.references;

  return (
    <MotionBox variants={stagger} initial="hidden" animate="show">
      <MotionBox variants={rise}>
        <StepHeader label={`Input · ${project.pdfName}`} title={plan.title} subtitle={plan.logline}>
          <Button
            variant="contained"
            color="primary"
            endIcon={<DualToneIcon name="arrow-right-bold-duotone" size={18} color="currentColor" softOpacity={0.55} />}
            onClick={onContinue}
          >
            Continue to references
          </Button>
        </StepHeader>
      </MotionBox>

      <MotionBox variants={rise}>
        <DirectionPanel
          title="Update the plan with your notes"
          hint={
            locked
              ? "Reopen the references gate first if you need to re-read the PDF with extra direction."
              : "Re-reads this project’s PDF and rebuilds locked looks. Downstream boards and renders are cleared."
          }
          value={note}
          onChange={setNote}
          placeholder="Clarify ambiguous cast, mood, or style before locking looks…"
          actionLabel="Re-read with notes"
          disabled={locked}
          pending={pending}
          onAction={() => {
            void run(() => api.retryParse(project.id, note || undefined)).then((ok) => {
              if (ok) setNote("");
            });
          }}
        />
      </MotionBox>

      <MotionBox
        variants={rise}
        sx={{ display: "grid", gap: 1.5, gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", mb: 2.5 }}
      >
        {stats.map((s) => (
          <Paper
            key={s.label}
            elevation={1}
            sx={{
              p: 2,
              borderRadius: 2,
              transition: "transform 200ms ease, box-shadow 200ms ease",
              "&:hover": {
                transform: "translateY(-2px)",
                boxShadow: tokens.shadowHover,
              },
            }}
          >
            <Typography variant="overline" component="div">
              {s.label}
            </Typography>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
              <Typography variant="h4" component="div" sx={{ fontSize: "1.7rem" }}>
                {s.value}
              </Typography>
              {s.verified && (
                <Tooltip title="Matches the total printed in the plan's header">
                  <Box component="span" sx={{ display: "inline-flex" }}>
                    <DualToneIcon name="check-circle-bold-duotone" size={18} color={tokens.pass} animate="pulse" />
                  </Box>
                </Tooltip>
              )}
              {s.mismatch && (
                <Tooltip title={s.mismatch}>
                  <Box component="span" sx={{ display: "inline-flex" }}>
                    <DualToneIcon name="danger-triangle-bold-duotone" size={18} color={tokens.warning} animate="wiggle" />
                  </Box>
                </Tooltip>
              )}
            </Box>
          </Paper>
        ))}
      </MotionBox>

      {project.planWarnings.length > 0 && (
        <MotionBox variants={rise} sx={{ mb: 2.5 }}>
          <Alert severity="warning">
            <Typography variant="subtitle2">What was read does not match the plan's own totals.</Typography>
            {project.planWarnings.map((w) => (
              <div key={w}>{w}</div>
            ))}
            Check the scenes below against the PDF before going on.
          </Alert>
        </MotionBox>
      )}

      {groups.length > 0 && (
        <MotionBox variants={rise} sx={{ mb: 2.5 }}>
          <Alert severity="info" color="warning">
            {groups.map((g) => (
              <div key={g.id}>
                <strong>{g.name}:</strong> {g.flag}
              </div>
            ))}
          </Alert>
        </MotionBox>
      )}

      <MotionBox variants={rise} sx={{ display: "grid", gap: 1.5, gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" }, mb: 3 }}>
        <Paper elevation={1} sx={{ p: 2.5, borderRadius: 2.5 }}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1.25, mb: 1 }}>
            <IconBadge name="notes-bold-duotone" size={18} badgeSize={36} hover={false} animate="none" />
            <Typography variant="overline" component="div" sx={{ color: "text.secondary" }}>
              Creator's intent
            </Typography>
          </Box>
          <Typography>{plan.creatorIntent}</Typography>
        </Paper>
        <Paper elevation={1} sx={{ p: 2.5, borderRadius: 2.5, bgcolor: tokens.accentWash, boxShadow: "none" }}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1.25, mb: 1 }}>
            <IconBadge name="palette-bold-duotone" size={18} badgeSize={36} hover={false} animate="none" />
            <Typography variant="overline" component="div">
              Locked style
            </Typography>
          </Box>
          <Typography>{project.styleLine}</Typography>
        </Paper>
      </MotionBox>

      <MotionBox variants={rise} sx={{ mb: 3 }}>
        <Typography variant="overline" component="div" sx={{ mb: 1.5 }}>
          Characters · {plan.characters.length}
        </Typography>
        <Box
          sx={{
            display: "grid",
            gap: 1.5,
            gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 220px), 1fr))",
          }}
        >
          {plan.characters.map((c) => (
            <Paper key={c.name} elevation={1} sx={{ p: 2, borderRadius: 2.5 }}>
              <Box sx={{ display: "flex", gap: 1.5, alignItems: "flex-start" }}>
                <IconBadge name="user-bold-duotone" size={20} badgeSize={42} hover={false} animate="breathe" />
                <Box sx={{ minWidth: 0 }}>
                  <Typography variant="subtitle1">{c.name}</Typography>
                  <Typography variant="caption" color="text.secondary" component="div">
                    {c.role}
                  </Typography>
                  <Typography variant="body2" sx={{ mt: 1, color: "text.secondary" }}>
                    {c.look}
                  </Typography>
                </Box>
              </Box>
            </Paper>
          ))}
        </Box>
      </MotionBox>

      <MotionBox variants={rise} sx={{ mb: 3 }}>
        <Typography variant="overline" component="div" sx={{ mb: 1.5 }}>
          Locations · {plan.locations.length}
        </Typography>
        <Box
          sx={{
            display: "grid",
            gap: 1.5,
            gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 240px), 1fr))",
          }}
        >
          {plan.locations.map((l) => (
            <Paper key={l.name} elevation={1} sx={{ p: 2, borderRadius: 2.5 }}>
              <Box sx={{ display: "flex", gap: 1.5, alignItems: "flex-start" }}>
                <IconBadge name="map-point-bold-duotone" size={20} badgeSize={42} color={tokens.sky} hover={false} animate="breathe" />
                <Box sx={{ minWidth: 0 }}>
                  <Typography variant="subtitle1">{l.name}</Typography>
                  <Typography variant="body2" sx={{ mt: 0.75, color: "text.secondary" }}>
                    {l.description}
                  </Typography>
                </Box>
              </Box>
            </Paper>
          ))}
        </Box>
      </MotionBox>

      <MotionBox variants={rise}>
        <Typography variant="overline" component="div" sx={{ mb: 1 }}>
          Scenes and shots · {plural(shotList(project).length, "shot")}
        </Typography>
        {plan.scenes.map((scene, index) => (
          <Accordion
            key={scene.id}
            defaultExpanded={index === 0}
            disableGutters
            elevation={1}
            sx={{
              mb: 1.5,
              borderRadius: "16px !important",
              "&::before": { display: "none" },
              overflow: "hidden",
              bgcolor: "background.paper",
            }}
          >
            <AccordionSummary
              expandIcon={<DualToneIcon name="alt-arrow-down-bold-duotone" size={18} color={tokens.inkSoft} />}
            >
              <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", columnGap: 1.5 }}>
                <Typography variant="h6" component="span">
                  {scene.id} · {scene.title}
                </Typography>
                <Typography variant="body2" color="text.secondary" component="span">
                  {scene.setting} · {scene.timeOfDay} · {plural(scene.shots.length, "shot")}
                </Typography>
              </Box>
            </AccordionSummary>
            <AccordionDetails sx={{ p: 0 }}>
              <TableContainer sx={{ overflowX: "auto", WebkitOverflowScrolling: "touch" }}>
                <Table size="small" sx={{ minWidth: { xs: 720, md: 980 } }}>
                  <TableHead>
                    <TableRow>
                      <TableCell>Shot</TableCell>
                      <TableCell>Sec</TableCell>
                      <TableCell>Framing · Camera</TableCell>
                      <TableCell>Characters · Location</TableCell>
                      <TableCell>What we see</TableCell>
                      <TableCell>Dialogue</TableCell>
                      <TableCell>Emotion</TableCell>
                      <TableCell>Sound</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {scene.shots.map((shot) => (
                      <TableRow key={shot.id} sx={{ "&:last-child td": { border: 0 } }}>
                        <TableCell sx={{ fontWeight: 600, whiteSpace: "nowrap" }}>{shot.id}</TableCell>
                        <TableCell>{shot.seconds}</TableCell>
                        <TableCell sx={{ minWidth: 110 }}>
                          {shot.framing}
                          <Typography variant="caption" color="text.secondary" component="div">
                            {shot.camera}
                          </Typography>
                        </TableCell>
                        <TableCell sx={{ minWidth: 140 }}>
                          {shot.cast.join(", ")}
                          <Typography variant="caption" color="text.secondary" component="div">
                            {shot.location}
                          </Typography>
                        </TableCell>
                        <TableCell sx={{ minWidth: 220 }}>{shot.action}</TableCell>
                        <TableCell sx={{ minWidth: 200 }}>
                          {shot.dialogue ? (
                            <>
                              <Chip label={shot.dialogue.speaker} size="small" sx={{ height: 20, mr: 0.75, fontSize: "0.68rem" }} />
                              “{shot.dialogue.line}”
                              <Typography variant="caption" color="text.secondary" component="div">
                                {shot.dialogue.delivery}
                              </Typography>
                            </>
                          ) : (
                            <Typography variant="body2" color="text.secondary" component="span">
                              None
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell>{shot.emotion}</TableCell>
                        <TableCell sx={{ color: "text.secondary" }}>{shot.sound}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </AccordionDetails>
          </Accordion>
        ))}
      </MotionBox>
    </MotionBox>
  );
}
