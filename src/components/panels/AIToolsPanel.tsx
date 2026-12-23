import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Eraser,
  Image as ImageIcon,
  Layers,
  Loader2,
  Paintbrush,
  Palette,
  PlusCircle,
  RefreshCw,
  Scissors,
  ShieldCheck,
  Shirt,
  SlidersHorizontal,
  Sparkles,
  SquareDashed,
  UserCheck,
  Wand2,
} from "lucide-react";
import type { AIToolDefinition, AIToolId, FaceProtectionRegion } from "../../types/studio";
import { AI_TOOLS } from "../../data/presets";

interface AIToolsPanelProps {
  categoryFilter?: AIToolDefinition["category"];
  sectionTitle?: string;
  identityProtectionEnabled: boolean;
  faceRegions: FaceProtectionRegion[];
  aiConfigured: boolean;
  hasSelection: boolean;
  isProcessing: boolean;
  pendingResultUrl: string | null;
  errorMessage: string | null;
  onToggleIdentityProtection: (enabled: boolean) => void;
  onOpenFaceGuardTool: () => void;
  onOpenSelectTool?: () => void;
  onRunTool: (tool: AIToolDefinition, prompt: string, presetOption: string) => void;
  onApplyPendingResult: () => void;
  onDiscardPendingResult: () => void;
  onClearError: () => void;
}

const TOOL_ICONS: Record<AIToolId, typeof Wand2> = {
  bg_remove: Scissors,
  bg_replace: Layers,
  bg_generate: ImageIcon,
  clothes_change: Shirt,
  outfit_color: Palette,
  object_remove: Eraser,
  object_replace: RefreshCw,
  object_insert: PlusCircle,
  generative_fill: Sparkles,
  text_to_image: Sparkles,
  image_to_image: Wand2,
  photo_enhance: SlidersHorizontal,
  portrait_retouch: UserCheck,
};

