import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import IconButton from "@mui/material/IconButton";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import useMediaQuery from "@mui/material/useMediaQuery";
import { useTheme } from "@mui/material/styles";
import { useEffect, useRef, useState } from "react";
import { api, fileUrl, type Project, type Reference } from "../api";
import { currentVersion } from "../derive";
import { useRun } from "../hooks";
import { DualToneIcon } from "../icons/DualToneIcon";
import { tokens } from "../theme";
import { ImageCard } from "./ImageCard";
import { Lightbox, type LightboxImage } from "./Lightbox";
import { TurntableViewer } from "./TurntableViewer";

interface ReferenceDetailDialogProps {
  project: Project;
  reference: Reference | null;
  locked: boolean;
  onClose: () => void;
}

/**
 * Open one character / location in place: full locked look, traits, preview, and a local
 * note + redraw so the user never has to scroll back to the top strip.
 */
export function ReferenceDetailDialog({ project, reference: ref, locked, onClose }: ReferenceDetailDialogProps) {
  const { run, pending } = useRun();
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down("sm"));
  const input = useRef<HTMLInputElement>(null);
  const [note, setNote] = useState("");
  const [lightbox, setLightbox] = useState<LightboxImage | null>(null);

  useEffect(() => {
    setNote("");
  }, [ref?.id]);

  if (!ref) return null;

  const version = currentVersion(ref);
  const busy = ref.status === "generating";
  const disabled = locked || busy || pending;
  const views = ref.views ?? [];
  const isTurntable = ref.kind === "character" && views.length > 1;
  const busyLabel = busy || pending ? (version ? "Updating…" : "Drawing…") : null;
  const used2dFallback = Boolean(version?.note?.includes("2D fallback"));

  const redraw = () => {
    void run(() => api.generateReferences(project.id, [ref.id], note.trim() || undefined)).then((ok) => {
      if (ok) setNote("");
    });
  };

  return (
    <>
      <Dialog open onClose={onClose} maxWidth="md" fullWidth scroll="paper" fullScreen={fullScreen}>
        <DialogTitle sx={{ display: "flex", alignItems: "flex-start", gap: 1, pr: 1 }}>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography variant="overline" color="text.secondary" component="div">
              {ref.kind}
              {ref.role ? ` · ${ref.role}` : ""}
            </Typography>
            <Typography variant="h5" component="span" sx={{ textTransform: ref.kind === "group" ? "capitalize" : "none" }}>
              {ref.name}
            </Typography>
          </Box>
          <IconButton onClick={onClose} aria-label="Close" sx={{ mt: -0.5 }}>
            <DualToneIcon name="close-circle-bold-duotone" size={22} color={tokens.inkSoft} hover />
          </IconButton>
        </DialogTitle>

        <DialogContent dividers sx={{ bgcolor: tokens.mistDeep }}>
          <Box
            sx={{
              display: "grid",
              gap: 2.5,
              gridTemplateColumns: { xs: "1fr", md: "1.05fr 0.95fr" },
              alignItems: "start",
            }}
          >
            <Box>
              {isTurntable ? (
                <TurntableViewer
                  views={views}
                  alt={`${ref.name} 3D model`}
                  busy={busyLabel}
                  empty="No model yet"
                  height={340}
                  srcFor={(view) => fileUrl(project.id, view.file)}
                  thumbFor={(view) => fileUrl(project.id, view.thumb)}
                  onOpen={(view) =>
                    setLightbox({
                      src: fileUrl(project.id, view.file),
                      title: `${ref.name} · ${view.angle}°`,
                      caption: ref.look,
                    })
                  }
                />
              ) : (
                <ImageCard
                  src={version ? fileUrl(project.id, version.thumb) : null}
                  alt={`Reference for ${ref.name}`}
                  ratio={ref.kind === "location" ? "16 / 9" : "3 / 2"}
                  busy={busyLabel}
                  empty="No sheet yet"
                  onClick={
                    version
                      ? () => setLightbox({ src: fileUrl(project.id, version.file), title: ref.name, caption: ref.look })
                      : undefined
                  }
                />
              )}
              <Box sx={{ display: "flex", gap: 0.75, flexWrap: "wrap", mt: 1.25, alignItems: "center" }}>
                {isTurntable && <Chip size="small" color="primary" variant="outlined" label="360° model" />}
                {ref.kind === "character" && version && !isTurntable && (
                  <Chip size="small" variant="outlined" label={used2dFallback ? "2D fallback" : "2D sheet"} />
                )}
                {version?.origin === "uploaded" && <Chip size="small" color="primary" variant="outlined" label="Your art" />}
                {version?.note && <Chip size="small" variant="outlined" label={`Last note: ${version.note.slice(0, 48)}`} />}
                {version && (
                  <Button
                    size="small"
                    color="inherit"
                    startIcon={<DualToneIcon name="magnifer-bold-duotone" size={16} color="currentColor" />}
                    onClick={() => {
                      if (isTurntable) {
                        const front = views.find((v) => v.angle === 0) ?? views[0];
                        setLightbox({
                          src: fileUrl(project.id, front.file),
                          title: `${ref.name} · ${front.angle}°`,
                          caption: ref.look,
                        });
                      } else {
                        setLightbox({ src: fileUrl(project.id, version.file), title: ref.name, caption: ref.look });
                      }
                    }}
                    sx={{ textTransform: "none" }}
                  >
                    Magnify
                  </Button>
                )}
              </Box>
              {isTurntable && (
                <Typography variant="caption" color="text.secondary" sx={{ mt: 0.75, display: "block" }}>
                  Double-click the model to magnify the current angle.
                </Typography>
              )}
            </Box>

            <Box sx={{ display: "flex", flexDirection: "column", gap: 1.75 }}>
              {ref.flag && <Alert severity="warning">{ref.flag}</Alert>}
              {ref.error && <Alert severity="error">{ref.error}</Alert>}
              {locked && (
                <Alert severity="info" color="warning">
                  References are approved. Reopen them to redraw this sheet.
                </Alert>
              )}

              <Box>
                <Typography variant="overline" component="div">
                  From the plan
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {ref.description || "—"}
                </Typography>
              </Box>

              <Box>
                <Typography variant="overline" component="div">
                  Locked look
                </Typography>
                <Typography variant="body2">{ref.look}</Typography>
              </Box>

              {ref.traits.length > 0 && (
                <Box>
                  <Typography variant="overline" component="div" sx={{ mb: 0.75 }}>
                    Checkable traits
                  </Typography>
                  <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.5 }}>
                    {ref.traits.map((trait) => (
                      <Chip key={trait} label={trait} size="small" variant="outlined" />
                    ))}
                  </Box>
                </Box>
              )}

              {!locked && (
                <Box
                  sx={{
                    p: 1.75,
                    borderRadius: 2,
                    border: `1px solid ${tokens.line}`,
                    bgcolor: "rgba(255,255,255,0.85)",
                    display: "flex",
                    flexDirection: "column",
                    gap: 1.25,
                  }}
                >
                  <Typography variant="subtitle2">Update this {ref.kind} only</Typography>
                  <Typography variant="caption" color="text.secondary">
                    {ref.kind === "character"
                      ? "Tries 3D first; draws a 2D sheet only if that fails. Nothing else is redrawn."
                      : "Direction stays on this item. Nothing else is redrawn."}
                  </Typography>

                  <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", gap: 1.25 }}>
                    <TextField
                      fullWidth
                      multiline
                      minRows={2}
                      size="small"
                      label="Creator direction (optional)"
                      placeholder={
                        ref.kind === "location"
                          ? "e.g. warmer dusk light, taller landmark tree…"
                          : "e.g. longer tunic, cooler palette…"
                      }
                      value={note}
                      disabled={disabled}
                      onChange={(event) => setNote(event.target.value)}
                      sx={{ flex: "1 1 220px", minWidth: 0 }}
                    />
                    <Button
                      variant="contained"
                      color="primary"
                      disabled={disabled}
                      startIcon={
                        <DualToneIcon
                          name={version ? "refresh-bold-duotone" : "magic-stick-3-bold-duotone"}
                          size={18}
                          color="currentColor"
                          softOpacity={0.55}
                          animate={busy ? "spin" : "none"}
                        />
                      }
                      onClick={redraw}
                      sx={{ flex: "0 0 auto" }}
                    >
                      {version ? "Redraw with notes" : "Draw with notes"}
                    </Button>
                  </Box>
                  <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
                    <Button
                      color="inherit"
                      disabled={disabled}
                      startIcon={<DualToneIcon name="upload-minimalistic-bold-duotone" size={16} color="currentColor" />}
                      onClick={() => input.current?.click()}
                    >
                      Use my art
                    </Button>
                    <input
                      ref={input}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      hidden
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        event.target.value = "";
                        if (file) void run(() => api.uploadArt(project.id, ref.id, file));
                      }}
                    />
                  </Box>
                </Box>
              )}
            </Box>
          </Box>
        </DialogContent>

        <DialogActions sx={{ px: 3, py: 1.5 }}>
          <Button color="inherit" onClick={onClose}>
            Close
          </Button>
        </DialogActions>
      </Dialog>

      <Lightbox image={lightbox} onClose={() => setLightbox(null)} />
    </>
  );
}
