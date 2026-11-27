import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Divider from "@mui/material/Divider";
import Popover from "@mui/material/Popover";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { useState, type MouseEvent } from "react";
import type { Project, UsageLedger } from "../api";
import { DualToneIcon } from "../icons/DualToneIcon";
import { tokens } from "../theme";

function money(n: number): string {
  if (n < 0.01 && n > 0) return `$${n.toFixed(4)}`;
  return `$${n.toFixed(2)}`;
}

function tokensLabel(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

const STEP_ORDER = ["parse", "looks", "references", "panels", "review", "renders", "fix", "art", "other"] as const;

const STEP_TITLE: Record<string, string> = {
  parse: "Read plan",
  looks: "Lock looks",
  references: "Reference sheets",
  panels: "Storyboard",
  review: "Reviews",
  renders: "Renders",
  fix: "Fixes",
  art: "Uploaded art",
  other: "Other",
};

function emptyLedger(): UsageLedger {
  return {
    estimatedUsd: 0,
    savedUsd: 0,
    inputTokens: 0,
    outputTokens: 0,
    totalTokens: 0,
    cachedInputTokens: 0,
    imageCalls: 0,
    visionCalls: 0,
    cacheHits: 0,
    byStep: {},
    events: [],
  };
}

/** Live AI spend + token meter for the open project. */
export function CostMeter({
  project,
  optimizations = [],
  compact = false,
}: {
  project?: Project | null;
  optimizations?: string[];
  /** Hide token count on narrow headers. */
  compact?: boolean;
}) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const usage = project?.usage ?? emptyLedger();
  const open = Boolean(anchor);

  const onOpen = (event: MouseEvent<HTMLElement>) => setAnchor(event.currentTarget);
  const onClose = () => setAnchor(null);

  if (!project) return null;

  const steps = STEP_ORDER.filter((step) => usage.byStep[step]?.calls);

  return (
    <>
      <Tooltip title="AI cost & token usage">
        <Button
          size="small"
          onClick={onOpen}
          startIcon={<DualToneIcon name="bill-list-bold-duotone" size={16} color={tokens.accent} />}
          sx={{
            borderRadius: 999,
            px: 1.25,
            bgcolor: "rgba(255,255,255,0.8)",
            border: `1px solid ${tokens.line}`,
            color: "text.primary",
            fontWeight: 700,
            "&:hover": { bgcolor: "#fff", borderColor: tokens.lineStrong },
          }}
        >
          {money(usage.estimatedUsd)}
          <Box
            component="span"
            sx={{ mx: 0.75, color: "text.disabled", display: compact ? { xs: "none", sm: "inline" } : "inline" }}
          >
            ·
          </Box>
          <Box
            component="span"
            sx={{
              color: "text.secondary",
              fontWeight: 600,
              display: compact ? { xs: "none", sm: "inline" } : "inline",
            }}
          >
            {tokensLabel(usage.totalTokens)} tok
          </Box>
        </Button>
      </Tooltip>

      <Popover
        open={open}
        anchorEl={anchor}
        onClose={onClose}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
        slotProps={{ paper: { sx: { width: 360, p: 2, borderRadius: 2.5, mt: 1 } } }}
      >
        <Typography variant="subtitle1" sx={{ letterSpacing: "-0.02em" }}>
          AI cost for this project
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.35 }}>
          Estimated from API token usage. Not an invoice.
        </Typography>

        <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 1.25, mt: 2 }}>
          <Stat label="Spend" value={money(usage.estimatedUsd)} accent />
          <Stat label="Saved by cache" value={money(usage.savedUsd)} />
          <Stat label="Tokens" value={tokensLabel(usage.totalTokens)} />
          <Stat label="Cache hits" value={String(usage.cacheHits)} />
          <Stat label="Image calls" value={String(usage.imageCalls)} />
          <Stat label="Vision calls" value={String(usage.visionCalls)} />
        </Box>

        {steps.length > 0 && (
          <>
            <Divider sx={{ my: 2 }} />
            <Typography variant="overline" component="div" sx={{ mb: 1 }}>
              By stage
            </Typography>
            <Box sx={{ display: "grid", gap: 0.75 }}>
              {steps.map((step) => {
                const bucket = usage.byStep[step];
                return (
                  <Box key={step} sx={{ display: "flex", alignItems: "baseline", gap: 1 }}>
                    <Typography variant="body2" sx={{ flex: 1, fontWeight: 600 }}>
                      {STEP_TITLE[step] ?? step}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {bucket.calls} · {tokensLabel(bucket.totalTokens)}
                    </Typography>
                    <Typography variant="body2" sx={{ fontWeight: 700, minWidth: 58, textAlign: "right" }}>
                      {money(bucket.estimatedUsd)}
                    </Typography>
                  </Box>
                );
              })}
            </Box>
          </>
        )}

        {optimizations.length > 0 && (
          <>
            <Divider sx={{ my: 2 }} />
            <Typography variant="overline" component="div" sx={{ mb: 1 }}>
              Cost controls active
            </Typography>
            <Box component="ul" sx={{ m: 0, pl: 2, display: "grid", gap: 0.75 }}>
              {optimizations.slice(0, 4).map((tip) => (
                <Typography key={tip} component="li" variant="caption" color="text.secondary">
                  {tip}
                </Typography>
              ))}
            </Box>
          </>
        )}
      </Popover>
    </>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <Box sx={{ p: 1.25, borderRadius: 1.5, bgcolor: accent ? tokens.accentWash : tokens.mistDeep }}>
      <Typography variant="caption" color="text.secondary" component="div">
        {label}
      </Typography>
      <Typography variant="subtitle1" sx={{ fontWeight: 800, letterSpacing: "-0.02em", color: accent ? "primary.dark" : "text.primary" }}>
        {value}
      </Typography>
    </Box>
  );
}
