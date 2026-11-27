import Box from "@mui/material/Box";
import { motion, type Variants } from "framer-motion";

/** An MUI Box that also takes framer-motion props. */
export const MotionBox = motion.create(Box);

const ease = [0.25, 0.1, 0.25, 1] as const;

/** Parent: reveals its `rise` children one after another. */
export const stagger: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.05, delayChildren: 0.04 } },
};

/** Child: fades in while moving up a little. */
export const rise: Variants = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0, transition: { duration: 0.4, ease } },
};

/** A whole step view sliding in and out when the active step changes. */
export const page: Variants = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0, transition: { duration: 0.35, ease } },
  exit: { opacity: 0, y: -8, transition: { duration: 0.18, ease: "easeIn" } },
};
