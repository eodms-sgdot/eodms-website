// src/theme.ts
import { createTheme, type Components, type Theme } from "@mui/material";

export type DisplayMode = "light" | "dark";

export const appDesign = {
  controlSize: 40,
  interfaceText: "1rem",
  headingFont: '"Lato", "Noto Sans", "Noto Sans Canadian Aboriginal", sans-serif',
  bodyFont: '"Noto Sans", "Noto Sans Canadian Aboriginal", sans-serif',
  lightFocus: "#1354ec",
  lightBorder: "#8c8c8c",
  darkBorder: "#a6a6a6",
  lightHover: "#f2f2f2",
  darkHover: "#333333",
} as const;

const typography = {
  fontFamily: appDesign.bodyFont,
  h1: { fontFamily: appDesign.headingFont },
  h2: { fontFamily: appDesign.headingFont },
  h3: { fontFamily: appDesign.headingFont },
  h4: { fontFamily: appDesign.headingFont },
  h5: { fontFamily: appDesign.headingFont },
  h6: { fontFamily: appDesign.headingFont, fontWeight: 700, fontSize: "1.1rem" },
  body2: { fontSize: appDesign.interfaceText },
};

const sharedComponents: Components<Theme> = {
  MuiButton: {
    styleOverrides: { root: { minHeight: appDesign.controlSize, textTransform: "none" } },
  },
  MuiLink: {
    styleOverrides: { root: { fontSize: appDesign.interfaceText } },
  },
  MuiIconButton: {
    styleOverrides: { root: { minWidth: appDesign.controlSize, minHeight: appDesign.controlSize } },
  },
  MuiToggleButton: {
    styleOverrides: { root: { minWidth: appDesign.controlSize, minHeight: appDesign.controlSize } },
  },
  MuiPaginationItem: {
    styleOverrides: { root: { minWidth: appDesign.controlSize, minHeight: appDesign.controlSize } },
  },
  MuiButtonBase: {
    styleOverrides: {
      root: ({ theme }) => ({
        "&.Mui-focusVisible": {
          outline: `3px solid ${theme.palette.mode === "dark" ? theme.palette.primary.main : appDesign.lightFocus}`,
          outlineOffset: 2,
        },
      }),
    },
  },
  MuiTooltip: { defaultProps: { disableInteractive: true } },
};

/** Highlight for checked (in-cart) results; deeper in light mode to keep link contrast. */
export const getHighlightColor = (mode: DisplayMode) => (mode === "dark" ? "#fbbf24" : "#b45309");

export const lightMode = createTheme({
  palette: {
    primary: { main: "#1f497a", light: "#2962a3", dark: "#143152", contrastText: "#ffffff" },
    secondary: { main: "#003366" },
    error: { main: "#b3192e", light: "#e96375", dark: "#861322", contrastText: "#ffffff" },
    background: { default: "#f2f2f2", paper: "#ffffff" },
    text: { primary: "#333333", secondary: "#595959" },
  },
  typography,
  components: {
    ...sharedComponents,
    MuiAppBar: {
      styleOverrides: {
        root: {
          backgroundColor: "#ffffff",
          color: "#1f497a",
        },
      },
    },
    MuiDrawer: {
      styleOverrides: {
        paper: { backgroundColor: "#f2f2f2", borderRight: "1px solid #cccccc" },
      },
    },
  },
});

export const darkMode = createTheme({
  palette: {
    mode: "dark",
    primary: { main: "#85afe0", light: "#adcaeb", dark: "#5c95d6", contrastText: "#000000" },
    secondary: { main: "#0052a5" },
    error: { main: "#e96375", light: "#f2a6b0", dark: "#df2039", contrastText: "#000000" },
    background: { default: "#000000", paper: "#1a1a1a" },
    text: { primary: "#ffffff", secondary: "#e6e6e6" },
  },
  typography,
  components: {
    ...sharedComponents,
    MuiCardContent : {
      styleOverrides: {
        root: {
          backgroundColor: "#000000"
        }
      }
    },
    MuiCardActions : {
      styleOverrides: {
        root: {
          backgroundColor: "#000000"
        }
      }
    },
  },
});
