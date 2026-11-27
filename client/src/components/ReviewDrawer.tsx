import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Divider from "@mui/material/Divider";
import Drawer from "@mui/material/Drawer";
import IconButton from "@mui/material/IconButton";
import Paper from "@mui/material/Paper";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState, type ReactNode } from "react";
import { api, fileUrl, type Project, type Review, type ShotImageKind } from "../api";
import { currentVersion, isBusy, shotList, shotReferences } from "../derive";
import { useRun } from "../hooks";
import { DualToneIcon } from "../icons/DualToneIcon";
import { tokens } from "../theme";
import { ImageCard } from "./ImageCard";
import { Lightbox, type LightboxImage } from "./Lightbox";
import { MotionBox, rise, stagger } from "./Motion";

const NOUN: Record<ShotImageKind, string> = { panels: "panel", renders: "shot" };

function Checklist({ review }: { review: Review }) {
  const failed = review.checks.filter((c) => !c.pass).length;
  return (
    <Box>
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mb: 1 }}>
        <Typography variant="overline" component="div">
          Review against the plan
        </Typography>
        <Box
          sx={{
            px: 1.25,
            py: 0.25,
            borderRadius: 999,
            fontSize: "0.75rem",
            fontWeight: 600,
            color: "#fff",
            bgcolor: failed ? tokens.fail : tokens.pass,
          }}
        >
          {failed ? `${failed} of ${review.checks.length} failed` : `All ${review.checks.length} pass`}
        </Box>
      </Box>

      <Paper variant="outlined" sx={{ overflow: "hidden" }}>
       <MotionBox key={review.reviewedAt} variants={stagger} initial="hidden" animate="show">
        {review.checks.map((check, index) => (
          <MotionBox
            key={check.id}
            variants={rise}
            sx={{
              display: "flex",
              gap: 1.25,
              px: 1.5,
              py: 1.1,
              borderTop: index ? `1px solid ${tokens.line}` : "none",
              bgcolor: check.pass ? "transparent" : "rgba(194, 69, 45, 0.06)",
            }}
          >
            {check.pass ? (
              <DualToneIcon name="check-circle-bold-duotone" size={19} color={tokens.pass} sx={{ mt: "1px" }} />
            ) : (
              <DualToneIcon name="close-circle-bold-duotone" size={19} color={tokens.fail} sx={{ mt: "1px" }} />
            )}
            <Box sx={{ minWidth: 0 }}>
              <Tooltip title={`Checked: ${check.criterion}`} placement="top-start">
                <Typography variant="body2" sx={{ fontWeight: 600, cursor: "help", display: "inline-block" }}>
                  {check.label}
                </Typography>
              </Tooltip>
              <Typography variant="body2" color={check.pass ? "text.secondary" : "text.primary"}>
                {check.reason}
              </Typography>
            </Box>
          </MotionBox>
        ))}
       </MotionBox>
      </Paper>

      {review.observed && (
        <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 1 }}>
          <strong>What the reviewer saw:</strong> {review.observed}
        </Typography>
      )}
    </Box>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Box sx={{ display: "grid", gridTemplateColumns: "104px 1fr", columnGap: 1.5, py: 0.6 }}>
      <Typography variant="caption" color="text.secondary" sx={{ pt: "2px" }}>
        {label}
      </Typography>
      <Typography variant="body2" component="div">
        {children}
      </Typography>
    </Box>
  );
}

interface ReviewDrawerProps {
  project: Project;
  kind: ShotImageKind;
  shotId: string | null;
  /** True once this step's gate is approved; the drawer is then read-only. */
  locked: boolean;
  /** Storyboard review / fix UI. Final render stays delivery-only. */
  reviewable?: boolean;
  onClose: () => void;
  /** Move to another shot without closing. */
  onSelect: (shotId: string) => void;
  /** Fired when the creator regenerates or accepts so the parent can clear "lock again". */
  onMutate?: () => void;
}

