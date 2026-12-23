import type {
  CropRect,
  FaceProtectionRegion,
  ImageAdjustments,
  SelectionRect,
  StudioLayer,
  TransformState,
} from "../types/studio";
import { FILTER_PRESETS } from "../data/presets";

const imageCache = new Map<string, Promise<HTMLImageElement>>();

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  if (!src) {
    return Promise.reject(new Error("Missing image source"));
  }
  const cached = imageCache.get(src);
  if (cached) return cached;

  const promise = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => {
      imageCache.delete(src);
      reject(new Error("Failed to decode image."));
    };
    img.src = src;
  });

  if (imageCache.size > 40) {
    const firstKey = imageCache.keys().next().value;
    if (firstKey) imageCache.delete(firstKey);
  }
  imageCache.set(src, promise);
  return promise;
}

export function computeEffectiveAdjustments(
  base: ImageAdjustments,
  filterId: string,
  filterStrength: number,
  customPresets: Array<{ id: string; adjustments: Partial<ImageAdjustments> }> = []
): ImageAdjustments {
  const preset =
    FILTER_PRESETS.find((f) => f.id === filterId) ||
    customPresets.find((f) => f.id === filterId);
  if (!preset || filterId === "original" || filterStrength <= 0) {
    return base;
  }
  const w = Math.max(0, Math.min(1, filterStrength / 100));
  const merge = (key: keyof ImageAdjustments): number => {
    const add = preset.adjustments[key] ?? 0;
    const min =
      key === "sharpness" ||
      key === "clarity" ||
      key === "blur" ||
      key === "vignette" ||
      key === "grain"
        ? 0
        : key === "hue"
          ? -180
          : key === "gamma"
            ? -50
            : -100;
    const max = key === "hue" ? 180 : key === "gamma" ? 50 : 100;
    return Math.max(min, Math.min(max, Math.round((base[key] ?? 0) + add * w)));
  };
  return {
    exposure: merge("exposure"),
    contrast: merge("contrast"),
    brightness: merge("brightness"),
    highlights: merge("highlights"),
    shadows: merge("shadows"),
    whites: merge("whites"),
    blacks: merge("blacks"),
    saturation: merge("saturation"),
    vibrance: merge("vibrance"),
    temperature: merge("temperature"),
    tint: merge("tint"),
    hue: merge("hue"),
    gamma: merge("gamma"),
    sharpness: merge("sharpness"),
    clarity: merge("clarity"),
    blur: merge("blur"),
    vignette: merge("vignette"),
    grain: merge("grain"),
  };
}

function clampByte(n: number): number {
  return n < 0 ? 0 : n > 255 ? 255 : Math.round(n);
}

/**
 * Applies non-destructive pixel adjustments (exposure, brightness, contrast,
 * highlights, shadows, saturation, vibrance, temperature, tint, sharpness)
 * directly to a Canvas 2D context.
 */
