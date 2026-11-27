import Box from "@mui/material/Box";
import FormControl from "@mui/material/FormControl";
import IconButton from "@mui/material/IconButton";
import MenuItem from "@mui/material/MenuItem";
import Paper from "@mui/material/Paper";
import Select from "@mui/material/Select";
import Slider from "@mui/material/Slider";
import Typography from "@mui/material/Typography";
import { useEffect, useMemo, useRef, useState } from "react";
import { fileUrl, type Project, type ShotImageKind } from "../api";
import { currentVersion, shotList } from "../derive";
import { DualToneIcon } from "../icons/DualToneIcon";
import { tokens } from "../theme";

const SPEEDS = [0.5, 1, 2, 4] as const;
type ReelSpeed = (typeof SPEEDS)[number];

interface ReelFrame {
  shotId: string;
  sceneTitle: string;
  action: string;
  seconds: number;
  /** Start time on the continuous timeline (seconds). */
  start: number;
  src: string;
  thumb: string;
}

function frameAt(frames: ReelFrame[], time: number): number {
  if (!frames.length) return 0;
  for (let i = frames.length - 1; i >= 0; i--) {
    if (time >= frames[i].start) return i;
  }
  return 0;
}

/**
 * Plays panels or final renders in story order. The scrubber advances linearly through
 * the full timeline; the visible shot updates as time crosses each segment.
 */
