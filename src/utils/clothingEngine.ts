import type { FaceProtectionRegion } from "../types/studio";
import { loadImageElement } from "./imageEngine";

export type GarmentType = "shirt" | "trousers" | "dress" | "jacket" | "suit";
export type FabricPattern =
  | "none"
  | "pinstripe"
  | "check"
  | "herringbone"
  | "dots"
  | "twill";

export interface ClothingCustomizationSettings {
  mode: "select" | "customize" | "replace";
  garmentType: GarmentType;
  targetColor: string; // hex
  colorEnabled: boolean;
  colorStrength: number; // 0 to 100
  pattern: FabricPattern;
  patternScale: number; // 50 to 200 (%)
  patternOpacity: number; // 0 to 100
  fabricContrast: number; // -50 to 50
  fabricBrightness: number; // -50 to 50
  edgeFeather: number; // 0 to 100
  showMaskOverlay: boolean;
  maskBrushMode: "add" | "erase";
  maskBrushSize: number; // 10 to 120
}

export const DEFAULT_CLOTHING_SETTINGS: ClothingCustomizationSettings = {
  mode: "select",
  garmentType: "jacket",
  targetColor: "#254166",
  colorEnabled: true,
  colorStrength: 78,
  pattern: "none",
  patternScale: 100,
  patternOpacity: 35,
  fabricContrast: 0,
  fabricBrightness: 0,
  edgeFeather: 30,
  showMaskOverlay: false,
  maskBrushMode: "add",
  maskBrushSize: 38,
};

export const FASHION_COLOR_SWATCHES: Array<{ name: string; hex: string }> = [
  { name: "Midnight Navy", hex: "#1E3250" },
  { name: "Slate Cobalt", hex: "#2F5B8F" },
  { name: "Forest Green", hex: "#24473A" },
  { name: "Burgundy", hex: "#5E2331" },
  { name: "Camel", hex: "#A88257" },
  { name: "Olive Drab", hex: "#4C563B" },
  { name: "Espresso", hex: "#3D2B24" },
  { name: "Charcoal", hex: "#333740" },
  { name: "Stone Ivory", hex: "#D6CFC3" },
  { name: "Dusty Rose", hex: "#8E5B65" },
  { name: "Steel Gray", hex: "#5E6673" },
  { name: "Jet Black", hex: "#17181C" },
];

export const FABRIC_PATTERNS: Array<{ id: FabricPattern; label: string }> = [
  { id: "none", label: "Solid" },
  { id: "pinstripe", label: "Pinstripe" },
  { id: "check", label: "Window Check" },
  { id: "herringbone", label: "Herringbone" },
  { id: "dots", label: "Micro Dot" },
  { id: "twill", label: "Twill Weave" },
];

export const OUTFIT_STYLE_PRESETS: Record<
  "Formal" | "Casual" | "Business" | "Traditional",
  string[]
> = {
  Formal: [
    "Tailored black wool tuxedo with satin peak lapels and crisp white dress shirt",
    "Deep emerald velvet evening blazer over matte black knit turtleneck",
    "Structured midnight navy double-breasted formal suit",
  ],
  Casual: [
    "Relaxed heather oatmeal crewneck knit sweater with clean drape",
    "Washed indigo selvedge denim jacket over crisp white cotton tee",
    "Soft sage green linen relaxed button-down shirt",
  ],
  Business: [
    "Tailored camel wool blazer over crisp ivory silk blouse",
    "Structured charcoal single-breasted business suit with fine lapel",
    "Deep slate navy knit polo under an unlined minimalist blazer",
  ],
  Traditional: [
    "Handwoven navy embroidered ceremonial tunic with subtle tonal collar trim",
    "Tailored earth-toned linen band-collar kurta jacket",
    "Rich burgundy textured silk-blend traditional formal wrap",
  ],
};

function clampByte(n: number): number {
  return n < 0 ? 0 : n > 255 ? 255 : Math.round(n);
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return [37, 65, 102];
  return [
    parseInt(clean.slice(0, 2), 16) || 0,
    parseInt(clean.slice(2, 4), 16) || 0,
    parseInt(clean.slice(4, 6), 16) || 0,
  ];
}

