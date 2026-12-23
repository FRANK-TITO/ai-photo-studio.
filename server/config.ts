import { GoogleGenAI } from "@google/genai";

export const PORT = Number(process.env.PORT) || 3000;
export const IS_PROD = process.env.NODE_ENV === "production";

export const MODEL_NAME = "gemini-3.1-flash-lite-image";

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
]);

export const MAX_DECODED_IMAGE_BYTES = 12 * 1024 * 1024; // 12 MB
export const MAX_PROMPT_LENGTH = 1200;
export const MAX_PRESET_LENGTH = 200;

export const UPLOAD_TTL_MS = 30 * 60 * 1000; // 30 minutes
export const MAX_STAGED_UPLOADS = 24;

export const JOB_TTL_MS = 15 * 60 * 1000; // 15 minutes
export const MAX_TRACKED_JOBS = 50;

export const ALLOWED_TOOL_IDS = new Set([
  "bg_remove",
  "bg_replace",
  "bg_generate",
  "clothes_change",
  "outfit_color",
  "object_remove",
  "object_replace",
  "object_insert",
  "generative_fill",
  "text_to_image",
  "image_to_image",
  "photo_enhance",
  "portrait_retouch",
]);

export type SpecializedServiceId =
  | "background-remove"
  | "background-replace"
  | "clothing-replace"
  | "portrait-enhance"
  | "object-remove"
  | "generative-fill"
  | "generate";

export function isGeminiConfigured(): boolean {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  return Boolean(apiKey && apiKey !== "MY_GEMINI_API_KEY");
}

export function isExternalVtonConfigured(): boolean {
  const endpoint = process.env.EXTERNAL_VTON_ENDPOINT?.trim();
  const key = process.env.EXTERNAL_VTON_API_KEY?.trim();
  return Boolean(endpoint && key);
}

export function isExternalSegmentationConfigured(): boolean {
  const endpoint = process.env.EXTERNAL_SEGMENTATION_ENDPOINT?.trim();
  const key = process.env.EXTERNAL_SEGMENTATION_API_KEY?.trim();
  return Boolean(endpoint && key);
}

let cachedClient: GoogleGenAI | null = null;
let cachedKey = "";

/**
 * Shared server-side GoogleGenAI client.
 * Never exposed to browsers or returned in API responses.
 */
export function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    return null;
  }
  if (cachedClient && cachedKey === apiKey) {
    return cachedClient;
  }
  cachedKey = apiKey;
  cachedClient = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: { "User-Agent": "aistudio-build" },
    },
  });
  return cachedClient;
}
