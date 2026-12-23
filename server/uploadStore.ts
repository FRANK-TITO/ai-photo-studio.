import crypto from "crypto";
import { MAX_STAGED_UPLOADS, UPLOAD_TTL_MS } from "./config.ts";
import type { ValidatedImage } from "./security.ts";

export interface StagedUpload {
  id: string;
  mimeType: "image/png" | "image/jpeg" | "image/webp";
  base64: string;
  sizeBytes: number;
  sha256: string;
  kind: "source" | "mask" | "reference";
  createdAt: number;
  expiresAt: number;
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const uploads = new Map<string, StagedUpload>();

function evictExpiredUploads(): void {
  const now = Date.now();
  for (const [id, item] of uploads) {
    if (item.expiresAt <= now) {
      uploads.delete(id);
    }
  }
  while (uploads.size >= MAX_STAGED_UPLOADS) {
    const oldestKey = uploads.keys().next().value;
    if (!oldestKey) break;
    uploads.delete(oldestKey);
  }
}

export function storeStagedUpload(
  image: ValidatedImage,
  kind: "source" | "mask" | "reference" = "source"
): Omit<StagedUpload, "base64"> {
  evictExpiredUploads();

  const id = crypto.randomUUID();
  const now = Date.now();
  const sha256 = crypto.createHash("sha256").update(image.buffer).digest("hex");

  const entry: StagedUpload = {
    id,
    mimeType: image.mimeType,
    base64: image.base64,
    sizeBytes: image.sizeBytes,
    sha256,
    kind,
    createdAt: now,
    expiresAt: now + UPLOAD_TTL_MS,
  };
  uploads.set(id, entry);

  const { base64: _omit, ...metadata } = entry;
  return metadata;
}

export function getStagedUpload(uploadId: unknown): StagedUpload | null {
  if (typeof uploadId !== "string" || !UUID_PATTERN.test(uploadId.trim())) {
    return null;
  }
  const key = uploadId.trim();
  const entry = uploads.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    uploads.delete(key);
    return null;
  }
  return entry;
}

export function deleteStagedUpload(uploadId: string): boolean {
  if (!UUID_PATTERN.test(uploadId.trim())) return false;
  return uploads.delete(uploadId.trim());
}

export function getStagedUploadCount(): number {
  evictExpiredUploads();
  return uploads.size;
}
