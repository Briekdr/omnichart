export type ThemeId = "navy" | "forest" | "oxblood" | "mint" | "bw" | "white-blue";

export interface ThemeDefinition {
  id: ThemeId;
  name: string;
  desc: string;
  isLight: boolean;
  bg: string;
  surface: string;
  elevated: string;
  border: string;
  accent: string;
  accentFg: string;
  text: string;
  muted: string;
  chartGrid: string;
  swatches: [string, string, string];
}

export const THEMES: Record<ThemeId, ThemeDefinition> = {
  navy: {
    id: "navy",
    name: "Navy Blue",
    desc: "Diep donkerblauw met helderblauw accent",
    isLight: false,
    bg: "#090c12",
    surface: "#121620",
    elevated: "#181e2c",
    border: "#222938",
    accent: "#2962ff",
    accentFg: "#ffffff",
    text: "#e2e6ef",
    muted: "#787b86",
    chartGrid: "#171b26",
    swatches: ["#090c12", "#121620", "#2962ff"],
  },
  forest: {
    id: "forest",
    name: "Forest Green",
    desc: "Diep bosgroen met smaragdgroen accent",
    isLight: false,
    bg: "#07110d",
    surface: "#0d1c16",
    elevated: "#13271f",
    border: "#1c382c",
    accent: "#10b981",
    accentFg: "#04120c",
    text: "#e2f1ea",
    muted: "#6d8f7e",
    chartGrid: "#11241c",
    swatches: ["#07110d", "#0d1c16", "#10b981"],
  },
  oxblood: {
    id: "oxblood",
    name: "Ossenbloed Rood",
    desc: "Diep fluweelachtig ossenbloedrood met karmijn-accent",
    isLight: false,
    bg: "#100608",
    surface: "#1b0b0f",
    elevated: "#271016",
    border: "#3d1922",
    accent: "#c81e3a",
    accentFg: "#ffffff",
    text: "#f5e8eb",
    muted: "#a17a83",
    chartGrid: "#240f15",
    swatches: ["#100608", "#1b0b0f", "#c81e3a"],
  },
  mint: {
    id: "mint",
    name: "Mint Green",
    desc: "Fris licht mintgroen met donkergroen contrast",
    isLight: true,
    bg: "#ecfbf4",
    surface: "#ffffff",
    elevated: "#dff5ea",
    border: "#bfe8d3",
    accent: "#059669",
    accentFg: "#ffffff",
    text: "#0d281c",
    muted: "#4b7360",
    chartGrid: "#dff2e8",
    swatches: ["#ecfbf4", "#ffffff", "#059669"],
  },
  bw: {
    id: "bw",
    name: "Black & White",
    desc: "Puur zwart-wit hoog contrast",
    isLight: false,
    bg: "#000000",
    surface: "#0c0c0c",
    elevated: "#181818",
    border: "#262626",
    accent: "#ffffff",
    accentFg: "#000000",
    text: "#f5f5f5",
    muted: "#8a8a8a",
    chartGrid: "#161616",
    swatches: ["#000000", "#181818", "#ffffff"],
  },
  "white-blue": {
    id: "white-blue",
    name: "White & Light Blue",
    desc: "Helder wit met fris lichtblauw",
    isLight: true,
    bg: "#f4f8ff",
    surface: "#ffffff",
    elevated: "#e8f1ff",
    border: "#cfe0fc",
    accent: "#3b82f6",
    accentFg: "#ffffff",
    text: "#0f172a",
    muted: "#64748b",
    chartGrid: "#e5eefc",
    swatches: ["#f4f8ff", "#ffffff", "#3b82f6"],
  },
};

export function getTheme(id: ThemeId | string | undefined): ThemeDefinition {
  if (id && id in THEMES) {
    return THEMES[id as ThemeId];
  }
  return THEMES.navy;
}

export function applyThemeToDocument(id: ThemeId) {
  const t = getTheme(id);
  const root = document.documentElement;
  root.style.setProperty("--oc-bg", t.bg);
  root.style.setProperty("--oc-surface", t.surface);
  root.style.setProperty("--oc-elevated", t.elevated);
  root.style.setProperty("--oc-border", t.border);
  root.style.setProperty("--oc-accent", t.accent);
  root.style.setProperty("--oc-accent-fg", t.accentFg);
  root.style.setProperty("--oc-text", t.text);
  root.style.setProperty("--oc-muted", t.muted);
  root.style.setProperty("--oc-chart-grid", t.chartGrid);
  if (t.isLight) {
    root.classList.remove("dark");
  } else {
    root.classList.add("dark");
  }
}
