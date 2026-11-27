import Box from "@mui/material/Box";
import CircularProgress from "@mui/material/CircularProgress";
import Typography from "@mui/material/Typography";
import { keyframes } from "@mui/material/styles";
import { AnimatePresence, motion } from "framer-motion";
import type { KeyboardEvent, ReactNode } from "react";
import { tokens } from "../theme";

const shimmer = keyframes`
  from { background-position: 180% 0; }
  to { background-position: -80% 0; }
`;

interface ImageCardProps {
  src?: string | null;
  alt: string;
  ratio?: string;
  busy?: string | null;
  empty?: string;
  fit?: "cover" | "contain";
  onClick?: () => void;
  children?: ReactNode;
}

/**
 * One image slot. Soft Minimal card slot with shimmer, crossfade, and hover lift.
 */
export function ImageCard({ src, alt, ratio = "16 / 9", busy, empty, fit = "cover", onClick, children }: ImageCardProps) {
  const clickable = Boolean(onClick);
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onClick?.();
    }
  };

  return (
    <Box
      onClick={onClick}
      onKeyDown={clickable ? onKeyDown : undefined}
      role={clickable ? "button" : undefined}
      tabIndex={clickable ? 0 : undefined}
      aria-label={clickable ? alt : undefined}
      sx={{
        position: "relative",
        aspectRatio: ratio,
        borderRadius: 2,
        overflow: "hidden",
        bgcolor: tokens.mistDeep,
        cursor: clickable ? "pointer" : "default",
        outlineOffset: 2,
        boxShadow: "inset 0 0 0 1px rgba(145, 158, 171, 0.12)",
        transition: "box-shadow 200ms ease, transform 200ms ease",
        "&:focus-visible": { outline: `2px solid ${tokens.accent}` },
        "& img": { transition: "transform 480ms cubic-bezier(0.25, 0.1, 0.25, 1)" },
        ...(clickable && {
          "&:hover": {
            boxShadow: tokens.shadowHover,
            transform: "translateY(-2px)",
          },
          "&:hover img": { transform: "scale(1.03)" },
        }),
      }}
    >
      {!src && busy && (
        <Box
          sx={{
            position: "absolute",
            inset: 0,
            background: `linear-gradient(105deg, ${tokens.mistDeep} 28%, #fff 48%, ${tokens.accentSoft} 55%, ${tokens.mistDeep} 72%)`,
            backgroundSize: "260% 100%",
            animation: `${shimmer} 1.7s linear infinite`,
          }}
        />
      )}

      {!src && (busy || empty) && (
        <Box sx={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", p: 2 }}>
          <Typography variant="caption" color="text.secondary" align="center" sx={{ fontWeight: 600 }}>
            {busy ?? empty}
          </Typography>
        </Box>
      )}

      <AnimatePresence initial={false}>
        {src && (
          <motion.img
            key={src}
            src={src}
            alt={alt}
            loading="lazy"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.45 }}
            style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: fit }}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {src && busy && (
          <motion.div
            key="busy"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            style={{
              position: "absolute",
              inset: 0,
              display: "grid",
              placeItems: "center",
              background: "rgba(249, 250, 251, 0.7)",
              backdropFilter: "blur(2px)",
            }}
          >
            <Box
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 1,
                px: 1.5,
                py: 0.75,
                borderRadius: 1,
                bgcolor: "background.paper",
                boxShadow: tokens.shadow,
              }}
            >
              <CircularProgress size={14} thickness={5} color="primary" />
              <Typography variant="caption" sx={{ fontWeight: 700 }}>
                {busy}
              </Typography>
            </Box>
          </motion.div>
        )}
      </AnimatePresence>

      {children}
    </Box>
  );
}
