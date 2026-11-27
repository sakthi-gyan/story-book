import Box from "@mui/material/Box";
import { alpha, useTheme, type SxProps, type Theme } from "@mui/material/styles";
import { Icon } from "@iconify/react";
import { motion, type MotionProps } from "framer-motion";
import type { IconName } from "./register";

export type IconMotion = "none" | "float" | "pulse" | "spin" | "wiggle" | "breathe";

const motions: Record<IconMotion, MotionProps> = {
  none: {},
  float: {
    animate: { y: [0, -3, 0] },
    transition: { duration: 2.4, repeat: Infinity, ease: "easeInOut" },
  },
  pulse: {
    animate: { scale: [1, 1.08, 1], opacity: [1, 0.85, 1] },
    transition: { duration: 1.8, repeat: Infinity, ease: "easeInOut" },
  },
  spin: {
    animate: { rotate: 360 },
    transition: { duration: 1.1, repeat: Infinity, ease: "linear" },
  },
  wiggle: {
    animate: { rotate: [0, -8, 8, -6, 6, 0] },
    transition: { duration: 1.6, repeat: Infinity, ease: "easeInOut", repeatDelay: 1.2 },
  },
  breathe: {
    animate: { scale: [1, 1.06, 1] },
    transition: { duration: 2.8, repeat: Infinity, ease: "easeInOut" },
  },
};

export interface DualToneIconProps {
  name: IconName;
  size?: number;
  /** Strong tone. Defaults to the theme primary. */
  color?: string;
  /** Soft tone opacity for the duotone secondary layer (via currentColor). */
  softOpacity?: number;
  animate?: IconMotion;
  /** Soft lift on hover — good for buttons and cards. */
  hover?: boolean;
  sx?: SxProps<Theme>;
  className?: string;
}

/**
 * Solar bold-duotone icon with Minimal-style dual tone colouring and optional motion.
 * The secondary paths in Solar duotone icons use opacity; we tint both with the primary colour.
 */
export function DualToneIcon({
  name,
  size = 22,
  color,
  softOpacity = 0.35,
  animate = "none",
  hover = false,
  sx,
  className,
}: DualToneIconProps) {
  const theme = useTheme();
  const tone = color ?? theme.palette.primary.main;
  const motionProps = motions[animate];

  return (
    <Box
      component={motion.span}
      className={className}
      {...motionProps}
      whileHover={hover ? { y: -2, scale: 1.08 } : undefined}
      transition={hover ? { type: "spring", stiffness: 420, damping: 22 } : motionProps.transition}
      sx={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        lineHeight: 0,
        flex: "0 0 auto",
        color: tone,
        // Soften the secondary duotone layer a touch further.
        "& svg path[fill-opacity], & svg path[opacity], & svg [opacity]": {
          opacity: softOpacity,
        },
        ...((sx as object) ?? {}),
      }}
    >
      <Icon icon={`solar:${name}`} width={size} height={size} />
    </Box>
  );
}

export interface IconBadgeProps extends DualToneIconProps {
  /** Badge background. Defaults to a soft wash of the icon colour. */
  bgcolor?: string;
  badgeSize?: number;
}

/** Rounded square badge wrapping a dual-tone icon — the Minimal dashboard pattern. */
export function IconBadge({
  bgcolor,
  badgeSize = 40,
  size = 22,
  color,
  animate = "breathe",
  hover = true,
  sx,
  ...icon
}: IconBadgeProps) {
  const theme = useTheme();
  const tone = color ?? theme.palette.primary.main;
  return (
    <Box
      sx={{
        width: badgeSize,
        height: badgeSize,
        borderRadius: 1.5,
        display: "grid",
        placeItems: "center",
        flex: "0 0 auto",
        bgcolor: bgcolor ?? alpha(tone, 0.12),
        color: tone,
        transition: "transform 200ms ease, box-shadow 200ms ease",
        ...((sx as object) ?? {}),
      }}
    >
      <DualToneIcon {...icon} size={size} color={tone} animate={animate} hover={hover} />
    </Box>
  );
}