function colorDist(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number
): number {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(dr * dr * 0.299 + dg * dg * 0.587 + db * db * 0.114);
}

/**
 * Computes a local garment segmentation mask (white = selected clothing,
 * black = protected face/hair/background) using spatial anatomy priors anchored
 * to any detected/locked face region, adaptive garment color similarity, and
 * strict exclusion of outer background and face regions.
 */
export async function detectGarmentMaskLocally(
  sourceDataUrl: string,
  garmentType: GarmentType,
  faceRegions: FaceProtectionRegion[],
  identityProtectionEnabled: boolean
): Promise<{ maskDataUrl: string; width: number; height: number; coveragePercent: number }> {
  const img = await loadImageElement(sourceDataUrl);
  const maxDim = 900;
  let w = img.naturalWidth || 900;
  let h = img.naturalHeight || 1200;
  if (Math.max(w, h) > maxDim) {
    const scale = maxDim / Math.max(w, h);
    w = Math.max(1, Math.round(w * scale));
    h = Math.max(1, Math.round(h * scale));
  }

  const work = document.createElement("canvas");
  work.width = w;
  work.height = h;
  const ctx = work.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas context unavailable.");
  ctx.drawImage(img, 0, 0, w, h);

  const src = ctx.getImageData(0, 0, w, h).data;

  // Estimate outer background color from image corners & upper border
  let bgR = 0;
  let bgG = 0;
  let bgB = 0;
  let bgCount = 0;
  const step = Math.max(3, Math.floor(Math.min(w, h) / 40));
  for (let x = 0; x < w; x += step) {
    const i = (2 * w + x) * 4;
    bgR += src[i];
    bgG += src[i + 1];
    bgB += src[i + 2];
    bgCount++;
  }
  for (let y = 0; y < Math.floor(h * 0.7); y += step) {
    const il = (y * w + 2) * 4;
    const ir = (y * w + (w - 3)) * 4;
    bgR += src[il] + src[ir];
    bgG += src[il + 1] + src[ir + 1];
    bgB += src[il + 2] + src[ir + 2];
    bgCount += 2;
  }
  bgR /= Math.max(1, bgCount);
  bgG /= Math.max(1, bgCount);
  bgB /= Math.max(1, bgCount);

  // Determine torso anchor relative to primary face region (or centered portrait default)
  const primaryFace = faceRegions[0];
  const centerX = primaryFace ? primaryFace.x + primaryFace.width / 2 : 0.5;
  const chinY = primaryFace ? primaryFace.y + primaryFace.height : 0.34;
  const faceW = primaryFace ? primaryFace.width : 0.24;

  // Region bounds per garment type (normalized 0..1)
  let topY = chinY + 0.01;
  let botY = Math.min(1, chinY + 0.58);
  let halfSpanX = Math.min(0.45, Math.max(0.24, faceW * 1.35));

  if (garmentType === "shirt") {
    topY = chinY + 0.01;
    botY = Math.min(0.92, chinY + 0.42);
    halfSpanX = Math.min(0.4, Math.max(0.22, faceW * 1.15));
  } else if (garmentType === "jacket") {
    topY = chinY + 0.0;
    botY = Math.min(0.96, chinY + 0.56);
    halfSpanX = Math.min(0.46, Math.max(0.27, faceW * 1.48));
  } else if (garmentType === "suit") {
    topY = chinY + 0.0;
    botY = 0.98;
    halfSpanX = Math.min(0.48, Math.max(0.29, faceW * 1.56));
  } else if (garmentType === "trousers") {
    topY = Math.min(0.75, chinY + 0.42);
    botY = 0.99;
    halfSpanX = Math.min(0.42, Math.max(0.22, faceW * 1.2));
  } else if (garmentType === "dress") {
    topY = chinY + 0.0;
    botY = 0.99;
    halfSpanX = Math.min(0.47, Math.max(0.28, faceW * 1.55));
  }

  // Sample dominant garment seed colors from central zone of the expected garment region
  const sampleY1 = Math.floor((topY + (botY - topY) * 0.22) * h);
  const sampleY2 = Math.floor((topY + (botY - topY) * 0.68) * h);
  const sampleX1 = Math.floor(Math.max(0, centerX - halfSpanX * 0.42) * w);
  const sampleX2 = Math.floor(Math.min(1, centerX + halfSpanX * 0.42) * w);

  const garmentSamples: Array<[number, number, number]> = [];
  const sStep = Math.max(4, Math.floor(Math.min(w, h) / 48));
  for (let y = sampleY1; y < sampleY2; y += sStep) {
    for (let x = sampleX1; x < sampleX2; x += sStep) {
      const idx = (y * w + x) * 4;
      const r = src[idx];
      const g = src[idx + 1];
      const b = src[idx + 2];
      // Exclude background-matching pixels
      if (colorDist(r, g, b, bgR, bgG, bgB) > 26) {
        garmentSamples.push([r, g, b]);
      }
    }
  }

  // Compute mean garment color & fallback if sparse
  let gmR = 60;
  let gmG = 60;
  let gmB = 65;
  if (garmentSamples.length > 0) {
    gmR = garmentSamples.reduce((acc, s) => acc + s[0], 0) / garmentSamples.length;
    gmG = garmentSamples.reduce((acc, s) => acc + s[1], 0) / garmentSamples.length;
    gmB = garmentSamples.reduce((acc, s) => acc + s[2], 0) / garmentSamples.length;
  }

  const lockedFaces = identityProtectionEnabled ? faceRegions.filter((f) => f.locked) : [];
  const isProtectedFace = (nx: number, ny: number): boolean => {
    for (const f of lockedFaces) {
      const cx = f.x + f.width / 2;
      const cy = f.y + f.height / 2;
      const rx = Math.max(0.01, f.width * 0.56);
      const ry = Math.max(0.01, f.height * 0.56);
      const dx = (nx - cx) / rx;
      const dy = (ny - cy) / ry;
      if (dx * dx + dy * dy <= 1) return true;
    }
    return false;
  };

  // Detect simple skin-tone heuristic so hands/neck stay preserved
  const isLikelySkin = (r: number, g: number, b: number): boolean => {
    if (r < 85 || g < 45 || b < 25) return false;
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    if (maxC - minC < 16) return false;
    return r > g && r > b && Math.abs(r - g) > 12;
  };

  const rawMask = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const ny = y / h;
    if (ny < topY - 0.04 || ny > botY + 0.04) continue;
    for (let x = 0; x < w; x++) {
      const nx = x / w;
      if (Math.abs(nx - centerX) > halfSpanX * 1.15) continue;
      if (isProtectedFace(nx, ny)) continue;

      const idx = (y * w + x) * 4;
      const r = src[idx];
      const g = src[idx + 1];
      const b = src[idx + 2];

      const dBg = colorDist(r, g, b, bgR, bgG, bgB);
      if (dBg < 24) continue;

      // Avoid selecting skin-colored hands/neck when garment isn't skin-toned
      const garmentIsNeutral = colorDist(gmR, gmG, gmB, 140, 110, 90) > 48;
      if (garmentIsNeutral && isLikelySkin(r, g, b) && colorDist(r, g, b, gmR, gmG, gmB) > 42) {
        continue;
      }

      // Compute spatial soft envelope + garment color affinity
      const dxNorm = Math.abs(nx - centerX) / halfSpanX;
      const dyNorm = Math.abs(ny - (topY + botY) / 2) / Math.max(0.05, (botY - topY) / 2);
      const spatialScore = 1 - Math.max(0, Math.hypot(dxNorm * 0.85, dyNorm * 0.65) - 0.62) * 1.8;
      if (spatialScore <= 0) continue;

      let bestGarmentDist = colorDist(r, g, b, gmR, gmG, gmB);
      const stride = Math.max(1, Math.floor(garmentSamples.length / 12));
      for (let s = 0; s < garmentSamples.length; s += stride) {
        const d = colorDist(
          r,
          g,
          b,
          garmentSamples[s][0],
          garmentSamples[s][1],
          garmentSamples[s][2]
        );
        if (d < bestGarmentDist) bestGarmentDist = d;
      }

      if (bestGarmentDist < 62) {
        const colorConf = Math.max(0, Math.min(1, 1 - (bestGarmentDist - 26) / 38));
        rawMask[y * w + x] = Math.max(0, Math.min(1, spatialScore * colorConf));
      }
    }
  }

  // Smooth the garment mask for clean edges
  const smoothed = boxBlurMask(rawMask, w, h, 3);

  const maskCanvas = document.createElement("canvas");
  maskCanvas.width = w;
  maskCanvas.height = h;
  const mCtx = maskCanvas.getContext("2d");
  if (!mCtx) throw new Error("Mask canvas unavailable.");
  const maskData = mCtx.createImageData(w, h);

  let selectedPixels = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      let val = smoothed[p];
      if (isProtectedFace(x / w, y / h)) val = 0;
      const byte = clampByte(val * 255);
      if (byte > 80) selectedPixels++;
      const idx = p * 4;
      maskData.data[idx] = byte;
      maskData.data[idx + 1] = byte;
      maskData.data[idx + 2] = byte;
      maskData.data[idx + 3] = 255;
    }
  }
  mCtx.putImageData(maskData, 0, 0);

  return {
    maskDataUrl: maskCanvas.toDataURL("image/png"),
    width: w,
    height: h,
    coveragePercent: Math.round((selectedPixels / Math.max(1, w * h)) * 100),
  };
}

