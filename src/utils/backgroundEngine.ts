import type { FaceProtectionRegion } from "../types/studio";
import {
  BACKGROUND_PRESETS,
  type BackgroundEditSettings,
} from "../data/backgroundPresets";
import { loadImageElement } from "./imageEngine";

export interface SubjectCutoutResult {
  foregroundDataUrl: string;
  maskDataUrl: string;
  width: number;
  height: number;
  coveragePercent: number;
}

function clampByte(n: number): number {
  return n < 0 ? 0 : n > 255 ? 255 : Math.round(n);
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
 * Computes a local foreground/background segmentation mask using border color
 * sampling, flood-fill connectivity, hair-edge soft alpha feathering, color
 * spill suppression, and strict face-region identity locking.
 * Runs 100% locally in the browser with no external API call required.
 */
export async function separateSubjectLocally(
  sourceDataUrl: string,
  settings: Pick<
    BackgroundEditSettings,
    "sensitivity" | "edgeFeather" | "hairSoftness" | "spillSuppression"
  >,
  faceRegions: FaceProtectionRegion[],
  identityProtectionEnabled: boolean
): Promise<SubjectCutoutResult> {
  const img = await loadImageElement(sourceDataUrl);
  const maxDim = 960;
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

  const imageData = ctx.getImageData(0, 0, w, h);
  const data = imageData.data;

  // Step 1: Sample border pixels (top, left, right margins) to estimate background palette
  const sampleStep = Math.max(2, Math.floor(Math.min(w, h) / 48));
  const samples: Array<[number, number, number]> = [];
  for (let x = 0; x < w; x += sampleStep) {
    const topIdx = (2 * w + x) * 4;
    samples.push([data[topIdx], data[topIdx + 1], data[topIdx + 2]]);
  }
  for (let y = 0; y < Math.floor(h * 0.85); y += sampleStep) {
    const leftIdx = (y * w + 2) * 4;
    const rightIdx = (y * w + (w - 3)) * 4;
    samples.push([data[leftIdx], data[leftIdx + 1], data[leftIdx + 2]]);
    samples.push([data[rightIdx], data[rightIdx + 1], data[rightIdx + 2]]);
  }

  // Average background color + variance estimation
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  for (const [r, g, b] of samples) {
    sumR += r;
    sumG += g;
    sumB += b;
  }
  const bgR = sumR / Math.max(1, samples.length);
  const bgG = sumG / Math.max(1, samples.length);
  const bgB = sumB / Math.max(1, samples.length);

  // Build simple spatial protection helper for locked face regions (identity guard!)
  const lockedFaces = identityProtectionEnabled ? faceRegions.filter((f) => f.locked) : [];
  const isInsideProtectedFace = (px: number, py: number): boolean => {
    if (lockedFaces.length === 0) return false;
    const nx = px / w;
    const ny = py / h;
    for (const f of lockedFaces) {
      const cx = f.x + f.width / 2;
      const cy = f.y + f.height / 2;
      const rx = Math.max(0.01, f.width / 2);
      const ry = Math.max(0.01, f.height / 2);
      const dx = (nx - cx) / rx;
      const dy = (ny - cy) / ry;
      if (dx * dx + dy * dy <= 1.0) return true;
    }
    return false;
  };

  // Threshold tuned from user Sensitivity slider (10..95)
  const hardThreshold = 14 + (settings.sensitivity / 100) * 62;
  const softMargin = 10 + (settings.hairSoftness / 100) * 34;

  // Step 2: Distance to nearest border sample color for each pixel
  const minSampleColor = (r: number, g: number, b: number): number => {
    // Fast global mean check plus a strided sample subset for non-uniform backdrops
    let best = colorDist(r, g, b, bgR, bgG, bgB);
    const stride = Math.max(1, Math.floor(samples.length / 18));
    for (let s = 0; s < samples.length; s += stride) {
      const d = colorDist(r, g, b, samples[s][0], samples[s][1], samples[s][2]);
      if (d < best) best = d;
    }
    return best;
  };

  // Step 3: Flood-fill connected background starting from outer edges
  const visited = new Uint8Array(w * h);
  const bgMask = new Uint8Array(w * h); // 1 = background, 0 = foreground
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const trySeed = (x: number, y: number) => {
    const p = y * w + x;
    if (visited[p] || isInsideProtectedFace(x, y)) return;
    const idx = p * 4;
    const d = minSampleColor(data[idx], data[idx + 1], data[idx + 2]);
    if (d <= hardThreshold * 1.18) {
      visited[p] = 1;
      bgMask[p] = 1;
      queue[tail++] = p;
    }
  };

  for (let x = 0; x < w; x++) {
    trySeed(x, 0);
    trySeed(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    trySeed(0, y);
    trySeed(w - 1, y);
  }

  while (head < tail) {
    const p = queue[head++];
    const x = p % w;
    const y = (p - x) / w;
    const baseIdx = p * 4;
    const pr = data[baseIdx];
    const pg = data[baseIdx + 1];
    const pb = data[baseIdx + 2];

    const neighbors = [
      x > 0 ? p - 1 : -1,
      x < w - 1 ? p + 1 : -1,
      y > 0 ? p - w : -1,
      y < h - 1 ? p + w : -1,
    ];

    for (const np of neighbors) {
      if (np < 0 || visited[np]) continue;
      const nx = np % w;
      const ny = (np - nx) / w;
      if (isInsideProtectedFace(nx, ny)) {
        visited[np] = 1;
        continue;
      }
      const nIdx = np * 4;
      const nr = data[nIdx];
      const ng = data[nIdx + 1];
      const nb = data[nIdx + 2];
      const globalDist = minSampleColor(nr, ng, nb);
      const localDist = colorDist(nr, ng, nb, pr, pg, pb);
      if (globalDist <= hardThreshold && localDist <= hardThreshold * 0.85) {
        visited[np] = 1;
        bgMask[np] = 1;
        queue[tail++] = np;
      }
    }
  }

  // Step 4: Build continuous alpha matte (preserving fine hair edge softness!)
  const alpha = new Float32Array(w * h);
  for (let p = 0; p < w * h; p++) {
    if (bgMask[p] === 0) {
      alpha[p] = 1;
    } else {
      const idx = p * 4;
      const d = minSampleColor(data[idx], data[idx + 1], data[idx + 2]);
      if (d > hardThreshold * 0.72 && settings.hairSoftness > 0) {
        const t = (d - hardThreshold * 0.72) / Math.max(1, softMargin);
        alpha[p] = Math.max(0, Math.min(1, t * 0.65));
      } else {
        alpha[p] = 0;
      }
    }
  }

  // Step 5: Separable box feathering along transition boundaries
  const featherRadius = Math.round((settings.edgeFeather / 100) * 4);
  let refinedAlpha: Float32Array = alpha;
  if (featherRadius > 0) {
    refinedAlpha = blurAlphaChannel(alpha, w, h, featherRadius);
  }

  // Step 6: Strictly lock protected face pixels at alpha = 1.0 (Identity Preservation)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (isInsideProtectedFace(x, y)) {
        refinedAlpha[y * w + x] = 1;
      }
    }
  }

  // Step 7: Apply alpha matte + optional edge color spill suppression
  const spillAmount = settings.spillSuppression / 100;
  const fgCanvas = document.createElement("canvas");
  fgCanvas.width = w;
  fgCanvas.height = h;
  const fgCtx = fgCanvas.getContext("2d");
  if (!fgCtx) throw new Error("Foreground canvas unavailable.");
  const fgData = fgCtx.createImageData(w, h);

  const maskCanvas = document.createElement("canvas");
  maskCanvas.width = w;
  maskCanvas.height = h;
  const maskCtx = maskCanvas.getContext("2d");
  if (!maskCtx) throw new Error("Mask canvas unavailable.");
  const maskData = maskCtx.createImageData(w, h);

  let fgPixels = 0;
  for (let p = 0; p < w * h; p++) {
    const idx = p * 4;
    const a = refinedAlpha[p];
    if (a > 0.25) fgPixels++;

    let r = data[idx];
    let g = data[idx + 1];
    let b = data[idx + 2];

    // Gentle spill suppression only on semi-transparent boundary/hair pixels
    if (spillAmount > 0 && a > 0.02 && a < 0.94) {
      const pull = (1 - a) * spillAmount * 0.6;
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      r = r + (lum - r) * pull - (bgR - lum) * pull * 0.35;
      g = g + (lum - g) * pull - (bgG - lum) * pull * 0.35;
      b = b + (lum - b) * pull - (bgB - lum) * pull * 0.35;
    }

    const byteA = clampByte(a * 255);
    fgData.data[idx] = clampByte(r);
    fgData.data[idx + 1] = clampByte(g);
    fgData.data[idx + 2] = clampByte(b);
    fgData.data[idx + 3] = byteA;

    maskData.data[idx] = byteA;
    maskData.data[idx + 1] = byteA;
    maskData.data[idx + 2] = byteA;
    maskData.data[idx + 3] = 255;
  }

  fgCtx.putImageData(fgData, 0, 0);
  maskCtx.putImageData(maskData, 0, 0);

  return {
    foregroundDataUrl: fgCanvas.toDataURL("image/png"),
    maskDataUrl: maskCanvas.toDataURL("image/png"),
    width: w,
    height: h,
    coveragePercent: Math.round((fgPixels / Math.max(1, w * h)) * 100),
  };
}

