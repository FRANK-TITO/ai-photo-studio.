import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Eye,
  EyeOff,
  FolderOpen,
  ImagePlus,
  Layers,
  Lock,
  Paintbrush,
  Pencil,
  Trash2,
  Type,
  Unlock,
} from "lucide-react";
import type { BlendMode, StudioLayer, TextLayerStyle } from "../../types/studio";
import { BLEND_MODES, TEXT_FONTS } from "../../data/presets";

interface LayersPanelProps {
  layers: StudioLayer[];
  activeLayerId: string;
  onSelectLayer: (layerId: string) => void;
  onAddPaintLayer: () => void;
  onAddTextLayer: () => void;
  onImportImageLayer: () => void;
  onUpdateLayer: (layerId: string, patch: Partial<StudioLayer>, commitLabel?: string) => void;
  onMoveLayer: (layerId: string, direction: "up" | "down") => void;
  onDuplicateLayer: (layerId: string) => void;
  onDeleteLayer: (layerId: string) => void;
  onAddMask: (layerId: string) => void;
  onInvertMask: (layerId: string) => void;
  onSelectMaskPaintTool: (layerId: string) => void;
  onMergeVisible?: () => void;
}

const FONT_WEIGHTS = [
  { value: 400, label: "Regular" },
  { value: 500, label: "Medium" },
  { value: 600, label: "SemiBold" },
  { value: 700, label: "Bold" },
];

