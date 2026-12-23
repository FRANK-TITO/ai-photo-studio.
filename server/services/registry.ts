import {
  MODEL_NAME,
  isExternalSegmentationConfigured,
  isExternalVtonConfigured,
  isGeminiConfigured,
  type SpecializedServiceId,
} from "../config.ts";

export type ServiceAvailability =
  | "ready"
  | "awaiting_credentials"
  | "awaiting_external_model";

export interface ServiceCapabilityDescriptor {
  id: SpecializedServiceId;
  name: string;
  endpoint: string;
  toolIds: string[];
  provider: string;
  model: string;
  status: ServiceAvailability;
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

export function getServiceRegistry(): ServiceCapabilityDescriptor[] {
  const geminiReady = isGeminiConfigured();
  const segReady = isExternalSegmentationConfigured();
  const vtonReady = isExternalVtonConfigured();
  const geminiStatus: ServiceAvailability = geminiReady ? "ready" : "awaiting_credentials";

  return [
    {
      id: "background-remove",
      name: "Background Removal",
      endpoint: "/api/ai/background/remove",
      toolIds: ["bg_remove"],
      provider: "Gemini Image Editing",
      model: MODEL_NAME,
      status: geminiStatus,
      localEngineAvailable: true,
      supportsMask: true,
      supportsReferenceImage: false,
      supportsIdentityProtection: true,
      externalAdapter: {
        name: "Dedicated Hair-Matting Segmentation Model",
        status: segReady ? "ready" : "awaiting_external_model",
        envKeysRequired: ["EXTERNAL_SEGMENTATION_ENDPOINT", "EXTERNAL_SEGMENTATION_API_KEY"],
      },
      notes: geminiReady
        ? "Server-side Gemini background isolation ready. Local edge-preserving cutout also available offline."
        : "Awaiting billing-enabled GEMINI_API_KEY in Settings > Secrets. Local edge-preserving cutout remains available.",
    },
    {
      id: "background-replace",
      name: "Background Replacement & Generation",
      endpoint: "/api/ai/background/replace",
      toolIds: ["bg_replace", "bg_generate"],
      provider: "Gemini Image Editing",
      model: MODEL_NAME,
      status: geminiStatus,
      localEngineAvailable: true,
      supportsMask: true,
      supportsReferenceImage: false,
      supportsIdentityProtection: true,
      notes: geminiReady
        ? "Server-side Gemini scene replacement and background generation ready."
        : "Awaiting billing-enabled GEMINI_API_KEY in Settings > Secrets. Local preset/custom background replacement remains available.",
    },
    {
      id: "clothing-replace",
      name: "AI Clothing Replacement & Recolor",
      endpoint: "/api/ai/clothing/replace",
      toolIds: ["clothes_change", "outfit_color"],
      provider: "Gemini Image Editing",
      model: MODEL_NAME,
      status: geminiStatus,
      localEngineAvailable: true,
      supportsMask: true,
      supportsReferenceImage: true,
      supportsIdentityProtection: true,
      externalAdapter: {
        name: "Dedicated Virtual Try-On (VTON) Service",
        status: vtonReady ? "ready" : "awaiting_external_model",
        envKeysRequired: ["EXTERNAL_VTON_ENDPOINT", "EXTERNAL_VTON_API_KEY"],
      },
      notes: geminiReady
        ? "Server-side Gemini garment editing ready with mask & reference image support."
        : "Awaiting billing-enabled GEMINI_API_KEY in Settings > Secrets. Local garment masking and color/pattern tinting remain available.",
    },
    {
      id: "portrait-enhance",
      name: "Portrait Enhancement & Retouching",
      endpoint: "/api/ai/portrait/enhance",
      toolIds: ["portrait_retouch", "photo_enhance"],
      provider: "Gemini Image Editing",
      model: MODEL_NAME,
      status: geminiStatus,
      localEngineAvailable: true,
      supportsMask: true,
      supportsReferenceImage: false,
      supportsIdentityProtection: true,
      notes: geminiReady
        ? "Server-side Gemini subtle portrait retouching and photo enhancement ready."
        : "Awaiting billing-enabled GEMINI_API_KEY in Settings > Secrets. Local skin smoothing, lighting, and detail tools remain available.",
    },
    {
      id: "object-remove",
      name: "Object Removal & Replacement",
      endpoint: "/api/ai/object/remove",
      toolIds: ["object_remove", "object_replace", "object_insert"],
      provider: "Gemini Image Editing",
      model: MODEL_NAME,
      status: geminiStatus,
      localEngineAvailable: false,
      supportsMask: true,
      supportsReferenceImage: false,
      supportsIdentityProtection: true,
      notes: geminiReady
        ? "Server-side Gemini masked object editing ready."
        : "Requires billing-enabled GEMINI_API_KEY in Settings > Secrets. No local fake removal is performed.",
    },
    {
      id: "generative-fill",
      name: "Generative Fill",
      endpoint: "/api/ai/generative-fill",
      toolIds: ["generative_fill"],
      provider: "Gemini Image Editing",
      model: MODEL_NAME,
      status: geminiStatus,
      localEngineAvailable: false,
      supportsMask: true,
      supportsReferenceImage: false,
      supportsIdentityProtection: true,
      notes: geminiReady
        ? "Server-side Gemini masked generative reconstruction ready."
        : "Requires billing-enabled GEMINI_API_KEY in Settings > Secrets. No simulated fill is performed.",
    },
    {
      id: "generate",
      name: "Image Generation (Text & Image-to-Image)",
      endpoint: "/api/ai/generate",
      toolIds: ["text_to_image", "image_to_image"],
      provider: "Gemini Image Editing",
      model: MODEL_NAME,
      status: geminiStatus,
      localEngineAvailable: false,
      supportsMask: false,
      supportsReferenceImage: true,
      supportsIdentityProtection: true,
      notes: geminiReady
        ? "Server-side Gemini generation ready."
        : "Requires billing-enabled GEMINI_API_KEY in Settings > Secrets.",
    },
  ];
}

export function getServiceIdForTool(toolId: string): SpecializedServiceId {
  switch (toolId) {
    case "bg_remove":
      return "background-remove";
    case "bg_replace":
    case "bg_generate":
      return "background-replace";
    case "clothes_change":
    case "outfit_color":
      return "clothing-replace";
    case "portrait_retouch":
    case "photo_enhance":
      return "portrait-enhance";
    case "object_remove":
    case "object_replace":
    case "object_insert":
      return "object-remove";
    case "generative_fill":
      return "generative-fill";
    case "text_to_image":
    case "image_to_image":
      return "generate";
    default:
      return "generate";
  }
}
