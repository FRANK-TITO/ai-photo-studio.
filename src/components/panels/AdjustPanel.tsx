import { Check, RotateCcw, X } from "lucide-react";
import type { ImageAdjustments } from "../../types/studio";
import { DEFAULT_ADJUSTMENTS } from "../../data/presets";

interface AdjustPanelProps {
  adjustments: ImageAdjustments;
  onChange: (next: ImageAdjustments) => void;
  onCommit: (label: string) => void;
  onCancel?: () => void;
  onApply?: () => void;
}

interface SliderSpec {
  key: keyof ImageAdjustments;
  label: string;
  min: number;
  max: number;
}

const GROUPS: Array<{ title: string; sliders: SliderSpec[] }> = [
  {
    title: "Light & Tone",
    sliders: [
      { key: "exposure", label: "Exposure", min: -100, max: 100 },
      { key: "brightness", label: "Brightness", min: -100, max: 100 },
      { key: "contrast", label: "Contrast", min: -100, max: 100 },
      { key: "highlights", label: "Highlights", min: -100, max: 100 },
      { key: "shadows", label: "Shadows", min: -100, max: 100 },
      { key: "whites", label: "Whites", min: -100, max: 100 },
      { key: "blacks", label: "Blacks", min: -100, max: 100 },
      { key: "gamma", label: "Gamma", min: -50, max: 50 },
    ],
  },
  {
    title: "Colour Balance",
    sliders: [
      { key: "saturation", label: "Saturation", min: -100, max: 100 },
      { key: "vibrance", label: "Vibrance", min: -100, max: 100 },
      { key: "temperature", label: "Temperature", min: -100, max: 100 },
      { key: "tint", label: "Tint", min: -100, max: 100 },
      { key: "hue", label: "Hue", min: -180, max: 180 },
    ],
  },
  {
    title: "Detail & Texture",
    sliders: [
      { key: "sharpness", label: "Sharpness", min: 0, max: 100 },
      { key: "clarity", label: "Clarity", min: 0, max: 100 },
      { key: "blur", label: "Blur", min: 0, max: 100 },
      { key: "vignette", label: "Vignette", min: 0, max: 100 },
      { key: "grain", label: "Grain", min: 0, max: 100 },
    ],
  },
];

export function AdjustPanel({
  adjustments,
  onChange,
  onCommit,
  onCancel,
  onApply,
}: AdjustPanelProps) {
  const hasAny = (Object.keys(DEFAULT_ADJUSTMENTS) as Array<keyof ImageAdjustments>).some(
    (k) => (adjustments[k] ?? 0) !== 0
  );

  return (
    <div className="flex h-full flex-col">
      <div className="flex-1 space-y-5 overflow-y-auto p-4 studio-scroll">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-[#9AA1B0]">Tone, Colour &amp; Detail</span>
          <button
            type="button"
            disabled={!hasAny}
            onClick={() => {
              onChange({ ...DEFAULT_ADJUSTMENTS });
              onCommit("Reset all adjustments");
            }}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-[#9AA1B0] hover:bg-[#20242E] hover:text-white disabled:opacity-35 transition-colors"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Reset</span>
          </button>
        </div>

        {GROUPS.map((group) => (
          <div
            key={group.title}
            className="space-y-3 border-t border-[#1E222D] pt-4 first:border-t-0 first:pt-0"
          >
            <h3 className="text-xs font-semibold text-[#F1F3F6]">{group.title}</h3>
            <div className="space-y-3">
              {group.sliders.map((slider) => {
                const val = adjustments[slider.key] ?? 0;
                return (
                  <div key={slider.key} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <button
                        type="button"
                        title="Double-click to reset slider"
                        onDoubleClick={() => {
                          if (val !== 0) {
                            onChange({ ...adjustments, [slider.key]: 0 });
                            onCommit(`Reset ${slider.label}`);
                          }
                        }}
                        className="text-[#9AA1B0] hover:text-[#F1F3F6] transition-colors"
                      >
                        {slider.label}
                      </button>
                      <span
                        className={`font-mono-tabular text-[11px] ${
                          val !== 0 ? "text-[#2F80ED]" : "text-[#697182]"
                        }`}
                      >
                        {val > 0 ? `+${val}` : val}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={slider.min}
                      max={slider.max}
                      value={val}
                      aria-label={slider.label}
                      onChange={(e) =>
                        onChange({ ...adjustments, [slider.key]: Number(e.target.value) })
                      }
                      onPointerUp={() => onCommit(`Adjusted ${slider.label}`)}
                      onKeyUp={() => onCommit(`Adjusted ${slider.label}`)}
                      className="studio-slider"
                    />
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {(onCancel || onApply) && (
        <div className="shrink-0 grid grid-cols-2 gap-2 border-t border-[#242834] bg-[#12141A] p-3">
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-[#323848] bg-[#181B22] text-xs font-medium text-[#F1F3F6] hover:bg-[#20242E]"
          >
            <X className="h-3.5 w-3.5" />
            <span>Cancel</span>
          </button>
          <button
            type="button"
            onClick={onApply}
            className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg bg-[#2F80ED] text-xs font-semibold text-white hover:bg-[#3D8EF5]"
          >
            <Check className="h-3.5 w-3.5" />
            <span>Apply</span>
          </button>
        </div>
      )}
    </div>
  );
}
