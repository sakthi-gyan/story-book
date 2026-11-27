import Box from "@mui/material/Box";
import IconButton from "@mui/material/IconButton";
import Slider from "@mui/material/Slider";
import Typography from "@mui/material/Typography";
import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import type { TurntableView } from "../api";
import { DualToneIcon } from "../icons/DualToneIcon";
import { tokens } from "../theme";

interface TurntableViewerProps {
  views: TurntableView[];
  /** Full-size URL for a view. */
  srcFor: (view: TurntableView) => string;
  /** Optional thumb URL; falls back to srcFor. */
  thumbFor?: (view: TurntableView) => string;
  alt: string;
  busy?: string | null;
  empty?: string;
  onOpen?: (view: TurntableView) => void;
  /** Stage height. Prefer a tall portrait stage so turntable slices read clearly. */
  height?: number | string;
}

/**
 * Drag / scrub a character through its yaw frames — a lightweight 360° turntable.
 * Narrow extracted panels sit on a soft studio bay so the card does not look empty.
 */
export function TurntableViewer({
  views,
  srcFor,
  thumbFor,
  alt,
  busy,
  empty = "No model yet",
  onOpen,
  height = 320,
}: TurntableViewerProps) {
  const sorted = useMemo(() => {
    const frames = [...views].sort((a, b) => a.angle - b.angle);
    if (frames.length > 1 && frames[0].angle === 0 && !frames.some((v) => v.angle >= 360)) {
      frames.push({ ...frames[0], angle: 360 });
    }
    return frames;
  }, [views]);
  const key = sorted.map((v) => `${v.angle}:${v.file}`).join("|");
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const drag = useRef<{ x: number; start: number } | null>(null);

  useEffect(() => {
    setIndex(0);
    setPlaying(false);
  }, [key]);

  useEffect(() => {
    if (!playing || sorted.length < 2) return;
    const id = window.setInterval(() => setIndex((i) => (i + 1) % sorted.length), 120);
    return () => window.clearInterval(id);
  }, [playing, sorted.length]);

  if (!sorted.length) {
    return (
      <Box
        sx={{
          height,
          borderRadius: 2.5,
          background: `radial-gradient(ellipse 70% 60% at 50% 40%, #E7EEF0 0%, ${tokens.mistDeep} 70%)`,
          display: "grid",
          placeItems: "center",
          color: "text.secondary",
        }}
      >
        <Typography variant="caption" sx={{ fontWeight: 600 }}>
          {busy ?? empty}
        </Typography>
      </Box>
    );
  }

  const view = sorted[Math.min(index, sorted.length - 1)];
  const preview = (v: TurntableView) => (thumbFor ? thumbFor(v) : srcFor(v));

  const onPointerDown = (event: ReactPointerEvent) => {
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX, start: index };
    setPlaying(false);
  };

  const onPointerMove = (event: ReactPointerEvent) => {
    if (!drag.current || sorted.length < 2) return;
    const delta = event.clientX - drag.current.x;
    const steps = Math.round(delta / 18);
    const next = (drag.current.start - steps + sorted.length * 20) % sorted.length;
    setIndex(next);
  };

  const onPointerUp = () => {
    drag.current = null;
  };

  return (
    <Box
      sx={{
        position: "relative",
        height,
        borderRadius: 2.5,
        overflow: "hidden",
        userSelect: "none",
        touchAction: "none",
        cursor: sorted.length > 1 ? "ew-resize" : onOpen ? "pointer" : "default",
        background: `
          radial-gradient(ellipse 42% 58% at 50% 42%, rgba(255,255,255,0.72) 0%, transparent 72%),
          radial-gradient(ellipse 90% 80% at 50% 100%, rgba(0, 167, 111, 0.08) 0%, transparent 55%),
          linear-gradient(180deg, #DDE6E9 0%, #C9D5DA 48%, #B7C6CC 100%)
        `,
        boxShadow: "inset 0 0 0 1px rgba(145, 158, 171, 0.14)",
        "&::before": {
          content: '""',
          position: "absolute",
          inset: 0,
          background: "radial-gradient(ellipse 55% 40% at 50% 100%, rgba(33,43,54,0.12), transparent 70%)",
          pointerEvents: "none",
          zIndex: 1,
        },
      }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onDoubleClick={() => onOpen?.(view)}
      role={onOpen ? "button" : undefined}
      aria-label={`${alt} · ${view.angle}° · drag to rotate`}
    >
      {/* Soft blurred fill so narrow turntable slices do not leave empty gutters */}
      {sorted.map((v, i) => (
        <Box
          key={`bg-${v.angle}-${v.file}`}
          component="img"
          src={preview(v)}
          alt=""
          aria-hidden
          sx={{
            position: "absolute",
            inset: "-12%",
            width: "124%",
            height: "124%",
            objectFit: "cover",
            filter: "blur(28px) saturate(1.05)",
            opacity: i === index ? 0.5 : 0,
            transform: "scale(1.08)",
            transition: "opacity 120ms ease",
            pointerEvents: "none",
          }}
        />
      ))}

      {sorted.map((v, i) => (
        <Box
          key={`${v.angle}-${v.file}`}
          component="img"
          src={preview(v)}
          alt=""
          aria-hidden
          sx={{
            position: "absolute",
            left: "50%",
            top: 10,
            bottom: 52,
            height: "auto",
            width: "auto",
            maxWidth: "58%",
            maxHeight: "calc(100% - 62px)",
            objectFit: "contain",
            transform: "translateX(-50%)",
            opacity: i === index ? 1 : 0,
            transition: "opacity 70ms linear",
            pointerEvents: "none",
            zIndex: 2,
            filter: i === index ? "drop-shadow(0 14px 24px rgba(33, 43, 54, 0.22))" : undefined,
          }}
        />
      ))}

      <Box
        sx={{
          position: "absolute",
          top: 12,
          right: 12,
          zIndex: 3,
          display: "inline-flex",
          alignItems: "center",
          gap: 0.55,
          px: 1.1,
          py: 0.4,
          borderRadius: 999,
          bgcolor: "rgba(33, 43, 54, 0.78)",
          color: "#fff",
          typography: "caption",
          fontWeight: 700,
          letterSpacing: "0.04em",
          backdropFilter: "blur(8px)",
          boxShadow: "0 8px 18px -12px rgba(15, 23, 42, 0.55)",
        }}
      >
        <DualToneIcon name="restart-bold-duotone" size={14} color="#fff" softOpacity={0.45} animate={playing ? "spin" : "none"} />
        {view.angle}°
      </Box>

      {sorted.length > 1 && (
        <Box
          sx={{
            position: "absolute",
            left: 10,
            right: 10,
            bottom: 10,
            zIndex: 3,
            display: "flex",
            alignItems: "center",
            gap: 0.75,
            px: 1,
            py: 0.55,
            borderRadius: 999,
            bgcolor: "rgba(255,255,255,0.9)",
            backdropFilter: "blur(10px)",
            boxShadow: "0 10px 24px -16px rgba(15, 23, 42, 0.45)",
            border: "1px solid rgba(255,255,255,0.7)",
          }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <IconButton size="small" aria-label={playing ? "Pause rotation" : "Auto-rotate"} onClick={() => setPlaying((p) => !p)}>
            <DualToneIcon
              name={playing ? "pause-circle-bold-duotone" : "play-circle-bold-duotone"}
              size={20}
              color={tokens.accent}
            />
          </IconButton>
          <Slider
            size="small"
            min={0}
            max={sorted.length - 1}
            step={1}
            value={index}
            onChange={(_, value) => {
              setPlaying(false);
              setIndex(value as number);
            }}
            sx={{
              color: tokens.accent,
              mx: 0.5,
              "& .MuiSlider-thumb": {
                width: 14,
                height: 14,
                boxShadow: "0 2px 8px rgba(0,167,111,0.35)",
              },
              "& .MuiSlider-rail": { opacity: 0.35 },
            }}
          />
          <Typography
            variant="caption"
            sx={{
              minWidth: 40,
              textAlign: "center",
              fontWeight: 700,
              color: "text.secondary",
              pr: 0.5,
            }}
          >
            Drag
          </Typography>
        </Box>
      )}
    </Box>
  );
}
