import { useState } from "react";
import {
  AlertTriangle,
  Brush,
  Check,
  Columns2,
  Download,
  Eraser,
  Loader2,
  Redo2,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  SunMedium,
  Trash2,
  Undo2,
  UserCheck,
  Wand2,
  X,
} from "lucide-react";
import type { AIToolDefinition, FaceProtectionRegion } from "../../types/studio";
import { AI_TOOLS } from "../../data/presets";
import {
  AI_RETOUCH_PRESETS,
  STUDIO_LIGHTING_PRESETS,
  hasActiveRetouchAdjustments,
  type PortraitRetouchSettings,
} from "../../utils/retouchEngine";

interface RetouchStudioPanelProps {
  settings: PortraitRetouchSettings;
  hasBrushMask: boolean;
  isPaintingRetouchMask: boolean;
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
  onChangeSettings: (next: PortraitRetouchSettings) => void;
  onCommitSettings: () => void;
  onTogglePaintMaskMode: (active: boolean) => void;
  onFillFaceMask: () => void;
  onClearMask: () => void;
  onToggleIdentityProtection: (enabled: boolean) => void;
  onOpenFaceGuardTool: () => void;
  onToggleCompare: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onApply: () => void;
  onReset: () => void;
  onExportDirect: (format: "image/png" | "image/jpeg") => void;
  onRunAIRetouch: (tool: AIToolDefinition, prompt: string, presetOption: string) => void;
  onClearAIError: () => void;
}

