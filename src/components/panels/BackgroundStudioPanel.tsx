import { useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  Download,
  ImagePlus,
  Loader2,
  RotateCcw,
  Scissors,
  ShieldCheck,
  Sparkles,
  Wand2,
  X,
} from "lucide-react";
import type { AIToolDefinition, FaceProtectionRegion } from "../../types/studio";
import {
  BACKGROUND_PRESETS,
  DEFAULT_BACKGROUND_SETTINGS,
  type BackgroundEditSettings,
} from "../../data/backgroundPresets";
import { AI_TOOLS } from "../../data/presets";

interface BackgroundStudioPanelProps {
  settings: BackgroundEditSettings;
  hasCutout: boolean;
  cutoutCoveragePercent: number | null;
  isSegmenting: boolean;
  identityProtectionEnabled: boolean;
  faceRegions: FaceProtectionRegion[];
  aiConfigured: boolean;
  aiProcessing: boolean;
  aiPendingResultUrl: string | null;
  aiError: string | null;
  onChangeSettings: (next: BackgroundEditSettings) => void;
  onRunLocalRemoval: () => void;
  onUploadCustomBackground: (file: File) => void;
  onClearCustomBackground: () => void;
  onToggleIdentityProtection: (enabled: boolean) => void;
  onOpenFaceGuardTool: () => void;
  onApplyBackground: () => void;
  onCancelBackground: () => void;
  onExportDirect: (format: "image/png" | "image/jpeg") => void;
  onRunAIGenerate: (tool: AIToolDefinition, prompt: string, presetOption: string) => void;
  onApplyAIResult: () => void;
  onDiscardAIResult: () => void;
  onClearAIError: () => void;
}

const AI_BG_PRESETS = [
  "Minimalist sunlit architectural loft",
  "Nordic coastal cliff overcast twilight",
  "Modern gallery atrium with soft skylights",
  "Warm concrete photography studio",
];

