import type { NextFunction, Request, Response } from "express";
import {
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_DECODED_IMAGE_BYTES,
  MAX_PRESET_LENGTH,
  MAX_PROMPT_LENGTH,
  MODEL_NAME,
} from "./config.ts";

export interface ValidatedImage {
  buffer: Buffer;
  base64: string;
  mimeType: "image/png" | "image/jpeg" | "image/webp";
  sizeBytes: number;
}

export interface ApiErrorInfo {
  status: number;
  code: string;
  message: string;
}

const BASE64_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/;

/**
 * Verifies the real file signature bytes match the declared image MIME type.
 */
export function verifyImageMagicBytes(
  buffer: Buffer,
  declaredMime: string
): "image/png" | "image/jpeg" | "image/webp" | null {
  if (buffer.length < 12) return null;

  const isPng =
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a;

  const isJpeg =
    buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;

  const isWebp =
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP";

  if (declaredMime === "image/png" && isPng) return "image/png";
  if (declaredMime === "image/jpeg" && isJpeg) return "image/jpeg";
  if (declaredMime === "image/webp" && isWebp) return "image/webp";
  return null;
}

export function normalizeBase64Payload(raw: string): {
  base64: string;
  detectedDataUrlMime?: string;
} {
  const trimmed = raw.trim();
  if (trimmed.startsWith("data:")) {
    const commaIdx = trimmed.indexOf(",");
    if (commaIdx !== -1) {
      const header = trimmed.slice(5, commaIdx);
      const semiIdx = header.indexOf(";");
      const mime = (semiIdx !== -1 ? header.slice(0, semiIdx) : header)
        .trim()
        .toLowerCase();
      return {
        base64: trimmed.slice(commaIdx + 1).replace(/\s+/g, ""),
        detectedDataUrlMime: mime || undefined,
      };
    }
  }
  return { base64: trimmed.replace(/\s+/g, "") };
}

export function estimateBase64Bytes(b64: string): number {
  const padding = b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0;
  return Math.floor((b64.length * 3) / 4) - padding;
}

export function validateImageInput(
  rawBase64: unknown,
  rawMimeType: unknown,
  label = "Image"
): { ok: true; value: ValidatedImage } | { ok: false; error: ApiErrorInfo } {
  if (typeof rawBase64 !== "string" || rawBase64.trim().length === 0) {
    return {
      ok: false,
      error: {
        status: 400,
        code: "MISSING_IMAGE",
        message: `${label} data is required.`,
      },
    };
  }

  const { base64, detectedDataUrlMime } = normalizeBase64Payload(rawBase64);
  const mime = (
    typeof rawMimeType === "string" && rawMimeType.trim().length > 0
      ? rawMimeType
      : detectedDataUrlMime || ""
  )
    .trim()
    .toLowerCase();

  if (!ALLOWED_IMAGE_MIME_TYPES.has(mime)) {
    return {
      ok: false,
      error: {
        status: 400,
        code: "INVALID_MIME_TYPE",
        message: `${label} must be a PNG, JPEG, or WebP file.`,
      },
    };
  }

  if (base64.length === 0 || base64.length % 4 === 1 || !BASE64_PATTERN.test(base64)) {
    return {
      ok: false,
      error: {
        status: 400,
        code: "INVALID_BASE64",
        message: `${label} encoding is invalid.`,
      },
    };
  }

  const estimatedBytes = estimateBase64Bytes(base64);
  if (estimatedBytes > MAX_DECODED_IMAGE_BYTES) {
    return {
      ok: false,
      error: {
        status: 413,
        code: "IMAGE_TOO_LARGE",
        message: `${label} exceeds the 12 MB processing limit.`,
      },
    };
  }

  const buffer = Buffer.from(base64, "base64");
  if (buffer.length > MAX_DECODED_IMAGE_BYTES) {
    return {
      ok: false,
      error: {
        status: 413,
        code: "IMAGE_TOO_LARGE",
        message: `${label} exceeds the 12 MB processing limit.`,
      },
    };
  }

  const verifiedMime = verifyImageMagicBytes(buffer, mime);
  if (!verifiedMime) {
    return {
      ok: false,
      error: {
        status: 400,
        code: "INVALID_IMAGE_SIGNATURE",
        message: `${label} contents do not match a valid ${mime.replace("image/", "").toUpperCase()} image.`,
      },
    };
  }

  return {
    ok: true,
    value: {
      buffer,
      base64,
      mimeType: verifiedMime,
      sizeBytes: buffer.length,
    },
  };
}