export function applyPixelAdjustments(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  adj: ImageAdjustments
): void {
  const hasTone =
    adj.exposure !== 0 ||
    adj.brightness !== 0 ||
    adj.contrast !== 0 ||
    adj.highlights !== 0 ||
    adj.shadows !== 0 ||
    (adj.whites ?? 0) !== 0 ||
    (adj.blacks ?? 0) !== 0 ||
    adj.saturation !== 0 ||
    adj.vibrance !== 0 ||
    adj.temperature !== 0 ||
    adj.tint !== 0 ||
    (adj.hue ?? 0) !== 0 ||
    (adj.gamma ?? 0) !== 0 ||
    (adj.grain ?? 0) > 0;

  if (hasTone) {
    const imageData = ctx.getImageData(0, 0, width, height);
    const data = imageData.data;

    const expMul = Math.pow(2, adj.exposure / 65);
    const brightOffset = adj.brightness * 1.45;
    const contrastFactor = Math.pow((adj.contrast + 100) / 100, 1.55);
    const satMul = 1 + adj.saturation / 100;
    const vibStrength = adj.vibrance / 100;
    const tempR = adj.temperature * 0.65;
    const tempB = -adj.temperature * 0.65;
    const tintG = -adj.tint * 0.45;
    const tintRB = adj.tint * 0.25;
    const hlShift = adj.highlights * 0.55;
    const shShift = adj.shadows * 0.65;
    const whitesShift = (adj.whites ?? 0) * 0.6;
    const blacksShift = (adj.blacks ?? 0) * 0.6;
    const gammaExp = (adj.gamma ?? 0) === 0 ? 1 : Math.pow(2, -(adj.gamma ?? 0) / 50);
    const hueRad = ((adj.hue ?? 0) * Math.PI) / 180;
    const cosH = Math.cos(hueRad);
    const sinH = Math.sin(hueRad);
    const grainAmt = (adj.grain ?? 0) * 0.45;

    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] === 0) continue;

      let r = data[i];
      let g = data[i + 1];
      let b = data[i + 2];

      // Exposure & brightness
      r = r * expMul + brightOffset;
      g = g * expMul + brightOffset;
      b = b * expMul + brightOffset;

      // White balance: Temperature & Tint
      r += tempR + tintRB;
      g += tintG;
      b += tempB + tintRB;

      // Luminance for Highlights / Shadows / Whites / Blacks recovery
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      const clampedLum = Math.max(0, Math.min(1, lum));
      const shadowMask = (1 - clampedLum) * (1 - clampedLum);
      const highlightMask = clampedLum * clampedLum;
      const whitesMask = Math.pow(clampedLum, 4);
      const blacksMask = Math.pow(1 - clampedLum, 4);
      const tonalDelta =
        shShift * shadowMask +
        hlShift * highlightMask +
        whitesShift * whitesMask +
        blacksShift * blacksMask;
      r += tonalDelta;
      g += tonalDelta;
      b += tonalDelta;

      // Gamma curve
      if (gammaExp !== 1) {
        r = 255 * Math.pow(Math.max(0, Math.min(1, r / 255)), gammaExp);
        g = 255 * Math.pow(Math.max(0, Math.min(1, g / 255)), gammaExp);
        b = 255 * Math.pow(Math.max(0, Math.min(1, b / 255)), gammaExp);
      }

      // Contrast
      r = (r - 128) * contrastFactor + 128;
      g = (g - 128) * contrastFactor + 128;
      b = (b - 128) * contrastFactor + 128;

      // Hue rotation matrix
      if (hueRad !== 0) {
        const nr =
          r * (0.213 + cosH * 0.787 - sinH * 0.213) +
          g * (0.715 - cosH * 0.715 - sinH * 0.715) +
          b * (0.072 - cosH * 0.072 + sinH * 0.928);
        const ng =
          r * (0.213 - cosH * 0.213 + sinH * 0.143) +
          g * (0.715 + cosH * 0.285 + sinH * 0.14) +
          b * (0.072 - cosH * 0.072 - sinH * 0.283);
        const nb =
          r * (0.213 - cosH * 0.213 - sinH * 0.787) +
          g * (0.715 - cosH * 0.715 + sinH * 0.715) +
          b * (0.072 + cosH * 0.928 + sinH * 0.072);
        r = nr;
        g = ng;
        b = nb;
      }

      // Saturation & Vibrance
      const gray = 0.299 * r + 0.587 * g + 0.114 * b;
      if (vibStrength !== 0) {
        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        const curSat = maxC === 0 ? 0 : (maxC - minC) / maxC;
        const vibFactor = 1 + vibStrength * (1 - curSat);
        r = gray + (r - gray) * vibFactor;
        g = gray + (g - gray) * vibFactor;
        b = gray + (b - gray) * vibFactor;
      }
      if (satMul !== 1) {
        r = gray + (r - gray) * satMul;
        g = gray + (g - gray) * satMul;
        b = gray + (b - gray) * satMul;
      }

      // Subtle deterministic film grain
      if (grainAmt > 0) {
        const n = Math.sin(i * 12.9898 + width * 0.017) * 43758.5453;
        const rand = (n - Math.floor(n)) * 2 - 1;
        const delta = rand * grainAmt;
        r += delta;
        g += delta;
        b += delta;
      }

      data[i] = clampByte(r);
      data[i + 1] = clampByte(g);
      data[i + 2] = clampByte(b);
    }

    ctx.putImageData(imageData, 0, 0);
  }

  // Real 3x3 Unsharp convolution kernel for Sharpness + Clarity mid-tone boost
  const detailBoost =
    Math.min(1, adj.sharpness / 100) * 0.65 +
    Math.min(1, (adj.clarity ?? 0) / 100) * 0.42;
  if (detailBoost > 0.01) {
    applySharpenKernel(ctx, width, height, Math.min(0.95, detailBoost));
  }

  // Soft vignette radial gradient
  if (adj.vignette > 0) {
    const strength = (adj.vignette / 100) * 0.72;
    const cx = width / 2;
    const cy = height / 2;
    const outerRadius = Math.hypot(cx, cy);
    const grad = ctx.createRadialGradient(cx, cy, outerRadius * 0.36, cx, cy, outerRadius);
    grad.addColorStop(0, "rgba(0,0,0,0)");
    grad.addColorStop(1, `rgba(0,0,0,${strength.toFixed(3)})`);
    ctx.save();
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }
}

