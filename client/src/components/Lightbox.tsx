import Box from "@mui/material/Box";
import Dialog from "@mui/material/Dialog";
import IconButton from "@mui/material/IconButton";
import Typography from "@mui/material/Typography";
import { useEffect, useState } from "react";
import { DualToneIcon } from "../icons/DualToneIcon";

export interface LightboxImage {
  src: string;
  title: string;
  caption?: string;
}

/** A full-size look at one image, with zoom controls. */
export function Lightbox({ image, onClose }: { image: LightboxImage | null; onClose: () => void }) {
  const [scale, setScale] = useState(1);

  useEffect(() => {
    setScale(1);
  }, [image?.src]);

  useEffect(() => {
    if (!image) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "+" || event.key === "=") setScale((s) => Math.min(4, Number((s + 0.25).toFixed(2))));
      if (event.key === "-" || event.key === "_") setScale((s) => Math.max(0.5, Number((s - 0.25).toFixed(2))));
      if (event.key === "0") setScale(1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [image]);

  const zoomBy = (delta: number) => {
    setScale((s) => Math.min(4, Math.max(0.5, Number((s + delta).toFixed(2)))));
  };

  return (
    <Dialog
      open={image !== null}
      onClose={onClose}
      maxWidth={false}
      PaperProps={{ sx: { bgcolor: "transparent", boxShadow: "none", m: 2, overflow: "visible" } }}
      slotProps={{ backdrop: { sx: { bgcolor: "rgba(22, 28, 36, 0.84)" } } }}
    >
      {image && (
        <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 1.5 }}>
          <Box
            sx={{
              maxWidth: "94vw",
              maxHeight: "78vh",
              overflow: "auto",
              borderRadius: 1.5,
              bgcolor: "rgba(0,0,0,0.25)",
            }}
            onWheel={(event) => {
              if (!(event.metaKey || event.ctrlKey)) return;
              event.preventDefault();
              zoomBy(event.deltaY < 0 ? 0.15 : -0.15);
            }}
          >
            <Box
              component="img"
              src={image.src}
              alt={image.title}
              sx={{
                display: "block",
                maxWidth: "94vw",
                maxHeight: "78vh",
                borderRadius: 1,
                transform: `scale(${scale})`,
                transformOrigin: "center center",
                transition: "transform 120ms ease",
              }}
            />
          </Box>

          <Box sx={{ textAlign: "center", color: "#fff", maxWidth: 760 }}>
            <Typography variant="subtitle2">{image.title}</Typography>
            {image.caption && (
              <Typography variant="body2" sx={{ opacity: 0.78 }}>
                {image.caption}
              </Typography>
            )}
          </Box>

          <Box
            sx={{
              display: "inline-flex",
              alignItems: "center",
              gap: 0.5,
              px: 1,
              py: 0.5,
              borderRadius: 999,
              bgcolor: "rgba(255,255,255,0.12)",
              border: "1px solid rgba(255,255,255,0.16)",
            }}
          >
            <IconButton size="small" aria-label="Zoom out" onClick={() => zoomBy(-0.25)} sx={{ color: "#fff" }}>
              <DualToneIcon name="magnifer-zoom-out-bold-duotone" size={18} color="#fff" softOpacity={0.45} />
            </IconButton>
            <Typography variant="caption" sx={{ color: "#fff", minWidth: 44, textAlign: "center", fontWeight: 700 }}>
              {Math.round(scale * 100)}%
            </Typography>
            <IconButton size="small" aria-label="Zoom in" onClick={() => zoomBy(0.25)} sx={{ color: "#fff" }}>
              <DualToneIcon name="magnifer-zoom-in-bold-duotone" size={18} color="#fff" softOpacity={0.45} />
            </IconButton>
            <IconButton size="small" aria-label="Reset zoom" onClick={() => setScale(1)} sx={{ color: "#fff" }}>
              <DualToneIcon name="restart-bold-duotone" size={18} color="#fff" softOpacity={0.45} />
            </IconButton>
          </Box>

          <IconButton
            onClick={onClose}
            aria-label="Close"
            sx={{ position: "fixed", top: 16, right: 16, color: "#fff", bgcolor: "rgba(255,255,255,0.12)" }}
          >
            <DualToneIcon name="close-circle-bold-duotone" size={22} color="#fff" softOpacity={0.45} hover />
          </IconButton>
        </Box>
      )}
    </Dialog>
  );
}