function boxBlurMask(src: Float32Array, w: number, h: number, radius: number): Float32Array {
  const temp = new Float32Array(src.length);
  const out = new Float32Array(src.length);
  const win = radius * 2 + 1;

  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      let sum = 0;
      for (let k = -radius; k <= radius; k++) {
        sum += src[row + Math.max(0, Math.min(w - 1, x + k))];
      }
      temp[row + x] = sum / win;
    }
  }
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) {
      let sum = 0;
      for (let k = -radius; k <= radius; k++) {
        sum += temp[Math.max(0, Math.min(h - 1, y + k)) * w + x];
      }
      out[y * w + x] = sum / win;
    }
  }
  return out;
}

/**
 * Renders live luminance-preserving garment recoloring, procedural textile patterns,
 * and fabric finish adjustments strictly inside the clothing mask while protecting
 * 100% of unselected pixels and locked face regions.
 */
export async function renderClothingCustomization(
  targetCanvas: HTMLCanvasElement,
  sourceDataUrl: string,
  maskDataUrl: string,
  settings: ClothingCustomizationSettings,
  faceRegions: FaceProtectionRegion[],
  identityProtectionEnabled: boolean,
  maxDimension?: number
): Promise<void> {
  const [srcImg, maskImg] = await Promise.all([
    loadImageElement(sourceDataUrl),
    loadImageElement(maskDataUrl),
  ]);

  let w = srcImg.naturalWidth || 900;
  let h = srcImg.naturalHeight || 1200;
  if (maxDimension && Math.max(w, h) > maxDimension) {
    const scale = maxDimension / Math.max(w, h);
    w = Math.max(1, Math.round(w * scale));
    h = Math.max(1, Math.round(h * scale));
  }

  targetCanvas.width = w;
  targetCanvas.height = h;
  const ctx = targetCanvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return;

  // Draw untouched base photo first
  ctx.drawImage(srcImg, 0, 0, w, h);

  // Extract mask alpha values
  const maskCanvas = document.createElement("canvas");
  maskCanvas.width = w;
  maskCanvas.height = h;
  const mCtx = maskCanvas.getContext("2d", { willReadFrequently: true });
  if (!mCtx) return;
  const blurPx = (settings.edgeFeather / 100) * 4;
  if (blurPx > 0.2) {
    mCtx.filter = `blur(${blurPx.toFixed(1)}px)`;
  }
  mCtx.drawImage(maskImg, 0, 0, w, h);
  const maskPixels = mCtx.getImageData(0, 0, w, h).data;

  // Prepare recolored & fabric-finished layer buffer
  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;

  const [tr, tg, tb] = hexToRgb(settings.targetColor);
  const targetLum = Math.max(18, 0.299 * tr + 0.587 * tg + 0.114 * tb);
  const strength = settings.colorEnabled ? settings.colorStrength / 100 : 0;
  const contrastFactor = Math.pow((settings.fabricContrast + 100) / 100, 1.4);
  const brightOffset = settings.fabricBrightness * 1.2;

  const lockedFaces = identityProtectionEnabled ? faceRegions.filter((f) => f.locked) : [];
  const isProtectedFace = (nx: number, ny: number): boolean => {
    for (const f of lockedFaces) {
      const cx = f.x + f.width / 2;
      const cy = f.y + f.height / 2;
      const rx = Math.max(0.01, f.width * 0.52);
      const ry = Math.max(0.01, f.height * 0.52);
      const dx = (nx - cx) / rx;
      const dy = (ny - cy) / ry;
      if (dx * dx + dy * dy <= 1) return true;
    }
    return false;
  };

  for (let y = 0; y < h; y++) {
    const ny = y / h;
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      const idx = p * 4;
      let m = maskPixels[idx] / 255;
      if (m <= 0.01 || isProtectedFace(x / w, ny)) continue;

      const or = data[idx];
      const og = data[idx + 1];
      const ob = data[idx + 2];

      let nr = or;
      let ng = og;
      let nb = ob;

      // Luminance-preserving fabric recolor (keeps folds, creases, weave & highlights!)
      if (strength > 0) {
        const lum = 0.299 * or + 0.587 * og + 0.114 * ob;
        const ratio = Math.min(2.2, lum / targetLum);
        // Blend proportional multiply + subtle highlight sheen retention
        const coloredR = tr * (0.28 + 0.72 * ratio) + Math.max(0, lum - 190) * 0.55;
        const coloredG = tg * (0.28 + 0.72 * ratio) + Math.max(0, lum - 190) * 0.55;
        const coloredB = tb * (0.28 + 0.72 * ratio) + Math.max(0, lum - 190) * 0.55;
        nr = or + (coloredR - or) * strength;
        ng = og + (coloredG - og) * strength;
        nb = ob + (coloredB - ob) * strength;
      }

      // Fabric finish contrast & brightness
      if (settings.fabricContrast !== 0 || settings.fabricBrightness !== 0) {
        nr = (nr - 128) * contrastFactor + 128 + brightOffset;
        ng = (ng - 128) * contrastFactor + 128 + brightOffset;
        nb = (nb - 128) * contrastFactor + 128 + brightOffset;
      }

      data[idx] = clampByte(or + (nr - or) * m);
      data[idx + 1] = clampByte(og + (ng - og) * m);
      data[idx + 2] = clampByte(ob + (nb - ob) * m);
    }
  }

  ctx.putImageData(imgData, 0, 0);

  // Optional procedural textile pattern strictly masked inside clothing region
  if (settings.pattern !== "none" && settings.patternOpacity > 0) {
    const patCanvas = document.createElement("canvas");
    patCanvas.width = w;
    patCanvas.height = h;
    const pCtx = patCanvas.getContext("2d");
    if (pCtx) {
      const tile = createPatternTile(settings.pattern, settings.patternScale);
      const pattern = pCtx.createPattern(tile, "repeat");
      if (pattern) {
        pCtx.fillStyle = pattern;
        pCtx.globalAlpha = settings.patternOpacity / 100;
        pCtx.fillRect(0, 0, w, h);
        // Clip pattern strictly to clothing mask (minus protected face regions!)
        pCtx.globalAlpha = 1;
        pCtx.globalCompositeOperation = "destination-in";
        const alphaMask = document.createElement("canvas");
        alphaMask.width = w;
        alphaMask.height = h;
        const aCtx = alphaMask.getContext("2d", { willReadFrequently: true });
        if (aCtx) {
          const aData = aCtx.createImageData(w, h);
          for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
              const p = y * w + x;
              const idx = p * 4;
              const val = isProtectedFace(x / w, y / h) ? 0 : maskPixels[idx];
              aData.data[idx] = 255;
              aData.data[idx + 1] = 255;
              aData.data[idx + 2] = 255;
              aData.data[idx + 3] = val;
            }
          }
          aCtx.putImageData(aData, 0, 0);
          pCtx.drawImage(alphaMask, 0, 0);
        }
        ctx.save();
        ctx.globalCompositeOperation = "overlay";
        ctx.drawImage(patCanvas, 0, 0);
        ctx.restore();
      }
    }
  }

  // Optional visual mask highlight overlay while refining clothing selection
  if (settings.showMaskOverlay) {
    const ov = document.createElement("canvas");
    ov.width = w;
    ov.height = h;
    const oCtx = ov.getContext("2d");
    if (oCtx) {
      const ovData = oCtx.createImageData(w, h);
      for (let p = 0; p < w * h; p++) {
        const idx = p * 4;
        const m = maskPixels[idx];
        if (m < 20) continue;
        ovData.data[idx] = 56;
        ovData.data[idx + 1] = 189;
        ovData.data[idx + 2] = 248;
        ovData.data[idx + 3] = Math.round((m / 255) * 95);
      }
      oCtx.putImageData(ovData, 0, 0);
      ctx.drawImage(ov, 0, 0);
    }
  }
}