export function sanitizePrompt(raw: unknown, maxLen = MAX_PROMPT_LENGTH): string {
  if (typeof raw !== "string") return "";
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim()
    .slice(0, maxLen);
}

export function sanitizePreset(raw: unknown): string {
  return sanitizePrompt(raw, MAX_PRESET_LENGTH);
}

export function sanitizeJobId(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  if (/^[A-Za-z0-9_-]{8,80}$/.test(trimmed)) {
    return trimmed;
  }
  return undefined;
}

export function parseProviderError(err: unknown): ApiErrorInfo {
  if (err && typeof err === "object" && (err as { name?: string }).name === "AbortError") {
    return {
      status: 499,
      code: "CANCELLED",
      message: "Processing was cancelled.",
    };
  }

  const rawMessage = err instanceof Error ? err.message : String(err);
  const lower = rawMessage.toLowerCase();

  if (lower.includes("cancel") || lower.includes("abort")) {
    return {
      status: 499,
      code: "CANCELLED",
      message: "Processing was cancelled.",
    };
  }
  if (lower.includes("api_key_invalid") || lower.includes("api key not valid")) {
    return {
      status: 401,
      code: "API_KEY_INVALID",
      message:
        "The Gemini API key is invalid or unauthorized. Please check your key in Settings > Secrets.",
    };
  }
  if (lower.includes("permission_denied") || lower.includes("403")) {
    return {
      status: 403,
      code: "PERMISSION_DENIED",
      message:
        "Access to Gemini image editing was denied. Please check your API key permissions in Settings > Secrets.",
    };
  }
  if (lower.includes("resource_exhausted") || lower.includes("429") || lower.includes("quota")) {
    return {
      status: 429,
      code: "RESOURCE_EXHAUSTED",
      message: `Gemini image editing (${MODEL_NAME}) requires a billing-enabled API key with available quota. Select a paid API key in Settings > Secrets, then retry your edit.`,
    };
  }
  if (lower.includes("safety") || lower.includes("blocked") || lower.includes("prohibited")) {
    return {
      status: 422,
      code: "CONTENT_BLOCKED",
      message:
        "This edit request was declined by content safety rules. Try rephrasing the editing prompt.",
    };
  }
  return {
    status: 502,
    code: "UPSTREAM_ERROR",
    message:
      "The AI image editing service could not complete this request. Verify your connection and Gemini key configuration, then try again.",
  };
}

/**
 * Lightweight in-memory sliding-window rate limiter per client IP.
 */
export function createRateLimiter(options: { windowMs: number; max: number }) {
  const hits = new Map<string, number[]>();

  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    const key = req.ip || req.socket.remoteAddress || "unknown";
    const cutoff = now - options.windowMs;
    const recent = (hits.get(key) || []).filter((ts) => ts > cutoff);

    if (recent.length >= options.max) {
      const retryAfterSec = Math.max(
        1,
        Math.ceil((recent[0] + options.windowMs - now) / 1000)
      );
      res.setHeader("Retry-After", String(retryAfterSec));
      res.status(429).json({
        error: "RATE_LIMITED",
        message: "Too many requests in a short period. Please wait a moment and try again.",
      });
      return;
    }

    recent.push(now);
    hits.set(key, recent);

    // Opportunistic cleanup to keep memory bounded
    if (hits.size > 500) {
      for (const [ip, timestamps] of hits) {
        if (timestamps.every((ts) => ts <= cutoff)) {
          hits.delete(ip);
        }
      }
    }

    next();
  };
}
