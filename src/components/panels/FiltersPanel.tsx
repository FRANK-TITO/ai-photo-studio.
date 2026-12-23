import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { FILTER_PRESETS } from "../../data/presets";
import type { FilterPreset, ImageAdjustments } from "../../types/studio";

interface FiltersPanelProps {
  previewImageUrl?: string;
  activeFilterId: string;
  filterStrength: number;
  currentAdjustments: ImageAdjustments;
  customPresets: FilterPreset[];
  onSelectFilter: (filterId: string) => void;
  onChangeStrength: (strength: number) => void;
  onCommitStrength: () => void;
  onSaveCustomPreset: (name: string) => void;
  onDeleteCustomPreset: (id: string) => void;
}

export function FiltersPanel({
  previewImageUrl,
  activeFilterId,
  filterStrength,
  customPresets,
  onSelectFilter,
  onChangeStrength,
  onCommitStrength,
  onSaveCustomPreset,
  onDeleteCustomPreset,
}: FiltersPanelProps) {
  const [presetName, setPresetName] = useState("");
  const [activeCategory, setActiveCategory] = useState("All");

  const allPresets = [...customPresets, ...FILTER_PRESETS];
  const categories = ["All", "Custom", "Portrait", "Cinematic", "Vintage", "Monochrome", "Landscape"];

  const visible = allPresets.filter((p) => {
    if (activeCategory === "All") return true;
    if (activeCategory === "Custom") return Boolean(p.isCustom);
    return p.category.toLowerCase() === activeCategory.toLowerCase();
  });

  const handleSave = () => {
    const trimmed = presetName.trim();
    if (!trimmed) return;
    onSaveCustomPreset(trimmed);
    setPresetName("");
  };

  return (
    <div className="space-y-4 p-4">
      {activeFilterId !== "original" && (
        <div className="space-y-2 border-b border-[#1E222D] pb-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[#9AA1B0]">Filter Intensity</span>
            <span className="font-mono-tabular text-[#2F80ED]">{filterStrength}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={filterStrength}
            onChange={(e) => onChangeStrength(Number(e.target.value))}
            onPointerUp={onCommitStrength}
            className="studio-slider"
          />
        </div>
      )}

      {/* Save Custom Preset */}
      <div className="space-y-1.5 border-b border-[#1E222D] pb-3">
        <span className="block text-[11px] font-medium text-[#9AA1B0]">Save Custom Preset</span>
        <div className="flex gap-1.5">
          <input
            type="text"
            value={presetName}
            onChange={(e) => setPresetName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleSave()}
            placeholder="Preset name..."
            className="min-w-0 flex-1 rounded-md border border-[#242834] bg-[#0A0B0E] px-2.5 py-1.5 text-xs text-[#F1F3F6] placeholder-[#697182] focus:border-[#2F80ED] focus:outline-none"
          />
          <button
            type="button"
            disabled={!presetName.trim()}
            onClick={handleSave}
            className="inline-flex items-center gap-1 rounded-md bg-[#2F80ED] px-2.5 py-1.5 text-xs font-medium text-white disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Save</span>
          </button>
        </div>
      </div>

      {/* Category Filter Strip */}
      <div className="studio-scroll flex gap-1 overflow-x-auto pb-1">
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setActiveCategory(cat)}
            className={`shrink-0 rounded-md px-2.5 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
              activeCategory === cat
                ? "bg-[#20242E] text-white"
                : "text-[#9AA1B0] hover:text-white"
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        {visible.map((preset) => {
          const active = activeFilterId === preset.id;
          return (
            <div
              key={preset.id}
              onClick={() => onSelectFilter(preset.id)}
              className={`group relative cursor-pointer overflow-hidden rounded-lg border text-left transition-colors ${
                active
                  ? "border-[#2F80ED] bg-[#2F80ED]/10"
                  : "border-[#242834] bg-[#181B22] hover:border-[#323848]"
              }`}
            >
              <div className="aspect-[4/3] w-full overflow-hidden bg-[#0A0B0E]">
                {previewImageUrl ? (
                  <img
                    src={previewImageUrl}
                    alt={preset.name}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover object-top"
                    style={{ filter: preset.cssPreviewFilter }}
                  />
                ) : (
                  <div className="studio-checkerboard h-full w-full" />
                )}
              </div>
              <div className="flex items-center justify-between gap-1 px-2.5 py-2">
                <div className="min-w-0">
                  <div className="truncate text-xs font-medium text-[#F1F3F6]">{preset.name}</div>
                  <div className="text-[10px] text-[#697182]">{preset.category}</div>
                </div>
                {preset.isCustom && (
                  <button
                    type="button"
                    aria-label={`Delete preset ${preset.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteCustomPreset(preset.id);
                    }}
                    className="rounded p-1 text-[#697182] hover:bg-[#20242E] hover:text-[#E5484D]"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