export function BackgroundStudioPanel({
  settings,
  hasCutout,
  cutoutCoveragePercent,
  isSegmenting,
  identityProtectionEnabled,
  faceRegions,
  aiConfigured,
  aiProcessing,
  aiPendingResultUrl,
  aiError,
  onChangeSettings,
  onRunLocalRemoval,
  onUploadCustomBackground,
  onClearCustomBackground,
  onToggleIdentityProtection,
  onOpenFaceGuardTool,
  onApplyBackground,
  onCancelBackground,
  onExportDirect,
  onRunAIGenerate,
  onApplyAIResult,
  onDiscardAIResult,
  onClearAIError,
}: BackgroundStudioPanelProps) {
  const bgFileInputRef = useRef<HTMLInputElement>(null);
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiPreset, setAiPreset] = useState("");
  const lockedFaceCount = faceRegions.filter((r) => r.locked).length;

  const update = (patch: Partial<BackgroundEditSettings>) => {
    onChangeSettings({ ...settings, ...patch });
  };

  const resetBgControls = () => {
    update({
      blur: 0,
      brightness: 0,
      contrast: 0,
      offsetX: 0,
      offsetY: 0,
      scale: 100,
      lightingTemp: 0,
      lightingMatch: 25,
    });
  };

  const bgGenerateTool =
    AI_TOOLS.find((t) => t.id === "bg_generate") || AI_TOOLS[0];

  return (
    <div className="space-y-4 p-4">
      <input
        ref={bgFileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onUploadCustomBackground(f);
          e.target.value = "";
        }}
      />

      {/* Mode Switcher */}
      <div className="grid grid-cols-3 gap-1 rounded-lg border border-[#242834] bg-[#0A0B0E] p-1">
        {(
          [
            { id: "remove", label: "Remove" },
            { id: "replace", label: "Replace" },
            { id: "generate", label: "AI Generate" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => update({ mode: tab.id })}
            className={`min-h-[34px] rounded-md px-2 text-xs font-medium whitespace-nowrap transition-colors ${
              settings.mode === tab.id
                ? "bg-[#20242E] text-white"
                : "text-[#9AA1B0] hover:text-white"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Identity Preservation Guard */}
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
                    ? `${lockedFaceCount} face region${lockedFaceCount === 1 ? "" : "s"} strictly preserved`
                    : "Guard ready · add a face box to lock pixels"
                  : "Off · foreground edge rules only"}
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
          className="mt-2 text-[11px] font-medium text-[#60A5FA] hover:text-[#93C5FD] transition-colors"
        >
          Manage protected face regions
        </button>
      </div>

      {/* TAB 1: LOCAL BACKGROUND REMOVAL */}
      {settings.mode === "remove" && (
        <div className="space-y-4">
          <button
            type="button"
            disabled={isSegmenting}
            onClick={onRunLocalRemoval}
            className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-[#2F80ED] px-4 text-xs font-semibold text-white hover:bg-[#3D8EF5] disabled:opacity-60 transition-colors"
          >
            {isSegmenting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Separating Subject...</span>
              </>
            ) : (
              <>
                <Scissors className="h-4 w-4" />
                <span>{hasCutout ? "Re-run Local Cutout" : "Separate Subject (Local)"}</span>
              </>
            )}
          </button>

          {hasCutout && cutoutCoveragePercent !== null && (
            <div className="flex items-center justify-between text-[11px] text-[#9AA1B0]">
              <span>Foreground retained</span>
              <span className="font-mono-tabular text-[#F1F3F6]">{cutoutCoveragePercent}%</span>
            </div>
          )}

          <div className="space-y-3 border-t border-[#1E222D] pt-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[#F1F3F6]">Edge &amp; Hair Refinement</span>
              <button
                type="button"
                onClick={() =>
                  update({
                    sensitivity: DEFAULT_BACKGROUND_SETTINGS.sensitivity,
                    edgeFeather: DEFAULT_BACKGROUND_SETTINGS.edgeFeather,
                    hairSoftness: DEFAULT_BACKGROUND_SETTINGS.hairSoftness,
                    spillSuppression: DEFAULT_BACKGROUND_SETTINGS.spillSuppression,
                  })
                }
                className="text-[11px] text-[#9AA1B0] hover:text-white"
              >
                Reset
              </button>
            </div>

            <SliderControl
              label="Sensitivity"
              value={settings.sensitivity}
              min={10}
              max={95}
              onChange={(v) => update({ sensitivity: v })}
            />
            <SliderControl
              label="Edge Feather"
              value={settings.edgeFeather}
              min={0}
              max={100}
              onChange={(v) => update({ edgeFeather: v })}
            />
            <SliderControl
              label="Hair Softness"
              value={settings.hairSoftness}
              min={0}
              max={100}
              onChange={(v) => update({ hairSoftness: v })}
            />
            <SliderControl
              label="Spill Suppression"
              value={settings.spillSuppression}
              min={0}
              max={100}
              onChange={(v) => update({ spillSuppression: v })}
            />

            {hasCutout && (
              <label className="flex cursor-pointer items-center justify-between pt-1 text-xs text-[#9AA1B0]">
                <span>Show segmentation mask</span>
                <input
                  type="checkbox"
                  checked={settings.showMaskPreview}
                  onChange={(e) => update({ showMaskPreview: e.target.checked })}
                  className="h-4 w-4 accent-[#2F80ED]"
                />
              </label>
            )}
          </div>

          <p className="text-[11px] leading-relaxed text-[#697182]">
            Runs locally via border-sampled flood fill, soft hair-edge alpha feathering, and
            locked face protection. Works best on studio or clean backdrops.
          </p>
        </div>
      )}

      {/* TAB 2: BACKGROUND REPLACEMENT & CONTROLS */}
      {settings.mode === "replace" && (
        <div className="space-y-4">
          {!hasCutout && (
            <div className="space-y-2 rounded-lg border border-[#2F80ED]/40 bg-[#2F80ED]/10 p-3">
              <p className="text-[11px] leading-snug text-[#BFDBFE]">
                Separate the foreground subject first so replacement backdrops sit cleanly behind
                your subject.
              </p>
              <button
                type="button"
                disabled={isSegmenting}
                onClick={onRunLocalRemoval}
                className="inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-md bg-[#2F80ED] text-xs font-medium text-white hover:bg-[#3D8EF5] disabled:opacity-60"
              >
                {isSegmenting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Separating...</span>
                  </>
                ) : (
                  <>
                    <Scissors className="h-3.5 w-3.5" />
                    <span>Separate Subject Now</span>
                  </>
                )}
              </button>
            </div>
          )}

          {/* Custom Background Upload */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => bgFileInputRef.current?.click()}
              className="flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-lg border border-dashed border-[#323848] bg-[#181B22] px-3 text-xs font-medium text-[#F1F3F6] hover:border-[#2F80ED] hover:bg-[#20242E] transition-colors"
            >
              <ImagePlus className="h-4 w-4 text-[#2F80ED]" />
              <span>{settings.customImageUrl ? "Change Gallery Image" : "Import Background"}</span>
            </button>
            {settings.customImageUrl && (
              <button
                type="button"
                aria-label="Remove custom background"
                onClick={onClearCustomBackground}
                className="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-lg border border-[#323848] bg-[#181B22] text-[#9AA1B0] hover:text-[#E5484D]"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Built-in Presets */}
          <div className="space-y-2">
            <span className="block text-xs font-medium text-[#9AA1B0]">Studio Presets</span>
            <div className="grid grid-cols-3 gap-2">
              {BACKGROUND_PRESETS.map((preset) => {
                const selected = !settings.customImageUrl && settings.presetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      onClearCustomBackground();
                      update({ presetId: preset.id, customImageUrl: null });
                    }}
                    className={`overflow-hidden rounded-lg border text-left transition-colors ${
                      selected
                        ? "border-[#2F80ED] ring-1 ring-[#2F80ED]"
                        : "border-[#242834] hover:border-[#323848]"
                    }`}
                  >
                    <div
                      className={`h-11 w-full ${
                        preset.kind === "transparent" ? "studio-checkerboard" : ""
                      }`}
                      style={
                        preset.kind === "transparent"
                          ? undefined
                          : { background: preset.previewCss }
                      }
                    />
                    <div className="truncate bg-[#14171E] px-1.5 py-1 text-[10px] text-[#D1D5DB]">
                      {preset.name}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Background Controls */}
          <div className="space-y-3 border-t border-[#1E222D] pt-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#F1F3F6]">Background Controls</span>
              <button
                type="button"
                onClick={resetBgControls}
                className="inline-flex items-center gap-1 text-[11px] text-[#9AA1B0] hover:text-white"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset</span>
              </button>
            </div>

            <SliderControl
              label="Blur Intensity"
              value={settings.blur}
              min={0}
              max={100}
              onChange={(v) => update({ blur: v })}
            />
            <SliderControl
              label="Brightness"
              value={settings.brightness}
              min={-80}
              max={80}
              signed
              onChange={(v) => update({ brightness: v })}
            />
            <SliderControl
              label="Contrast"
              value={settings.contrast}
              min={-80}
              max={80}
              signed
              onChange={(v) => update({ contrast: v })}
            />
            <SliderControl
              label="Scale"
              value={settings.scale}
              min={60}
              max={240}
              suffix="%"
              onChange={(v) => update({ scale: v })}
            />
            <SliderControl
              label="Position X"
              value={settings.offsetX}
              min={-50}
              max={50}
              signed
              suffix="%"
              onChange={(v) => update({ offsetX: v })}
            />
            <SliderControl
              label="Position Y"
              value={settings.offsetY}
              min={-50}
              max={50}
              signed
              suffix="%"
              onChange={(v) => update({ offsetY: v })}
            />
            <SliderControl
              label="Lighting Warmth"
              value={settings.lightingTemp}
              min={-100}
              max={100}
              signed
              onChange={(v) => update({ lightingTemp: v })}
            />
            <SliderControl
              label="Ambient Match"
              value={settings.lightingMatch}
              min={0}
              max={100}
              suffix="%"
              onChange={(v) => update({ lightingMatch: v })}
            />
          </div>
        </div>
      )}

      {/* TAB 3: AI BACKGROUND GENERATION */}
      {settings.mode === "generate" && (
        <div className="space-y-4">
          <div className="flex items-start gap-2 rounded-lg border border-[#242834] bg-[#14171E] p-3">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#60A5FA]" />
            <p className="text-[11px] leading-relaxed text-[#9AA1B0]">
              {aiConfigured
                ? "Connected to server-side Gemini image generation (/api/ai-edit). Original face regions remain locked."
                : "Requires a billing-enabled GEMINI_API_KEY in Settings > Secrets. This studio never simulates AI generation."}
            </p>
          </div>

          {aiError && (
            <div className="flex items-start gap-2 rounded-lg border border-[#E5484D]/45 bg-[#E5484D]/10 p-3 text-xs text-[#FCA5A5]">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E5484D]" />
              <span>{aiError}</span>
            </div>
          )}

          {aiPendingResultUrl && (
            <div className="space-y-2.5 rounded-lg border border-[#2F80ED]/60 bg-[#2F80ED]/10 p-3">
              <div className="text-xs font-medium text-[#F1F3F6]">Generated result ready</div>
              <img
                src={aiPendingResultUrl}
                alt="AI background preview"
                className="aspect-[4/3] w-full rounded-md object-cover border border-[#242834]"
              />
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onDiscardAIResult}
                  className="rounded-lg border border-[#323848] bg-[#181B22] py-1.5 text-xs font-medium text-[#9AA1B0]"
                >
                  Discard
                </button>
                <button
                  type="button"
                  onClick={onApplyAIResult}
                  className="rounded-lg bg-[#2F80ED] py-1.5 text-xs font-medium text-white"
                >
                  Apply Layer
                </button>
              </div>
            </div>
          )}

          <div className="space-y-2">
            <label htmlFor="bg-ai-prompt" className="block text-xs font-medium text-[#9AA1B0]">
              Describe desired background
            </label>
            <textarea
              id="bg-ai-prompt"
              rows={3}
              value={aiPrompt}
              onChange={(e) => {
                setAiPrompt(e.target.value);
                onClearAIError();
              }}
              placeholder="e.g., Warm minimalist concrete gallery atrium with soft diffused afternoon daylight and subtle depth of field..."
              className="w-full rounded-lg border border-[#242834] bg-[#0A0B0E] px-3 py-2 text-xs text-[#F1F3F6] placeholder-[#697182] focus:border-[#2F80ED] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {AI_BG_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  setAiPreset(preset);
                  setAiPrompt(preset);
                }}
                className={`rounded-md border px-2 py-1 text-[11px] transition-colors ${
                  aiPreset === preset
                    ? "border-[#2F80ED] bg-[#2F80ED]/15 text-white"
                    : "border-[#242834] bg-[#181B22] text-[#9AA1B0] hover:text-white"
                }`}
              >
                {preset}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={aiProcessing || !aiPrompt.trim()}
            onClick={() => onRunAIGenerate(bgGenerateTool, aiPrompt, aiPreset)}
            className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-[#2F80ED] text-xs font-semibold text-white hover:bg-[#3D8EF5] disabled:opacity-50 transition-colors"
          >
            {aiProcessing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Generating via Gemini...</span>
              </>
            ) : (
              <>
                <Wand2 className="h-4 w-4" />
                <span>Generate Background (Server AI)</span>
              </>
            )}
          </button>
        </div>
      )}

      {/* Shared Apply / Cancel / Save PNG / JPG Bar when a local cutout draft is active */}
      {hasCutout && (
        <div className="space-y-2 border-t border-[#242834] pt-4">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onCancelBackground}
              className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-[#323848] bg-[#181B22] text-xs font-medium text-[#9AA1B0] hover:text-white transition-colors"
            >
              <X className="h-3.5 w-3.5" />
              <span>Cancel Edit</span>
            </button>
            <button
              type="button"
              onClick={onApplyBackground}
              className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg bg-[#2F80ED] text-xs font-semibold text-white hover:bg-[#3D8EF5] transition-colors"
            >
              <Check className="h-3.5 w-3.5" />
              <span>Apply to Layer</span>
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onExportDirect("image/png")}
              className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border border-[#242834] bg-[#14171E] text-[11px] font-medium text-[#F1F3F6] hover:bg-[#20242E] transition-colors"
            >
              <Download className="h-3.5 w-3.5 text-[#60A5FA]" />
              <span>Save PNG</span>
            </button>
            <button
              type="button"
              onClick={() => onExportDirect("image/jpeg")}
              className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border border-[#242834] bg-[#14171E] text-[11px] font-medium text-[#F1F3F6] hover:bg-[#20242E] transition-colors"
            >
              <Download className="h-3.5 w-3.5 text-[#9AA1B0]" />
              <span>Save JPG</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function SliderControl({
  label,
  value,
  min,
  max,
  signed = false,
  suffix = "",
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  signed?: boolean;
  suffix?: string;
  onChange: (value: number) => void;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-[#9AA1B0]">{label}</span>
        <span className="font-mono-tabular text-[11px] text-[#F1F3F6]">
          {signed && value > 0 ? `+${value}` : value}
          {suffix}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        aria-label={label}
        onChange={(e) => onChange(Number(e.target.value))}
        className="studio-slider"
      />
    </div>
  );
}