function applySharpenKernel(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  amount: number
): void {
  const srcData = ctx.getImageData(0, 0, width, height);
  const src = srcData.data;
  const out = new Uint8ClampedArray(src.length);
  const centerWeight = 1 + 4 * amount;
  const sideWeight = -amount;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      if (y === 0 || y === height - 1 || x === 0 || x === width - 1) {
        out[idx] = src[idx];
        out[idx + 1] = src[idx + 1];
        out[idx + 2] = src[idx + 2];
        out[idx + 3] = src[idx + 3];
        continue;
      }

      const up = idx - width * 4;
      const down = idx + width * 4;
      const left = idx - 4;
      const right = idx + 4;

      for (let c = 0; c < 3; c++) {
        const val =
          src[idx + c] * centerWeight +
          (src[up + c] + src[down + c] + src[left + c] + src[right + c]) * sideWeight;
        out[idx + c] = val < 0 ? 0 : val > 255 ? 255 : val;
      }
      out[idx + 3] = src[idx + 3];
    }
  }

  srcData.data.set(out);
  ctx.putImageData(srcData, 0, 0);
}

/**
 * Composites all visible layers, masks, text layers, transforms, and adjustments
 * into a target HTMLCanvasElement.
 */
export async function renderComposition(
  targetCanvas: HTMLCanvasElement,
  options: {
    width: number;
    height: number;
    layers: StudioLayer[];
    adjustments: ImageAdjustments;
    activeFilterId: string;
    filterStrength: number;
    transform: TransformState;
    originalOnly?: boolean;
    maxDimension?: number;
    showMaskOverlayLayerId?: string | null;
    customPresets?: Array<{ id: string; adjustments: Partial<ImageAdjustments> }>;
  }
): Promise<void> {
  const {
    width,
    height,
    layers,
    adjustments,
    activeFilterId,
    filterStrength,
    transform,
    originalOnly = false,
    maxDimension,
    showMaskOverlayLayerId = null,
    customPresets = [],
  } = options;

  let renderW = width;
  let renderH = height;
  if (maxDimension && Math.max(renderW, renderH) > maxDimension) {
    const scale = maxDimension / Math.max(renderW, renderH);
    renderW = Math.max(1, Math.round(renderW * scale));
    renderH = Math.max(1, Math.round(renderH * scale));
  }

  const rotated90 = transform.rotation % 180 !== 0;
  const outW = rotated90 ? renderH : renderW;
  const outH = rotated90 ? renderW : renderH;

  targetCanvas.width = outW;
  targetCanvas.height = outH;
  const ctx = targetCanvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return;

  ctx.clearRect(0, 0, outW, outH);

  // If comparing Original, draw only the bottom-most image layer without adjustments
  if (originalOnly) {
    const baseLayer = layers.find((l) => l.type === "image" && l.imageDataUrl);
    if (baseLayer?.imageDataUrl) {
      const img = await loadImageElement(baseLayer.imageDataUrl);
      ctx.save();
      drawTransformed(ctx, outW, outH, renderW, renderH, transform, () => {
        drawCoverOrContain(ctx, img, renderW, renderH);
      });
      ctx.restore();
    }
    return;
  }

  const effAdj = computeEffectiveAdjustments(
    adjustments,
    activeFilterId,
    filterStrength,
    customPresets
  );

  // Render composite stack onto an offscreen canvas first so adjustments & blur apply cleanly
  const stage = document.createElement("canvas");
  stage.width = renderW;
  stage.height = renderH;
  const sCtx = stage.getContext("2d", { willReadFrequently: true });
  if (!sCtx) return;

  for (const layer of layers) {
    if (!layer.visible) continue;
    sCtx.save();
    sCtx.globalAlpha = Math.max(0, Math.min(1, layer.opacity / 100));
    sCtx.globalCompositeOperation = layer.blendMode;

    if (layer.type === "text" && layer.textStyle) {
      drawTextLayer(sCtx, renderW, renderH, layer);
      sCtx.restore();
      continue;
    }

    if (layer.type === "shape" && layer.shapeStyle) {
      drawShapeLayer(sCtx, renderW, renderH, layer);
      sCtx.restore();
      continue;
    }

    if (layer.type === "sticker" && layer.stickerStyle) {
      drawStickerLayer(sCtx, renderW, renderH, layer);
      sCtx.restore();
      continue;
    }

    if (!layer.imageDataUrl) {
      sCtx.restore();
      continue;
    }

    const img = await loadImageElement(layer.imageDataUrl);

    if (layer.maskEnabled && layer.maskDataUrl) {
      const maskImg = await loadImageElement(layer.maskDataUrl);
      const masked = document.createElement("canvas");
      masked.width = renderW;
      masked.height = renderH;
      const mCtx = masked.getContext("2d");
      if (mCtx) {
        if (layer.type === "paint") {
          mCtx.drawImage(img, 0, 0, renderW, renderH);
        } else {
          drawCoverOrContain(mCtx, img, renderW, renderH);
        }
        // Apply grayscale mask via alpha luminance
        const alphaCanvas = document.createElement("canvas");
        alphaCanvas.width = renderW;
        alphaCanvas.height = renderH;
        const aCtx = alphaCanvas.getContext("2d", { willReadFrequently: true });
        if (aCtx) {
          aCtx.drawImage(maskImg, 0, 0, renderW, renderH);
          const aData = aCtx.getImageData(0, 0, renderW, renderH);
          for (let i = 0; i < aData.data.length; i += 4) {
            const lum = aData.data[i];
            aData.data[i + 3] = lum;
          }
          aCtx.putImageData(aData, 0, 0);
          mCtx.globalCompositeOperation = "destination-in";
          mCtx.drawImage(alphaCanvas, 0, 0);
        }
        sCtx.drawImage(masked, 0, 0);
      }
    } else if (layer.type === "paint") {
      sCtx.drawImage(img, 0, 0, renderW, renderH);
    } else {
      drawCoverOrContain(sCtx, img, renderW, renderH);
    }

    sCtx.restore();
  }

  // Apply non-destructive pixel adjustments
  applyPixelAdjustments(sCtx, renderW, renderH, effAdj);

  // Draw final stage onto target canvas with rotation/straighten/flip/blur
  ctx.save();
  if (effAdj.blur > 0) {
    const px = ((effAdj.blur / 100) * 14 * Math.max(renderW, renderH)) / 1200;
    ctx.filter = `blur(${px.toFixed(2)}px)`;
  }
  drawTransformed(ctx, outW, outH, renderW, renderH, transform, () => {
    ctx.drawImage(stage, 0, 0);
  });
  ctx.restore();

  // Optional rubylith overlay preview when editing a layer mask
  if (showMaskOverlayLayerId) {
    const maskLayer = layers.find((l) => l.id === showMaskOverlayLayerId && l.maskDataUrl);
    if (maskLayer?.maskDataUrl) {
      const maskImg = await loadImageElement(maskLayer.maskDataUrl);
      const overlay = document.createElement("canvas");
      overlay.width = renderW;
      overlay.height = renderH;
      const oCtx = overlay.getContext("2d", { willReadFrequently: true });
      if (oCtx) {
        oCtx.drawImage(maskImg, 0, 0, renderW, renderH);
        const oData = oCtx.getImageData(0, 0, renderW, renderH);
        for (let i = 0; i < oData.data.length; i += 4) {
          const hideStrength = 255 - oData.data[i];
          oData.data[i] = 229;
          oData.data[i + 1] = 72;
          oData.data[i + 2] = 77;
          oData.data[i + 3] = Math.round(hideStrength * 0.45);
        }
        oCtx.putImageData(oData, 0, 0);
        ctx.save();
        drawTransformed(ctx, outW, outH, renderW, renderH, transform, () => {
          ctx.drawImage(overlay, 0, 0);
        });
        ctx.restore();
      }
    }
  }
}