/** Everything about one shot: its image, the review, the fix box, the plan and the version history. */
export function ReviewDrawer({
  project,
  kind,
  shotId,
  locked,
  reviewable = kind === "panels",
  onClose,
  onSelect,
  onMutate,
}: ReviewDrawerProps) {
  const { run, pending } = useRun();
  const [instruction, setInstruction] = useState("");
  const [lightbox, setLightbox] = useState<LightboxImage | null>(null);

  const shots = shotList(project);
  const index = shots.findIndex((s) => s.shot.id === shotId);
  const entry = index >= 0 ? shots[index] : null;
  const image = shotId ? project[kind][shotId] : undefined;
  const version = currentVersion(image);
  const review = reviewable ? (version?.review ?? null) : null;
  const busy = isBusy(image);
  const noun = NOUN[kind];
  const failed = review?.verdict === "fail";

  const mutate = (job: () => Promise<Project | void>) => {
    onMutate?.();
    return run(job);
  };

  // Start the fix box from the reviewer's suggestion whenever the image or its review changes.
  const suggestion = review?.fixInstruction ?? "";
  useEffect(() => {
    setInstruction(suggestion);
  }, [shotId, version?.file, review?.reviewedAt, suggestion]);

  const busyLabel =
    image?.status === "reviewing"
      ? "Reviewing"
      : image?.status === "generating"
        ? version
          ? kind === "panels"
            ? "Redrawing"
            : "Re-rendering"
          : kind === "panels"
            ? "Drawing"
            : "Rendering"
        : null;

  const panel = kind === "renders" && shotId ? currentVersion(project.panels[shotId]) : null;
  const disabled = locked || busy || pending;

  return (
    <Drawer
      anchor="right"
      open={entry !== null}
      onClose={onClose}
      PaperProps={{ sx: { width: { xs: "100vw", sm: 580, lg: 640 } } }}
    >
      {entry && shotId && (
        <Box sx={{ display: "flex", flexDirection: "column", height: "100%" }}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1, px: 2.5, py: 1.5, borderBottom: `1px solid ${tokens.line}` }}>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography variant="overline" component="div" noWrap>
                {entry.scene.id} · {entry.scene.title}
              </Typography>
              <Typography variant="h5" component="h2">
                {entry.shot.id}
              </Typography>
            </Box>
            <Tooltip title="Previous shot">
              <span>
                <IconButton disabled={index === 0} onClick={() => onSelect(shots[index - 1].shot.id)} aria-label="Previous shot">
                  <DualToneIcon name="alt-arrow-left-bold-duotone" size={22} color={tokens.ink} />
                </IconButton>
              </span>
            </Tooltip>
            <Tooltip title="Next shot">
              <span>
                <IconButton
                  disabled={index === shots.length - 1}
                  onClick={() => onSelect(shots[index + 1].shot.id)}
                  aria-label="Next shot"
                >
                  <DualToneIcon name="alt-arrow-right-bold-duotone" size={22} color={tokens.ink} />
                </IconButton>
              </span>
            </Tooltip>
            <IconButton onClick={onClose} aria-label="Close">
              <DualToneIcon name="close-circle-bold-duotone" size={22} color={tokens.inkSoft} hover />
            </IconButton>
          </Box>

          <Box sx={{ flex: 1, overflowY: "auto", px: 2.5, py: 2.5 }}>
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={shotId}
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -16 }}
                transition={{ duration: 0.2 }}
                style={{ display: "flex", flexDirection: "column", gap: 20 }}
              >
                <ImageCard
                  src={version ? fileUrl(project.id, version.thumb) : null}
                  alt={`${entry.shot.id} ${noun}`}
                  busy={busyLabel}
                  empty={kind === "panels" ? "Not drawn yet" : "Not rendered yet"}
                  onClick={
                    version
                      ? () =>
                          setLightbox({
                            src: fileUrl(project.id, version.file),
                            title: entry.shot.id,
                            caption: entry.shot.action,
                          })
                      : undefined
                  }
                />

                {image?.error && <Alert severity="error">{image.error}</Alert>}

                {locked && (
                  <Alert severity="info" color="warning">
                    This step is approved, so its images are locked. Reopen the step to change them.
                  </Alert>
                )}

                {reviewable &&
                  (review ? (
                    <Checklist review={review} />
                  ) : (
                    version &&
                    !busy && (
                      <Alert
                        severity="info"
                        color="warning"
                        action={
                          <Button
                            size="small"
                            color="inherit"
                            disabled={disabled}
                            onClick={() => void mutate(() => api.reviewShot(project.id, kind, shotId))}
                          >
                            Review now
                          </Button>
                        }
                      >
                        This {noun} has not been reviewed.
                      </Alert>
                    )
                  ))}

                {version && !locked && reviewable && (
                  <Paper variant="outlined" sx={{ p: 2, bgcolor: "background.paper" }}>
                    <Typography variant="overline" component="div">
                      Fix this {noun} only
                    </Typography>
                    <Box
                      sx={{
                        display: "flex",
                        flexWrap: "wrap",
                        alignItems: "flex-end",
                        gap: 1.25,
                        mt: 0.75,
                      }}
                    >
                      <TextField
                        fullWidth
                        multiline
                        minRows={2}
                        maxRows={6}
                        size="small"
                        placeholder={`Say what to change in this ${noun}`}
                        value={instruction}
                        onChange={(event) => setInstruction(event.target.value)}
                        disabled={disabled}
                        sx={{ flex: "1 1 220px", minWidth: 0 }}
                      />
                      <Button
                        variant="contained"
                        color="primary"
                        startIcon={
                          <DualToneIcon
                            name="pen-new-square-bold-duotone"
                            size={18}
                            color="currentColor"
                            softOpacity={0.55}
                            animate="wiggle"
                          />
                        }
                        disabled={disabled || !instruction.trim()}
                        onClick={() => void mutate(() => api.fixShot(project.id, kind, shotId, instruction))}
                        sx={{ flex: "0 0 auto" }}
                      >
                        Fix this {noun}
                      </Button>
                    </Box>
                    <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 0.75 }}>
                      {suggestion && instruction === suggestion
                        ? "Suggested by the reviewer. Apply it to clear the fix badge."
                        : "No other shot is touched."}
                    </Typography>
                    <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, mt: 0.5 }}>
                      {failed && (
                        <Button
                          variant="outlined"
                          color="primary"
                          disabled={disabled}
                          startIcon={
                            <DualToneIcon
                              name="check-circle-bold-duotone"
                              size={18}
                              color="currentColor"
                              softOpacity={0.55}
                            />
                          }
                          onClick={() => void mutate(() => api.acceptShot(project.id, kind, shotId))}
                        >
                          Accept as OK
                        </Button>
                      )}
                      <Button
                        color="inherit"
                        disabled={disabled}
                        onClick={() => void mutate(() => api.generateShots(project.id, kind, [shotId]))}
                      >
                        Redraw from scratch
                      </Button>
                      {review && (
                        <Button
                          color="inherit"
                          disabled={disabled}
                          onClick={() => void mutate(() => api.reviewShot(project.id, kind, shotId))}
                        >
                          Review again
                        </Button>
                      )}
                    </Box>
                  </Paper>
                )}

                {version && !locked && !reviewable && (
                  <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
                    <Button
                      variant="contained"
                      color="primary"
                      disabled={disabled}
                      startIcon={
                        <DualToneIcon
                          name="camera-bold-duotone"
                          size={18}
                          color="currentColor"
                          softOpacity={0.55}
                        />
                      }
                      onClick={() => void mutate(() => api.generateShots(project.id, kind, [shotId]))}
                    >
                      Re-render from storyboard
                    </Button>
                  </Box>
                )}

                {!version && !busy && !locked && (
                  <Button
                    variant="contained"
                    color="primary"
                    disabled={disabled}
                    onClick={() => void mutate(() => api.generateShots(project.id, kind, [shotId]))}
                    sx={{ alignSelf: "flex-start" }}
                  >
                    {kind === "panels" ? "Draw this panel" : "Render this shot"}
                  </Button>
                )}

                {image && image.versions.length > 1 && (
                  <Box>
                    <Typography variant="overline" component="div" sx={{ mb: 0.75 }}>
                      Versions · {image.versions.length}
                    </Typography>
                    <Box sx={{ display: "flex", gap: 1, overflowX: "auto", pb: 0.5 }}>
                      {image.versions.map((v, i) => {
                        const isCurrent = i === image.current;
                        const label = v.origin === "fix" ? `Fix: ${v.note ?? ""}` : i === 0 ? "First draw" : "Redrawn from scratch";
                        return (
                          <Tooltip key={v.file} title={isCurrent ? `${label} (in use)` : `${label}. Click to use this version.`}>
                            <Box
                              component="button"
                              type="button"
                              disabled={disabled || isCurrent}
                              onClick={() => void run(() => api.setCurrent(project.id, kind, shotId, i))}
                              sx={{
                                position: "relative",
                                flex: "0 0 auto",
                                width: 112,
                                p: 0,
                                border: `2px solid ${isCurrent ? tokens.ink : "transparent"}`,
                                borderRadius: "10px",
                                overflow: "hidden",
                                bgcolor: tokens.placeholder,
                                cursor: disabled || isCurrent ? "default" : "pointer",
                                opacity: isCurrent ? 1 : 0.72,
                                transition: "opacity 200ms ease, border-color 200ms ease",
                                "&:hover": { opacity: 1 },
                              }}
                            >
                              <Box
                                component="img"
                                src={fileUrl(project.id, v.thumb)}
                                alt={`Version ${i + 1}`}
                                sx={{ display: "block", width: "100%", aspectRatio: "16 / 9", objectFit: "cover" }}
                              />
                              <Box
                                sx={{
                                  position: "absolute",
                                  left: 4,
                                  bottom: 4,
                                  px: 0.75,
                                  borderRadius: 999,
                                  fontSize: "0.65rem",
                                  fontWeight: 600,
                                  color: "#fff",
                                  bgcolor: v.review ? (v.review.verdict === "pass" ? tokens.pass : tokens.fail) : "rgba(15,23,42,0.7)",
                                }}
                              >
                                v{i + 1}
                              </Box>
                            </Box>
                          </Tooltip>
                        );
                      })}
                    </Box>
                  </Box>
                )}

                <Divider />

                <Box>
                  <Typography variant="overline" component="div" sx={{ mb: 0.5 }}>
                    The plan for this shot
                  </Typography>
                  <Fact label="What we see">{entry.shot.action}</Fact>
                  <Fact label="Dialogue">
                    {entry.shot.dialogue ? (
                      <>
                        <strong>{entry.shot.dialogue.speaker}</strong> “{entry.shot.dialogue.line}”
                        {entry.shot.dialogue.delivery && (
                          <Typography variant="caption" color="text.secondary" component="div">
                            {entry.shot.dialogue.delivery}
                          </Typography>
                        )}
                      </>
                    ) : (
                      "None"
                    )}
                  </Fact>
                  <Fact label="Emotion">{entry.shot.emotion}</Fact>
                  <Fact label="Framing">
                    {entry.shot.framing} · {entry.shot.camera}
                  </Fact>
                  <Fact label="Characters">{entry.shot.cast.join(", ") || "None"}</Fact>
                  <Fact label="Location">{entry.shot.location}</Fact>
                  <Fact label="Time of day">{entry.scene.timeOfDay}</Fact>
                  <Fact label="Length">{entry.shot.seconds} s</Fact>
                  <Fact label="Sound">{entry.shot.sound}</Fact>
                </Box>

                <Box>
                  <Typography variant="overline" component="div" sx={{ mb: 0.5 }}>
                    Characters & locations
                  </Typography>
                  <Typography variant="caption" color="text.secondary" component="div" sx={{ mb: 1 }}>
                    Click a sheet to magnify and inspect the locked look.
                  </Typography>
                  <Box sx={{ display: "flex", gap: 1.25, overflowX: "auto", pb: 0.5 }}>
                    {panel && (
                      <ReferenceThumb
                        src={fileUrl(project.id, panel.thumb)}
                        label="Approved panel"
                        kind="panel"
                        onClick={() =>
                          setLightbox({ src: fileUrl(project.id, panel.file), title: `${entry.shot.id} approved panel` })
                        }
                      />
                    )}
                    {shotReferences(project, entry.shot).map((ref) => {
                      const sheet = currentVersion(ref);
                      if (!sheet) return null;
                      const front = ref.kind === "character" ? ref.views?.find((v) => v.angle === 0) ?? ref.views?.[0] : null;
                      const thumb = front?.thumb ?? sheet.thumb;
                      const full = front?.file ?? sheet.file;
                      return (
                        <ReferenceThumb
                          key={ref.id}
                          src={fileUrl(project.id, thumb)}
                          label={ref.name}
                          kind={ref.kind}
                          onClick={() =>
                            setLightbox({ src: fileUrl(project.id, full), title: ref.name, caption: ref.look })
                          }
                        />
                      );
                    })}
                  </Box>
                </Box>
              </motion.div>
            </AnimatePresence>
          </Box>
        </Box>
      )}
      <Lightbox image={lightbox} onClose={() => setLightbox(null)} />
    </Drawer>
  );
}

