import type { FaceProtectionRegion } from "../types/studio";
import { loadImageElement } from "./imageEngine";

export type StudioLightingPreset =
  | "none"
  | "soft_key"
  | "rembrandt"
  | "butterfly"
  | "rim_glow"
  | "golden_hour";

export interface PortraitRetouchSettings {
  masterIntensity: number; // 0 to 100
  // Skin retouching (frequency separation + spot reduction)
  blemishReduction: number; // 0 to 100
  skinSmoothing: number; // 0 to 100
  wrinkleReduction: number; // 0 to 100
  texturePreserve: number; // 0 to 100 (default high to prevent plastic skin)
  skinToneShift: number; // -50 to 50 (cool to warm golden balance)
  // Face enhancement
  clarity: number; // 0 to 100
  eyeEnhance: number; // 0 to 100
  teethWhitening: number; // 0 to 100
  shadowReduction: number; // 0 to 100
  faceLighting: number; // -50 to 50
  // Professional lighting
  brightness: number; // -50 to 50
  exposure: number; // -50 to 50
  highlights: number; // -50 to 50
  shadows: number; // -50 to 50
  contrast: number; // -50 to 50
  studioLighting: StudioLightingPreset;
  lightingIntensity: number; // 0 to 100
  // Selective brush retouching
  selectiveMode: boolean;
  brushMode: "add" | "erase";
  brushSize: number; // 10 to 120
  showBrushOverlay: boolean;
}

export const DEFAULT_RETOUCH_SETTINGS: PortraitRetouchSettings = {
  masterIntensity: 85,
  blemishReduction: 0,
  skinSmoothing: 0,
  wrinkleReduction: 0,
  texturePreserve: 78,
  skinToneShift: 0,
  clarity: 0,
  eyeEnhance: 0,
  teethWhitening: 0,
  shadowReduction: 0,
  faceLighting: 0,
  brightness: 0,
  exposure: 0,
  highlights: 0,
  shadows: 0,
  contrast: 0,
  studioLighting: "none",
  lightingIntensity: 45,
  selectiveMode: false,
  brushMode: "add",
  brushSize: 36,
  showBrushOverlay: true,
};

export const STUDIO_LIGHTING_PRESETS: Array<{ id: StudioLightingPreset; label: string }> = [
  { id: "none", label: "None" },
  { id: "soft_key", label: "Soft Key" },
  { id: "rembrandt", label: "Rembrandt" },
  { id: "butterfly", label: "Butterfly" },
  { id: "rim_glow", label: "Rim Glow" },
  { id: "golden_hour", label: "Golden Hour" },
];

export const AI_RETOUCH_PRESETS: string[] = [
  "Subtle editorial blemish cleanup while keeping 100% real pores and skin texture",
  "Brighten catchlights in eyes and lift harsh shadows under eyes naturally",
  "Balance soft studio key lighting across face without altering facial structure",
  "Reduce redness and minor spots evenly while preserving authentic skin grain",
];

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

/**
 * Estimates whether a pixel lies inside a natural human skin-tone gamut
 * using combined RGB & YCbCr thresholds so hair, eyes, lips, and backgrounds
 * remain largely untouched during frequency-separation smoothing.
 */
function skinConfidence(r: number, g: number, b: number): number {
  if (r < 45 || g < 22 || b < 15) return 0;
  const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
  const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
  if (cb < 74 || cb > 132 || cr < 130 || cr > 178) return 0;

  // Smooth bell-like falloff near gamut edges to prevent harsh transitions
  const cbDist = Math.abs(cb - 103) / 29;
  const crDist = Math.abs(cr - 154) / 24;
  const d = Math.max(cbDist, crDist);
  if (d >= 1) return 0;
  return Math.max(0, Math.min(1, 1 - d * d * 0.85));
}

