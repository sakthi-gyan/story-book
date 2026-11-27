import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import Chip from "@mui/material/Chip";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import FormControlLabel from "@mui/material/FormControlLabel";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState, type ReactNode } from "react";
import { api, fileUrl, type GateName, type Project, type Scene, type Shot, type ShotImageKind } from "../api";
import { currentVersion, plural, shotStats } from "../derive";
import { useRun } from "../hooks";
import { DualToneIcon, IconBadge } from "../icons/DualToneIcon";
import { tokens } from "../theme";
import { DirectionPanel } from "./DirectionPanel";
import { ImageCard } from "./ImageCard";
import { MotionBox, rise, stagger } from "./Motion";
import { ReviewDrawer } from "./ReviewDrawer";
import { ShotReelPlayer } from "./ShotReelPlayer";
import { GateControl, StepHeader } from "./StepHeader";

function relockKey(projectId: string, gate: GateName) {
  return `shot-image:relock:${projectId}:${gate}`;
}

function readRelock(projectId: string, gate: GateName) {
  try {
    return sessionStorage.getItem(relockKey(projectId, gate)) === "1";
  } catch {
    return false;
  }
}

function writeRelock(projectId: string, gate: GateName, on: boolean) {
  try {
    if (on) sessionStorage.setItem(relockKey(projectId, gate), "1");
    else sessionStorage.removeItem(relockKey(projectId, gate));
  } catch {
    // Private mode / blocked storage — local state still works for this mount.
  }
}

const COPY = {
  panels: {
    noun: "panel",
    gate: "boards" as GateName,
    gateName: "Boards",
    draw: "Draw",
    drawing: "Drawing",
    redrawing: "Redrawing",
    empty: "Not drawn yet",
    next: "Continue to render",
  },
  renders: {
    noun: "shot",
    gate: "shots" as GateName,
    gateName: "Shots",
    draw: "Render",
    drawing: "Rendering",
    redrawing: "Re-rendering",
    empty: "Not rendered yet",
    next: "Open the library",
  },
};

function Pill({ color, children }: { color: string; children: ReactNode }) {
  return (
    <Box
      sx={{
        display: "inline-flex",
        alignItems: "center",
        gap: 0.4,
        px: 0.85,
        height: 22,
        borderRadius: 1.5,
        fontSize: "0.7rem",
        fontWeight: 650,
        color: "#fff",
        bgcolor: color,
        backdropFilter: "blur(6px)",
        boxShadow: "0 6px 14px -10px rgba(15, 23, 42, 0.55)",
      }}
    >
      {children}
    </Box>
  );
}

interface ShotCardProps {
  project: Project;
  kind: ShotImageKind;
  shot: Shot;
  selected: boolean;
  selectable: boolean;
  showReview: boolean;
  onToggle: (id: string) => void;
  onOpen: () => void;
}

