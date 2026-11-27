import { alpha, createTheme } from "@mui/material/styles";

/**
 * Look and feel aligned with MUI Minimal Dashboard
 * (https://mui.com/store/previews/minimal-dashboard/):
 * Public Sans, green primary #00A76F, soft card shadows, cool grey canvas.
 */
export const tokens = {
  // Primary (Minimal green)
  accent: "#00A76F",
  accentHover: "#007867",
  accentSoft: "#C8FAD6",
  accentWash: alpha("#00A76F", 0.08),
  accentLight: "#5BE49B",

  // Greys (Minimal)
  ink: "#212B36",
  inkSoft: "#637381",
  mist: "#F9FAFB",
  mistDeep: "#F4F6F8",
  paper: "#FFFFFF",
  line: alpha("#919EAB", 0.2),
  lineStrong: alpha("#919EAB", 0.32),
  placeholder: "#DFE3E8",

  // Status
  gate: "#00A76F",
  pass: "#22C55E",
  fail: "#FF5630",
  sky: "#00B8D9",
  warning: "#FFAB00",

  // Shadows (Minimal-style soft cards)
  shadow: "0 0 2px 0 rgba(145, 158, 171, 0.2), 0 12px 24px -4px rgba(145, 158, 171, 0.12)",
  shadowHover: "0 0 2px 0 rgba(145, 158, 171, 0.24), 0 16px 32px -4px rgba(145, 158, 171, 0.16)",
  shadowCard: "0 0 2px 0 rgba(145, 158, 171, 0.2), 0 12px 24px -4px rgba(145, 158, 171, 0.12)",
  shadowPrimary: "0 8px 16px 0 rgba(0, 167, 111, 0.24)",
  shadowLift: "0 24px 48px -12px rgba(33, 43, 54, 0.18), 0 0 0 1px rgba(145, 158, 171, 0.08)",
};

/** Soft mesh + grid used on landing / empty states. */
export const canvasAtmosphere = {
  backgroundColor: "#F4F7F6",
  backgroundImage: `
    radial-gradient(ellipse 70% 55% at 0% -10%, rgba(0, 167, 111, 0.16), transparent 55%),
    radial-gradient(ellipse 55% 45% at 100% 0%, rgba(0, 184, 217, 0.12), transparent 50%),
    radial-gradient(ellipse 40% 35% at 70% 100%, rgba(0, 167, 111, 0.06), transparent 55%),
    linear-gradient(rgba(145, 158, 171, 0.07) 1px, transparent 1px),
    linear-gradient(90deg, rgba(145, 158, 171, 0.07) 1px, transparent 1px)
  `,
  backgroundSize: "auto, auto, auto, 28px 28px, 28px 28px",
};

const primaryFont = '"Public Sans Variable", "Public Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif';
const secondaryFont = '"Barlow", "Public Sans Variable", sans-serif';

