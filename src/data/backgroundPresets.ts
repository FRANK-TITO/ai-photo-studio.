import { SAMPLE_IMAGES } from "./presets";

export type BackgroundPresetKind = "transparent" | "solid" | "gradient" | "bokeh" | "image";

export interface BackgroundPreset {
  id: string;
  name: string;
  kind: BackgroundPresetKind;
  color?: string;
  colors?: [string, string, string?];
  angleDeg?: number;
  imageUrl?: string;
  previewCss: string;
}

export interface BackgroundEditSettings {
  mode: "remove" | "replace" | "generate";
  presetId: string;
  customImageUrl: string | null;
  // Local segmentation settings
  sensitivity: number; // 10 to 95
  edgeFeather: number; // 0 to 100
  hairSoftness: number; // 0 to 100
  spillSuppression: number; // 0 to 100
  showMaskPreview: boolean;
  // Background controls
  blur: number; // 0 to 100
  brightness: number; // -100 to 100
  contrast: number; // -100 to 100
  offsetX: number; // -50 to 50 (% of canvas width)
  offsetY: number; // -50 to 50 (% of canvas height)
  scale: number; // 60 to 240 (%)
  lightingTemp: number; // -100 (cool) to 100 (warm)
  lightingMatch: number; // 0 to 100 (subtle ambient match overlay on edges)
}

export const DEFAULT_BACKGROUND_SETTINGS: BackgroundEditSettings = {
  mode: "remove",
  presetId: "bg_transparent",
  customImageUrl: null,
  sensitivity: 38,
  edgeFeather: 30,
  hairSoftness: 45,
  spillSuppression: 35,
  showMaskPreview: false,
  blur: 0,
  brightness: 0,
  contrast: 0,
  offsetX: 0,
  offsetY: 0,
  scale: 100,
  lightingTemp: 0,
  lightingMatch: 25,
};

export const BACKGROUND_PRESETS: BackgroundPreset[] = [
  {
    id: "bg_transparent",
    name: "Transparent",
    kind: "transparent",
    previewCss: "checkerboard",
  },
  {
    id: "bg_studio_white",
    name: "Pure White",
    kind: "solid",
    color: "#F7F8FA",
    previewCss: "#F7F8FA",
  },
  {
    id: "bg_studio_gray",
    name: "Neutral Gray",
    kind: "gradient",
    colors: ["#9CA1AB", "#6A707A"],
    angleDeg: 180,
    previewCss: "linear-gradient(180deg, #9CA1AB 0%, #6A707A 100%)",
  },
  {
    id: "bg_charcoal",
    name: "Dark Studio",
    kind: "gradient",
    colors: ["#2C313C", "#111318"],
    angleDeg: 160,
    previewCss: "linear-gradient(160deg, #2C313C 0%, #111318 100%)",
  },
  {
    id: "bg_sandstone",
    name: "Sandstone",
    kind: "gradient",
    colors: ["#DDD3C4", "#AE9F8A"],
    angleDeg: 145,
    previewCss: "linear-gradient(145deg, #DDD3C4 0%, #AE9F8A 100%)",
  },
  {
    id: "bg_espresso",
    name: "Espresso",
    kind: "gradient",
    colors: ["#4C3C34", "#1E1714"],
    angleDeg: 160,
    previewCss: "linear-gradient(160deg, #4C3C34 0%, #1E1714 100%)",
  },
  {
    id: "bg_slate_blue",
    name: "Slate Blue",
    kind: "gradient",
    colors: ["#455E7B", "#1A2533"],
    angleDeg: 155,
    previewCss: "linear-gradient(155deg, #455E7B 0%, #1A2533 100%)",
  },
  {
    id: "bg_bokeh_warm",
    name: "Golden Bokeh",
    kind: "bokeh",
    colors: ["#3E2C1E", "#191311"],
    previewCss:
      "radial-gradient(circle at 25% 30%, rgba(251,191,36,0.55) 0%, transparent 42%), radial-gradient(circle at 78% 22%, rgba(245,158,11,0.4) 0%, transparent 38%), linear-gradient(160deg, #3E2C1E 0%, #191311 100%)",
  },
  {
    id: "bg_coastal_twilight",
    name: "Coastal Dusk",
    kind: "image",
    imageUrl: SAMPLE_IMAGES.landscapeArch,
    previewCss: `url("${SAMPLE_IMAGES.landscapeArch}") center/cover no-repeat`,
  },
];