export function ShotReelPlayer({
  project,
  kind = "renders",
  compact = false,
}: {
  project: Project;
  kind?: ShotImageKind;
  /** Smaller card for side panels (e.g. storyboard). */
  compact?: boolean;
}) {
  const frames = useMemo(() => {
    const list: ReelFrame[] = [];
    let cursor = 0;
    for (const { shot, scene } of shotList(project)) {
      const version = currentVersion(project[kind][shot.id]);
      if (!version) continue;
      // Holds are half wall-clock of shot.seconds so labeled 1x matches the old 2x pace.
      const seconds = Math.max(0.4, Math.min(shot.seconds || 2, 4) * 0.5);
      list.push({
        shotId: shot.id,
        sceneTitle: scene.title,
        action: shot.action,
        seconds,
        start: cursor,
        src: fileUrl(project.id, version.file),
        thumb: fileUrl(project.id, version.thumb),
      });
      cursor += seconds;
    }
    return list;
  }, [project, kind]);

  const total = useMemo(() => frames.reduce((sum, f) => sum + f.seconds, 0), [frames]);
  const frameKey = frames.map((f) => f.src).join("|");

  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<ReelSpeed>(4);
  const timeRef = useRef(0);
  const speedRef = useRef(speed);
  const totalRef = useRef(total);

  useEffect(() => {
    timeRef.current = time;
  }, [time]);

  useEffect(() => {
    speedRef.current = speed;
  }, [speed]);

  useEffect(() => {
    totalRef.current = total;
  }, [total]);

  useEffect(() => {
    setTime(0);
    timeRef.current = 0;
    setPlaying(false);
  }, [frameKey]);

  useEffect(() => {
    if (!playing || total <= 0) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = ((now - last) / 1000) * speedRef.current;
      last = now;
      let next = timeRef.current + dt;
      if (next >= totalRef.current) {
        next = 0;
        timeRef.current = 0;
        setTime(0);
        setPlaying(false);
        return;
      }
      timeRef.current = next;
      setTime(next);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, total]);

  if (!frames.length) {
    return (
      <Paper
        elevation={0}
        sx={{
          height: compact ? "auto" : "100%",
          minHeight: compact ? 160 : 280,
          maxWidth: compact ? { xs: "100%", sm: 320 } : undefined,
          borderRadius: compact ? 2 : 3,
          border: `1px dashed ${tokens.lineStrong}`,
          bgcolor: "rgba(255,255,255,0.65)",
          display: "grid",
          placeItems: "center",
          p: compact ? 1.5 : 3,
          textAlign: "center",
        }}
      >
        <Box>
          <DualToneIcon name="play-circle-bold-duotone" size={compact ? 28 : 36} color={tokens.inkSoft} />
          <Typography variant={compact ? "caption" : "subtitle2"} sx={{ mt: 1, display: "block", fontWeight: 700 }}>
            {kind === "panels" ? "No panels to play yet" : "No final shots to play yet"}
          </Typography>
          {!compact && (
            <Typography variant="caption" color="text.secondary">
              {kind === "panels"
                ? "Draw storyboard panels first — this reel plays those drafts in order."
                : "Finish Render first — this reel uses the polished frames, not the storyboard panels."}
            </Typography>
          )}
        </Box>
      </Paper>
    );
  }

  const index = frameAt(frames, time);
  const frame = frames[index];
  const fadeMs = speed >= 4 ? 20 : speed >= 2 ? 40 : speed >= 1 ? 90 : 180;

  return (
    <Paper
      elevation={0}
      sx={{
        height: compact ? "auto" : "100%",
        maxWidth: compact ? { xs: "100%", sm: 320 } : undefined,
        width: compact ? "100%" : undefined,
        borderRadius: compact ? 2 : 3,
        overflow: "hidden",
        border: `1px solid ${tokens.line}`,
        bgcolor: "background.paper",
        boxShadow: tokens.shadowCard,
        display: "flex",
        flexDirection: "column",
      }}
    >
      <Box
        sx={{
          px: compact ? 1.25 : 1.75,
          py: compact ? 0.75 : 1.25,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 1,
          borderBottom: `1px solid ${tokens.line}`,
          bgcolor: "rgba(247,249,248,0.9)",
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography
            variant="overline"
            component="div"
            sx={{
              color: "primary.dark",
              fontWeight: 800,
              letterSpacing: "0.08em",
              fontSize: compact ? "0.65rem" : undefined,
              lineHeight: compact ? 1.2 : undefined,
            }}
          >
            Film reel
          </Typography>
          {!compact && (
            <Typography variant="caption" color="text.secondary" noWrap component="div">
              {kind === "panels" ? "Play every storyboard panel in order" : "Play every final shot in order"}
            </Typography>
          )}
        </Box>
        <Typography variant="caption" sx={{ fontWeight: 700, color: "text.secondary", flexShrink: 0 }}>
          {index + 1} / {frames.length}
        </Typography>
      </Box>

      <Box
        sx={{
          position: "relative",
          aspectRatio: "16 / 9",
          bgcolor: tokens.mistDeep,
          overflow: "hidden",
        }}
      >
        {frames.map((f, i) => (
          <Box
            key={f.src}
            component="img"
            src={f.thumb}
            alt=""
            aria-hidden
            sx={{
              position: "absolute",
              inset: 0,
              width: "100%",
              height: "100%",
              objectFit: "cover",
              opacity: i === index ? 1 : 0,
              transition: `opacity ${fadeMs}ms linear`,
            }}
          />
        ))}

        <Box
          sx={{
            position: "absolute",
            left: compact ? 6 : 10,
            top: compact ? 6 : 10,
            zIndex: 1,
            px: compact ? 0.7 : 1,
            py: 0.25,
            borderRadius: 1,
            bgcolor: "rgba(33, 43, 54, 0.78)",
            color: "#fff",
            typography: "caption",
            fontWeight: 700,
            fontSize: compact ? "0.65rem" : undefined,
            backdropFilter: "blur(6px)",
          }}
        >
          {frame.shotId}
        </Box>
      </Box>

      <Box sx={{ px: compact ? 1.25 : 1.75, pt: compact ? 0.85 : 1.25, pb: compact ? 1 : 1.5 }}>
        <Typography
          variant={compact ? "caption" : "subtitle2"}
          noWrap
          component="div"
          sx={{ fontWeight: 750 }}
        >
          {frame.sceneTitle}
        </Typography>
        {!compact && (
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{
              display: "-webkit-box",
              WebkitLineClamp: 2,
              WebkitBoxOrient: "vertical",
              overflow: "hidden",
              minHeight: "2.4em",
            }}
          >
            {frame.action}
          </Typography>
        )}

        <Box sx={{ display: "flex", alignItems: "center", gap: compact ? 0.5 : 1, mt: compact ? 0.75 : 1.25 }}>
          <IconButton
            size={compact ? "small" : "medium"}
            aria-label={playing ? "Pause reel" : "Play all shots"}
            onClick={() => setPlaying((p) => !p)}
            sx={{
              bgcolor: tokens.accentWash,
              "&:hover": { bgcolor: "rgba(0, 167, 111, 0.16)" },
            }}
          >
            <DualToneIcon
              name={playing ? "pause-circle-bold-duotone" : "play-circle-bold-duotone"}
              size={compact ? 20 : 26}
              color={tokens.accent}
              softOpacity={0.5}
            />
          </IconButton>
          <Slider
            size="small"
            min={0}
            max={total}
            step={0.01}
            value={Math.min(time, total)}
            onChange={(_, value) => {
              setPlaying(false);
              const next = value as number;
              timeRef.current = next;
              setTime(next);
            }}
            sx={{
              color: tokens.accent,
              flex: 1,
              py: compact ? 0.5 : undefined,
              "& .MuiSlider-thumb": { width: compact ? 11 : 14, height: compact ? 11 : 14, transition: "none" },
              "& .MuiSlider-track": { transition: "none" },
            }}
          />
          <FormControl size="small" sx={{ minWidth: compact ? 58 : 72 }}>
            <Select
              value={speed}
              onChange={(event) => setSpeed(event.target.value as ReelSpeed)}
              aria-label="Playback speed"
              sx={{
                fontWeight: 700,
                fontSize: compact ? "0.72rem" : "0.8rem",
                borderRadius: 1.5,
                "& .MuiSelect-select": { py: compact ? 0.45 : 0.75, pr: 3.5 },
              }}
            >
              {SPEEDS.map((rate) => (
                <MenuItem key={rate} value={rate} sx={{ fontWeight: 650 }}>
                  {rate}x
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </Box>
      </Box>
    </Paper>
  );
}
