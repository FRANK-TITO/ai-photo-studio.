import { useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  ImagePlus,
  Loader2,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from "lucide-react";
import type { AIToolDefinition, GenerationHistoryItem } from "../../types/studio";
import { AI_TOOLS } from "../../data/presets";

interface GenerateStudioPanelProps {
  aiConfigured: boolean;
  aiProcessing: boolean;
  aiProgressStage: string;
  aiProgressPercent: number;
  aiPendingResultUrl: string | null;
  aiError: string | null;
  referenceImageUrl: string | null;
  referenceImageName: string | null;
  generationHistory: GenerationHistoryItem[];
  onUploadReferenceImage: (file: File) => void;
  onClearReferenceImage: () => void;
  onRunGeneration: (
    tool: AIToolDefinition,
    prompt: string,
    presetOption: string,
    referenceUrl: string | null,
    textOnly: boolean
  ) => void;
  onCancelAIRequest: () => void;
  onSelectHistoryItem: (item: GenerationHistoryItem) => void;
  onClearHistory: () => void;
  onApplyToCanvas: () => void;
  onDiscardResult: () => void;
  onClearAIError: () => void;
}

type GenMode = "text_to_image" | "image_to_image" | "bg_generate";

const GEN_PROMPTS: Record<GenMode, string[]> = {
  text_to_image: [
    "Minimalist architectural concrete studio bathed in soft morning window light",
    "Warm limestone product photography plinth with crisp directional sunlight shadows",
    "Dark moody editorial slate backdrop with subtle atmospheric rim glow",
  ],
  image_to_image: [
    "Medium-format editorial film look with rich contrast and natural grain",
    "Clean luxury commercial studio lighting with soft diffused reflections",
    "Golden hour coastal twilight atmosphere matching subject perspective",
  ],
  bg_generate: [
    "Modern museum atrium with skylights and muted concrete geometry",
    "Botanical glasshouse conservatory with soft diffused daylight bokeh",
    "Nordic twilight skyline over calm minimalist dark stone balcony",
  ],
};

export function GenerateStudioPanel({
  aiConfigured,
  aiProcessing,
  aiProgressStage,
  aiProgressPercent,
  aiPendingResultUrl,
  aiError,
  referenceImageUrl,
  referenceImageName,
  generationHistory,
  onUploadReferenceImage,
  onClearReferenceImage,
  onRunGeneration,
  onCancelAIRequest,
  onSelectHistoryItem,
  onClearHistory,
  onApplyToCanvas,
  onDiscardResult,
  onClearAIError,
}: GenerateStudioPanelProps) {
  const refInputRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<GenMode>("text_to_image");
  const [prompt, setPrompt] = useState("");
  const [aspectHint, setAspectHint] = useState("Match Canvas");

  const toolDef =
    AI_TOOLS.find((t) => t.id === mode) || AI_TOOLS.find((t) => t.id === "text_to_image")!;

  const handleGenerate = () => {
    const presetOpt = aspectHint !== "Match Canvas" ? `Aspect ratio: ${aspectHint}` : "";
    onRunGeneration(toolDef, prompt.trim(), presetOpt, referenceImageUrl, mode === "text_to_image");
  };

  return (
    <div className="flex h-full flex-col">
      <input
        ref={refInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onUploadReferenceImage(f);
          e.target.value = "";
        }}
      />

      <div className="flex-1 space-y-4 overflow-y-auto p-4 studio-scroll">
        <div className="flex items-start gap-2 rounded-lg border border-[#242834] bg-[#14171E] p-3">
          <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#60A5FA]" />
          <p className="text-[11px] leading-relaxed text-[#9AA1B0]">
            {aiConfigured
              ? "Connected to server-side Gemini image generation (/api/ai-edit). Results can be previewed and applied as editable layers."
              : "Requires a billing-enabled GEMINI_API_KEY in Settings > Secrets. Never generates fake placeholder images."}
          </p>
        </div>

        {/* Generation Mode Tabs */}
        <div className="grid grid-cols-3 gap-1 rounded-lg border border-[#242834] bg-[#0A0B0E] p-1">
          {(
            [
              { id: "text_to_image", label: "Text to Img" },
              { id: "image_to_image", label: "Img to Img" },
              { id: "bg_generate", label: "AI Backdrop" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setMode(t.id);
                onClearAIError();
              }}
              className={`min-h-[34px] rounded-md px-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                mode === t.id ? "bg-[#20242E] text-white" : "text-[#9AA1B0] hover:text-white"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Custom Prompt */}
        <div className="space-y-1.5">
          <label htmlFor="ai-gen-prompt" className="block text-xs font-medium text-[#9AA1B0]">
            Prompt
          </label>
          <textarea
            id="ai-gen-prompt"
            rows={4}
            value={prompt}
            onChange={(e) => {
              setPrompt(e.target.value);
              onClearAIError();
            }}
            placeholder={toolDef.promptPlaceholder}
            className="w-full rounded-lg border border-[#242834] bg-[#0A0B0E] px-3 py-2 text-xs text-[#F1F3F6] placeholder-[#697182] focus:border-[#2F80ED] focus:outline-none"
          />
          <div className="space-y-1 pt-1">
            {GEN_PROMPTS[mode].map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => {
                  setPrompt(sample);
                  onClearAIError();
                }}
                className="block w-full rounded-md border border-[#242834] bg-[#181B22] px-2.5 py-1.5 text-left text-[11px] text-[#9AA1B0] hover:text-white transition-colors"
              >
                {sample}
              </button>
            ))}
          </div>
        </div>

        {/* Aspect framing hint */}
        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-[#9AA1B0]">Composition Framing</span>
          <div className="grid grid-cols-4 gap-1 rounded-lg border border-[#242834] bg-[#0A0B0E] p-1">
            {["Match Canvas", "1:1", "4:5", "16:9"].map((ratio) => (
              <button
                key={ratio}
                type="button"
                onClick={() => setAspectHint(ratio)}
                className={`rounded py-1 text-[10px] font-medium whitespace-nowrap ${
                  aspectHint === ratio ? "bg-[#20242E] text-white" : "text-[#9AA1B0] hover:text-white"
                }`}
              >
                {ratio === "Match Canvas" ? "Auto" : ratio}
              </button>
            ))}
          </div>
        </div>

        {/* Reference Image Upload */}
        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-[#9AA1B0]">
            Reference Image (Optional)
          </span>
          {referenceImageUrl ? (
            <div className="flex items-center gap-2.5 rounded-lg border border-[#323848] bg-[#181B22] p-2">
              <img
                src={referenceImageUrl}
                alt="Reference"
                className="h-12 w-12 shrink-0 rounded border border-[#242834] object-cover"
              />
              <span className="min-w-0 flex-1 truncate text-xs text-[#F1F3F6]">
                {referenceImageName || "Reference photo"}
              </span>
              <button
                type="button"
                aria-label="Remove reference"
                onClick={onClearReferenceImage}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded bg-[#20242E] text-[#9AA1B0] hover:bg-[#E5484D] hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => refInputRef.current?.click()}
              className="flex min-h-[38px] w-full items-center justify-center gap-2 rounded-lg border border-dashed border-[#323848] bg-[#181B22] text-xs font-medium text-[#F1F3F6] hover:border-[#2F80ED]"
            >
              <ImagePlus className="h-4 w-4 text-[#2F80ED]" />
              <span>Upload Reference Photo</span>
            </button>
          )}
        </div>

        {aiProcessing && (
          <div className="space-y-2 rounded-lg border border-[#2F80ED]/50 bg-[#2F80ED]/10 p-3">
            <div className="flex items-center justify-between text-xs text-[#BFDBFE]">
              <span className="inline-flex items-center gap-2 font-medium">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>{aiProgressStage || "Generating image..."}</span>
              </span>
              <span className="font-mono-tabular text-[11px]">{aiProgressPercent}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#181B22]">
              <div
                className="h-full rounded-full bg-[#2F80ED] transition-all duration-300"
                style={{ width: `${Math.max(5, Math.min(100, aiProgressPercent))}%` }}
              />
            </div>
            <button
              type="button"
              onClick={onCancelAIRequest}
              className="w-full rounded-md border border-[#323848] bg-[#181B22] py-1.5 text-[11px] font-medium text-[#FCA5A5] hover:bg-[#20242E]"
            >
              Cancel Request
            </button>
          </div>
        )}

        {aiError && (
          <div className="flex items-start gap-2 rounded-lg border border-[#E5484D]/50 bg-[#E5484D]/12 p-3 text-xs text-[#FCA5A5]">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E5484D]" />
            <span className="flex-1 leading-snug">{aiError}</span>
            <button type="button" onClick={onClearAIError} className="shrink-0">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <button
          type="button"
          disabled={aiProcessing || !prompt.trim()}
          onClick={handleGenerate}
          className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-[#2F80ED] text-xs font-semibold text-white hover:bg-[#3D8EF5] disabled:opacity-50"
        >
          <Wand2 className="h-4 w-4" />
          <span>Generate Image</span>
        </button>

        {/* Preview of generated image */}
        {aiPendingResultUrl && (
          <div className="space-y-2 rounded-lg border border-[#2F80ED]/60 bg-[#2F80ED]/10 p-3">
            <div className="text-xs font-medium text-[#F1F3F6]">Generated Preview</div>
            <img
              src={aiPendingResultUrl}
              alt="Generated output"
              className="w-full rounded-md border border-[#242834] object-cover"
            />
          </div>
        )}

        {/* Real Generation History */}
        <div className="space-y-2 border-t border-[#1E222D] pt-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#F1F3F6]">Generation History</span>
            {generationHistory.length > 0 && (
              <button
                type="button"
                onClick={onClearHistory}
                className="inline-flex items-center gap-1 text-[11px] text-[#9AA1B0] hover:text-[#E5484D]"
              >
                <Trash2 className="h-3 w-3" />
                <span>Clear</span>
              </button>
            )}
          </div>
          {generationHistory.length === 0 ? (
            <p className="text-[11px] text-[#697182]">
              No generated images saved yet. Real server AI outputs appear here.
            </p>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              {generationHistory.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  title={item.prompt}
                  onClick={() => onSelectHistoryItem(item)}
                  className="group relative aspect-square overflow-hidden rounded-md border border-[#242834] bg-[#0A0B0E] hover:border-[#2F80ED]"
                >
                  <img
                    src={item.imageDataUrl}
                    alt={item.prompt}
                    className="h-full w-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="shrink-0 grid grid-cols-2 gap-2 border-t border-[#242834] bg-[#12141A] p-3">
        <button
          type="button"
          disabled={!aiPendingResultUrl}
          onClick={onDiscardResult}
          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-[#323848] bg-[#181B22] text-xs font-medium text-[#F1F3F6] disabled:opacity-40"
        >
          <X className="h-3.5 w-3.5" />
          <span>Discard</span>
        </button>
        <button
          type="button"
          disabled={!aiPendingResultUrl}
          onClick={onApplyToCanvas}
          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-[#2F80ED] text-xs font-semibold text-white disabled:opacity-40"
        >
          <Check className="h-3.5 w-3.5" />
          <span>Apply to Canvas</span>
        </button>
      </div>
    </div>
  );
}
