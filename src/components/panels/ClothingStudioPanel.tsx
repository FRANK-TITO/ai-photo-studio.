import { useRef, useState } from "react";
import {
  AlertTriangle,
  Brush,
  Check,
  ChevronDown,
  ChevronUp,
  Columns2,
  Download,
  Eraser,
  ImagePlus,
  Loader2,
  Redo2,
  RotateCcw,
  ShieldCheck,
  Shirt,
  Sparkles,
  Trash2,
  Undo2,
  Wand2,
  X,
} from "lucide-react";
import type { AIToolDefinition, FaceProtectionRegion } from "../../types/studio";
import { AI_TOOLS } from "../../data/presets";
import {
  DEFAULT_CLOTHING_SETTINGS,
  FABRIC_PATTERNS,
  FASHION_COLOR_SWATCHES,
  OUTFIT_STYLE_PRESETS,
  type ClothingCustomizationSettings,
  type GarmentType,
} from "../../utils/clothingEngine";

interface ClothingStudioPanelProps {
  settings: ClothingCustomizationSettings;
  hasMask: boolean;
  maskCoveragePercent: number | null;
  isDetecting: boolean;
  isPaintingClothingMask: boolean;
  identityProtectionEnabled: boolean;
  faceRegions: FaceProtectionRegion[];
  referenceImageUrl: string | null;
  referenceImageName: string | null;
  compareMode: boolean;
  canUndo: boolean;
  canRedo: boolean;
  aiConfigured: boolean;
  aiProcessing: boolean;
  aiProgressStage: string;
  aiProgressPercent: number;
  aiPendingResultUrl: string | null;
  aiError: string | null;
  onChangeSettings: (next: ClothingCustomizationSettings) => void;
  onCommitSettings: () => void;
  onDetectGarment: (type: GarmentType) => void;
  onTogglePaintMaskMode: (active: boolean) => void;
  onClearMask: () => void;
  onToggleIdentityProtection: (enabled: boolean) => void;
  onOpenFaceGuardTool: () => void;
  onUploadReferenceImage: (file: File) => void;
  onClearReferenceImage: () => void;
  onToggleCompare: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onApply: () => void;
  onCancel: () => void;
  onExportDirect: (format: "image/png" | "image/jpeg") => void;
  onRunAIReplace: (
    tool: AIToolDefinition,
    prompt: string,
    presetOption: string,
    referenceUrl: string | null
  ) => void;
  onClearAIError: () => void;
}

const GARMENT_TYPES: Array<{ id: GarmentType; label: string }> = [
  { id: "shirt", label: "Shirt" },
  { id: "trousers", label: "Trousers" },
  { id: "dress", label: "Dress" },
  { id: "jacket", label: "Jacket" },
  { id: "suit", label: "Suit" },
];

type FashionCategory = keyof typeof OUTFIT_STYLE_PRESETS;
const FASHION_CATEGORIES: FashionCategory[] = ["Formal", "Casual", "Business", "Traditional"];

