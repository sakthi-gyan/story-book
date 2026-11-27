import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { motion } from "framer-motion";
import type { ReactNode } from "react";
import { DualToneIcon } from "../icons/DualToneIcon";
import { tokens } from "../theme";

interface StepHeaderProps {
  label: string;
  title: string;
  subtitle: string;
  children?: ReactNode;
}

export function StepHeader({ label, title, subtitle, children }: StepHeaderProps) {
  return (
    <Box
      sx={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: { xs: "stretch", md: "flex-end" },
        justifyContent: "space-between",
        gap: { xs: 1.5, md: 2 },
        mb: { xs: 2.5, md: 3.5 },
        pb: { xs: 2, md: 2.5 },
        borderBottom: `1px solid ${tokens.line}`,
      }}
    >
      <Box sx={{ minWidth: 0, flex: "1 1 220px", maxWidth: "100%" }}>
        <Box
          sx={{
            display: "inline-flex",
            alignItems: "center",
            px: 1.1,
            py: 0.4,
            borderRadius: 999,
            bgcolor: tokens.accentWash,
            color: "primary.dark",
            typography: "caption",
            fontWeight: 700,
            letterSpacing: "0.06em",
            textTransform: "uppercase",
          }}
        >
          {label}
        </Box>
        <Typography
          variant="h4"
          component="h2"
          sx={{
            mt: 1.25,
            fontFamily: '"Barlow", "Public Sans Variable", sans-serif',
            fontWeight: 800,
            letterSpacing: "-0.03em",
            fontSize: { xs: "1.35rem", sm: "1.65rem", md: "2rem" },
            wordBreak: "break-word",
          }}
        >
          {title}
        </Typography>
        <Typography
          color="text.secondary"
          sx={{ mt: 0.85, maxWidth: 560, lineHeight: 1.6, fontSize: { xs: "0.875rem", sm: "1rem" } }}
        >
          {subtitle}
        </Typography>
      </Box>
      <Box
        sx={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: 1,
          width: { xs: "100%", md: "auto" },
          // On project detail phones, primary actions grow; text chips stay natural width.
          "& > .MuiButton-root, & > .MuiChip-root, & > span": {
            flex: { xs: "1 1 calc(50% - 4px)", sm: "0 0 auto" },
          },
          "& > .MuiTypography-root": { flex: { xs: "1 1 100%", sm: "0 0 auto" } },
        }}
      >
        {children}
      </Box>
    </Box>
  );
}

interface GateControlProps {
  approved: boolean;
  name: string;
  blocked: string | null;
  pending: boolean;
  onApprove: () => void;
  onReopen: () => void;
  /**
   * After unlock with no edits, offer Lock again (same approve path, clearer label).
   * Cleared when the step is locked or content changes.
   */
  canRelock?: boolean;
}

/** Approval gate in Minimal style: soft green badge, or primary approve / lock-again button. */
export function GateControl({
  approved,
  name,
  blocked,
  pending,
  onApprove,
  onReopen,
  canRelock = false,
}: GateControlProps) {
  if (approved) {
    return (
      <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
        <motion.div
          initial={{ scale: 0.9, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", stiffness: 420, damping: 22 }}
        >
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 0.75,
              px: 1.5,
              py: 0.75,
              borderRadius: 1,
              bgcolor: tokens.accentWash,
              color: "primary.dark",
            }}
          >
            <DualToneIcon name="verified-check-bold-duotone" size={18} color={tokens.accent} animate="pulse" />
            <Typography variant="subtitle2" noWrap sx={{ maxWidth: { xs: 110, sm: "none" } }}>
              {name} approved
            </Typography>
          </Box>
        </motion.div>
        <Tooltip title="Unlock this step for changes. Later approvals are cleared too.">
          <span>
            <Button
              size="small"
              color="inherit"
              startIcon={<DualToneIcon name="lock-keyhole-unlocked-bold-duotone" size={16} color="currentColor" />}
              onClick={onReopen}
              disabled={pending}
            >
              Unlock
            </Button>
          </span>
        </Tooltip>
      </Box>
    );
  }
  const label = canRelock ? "Lock again" : `Approve ${name.toLowerCase()}`;
  return (
    <Tooltip title={blocked ?? (canRelock ? `No changes since unlock — lock ${name.toLowerCase()} again.` : "")}>
      <span>
        <Button
          variant="contained"
          color="primary"
          onClick={onApprove}
          disabled={pending || blocked !== null}
          startIcon={
            <DualToneIcon
              name={canRelock ? "lock-keyhole-bold-duotone" : "verified-check-bold-duotone"}
              size={18}
              color="currentColor"
              softOpacity={0.55}
            />
          }
        >
          {label}
        </Button>
      </span>
    </Tooltip>
  );
}
