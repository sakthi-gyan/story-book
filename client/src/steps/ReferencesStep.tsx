import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import Chip from "@mui/material/Chip";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import { useEffect, useState } from "react";
import { api, fileUrl, type Project, type Reference } from "../api";
import { DirectionPanel } from "../components/DirectionPanel";
import { ImageCard } from "../components/ImageCard";
import { Lightbox, type LightboxImage } from "../components/Lightbox";
import { MotionBox, rise, stagger } from "../components/Motion";
import { ReferenceDetailDialog } from "../components/ReferenceDetailDialog";
import { GateControl, StepHeader } from "../components/StepHeader";
import { TurntableViewer } from "../components/TurntableViewer";
import { currentVersion, plural, referenceStats } from "../derive";
import { useRun } from "../hooks";
import { DualToneIcon } from "../icons/DualToneIcon";
import { tokens } from "../theme";

interface ReferenceCardProps {
  project: Project;
  reference: Reference;
  locked: boolean;
  selected: boolean;
  onToggle: (id: string) => void;
  onOpenDetail: (reference: Reference) => void;
  onMagnify: (image: LightboxImage) => void;
}

function ReferenceCard({ project, reference: ref, locked, selected, onToggle, onOpenDetail, onMagnify }: ReferenceCardProps) {
  const { run, pending } = useRun();
  const version = currentVersion(ref);
  const busy = ref.status === "generating";
  const disabled = locked || busy || pending;
  const views = ref.views ?? [];
  const isTurntable = ref.kind === "character" && views.length > 1;
  const busyLabel = busy || pending ? (version ? "Updating…" : "Drawing…") : null;
  const used2dFallback = Boolean(version?.note?.includes("2D fallback"));

  const magnify = () => {
    if (!version) return;
    if (isTurntable) {
      const front = views.find((v) => v.angle === 0) ?? views[0];
      onMagnify({
        src: fileUrl(project.id, front.file),
        title: `${ref.name} · ${front.angle}°`,
        caption: ref.look,
      });
      return;
    }
    onMagnify({ src: fileUrl(project.id, version.file), title: ref.name, caption: ref.look });
  };

  return (
    <Paper
      elevation={0}
      sx={{
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        borderRadius: 3,
        bgcolor: "rgba(255,255,255,0.92)",
        border: `1px solid ${selected ? tokens.accent : tokens.line}`,
        boxShadow: selected ? `0 0 0 1px ${tokens.accent}, ${tokens.shadowLift}` : tokens.shadowCard,
        transition: "transform 200ms ease, box-shadow 200ms ease, border-color 160ms ease",
        "&:hover": {
          transform: "translateY(-4px)",
          boxShadow: tokens.shadowHover,
        },
      }}
    >
      <Box sx={{ position: "relative" }}>
        {isTurntable ? (
          <TurntableViewer
            views={views}
            alt={`${ref.name} 3D model`}
            busy={busyLabel}
            empty="No model yet"
            height={340}
            srcFor={(view) => fileUrl(project.id, view.file)}
            thumbFor={(view) => fileUrl(project.id, view.thumb)}
          />
        ) : (
          <Box sx={{ p: 1.25, pb: 0 }}>
            <ImageCard
              src={version ? fileUrl(project.id, version.thumb) : null}
              alt={`Reference sheet for ${ref.name}`}
              ratio={ref.kind === "location" ? "16 / 9" : "3 / 4"}
              busy={busyLabel}
              empty="No sheet yet"
            />
          </Box>
        )}

        <Box
          sx={{
            position: "absolute",
            top: 10,
            left: 10,
            zIndex: 4,
            display: "flex",
            alignItems: "center",
            gap: 0.75,
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              px: 0.75,
              py: 0.25,
              borderRadius: 999,
              bgcolor: "rgba(255,255,255,0.9)",
              backdropFilter: "blur(8px)",
              border: `1px solid ${tokens.line}`,
            }}
          >
            <Checkbox
              size="small"
              checked={selected}
              disabled={locked || busy}
              onChange={() => onToggle(ref.id)}
              sx={{ p: 0.4 }}
            />
          </Box>
          {version && (
            <Button
              size="small"
              onClick={magnify}
              startIcon={<DualToneIcon name="magnifer-bold-duotone" size={14} color="currentColor" />}
              sx={{
                minWidth: 0,
                px: 1.1,
                py: 0.35,
                borderRadius: 999,
                textTransform: "none",
                fontWeight: 700,
                bgcolor: "rgba(255,255,255,0.92)",
                border: `1px solid ${tokens.line}`,
                color: "text.primary",
                backdropFilter: "blur(8px)",
                "&:hover": { bgcolor: "#fff" },
                "& .MuiButton-startIcon": { mr: 0.5 },
              }}
            >
              Magnify
            </Button>
          )}
          <Button
            size="small"
            onClick={() => onOpenDetail(ref)}
            sx={{
              minWidth: 0,
              px: 1.25,
              py: 0.35,
              borderRadius: 999,
              textTransform: "none",
              fontWeight: 700,
              bgcolor: "rgba(255,255,255,0.92)",
              border: `1px solid ${tokens.line}`,
              color: "text.primary",
              backdropFilter: "blur(8px)",
              "&:hover": { bgcolor: "#fff" },
            }}
          >
            Open
          </Button>
        </Box>
      </Box>

      <Box sx={{ p: 2, pt: 1.75, display: "flex", flexDirection: "column", gap: 1.1, flex: 1 }}>
        <Box sx={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 1 }}>
          <Box sx={{ minWidth: 0 }}>
            <Typography
              variant="h6"
              component="h3"
              sx={{
                textTransform: ref.kind === "group" ? "capitalize" : "none",
                fontFamily: '"Barlow", "Public Sans Variable", sans-serif',
                fontWeight: 800,
                letterSpacing: "-0.02em",
                lineHeight: 1.15,
              }}
            >
              {ref.name}
            </Typography>
            {ref.role && (
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                {ref.role}
              </Typography>
            )}
          </Box>
          <Box sx={{ display: "flex", gap: 0.5, flexWrap: "wrap", justifyContent: "flex-end" }}>
            {ref.kind === "character" && version && !isTurntable && (
              <Chip size="small" variant="outlined" label={used2dFallback ? "2D fallback" : "2D"} />
            )}
            {version?.origin === "uploaded" && <Chip size="small" color="primary" variant="outlined" label="Art" />}
          </Box>
        </Box>

        {ref.flag && (
          <Alert severity="warning" sx={{ py: 0.25, "& .MuiAlert-message": { fontSize: "0.8rem" } }}>
            {ref.flag}
          </Alert>
        )}

        <Typography
          variant="body2"
          color="text.secondary"
          sx={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", lineHeight: 1.45 }}
        >
          {ref.look}
        </Typography>

        {ref.error && (
          <Typography variant="caption" color="error">
            {ref.error}
          </Typography>
        )}

        <Box sx={{ display: "flex", gap: 1, mt: "auto", pt: 0.75, flexWrap: "wrap" }}>
          <Button
            size="small"
            variant="outlined"
            color="inherit"
            disabled={disabled}
            startIcon={
              <DualToneIcon
                name={version ? "refresh-bold-duotone" : "magic-stick-3-bold-duotone"}
                size={16}
                color="currentColor"
                animate={busy ? "spin" : "none"}
              />
            }
            onClick={() =>
              version ? onOpenDetail(ref) : void run(() => api.generateReferences(project.id, [ref.id]))
            }
            sx={{ borderRadius: 1.5 }}
          >
            {version ? "Edit / redraw" : "Draw"}
          </Button>
        </Box>
      </Box>
    </Paper>
  );
}