function fastSeparableBoxBlurRgb(
  src: Uint8ClampedArray,
  w: number,
  h: number,
  radius: number
): Float32Array {
  const len = w * h * 3;
  const temp = new Float32Array(len);
  const out = new Float32Array(len);
  const r = Math.max(1, Math.min(14, Math.round(radius)));

  // Horizontal pass
  for (let y = 0; y < h; y++) {
    let sr = 0;
    let sg = 0;
    let sb = 0;
    const row = y * w;
    for (let x = -r; x <= r; x++) {
      const cx = x < 0 ? 0 : x >= w ? w - 1 : x;
      const i = (row + cx) * 4;
      sr += src[i];
      sg += src[i + 1];
      sb += src[i + 2];
    }
    const win = r * 2 + 1;
    for (let x = 0; x < w; x++) {
      const o = (row + x) * 3;
      temp[o] = sr / win;
      temp[o + 1] = sg / win;
      temp[o + 2] = sb / win;

      const xOut = x - r;
      const xIn = x + r + 1;
      const iOut = (row + (xOut < 0 ? 0 : xOut)) * 4;
      const iIn = (row + (xIn >= w ? w - 1 : xIn)) * 4;
      sr += src[iIn] - src[iOut];
      sg += src[iIn + 1] - src[iOut + 1];
      sb += src[iIn + 2] - src[iOut + 2];
    }
  }

  // Vertical pass
  for (let x = 0; x < w; x++) {
    let sr = 0;
    let sg = 0;
    let sb = 0;
    for (let y = -r; y <= r; y++) {
      const cy = y < 0 ? 0 : y >= h ? h - 1 : y;
      const o = (cy * w + x) * 3;
      sr += temp[o];
      sg += temp[o + 1];
      sb += temp[o + 2];
    }
    const win = r * 2 + 1;
    for (let y = 0; y < h; y++) {
      const o = (y * w + x) * 3;
      out[o] = sr / win;
      out[o + 1] = sg / win;
      out[o + 2] = sb / win;

      const yOut = y - r;
      const yIn = y + r + 1;
      const oOut = ((yOut < 0 ? 0 : yOut) * w + x) * 3;
      const oIn = ((yIn >= h ? h - 1 : yIn) * w + x) * 3;
      sr += temp[oIn] - temp[oOut];
      sg += temp[oIn + 1] - temp[oOut + 1];
      sb += temp[oIn + 2] - temp[oOut + 2];
    }
  }

  return out;
}

export function hasActiveRetouchAdjustments(s: PortraitRetouchSettings): boolean {
  return (
    s.blemishReduction > 0 ||
    s.skinSmoothing > 0 ||
    s.wrinkleReduction > 0 ||
    s.skinToneShift !== 0 ||
    s.clarity > 0 ||
    s.eyeEnhance > 0 ||
    s.teethWhitening > 0 ||
    s.shadowReduction > 0 ||
    s.faceLighting !== 0 ||
    s.brightness !== 0 ||
    s.exposure !== 0 ||
    s.highlights !== 0 ||
    s.shadows !== 0 ||
    s.contrast !== 0 ||
    s.studioLighting !== "none"
  );
}

/**
 * Renders non-destructive portrait retouching on a Canvas 2D buffer using:
 * - Frequency-separation skin smoothing preserving authentic pores/texture
 * - Local outlier blemish/redness reduction inside skin zones
 * - Edge-aware clarity & eye-area micro-detail enhancement
 * - Professional lighting curves & directional studio lighting modifiers
 * - Optional selective brush mask restricting edits to painted regions
 */