function createPatternTile(pattern: FabricPattern, scalePct: number): HTMLCanvasElement {
  const s = Math.max(0.5, Math.min(2, scalePct / 100));
  const size = Math.round(32 * s);
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  if (!ctx) return c;

  ctx.strokeStyle = "rgba(255,255,255,0.65)";
  ctx.fillStyle = "rgba(255,255,255,0.6)";

  if (pattern === "pinstripe") {
    ctx.lineWidth = Math.max(1, Math.round(1.5 * s));
    ctx.beginPath();
    ctx.moveTo(Math.round(size * 0.25), 0);
    ctx.lineTo(Math.round(size * 0.25), size);
    ctx.moveTo(Math.round(size * 0.75), 0);
    ctx.lineTo(Math.round(size * 0.75), size);
    ctx.stroke();
  } else if (pattern === "check") {
    ctx.lineWidth = Math.max(1, Math.round(1.4 * s));
    ctx.strokeRect(0.5, 0.5, size - 1, size - 1);
    ctx.strokeStyle = "rgba(0,0,0,0.45)";
    ctx.beginPath();
    ctx.moveTo(size / 2, 0);
    ctx.lineTo(size / 2, size);
    ctx.moveTo(0, size / 2);
    ctx.lineTo(size, size / 2);
    ctx.stroke();
  } else if (pattern === "herringbone") {
    ctx.lineWidth = Math.max(1, Math.round(1.5 * s));
    ctx.beginPath();
    ctx.moveTo(0, size * 0.5);
    ctx.lineTo(size * 0.5, 0);
    ctx.lineTo(size, size * 0.5);
    ctx.moveTo(0, size);
    ctx.lineTo(size * 0.5, size * 0.5);
    ctx.lineTo(size, size);
    ctx.stroke();
  } else if (pattern === "dots") {
    ctx.beginPath();
    ctx.arc(size * 0.25, size * 0.25, Math.max(1.5, 2.2 * s), 0, Math.PI * 2);
    ctx.arc(size * 0.75, size * 0.75, Math.max(1.5, 2.2 * s), 0, Math.PI * 2);
    ctx.fill();
  } else if (pattern === "twill") {
    ctx.lineWidth = Math.max(1, Math.round(1.3 * s));
    for (let i = -size; i < size * 2; i += Math.max(6, Math.round(8 * s))) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + size, size);
      ctx.stroke();
    }
  }

  return c;
}