interface ReferencesStepProps {
  project: Project;
  onContinue: () => void;
}

export function ReferencesStep({ project, onContinue }: ReferencesStepProps) {
  const { run, pending } = useRun();
  const [detailId, setDetailId] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<LightboxImage | null>(null);
  const [bulkNote, setBulkNote] = useState("");
  const [selected, setSelected] = useState<string[]>([]);

  const stats = referenceStats(project);
  const approved = project.gates.references;
  const [canRelock, setCanRelock] = useState(false);
  const people = project.references.filter((r) => r.kind !== "location");
  const places = project.references.filter((r) => r.kind === "location");
  const detail = project.references.find((r) => r.id === detailId) ?? null;

  useEffect(() => {
    if (approved || stats.busy > 0) setCanRelock(false);
  }, [approved, stats.busy]);

  const blocked = stats.busy
    ? "Wait for the sheets that are being drawn"
    : stats.ready < stats.total
      ? "Every character and location needs a sheet first"
      : null;

  const toggle = (id: string) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const updateSelected = () => {
    if (!selected.length) return;
    setCanRelock(false);
    void run(() => api.generateReferences(project.id, selected, bulkNote || undefined)).then((ok) => {
      if (ok) {
        setBulkNote("");
        setSelected([]);
      }
    });
  };

  const section = (title: string, refs: Reference[]) =>
    refs.length > 0 && (
      <Box sx={{ mb: 4 }}>
        <Typography variant="overline" component="div" sx={{ mb: 1 }}>
          {title} · {refs.length}
        </Typography>
        <MotionBox
          variants={stagger}
          initial="hidden"
          animate="show"
          sx={{
            display: "grid",
            gap: 2,
            gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 260px), 1fr))",
          }}
        >
          {refs.map((ref) => (
            <MotionBox key={ref.id} variants={rise} sx={{ display: "flex", "& > *": { flex: 1, minWidth: 0 } }}>
              <ReferenceCard
                project={project}
                reference={ref}
                locked={approved}
                selected={selected.includes(ref.id)}
                onToggle={toggle}
                onOpenDetail={(r) => setDetailId(r.id)}
                onMagnify={setLightbox}
              />
            </MotionBox>
          ))}
        </MotionBox>
      </Box>
    );

  return (
    <Box>
      <StepHeader
        label="Step 1"
        title="Build references"
        subtitle="Characters try a 3D 360° model first; if that fails, a 2D sheet is drawn automatically. Open any card to add notes and redraw."
      >
        <Typography variant="body2" color="text.secondary">
          {stats.ready} of {plural(stats.total, "sheet")} ready
        </Typography>
        {!approved && stats.missing > 0 && (
          <Button
            variant="contained"
            color="primary"
            startIcon={
              <DualToneIcon name="magic-stick-3-bold-duotone" size={18} color="currentColor" softOpacity={0.55} animate="wiggle" />
            }
            disabled={pending}
            onClick={() => {
              setCanRelock(false);
              void run(() => api.generateReferences(project.id));
            }}
          >
            Draw {plural(stats.missing, "sheet")}
          </Button>
        )}
        <GateControl
          approved={approved}
          name="References"
          blocked={blocked}
          pending={pending}
          canRelock={canRelock}
          onApprove={() => {
            setCanRelock(false);
            void run(() => api.setGate(project.id, "references", true)).then((ok) => {
              if (ok) onContinue();
            });
          }}
          onReopen={() => {
            setCanRelock(true);
            void run(() => api.setGate(project.id, "references", false));
          }}
        />
        {approved && (
          <Button
            variant="contained"
            color="primary"
            endIcon={<DualToneIcon name="arrow-right-bold-duotone" size={18} color="currentColor" softOpacity={0.55} />}
            onClick={onContinue}
          >
            Continue to storyboard
          </Button>
        )}
      </StepHeader>

      {!approved && selected.length > 0 && (
        <DirectionPanel
          title="Update selected only"
          hint="Notes apply to the checked cards. Each character still tries 3D first, then 2D only if needed."
          value={bulkNote}
          onChange={setBulkNote}
          actionLabel={`Update ${plural(selected.length, "selected")}`}
          pending={pending}
          extras={
            <Box sx={{ display: "flex", gap: 1, mb: 1, flexWrap: "wrap", alignItems: "center" }}>
              <Chip size="small" color="primary" label={`${selected.length} selected`} onDelete={() => setSelected([])} />
              <Button size="small" color="inherit" onClick={() => setSelected(project.references.map((r) => r.id))}>
                Select all
              </Button>
            </Box>
          }
          onAction={updateSelected}
        />
      )}

      {!approved && selected.length === 0 && (
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2.5 }}>
          Tip: open a card to add notes and redraw that item, or select a few cards to update them together.
        </Typography>
      )}

      {section("Characters", people)}
      {section("Locations", places)}

      <ReferenceDetailDialog project={project} reference={detail} locked={approved} onClose={() => setDetailId(null)} />
      <Lightbox image={lightbox} onClose={() => setLightbox(null)} />
    </Box>
  );
}
