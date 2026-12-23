import type { Request, Response } from "express";
import {
  ALLOWED_IMAGE_MIME_TYPES,
  ALLOWED_TOOL_IDS,
  MODEL_NAME,
  getGeminiClient,
  isExternalSegmentationConfigured,
  isExternalVtonConfigured,
  type SpecializedServiceId,
} from "../config.ts";
import {
  cancelProcessingJob,
  createProcessingJob,
  updateProcessingJob,
} from "../jobStore.ts";
import {
  parseProviderError,
  sanitizeJobId,
  sanitizePreset,
  sanitizePrompt,
  validateImageInput,
} from "../security.ts";
import { getStagedUpload } from "../uploadStore.ts";
import { getServiceIdForTool } from "./registry.ts";

const IDENTITY_PROTECTION_DIRECTIVE =
  "STRICT IDENTITY PRESERVATION RULE: Keep the original person's face, facial structure, eyes, eyebrows, nose, lips, jawline, expression, skin tone, natural skin texture, moles/freckles, age, and hairline completely identical to the source image. Never swap, regenerate, beautify excessively, or alter the person's identity. Only modify the explicitly requested regions outside protected face areas.";

export interface ImageEditRequestBody {
  jobId?: unknown;
  toolId?: unknown;
  prompt?: unknown;
  presetOption?: unknown;
  sourceUploadId?: unknown;
  maskUploadId?: unknown;
  referenceUploadId?: unknown;
  imageBase64?: unknown;
  imageMimeType?: unknown;
  maskBase64?: unknown;
  referenceImageBase64?: unknown;
  referenceImageMimeType?: unknown;
  identityProtection?: unknown;
  protectedRegionCount?: unknown;
  preferExternalModel?: unknown;
}

function buildToolInstruction(
  toolId: string,
  userPrompt: string,
  presetOption: string,
  identityProtection: boolean,
  protectedRegionCount: number
): string {
  const detail = [userPrompt.trim(), presetOption.trim()].filter(Boolean).join(". ");
  const hasFaceGuard = identityProtection && protectedRegionCount > 0;
  const faceNote = hasFaceGuard
    ? ` There are ${protectedRegionCount} protected face region(s). Do not alter pixels inside those regions.`
    : "";

  const baseInstructions: Record<string, string> = {
    bg_remove:
      "Remove the entire background cleanly behind the primary subject. Keep hair strands, clothing edges, and subject contours crisp and natural. Place the isolated subject on a solid clean neutral transparent-friendly studio matte backdrop (#ffffff) without cropping or distorting the subject.",
    bg_replace: `Replace only the background behind the main subject with: ${detail || "a soft neutral studio seamless backdrop"}. Match the ambient lighting, edge spill, and realistic shadows onto the subject seamlessly while keeping the subject intact.`,
    bg_generate: `Generate a realistic, professionally lit photographic background behind the subject matching this scene description: ${detail || "minimalist architectural studio interior with soft diffused window light"}. Harmonize perspective, depth of field, and color temperature with the foreground subject.`,
    clothes_change: `Change ONLY the clothing/outfit worn by the subject to: ${detail || "a tailored charcoal blazer over a crisp black turtleneck"}. Maintain natural fabric folds, stitching, posture, hand position, and lighting continuity. Do NOT alter face, neck, hair, hands, or background.`,
    outfit_color: `Recolor ONLY the main garment/outfit to: ${detail || "deep navy blue"}. Preserve original fabric texture, weave, wrinkles, seams, shadows, and highlights exactly. Do NOT shift skin tones, hair, jewelry, or background color.`,
    object_remove: `Remove the distracting object or element specified by the user (${detail || "the unwanted object or area indicated by the selection mask"}) and seamlessly reconstruct the natural background texture, lines, and lighting behind it.`,
    object_replace: `Replace the selected object or element with: ${detail || "a minimalist studio prop that matches the scene lighting"}. Maintain realistic scale, shadows, perspective, and surface reflections.`,
    object_insert: `Insert the following new object naturally into the selected masked region: ${detail || "a minimalist studio prop matching scene perspective"}. Match directional lighting, shadows, occlusion, and depth of field seamlessly.`,
    generative_fill: `Fill and reconstruct ONLY the selected masked area according to: ${detail || "seamlessly extend surrounding background textures, perspective, and natural lighting"}. Leave all unselected areas untouched.`,
    text_to_image: `Generate a high-resolution, photorealistic editorial photograph matching this description: ${detail || "minimalist architectural studio interior with soft diffused daylight and realistic textures"}. Avoid watermarks, text overlays, or artificial CGI look.`,
    image_to_image: `Transform the style, lighting, and atmosphere of the photograph according to: ${detail || "editorial medium-format film aesthetic with natural grain and balanced shadows"}. Preserve core composition and subject identity unless explicitly requested otherwise.`,
    photo_enhance: `Perform professional photographic enhancement: ${detail || "improve dynamic range, clarity, white balance, fine texture, and subtle noise reduction"}. Keep natural filmic grain and authentic tones without oversharpening or plastic smoothing.`,
    portrait_retouch: `Perform subtle, high-end editorial portrait retouching: ${detail || "balance stray shadows, gently reduce temporary blemishes, refine catchlights, and even skin luminance subtly while retaining 100% real pores, skin texture, and natural features"}. Never airbrush or alter facial geometry.`,
  };

  const parts = [baseInstructions[toolId] || detail];
  if (identityProtection) {
    parts.push(IDENTITY_PROTECTION_DIRECTIVE);
  }
  if (faceNote) {
    parts.push(faceNote);
  }
  parts.push(
    "Output a single high-fidelity edited photograph at the exact same framing, aspect ratio, and camera perspective as the source image."
  );

  return parts.join("\n\n");
}