export function AIToolsPanel({
  categoryFilter,
  sectionTitle,
  identityProtectionEnabled,
  faceRegions,
  aiConfigured,
  hasSelection,
  isProcessing,
  pendingResultUrl,
  errorMessage,
  onToggleIdentityProtection,
  onOpenFaceGuardTool,
  onOpenSelectTool,
  onRunTool,
  onApplyPendingResult,
  onDiscardPendingResult,
  onClearError,
}: AIToolsPanelProps) {
  const [selectedToolId, setSelectedToolId] = useState<AIToolId | null>(null);
  const [prompt, setPrompt] = useState("");
  const [presetOption, setPresetOption] = useState("");

  useEffect(() => {
    setSelectedToolId(null);
    setPrompt("");
    setPresetOption("");
  }, [categoryFilter]);

  const visibleTools = categoryFilter
    ? AI_TOOLS.filter((t) => t.category === categoryFilter)
    : AI_TOOLS;

  const activeTool = visibleTools.find((t) => t.id === selectedToolId) || null;
  const lockedFaceCount = faceRegions.filter((r) => r.locked).length;

  const handleSelectTool = (tool: AIToolDefinition) => {
    setSelectedToolId(tool.id);
    setPrompt("");
    setPresetOption("");
    onClearError();
  };

  return (
    <div className="space-y-4 p-4">
      {/* Persistent Identity Protection Guard Control */}
      <div className="rounded-lg border border-[#242834] bg-[#181B22] p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2">
            <ShieldCheck
              className={`mt-0.5 h-4 w-4 shrink-0 ${
                identityProtectionEnabled ? "text-[#38BDF8]" : "text-[#697182]"
              }`}
            />
            <div>
              <div className="text-xs font-medium text-[#F1F3F6]">Identity Protection</div>
              <p className="mt-0.5 text-[11px] leading-snug text-[#9AA1B0]">
                {identityProtectionEnabled
                  ? lockedFaceCount > 0
                    ? `${lockedFaceCount} face region${lockedFaceCount === 1 ? "" : "s"} locked & composited`
                    : "Prompt guard active · add region to hard-lock"
                  : "Off · AI edits may touch all regions"}
              </p>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={identityProtectionEnabled}
            onClick={() => onToggleIdentityProtection(!identityProtectionEnabled)}
            className={`h-5 w-9 shrink-0 rounded-full p-0.5 transition-colors ${
              identityProtectionEnabled ? "bg-[#2F80ED]" : "bg-[#2A2F3D]"
            }`}
          >
            <span
              className={`block h-4 w-4 rounded-full bg-white transition-transform ${
                identityProtectionEnabled ? "translate-x-4" : "translate-x-0"
              }`}
            />
          </button>
        </div>
        <button
          type="button"
          onClick={onOpenFaceGuardTool}
          className="mt-2.5 text-[11px] font-medium text-[#60A5FA] hover:text-[#93C5FD] transition-colors"
        >
          Manage face protection regions
        </button>
      </div>

      {/* Live Preview Pending Result Controls */}
      {pendingResultUrl && (
        <div className="space-y-3 rounded-lg border border-[#2F80ED]/60 bg-[#2F80ED]/10 p-3">
          <div className="text-xs font-medium text-[#F1F3F6]">AI result ready to review</div>
          <div className="overflow-hidden rounded-md border border-[#242834]">
            <img
              src={pendingResultUrl}
              alt="AI edited result preview"
              className="aspect-[4/3] w-full object-cover"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onDiscardPendingResult}
              className="rounded-lg border border-[#323848] bg-[#181B22] py-1.5 text-xs font-medium text-[#9AA1B0] hover:text-white transition-colors"
            >
              Discard
            </button>
            <button
              type="button"
              onClick={onApplyPendingResult}
              className="rounded-lg bg-[#2F80ED] py-1.5 text-xs font-medium text-white hover:bg-[#3D8EF5] transition-colors"
            >
              Apply as Layer
            </button>
          </div>
        </div>
      )}

      {/* Honest Server Error Display */}
      {errorMessage && (
        <div className="space-y-2 rounded-lg border border-[#E5484D]/45 bg-[#E5484D]/10 p-3">
          <div className="flex items-start gap-2 text-xs text-[#FCA5A5]">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E5484D]" />
            <span className="leading-relaxed">{errorMessage}</span>
          </div>
        </div>
      )}

      {/* Tool Detail or Grid */}
      {!activeTool ? (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-xs text-[#9AA1B0]">
            <span className="font-medium text-[#F1F3F6]">
              {sectionTitle || "Gemini Studio Tools"}
            </span>
            {!aiConfigured && (
              <span className="text-[11px] text-[#EAB308]">Billing key needed</span>
            )}
          </div>

          {!aiConfigured && (
            <p className="rounded-lg border border-[#242834] bg-[#14171E] px-3 py-2 text-[11px] leading-relaxed text-[#9AA1B0]">
              Connect a billing-enabled <span className="font-mono-tabular text-[#D1D5DB]">GEMINI_API_KEY</span>{" "}
              in Settings &gt; Secrets to execute live AI edits. No simulated edits are generated.
            </p>
          )}

          {categoryFilter === "Object" && onOpenSelectTool && (
            <button
              type="button"
              onClick={onOpenSelectTool}
              className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-[#323848] bg-[#181B22] px-3 text-xs font-medium text-[#F1F3F6] hover:bg-[#20242E] transition-colors"
            >
              <SquareDashed className="h-3.5 w-3.5 text-[#60A5FA]" />
              <span>{hasSelection ? "Adjust Selection Marquee" : "Select Object Region"}</span>
            </button>
          )}

          <div className="space-y-1.5">
            {visibleTools.map((tool) => {
              const Icon = TOOL_ICONS[tool.id];
              return (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => handleSelectTool(tool)}
                  className="flex w-full items-start gap-3 rounded-lg border border-[#242834] bg-[#181B22] p-3 text-left transition-colors hover:border-[#323848] hover:bg-[#20242E]"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[#12141A] text-[#60A5FA]">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-medium text-[#F1F3F6]">{tool.name}</div>
                    <p className="mt-0.5 text-[11px] leading-snug text-[#9AA1B0]">
                      {tool.description}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <button
            type="button"
            onClick={() => {
              setSelectedToolId(null);
              onClearError();
            }}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#9AA1B0] hover:text-white transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to {sectionTitle || "AI Tools"}</span>
          </button>

          <div>
            <h3 className="text-sm font-semibold text-[#F1F3F6]">{activeTool.name}</h3>
            <p className="mt-1 text-xs leading-relaxed text-[#9AA1B0]">{activeTool.description}</p>
          </div>

          {hasSelection && (
            <div className="flex items-center gap-2 rounded-md border border-[#2F80ED]/30 bg-[#2F80ED]/10 px-2.5 py-2 text-[11px] text-[#93C5FD]">
              <Paintbrush className="h-3.5 w-3.5 shrink-0" />
              <span>Active selection marquee will be sent as an edit mask.</span>
            </div>
          )}

          <div className="space-y-2">
            <label htmlFor="ai-tool-prompt" className="block text-xs font-medium text-[#9AA1B0]">
              Editing Instruction {activeTool.promptRequired ? "" : "(Optional)"}
            </label>
            <textarea
              id="ai-tool-prompt"
              rows={3}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={activeTool.promptPlaceholder}
              className="w-full rounded-lg border border-[#242834] bg-[#0A0B0E] px-3 py-2 text-xs text-[#F1F3F6] placeholder-[#697182] focus:border-[#2F80ED] focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <span className="block text-[11px] font-medium text-[#697182]">Quick Presets</span>
            <div className="flex flex-wrap gap-1.5">
              {activeTool.presets.map((preset) => {
                const selected = presetOption === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setPresetOption(selected ? "" : preset);
                      if (!prompt.trim()) setPrompt(preset);
                    }}
                    className={`rounded-md border px-2.5 py-1 text-[11px] transition-colors ${
                      selected
                        ? "border-[#2F80ED] bg-[#2F80ED]/15 text-white"
                        : "border-[#242834] bg-[#181B22] text-[#9AA1B0] hover:text-white"
                    }`}
                  >
                    {preset}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            disabled={isProcessing || (activeTool.promptRequired && !prompt.trim() && !presetOption.trim())}
            onClick={() => onRunTool(activeTool, prompt, presetOption)}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#2F80ED] py-2.5 text-xs font-semibold text-white hover:bg-[#3D8EF5] disabled:opacity-50 transition-colors"
          >
            {isProcessing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Processing via Gemini...</span>
              </>
            ) : (
              <>
                <Wand2 className="h-4 w-4" />
                <span>Run {activeTool.shortName}</span>
              </>
            )}
          </button>

          <p className="text-[11px] leading-snug text-[#697182]">
            Processed on the server via Gemini image editing. Results are non-destructive and applied
            as a separate editable layer.
          </p>
        </div>
      )}
    </div>
  );
}
