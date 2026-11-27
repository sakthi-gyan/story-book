import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import { useState } from "react";
import { api, fileUrl, type Project, type Reference } from "../api";
import { ImageCard } from "../components/ImageCard";
import { Lightbox, type LightboxImage } from "../components/Lightbox";
import { MotionBox, rise, stagger } from "../components/Motion";
import { ShotReelPlayer } from "../components/ShotReelPlayer";
import { StepHeader } from "../components/StepHeader";
import { TurntableViewer } from "../components/TurntableViewer";
import { currentVersion, plural, shotStats } from "../derive";
import { DualToneIcon } from "../icons/DualToneIcon";
import { tokens } from "../theme";

/** Output: playable reel of final renders, plus the reference library and zip download. */
export function LibraryStep({ project }: { project: Project }) {
  const [lightbox, setLightbox] = useState<LightboxImage | null>(null);
  const scenes = project.plan?.scenes ?? [];
  const stats = shotStats(project, "renders");

  const sheets = (title: string, refs: Reference[]) =>
    refs.length > 0 && (
      <Box sx={{ mb: 3.5 }}>
        <Typography variant="overline" component="div" sx={{ mb: 1.5 }}>
          {title} · {refs.length}
        </Typography>
        <MotionBox
          variants={stagger}
          initial="hidden"
          animate="show"
          sx={{
            display: "grid",
            gap: 2,
            gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 160px), 1fr))",
          }}
        >
          {refs.map((ref) => {
            const version = currentVersion(ref);
            const views = ref.views ?? [];
            const isTurntable = ref.kind === "character" && views.length > 1;
            return (
              <MotionBox key={ref.id} variants={rise}>
                <Paper
                  elevation={0}
                  sx={{
                    p: 1.25,
                    borderRadius: 2.75,
                    border: `1px solid ${tokens.line}`,
                    bgcolor: "background.paper",
                    transition: "transform 180ms ease, box-shadow 180ms ease",
                    "&:hover": { transform: "translateY(-3px)", boxShadow: tokens.shadowHover },
                  }}
                >
                  {isTurntable ? (
                    <TurntableViewer
                      views={views}
                      alt={ref.name}
                      height={300}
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
                      alt={ref.name}
                      ratio={ref.kind === "location" ? "16 / 9" : "3 / 2"}
                      empty="No sheet"
                      onClick={
                        version
                          ? () => setLightbox({ src: fileUrl(project.id, version.file), title: ref.name, caption: ref.look })
                          : undefined
                      }
                    />
                  )}
                  <Box sx={{ px: 0.5, pt: 1.1, pb: 0.25 }}>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
                      <Typography
                        variant="subtitle2"
                        noWrap
                        sx={{ flex: 1, textTransform: ref.kind === "group" ? "capitalize" : "none" }}
                      >
                        {ref.name}
                      </Typography>
                      {isTurntable && (
                        <Chip size="small" label="360°" sx={{ height: 20, fontSize: "0.65rem", fontWeight: 700, bgcolor: tokens.accentWash }} />
                      )}
                    </Box>
                    {ref.role && (
                      <Typography variant="caption" color="text.secondary">
                        {ref.role}
                      </Typography>
                    )}
                  </Box>
                </Paper>
              </MotionBox>
            );
          })}
        </MotionBox>
      </Box>
    );

  return (
    <Box>
      <StepHeader
        label="Output"
        title="Images"
        subtitle={`${plural(stats.drawn, "final shot")} and ${plural(project.references.length, "reference")}. Zip includes keyframes, library (characters + Location), storyboard PNGs with review PDFs, and usage-log.csv.`}
      >
        <Button
          variant="contained"
          color="primary"
          size="large"
          startIcon={
            <DualToneIcon name="download-minimalistic-bold-duotone" size={20} color="currentColor" softOpacity={0.55} animate="float" />
          }
          href={api.exportUrl(project.id)}
          sx={{ borderRadius: 2, px: 2.5 }}
        >
          <Box component="span" sx={{ display: { xs: "none", sm: "inline" } }}>
            Download everything as a zip
          </Box>
          <Box component="span" sx={{ display: { xs: "inline", sm: "none" } }}>
            Download zip
          </Box>
        </Button>
        <Button
          variant="outlined"
          color="inherit"
          size="large"
          startIcon={<DualToneIcon name="magic-stick-3-bold-duotone" size={20} color="currentColor" softOpacity={0.55} />}
          href="#/agent"
          sx={{ borderRadius: 2, px: 2.5 }}
        >
          <Box component="span" sx={{ display: { xs: "none", sm: "inline" } }}>
            Agent guide & live terminal
          </Box>
          <Box component="span" sx={{ display: { xs: "inline", sm: "none" } }}>
            Agent
          </Box>
        </Button>
      </StepHeader>

      <Box sx={{ display: "flex", justifyContent: "center", mb: 4 }}>
        <Box sx={{ width: "100%", maxWidth: 520 }}>
          <ShotReelPlayer project={project} />
        </Box>
      </Box>

      {scenes.map((scene) => (
        <Box key={scene.id} component="section" sx={{ mb: 4.5 }}>
          <Box
            sx={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              gap: 1.25,
              mb: 2,
              px: 1.5,
              py: 1.15,
              borderRadius: 2,
              bgcolor: "rgba(255,255,255,0.7)",
              border: `1px solid ${tokens.line}`,
            }}
          >
            <Typography
              variant="h6"
              component="h3"
              sx={{ fontFamily: '"Barlow", "Public Sans Variable", sans-serif', fontWeight: 750, letterSpacing: "-0.02em" }}
            >
              {scene.id} · {scene.title}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {scene.setting} · {scene.timeOfDay}
            </Typography>
          </Box>
          <MotionBox
            variants={stagger}
            initial="hidden"
            animate="show"
            sx={{
              display: "grid",
              gap: 2,
              gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 220px), 1fr))",
            }}
          >
            {scene.shots.map((shot) => {
              const version = currentVersion(project.renders[shot.id]);
              const line = shot.dialogue ? `${shot.dialogue.speaker}: “${shot.dialogue.line}”` : shot.action;
              return (
                <MotionBox key={shot.id} variants={rise}>
                  <Paper
                    elevation={0}
                    sx={{
                      overflow: "hidden",
                      borderRadius: 2.75,
                      border: `1px solid ${tokens.line}`,
                      bgcolor: "background.paper",
                      transition: "transform 180ms ease, box-shadow 180ms ease",
                      "&:hover": { transform: "translateY(-3px)", boxShadow: tokens.shadowHover },
                    }}
                  >
                    <Box sx={{ p: 1.15, pb: 0 }}>
                      <ImageCard
                        src={version ? fileUrl(project.id, version.thumb) : null}
                        alt={`${shot.id}: ${shot.action}`}
                        empty="No image"
                        onClick={
                          version
                            ? () => setLightbox({ src: fileUrl(project.id, version.file), title: shot.id, caption: line })
                            : undefined
                        }
                      >
                        <Box
                          sx={{
                            position: "absolute",
                            top: 10,
                            left: 10,
                            px: 0.9,
                            py: 0.3,
                            borderRadius: 1,
                            bgcolor: "rgba(33, 43, 54, 0.72)",
                            color: "#fff",
                            typography: "caption",
                            fontWeight: 700,
                            letterSpacing: "0.02em",
                          }}
                        >
                          {shot.id}
                        </Box>
                      </ImageCard>
                    </Box>
                    <Box sx={{ px: 1.75, pt: 1.25, pb: 1.5 }}>
                      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 650 }}>
                        {shot.framing} · {shot.seconds} s
                      </Typography>
                      <Typography
                        variant="body2"
                        sx={{
                          mt: 0.35,
                          display: "-webkit-box",
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: "vertical",
                          overflow: "hidden",
                          lineHeight: 1.45,
                        }}
                      >
                        {line}
                      </Typography>
                    </Box>
                  </Paper>
                </MotionBox>
              );
            })}
          </MotionBox>
        </Box>
      ))}

      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          gap: 1.25,
          mb: 2,
          px: 1.5,
          py: 1.15,
          borderRadius: 2,
          bgcolor: "rgba(255,255,255,0.7)",
          border: `1px solid ${tokens.line}`,
        }}
      >
        <Typography
          variant="h6"
          component="h3"
          sx={{ fontFamily: '"Barlow", "Public Sans Variable", sans-serif', fontWeight: 750, letterSpacing: "-0.02em" }}
        >
          Reference library
        </Typography>
      </Box>
      {sheets(
        "Characters",
        project.references.filter((r) => r.kind !== "location"),
      )}
      {sheets(
        "Locations",
        project.references.filter((r) => r.kind === "location"),
      )}

      <Lightbox image={lightbox} onClose={() => setLightbox(null)} />
    </Box>
  );
}