function raceWithAbort<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) {
    const err = new Error("Processing was cancelled.");
    err.name = "AbortError";
    return Promise.reject(err);
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      const err = new Error("Processing was cancelled.");
      err.name = "AbortError";
      reject(err);
    };
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (error) => {
        signal.removeEventListener("abort", onAbort);
        reject(error);
      }
    );
  });
}

function resolveImagePart(
  uploadId: unknown,
  rawBase64: unknown,
  rawMime: unknown,
  label: string,
  required: boolean
):
  | { ok: true; value: { base64: string; mimeType: string; sizeBytes: number } | null }
  | { ok: false; status: number; code: string; message: string } {
  if (typeof uploadId === "string" && uploadId.trim().length > 0) {
    const staged = getStagedUpload(uploadId);
    if (!staged) {
      return {
        ok: false,
        status: 404,
        code: "UPLOAD_NOT_FOUND",
        message: `${label} upload ID was not found or has expired. Re-upload and retry.`,
      };
    }
    return {
      ok: true,
      value: {
        base64: staged.base64,
        mimeType: staged.mimeType,
        sizeBytes: staged.sizeBytes,
      },
    };
  }

  const hasRaw = typeof rawBase64 === "string" && rawBase64.trim().length > 0;
  if (!hasRaw) {
    if (required) {
      return {
        ok: false,
        status: 400,
        code: "MISSING_IMAGE",
        message: `No ${label.toLowerCase()} data or uploadId was provided.`,
      };
    }
    return { ok: true, value: null };
  }

  const validated = validateImageInput(rawBase64, rawMime, label);
  if (!validated.ok) {
    return {
      ok: false,
      status: validated.error.status,
      code: validated.error.code,
      message: validated.error.message,
    };
  }
  return {
    ok: true,
    value: {
      base64: validated.value.base64,
      mimeType: validated.value.mimeType,
      sizeBytes: validated.value.sizeBytes,
    },
  };
}