export function LayersPanel({
  layers,
  activeLayerId,
  onSelectLayer,
  onAddPaintLayer,
  onAddTextLayer,
  onImportImageLayer,
  onUpdateLayer,
  onMoveLayer,
  onDuplicateLayer,
  onDeleteLayer,
  onAddMask,
  onInvertMask,
  onSelectMaskPaintTool,
  onMergeVisible,
}: LayersPanelProps) {
  const activeLayer = layers.find((l) => l.id === activeLayerId) || layers[layers.length - 1];
  const displayOrder = [...layers].reverse();
  const [editingLayerId, setEditingLayerId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");

  const commitRename = (layer: StudioLayer) => {
    const trimmed = editingName.trim();
    setEditingLayerId(null);
    if (trimmed && trimmed !== layer.name) {
      onUpdateLayer(layer.id, { name: trimmed }, `Renamed layer to ${trimmed}`);
    }
  };

  const updateTextStyle = (patch: Partial<TextLayerStyle>) => {
    if (!activeLayer?.textStyle) return;
    onUpdateLayer(activeLayer.id, {
      textStyle: { ...activeLayer.textStyle, ...patch },
    });
  };

  return (
    <div className="space-y-4 p-4">
      {/* Add Layer Controls */}
      <div className="grid grid-cols-3 gap-1.5">
        <button
          type="button"
          onClick={onAddPaintLayer}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#242834] bg-[#181B22] px-2 py-2 text-[11px] font-medium text-[#F1F3F6] hover:border-[#323848] hover:bg-[#20242E] transition-colors whitespace-nowrap"
        >
          <Paintbrush className="h-3.5 w-3.5 text-[#9AA1B0]" />
          <span>Paint</span>
        </button>
        <button
          type="button"
          onClick={onAddTextLayer}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#242834] bg-[#181B22] px-2 py-2 text-[11px] font-medium text-[#F1F3F6] hover:border-[#323848] hover:bg-[#20242E] transition-colors whitespace-nowrap"
        >
          <Type className="h-3.5 w-3.5 text-[#9AA1B0]" />
          <span>Text</span>
        </button>
        <button
          type="button"
          onClick={onImportImageLayer}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#242834] bg-[#181B22] px-2 py-2 text-[11px] font-medium text-[#F1F3F6] hover:border-[#323848] hover:bg-[#20242E] transition-colors whitespace-nowrap"
        >
          <ImagePlus className="h-3.5 w-3.5 text-[#9AA1B0]" />
          <span>Image</span>
        </button>
      </div>

      {/* Active Layer Controls */}
      {activeLayer && (
        <div className="space-y-3 rounded-lg border border-[#242834] bg-[#181B22] p-3">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="blend-mode-select" className="mb-1 block text-[11px] text-[#9AA1B0]">
                Blend
              </label>
              <select
                id="blend-mode-select"
                value={activeLayer.blendMode}
                onChange={(e) =>
                  onUpdateLayer(
                    activeLayer.id,
                    { blendMode: e.target.value as BlendMode },
                    `Changed ${activeLayer.name} blend mode`
                  )
                }
                className="w-full rounded-md border border-[#242834] bg-[#0A0B0E] px-2 py-1.5 text-xs text-[#F1F3F6] focus:border-[#2F80ED] focus:outline-none"
              >
                {BLEND_MODES.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between text-[11px]">
                <span className="text-[#9AA1B0]">Opacity</span>
                <span className="font-mono-tabular text-[#F1F3F6]">{activeLayer.opacity}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={activeLayer.opacity}
                onChange={(e) => onUpdateLayer(activeLayer.id, { opacity: Number(e.target.value) })}
                onMouseUp={() =>
                  onUpdateLayer(activeLayer.id, {}, `Updated ${activeLayer.name} opacity`)
                }
                className="studio-slider mt-2"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 border-t border-[#242834] pt-2.5">
            {!activeLayer.maskDataUrl ? (
              <button
                type="button"
                onClick={() => onAddMask(activeLayer.id)}
                className="rounded-md bg-[#20242E] px-2.5 py-1 text-[11px] font-medium text-[#F1F3F6] hover:bg-[#2A303E] transition-colors"
              >
                Add Mask
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onSelectMaskPaintTool(activeLayer.id)}
                  className="rounded-md bg-[#2F80ED]/20 px-2.5 py-1 text-[11px] font-medium text-[#60A5FA] hover:bg-[#2F80ED]/30 transition-colors"
                >
                  Edit Mask
                </button>
                <button
                  type="button"
                  onClick={() => onInvertMask(activeLayer.id)}
                  className="rounded-md bg-[#20242E] px-2.5 py-1 text-[11px] font-medium text-[#9AA1B0] hover:text-white transition-colors"
                >
                  Invert
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateLayer(
                      activeLayer.id,
                      { maskEnabled: !activeLayer.maskEnabled },
                      `${activeLayer.maskEnabled ? "Disabled" : "Enabled"} mask on ${activeLayer.name}`
                    )
                  }
                  className="rounded-md bg-[#20242E] px-2.5 py-1 text-[11px] font-medium text-[#9AA1B0] hover:text-white transition-colors"
                >
                  {activeLayer.maskEnabled ? "Disable" : "Enable"}
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() =>
                onUpdateLayer(
                  activeLayer.id,
                  { groupName: activeLayer.groupName ? undefined : "Group 1" },
                  activeLayer.groupName ? "Ungrouped layer" : "Grouped layer into Group 1"
                )
              }
              className="inline-flex items-center gap-1 rounded-md bg-[#20242E] px-2.5 py-1 text-[11px] font-medium text-[#9AA1B0] hover:text-white transition-colors"
            >
              <FolderOpen className="h-3 w-3" />
              <span>{activeLayer.groupName ? "Ungroup" : "Group"}</span>
            </button>
            {onMergeVisible && layers.filter((l) => l.visible).length > 1 && (
              <button
                type="button"
                onClick={onMergeVisible}
                className="inline-flex items-center gap-1 rounded-md bg-[#20242E] px-2.5 py-1 text-[11px] font-medium text-[#9AA1B0] hover:text-white transition-colors"
              >
                <Layers className="h-3 w-3" />
                <span>Merge Visible</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Typography Inspector when Text Layer Selected */}
      {activeLayer?.type === "text" && activeLayer.textStyle && (
        <div className="space-y-3 rounded-lg border border-[#242834] bg-[#181B22] p-3">
          <div className="text-xs font-semibold text-[#F1F3F6]">Text &amp; Typography</div>
          <textarea
            rows={2}
            value={activeLayer.textStyle.text}
            onChange={(e) => updateTextStyle({ text: e.target.value })}
            className="w-full rounded-md border border-[#242834] bg-[#0A0B0E] px-2.5 py-1.5 text-xs text-[#F1F3F6] focus:border-[#2F80ED] focus:outline-none"
            placeholder="Type your headline..."
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={activeLayer.textStyle.fontFamily}
              onChange={(e) => updateTextStyle({ fontFamily: e.target.value })}
              className="rounded-md border border-[#242834] bg-[#0A0B0E] px-2 py-1.5 text-xs text-[#F1F3F6] focus:border-[#2F80ED] focus:outline-none"
            >
              {TEXT_FONTS.map((f) => (
                <option key={f.value} value={f.value}>
                  {f.label}
                </option>
              ))}
            </select>
            <select
              value={activeLayer.textStyle.fontWeight}
              onChange={(e) => updateTextStyle({ fontWeight: Number(e.target.value) })}
              className="rounded-md border border-[#242834] bg-[#0A0B0E] px-2 py-1.5 text-xs text-[#F1F3F6] focus:border-[#2F80ED] focus:outline-none"
            >
              {FONT_WEIGHTS.map((w) => (
                <option key={w.value} value={w.value}>
                  {w.label}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <div className="flex justify-between text-[11px] text-[#9AA1B0]">
              <span>Size</span>
              <span className="font-mono-tabular">{activeLayer.textStyle.fontSize}px</span>
            </div>
            <input
              type="range"
              min={18}
              max={240}
              value={activeLayer.textStyle.fontSize}
              onChange={(e) => updateTextStyle({ fontSize: Number(e.target.value) })}
              className="studio-slider"
            />
          </div>
          <div className="space-y-1">
            <div className="flex justify-between text-[11px] text-[#9AA1B0]">
              <span>Letter Spacing</span>
              <span className="font-mono-tabular">{activeLayer.textStyle.letterSpacing}px</span>
            </div>
            <input
              type="range"
              min={-4}
              max={28}
              value={activeLayer.textStyle.letterSpacing}
              onChange={(e) => updateTextStyle({ letterSpacing: Number(e.target.value) })}
              className="studio-slider"
            />
          </div>
          <div className="flex items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-1 rounded-md bg-[#0A0B0E] p-0.5">
              {(["left", "center", "right"] as const).map((align) => (
                <button
                  key={align}
                  type="button"
                  onClick={() => updateTextStyle({ align })}
                  className={`rounded px-2 py-1 text-[10px] capitalize transition-colors ${
                    activeLayer.textStyle?.align === align
                      ? "bg-[#20242E] text-white"
                      : "text-[#697182] hover:text-white"
                  }`}
                >
                  {align}
                </button>
              ))}
            </div>
            <label className="inline-flex items-center gap-1.5 text-[11px] text-[#9AA1B0]">
              <span>Color</span>
              <input
                type="color"
                value={activeLayer.textStyle.color}
                onChange={(e) => updateTextStyle({ color: e.target.value })}
                className="h-6 w-8 cursor-pointer rounded border border-[#242834] bg-transparent"
              />
            </label>
          </div>
        </div>
      )}

      {/* Layer Stack */}
      <div className="space-y-1.5">
        {displayOrder.map((layer, idx) => {
          const isSelected = layer.id === activeLayer?.id;
          const isTop = idx === 0;
          const isBottom = idx === displayOrder.length - 1;
          return (
            <div
              key={layer.id}
              onClick={() => onSelectLayer(layer.id)}
              className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-2.5 py-2 transition-colors ${
                isSelected
                  ? "border-[#2F80ED] bg-[#2F80ED]/10"
                  : "border-[#242834] bg-[#14171E] hover:border-[#323848]"
              }`}
            >
              <button
                type="button"
                aria-label={layer.visible ? "Hide layer" : "Show layer"}
                onClick={(e) => {
                  e.stopPropagation();
                  onUpdateLayer(
                    layer.id,
                    { visible: !layer.visible },
                    `${layer.visible ? "Hid" : "Showed"} ${layer.name}`
                  );
                }}
                className="shrink-0 text-[#9AA1B0] hover:text-white"
              >
                {layer.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5 opacity-50" />}
              </button>

              <div className="studio-checkerboard h-9 w-9 shrink-0 overflow-hidden rounded border border-[#323848]">
                {layer.type === "text" ? (
                  <div className="flex h-full w-full items-center justify-center bg-[#181B22] text-xs font-bold text-[#F1F3F6]">
                    T
                  </div>
                ) : layer.imageDataUrl ? (
                  <img
                    src={layer.imageDataUrl}
                    alt={layer.name}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : null}
              </div>

              {layer.maskDataUrl && (
                <div
                  title={layer.maskEnabled ? "Layer mask active" : "Layer mask disabled"}
                  className={`h-7 w-7 shrink-0 overflow-hidden rounded border ${
                    layer.maskEnabled ? "border-[#60A5FA]" : "border-[#323848] opacity-40"
                  }`}
                >
                  <img
                    src={layer.maskDataUrl}
                    alt="Mask"
                    className="h-full w-full object-cover"
                  />
                </div>
              )}

              <div className="min-w-0 flex-1">
                {editingLayerId === layer.id ? (
                  <input
                    autoFocus
                    type="text"
                    value={editingName}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => setEditingName(e.target.value)}
                    onBlur={() => commitRename(layer)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        commitRename(layer);
                      } else if (e.key === "Escape") {
                        e.preventDefault();
                        setEditingLayerId(null);
                      }
                    }}
                    className="w-full rounded border border-[#2F80ED] bg-[#0A0B0E] px-1.5 py-0.5 text-xs font-medium text-[#F1F3F6] focus:outline-none"
                  />
                ) : (
                  <div className="flex items-center gap-1">
                    <span className="truncate text-xs font-medium text-[#F1F3F6]">
                      {layer.name}
                    </span>
                    {layer.groupName && (
                      <span className="shrink-0 text-[9px] text-[#60A5FA]">
                        [{layer.groupName}]
                      </span>
                    )}
                  </div>
                )}
                <div className="flex items-center gap-1 text-[10px] capitalize text-[#697182]">
                  <span>{layer.type === "ai_edit" ? "AI edit" : layer.type}</span>
                  <span>·</span>
                  <span className="font-mono-tabular">{layer.opacity}%</span>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-0.5">
                <button
                  type="button"
                  title="Rename layer"
                  onClick={(e) => {
                    e.stopPropagation();
                    setEditingLayerId(layer.id);
                    setEditingName(layer.name);
                  }}
                  className="rounded p-1 text-[#697182] hover:bg-[#20242E] hover:text-white"
                >
                  <Pencil className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  title={layer.locked ? "Unlock layer" : "Lock layer"}
                  onClick={(e) => {
                    e.stopPropagation();
                    onUpdateLayer(layer.id, { locked: !layer.locked });
                  }}
                  className="rounded p-1 text-[#697182] hover:bg-[#20242E] hover:text-white"
                >
                  {layer.locked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                </button>
                <button
                  type="button"
                  disabled={isTop}
                  title="Move up"
                  onClick={(e) => {
                    e.stopPropagation();
                    onMoveLayer(layer.id, "up");
                  }}
                  className="rounded p-1 text-[#697182] hover:bg-[#20242E] hover:text-white disabled:opacity-25"
                >
                  <ArrowUp className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  disabled={isBottom}
                  title="Move down"
                  onClick={(e) => {
                    e.stopPropagation();
                    onMoveLayer(layer.id, "down");
                  }}
                  className="rounded p-1 text-[#697182] hover:bg-[#20242E] hover:text-white disabled:opacity-25"
                >
                  <ArrowDown className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  title="Duplicate layer"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDuplicateLayer(layer.id);
                  }}
                  className="rounded p-1 text-[#697182] hover:bg-[#20242E] hover:text-white"
                >
                  <Copy className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  disabled={layers.length <= 1}
                  title="Delete layer"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteLayer(layer.id);
                  }}
                  className="rounded p-1 text-[#697182] hover:bg-[#20242E] hover:text-[#E5484D] disabled:opacity-25"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
