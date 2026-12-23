import { useState } from "react";
import {
  AlertTriangle,
  Brush,
  Check,
  Columns2,
  Eraser,
  Loader2,
  Redo2,
  ShieldCheck,
  Sparkles,
  SquareDashedMousePointer,
  Trash2,
  Undo2,
  Wand2,
  X,
} from "lucide-react";
import type { AIToolDefinition, FaceProtectionRegion } from "../../types/studio";
import { AI_TOOLS } from "../../data/presets";

export type ObjectEditMode =
  | "object_remove"
  | "object_replace"
  | "object_insert"
  | "generative_fill";

interface ObjectStudioPanelProps {
  hasObjectMask: boolean;
  hasRectSelection: boolean;
  isPaintingObjectMask: boolean;
  objectBrushMode: "add" | "erase";
  objectBrushSize: number;
  showMaskOverlay: boolean;
  identityProtectionEnabled: boolean;
  faceRegions: FaceProtectionRegion[];
  compareMode: boolean;
  canUndo: boolean;
  canRedo: boolean;
  aiConfigured: boolean;
  aiProcessing: boolean;
  aiProgressStage: string;
  aiProgressPercent: number;
  aiPendingResultUrl: string | null;
  aiError: string | null;
  onChangeBrushMode: (mode: "add" | "erase") => void;
  onChangeBrushSize: (size: number) => void;
  onToggleMaskOverlay: (show: boolean) => void;
  onTogglePaintMaskMode: (active: boolean) => void;
  onOpenRectSelection: () => void;
  onClearMask: () => void;
  onToggleIdentityProtection: (enabled: boolean) => void;
  onOpenFaceGuardTool: () => void;
  onToggleCompare: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onRunObjectAI: (tool: AIToolDefinition, prompt: string, presetOption: string) => void;
  onCancelAIRequest: () => void;
  onApply: () => void;
  onCancel: () => void;
  onClearAIError: () => void;
}

const OBJECT_MODES: Array<{ id: ObjectEditMode; label: string; hint: string }> = [
  {
    id: "object_remove",
    label: "Remove",
    hint: "Remove unwanted objects, cables, blemishes, or people and reconstruct the background.",
  },
  {
    id: "object_replace",
    label: "Replace",
    hint: "Swap the masked object with a new element matched to scene light.",
  },
  {
    id: "object_insert",
    label: "Insert",
    hint: "Add a new object inside the selected area with natural shadows.",
  },
  {
    id: "generative_fill",
    label: "Gen Fill",
    hint: "Reconstruct or synthesize photographic textures inside the mask.",
  },
];

const QUICK_PROMPTS: Record<ObjectEditMode, string[]> = {
  object_remove: [
    "Remove unwanted person in the background cleanly",
    "Remove stray wires, signs, and background clutter",
    "Clean dust spots and surface reflections",
  ],
  object_replace: [
    "Replace with a minimalist ceramic vase and eucalyptus",
    "Replace with a brushed aluminum studio lamp",
    "Replace with hardcover art books",
  ],
  object_insert: [
    "Insert a warm pendant light overhead",
    "Insert a potted monstera plant by the wall",
    "Insert a matte ceramic coffee cup on the surface",
  ],
  generative_fill: [
    "Extend seamless dark charcoal studio backdrop",
    "Reconstruct clean architectural concrete wall texture",
    "Fill selected area with soft natural foliage bokeh",
  ],
};