export function ClothingStudioPanel({
  settings,
  hasMask,
  maskCoveragePercent,
  isDetecting,
  isPaintingClothingMask,
  identityProtectionEnabled,
  faceRegions,
  referenceImageUrl,
  referenceImageName,
  compareMode,
  canUndo,
  canRedo,
  aiConfigured,
  aiProcessing,
  aiProgressStage,
  aiProgressPercent,
  aiPendingResultUrl,
  aiError,
  onChangeSettings,
  onCommitSettings,
  onDetectGarment,
  onTogglePaintMaskMode,
  onClearMask,
  onToggleIdentityProtection,
  onOpenFaceGuardTool,
  onUploadReferenceImage,
  onClearReferenceImage,
  onToggleCompare,
  onUndo,
  onRedo,
  onApply,
  onCancel,
  onExportDirect,
  onRunAIReplace,
  onClearAIError,
}: ClothingStudioPanelProps) {
  const refFileInputRef = useRef<HTMLInputElement>(null);
  const [styleCategory, setStyleCategory] = useState<FashionCategory>("Business");
  const [aiPrompt, setAiPrompt] = useState("");
  const [selectedPreset, setSelectedPreset] = useState("");
  const [showAdvancedFabric, setShowAdvancedFabric] = useState(false);

  const lockedFaceCount = faceRegions.filter((r) => r.locked).length;
  const hasPendingChange = hasMask || Boolean(aiPendingResultUrl);

  const update = (patch: Partial<ClothingCustomizationSettings>, commit = false) => {
    if (commit) onCommitSettings();
    onChangeSettings({ ...settings, ...patch });
  };

  const clothesChangeTool =
    AI_TOOLS.find((t) => t.id === "clothes_change") || AI_TOOLS[0];

  const handleGenerateClick = () => {
    const colorSwatch = FASHION_COLOR_SWATCHES.find(
      (s) => s.hex.toLowerCase() === settings.targetColor.toLowerCase()
    );
    const colorLabel = settings.colorEnabled
      ? colorSwatch
        ? `${colorSwatch.name} (${settings.targetColor})`
        : settings.targetColor
      : "";
    const garmentLabel = settings.garmentType;
    const effectivePreset = [
      selectedPreset,
      `Garment target: ${garmentLabel}`,
      colorLabel ? `Preferred colour: ${colorLabel}` : "",
    ]
      .filter(Boolean)
      .join(" | ");

    onRunAIReplace(clothesChangeTool, aiPrompt.trim(), effectivePreset, referenceImageUrl);
  };

  return (
    <div className="flex h-full flex-col">
      <input
        ref={refFileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onUploadReferenceImage(f);
          e.target.value = "";
        }}
      />

      {/* Scrollable Workspace Content */}
      <div className="flex-1 space-y-4 overflow-y-auto p-4 studio-scroll">
        {/* Top Action Strip: Undo / Redo / Before-After */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={!canUndo}
              onClick={onUndo}
              title="Undo clothing edit"
              aria-label="Undo"
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#242834] bg-[#181B22] px-2.5 text-xs font-medium text-[#F1F3F6] hover:bg-[#20242E] disabled:opacity-40 transition-colors"
            >
              <Undo2 className="h-3.5 w-3.5" />
              <span>Undo</span>
            </button>
            <button
              type="button"
              disabled={!canRedo}
              onClick={onRedo}
              title="Redo clothing edit"
              aria-label="Redo"
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#242834] bg-[#181B22] px-2.5 text-xs font-medium text-[#F1F3F6] hover:bg-[#20242E] disabled:opacity-40 transition-colors"
            >
              <Redo2 className="h-3.5 w-3.5" />
              <span>Redo</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onToggleCompare}
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium whitespace-nowrap transition-colors ${
              compareMode
                ? "border-[#2F80ED] bg-[#2F80ED]/18 text-[#93C5FD]"
                : "border-[#242834] bg-[#181B22] text-[#9AA1B0] hover:text-white"
            }`}
          >
            <Columns2 className="h-3.5 w-3.5" />
            <span>{compareMode ? "Comparing" : "Before/After"}</span>
          </button>
        </div>

        {/* Identity Protection Guard */}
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
                      ? `Face, hair, skin & pose locked (${lockedFaceCount} region${lockedFaceCount === 1 ? "" : "s"})`
                      : "Active · mark a face box to lock exact pixels"
                    : "Off · edits rely on clothing mask only"}
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={identityProtectionEnabled}
              aria-label="Toggle identity protection"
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
            Adjust protected face regions
          </button>
        </div>

        {/* 1. GARMENT TYPE & SELECTION */}
        <div className="space-y-2.5 border-t border-[#1E222D] pt-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#F1F3F6]">Garment Selection</span>
            {hasMask && maskCoveragePercent !== null && (
              <span className="font-mono-tabular text-[11px] text-[#7DD3FC]">
                {maskCoveragePercent}% masked
              </span>
            )}
          </div>

          {/* All 5 garment types: Shirt, Trousers, Dress, Jacket, Suit */}
          <div className="grid grid-cols-5 gap-1">
            {GARMENT_TYPES.map((g) => {
              const active = settings.garmentType === g.id;
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => update({ garmentType: g.id }, true)}
                  className={`min-h-[36px] rounded-md border px-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                    active
                      ? "border-[#2F80ED] bg-[#2F80ED]/18 text-white"
                      : "border-[#242834] bg-[#181B22] text-[#9AA1B0] hover:border-[#323848] hover:text-white"
                  }`}
                >
                  {g.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={isDetecting}
            onClick={() => onDetectGarment(settings.garmentType)}
            className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-[#2F80ED]/60 bg-[#2F80ED]/15 px-3 text-xs font-semibold text-[#BFDBFE] hover:bg-[#2F80ED]/25 disabled:opacity-60 transition-colors"
          >
            {isDetecting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Detecting {settings.garmentType}...</span>
              </>
            ) : (
              <>
                <Shirt className="h-4 w-4" />
                <span>
                  {hasMask
                    ? `Re-detect ${settings.garmentType}`
                    : `Auto-Detect ${settings.garmentType}`}
                </span>
              </>
            )}
          </button>

          {/* Manual Brush & Eraser Controls */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                const nextActive = !(
                  isPaintingClothingMask && settings.maskBrushMode === "add"
                );
                update({ maskBrushMode: "add", showMaskOverlay: true });
                onTogglePaintMaskMode(nextActive);
              }}
              className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border text-xs font-medium transition-colors ${
                isPaintingClothingMask && settings.maskBrushMode === "add"
                  ? "border-[#38BDF8] bg-[#38BDF8]/18 text-[#7DD3FC]"
                  : "border-[#242834] bg-[#181B22] text-[#9AA1B0] hover:text-white"
              }`}
            >
              <Brush className="h-3.5 w-3.5" />
              <span>Brush</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const nextActive = !(
                  isPaintingClothingMask && settings.maskBrushMode === "erase"
                );
                update({ maskBrushMode: "erase", showMaskOverlay: true });
                onTogglePaintMaskMode(nextActive);
              }}
              className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border text-xs font-medium transition-colors ${
                isPaintingClothingMask && settings.maskBrushMode === "erase"
                  ? "border-[#E5484D] bg-[#E5484D]/18 text-[#FCA5A5]"
                  : "border-[#242834] bg-[#181B22] text-[#9AA1B0] hover:text-white"
              }`}
            >
              <Eraser className="h-3.5 w-3.5" />
              <span>Eraser</span>
            </button>
          </div>

          <SliderField
            label="Brush Size"
            value={settings.maskBrushSize}
            min={10}
            max={120}
            onChange={(v) => update({ maskBrushSize: v })}
          />

          <div className="flex items-center justify-between text-[11px] text-[#9AA1B0]">
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={settings.showMaskOverlay}
                onChange={(e) => update({ showMaskOverlay: e.target.checked })}
                className="h-3.5 w-3.5 accent-[#2F80ED]"
              />
              <span>Show mask overlay</span>
            </label>
            {hasMask && (
              <button
                type="button"
                onClick={onClearMask}
                className="inline-flex items-center gap-1 text-[#E5484D] hover:underline"
              >
                <Trash2 className="h-3 w-3" />
                <span>Clear mask</span>
              </button>
            )}
          </div>
        </div>

        {/* 2. CLOTHING COLOUR SELECTION */}
        <div className="space-y-2.5 border-t border-[#1E222D] pt-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#F1F3F6]">Clothing Colour</span>
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-[#9AA1B0]">
              <input
                type="checkbox"
                checked={settings.colorEnabled}
                onChange={(e) => update({ colorEnabled: e.target.checked }, true)}
                className="h-3.5 w-3.5 accent-[#2F80ED]"
              />
              <span>Apply</span>
            </label>
          </div>

          <div className="grid grid-cols-6 gap-1.5">
            {FASHION_COLOR_SWATCHES.map((swatch) => {
              const selected =
                settings.targetColor.toLowerCase() === swatch.hex.toLowerCase();
              return (
                <button
                  key={swatch.hex}
                  type="button"
                  title={swatch.name}
                  aria-label={swatch.name}
                  onClick={() => update({ targetColor: swatch.hex, colorEnabled: true }, true)}
                  className={`h-7 w-full rounded-md border transition-transform ${
                    selected
                      ? "scale-105 border-white ring-2 ring-[#2F80ED]"
                      : "border-white/15 hover:scale-105"
                  }`}
                  style={{ backgroundColor: swatch.hex }}
                />
              );
            })}
          </div>

          <div className="flex items-center justify-between text-xs text-[#9AA1B0]">
            <span>Custom colour</span>
            <div className="flex items-center gap-2">
              <span className="font-mono-tabular text-[11px] text-[#9AA1B0]">
                {settings.targetColor.toUpperCase()}
              </span>
              <input
                type="color"
                aria-label="Custom clothing colour"
                value={settings.targetColor}
                onChange={(e) => update({ targetColor: e.target.value, colorEnabled: true })}
                onBlur={onCommitSettings}
                className="h-7 w-10 cursor-pointer rounded border border-[#323848] bg-transparent"
              />
            </div>
          </div>

          {hasMask && settings.colorEnabled && (
            <SliderField
              label="Recolour Strength"
              value={settings.colorStrength}
              min={0}
              max={100}
              suffix="%"
              onChange={(v) => update({ colorStrength: v })}
              onCommit={onCommitSettings}
            />
          )}

          {/* Collapsible Fabric Pattern & Finish */}
          <button
            type="button"
            onClick={() => setShowAdvancedFabric((v) => !v)}
            className="flex w-full items-center justify-between rounded-md border border-[#242834] bg-[#14171E] px-2.5 py-2 text-[11px] font-medium text-[#9AA1B0] hover:text-white transition-colors"
          >
            <span>Pattern & Fabric Finish</span>
            {showAdvancedFabric ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>

          {showAdvancedFabric && (
            <div className="space-y-3 rounded-lg border border-[#242834] bg-[#14171E] p-2.5">
              <div className="grid grid-cols-3 gap-1">
                {FABRIC_PATTERNS.map((pat) => (
                  <button
                    key={pat.id}
                    type="button"
                    onClick={() => update({ pattern: pat.id }, true)}
                    className={`min-h-[30px] rounded border px-1 text-[10px] font-medium whitespace-nowrap transition-colors ${
                      settings.pattern === pat.id
                        ? "border-[#2F80ED] bg-[#2F80ED]/15 text-white"
                        : "border-[#242834] bg-[#181B22] text-[#9AA1B0] hover:text-white"
                    }`}
                  >
                    {pat.label}
                  </button>
                ))}
              </div>
              {settings.pattern !== "none" && (
                <>
                  <SliderField
                    label="Pattern Opacity"
                    value={settings.patternOpacity}
                    min={5}
                    max={100}
                    suffix="%"
                    onChange={(v) => update({ patternOpacity: v })}
                    onCommit={onCommitSettings}
                  />
                  <SliderField
                    label="Pattern Scale"
                    value={settings.patternScale}
                    min={50}
                    max={200}
                    suffix="%"
                    onChange={(v) => update({ patternScale: v })}
                    onCommit={onCommitSettings}
                  />
                </>
              )}
              <SliderField
                label="Contrast"
                value={settings.fabricContrast}
                min={-50}
                max={50}
                signed
                onChange={(v) => update({ fabricContrast: v })}
                onCommit={onCommitSettings}
              />
              <SliderField
                label="Lightness / Sheen"
                value={settings.fabricBrightness}
                min={-50}
                max={50}
                signed
                onChange={(v) => update({ fabricBrightness: v })}
                onCommit={onCommitSettings}
              />
              <SliderField
                label="Edge Feather"
                value={settings.edgeFeather}
                min={0}
                max={100}
                onChange={(v) => update({ edgeFeather: v })}
                onCommit={onCommitSettings}
              />
              <button
                type="button"
                onClick={() =>
                  update(
                    {
                      pattern: "none",
                      fabricContrast: 0,
                      fabricBrightness: 0,
                      edgeFeather: DEFAULT_CLOTHING_SETTINGS.edgeFeather,
                    },
                    true
                  )
                }
                className="inline-flex items-center gap-1 text-[11px] text-[#9AA1B0] hover:text-white"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset fabric finish</span>
              </button>
            </div>
          )}
        </div>

        {/* 3. AI OUTFIT PROMPT & REFERENCE UPLOAD */}
        <div className="space-y-3 border-t border-[#1E222D] pt-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#F1F3F6]">AI Outfit Generator</span>
            <Sparkles className="h-3.5 w-3.5 text-[#60A5FA]" />
          </div>

          <p className="rounded-lg border border-[#242834] bg-[#14171E] px-2.5 py-2 text-[11px] leading-relaxed text-[#9AA1B0]">
            {aiConfigured
              ? "Connected to server-side Gemini editing (/api/ai-edit). Unselected regions and protected face stay locked."
              : "Requires a billing-enabled GEMINI_API_KEY in Settings > Secrets. Never simulates fake outfits."}
          </p>

          {/* AI Prompt Box */}
          <div className="space-y-1.5">
            <label htmlFor="clothing-ai-prompt" className="block text-xs font-medium text-[#9AA1B0]">
              Describe Desired Outfit
            </label>
            <textarea
              id="clothing-ai-prompt"
              rows={3}
              value={aiPrompt}
              onChange={(e) => {
                setAiPrompt(e.target.value);
                onClearAIError();
              }}
              placeholder={`e.g., Tailored navy ${settings.garmentType} with matte wool texture and crisp collar...`}
              className="w-full rounded-lg border border-[#242834] bg-[#0A0B0E] px-3 py-2 text-xs text-[#F1F3F6] placeholder-[#697182] focus:border-[#2F80ED] focus:outline-none"
            />
          </div>

          {/* Style Quick Chips */}
          <div className="space-y-1.5">
            <div className="grid grid-cols-4 gap-1 rounded-lg border border-[#242834] bg-[#0A0B0E] p-1">
              {FASHION_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setStyleCategory(cat)}
                  className={`rounded py-1 text-[10px] font-medium whitespace-nowrap transition-colors ${
                    styleCategory === cat
                      ? "bg-[#20242E] text-white"
                      : "text-[#9AA1B0] hover:text-white"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
            <div className="space-y-1">
              {OUTFIT_STYLE_PRESETS[styleCategory].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setSelectedPreset(preset);
                    setAiPrompt(preset);
                    onClearAIError();
                  }}
                  className={`block w-full rounded-md border px-2.5 py-1.5 text-left text-[11px] leading-snug transition-colors ${
                    selectedPreset === preset
                      ? "border-[#2F80ED] bg-[#2F80ED]/15 text-white"
                      : "border-[#242834] bg-[#181B22] text-[#9AA1B0] hover:text-white"
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          {/* Reference Outfit Photograph Upload */}
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-[#9AA1B0]">
              Reference Outfit Photo (Optional)
            </span>
            {referenceImageUrl ? (
              <div className="flex items-center gap-2.5 rounded-lg border border-[#323848] bg-[#181B22] p-2">
                <img
                  src={referenceImageUrl}
                  alt="Reference outfit"
                  className="h-14 w-14 shrink-0 rounded-md border border-[#242834] object-cover"
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-medium text-[#F1F3F6]">
                    {referenceImageName || "Reference outfit"}
                  </div>
                  <div className="text-[11px] text-[#9AA1B0]">Garment transfer reference</div>
                </div>
                <button
                  type="button"
                  aria-label="Remove reference outfit photo"
                  onClick={onClearReferenceImage}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#20242E] text-[#9AA1B0] hover:bg-[#E5484D] hover:text-white transition-colors"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => refFileInputRef.current?.click()}
                className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-dashed border-[#323848] bg-[#181B22] px-3 text-xs font-medium text-[#F1F3F6] hover:border-[#2F80ED] hover:bg-[#20242E] transition-colors"
              >
                <ImagePlus className="h-4 w-4 text-[#2F80ED]" />
                <span>Upload Reference Outfit</span>
              </button>
            )}
          </div>

          {/* Processing Progress State */}
          {aiProcessing && (
            <div
              role="status"
              aria-live="polite"
              className="space-y-2 rounded-lg border border-[#2F80ED]/50 bg-[#2F80ED]/10 p-3"
            >
              <div className="flex items-center justify-between text-xs text-[#BFDBFE]">
                <span className="inline-flex items-center gap-2 font-medium">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>{aiProgressStage || "Generating outfit..."}</span>
                </span>
                <span className="font-mono-tabular text-[11px]">{aiProgressPercent}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#181B22]">
                <div
                  className="h-full rounded-full bg-[#2F80ED] transition-all duration-300"
                  style={{ width: `${Math.max(5, Math.min(100, aiProgressPercent))}%` }}
                />
              </div>
            </div>
          )}

          {/* Error Banner */}
          {aiError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-[#E5484D]/50 bg-[#E5484D]/12 p-3 text-xs text-[#FCA5A5]"
            >
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E5484D]" />
              <span className="flex-1 leading-snug">{aiError}</span>
              <button
                type="button"
                aria-label="Dismiss error"
                onClick={onClearAIError}
                className="shrink-0 text-[#FCA5A5] hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Pending AI Output Notice */}
          {aiPendingResultUrl && !aiProcessing && (
            <div className="rounded-lg border border-[#2F80ED]/60 bg-[#2F80ED]/12 p-2.5 text-[11px] text-[#BFDBFE]">
              Generated outfit is previewed on the canvas. Use <strong>Before/After</strong> to
              compare, then click <strong>Apply</strong> or <strong>Cancel</strong> below.
            </div>
          )}

          {/* Generate Outfit Button */}
          <button
            type="button"
            disabled={aiProcessing || (!aiPrompt.trim() && !referenceImageUrl)}
            onClick={handleGenerateClick}
            className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-[#2F80ED] text-xs font-semibold text-white hover:bg-[#3D8EF5] disabled:opacity-50 transition-colors"
          >
            {aiProcessing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Generating Outfit...</span>
              </>
            ) : (
              <>
                <Wand2 className="h-4 w-4" />
                <span>Generate Outfit</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Sticky Bottom Apply / Cancel / Save Controls */}
      <div className="shrink-0 space-y-2 border-t border-[#242834] bg-[#12141A] p-3">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-[#323848] bg-[#181B22] text-xs font-medium text-[#F1F3F6] hover:bg-[#20242E] transition-colors"
          >
            <X className="h-3.5 w-3.5" />
            <span>Cancel</span>
          </button>
          <button
            type="button"
            disabled={!hasPendingChange}
            onClick={onApply}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-[#2F80ED] text-xs font-semibold text-white hover:bg-[#3D8EF5] disabled:opacity-40 transition-colors"
          >
            <Check className="h-3.5 w-3.5" />
            <span>Apply</span>
          </button>
        </div>

        {hasPendingChange && (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onExportDirect("image/png")}
              className="inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg border border-[#242834] bg-[#14171E] text-[11px] font-medium text-[#F1F3F6] hover:bg-[#20242E] transition-colors"
            >
              <Download className="h-3.5 w-3.5 text-[#60A5FA]" />
              <span>Save PNG</span>
            </button>
            <button
              type="button"
              onClick={() => onExportDirect("image/jpeg")}
              className="inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg border border-[#242834] bg-[#14171E] text-[11px] font-medium text-[#F1F3F6] hover:bg-[#20242E] transition-colors"
            >
              <Download className="h-3.5 w-3.5 text-[#9AA1B0]" />
              <span>Save JPG</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function SliderField({
  label,
  value,
  min,
  max,
  signed = false,
  suffix = "",
  onChange,
  onCommit,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  signed?: boolean;
  suffix?: string;
  onChange: (v: number) => void;
  onCommit?: () => void;
}) {
  return (
    <div className="space-y-1">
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
        onPointerUp={onCommit}
        onKeyUp={onCommit}
        className="studio-slider"
      />
    </div>
  );
}