function drawTransformed(
  ctx: CanvasRenderingContext2D,
  outW: number,
  outH: number,
  stageW: number,
  stageH: number,
  transform: TransformState,
  draw: () => void
): void {
  ctx.translate(outW / 2, outH / 2);
  const totalRad = ((transform.rotation + transform.straighten) * Math.PI) / 180;
  ctx.rotate(totalRad);
  if (transform.straighten !== 0) {
    const rad = Math.abs((transform.straighten * Math.PI) / 180);
    const scaleBoost = Math.cos(rad) + (Math.max(stageW, stageH) / Math.min(stageW, stageH)) * Math.sin(rad);
    ctx.scale(scaleBoost, scaleBoost);
  }
  ctx.scale(transform.flipH ? -1 : 1, transform.flipV ? -1 : 1);
  ctx.translate(-stageW / 2, -stageH / 2);
  draw();
}

function drawCoverOrContain(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  targetW: number,
  targetH: number
): void {
  const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
  const targetRatio = targetW / Math.max(1, targetH);
  let dw = targetW;
  let dh = targetH;
  let dx = 0;
  let dy = 0;
  if (imgRatio > targetRatio) {
    dw = targetH * imgRatio;
    dx = (targetW - dw) / 2;
  } else {
    dh = targetW / imgRatio;
    dy = (targetH - dh) / 2;
  }
  ctx.drawImage(img, dx, dy, dw, dh);
}

