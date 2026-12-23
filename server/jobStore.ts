import crypto from "crypto";
import { JOB_TTL_MS, MAX_TRACKED_JOBS } from "./config.ts";

export type ProcessingJobStatus =
  | "queued"
  | "validating"
  | "processing"
  | "compositing"
  | "completed"
  | "failed"
  | "cancelled";

export interface ProcessingJobPublic {
  jobId: string;
  toolId: string;
  serviceId: string;
  status: ProcessingJobStatus;
  progressPercent: number;
  stage: string;
  createdAt: number;
  updatedAt: number;
  error?: string;
}

interface InternalJob extends ProcessingJobPublic {
  abortController: AbortController;
}

const jobs = new Map<string, InternalJob>();

function evictExpiredJobs(): void {
  const now = Date.now();
  for (const [id, job] of jobs) {
    if (now - job.updatedAt > JOB_TTL_MS) {
      jobs.delete(id);
    }
  }
  while (jobs.size >= MAX_TRACKED_JOBS) {
    const oldestKey = jobs.keys().next().value;
    if (!oldestKey) break;
    jobs.delete(oldestKey);
  }
}

export function createProcessingJob(
  toolId: string,
  serviceId: string,
  requestedJobId?: string
): { job: ProcessingJobPublic; signal: AbortSignal } {
  evictExpiredJobs();

  const jobId = requestedJobId || `job_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
  const now = Date.now();
  const abortController = new AbortController();

  const internal: InternalJob = {
    jobId,
    toolId,
    serviceId,
    status: "queued",
    progressPercent: 8,
    stage: "Queued request on studio server...",
    createdAt: now,
    updatedAt: now,
    abortController,
  };
  jobs.set(jobId, internal);

  return {
    job: toPublic(internal),
    signal: abortController.signal,
  };
}

export function updateProcessingJob(
  jobId: string,
  patch: Partial<Pick<ProcessingJobPublic, "status" | "progressPercent" | "stage" | "error">>
): void {
  const existing = jobs.get(jobId);
  if (!existing) return;
  if (existing.status === "cancelled" && patch.status !== "cancelled") {
    return;
  }
  Object.assign(existing, patch, { updatedAt: Date.now() });
}

export function cancelProcessingJob(jobId: string): ProcessingJobPublic | null {
  const existing = jobs.get(jobId);
  if (!existing) return null;

  if (
    existing.status !== "completed" &&
    existing.status !== "failed" &&
    existing.status !== "cancelled"
  ) {
    existing.status = "cancelled";
    existing.stage = "Cancelled by user";
    existing.error = "Processing was cancelled.";
    existing.updatedAt = Date.now();
    existing.abortController.abort();
  }

  return toPublic(existing);
}

export function getProcessingJob(jobId: string): ProcessingJobPublic | null {
  const existing = jobs.get(jobId);
  if (!existing) return null;
  if (Date.now() - existing.updatedAt > JOB_TTL_MS) {
    jobs.delete(jobId);
    return null;
  }
  return toPublic(existing);
}

function toPublic(internal: InternalJob): ProcessingJobPublic {
  const { abortController: _omit, ...pub } = internal;
  return pub;
}
