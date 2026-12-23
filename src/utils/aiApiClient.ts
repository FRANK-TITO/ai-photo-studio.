import type { AIToolId } from "../types/studio";
import { resolveApiUrl } from "./apiConfig";

export interface AIServiceInfo {
  id: string;
  name: string;
  endpoint: string;
  toolIds: string[];
  provider: string;
  model: string;
  status: "ready" | "awaiting_credentials" | "awaiting_external_model";
  localEngineAvailable: boolean;
  supportsMask: boolean;
  supportsReferenceImage: boolean;
  supportsIdentityProtection: boolean;
  externalAdapter?: {
    name: string;
    status: "ready" | "awaiting_external_model";
    envKeysRequired: string[];
  };
  notes: string;
}

export interface JobStatusPayload {
  jobId: string;
  toolId: string;
  serviceId: string;
  status:
    | "queued"
    | "validating"
    | "processing"
    | "compositing"
    | "completed"
    | "failed"
    | "cancelled";
  progressPercent: number;
  stage: string;
  error?: string;
}

export function getSpecializedEndpointForTool(toolId: AIToolId): string {
  switch (toolId) {
    case "bg_remove":
      return "/api/ai/background/remove";
    case "bg_replace":
    case "bg_generate":
      return "/api/ai/background/replace";
    case "clothes_change":
    case "outfit_color":
      return "/api/ai/clothing/replace";
    case "portrait_retouch":
    case "photo_enhance":
      return "/api/ai/portrait/enhance";
    case "object_remove":
    case "object_replace":
    case "object_insert":
      return "/api/ai/object/remove";
    case "generative_fill":
      return "/api/ai/generative-fill";
    case "text_to_image":
    case "image_to_image":
      return "/api/ai/generate";
    default:
      return "/api/ai-edit";
  }
}

export function createClientJobId(): string {
  const rand =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID().replace(/-/g, "").slice(0, 14)
      : Math.random().toString(36).slice(2, 14);
  return `job_${rand}`;
}

export async function cancelServerJob(jobId: string): Promise<void> {
  if (!jobId) return;
  try {
    await fetch(resolveApiUrl(`/api/ai/jobs/${encodeURIComponent(jobId)}/cancel`), {
      method: "POST",
    });
  } catch {
    // Best-effort server-side cancellation
  }
}

export async function pollServerJob(jobId: string): Promise<JobStatusPayload | null> {
  if (!jobId) return null;
  try {
    const res = await fetch(resolveApiUrl(`/api/ai/jobs/${encodeURIComponent(jobId)}`));
    if (!res.ok) return null;
    return (await res.json()) as JobStatusPayload;
  } catch {
    return null;
  }
}

export async function uploadStagedImage(
  imageBase64: string,
  imageMimeType: string,
  kind: "source" | "mask" | "reference",
  signal?: AbortSignal
): Promise<{ uploadId: string; sizeBytes: number; sha256: string } | null> {
  try {
    const res = await fetch(resolveApiUrl("/api/uploads"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal,
      body: JSON.stringify({ imageBase64, imageMimeType, kind }),
    });
    if (!res.ok) return null;
    return (await res.json()) as { uploadId: string; sizeBytes: number; sha256: string };
  } catch {
    return null;
  }
}
