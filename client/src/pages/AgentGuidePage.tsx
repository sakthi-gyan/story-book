import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import { api } from "../api";
import { DualToneIcon } from "../icons/DualToneIcon";
import type { IconName } from "../icons/register";
import { tokens } from "../theme";
import { AgentLiveTerminal } from "./AgentLiveTerminal";

const STEPS: { n: string; title: string; body: string; icon: IconName; code?: string }[] = [
  {
    n: "01",
    icon: "download-minimalistic-bold-duotone",
    title: "Download the agent pack",
    body: "Grab shot-pipeline-agent.zip from this page, the landing page, or Library. The zip already points at this Story Book server.",
  },
  {
    n: "02",
    icon: "folder-with-files-bold-duotone",
    title: "Unzip next to your plans",
    body: "You get cli.mjs, README.md, package.json, and config.json (apiUrl baked in). No npm install is required — only Node.js 22+.",
  },
  {
    n: "03",
    icon: "document-text-bold-duotone",
    title: "Keep the Story Book server reachable",
    body: "The agent talks to this app’s API. Use the hosted deploy you downloaded from, or run npm run dev locally. OPENAI_API_KEY lives on the server, not in the agent folder.",
  },
  {
    n: "04",
    icon: "play-circle-bold-duotone",
    title: "Run the interactive CLI",
    body: "Answer Y/n before each stage. Pass a PDF path as an argument, or type it when asked.",
    code: "node cli.mjs ./Shot-Planner.pdf",
  },
  {
    n: "05",
    icon: "checklist-minimalistic-bold-duotone",
    title: "Confirm stage by stage",
    body: "Shot Planner → References → Storyboard (fix or accept failures) → Render → Library zip. Say n / skip anytime to stop before a stage.",
  },
  {
    n: "06",
    icon: "magic-stick-3-bold-duotone",
    title: "Or try it live here",
    body: "Use the terminal on this page to experience the same confirm-before-each-step flow in your browser — no download needed.",
  },
];

export function AgentGuidePage({ onHome }: { onHome: () => void }) {
  return (
    <Box sx={{ pb: 8 }}>
      <Box
        sx={{
          display: "grid",
          gap: { xs: 3, lg: 4 },
          gridTemplateColumns: { xs: "1fr", lg: "0.95fr 1.05fr" },
          alignItems: "start",
        }}
      >
        <Box>
          <Box
            sx={{
              display: "inline-flex",
              alignItems: "center",
              gap: 1,
              px: 1.25,
              py: 0.55,
              borderRadius: 999,
              bgcolor: "rgba(255,255,255,0.72)",
              border: `1px solid ${tokens.line}`,
              mb: 2,
            }}
          >
            <DualToneIcon name="magic-stick-3-bold-duotone" size={16} color={tokens.accent} />
            <Typography variant="caption" sx={{ fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: "text.secondary" }}>
              Interactive agent
            </Typography>
          </Box>

          <Typography
            variant="h3"
            component="h1"
            sx={{
              fontFamily: '"Barlow", "Public Sans Variable", sans-serif',
              fontWeight: 800,
              letterSpacing: "-0.035em",
              fontSize: { xs: "1.85rem", sm: "2.35rem" },
              lineHeight: 1.1,
              mb: 1.25,
            }}
          >
            Include the agent without using the UI
          </Typography>
          <Typography color="text.secondary" sx={{ maxWidth: 520, lineHeight: 1.65, mb: 2.5 }}>
            Same Shot Image pipeline as the app — references, storyboard review, renders, and the delivery zip — driven by
            questions you answer before each step.
          </Typography>

          <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, mb: 3.5 }}>
            <Button
              variant="contained"
              color="primary"
              href={api.agentPackUrl()}
              startIcon={<DualToneIcon name="download-minimalistic-bold-duotone" size={18} color="currentColor" softOpacity={0.55} />}
              sx={{ borderRadius: 2 }}
            >
              Download agent zip
            </Button>
            <Button variant="outlined" color="inherit" onClick={onHome} sx={{ borderRadius: 2 }}>
              Back to home
            </Button>
          </Box>

          <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
            {STEPS.map((step) => (
              <Paper
                key={step.n}
                elevation={0}
                sx={{
                  p: 2,
                  borderRadius: 2.5,
                  border: `1px solid ${tokens.line}`,
                  bgcolor: "rgba(255,255,255,0.82)",
                }}
              >
                <Box sx={{ display: "flex", gap: 1.5, alignItems: "flex-start" }}>
                  <Box
                    sx={{
                      width: 40,
                      height: 40,
                      borderRadius: 1.5,
                      display: "grid",
                      placeItems: "center",
                      bgcolor: tokens.accentWash,
                      flexShrink: 0,
                    }}
                  >
                    <DualToneIcon name={step.icon} size={20} color={tokens.accent} />
                  </Box>
                  <Box sx={{ minWidth: 0 }}>
                    <Typography variant="caption" sx={{ fontWeight: 700, letterSpacing: "0.08em", color: "primary.dark" }}>
                      {step.n}
                    </Typography>
                    <Typography sx={{ fontWeight: 800, letterSpacing: "-0.02em", mb: 0.35 }}>{step.title}</Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.55 }}>
                      {step.body}
                    </Typography>
                    {step.code && (
                      <Box
                        component="pre"
                        sx={{
                          mt: 1.25,
                          mb: 0,
                          px: 1.25,
                          py: 1,
                          borderRadius: 1.5,
                          bgcolor: "#0B1220",
                          color: tokens.accentLight,
                          fontSize: "0.78rem",
                          overflow: "auto",
                          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
                        }}
                      >
                        {step.code}
                      </Box>
                    )}
                  </Box>
                </Box>
              </Paper>
            ))}
          </Box>
        </Box>

        <Box sx={{ position: { lg: "sticky" }, top: { lg: 88 } }}>
          <Typography
            sx={{
              fontFamily: '"Barlow", "Public Sans Variable", sans-serif',
              fontWeight: 800,
              letterSpacing: "-0.02em",
              mb: 1.25,
              fontSize: "1.15rem",
            }}
          >
            Live terminal
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1.75, lineHeight: 1.55 }}>
            Experience the agent in-browser. It uses this server’s API, asks before each stage, and can download the same
            delivery zip when you finish.
          </Typography>
          <AgentLiveTerminal />
        </Box>
      </Box>
    </Box>
  );
}