export async function renderPortraitRetouch(
  targetCanvas: HTMLCanvasElement,
  sourceDataUrl: string,
  maskDataUrl: string | null,
  settings: PortraitRetouchSettings,
  faceRegions: FaceProtectionRegion[],
  maxDimension?: number
): Promise<void> {
  const srcImg = await loadImageElement(sourceDataUrl);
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

  ctx.drawImage(srcImg, 0, 0, w, h);

  const anyEdit = hasActiveRetouchAdjustments(settings);
  let maskPixels: Uint8ClampedArray | null = null;

  if (maskDataUrl && settings.selectiveMode) {
    const maskImg = await loadImageElement(maskDataUrl);
    const mc = document.createElement("canvas");
    mc.width = w;
    mc.height = h;
    const mCtx = mc.getContext("2d", { willReadFrequently: true });
    if (mCtx) {
      mCtx.filter = "blur(2.5px)";
      mCtx.drawImage(maskImg, 0, 0, w, h);
      maskPixels = mCtx.getImageData(0, 0, w, h).data;
    }
  }

  if (anyEdit && settings.masterIntensity > 0) {
    const imgData = ctx.getImageData(0, 0, w, h);
    const src = new Uint8ClampedArray(imgData.data);
    const out = imgData.data;

    const needLowFreq =
      settings.skinSmoothing > 0 ||
      settings.blemishReduction > 0 ||
      settings.wrinkleReduction > 0 ||
      settings.clarity > 0 ||
      settings.eyeEnhance > 0;

    // Fine radius for micro-blemishes & clarity, broader radius for even skin tones & soft lines
    const lowFine = needLowFreq
      ? fastSeparableBoxBlurRgb(src, w, h, Math.max(2, Math.round(Math.min(w, h) * 0.0045)))
      : null;
    const lowBroad =
      settings.skinSmoothing > 0 ||
      settings.blemishReduction > 0 ||
      settings.wrinkleReduction > 0
        ? fastSeparableBoxBlurRgb(src, w, h, Math.max(5, Math.round(Math.min(w, h) * 0.014)))
        : null;

    // Determine primary face anchor for subtle facial fill, eye-zone & mouth-zone enhancement
    const primaryFace = faceRegions[0];
    const fCx = primaryFace ? primaryFace.x + primaryFace.width / 2 : 0.5;
    const fCy = primaryFace ? primaryFace.y + primaryFace.height / 2 : 0.34;
    const fRx = primaryFace ? Math.max(0.08, primaryFace.width * 0.65) : 0.24;
    const fRy = primaryFace ? Math.max(0.1, primaryFace.height * 0.68) : 0.26;
    const eyeCy = primaryFace ? primaryFace.y + primaryFace.height * 0.38 : fCy - 0.04;
    const mouthCy = primaryFace ? primaryFace.y + primaryFace.height * 0.72 : fCy + 0.08;

    const masterAmt = settings.masterIntensity / 100;
    const smoothAmt = settings.skinSmoothing / 100;
    const wrinkleAmt = settings.wrinkleReduction / 100;
    const blemishAmt = settings.blemishReduction / 100;
    const skinToneAmt = settings.skinToneShift / 50;
    const textureKeep = Math.max(0.18, settings.texturePreserve / 100);
    const clarityAmt = (settings.clarity / 100) * 0.85;
    const eyeAmt = settings.eyeEnhance / 100;
    const teethAmt = settings.teethWhitening / 100;
    const shadowRedAmt = settings.shadowReduction / 100;
    const faceLightOffset = settings.faceLighting * 0.65;

    const brightnessOffset = settings.brightness * 1.1;
    const exposureMult = Math.pow(2, settings.exposure / 65);
    const contrastFactor = Math.pow((settings.contrast + 100) / 100, 1.35);
    const highlightAdj = settings.highlights / 100;
    const shadowAdj = settings.shadows / 100;

    for (let y = 0; y < h; y++) {
      const ny = y / h;
      const dyFace = (ny - fCy) / fRy;
      const dyEye = (ny - eyeCy) / Math.max(0.03, fRy * 0.3);
      const dyMouth = (ny - mouthCy) / Math.max(0.03, fRy * 0.26);

      for (let x = 0; x < w; x++) {
        const p = y * w + x;
        const idx = p * 4;
        const o3 = p * 3;

        let regionWeight = masterAmt;
        if (settings.selectiveMode) {
          const mv = maskPixels ? maskPixels[idx] / 255 : 0;
          regionWeight *= mv;
        }
        if (regionWeight <= 0.004) continue;

        const or = src[idx];
        const og = src[idx + 1];
        const ob = src[idx + 2];

        let r = or;
        let g = og;
        let b = ob;

        const lum = 0.299 * or + 0.587 * og + 0.114 * ob;
        const skinW =
          smoothAmt > 0 || blemishAmt > 0 || wrinkleAmt > 0 || skinToneAmt !== 0
            ? skinConfidence(or, og, ob)
            : 0;

        // 1. Frequency-separation skin smoothing (keeps pores, edges & facial structure!)
        if (smoothAmt > 0 && lowBroad && lowFine && skinW > 0.01) {
          const lr = lowBroad[o3];
          const lg = lowBroad[o3 + 1];
          const lb = lowBroad[o3 + 2];
          const lowLum = 0.299 * lr + 0.587 * lg + 0.114 * lb;
          const edgeDiff = Math.abs(lum - lowLum);
          // Protect strong edges (eyes, brows, nostrils, lips, hairlines)
          const edgeGuard = edgeDiff < 18 ? 1 : edgeDiff < 38 ? 1 - (edgeDiff - 18) / 20 : 0;
          const wSmooth = skinW * edgeGuard * smoothAmt * 0.72;

          if (wSmooth > 0.005) {
            // Retain genuine pore high-frequency detail
            const hfR = or - lowFine[o3];
            const hfG = og - lowFine[o3 + 1];
            const hfB = ob - lowFine[o3 + 2];
            const targetR = lr + hfR * textureKeep;
            const targetG = lg + hfG * textureKeep;
            const targetB = lb + hfB * textureKeep;
            r += (targetR - r) * wSmooth;
            g += (targetG - g) * wSmooth;
            b += (targetB - b) * wSmooth;
          }
        }

        // 2. Temporary blemish / acne spot / redness healing inside skin
        if (blemishAmt > 0 && lowBroad && skinW > 0.05) {
          const br = lowBroad[o3];
          const bg = lowBroad[o3 + 1];
          const bb = lowBroad[o3 + 2];
          const broadLum = 0.299 * br + 0.587 * bg + 0.114 * bb;
          const localRedness = r - g - (br - bg);
          const darkerSpot = broadLum - lum;

          if (darkerSpot > 5 && darkerSpot < 42) {
            const spotStrength = Math.min(1, (darkerSpot - 5) / 22) * skinW * blemishAmt * 0.8;
            r += (br - r) * spotStrength;
            g += (bg - g) * spotStrength;
            b += (bb - b) * spotStrength;
          }
          if (localRedness > 6 && localRedness < 40) {
            const redStrength = Math.min(1, (localRedness - 6) / 20) * skinW * blemishAmt * 0.65;
            r += (br - r) * redStrength;
            g += (bg - g) * redStrength;
          }
        }

        // 2b. Subtle wrinkle/fine-line crease softening (lifts narrow darker creases inside skin without blurring edges)
        if (wrinkleAmt > 0 && lowBroad && lowFine && skinW > 0.12) {
          const broadLum = 0.299 * lowBroad[o3] + 0.587 * lowBroad[o3 + 1] + 0.114 * lowBroad[o3 + 2];
          const fineDiff = broadLum - lum;
          if (fineDiff > 3 && fineDiff < 28) {
            const wLift = Math.min(1, (fineDiff - 3) / 14) * skinW * wrinkleAmt * 0.55;
            r += (lowBroad[o3] - r) * wLift;
            g += (lowBroad[o3 + 1] - g) * wLift;
            b += (lowBroad[o3 + 2] - b) * wLift;
          }
        }

        // 2c. Natural skin tone warmth/coolness balance
        if (skinToneAmt !== 0 && skinW > 0.08) {
          const shift = skinW * skinToneAmt;
          r += shift * 14;
          g += shift * 4;
          b -= shift * 11;
        }

        // 3. Portrait clarity (edge-aware local contrast)
        if (clarityAmt > 0 && lowFine) {
          const dR = or - lowFine[o3];
          const dG = og - lowFine[o3 + 1];
          const dB = ob - lowFine[o3 + 2];
          const midWeight = 1 - Math.abs(lum / 127.5 - 1);
          const amt = clarityAmt * (0.4 + 0.6 * midWeight);
          r += dR * amt;
          g += dG * amt;
          b += dB * amt;
        }

        const nx = x / w;
        const dxFace = (nx - fCx) / fRx;
        const faceDist2 = dxFace * dxFace + dyFace * dyFace;

        // 4. Eye & facial detail enhancement (gentle upper-face micro-sharpen & iris/catchlight lift)
        if (eyeAmt > 0 && lowFine) {
          const eyeZone = Math.exp(-(dxFace * dxFace * 1.4 + dyEye * dyEye));
          if (eyeZone > 0.08) {
            const dR = or - lowFine[o3];
            const dG = og - lowFine[o3 + 1];
            const dB = ob - lowFine[o3 + 2];
            const sharp = eyeZone * eyeAmt * 1.25;
            r += dR * sharp;
            g += dG * sharp;
            b += dB * sharp;
            // Very subtle catchlight sparkle only on bright eye highlights
            if (lum > 165) {
              const lift = eyeZone * eyeAmt * 18 * ((lum - 165) / 90);
              r += lift;
              g += lift;
              b += lift;
            }
          }
        }

        // 4b. Teeth whitening (desaturates yellowing & brightens neutral bright pixels in lower mouth zone)
        if (teethAmt > 0 && lum > 135) {
          const mouthZone = Math.exp(-(dxFace * dxFace * 2.4 + dyMouth * dyMouth));
          const yellowCast = r - b;
          if (mouthZone > 0.1 && yellowCast > 4 && yellowCast < 65 && Math.abs(r - g) < 30) {
            const wTooth = mouthZone * teethAmt * 0.65;
            const grayTooth = Math.min(250, lum + 18 * teethAmt * mouthZone);
            r += (grayTooth - r) * wTooth;
            g += (grayTooth - g) * wTooth;
            b += (grayTooth + 6 * wTooth - b) * wTooth;
          }
        }

        // 5. Unwanted facial shadow lift (under-eyes, jawline shadows)
        if (shadowRedAmt > 0 && faceDist2 < 1.9) {
          const fZone = Math.max(0, 1 - faceDist2 / 1.9);
          const sMask = Math.pow(Math.max(0, 1 - lum / 170), 1.6);
          const lift = fZone * sMask * shadowRedAmt * 38;
          r += lift;
          g += lift;
          b += lift;
        }

        // 6. Facial fill lighting
        if (faceLightOffset !== 0 && faceDist2 < 2.2) {
          const fZone = Math.max(0, 1 - faceDist2 / 2.2);
          const fLift = fZone * fZone * faceLightOffset;
          r += fLift;
          g += fLift;
          b += fLift;
        }

        // 7. Professional lighting (Exposure, Highlights, Shadows, Brightness, Contrast)
        if (exposureMult !== 1) {
          r *= exposureMult;
          g *= exposureMult;
          b *= exposureMult;
        }

        const cLum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        if (highlightAdj !== 0) {
          const hw = Math.pow(Math.max(0, Math.min(1, cLum)), 2.2);
          const hDelta = hw * highlightAdj * 62;
          r += hDelta;
          g += hDelta;
          b += hDelta;
        }
        if (shadowAdj !== 0) {
          const sw = Math.pow(Math.max(0, Math.min(1, 1 - cLum)), 2.1);
          const sDelta = sw * shadowAdj * 58;
          r += sDelta;
          g += sDelta;
          b += sDelta;
        }

        if (brightnessOffset !== 0) {
          r += brightnessOffset;
          g += brightnessOffset;
          b += brightnessOffset;
        }
        if (contrastFactor !== 1) {
          r = (r - 128) * contrastFactor + 128;
          g = (g - 128) * contrastFactor + 128;
          b = (b - 128) * contrastFactor + 128;
        }

        out[idx] = clampByte(or + (r - or) * regionWeight);
        out[idx + 1] = clampByte(og + (g - og) * regionWeight);
        out[idx + 2] = clampByte(ob + (b - ob) * regionWeight);
      }
    }

    ctx.putImageData(imgData, 0, 0);

    // 8. Natural studio lighting modifier overlay
    if (settings.studioLighting !== "none" && settings.lightingIntensity > 0) {
      applyStudioLightingEffect(
        ctx,
        w,
        h,
        settings.studioLighting,
        (settings.lightingIntensity / 100) * masterAmt,
        faceRegions[0]
      );
    }
  }

  // Optional brush mask preview tint during selective retouching
  if (settings.selectiveMode && settings.showBrushOverlay && maskDataUrl) {
    const maskImg = await loadImageElement(maskDataUrl);
    const mc = document.createElement("canvas");
    mc.width = w;
    mc.height = h;
    const mCtx = mc.getContext("2d", { willReadFrequently: true });
    if (mCtx) {
      mCtx.drawImage(maskImg, 0, 0, w, h);
      const md = mCtx.getImageData(0, 0, w, h);
      const ov = mCtx.createImageData(w, h);
      for (let i = 0; i < md.data.length; i += 4) {
        const mv = md.data[i];
        if (mv < 20) continue;
        ov.data[i] = 56;
        ov.data[i + 1] = 189;
        ov.data[i + 2] = 248;
        ov.data[i + 3] = Math.round((mv / 255) * 85);
      }
      mCtx.putImageData(ov, 0, 0);
      ctx.drawImage(mc, 0, 0);
    }
  }
}