function ShotCard({ project, kind, shot, selected, selectable, showReview, onToggle, onOpen }: ShotCardProps) {
  const copy = COPY[kind];
  const image = project[kind][shot.id];
  const version = currentVersion(image);
  const review = showReview ? (version?.review ?? null) : null;
  const failed = review?.checks.filter((c) => !c.pass).length ?? 0;
  const busy =
    image?.status === "generating" ? (version ? copy.redrawing : copy.drawing) : image?.status === "reviewing" ? "Reviewing" : null;

  return (
    <Box
      sx={{
        outline: selected ? `2px solid ${tokens.accent}` : "2px solid transparent",
        borderRadius: 2,
        transition: "outline-color 160ms ease",
      }}
    >
      {selectable && (
        <FormControlLabel
          control={
            <Checkbox
              size="small"
              checked={selected}
              disabled={Boolean(busy)}
              onChange={() => onToggle(shot.id)}
              onClick={(e) => e.stopPropagation()}
            />
          }
          label={<Typography variant="caption">{shot.id}</Typography>}
          sx={{ m: 0, mb: 0.5 }}
        />
      )}
      <ImageCard
        src={version ? fileUrl(project.id, version.thumb) : null}
        alt={`${shot.id}: ${shot.action}`}
        busy={busy}
        empty={image?.status === "error" ? "Could not be made" : copy.empty}
        onClick={onOpen}
      >
        <Box sx={{ position: "absolute", top: 8, left: 8 }}>
          <Pill color="rgba(33, 43, 54, 0.78)">{shot.id}</Pill>
        </Box>
        <Box sx={{ position: "absolute", top: 8, right: 8 }}>
          <AnimatePresence mode="wait" initial={false}>
            {review && !busy && (
              <motion.div
                key={review.reviewedAt}
                initial={{ scale: 0.4, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.4, opacity: 0 }}
                transition={{ type: "spring", stiffness: 480, damping: 24 }}
              >
                {failed ? (
                  <Pill color={tokens.fail}>
                    <DualToneIcon name="danger-triangle-bold-duotone" size={13} color="#fff" softOpacity={0.55} />
                    {failed} to fix
                  </Pill>
                ) : (
                  <Pill color={tokens.pass}>
                    <DualToneIcon name="check-circle-bold-duotone" size={13} color="#fff" softOpacity={0.55} />
                    Pass
                  </Pill>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </Box>
      </ImageCard>
      <Typography variant="caption" color="text.secondary" component="div" noWrap sx={{ mt: 0.9 }}>
        {shot.framing} · {shot.seconds} s · {shot.cast.join(", ")}
      </Typography>
      <Typography
        variant="body2"
        sx={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}
      >
        {shot.action}
      </Typography>
      {image?.error && (
        <Typography variant="caption" color="error" component="div" sx={{ mt: 0.25 }}>
          {image.error}
        </Typography>
      )}
    </Box>
  );
}

interface ShotBoardProps {
  project: Project;
  kind: ShotImageKind;
  label: string;
  title: string;
  subtitle: string;
  /** Open with only the shots that failed their review showing. */
  startOnFailing?: boolean;
  /** Storyboard review / fix / guide UI. Off for final render. */
  reviewable?: boolean;
  /** Show the film-reel player for this step's images. */
  showReel?: boolean;
  /** Called after this step's gate is approved, and by the continue button. */
  onContinue: () => void;
}

/** One board per scene, one image per shot. Storyboard uses review; render is delivery-only. */
export function ShotBoard({
  project,
  kind,
  label,
  title,
  subtitle,
  startOnFailing = false,
  reviewable = kind === "panels",
  showReel = false,
  onContinue,
}: ShotBoardProps) {
  const copy = COPY[kind];
  const { run, pending } = useRun();
  const [selected, setSelected] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [onlyFailing, setOnlyFailing] = useState(startOnFailing);
  const [confirm, setConfirm] = useState(false);
  const [canRelock, setCanRelock] = useState(() => readRelock(project.id, copy.gate));

  const stats = shotStats(project, kind);
  const approved = project.gates[copy.gate];
  const scenes = project.plan?.scenes ?? [];

  const setRelock = (on: boolean) => {
    writeRelock(project.id, copy.gate, on);
    setCanRelock(on);
  };

  useEffect(() => {
    if (approved) setRelock(false);
    else if (stats.busy > 0) setRelock(false);
    else if (readRelock(project.id, copy.gate)) setCanRelock(true);
    // setRelock / copy.gate are stable for this board instance
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [approved, stats.busy, project.id]);

  const isFailing = (shot: Shot) =>
    reviewable && currentVersion(project[kind][shot.id])?.review?.verdict === "fail";
  const visible = (scene: Scene) => (onlyFailing ? scene.shots.filter(isFailing) : scene.shots);
  const nothingToShow = onlyFailing && stats.failing === 0;

  const blocked = stats.busy
    ? `Wait for the ${copy.noun}s that are being worked on`
    : stats.drawn < stats.total
      ? `Every shot needs a ${copy.noun} first`
      : null;

  // After unlock with every panel ready, always offer Lock again (not only Approve).
  const showRelock = !approved && canRelock && blocked === null;

  const togglePick = (id: string) => {
    setPicked((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const runGenerate = (ids?: string[]) => {
    setRelock(false);
    void run(() => api.generateShots(project.id, kind, ids, note || undefined)).then((ok) => {
      if (ok) {
        setNote("");
        setPicked([]);
      }
    });
  };

  const approve = () => {
    setConfirm(false);
    setRelock(false);
    void run(() => api.setGate(project.id, copy.gate, true)).then((ok) => {
      if (ok) onContinue();
    });
  };

  const requestApprove = () => {
    if (showRelock || !reviewable || !stats.failing) approve();
    else setConfirm(true);
  };

  return (
    <Box>
      <StepHeader label={label} title={title} subtitle={subtitle}>
        <Typography variant="body2" color="text.secondary">
          {stats.drawn} of {plural(stats.total, copy.noun)}
          {reviewable && stats.drawn > 0 && ` · ${stats.passing} pass`}
        </Typography>
        {reviewable && stats.drawn > 0 && (
          <Chip
            label={stats.failing ? `Show only the ${stats.failing} to fix` : "Nothing to fix"}
            color={stats.failing ? "error" : "default"}
            variant={onlyFailing ? "filled" : "outlined"}
            onClick={() => setOnlyFailing((v) => !v)}
            disabled={!stats.failing && !onlyFailing}
          />
        )}
        {!approved && stats.missing > 0 && (
          <Button
            variant="contained"
            color="primary"
            startIcon={
              <DualToneIcon
                name={kind === "panels" ? "magic-stick-3-bold-duotone" : "camera-bold-duotone"}
                size={18}
                color="currentColor"
                softOpacity={0.55}
                animate={stats.busy > 0 ? "spin" : "wiggle"}
              />
            }
            disabled={pending || stats.busy > 0}
            onClick={() => runGenerate()}
          >
            {copy.draw} {plural(stats.missing, copy.noun)}
          </Button>
        )}
        <GateControl
          approved={approved}
          name={copy.gateName}
          blocked={blocked}
          pending={pending}
          canRelock={showRelock}
          onApprove={requestApprove}
          onReopen={() => {
            setRelock(true);
            void run(() => api.setGate(project.id, copy.gate, false));
          }}
        />
        {approved && (
          <Button
            variant="contained"
            color="primary"
            endIcon={<DualToneIcon name="arrow-right-bold-duotone" size={18} color="currentColor" softOpacity={0.55} />}
            onClick={onContinue}
          >
            {copy.next}
          </Button>
        )}
      </StepHeader>

      {(showReel || (!approved && reviewable)) && (
        <Box
          sx={{
            display: "grid",
            gap: 2.5,
            mb: 3,
            alignItems: "stretch",
            gridTemplateColumns: {
              xs: "1fr",
              md: showReel && !approved && reviewable ? "320px minmax(0, 1fr)" : showReel ? "320px" : "1fr",
            },
            justifyContent: "start",
          }}
        >
          {showReel && (
            <Box sx={{ minWidth: 0, maxWidth: { xs: "100%", md: 320 }, width: { xs: "100%", md: "auto" } }}>
              <ShotReelPlayer project={project} kind={kind} compact />
            </Box>
          )}
          {!approved && reviewable && (
            <Box sx={{ minWidth: 0, display: "flex", flexDirection: "column" }}>
              <DirectionPanel
                flush
                title={`Guide ${copy.noun} generation`}
                hint={`Select shots below to ${copy.draw.toLowerCase()} only those, or leave none selected to fill every missing ${copy.noun}. Your note is applied to this pass only.`}
                value={note}
                onChange={setNote}
                pending={pending || stats.busy > 0}
                actionLabel={
                  picked.length
                    ? `Update ${plural(picked.length, "selected")}`
                    : `${copy.draw} missing with notes`
                }
                extras={
                  picked.length > 0 ? (
                    <Box sx={{ display: "flex", gap: 1, mb: 1, flexWrap: "wrap", alignItems: "center" }}>
                      <Chip size="small" color="primary" label={`${picked.length} selected`} onDelete={() => setPicked([])} />
                      <Button
                        size="small"
                        color="inherit"
                        onClick={() =>
                          setPicked(
                            scenes.flatMap((scene) => visible(scene).map((s) => s.id)),
                          )
                        }
                      >
                        Select visible
                      </Button>
                    </Box>
                  ) : null
                }
                onAction={() => runGenerate(picked.length ? picked : undefined)}
              />
            </Box>
          )}
        </Box>
      )}

      {!approved && !reviewable && stats.missing === 0 && stats.drawn > 0 && !showRelock && (
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2.5 }}>
          Open a shot to re-render it from its approved storyboard panel. No review loop here — that lives on the storyboard.
        </Typography>
      )}

      {nothingToShow && (
        <Paper variant="outlined" sx={{ p: 5, textAlign: "center" }}>
          <Box sx={{ display: "flex", justifyContent: "center" }}>
            <IconBadge
              name="check-circle-bold-duotone"
              size={28}
              badgeSize={56}
              color={tokens.pass}
              animate="pulse"
              hover={false}
            />
          </Box>
          <Typography variant="h6" sx={{ mt: 1 }}>
            {stats.drawn ? `No ${copy.noun} is failing its review.` : `There is nothing to review yet.`}
          </Typography>
          <Button sx={{ mt: 1.5 }} color="inherit" onClick={() => setOnlyFailing(false)}>
            Show every {copy.noun}
          </Button>
        </Paper>
      )}

      {scenes.map((scene) => {
        const shots = visible(scene);
        if (!shots.length) return null;
        return (
          <Box key={scene.id} component="section" sx={{ mb: 4.5 }}>
            <Box
              sx={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "baseline",
                columnGap: 1.5,
                pb: 1,
                mb: 2,
                borderBottom: `1px solid ${tokens.line}`,
              }}
            >
              <Typography variant="h5" component="h3">
                {scene.id} · {scene.title}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {scene.setting} · {scene.timeOfDay} · {plural(scene.shots.length, "shot")}
              </Typography>
            </Box>
            <MotionBox
              variants={stagger}
              initial="hidden"
              animate="show"
              sx={{
                display: "grid",
                gap: { xs: 1.75, md: 2.5 },
                gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 220px), 1fr))",
              }}
            >
              {shots.map((shot) => (
                <MotionBox key={shot.id} variants={rise} layout="position">
                  <ShotCard
                    project={project}
                    kind={kind}
                    shot={shot}
                    selected={picked.includes(shot.id)}
                    selectable={!approved && reviewable}
                    showReview={reviewable}
                    onToggle={togglePick}
                    onOpen={() => setSelected(shot.id)}
                  />
                </MotionBox>
              ))}
            </MotionBox>
          </Box>
        );
      })}

      <ReviewDrawer
        project={project}
        kind={kind}
        shotId={selected}
        locked={approved}
        reviewable={reviewable}
        onClose={() => setSelected(null)}
        onSelect={setSelected}
        onMutate={() => setRelock(false)}
      />

      <Dialog open={confirm} onClose={() => setConfirm(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Approve with open issues?</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary">
            {plural(stats.failing, copy.noun)} still {stats.failing === 1 ? "fails" : "fail"} the review. You can approve
            anyway if you are happy with {stats.failing === 1 ? "it" : "them"}, or go back and fix {stats.failing === 1 ? "it" : "them"}.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button
            color="inherit"
            onClick={() => {
              setConfirm(false);
              setOnlyFailing(true);
            }}
          >
            Show me what failed
          </Button>
          <Button variant="contained" color="primary" onClick={approve}>
            Approve anyway
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