export async function handleImageProcessingRequest(
  req: Request,
  res: Response,
  options: {
    forcedServiceId?: SpecializedServiceId;
    defaultToolId?: string;
    allowedToolIds?: string[];
  } = {}
): Promise<void> {
  const body = (req.body || {}) as ImageEditRequestBody;
  const rawToolId = typeof body.toolId === "string" ? body.toolId.trim() : "";
  const toolId = rawToolId || options.defaultToolId || "";
  const serviceId = options.forcedServiceId || getServiceIdForTool(toolId);

  if (!ALLOWED_TOOL_IDS.has(toolId)) {
    res.status(400).json({
      error: "INVALID_TOOL",
      message: "Unknown AI editing tool requested.",
    });
    return;
  }

  if (options.allowedToolIds && !options.allowedToolIds.includes(toolId)) {
    res.status(400).json({
      error: "TOOL_ENDPOINT_MISMATCH",
      message: `Tool "${toolId}" is not supported by this specialized endpoint.`,
    });
    return;
  }

  const requestedJobId = sanitizeJobId(body.jobId);
  const { job, signal } = createProcessingJob(toolId, serviceId, requestedJobId);
  res.setHeader("X-Job-Id", job.jobId);

  // Cancel upstream processing if the client disconnects before response finishes
  const onClientClose = () => {
    if (!res.writableEnded) {
      cancelProcessingJob(job.jobId);
    }
  };
  res.on("close", onClientClose);

  try {
    updateProcessingJob(job.jobId, {
      status: "validating",
      progressPercent: 18,
      stage: "Validating photo, mask, and safety rules...",
    });

    const prompt = sanitizePrompt(body.prompt);
    const presetOption = sanitizePreset(body.presetOption);
    const identityProtection = body.identityProtection !== false;
    const protectedRegionCount =
      typeof body.protectedRegionCount === "number" && Number.isFinite(body.protectedRegionCount)
        ? Math.max(0, Math.min(20, Math.floor(body.protectedRegionCount)))
        : 0;

    // Honestly report if an optional external specialized adapter was requested without credentials
    if (body.preferExternalModel === true) {
      if (serviceId === "clothing-replace" && !isExternalVtonConfigured()) {
        updateProcessingJob(job.jobId, {
          status: "failed",
          progressPercent: 0,
          stage: "External VTON model not configured",
          error: "EXTERNAL_MODEL_NOT_CONFIGURED",
        });
        res.status(503).json({
          jobId: job.jobId,
          serviceId,
          error: "EXTERNAL_MODEL_NOT_CONFIGURED",
          message:
            "Dedicated external Virtual Try-On (VTON) credentials are not configured on the server. Set EXTERNAL_VTON_ENDPOINT and EXTERNAL_VTON_API_KEY in server secrets, or use the Gemini image-editing service.",
        });
        return;
      }
      if (serviceId === "background-remove" && !isExternalSegmentationConfigured()) {
        updateProcessingJob(job.jobId, {
          status: "failed",
          progressPercent: 0,
          stage: "External segmentation model not configured",
          error: "EXTERNAL_MODEL_NOT_CONFIGURED",
        });
        res.status(503).json({
          jobId: job.jobId,
          serviceId,
          error: "EXTERNAL_MODEL_NOT_CONFIGURED",
          message:
            "Dedicated external segmentation credentials are not configured on the server. Set EXTERNAL_SEGMENTATION_ENDPOINT and EXTERNAL_SEGMENTATION_API_KEY in server secrets, or use local/Gemini background removal.",
        });
        return;
      }
    }

    const isTextOnlyGeneration =
      toolId === "text_to_image" &&
      !(typeof body.sourceUploadId === "string" && body.sourceUploadId.trim()) &&
      !(typeof body.imageBase64 === "string" && body.imageBase64.trim());

    const sourcePart = resolveImagePart(
      body.sourceUploadId,
      body.imageBase64,
      body.imageMimeType,
      "Source image",
      !isTextOnlyGeneration
    );
    if (!sourcePart.ok) {
      updateProcessingJob(job.jobId, {
        status: "failed",
        progressPercent: 0,
        stage: sourcePart.message,
        error: sourcePart.code,
      });
      res.status(sourcePart.status).json({
        jobId: job.jobId,
        serviceId,
        error: sourcePart.code,
        message: sourcePart.message,
      });
      return;
    }

    const maskPart = resolveImagePart(
      body.maskUploadId,
      body.maskBase64,
      "image/png",
      "Mask",
      false
    );
    if (!maskPart.ok) {
      updateProcessingJob(job.jobId, {
        status: "failed",
        progressPercent: 0,
        stage: maskPart.message,
        error: maskPart.code,
      });
      res.status(maskPart.status).json({
        jobId: job.jobId,
        serviceId,
        error: maskPart.code,
        message: maskPart.message,
      });
      return;
    }

    const refPart = resolveImagePart(
      body.referenceUploadId,
      body.referenceImageBase64,
      body.referenceImageMimeType,
      "Reference image",
      false
    );
    if (!refPart.ok) {
      updateProcessingJob(job.jobId, {
        status: "failed",
        progressPercent: 0,
        stage: refPart.message,
        error: refPart.code,
      });
      res.status(refPart.status).json({
        jobId: job.jobId,
        serviceId,
        error: refPart.code,
        message: refPart.message,
      });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      const msg =
        "Live Gemini image editing is not connected yet. Configure a billing-enabled GEMINI_API_KEY in Settings > Secrets.";
      updateProcessingJob(job.jobId, {
        status: "failed",
        progressPercent: 0,
        stage: "Awaiting server credentials",
        error: "AI_NOT_CONFIGURED",
      });
      res.status(503).json({
        jobId: job.jobId,
        serviceId,
        status: "awaiting_credentials",
        error: "AI_NOT_CONFIGURED",
        message: msg,
      });
      return;
    }

    const inputBlocks: Array<
      | { type: "image"; data: string; mime_type: string }
      | { type: "text"; text: string }
    > = [];
    const promptParts: string[] = [];

    if (sourcePart.value) {
      inputBlocks.push({
        type: "image",
        data: sourcePart.value.base64,
        mime_type: sourcePart.value.mimeType,
      });
    }

    if (maskPart.value) {
      inputBlocks.push({
        type: "image",
        data: maskPart.value.base64,
        mime_type: "image/png",
      });
      promptParts.push(
        "The mask image marks white areas as editable regions and black areas as protected regions that must stay completely identical to the original photo."
      );
    }

    if (refPart.value) {
      inputBlocks.push({
        type: "image",
        data: refPart.value.base64,
        mime_type: refPart.value.mimeType,
      });
      promptParts.push(
        toolId === "clothes_change" || toolId === "outfit_color"
          ? "Use the last attached reference image as the visual garment reference. Transfer ONLY the garment design, cut, fabric, and color onto the subject's clothing area while strictly preserving the original person's face, hair, skin, body proportions, and pose."
          : "Use the last attached reference image as a visual style and lighting reference while preserving the primary subject identity."
      );
    }

    promptParts.push(
      buildToolInstruction(
        toolId,
        prompt,
        presetOption,
        identityProtection,
        protectedRegionCount
      )
    );
    inputBlocks.push({ type: "text", text: promptParts.join("\n\n") });

    updateProcessingJob(job.jobId, {
      status: "processing",
      progressPercent: 48,
      stage: `Processing via Gemini (${serviceId})...`,
    });

    const interaction = await raceWithAbort(
      ai.interactions.create({
        model: MODEL_NAME,
        input: inputBlocks,
        response_format: { type: "image" },
        store: false,
      }),
      signal
    );

    if (signal.aborted) {
      res.status(499).json({
        jobId: job.jobId,
        serviceId,
        error: "CANCELLED",
        message: "Processing was cancelled.",
      });
      return;
    }

    updateProcessingJob(job.jobId, {
      status: "compositing",
      progressPercent: 84,
      stage: "Verifying returned image output...",
    });

    const edited = interaction.output_image;
    if (!edited?.data) {
      const noImgMessage =
        interaction.output_text?.slice(0, 280) ||
        "Gemini completed the turn without returning an edited image. Try refining your prompt.";
      updateProcessingJob(job.jobId, {
        status: "failed",
        progressPercent: 0,
        stage: "No image returned by provider",
        error: "NO_IMAGE_RETURNED",
      });
      res.status(502).json({
        jobId: job.jobId,
        serviceId,
        error: "NO_IMAGE_RETURNED",
        message: noImgMessage,
      });
      return;
    }

    const outputMime =
      typeof edited.mime_type === "string" && ALLOWED_IMAGE_MIME_TYPES.has(edited.mime_type)
        ? edited.mime_type
        : "image/png";

    updateProcessingJob(job.jobId, {
      status: "completed",
      progressPercent: 100,
      stage: "Completed",
    });

    res.json({
      jobId: job.jobId,
      serviceId,
      toolId,
      imageDataUrl: `data:${outputMime};base64,${edited.data}`,
      mimeType: outputMime,
      model: MODEL_NAME,
      provider: "gemini",
      identityProtectionApplied: identityProtection,
      maskApplied: Boolean(maskPart.value),
      referenceApplied: Boolean(refPart.value),
    });
  } catch (err) {
    const mapped = parseProviderError(err);
    updateProcessingJob(job.jobId, {
      status: mapped.code === "CANCELLED" ? "cancelled" : "failed",
      progressPercent: 0,
      stage: mapped.message,
      error: mapped.code,
    });

    if (mapped.status === 429 || mapped.status === 499) {
      console.warn(`[${serviceId}]`, mapped.code);
    } else {
      console.error(`[${serviceId}] error:`, mapped.code);
    }

    if (!res.headersSent) {
      res.status(mapped.status).json({
        jobId: job.jobId,
        serviceId,
        error: mapped.code,
        message: mapped.message,
      });
    }
  } finally {
    res.off("close", onClientClose);
  }
}