function applyStudioLightingEffect(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  preset: StudioLightingPreset,
  strength: number,
  primaryFace?: FaceProtectionRegion
): void {
  const fCx = (primaryFace ? primaryFace.x + primaryFace.width / 2 : 0.5) * w;
  const fCy = (primaryFace ? primaryFace.y + primaryFace.height / 2 : 0.34) * h;
  const maxDim = Math.max(w, h);

  ctx.save();
  if (preset === "soft_key") {
    ctx.globalCompositeOperation = "soft-light";
    const g = ctx.createRadialGradient(
      fCx - w * 0.14,
      fCy - h * 0.12,
      maxDim * 0.04,
      fCx,
      fCy,
      maxDim * 0.65
    );
    g.addColorStop(0, `rgba(255, 250, 240, ${(0.55 * strength).toFixed(3)})`);
    g.addColorStop(0.55, `rgba(255, 250, 240, ${(0.12 * strength).toFixed(3)})`);
    g.addColorStop(1, `rgba(18, 22, 32, ${(0.35 * strength).toFixed(3)})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  } else if (preset === "rembrandt") {
    ctx.globalCompositeOperation = "soft-light";
    const g = ctx.createLinearGradient(0, 0, w, h * 0.85);
    g.addColorStop(0, `rgba(255, 242, 220, ${(0.55 * strength).toFixed(3)})`);
    g.addColorStop(0.46, `rgba(255, 242, 220, ${(0.08 * strength).toFixed(3)})`);
    g.addColorStop(1, `rgba(10, 12, 18, ${(0.65 * strength).toFixed(3)})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  } else if (preset === "butterfly") {
    ctx.globalCompositeOperation = "soft-light";
    const g = ctx.createRadialGradient(
      fCx,
      Math.max(0, fCy - h * 0.22),
      maxDim * 0.03,
      fCx,
      fCy,
      maxDim * 0.56
    );
    g.addColorStop(0, `rgba(255, 253, 248, ${(0.65 * strength).toFixed(3)})`);
    g.addColorStop(0.55, `rgba(255, 253, 248, ${(0.1 * strength).toFixed(3)})`);
    g.addColorStop(1, `rgba(15, 16, 22, ${(0.32 * strength).toFixed(3)})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  } else if (preset === "rim_glow") {
    ctx.globalCompositeOperation = "screen";
    const gLeft = ctx.createRadialGradient(w * 0.04, fCy, 0, w * 0.04, fCy, maxDim * 0.45);
    gLeft.addColorStop(0, `rgba(190, 218, 255, ${(0.36 * strength).toFixed(3)})`);
    gLeft.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = gLeft;
    ctx.fillRect(0, 0, w, h);

    const gRight = ctx.createRadialGradient(w * 0.96, fCy - h * 0.05, 0, w * 0.96, fCy, maxDim * 0.42);
    gRight.addColorStop(0, `rgba(255, 225, 190, ${(0.3 * strength).toFixed(3)})`);
    gRight.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = gRight;
    ctx.fillRect(0, 0, w, h);
  } else if (preset === "golden_hour") {
    ctx.globalCompositeOperation = "soft-light";
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, `rgba(255, 196, 128, ${(0.58 * strength).toFixed(3)})`);
    g.addColorStop(0.55, `rgba(255, 218, 170, ${(0.22 * strength).toFixed(3)})`);
    g.addColorStop(1, `rgba(60, 42, 68, ${(0.28 * strength).toFixed(3)})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();
}
