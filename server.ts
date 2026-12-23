import dotenv from "dotenv";
dotenv.config();

import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import {
  IS_PROD,
  MAX_DECODED_IMAGE_BYTES,
  MODEL_NAME,
  PORT,
  isGeminiConfigured,
} from "./server/config.ts";
import {
  cancelProcessingJob,
  getProcessingJob,
} from "./server/jobStore.ts";
import {
  createRateLimiter,
  sanitizeJobId,
  validateImageInput,
} from "./server/security.ts";
import { handleImageProcessingRequest } from "./server/services/imageProcessor.ts";
import { getServiceRegistry } from "./server/services/registry.ts";
import {
  deleteStagedUpload,
  getStagedUploadCount,
  storeStagedUpload,
} from "./server/uploadStore.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);

  // Baseline security headers on all responses
  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    if (req.path.startsWith("/api/")) {
      res.setHeader("Cache-Control", "no-store");
    }
    next();
  });

  // Strict origin allowlist for Capacitor Android WebView & configured APP_URL (no wildcard *)
  const allowedOrigins = new Set<string>([
    "https://localhost",
    "capacitor://localhost",
  ]);
  const appUrlRaw = process.env.APP_URL?.trim();
  if (appUrlRaw) {
    try {
      allowedOrigins.add(new URL(appUrlRaw).origin);
    } catch {
      // Ignore malformed APP_URL
    }
  }
  app.use("/api", (req, res, next) => {
    const origin = req.headers.origin;
    if (typeof origin === "string" && allowedOrigins.has(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
      res.setHeader("Access-Control-Allow-Methods", "GET,POST,DELETE,OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type,X-Job-Id");
    }
    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }
    next();
  });

  const aiRateLimiter = createRateLimiter({ windowMs: 60_000, max: 30 });
  const uploadRateLimiter = createRateLimiter({ windowMs: 60_000, max: 40 });
  const imageJsonParser = express.json({ limit: "25mb" });

  // Health & AI capability check (never exposes secret values)
  app.get("/api/health", (_req, res) => {
    const services = getServiceRegistry();
    res.json({
      ok: true,
      aiConfigured: isGeminiConfigured(),
      model: MODEL_NAME,
      maxUploadBytes: MAX_DECODED_IMAGE_BYTES,
      stagedUploads: getStagedUploadCount(),
      servicesSummary: {
        total: services.length,
        ready: services.filter((s) => s.status === "ready").length,
        awaitingCredentials: services.filter((s) => s.status === "awaiting_credentials").length,
      },
    });
  });

  // Service capability registry (distinguishes implemented vs awaiting credentials/external models)
  app.get("/api/ai/services", (_req, res) => {
    res.json({
      aiConfigured: isGeminiConfigured(),
      model: MODEL_NAME,
      services: getServiceRegistry(),
    });
  });

  // Secure image staging upload endpoint (source, mask, or reference photo)
  app.post("/api/uploads", uploadRateLimiter, imageJsonParser, (req, res) => {
    const body = (req.body || {}) as {
      imageBase64?: unknown;
      imageMimeType?: unknown;
      kind?: unknown;
    };
    const kind =
      body.kind === "mask" || body.kind === "reference" ? body.kind : "source";

    const validated = validateImageInput(
      body.imageBase64,
      body.imageMimeType,
      kind === "mask" ? "Mask image" : kind === "reference" ? "Reference image" : "Source image"
    );

    if (!validated.ok) {
      res.status(validated.error.status).json({
        error: validated.error.code,
        message: validated.error.message,
      });
      return;
    }

    const stored = storeStagedUpload(validated.value, kind);
    res.status(201).json({
      uploadId: stored.id,
      mimeType: stored.mimeType,
      sizeBytes: stored.sizeBytes,
      sha256: stored.sha256,
      kind: stored.kind,
      expiresAt: stored.expiresAt,
    });
  });

  app.delete("/api/uploads/:uploadId", (req, res) => {
    const deleted = deleteStagedUpload(req.params.uploadId);
    if (!deleted) {
      res.status(404).json({
        error: "UPLOAD_NOT_FOUND",
        message: "Staged upload was not found or already expired.",
      });
      return;
    }
    res.json({ deleted: true });
  });

  // Job progress polling endpoint
  app.get("/api/ai/jobs/:jobId", (req, res) => {
    const jobId = sanitizeJobId(req.params.jobId);
    if (!jobId) {
      res.status(400).json({
        error: "INVALID_JOB_ID",
        message: "Invalid processing job ID.",
      });
      return;
    }
    const job = getProcessingJob(jobId);
    if (!job) {
      res.status(404).json({
        error: "JOB_NOT_FOUND",
        message: "Processing job was not found or has expired.",
      });
      return;
    }
    res.json(job);
  });

  // Real server-side cancellation endpoint
  app.post("/api/ai/jobs/:jobId/cancel", (req, res) => {
    const jobId = sanitizeJobId(req.params.jobId);
    if (!jobId) {
      res.status(400).json({
        error: "INVALID_JOB_ID",
        message: "Invalid processing job ID.",
      });
      return;
    }
    const cancelled = cancelProcessingJob(jobId);
    if (!cancelled) {
      res.status(404).json({
        error: "JOB_NOT_FOUND",
        message: "Processing job was not found or already expired.",
      });
      return;
    }
    res.json(cancelled);
  });

  // Specialized AI Image-Processing Services (compatible with web & Kotlin Retrofit/Ktor clients)
  app.post("/api/ai/background/remove", aiRateLimiter, imageJsonParser, (req, res) => {
    void handleImageProcessingRequest(req, res, {
      forcedServiceId: "background-remove",
      defaultToolId: "bg_remove",
      allowedToolIds: ["bg_remove"],
    });
  });

  app.post("/api/ai/background/replace", aiRateLimiter, imageJsonParser, (req, res) => {
    void handleImageProcessingRequest(req, res, {
      forcedServiceId: "background-replace",
      defaultToolId: "bg_replace",
      allowedToolIds: ["bg_replace", "bg_generate"],
    });
  });

  app.post("/api/ai/clothing/replace", aiRateLimiter, imageJsonParser, (req, res) => {
    void handleImageProcessingRequest(req, res, {
      forcedServiceId: "clothing-replace",
      defaultToolId: "clothes_change",
      allowedToolIds: ["clothes_change", "outfit_color"],
    });
  });

  app.post("/api/ai/portrait/enhance", aiRateLimiter, imageJsonParser, (req, res) => {
    void handleImageProcessingRequest(req, res, {
      forcedServiceId: "portrait-enhance",
      defaultToolId: "portrait_retouch",
      allowedToolIds: ["portrait_retouch", "photo_enhance"],
    });
  });

  app.post("/api/ai/object/remove", aiRateLimiter, imageJsonParser, (req, res) => {
    void handleImageProcessingRequest(req, res, {
      forcedServiceId: "object-remove",
      defaultToolId: "object_remove",
      allowedToolIds: ["object_remove", "object_replace", "object_insert"],
    });
  });

  app.post("/api/ai/generative-fill", aiRateLimiter, imageJsonParser, (req, res) => {
    void handleImageProcessingRequest(req, res, {
      forcedServiceId: "generative-fill",
      defaultToolId: "generative_fill",
      allowedToolIds: ["generative_fill"],
    });
  });

  app.post("/api/ai/generate", aiRateLimiter, imageJsonParser, (req, res) => {
    void handleImageProcessingRequest(req, res, {
      forcedServiceId: "generate",
      defaultToolId: "text_to_image",
      allowedToolIds: ["text_to_image", "image_to_image"],
    });
  });

  // Unified backward-compatible AI editing route
  app.post("/api/ai-edit", aiRateLimiter, imageJsonParser, (req, res) => {
    void handleImageProcessingRequest(req, res);
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      const indexFile = path.resolve(distDir, "index.html");
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send("Build output not found.");
      }
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`AI Photo Studio server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