export function ObjectStudioPanel({
  hasObjectMask,
  hasRectSelection,
  isPaintingObjectMask,
  objectBrushMode,
  objectBrushSize,
  showMaskOverlay,
  identityProtectionEnabled,
  faceRegions,
  compareMode,
  canUndo,
  canRedo,
  aiConfigured,
  aiProcessing,
  aiProgressStage,
  aiProgressPercent,
  aiPendingResultUrl,
  aiError,
  onChangeBrushMode,
  onChangeBrushSize,
  onToggleMaskOverlay,
  onTogglePaintMaskMode,
  onOpenRectSelection,
  onClearMask,
  onToggleIdentityProtection,
  onOpenFaceGuardTool,
  onToggleCompare,
  onUndo,
  onRedo,
  onRunObjectAI,
  onCancelAIRequest,
  onApply,
  onCancel,
  onClearAIError,
}: ObjectStudioPanelProps) {
  const [mode, setMode] = useState<ObjectEditMode>("object_remove");
  const [prompt, setPrompt] = useState("");
  const [selectedPreset, setSelectedPreset] = useState("");

  const activeTool =
    AI_TOOLS.find((t) => t.id === mode) || AI_TOOLS.find((t) => t.id === "object_remove")!;
  const lockedFaceCount = faceRegions.filter((r) => r.locked).length;
  const hasSelection = hasObjectMask || hasRectSelection;

  return (
    <div className="flex h-full flex-col">
      <div className="flex-1 space-y-4 overflow-y-auto p-4 studio-scroll">
        {/* Undo / Redo / Compare */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={!canUndo}
              onClick={onUndo}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#242834] bg-[#181B22] px-2.5 text-xs font-medium text-[#F1F3F6] hover:bg-[#20242E] disabled:opacity-40"
            >
              <Undo2 className="h-3.5 w-3.5" />
              <span>Undo</span>
            </button>
            <button
              type="button"
              disabled={!canRedo}
              onClick={onRedo}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#242834] bg-[#181B22] px-2.5 text-xs font-medium text-[#F1F3F6] hover:bg-[#20242E] disabled:opacity-40"
            >
              <Redo2 className="h-3.5 w-3.5" />
              <span>Redo</span>
            </button>
          </div>
          <button
            type="button"
            onClick={onToggleCompare}
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium ${
              compareMode
                ? "border-[#2F80ED] bg-[#2F80ED]/18 text-[#93C5FD]"
                : "border-[#242834] bg-[#181B22] text-[#9AA1B0] hover:text-white"
            }`}
          >
            <Columns2 className="h-3.5 w-3.5" />
            <span>{compareMode ? "Comparing" : "Before/After"}</span>
          </button>
        </div>

        {/* Identity Protection */}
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
                      ? `Protected (${lockedFaceCount} locked face region${lockedFaceCount === 1 ? "" : "s"})`
                      : "Active · unselected regions stay preserved"
                    : "Off · full mask control"}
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
            className="mt-2 text-[11px] font-medium text-[#60A5FA] hover:text-[#93C5FD]"
          >
            Manage face regions
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="space-y-2 border-t border-[#1E222D] pt-3">
          <span className="block text-xs font-semibold text-[#F1F3F6]">Object Mode</span>
          <div className="grid grid-cols-4 gap-1 rounded-lg border border-[#242834] bg-[#0A0B0E] p-1">
            {OBJECT_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setMode(m.id);
                  setSelectedPreset("");
                  onClearAIError();
                }}
                className={`min-h-[32px] rounded-md px-1 text-[10px] font-medium whitespace-nowrap transition-colors ${
                  mode === m.id ? "bg-[#20242E] text-white" : "text-[#9AA1B0] hover:text-white"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
          <p className="text-[11px] leading-snug text-[#9AA1B0]">
            {OBJECT_MODES.find((m) => m.id === mode)?.hint}
          </p>
        </div>

        {/* Manual Brush / Eraser / Rectangle Selection */}
        <div className="space-y-2.5 border-t border-[#1E222D] pt-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#F1F3F6]">Object Selection</span>
            {hasSelection && (
              <button
                type="button"
                onClick={onClearMask}
                className="inline-flex items-center gap-1 text-[11px] text-[#E5484D] hover:underline"
              >
                <Trash2 className="h-3 w-3" />
                <span>Clear</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() => {
                const next = !(isPaintingObjectMask && objectBrushMode === "add");
                onChangeBrushMode("add");
                onToggleMaskOverlay(true);
                onTogglePaintMaskMode(next);
              }}
              className={`inline-flex min-h-[36px] items-center justify-center gap-1 rounded-lg border text-[11px] font-medium ${
                isPaintingObjectMask && objectBrushMode === "add"
                  ? "border-[#E5484D] bg-[#E5484D]/18 text-[#FCA5A5]"
                  : "border-[#242834] bg-[#181B22] text-[#9AA1B0] hover:text-white"
              }`}
            >
              <Brush className="h-3.5 w-3.5" />
              <span>Brush</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const next = !(isPaintingObjectMask && objectBrushMode === "erase");
                onChangeBrushMode("erase");
                onToggleMaskOverlay(true);
                onTogglePaintMaskMode(next);
              }}
              className={`inline-flex min-h-[36px] items-center justify-center gap-1 rounded-lg border text-[11px] font-medium ${
                isPaintingObjectMask && objectBrushMode === "erase"
                  ? "border-[#38BDF8] bg-[#38BDF8]/18 text-[#7DD3FC]"
                  : "border-[#242834] bg-[#181B22] text-[#9AA1B0] hover:text-white"
              }`}
            >
              <Eraser className="h-3.5 w-3.5" />
              <span>Eraser</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onTogglePaintMaskMode(false);
                onOpenRectSelection();
              }}
              className={`inline-flex min-h-[36px] items-center justify-center gap-1 rounded-lg border text-[11px] font-medium ${
                hasRectSelection
                  ? "border-[#2F80ED] bg-[#2F80ED]/18 text-[#BFDBFE]"
                  : "border-[#242834] bg-[#181B22] text-[#9AA1B0] hover:text-white"
              }`}
            >
              <SquareDashedMousePointer className="h-3.5 w-3.5" />
              <span>Box</span>
            </button>
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-[#9AA1B0]">Brush Size</span>
              <span className="font-mono-tabular text-[11px] text-[#F1F3F6]">
                {objectBrushSize}px
              </span>
            </div>
            <input
              type="range"
              min={10}
              max={120}
              value={objectBrushSize}
              onChange={(e) => onChangeBrushSize(Number(e.target.value))}
              className="studio-slider"
            />
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-[11px] text-[#9AA1B0]">
            <input
              type="checkbox"
              checked={showMaskOverlay}
              onChange={(e) => onToggleMaskOverlay(e.target.checked)}
              className="h-3.5 w-3.5 accent-[#E5484D]"
            />
            <span>Show selection mask overlay</span>
          </label>
        </div>

        {/* Prompt & Server AI Execution */}
        <div className="space-y-3 border-t border-[#1E222D] pt-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#F1F3F6]">Text-Guided Editing</span>
            <Sparkles className="h-3.5 w-3.5 text-[#60A5FA]" />
          </div>

          <p className="rounded-lg border border-[#242834] bg-[#14171E] px-2.5 py-2 text-[11px] leading-relaxed text-[#9AA1B0]">
            {aiConfigured
              ? "Connected to server-side Gemini object editing (/api/ai-edit). Unmasked regions stay untouched."
              : "Requires a billing-enabled GEMINI_API_KEY in Settings > Secrets. Never simulates object removal or fill."}
          </p>

          <div className="space-y-1">
            {QUICK_PROMPTS[mode].map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => {
                  setSelectedPreset(p);
                  setPrompt(p);
                  onClearAIError();
                }}
                className={`block w-full rounded-md border px-2.5 py-1.5 text-left text-[11px] transition-colors ${
                  selectedPreset === p
                    ? "border-[#2F80ED] bg-[#2F80ED]/15 text-white"
                    : "border-[#242834] bg-[#181B22] text-[#9AA1B0] hover:text-white"
                }`}
              >
                {p}
              </button>
            ))}
          </div>

          <textarea
            rows={3}
            value={prompt}
            onChange={(e) => {
              setPrompt(e.target.value);
              onClearAIError();
            }}
            placeholder={activeTool.promptPlaceholder}
            className="w-full rounded-lg border border-[#242834] bg-[#0A0B0E] px-3 py-2 text-xs text-[#F1F3F6] placeholder-[#697182] focus:border-[#2F80ED] focus:outline-none"
          />

          {aiProcessing && (
            <div className="space-y-2 rounded-lg border border-[#2F80ED]/50 bg-[#2F80ED]/10 p-3">
              <div className="flex items-center justify-between text-xs text-[#BFDBFE]">
                <span className="inline-flex items-center gap-2 font-medium">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>{aiProgressStage || "Processing object edit..."}</span>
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
              <button
                type="button"
                onClick={onClearAIError}
                className="shrink-0 text-[#FCA5A5] hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {aiPendingResultUrl && !aiProcessing && (
            <div className="rounded-lg border border-[#2F80ED]/60 bg-[#2F80ED]/12 p-2.5 text-[11px] text-[#BFDBFE]">
              Object edit previewed on canvas. Use <strong>Before/After</strong> to inspect, then{" "}
              <strong>Apply</strong> or <strong>Cancel</strong>.
            </div>
          )}

          <button
            type="button"
            disabled={aiProcessing || (!prompt.trim() && !hasSelection)}
            onClick={() => onRunObjectAI(activeTool, prompt.trim(), selectedPreset)}
            className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-[#2F80ED] text-xs font-semibold text-white hover:bg-[#3D8EF5] disabled:opacity-50"
          >
            <Wand2 className="h-4 w-4" />
            <span>
              {mode === "object_remove"
                ? "Remove Selected Object"
                : mode === "object_replace"
                  ? "Replace Object"
                  : mode === "object_insert"
                    ? "Insert Object"
                    : "Run Generative Fill"}
            </span>
          </button>
        </div>
      </div>

      {/* Sticky Footer */}
      <div className="shrink-0 grid grid-cols-2 gap-2 border-t border-[#242834] bg-[#12141A] p-3">
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-[#323848] bg-[#181B22] text-xs font-medium text-[#F1F3F6] hover:bg-[#20242E]"
        >
          <X className="h-3.5 w-3.5" />
          <span>Cancel</span>
        </button>
        <button
          type="button"
          disabled={!aiPendingResultUrl}
          onClick={onApply}
          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-[#2F80ED] text-xs font-semibold text-white hover:bg-[#3D8EF5] disabled:opacity-40"
        >
          <Check className="h-3.5 w-3.5" />
          <span>Apply</span>
        </button>
      </div>
    </div>
  );
}
