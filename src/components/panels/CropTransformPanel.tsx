import { Check, FlipHorizontal, FlipVertical, RotateCcw, RotateCw, X } from "lucide-react";
import type { TransformState } from "../../types/studio";

interface CropTransformPanelProps {
  width: number;
  height: number;
  cropAspect: number | null;
  transform: TransformState;
  onSelectRatio: (ratio: number | null) => void;
  onApplyCrop: () => void;
  onCancelCrop: () => void;
  onRotateLeft: () => void;
  onRotateRight: () => void;
  onFlipH: () => void;
  onFlipV: () => void;
  onStraightenChange: (value: number) => void;
  onStraightenCommit: () => void;
  onResetTransform: () => void;
}

const CROP_RATIOS: Array<{ label: string; value: number | null }> = [
  { label: "Free", value: null },
  { label: "1:1", value: 1 },
  { label: "4:5", value: 4 / 5 },
  { label: "3:4", value: 3 / 4 },
  { label: "4:3", value: 4 / 3 },
  { label: "16:9", value: 16 / 9 },
  { label: "9:16", value: 9 / 16 },
];

export function CropTransformPanel({
  width,
  height,
  cropAspect,
  transform,
  onSelectRatio,
  onApplyCrop,
  onCancelCrop,
  onRotateLeft,
  onRotateRight,
  onFlipH,
  onFlipV,
  onStraightenChange,
  onStraightenCommit,
  onResetTransform,
}: CropTransformPanelProps) {
  const hasTransform =
    transform.rotation !== 0 ||
    transform.straighten !== 0 ||
    transform.flipH ||
    transform.flipV;

  return (
    <div className="space-y-6 p-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-[#F1F3F6]">Crop &amp; Geometry</h3>
          <p className="font-mono-tabular mt-0.5 text-[11px] text-[#697182]">
            {width} × {height} px
          </p>
        </div>
        <button
          type="button"
          onClick={onResetTransform}
          disabled={!hasTransform}
          className="rounded-md px-2 py-1 text-[11px] font-medium text-[#9AA1B0] hover:bg-[#20242E] hover:text-white disabled:opacity-35 transition-colors"
        >
          Reset
        </button>
      </div>

      {/* Aspect Ratios */}
      <div className="space-y-2.5">
        <span className="block text-xs font-medium text-[#9AA1B0]">Aspect Ratio</span>
        <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
          {CROP_RATIOS.map((r) => {
            const active = cropAspect === r.value;
            return (
              <button
                key={r.label}
                type="button"
                onClick={() => onSelectRatio(r.value)}
                className={`min-h-[38px] rounded-lg border px-2 text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? "border-[#2F80ED] bg-[#2F80ED]/15 text-white"
                    : "border-[#242834] bg-[#181B22] text-[#9AA1B0] hover:border-[#323848] hover:text-white"
                }`}
              >
                {r.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Rotate & Flip */}
      <div className="space-y-2.5 border-t border-[#1E222D] pt-4">
        <span className="block text-xs font-medium text-[#9AA1B0]">Rotate &amp; Flip</span>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onRotateLeft}
            className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg border border-[#242834] bg-[#181B22] px-3 text-xs font-medium text-[#F1F3F6] hover:border-[#323848] hover:bg-[#20242E] transition-colors"
          >
            <RotateCcw className="h-3.5 w-3.5 text-[#9AA1B0]" />
            <span>90° Left</span>
          </button>
          <button
            type="button"
            onClick={onRotateRight}
            className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg border border-[#242834] bg-[#181B22] px-3 text-xs font-medium text-[#F1F3F6] hover:border-[#323848] hover:bg-[#20242E] transition-colors"
          >
            <RotateCw className="h-3.5 w-3.5 text-[#9AA1B0]" />
            <span>90° Right</span>
          </button>
          <button
            type="button"
            onClick={onFlipH}
            className={`inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg border px-3 text-xs font-medium transition-colors ${
              transform.flipH
                ? "border-[#2F80ED] bg-[#2F80ED]/15 text-white"
                : "border-[#242834] bg-[#181B22] text-[#F1F3F6] hover:border-[#323848] hover:bg-[#20242E]"
            }`}
          >
            <FlipHorizontal className="h-3.5 w-3.5 text-[#9AA1B0]" />
            <span>Flip H</span>
          </button>
          <button
            type="button"
            onClick={onFlipV}
            className={`inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg border px-3 text-xs font-medium transition-colors ${
              transform.flipV
                ? "border-[#2F80ED] bg-[#2F80ED]/15 text-white"
                : "border-[#242834] bg-[#181B22] text-[#F1F3F6] hover:border-[#323848] hover:bg-[#20242E]"
            }`}
          >
            <FlipVertical className="h-3.5 w-3.5 text-[#9AA1B0]" />
            <span>Flip V</span>
          </button>
        </div>
      </div>

      {/* Straighten Slider */}
      <div className="space-y-2 border-t border-[#1E222D] pt-4">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-[#9AA1B0]">Straighten</span>
          <span
            className={`font-mono-tabular text-[11px] ${
              transform.straighten !== 0 ? "text-[#2F80ED]" : "text-[#697182]"
            }`}
          >
            {transform.straighten > 0 ? `+${transform.straighten}°` : `${transform.straighten}°`}
          </span>
        </div>
        <input
          type="range"
          min={-30}
          max={30}
          step={0.5}
          value={transform.straighten}
          aria-label="Straighten angle"
          onChange={(e) => onStraightenChange(Number(e.target.value))}
          onMouseUp={onStraightenCommit}
          onTouchEnd={onStraightenCommit}
          className="studio-slider"
        />
      </div>

      {/* Apply / Cancel */}
      <div className="grid grid-cols-2 gap-2 border-t border-[#1E222D] pt-4">
        <button
          type="button"
          onClick={onCancelCrop}
          className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-[#323848] bg-[#181B22] px-3 text-xs font-medium text-[#9AA1B0] hover:text-white transition-colors"
        >
          <X className="h-3.5 w-3.5" />
          <span>Cancel</span>
        </button>
        <button
          type="button"
          onClick={onApplyCrop}
          className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg bg-[#2F80ED] px-3 text-xs font-semibold text-white hover:bg-[#3D8EF5] transition-colors"
        >
          <Check className="h-3.5 w-3.5" />
          <span>Apply Crop</span>
        </button>
      </div>
    </div>
  );
}