function blurAlphaChannel(
  src: Float32Array,
  w: number,
  h: number,
  radius: number
): Float32Array {
  const temp = new Float32Array(src.length);
  const out = new Float32Array(src.length);
  const win = radius * 2 + 1;

  // Horizontal pass
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      let sum = 0;
      for (let k = -radius; k <= radius; k++) {
        const sx = Math.max(0, Math.min(w - 1, x + k));
        sum += src[row + sx];
      }
      temp[row + x] = sum / win;
    }
  }

  // Vertical pass
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) {
      let sum = 0;
      for (let k = -radius; k <= radius; k++) {
        const sy = Math.max(0, Math.min(h - 1, y + k));
        sum += temp[sy * w + x];
      }
      out[y * w + x] = sum / win;
    }
  }

  return out;
}

/**
 * Composites the selected background (transparent, preset, or custom photo)
 * with blur, brightness, contrast, position X/Y, scale, and lighting adjustments
 * behind the separated foreground subject while keeping the face identity intact.
 */
export async function renderBackgroundComposition(
  targetCanvas: HTMLCanvasElement,
  foregroundDataUrl: string,
  settings: BackgroundEditSettings,
  outputW: number,
  outputH: number,
  maxDimension?: number
): Promise<void> {
  let w = outputW;
  let h = outputH;
  if (maxDimension && Math.max(w, h) > maxDimension) {
    const scale = maxDimension / Math.max(w, h);
    w = Math.max(1, Math.round(w * scale));
    h = Math.max(1, Math.round(h * scale));
  }

  targetCanvas.width = w;
  targetCanvas.height = h;
  const ctx = targetCanvas.getContext("2d");
  if (!ctx) return;

  ctx.clearRect(0, 0, w, h);

  const preset =
    BACKGROUND_PRESETS.find((p) => p.id === settings.presetId) || BACKGROUND_PRESETS[0];

  const hasCustomBg = Boolean(settings.customImageUrl);
  const isTransparent = !hasCustomBg && preset.kind === "transparent";

  // Draw background layer with blur, brightness, contrast, scale, position & temp
  if (!isTransparent) {
    const bgCanvas = document.createElement("canvas");
    bgCanvas.width = w;
    bgCanvas.height = h;
    const bCtx = bgCanvas.getContext("2d");
    if (bCtx) {
      bCtx.save();
      const brightVal = Math.max(0.2, 1 + settings.brightness / 100);
      const contrastVal = Math.max(0.2, 1 + settings.contrast / 100);
      const blurPx = (settings.blur / 100) * Math.max(w, h) * 0.032;
      bCtx.filter = `blur(${blurPx.toFixed(1)}px) brightness(${brightVal.toFixed(
        2
      )}) contrast(${contrastVal.toFixed(2)})`;

      const scaleFactor = Math.max(0.6, settings.scale / 100);
      const tx = (settings.offsetX / 100) * w;
      const ty = (settings.offsetY / 100) * h;

      bCtx.translate(w / 2 + tx, h / 2 + ty);
      bCtx.scale(scaleFactor, scaleFactor);
      bCtx.translate(-w / 2, -h / 2);

      const activeImgUrl = settings.customImageUrl || preset.imageUrl;
      if (activeImgUrl) {
        const bgImg = await loadImageElement(activeImgUrl);
        drawCover(bCtx, bgImg, w, h);
      } else if (preset.kind === "solid" && preset.color) {
        bCtx.fillStyle = preset.color;
        bCtx.fillRect(-w * 0.5, -h * 0.5, w * 2, h * 2);
      } else if (preset.kind === "gradient" && preset.colors) {
        const grad = bCtx.createLinearGradient(0, 0, w * 0.35, h);
        grad.addColorStop(0, preset.colors[0]);
        grad.addColorStop(1, preset.colors[1]);
        bCtx.fillStyle = grad;
        bCtx.fillRect(-w * 0.5, -h * 0.5, w * 2, h * 2);
      } else if (preset.kind === "bokeh" && preset.colors) {
        const grad = bCtx.createLinearGradient(0, 0, w * 0.4, h);
        grad.addColorStop(0, preset.colors[0]);
        grad.addColorStop(1, preset.colors[1]);
        bCtx.fillStyle = grad;
        bCtx.fillRect(-w * 0.5, -h * 0.5, w * 2, h * 2);
        drawProceduralBokeh(bCtx, w, h);
      }

      bCtx.restore();

      // Lighting warmth/coolness wash on background
      if (settings.lightingTemp !== 0) {
        bCtx.save();
        const alpha = (Math.abs(settings.lightingTemp) / 100) * 0.28;
        bCtx.fillStyle =
          settings.lightingTemp > 0
            ? `rgba(255, 168, 76, ${alpha.toFixed(3)})`
            : `rgba(82, 160, 255, ${alpha.toFixed(3)})`;
        bCtx.fillRect(0, 0, w, h);
        bCtx.restore();
      }

      ctx.drawImage(bgCanvas, 0, 0);
    }
  }

  // Draw protected foreground subject on top
  const fgImg = await loadImageElement(foregroundDataUrl);
  ctx.drawImage(fgImg, 0, 0, w, h);

  // Subtle ambient rim-lighting match around the scene
  if (!isTransparent && settings.lightingMatch > 0 && settings.lightingTemp !== 0) {
    ctx.save();
    ctx.globalCompositeOperation = "soft-light";
    const matchAlpha = (settings.lightingMatch / 100) * 0.16;
    ctx.fillStyle =
      settings.lightingTemp > 0
        ? `rgba(255, 194, 120, ${matchAlpha.toFixed(3)})`
        : `rgba(120, 185, 255, ${matchAlpha.toFixed(3)})`;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  tw: number,
  th: number
): void {
  const ir = img.naturalWidth / Math.max(1, img.naturalHeight);
  const tr = tw / Math.max(1, th);
  let dw = tw;
  let dh = th;
  let dx = 0;
  let dy = 0;
  if (ir > tr) {
    dw = th * ir;
    dx = (tw - dw) / 2;
  } else {
    dh = tw / ir;
    dy = (th - dh) / 2;
  }
  ctx.drawImage(img, dx, dy, dw, dh);
}

function drawProceduralBokeh(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const orbs = [
    { x: 0.16, y: 0.22, r: 0.14, c: "rgba(251, 191, 36, 0.34)" },
    { x: 0.82, y: 0.18, r: 0.18, c: "rgba(245, 158, 11, 0.28)" },
    { x: 0.24, y: 0.68, r: 0.12, c: "rgba(253, 224, 71, 0.22)" },
    { x: 0.74, y: 0.62, r: 0.16, c: "rgba(234, 88, 12, 0.24)" },
    { x: 0.52, y: 0.15, r: 0.11, c: "rgba(255, 237, 213, 0.2)" },
    { x: 0.9, y: 0.82, r: 0.13, c: "rgba(251, 146, 60, 0.22)" },
  ];
  const ref = Math.max(w, h);
  for (const orb of orbs) {
    const cx = orb.x * w;
    const cy = orb.y * h;
    const rad = orb.r * ref;
    const g = ctx.createRadialGradient(cx, cy, rad * 0.1, cx, cy, rad);
    g.addColorStop(0, orb.c);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();
  }
}