export const theme = createTheme({
  palette: {
    mode: "light",
    primary: {
      light: "#5BE49B",
      main: "#00A76F",
      dark: "#007867",
      contrastText: "#FFFFFF",
    },
    secondary: {
      light: "#C684FF",
      main: "#8E33FF",
      dark: "#5119B7",
      contrastText: "#FFFFFF",
    },
    info: {
      light: "#61F3F3",
      main: "#00B8D9",
      dark: "#006C9C",
      contrastText: "#FFFFFF",
    },
    success: {
      light: "#77ED8B",
      main: "#22C55E",
      dark: "#118D57",
      contrastText: "#ffffff",
    },
    warning: {
      light: "#FFD666",
      main: "#FFAB00",
      dark: "#B76E00",
      contrastText: "#212B36",
    },
    error: {
      light: "#FFAC82",
      main: "#FF5630",
      dark: "#B71D18",
      contrastText: "#FFFFFF",
    },
    grey: {
      50: "#FCFDFD",
      100: "#F9FAFB",
      200: "#F4F6F8",
      300: "#DFE3E8",
      400: "#C4CDD5",
      500: "#919EAB",
      600: "#637381",
      700: "#454F5B",
      800: "#212B36",
      900: "#161C24",
    },
    background: { default: "#F9FAFB", paper: "#FFFFFF" },
    text: { primary: "#212B36", secondary: "#637381", disabled: "#919EAB" },
    divider: alpha("#919EAB", 0.2),
    action: {
      hover: alpha("#919EAB", 0.08),
      selected: alpha("#919EAB", 0.16),
      disabled: alpha("#919EAB", 0.8),
      disabledBackground: alpha("#919EAB", 0.24),
      focus: alpha("#919EAB", 0.24),
    },
  },
  shape: { borderRadius: 12 },
  typography: {
    fontFamily: primaryFont,
    fontWeightRegular: 400,
    fontWeightMedium: 500,
    fontWeightBold: 700,
    h1: { fontWeight: 800, fontSize: "2.5rem", lineHeight: 1.25, letterSpacing: "-0.02em" },
    h2: {
      fontFamily: secondaryFont,
      fontWeight: 700,
      fontSize: "2rem",
      lineHeight: 1.333,
      letterSpacing: "-0.02em",
    },
    h3: { fontWeight: 700, fontSize: "1.5rem", lineHeight: 1.5, letterSpacing: "-0.01em" },
    h4: { fontWeight: 700, fontSize: "1.25rem", lineHeight: 1.5 },
    h5: { fontWeight: 700, fontSize: "1.125rem", lineHeight: 1.5 },
    h6: { fontWeight: 600, fontSize: "1.0625rem", lineHeight: 1.56 },
    subtitle1: { fontWeight: 600, fontSize: "1rem", lineHeight: 1.5 },
    subtitle2: { fontWeight: 600, fontSize: "0.875rem", lineHeight: 1.57 },
    body1: { fontWeight: 400, fontSize: "1rem", lineHeight: 1.5 },
    body2: { fontWeight: 400, fontSize: "0.875rem", lineHeight: 1.57 },
    caption: { fontWeight: 400, fontSize: "0.75rem", lineHeight: 1.5 },
    overline: {
      fontWeight: 700,
      fontSize: "0.75rem",
      lineHeight: 1.5,
      letterSpacing: "0.08em",
      textTransform: "uppercase",
      color: "#00A76F",
    },
    button: { textTransform: "none", fontWeight: 700 },
  },
  shadows: [
    "none",
    tokens.shadow,
    tokens.shadow,
    tokens.shadowHover,
    tokens.shadowHover,
    tokens.shadowHover,
    tokens.shadowHover,
    tokens.shadowHover,
    tokens.shadowHover,
    tokens.shadowHover,
    tokens.shadowHover,
    tokens.shadowHover,
    tokens.shadowHover,
    tokens.shadowHover,
    tokens.shadowHover,
    tokens.shadowHover,
    tokens.shadowHover,
    tokens.shadowHover,
    tokens.shadowHover,
    tokens.shadowHover,
    tokens.shadowHover,
    tokens.shadowHover,
    tokens.shadowHover,
    tokens.shadowHover,
    tokens.shadowHover,
  ],
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        html: {
          overflowX: "hidden",
          WebkitTextSizeAdjust: "100%",
        },
        body: {
          backgroundColor: "#F9FAFB",
          minHeight: "100vh",
          overflowX: "hidden",
          paddingLeft: "env(safe-area-inset-left)",
          paddingRight: "env(safe-area-inset-right)",
        },
        "#root": { minHeight: "100vh", overflowX: "hidden" },
        "::selection": { background: alpha("#00A76F", 0.24) },
      },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: {
          borderRadius: 8,
          fontWeight: 700,
          paddingInline: 16,
          paddingBlock: 6,
          transition: "background-color 160ms ease, box-shadow 200ms ease, transform 120ms ease",
          "&:active": { transform: "scale(0.98)" },
        },
        sizeLarge: { paddingInline: 22, paddingBlock: 10, fontSize: "0.9375rem" },
        containedPrimary: {
          boxShadow: tokens.shadowPrimary,
          "&:hover": {
            backgroundColor: "#007867",
            boxShadow: "0 8px 16px 0 rgba(0, 167, 111, 0.32)",
          },
        },
        containedInherit: {
          backgroundColor: "#212B36",
          color: "#fff",
          "&:hover": { backgroundColor: "#454F5B", boxShadow: "none" },
        },
        outlined: {
          borderColor: alpha("#919EAB", 0.32),
          "&:hover": { borderColor: "#212B36", backgroundColor: alpha("#919EAB", 0.08) },
        },
      },
    },
    MuiPaper: {
      defaultProps: { elevation: 0 },
      styleOverrides: {
        root: { backgroundImage: "none" },
        outlined: {
          borderColor: alpha("#919EAB", 0.2),
          boxShadow: "none",
        },
        elevation1: {
          boxShadow: tokens.shadow,
          border: "none",
        },
      },
    },
    MuiCard: {
      defaultProps: { elevation: 0 },
      styleOverrides: {
        root: {
          borderRadius: 16,
          boxShadow: tokens.shadow,
          backgroundImage: "none",
        },
      },
    },
    MuiChip: {
      styleOverrides: {
        root: { fontWeight: 600, borderRadius: 8 },
        filled: { border: "none" },
      },
    },
    MuiTooltip: {
      styleOverrides: {
        tooltip: {
          backgroundColor: "#212B36",
          fontSize: "0.75rem",
          fontWeight: 500,
          borderRadius: 8,
          padding: "6px 10px",
        },
      },
    },
    MuiAlert: {
      styleOverrides: {
        root: { borderRadius: 12, border: "none" },
        standardInfo: { backgroundColor: alpha("#00B8D9", 0.12), color: "#006C9C" },
        standardSuccess: { backgroundColor: alpha("#22C55E", 0.12), color: "#118D57" },
        standardWarning: { backgroundColor: alpha("#FFAB00", 0.16), color: "#B76E00" },
        standardError: { backgroundColor: alpha("#FF5630", 0.12), color: "#B71D18" },
      },
    },
    MuiTableCell: {
      styleOverrides: {
        root: { borderColor: alpha("#919EAB", 0.2), verticalAlign: "top" },
        head: {
          fontSize: "0.75rem",
          fontWeight: 700,
          letterSpacing: "0.05em",
          textTransform: "uppercase",
          color: "#637381",
          whiteSpace: "nowrap",
          backgroundColor: alpha("#919EAB", 0.04),
        },
      },
    },
    MuiDrawer: {
      styleOverrides: {
        paper: {
          backgroundColor: "#FFFFFF",
          backgroundImage: "none",
          boxShadow: "-40px 40px 80px -8px rgba(0, 0, 0, 0.12)",
        },
      },
    },
    MuiLinearProgress: {
      styleOverrides: {
        root: { borderRadius: 4, height: 6, backgroundColor: alpha("#00A76F", 0.16) },
        bar: { borderRadius: 4 },
      },
    },
    MuiIconButton: {
      styleOverrides: {
        root: {
          borderRadius: 8,
          transition: "background-color 160ms ease, transform 120ms ease",
          "&:active": { transform: "scale(0.94)" },
        },
      },
    },
    MuiTextField: {
      defaultProps: { size: "small" },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          borderRadius: 8,
          "& .MuiOutlinedInput-notchedOutline": { borderColor: alpha("#919EAB", 0.32) },
          "&:hover .MuiOutlinedInput-notchedOutline": { borderColor: "#212B36" },
          "&.Mui-focused .MuiOutlinedInput-notchedOutline": { borderColor: "#00A76F", borderWidth: 1 },
        },
      },
    },
  },
});
