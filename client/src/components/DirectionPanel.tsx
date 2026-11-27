import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Paper from "@mui/material/Paper";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import type { ReactNode } from "react";
import { DualToneIcon } from "../icons/DualToneIcon";
import { tokens } from "../theme";

interface DirectionPanelProps {
  title: string;
  hint: string;
  value: string;
  onChange: (value: string) => void;
  actionLabel: string;
  onAction: () => void;
  disabled?: boolean;
  pending?: boolean;
  placeholder?: string;
  /** Optional selection controls rendered above the note field. */
  extras?: ReactNode;
  /** Fill the parent height and grow the note field (side-by-side layouts). */
  flush?: boolean;
}

/**
 * Shared creator-direction strip for selective updates (notes + action). Sheet mode lives on each card.
 */
export function DirectionPanel({
  title,
  hint,
  value,
  onChange,
  actionLabel,
  onAction,
  disabled,
  pending,
  placeholder = "Add anything the AI should favour on this pass…",
  extras,
  flush = false,
}: DirectionPanelProps) {
  return (
    <Paper
      elevation={0}
      sx={{
        p: flush ? 2.25 : 2,
        mb: flush ? 0 : 2.5,
        height: flush ? "100%" : "auto",
        minHeight: flush ? 220 : undefined,
        borderRadius: 2.5,
        border: `1px solid ${tokens.line}`,
        bgcolor: "rgba(255,255,255,0.72)",
        backdropFilter: "blur(8px)",
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <Typography variant="subtitle2" sx={{ mb: 0.35 }}>
        {title}
      </Typography>
      <Typography variant="caption" color="text.secondary" component="div" sx={{ mb: 1.25 }}>
        {hint}
      </Typography>
      {extras}
      <Box
        sx={{
          display: "flex",
          flexWrap: { xs: "wrap", sm: flush ? "nowrap" : "wrap" },
          alignItems: { xs: "stretch", sm: flush ? "stretch" : "flex-end" },
          gap: 1.25,
          flex: flush ? 1 : undefined,
          minHeight: flush ? 0 : undefined,
        }}
      >
        <TextField
          fullWidth
          multiline
          minRows={flush ? 5 : 2}
          maxRows={flush ? undefined : 8}
          size="small"
          label="Creator direction (optional)"
          placeholder={placeholder}
          value={value}
          disabled={disabled || pending}
          onChange={(event) => onChange(event.target.value)}
          sx={{
            flex: "1 1 240px",
            minWidth: 0,
            ...(flush
              ? {
                  alignSelf: "stretch",
                  display: "flex",
                  flexDirection: "column",
                  "& .MuiInputBase-root": {
                    flex: 1,
                    alignItems: "stretch",
                    py: 1,
                  },
                  "& .MuiInputBase-input": {
                    height: "100% !important",
                    overflow: "auto !important",
                  },
                }
              : null),
          }}
        />
        <Button
          variant="contained"
          color="primary"
          disabled={disabled || pending}
          startIcon={
            <DualToneIcon
              name="magic-stick-3-bold-duotone"
              size={18}
              color="currentColor"
              softOpacity={0.55}
              animate={pending ? "spin" : "none"}
            />
          }
          onClick={onAction}
          sx={{
            flex: { xs: "1 1 100%", sm: "0 0 auto" },
            alignSelf: { xs: "stretch", sm: "flex-end" },
            mb: flush ? 0 : "1px",
            whiteSpace: { xs: "normal", sm: "nowrap" },
          }}
        >
          {actionLabel}
        </Button>
      </Box>
    </Paper>
  );
}