export function RetouchStudioPanel({
  settings,
  hasBrushMask,
  isPaintingRetouchMask,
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
  onChangeSettings,
  onCommitSettings,
  onTogglePaintMaskMode,
  onFillFaceMask,
  onClearMask,
  onToggleIdentityProtection,
  onOpenFaceGuardTool,
  onToggleCompare,
  onUndo,
  onRedo,
  onApply,
  onReset,
  onExportDirect,
  onRunAIRetouch,
  onClearAIError,
}: RetouchStudioPanelProps) {
  const [aiPrompt, setAiPrompt] = useState("");
  const [selectedPreset, setSelectedPreset] = useState("");

  const hasLocalEdits = hasActiveRetouchAdjustments(settings);
  const canApply = hasLocalEdits || Boolean(aiPendingResultUrl);
  const lockedFaceCount = faceRegions.filter((r) => r.locked).length;

  const retouchTool =
    AI_TOOLS.find((t) => t.id === "portrait_retouch") || AI_TOOLS[0];

  const update = (patch: Partial<PortraitRetouchSettings>, commit = false) => {
    if (commit) onCommitSettings();
    onChangeSettings({ ...settings, ...patch });
  };

  return (
    <div className="flex h-full flex-col">
      {/* Scrollable Studio Controls */}
      <div className="flex-1 space-y-4 overflow-y-auto p-4 studio-scroll">
        {/* Top Action Strip: Undo / Redo / Before-After */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={!canUndo}
              onClick={onUndo}
              title="Undo retouch"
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
              title="Redo retouch"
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

        {/* Identity Preservation Notice */}
        <div className="rounded-lg border border-[#242834] bg-[#181B22] p-3">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2">
              <ShieldCheck
                className={`mt-0.5 h-4 w-4 shrink-0 ${
                  identityProtectionEnabled ? "text-[#38BDF8]" : "text-[#697182]"
                }`}
              />
              <div>
                <div className="text-xs font-medium text-[#F1F3F6]">Identity Preservation</div>
                <p className="mt-0.5 text-[11px] leading-snug text-[#9AA1B0]">
                  {lockedFaceCount > 0
                    ? `Preserving original face geometry & pores (${lockedFaceCount} anchor${lockedFaceCount === 1 ? "" : "s"})`
                    : "Frequency separation preserves facial structure & authentic skin texture"}
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={identityProtectionEnabled}
              aria-label="Toggle identity preservation"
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
            Adjust face anchor region
          </button>
        </div>

        {/* Master Retouch Intensity & Selective Brush Mode */}
        <div className="space-y-3 border-t border-[#1E222D] pt-3">
          <SliderField
            label="Master Intensity"
            value={settings.masterIntensity}
            min={0}
            max={100}
            suffix="%"
            onChange={(v) => update({ masterIntensity: v })}
            onCommit={onCommitSettings}
          />

          <div className="grid grid-cols-2 gap-1 rounded-lg border border-[#242834] bg-[#0A0B0E] p-1">
            <button
              type="button"
              onClick={() => {
                update({ selectiveMode: false }, true);
                onTogglePaintMaskMode(false);
              }}
              className={`min-h-[32px] rounded-md text-xs font-medium transition-colors ${
                !settings.selectiveMode
                  ? "bg-[#20242E] text-white"
                  : "text-[#9AA1B0] hover:text-white"
              }`}
            >
              Full Portrait
            </button>
            <button
              type="button"
              onClick={() => update({ selectiveMode: true }, true)}
              className={`min-h-[32px] rounded-md text-xs font-medium transition-colors ${
                settings.selectiveMode
                  ? "bg-[#20242E] text-white"
                  : "text-[#9AA1B0] hover:text-white"
              }`}
            >
              Brush Selective
            </button>
          </div>

          {settings.selectiveMode && (
            <div className="space-y-2.5 rounded-lg border border-[#242834] bg-[#14171E] p-3">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const nextActive = !(
                      isPaintingRetouchMask && settings.brushMode === "add"
                    );
                    update({ brushMode: "add", showBrushOverlay: true });
                    onTogglePaintMaskMode(nextActive);
                  }}
                  className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-md border text-xs font-medium transition-colors ${
                    isPaintingRetouchMask && settings.brushMode === "add"
                      ? "border-[#38BDF8] bg-[#38BDF8]/18 text-[#7DD3FC]"
                      : "border-[#242834] bg-[#181B22] text-[#9AA1B0] hover:text-white"
                  }`}
                >
                  <Brush className="h-3.5 w-3.5" />
                  <span>Retouch Brush</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const nextActive = !(
                      isPaintingRetouchMask && settings.brushMode === "erase"
                    );
                    update({ brushMode: "erase", showBrushOverlay: true });
                    onTogglePaintMaskMode(nextActive);
                  }}
                  className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-md border text-xs font-medium transition-colors ${
                    isPaintingRetouchMask && settings.brushMode === "erase"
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
                value={settings.brushSize}
                min={10}
                max={120}
                onChange={(v) => update({ brushSize: v })}
              />

              <div className="flex items-center justify-between gap-2 text-[11px] text-[#9AA1B0]">
                <button
                  type="button"
                  onClick={onFillFaceMask}
                  className="font-medium text-[#60A5FA] hover:text-[#93C5FD]"
                >
                  Fill face area
                </button>
                <label className="flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={settings.showBrushOverlay}
                    onChange={(e) => update({ showBrushOverlay: e.target.checked })}
                    className="h-3.5 w-3.5 accent-[#2F80ED]"
                  />
                  <span>Overlay</span>
                </label>
                {hasBrushMask && (
                  <button
                    type="button"
                    onClick={onClearMask}
                    className="inline-flex items-center gap-1 text-[#E5484D] hover:underline"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>Clear</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* 1. SKIN RETOUCHING (LOCAL FREQUENCY SEPARATION) */}
        <div className="space-y-2.5 border-t border-[#1E222D] pt-3">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F1F3F6]">
              <UserCheck className="h-3.5 w-3.5 text-[#38BDF8]" />
              <span>Skin Retouching</span>
            </span>
            <span className="text-[10px] text-[#697182]">Local processing</span>
          </div>

          <SliderField
            label="Blemish & Acne Reduction"
            value={settings.blemishReduction}
            min={0}
            max={100}
            onChange={(v) => update({ blemishReduction: v })}
            onCommit={onCommitSettings}
          />
          <SliderField
            label="Natural Skin Smoothing"
            value={settings.skinSmoothing}
            min={0}
            max={100}
            onChange={(v) => update({ skinSmoothing: v })}
            onCommit={onCommitSettings}
          />
          <SliderField
            label="Wrinkle Reduction"
            value={settings.wrinkleReduction}
            min={0}
            max={100}
            onChange={(v) => update({ wrinkleReduction: v })}
            onCommit={onCommitSettings}
          />
          <SliderField
            label="Skin Tone Balance"
            value={settings.skinToneShift}
            min={-50}
            max={50}
            signed
            onChange={(v) => update({ skinToneShift: v })}
            onCommit={onCommitSettings}
          />
          <SliderField
            label="Preserve Skin Texture"
            value={settings.texturePreserve}
            min={20}
            max={100}
            suffix="%"
            onChange={(v) => update({ texturePreserve: v })}
            onCommit={onCommitSettings}
          />
        </div>

        {/* 2. FACE ENHANCEMENT */}
        <div className="space-y-2.5 border-t border-[#1E222D] pt-3">
          <span className="block text-xs font-semibold text-[#F1F3F6]">Face Enhancement</span>
          <SliderField
            label="Portrait Clarity"
            value={settings.clarity}
            min={0}
            max={100}
            onChange={(v) => update({ clarity: v })}
            onCommit={onCommitSettings}
          />
          <SliderField
            label="Eyes & Detail Enhance"
            value={settings.eyeEnhance}
            min={0}
            max={100}
            onChange={(v) => update({ eyeEnhance: v })}
            onCommit={onCommitSettings}
          />
          <SliderField
            label="Teeth Whitening"
            value={settings.teethWhitening}
            min={0}
            max={100}
            onChange={(v) => update({ teethWhitening: v })}
            onCommit={onCommitSettings}
          />
          <SliderField
            label="Reduce Unwanted Shadows"
            value={settings.shadowReduction}
            min={0}
            max={100}
            onChange={(v) => update({ shadowReduction: v })}
            onCommit={onCommitSettings}
          />
          <SliderField
            label="Facial Fill Lighting"
            value={settings.faceLighting}
            min={-50}
            max={50}
            signed
            onChange={(v) => update({ faceLighting: v })}
            onCommit={onCommitSettings}
          />
        </div>

        {/* 3. PROFESSIONAL LIGHTING */}
        <div className="space-y-2.5 border-t border-[#1E222D] pt-3">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F1F3F6]">
            <SunMedium className="h-3.5 w-3.5 text-[#F59E0B]" />
            <span>Professional Lighting</span>
          </span>
          <SliderField
            label="Brightness"
            value={settings.brightness}
            min={-50}
            max={50}
            signed
            onChange={(v) => update({ brightness: v })}
            onCommit={onCommitSettings}
          />
          <SliderField
            label="Exposure"
            value={settings.exposure}
            min={-50}
            max={50}
            signed
            onChange={(v) => update({ exposure: v })}
            onCommit={onCommitSettings}
          />
          <SliderField
            label="Highlights"
            value={settings.highlights}
            min={-50}
            max={50}
            signed
            onChange={(v) => update({ highlights: v })}
            onCommit={onCommitSettings}
          />
          <SliderField
            label="Shadows"
            value={settings.shadows}
            min={-50}
            max={50}
            signed
            onChange={(v) => update({ shadows: v })}
            onCommit={onCommitSettings}
          />
          <SliderField
            label="Contrast"
            value={settings.contrast}
            min={-50}
            max={50}
            signed
            onChange={(v) => update({ contrast: v })}
            onCommit={onCommitSettings}
          />

          <div className="space-y-1.5 pt-1">
            <span className="block text-xs font-medium text-[#9AA1B0]">
              Studio Lighting Effect
            </span>
            <div className="grid grid-cols-3 gap-1">
              {STUDIO_LIGHTING_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => update({ studioLighting: preset.id }, true)}
                  className={`min-h-[32px] rounded-md border px-1 text-[10px] font-medium whitespace-nowrap transition-colors ${
                    settings.studioLighting === preset.id
                      ? "border-[#2F80ED] bg-[#2F80ED]/18 text-white"
                      : "border-[#242834] bg-[#181B22] text-[#9AA1B0] hover:text-white"
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {settings.studioLighting !== "none" && (
            <SliderField
              label="Lighting Strength"
              value={settings.lightingIntensity}
              min={5}
              max={100}
              suffix="%"
              onChange={(v) => update({ lightingIntensity: v })}
              onCommit={onCommitSettings}
            />
          )}
        </div>

        {/* 4. REAL AI PORTRAIT RETOUCHING (SERVER BACKEND) */}
        <div className="space-y-3 border-t border-[#1E222D] pt-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#F1F3F6]">AI Portrait Retouch</span>
            <Sparkles className="h-3.5 w-3.5 text-[#60A5FA]" />
          </div>

          <p className="rounded-lg border border-[#242834] bg-[#14171E] px-2.5 py-2 text-[11px] leading-relaxed text-[#9AA1B0]">
            {aiConfigured
              ? "Connected to server-side Gemini retouching (/api/ai-edit). Never alters facial identity or geometry."
              : "Requires a billing-enabled GEMINI_API_KEY in Settings > Secrets. Local skin, eye & lighting controls above work offline."}
          </p>

          <div className="space-y-1">
            {AI_RETOUCH_PRESETS.map((preset) => (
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

          <textarea
            rows={2}
            value={aiPrompt}
            onChange={(e) => {
              setAiPrompt(e.target.value);
              onClearAIError();
            }}
            placeholder="Describe subtle editorial retouching instructions..."
            aria-label="AI portrait retouch prompt"
            className="w-full rounded-lg border border-[#242834] bg-[#0A0B0E] px-3 py-2 text-xs text-[#F1F3F6] placeholder-[#697182] focus:border-[#2F80ED] focus:outline-none"
          />

          {aiProcessing && (
            <div
              role="status"
              aria-live="polite"
              className="space-y-2 rounded-lg border border-[#2F80ED]/50 bg-[#2F80ED]/10 p-3"
            >
              <div className="flex items-center justify-between text-xs text-[#BFDBFE]">
                <span className="inline-flex items-center gap-2 font-medium">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>{aiProgressStage || "Retouching portrait..."}</span>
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

          {aiPendingResultUrl && !aiProcessing && (
            <div className="rounded-lg border border-[#2F80ED]/60 bg-[#2F80ED]/12 p-2.5 text-[11px] text-[#BFDBFE]">
              AI retouch result is previewed on canvas. Use <strong>Before/After</strong> to
              compare, then click <strong>Apply</strong> or <strong>Reset</strong>.
            </div>
          )}

          <button
            type="button"
            disabled={aiProcessing}
            onClick={() => onRunAIRetouch(retouchTool, aiPrompt.trim(), selectedPreset)}
            className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg bg-[#2F80ED] text-xs font-semibold text-white hover:bg-[#3D8EF5] disabled:opacity-50 transition-colors"
          >
            {aiProcessing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Processing AI Retouch...</span>
              </>
            ) : (
              <>
                <Wand2 className="h-4 w-4" />
                <span>Run AI Retouch</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Sticky Footer: Reset / Apply / High-Res Export */}
      <div className="shrink-0 space-y-2 border-t border-[#242834] bg-[#12141A] p-3">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onReset}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-[#323848] bg-[#181B22] text-xs font-medium text-[#F1F3F6] hover:bg-[#20242E] transition-colors"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset</span>
          </button>
          <button
            type="button"
            disabled={!canApply}
            onClick={onApply}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-[#2F80ED] text-xs font-semibold text-white hover:bg-[#3D8EF5] disabled:opacity-40 transition-colors"
          >
            <Check className="h-3.5 w-3.5" />
            <span>Apply</span>
          </button>
        </div>

        {canApply && (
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