function ReferenceThumb({
  src,
  label,
  kind,
  onClick,
}: {
  src: string;
  label: string;
  kind: "panel" | "character" | "group" | "location";
  onClick: () => void;
}) {
  return (
    <Box sx={{ flex: "0 0 auto", width: 140 }}>
      <Box sx={{ position: "relative" }}>
        <ImageCard src={src} alt={label} ratio={kind === "location" ? "16 / 9" : "3 / 4"} onClick={onClick} />
        <Box
          sx={{
            position: "absolute",
            top: 6,
            right: 6,
            width: 26,
            height: 26,
            borderRadius: "50%",
            display: "grid",
            placeItems: "center",
            bgcolor: "rgba(255,255,255,0.92)",
            border: `1px solid ${tokens.line}`,
            pointerEvents: "none",
          }}
        >
          <DualToneIcon name="magnifer-bold-duotone" size={14} color={tokens.ink} />
        </Box>
      </Box>
      <Typography variant="caption" color="text.secondary" noWrap component="div" sx={{ mt: 0.5, fontWeight: 600 }}>
        {label}
      </Typography>
      <Typography variant="caption" color="text.disabled" sx={{ textTransform: "capitalize" }}>
        {kind === "panel" ? "storyboard" : kind}
      </Typography>
    </Box>
  );
}