function drawTextLayer(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  layer: StudioLayer
): void {
  const style = layer.textStyle;
  if (!style || !style.text.trim()) return;
  const fontScale = width / 1200;
  const fontSizePx = Math.max(12, Math.round(style.fontSize * fontScale));
  const italicPart = style.italic ? "italic " : "";
  ctx.font = `${italicPart}${style.fontWeight} ${fontSizePx}px "${style.fontFamily}", sans-serif`;
  ctx.fillStyle = style.color;
  ctx.textAlign = style.align;
  ctx.textBaseline = "middle";

  const x = style.x * width;
  const yCenter = style.y * height;
  ctx.save();
  ctx.translate(x, yCenter);
  if (style.rotation) {
    ctx.rotate((style.rotation * Math.PI) / 180);
  }

  if (style.shadow) {
    ctx.shadowColor = "rgba(0,0,0,0.65)";
    ctx.shadowBlur = Math.max(4, fontSizePx * 0.22);
    ctx.shadowOffsetY = Math.max(2, fontSizePx * 0.06);
  }

  const lines = style.text.split("\n");
  const lineH = fontSizePx * style.lineHeight;
  const startY = -((lines.length - 1) * lineH) / 2;

  lines.forEach((line, idx) => {
    const y = startY + idx * lineH;
    if (style.letterSpacing !== 0 && "letterSpacing" in ctx) {
      (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing =
        `${style.letterSpacing * fontScale}px`;
    }
    if ((style.strokeWidth ?? 0) > 0 && style.strokeColor) {
      ctx.lineWidth = Math.max(1, (style.strokeWidth ?? 0) * fontScale * 2);
      ctx.lineJoin = "round";
      ctx.strokeStyle = style.strokeColor;
      ctx.strokeText(line, 0, y);
    }
    ctx.fillText(line, 0, y);
  });
  ctx.restore();
}

function drawShapeLayer(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  layer: StudioLayer
): void {
  const s = layer.shapeStyle;
  if (!s) return;
  const cx = s.x * width;
  const cy = s.y * height;
  const sw = Math.max(8, s.width * width);
  const sh = Math.max(8, s.height * height);
  const hw = sw / 2;
  const hh = sh / 2;

  ctx.save();
  ctx.translate(cx, cy);
  if (s.rotation) ctx.rotate((s.rotation * Math.PI) / 180);

  ctx.fillStyle = s.fill;
  ctx.strokeStyle = s.stroke;
  ctx.lineWidth = Math.max(1, (s.strokeWidth * width) / 1000);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  ctx.beginPath();
  if (s.shapeType === "rect") {
    ctx.rect(-hw, -hh, sw, sh);
  } else if (s.shapeType === "rounded_rect") {
    const r = Math.min(hw, hh) * 0.25;
    ctx.moveTo(-hw + r, -hh);
    ctx.arcTo(hw, -hh, hw, hh, r);
    ctx.arcTo(hw, hh, -hw, hh, r);
    ctx.arcTo(-hw, hh, -hw, -hh, r);
    ctx.arcTo(-hw, -hh, hw, -hh, r);
    ctx.closePath();
  } else if (s.shapeType === "circle") {
    ctx.ellipse(0, 0, hw, hh, 0, 0, Math.PI * 2);
  } else if (s.shapeType === "triangle") {
    ctx.moveTo(0, -hh);
    ctx.lineTo(hw, hh);
    ctx.lineTo(-hw, hh);
    ctx.closePath();
  } else if (s.shapeType === "star") {
    const spikes = 5;
    for (let i = 0; i < spikes * 2; i++) {
      const angle = (i * Math.PI) / spikes - Math.PI / 2;
      const radX = i % 2 === 0 ? hw : hw * 0.45;
      const radY = i % 2 === 0 ? hh : hh * 0.45;
      const px = Math.cos(angle) * radX;
      const py = Math.sin(angle) * radY;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  } else if (s.shapeType === "line") {
    ctx.moveTo(-hw, 0);
    ctx.lineTo(hw, 0);
  } else if (s.shapeType === "arrow") {
    const headW = Math.min(sw * 0.35, sh * 0.85);
    const barH = sh * 0.34;
    ctx.moveTo(-hw, -barH / 2);
    ctx.lineTo(hw - headW, -barH / 2);
    ctx.lineTo(hw - headW, -hh);
    ctx.lineTo(hw, 0);
    ctx.lineTo(hw - headW, hh);
    ctx.lineTo(hw - headW, barH / 2);
    ctx.lineTo(-hw, barH / 2);
    ctx.closePath();
  } else if (s.shapeType === "heart") {
    ctx.moveTo(0, hh * 0.72);
    ctx.bezierCurveTo(-hw * 1.15, hh * 0.1, -hw * 1.05, -hh * 0.85, 0, -hh * 0.28);
    ctx.bezierCurveTo(hw * 1.05, -hh * 0.85, hw * 1.15, hh * 0.1, 0, hh * 0.72);
    ctx.closePath();
  }

  if (s.fillEnabled && s.shapeType !== "line") {
    ctx.fill();
  }
  if (s.strokeWidth > 0) {
    ctx.stroke();
  }
  ctx.restore();
}

function drawStickerLayer(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  layer: StudioLayer
): void {
  const st = layer.stickerStyle;
  if (!st) return;
  const cx = st.x * width;
  const cy = st.y * height;
  const size = Math.max(24, st.size * width);
  const r = size / 2;

  ctx.save();
  ctx.translate(cx, cy);
  if (st.rotation) ctx.rotate((st.rotation * Math.PI) / 180);

  if (st.showBadge) {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = st.badgeFill;
    ctx.fill();
    ctx.lineWidth = Math.max(1.5, size * 0.04);
    ctx.strokeStyle = "rgba(255,255,255,0.22)";
    ctx.stroke();
  }

  const s = r * 0.56;
  ctx.strokeStyle = st.color;
  ctx.fillStyle = st.color;
  ctx.lineWidth = Math.max(2, size * 0.075);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  ctx.beginPath();
  if (st.icon === "sparkle") {
    ctx.moveTo(0, -s);
    ctx.quadraticCurveTo(0, 0, s, 0);
    ctx.quadraticCurveTo(0, 0, 0, s);
    ctx.quadraticCurveTo(0, 0, -s, 0);
    ctx.quadraticCurveTo(0, 0, 0, -s);
    ctx.fill();
  } else if (st.icon === "camera") {
    ctx.rect(-s, -s * 0.6, s * 2, s * 1.3);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, s * 0.05, s * 0.42, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-s * 0.4, -s * 0.6);
    ctx.lineTo(-s * 0.25, -s * 0.9);
    ctx.lineTo(s * 0.25, -s * 0.9);
    ctx.lineTo(s * 0.4, -s * 0.6);
    ctx.stroke();
  } else if (st.icon === "crown") {
    ctx.moveTo(-s, s * 0.65);
    ctx.lineTo(-s, -s * 0.45);
    ctx.lineTo(-s * 0.35, s * 0.08);
    ctx.lineTo(0, -s * 0.72);
    ctx.lineTo(s * 0.35, s * 0.08);
    ctx.lineTo(s, -s * 0.45);
    ctx.lineTo(s, s * 0.65);
    ctx.closePath();
    ctx.fill();
  } else if (st.icon === "bolt") {
    ctx.moveTo(s * 0.15, -s);
    ctx.lineTo(-s * 0.65, s * 0.1);
    ctx.lineTo(-s * 0.05, s * 0.1);
    ctx.lineTo(-s * 0.15, s);
    ctx.lineTo(s * 0.65, -s * 0.1);
    ctx.lineTo(s * 0.05, -s * 0.1);
    ctx.closePath();
    ctx.fill();
  } else if (st.icon === "frame") {
    const c = s * 0.45;
    ctx.moveTo(-s, -s + c); ctx.lineTo(-s, -s); ctx.lineTo(-s + c, -s);
    ctx.moveTo(s - c, -s); ctx.lineTo(s, -s); ctx.lineTo(s, -s + c);
    ctx.moveTo(s, s - c); ctx.lineTo(s, s); ctx.lineTo(s - c, s);
    ctx.moveTo(-s + c, s); ctx.lineTo(-s, s); ctx.lineTo(-s, s - c);
    ctx.stroke();
  } else if (st.icon === "check_badge") {
    ctx.arc(0, 0, s * 0.92, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-s * 0.42, s * 0.04);
    ctx.lineTo(-s * 0.1, s * 0.36);
    ctx.lineTo(s * 0.48, -s * 0.32);
    ctx.stroke();
  } else if (st.icon === "pin") {
    ctx.arc(0, -s * 0.25, s * 0.56, Math.PI, 0, false);
    ctx.lineTo(0, s * 0.92);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -s * 0.25, s * 0.22, 0, Math.PI * 2);
    ctx.fill();
  } else if (st.icon === "sunburst") {
    ctx.arc(0, 0, s * 0.38, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * s * 0.62, Math.sin(a) * s * 0.62);
      ctx.lineTo(Math.cos(a) * s, Math.sin(a) * s);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/**
 * Generates a white=editable, black=protected PNG guidance mask from optional
 * selection rect and protected face regions.
 */
export function buildGuidanceMaskDataUrl(
  width: number,
  height: number,
  selection: SelectionRect | null,
  faceRegions: FaceProtectionRegion[],
  identityProtectionEnabled: boolean
): string | null {
  const hasFaces = identityProtectionEnabled && faceRegions.some((r) => r.locked);
  if (!selection && !hasFaces) return null;

  const canvas = document.createElement("canvas");
  canvas.width = Math.min(1024, width);
  canvas.height = Math.round((canvas.width / width) * height);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  if (selection) {
    // Black background (preserve), white inside selection (edit)
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#ffffff";
    const sx = selection.x * canvas.width;
    const sy = selection.y * canvas.height;
    const sw = selection.width * canvas.width;
    const sh = selection.height * canvas.height;
    if (selection.shape === "ellipse") {
      ctx.beginPath();
      ctx.ellipse(sx + sw / 2, sy + sh / 2, sw / 2, sh / 2, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillRect(sx, sy, sw, sh);
    }
  } else {
    // White everywhere (edit), punch black holes over protected faces
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  if (hasFaces) {
    ctx.fillStyle = "#000000";
    for (const face of faceRegions) {
      if (!face.locked) continue;
      const fx = face.x * canvas.width;
      const fy = face.y * canvas.height;
      const fw = face.width * canvas.width;
      const fh = face.height * canvas.height;
      ctx.beginPath();
      ctx.ellipse(fx + fw / 2, fy + fh / 2, fw / 2, fh / 2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return canvas.toDataURL("image/png");
}

/**
 * Composites original face pixels smoothly back onto an AI-edited image inside
 * feathered elliptical face-protection regions so the person's identity stays
 * 100% locked even on aggressive background or clothing edits.
 */
export async function compositeProtectedFaces(
  originalDataUrl: string,
  editedDataUrl: string,
  faceRegions: FaceProtectionRegion[]
): Promise<string> {
  const lockedRegions = faceRegions.filter((r) => r.locked);
  if (lockedRegions.length === 0) return editedDataUrl;

  const [origImg, editedImg] = await Promise.all([
    loadImageElement(originalDataUrl),
    loadImageElement(editedDataUrl),
  ]);

  const w = editedImg.naturalWidth;
  const h = editedImg.naturalHeight;
  const out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  const ctx = out.getContext("2d");
  if (!ctx) return editedDataUrl;

  // Base = AI edited result
  ctx.drawImage(editedImg, 0, 0, w, h);

  // Build feathered original face patch
  const patch = document.createElement("canvas");
  patch.width = w;
  patch.height = h;
  const pCtx = patch.getContext("2d");
  if (!pCtx) return editedDataUrl;

  drawCoverOrContain(pCtx, origImg, w, h);

  const mask = document.createElement("canvas");
  mask.width = w;
  mask.height = h;
  const mCtx = mask.getContext("2d");
  if (!mCtx) return editedDataUrl;

  for (const r of lockedRegions) {
    const cx = (r.x + r.width / 2) * w;
    const cy = (r.y + r.height / 2) * h;
    const rx = (r.width / 2) * w;
    const ry = (r.height / 2) * h;
    const maxR = Math.max(rx, ry);
    const inner = Math.max(0.1, 1 - Math.max(0.15, Math.min(0.65, r.feather)));

    mCtx.save();
    mCtx.translate(cx, cy);
    mCtx.scale(rx / maxR, ry / maxR);
    const grad = mCtx.createRadialGradient(0, 0, maxR * inner, 0, 0, maxR);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    mCtx.fillStyle = grad;
    mCtx.beginPath();
    mCtx.arc(0, 0, maxR, 0, Math.PI * 2);
    mCtx.fill();
    mCtx.restore();
  }

  pCtx.globalCompositeOperation = "destination-in";
  pCtx.drawImage(mask, 0, 0);

  ctx.drawImage(patch, 0, 0);
  return out.toDataURL("image/png");
}

/**
 * Attempts real browser-side FaceDetector API detection when supported,
 * otherwise returns null so the UI offers clear manual region placement.
 */
export async function detectFacesInImage(
  imageDataUrl: string
): Promise<{ regions: FaceProtectionRegion[]; supported: boolean }> {
  const img = await loadImageElement(imageDataUrl);
  const win = window as unknown as {
    FaceDetector?: new (opts?: { fastMode?: boolean; maxDetectedFaces?: number }) => {
      detect: (source: HTMLImageElement) => Promise<
        Array<{ boundingBox: { x: number; y: number; width: number; height: number } }>
      >;
    };
  };

  if (typeof win.FaceDetector === "function") {
    try {
      const detector = new win.FaceDetector({ fastMode: false, maxDetectedFaces: 8 });
      const detected = await detector.detect(img);
      const iw = Math.max(1, img.naturalWidth);
      const ih = Math.max(1, img.naturalHeight);
      const regions: FaceProtectionRegion[] = detected.map((d, i) => {
        // Add generous padding around the detected bounding box for hairline/chin protection
        const padX = d.boundingBox.width * 0.14;
        const padY = d.boundingBox.height * 0.18;
        const x = Math.max(0, (d.boundingBox.x - padX) / iw);
        const y = Math.max(0, (d.boundingBox.y - padY) / ih);
        const width = Math.min(1 - x, (d.boundingBox.width + padX * 2) / iw);
        const height = Math.min(1 - y, (d.boundingBox.height + padY * 2) / ih);
        return {
          id: `face_auto_${Date.now()}_${i}`,
          label: `Face ${i + 1}`,
          x,
          y,
          width,
          height,
          feather: 0.35,
          locked: true,
          source: "auto",
        };
      });
      return { regions, supported: true };
    } catch {
      return { regions: [], supported: false };
    }
  }

  return { regions: [], supported: false };
}

/**
 * Crops a project layer data URL to the normalized crop rectangle.
 */
export async function applyCropToDataUrl(
  dataUrl: string,
  crop: CropRect,
  outputW: number,
  outputH: number
): Promise<string> {
  const img = await loadImageElement(dataUrl);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(outputW * crop.width));
  canvas.height = Math.max(1, Math.round(outputH * crop.height));
  const ctx = canvas.getContext("2d");
  if (!ctx) return dataUrl;

  const full = document.createElement("canvas");
  full.width = outputW;
  full.height = outputH;
  const fCtx = full.getContext("2d");
  if (!fCtx) return dataUrl;
  drawCoverOrContain(fCtx, img, outputW, outputH);

  ctx.drawImage(
    full,
    crop.x * outputW,
    crop.y * outputH,
    crop.width * outputW,
    crop.height * outputH,
    0,
    0,
    canvas.width,
    canvas.height
  );

  return canvas.toDataURL("image/png");
}

export function createBlankMaskDataUrl(width: number, height: number, fillWhite = true): string {
  const canvas = document.createElement("canvas");
  canvas.width = Math.min(1024, width);
  canvas.height = Math.max(1, Math.round((canvas.width / width) * height));
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = fillWhite ? "#ffffff" : "#000000";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  return canvas.toDataURL("image/png");
}

export async function invertMaskDataUrl(maskDataUrl: string): Promise<string> {
  const img = await loadImageElement(maskDataUrl);
  const canvas = document.createElement("canvas");
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return maskDataUrl;
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < data.data.length; i += 4) {
    const inv = 255 - data.data[i];
    data.data[i] = inv;
    data.data[i + 1] = inv;
    data.data[i + 2] = inv;
    data.data[i + 3] = 255;
  }
  ctx.putImageData(data, 0, 0);
  return canvas.toDataURL("image/png");
}

export async function resizeFileToDataUrl(
  file: File,
  maxEdge = 1800
): Promise<{ dataUrl: string; width: number; height: number }> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    let w = img.naturalWidth;
    let h = img.naturalHeight;
    if (Math.max(w, h) > maxEdge) {
      const scale = maxEdge / Math.max(w, h);
      w = Math.round(w * scale);
      h = Math.round(h * scale);
    }
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas context unavailable.");
    ctx.drawImage(img, 0, 0, w, h);
    const mime = file.type === "image/png" ? "image/png" : "image/jpeg";
    return {
      dataUrl: canvas.toDataURL(mime, 0.92),
      width: w,
      height: h,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function generateThumbnail(
  layers: StudioLayer[],
  adjustments: ImageAdjustments,
  activeFilterId: string,
  filterStrength: number,
  transform: TransformState,
  width: number,
  height: number
): Promise<string> {
  const canvas = document.createElement("canvas");
  await renderComposition(canvas, {
    width,
    height,
    layers,
    adjustments,
    activeFilterId,
    filterStrength,
    transform,
    maxDimension: 480,
  });
  return canvas.toDataURL("image/jpeg", 0.8);
}

export function dataUrlToParts(dataUrl: string): { mimeType: string; base64: string } {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) {
    return { mimeType: "image/png", base64: dataUrl };
  }
  return { mimeType: match[1], base64: match[2] };
}
