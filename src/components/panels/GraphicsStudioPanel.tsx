import {
  ArrowRight,
  Camera,
  CheckCircle2,
  Circle,
  Crown,
  Heart,
  MapPin,
  Minus,
  Scan,
  Shapes,
  Sparkles,
  Square,
  Star,
  Sun,
  Triangle,
  Type,
  Zap,
} from "lucide-react";
import type {
  ShapeLayerStyle,
  ShapeType,
  StickerIconId,
  StickerLayerStyle,
  StudioLayer,
  TextLayerStyle,
} from "../../types/studio";
import { TEXT_FONTS } from "../../data/presets";

interface GraphicsStudioPanelProps {
  activeLayer?: StudioLayer;
  onAddTextLayer: () => void;
  onAddShapeLayer: (shapeType: ShapeType) => void;
  onAddStickerLayer: (icon: StickerIconId) => void;
  onUpdateLayer: (layerId: string, patch: Partial<StudioLayer>, commitLabel?: string) => void;
}

const FONT_WEIGHTS = [
  { value: 400, label: "Regular" },
  { value: 500, label: "Medium" },
  { value: 600, label: "SemiBold" },
  { value: 700, label: "Bold" },
];

const SHAPE_LIST: Array<{ id: ShapeType; label: string; icon: typeof Square }> = [
  { id: "rect", label: "Rect", icon: Square },
  { id: "rounded_rect", label: "Rounded", icon: Square },
  { id: "circle", label: "Circle", icon: Circle },
  { id: "triangle", label: "Triangle", icon: Triangle },
  { id: "star", label: "Star", icon: Star },
  { id: "arrow", label: "Arrow", icon: ArrowRight },
  { id: "line", label: "Line", icon: Minus },
  { id: "heart", label: "Heart", icon: Heart },
];

const STICKER_LIST: Array<{ id: StickerIconId; label: string; icon: typeof Sparkles }> = [
  { id: "sparkle", label: "Sparkle", icon: Sparkles },
  { id: "camera", label: "Camera", icon: Camera },
  { id: "crown", label: "Crown", icon: Crown },
  { id: "bolt", label: "Flash", icon: Zap },
  { id: "frame", label: "Frame", icon: Scan },
  { id: "check_badge", label: "Verified", icon: CheckCircle2 },
  { id: "pin", label: "Pin", icon: MapPin },
  { id: "sunburst", label: "Sun", icon: Sun },
];

export function GraphicsStudioPanel({
  activeLayer,
  onAddTextLayer,
  onAddShapeLayer,
  onAddStickerLayer,
  onUpdateLayer,
}: GraphicsStudioPanelProps) {
  const updateText = (patch: Partial<TextLayerStyle>) => {
    if (!activeLayer?.textStyle) return;
    onUpdateLayer(activeLayer.id, { textStyle: { ...activeLayer.textStyle, ...patch } });
  };
  const updateShape = (patch: Partial<ShapeLayerStyle>) => {
    if (!activeLayer?.shapeStyle) return;
    onUpdateLayer(activeLayer.id, { shapeStyle: { ...activeLayer.shapeStyle, ...patch } });
  };
  const updateSticker = (patch: Partial<StickerLayerStyle>) => {
    if (!activeLayer?.stickerStyle) return;
    onUpdateLayer(activeLayer.id, { stickerStyle: { ...activeLayer.stickerStyle, ...patch } });
  };

  return (
    <div className="space-y-5 p-4">
      {/* Add Elements */}
      <div className="space-y-2.5">
        <span className="block text-xs font-semibold text-[#F1F3F6]">Add Graphic Element</span>
        <button
          type="button"
          onClick={onAddTextLayer}
          className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg bg-[#2F80ED] text-xs font-semibold text-white hover:bg-[#3D8EF5] transition-colors"
        >
          <Type className="h-4 w-4" />
          <span>Add Text Layer</span>
        </button>

        <div className="space-y-1.5 pt-1">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#9AA1B0]">
            <Shapes className="h-3.5 w-3.5" />
            <span>Vector Shapes</span>
          </span>
          <div className="grid grid-cols-4 gap-1.5">
            {SHAPE_LIST.map((sh) => {
              const Icon = sh.icon;
              return (
                <button
                  key={sh.id}
                  type="button"
                  onClick={() => onAddShapeLayer(sh.id)}
                  className="flex min-h-[50px] flex-col items-center justify-center gap-1 rounded-lg border border-[#242834] bg-[#181B22] text-[10px] text-[#9AA1B0] hover:border-[#2F80ED] hover:text-white transition-colors"
                >
                  <Icon className="h-4 w-4" />
                  <span>{sh.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1.5 pt-1">
          <span className="block text-[11px] font-medium text-[#9AA1B0]">Studio Stickers</span>
          <div className="grid grid-cols-4 gap-1.5">
            {STICKER_LIST.map((st) => {
              const Icon = st.icon;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => onAddStickerLayer(st.id)}
                  className="flex min-h-[50px] flex-col items-center justify-center gap-1 rounded-lg border border-[#242834] bg-[#181B22] text-[10px] text-[#9AA1B0] hover:border-[#2F80ED] hover:text-white transition-colors"
                >
                  <Icon className="h-4 w-4" />
                  <span>{st.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Selected Text Inspector */}
      {activeLayer?.type === "text" && activeLayer.textStyle && (
        <div className="space-y-3 border-t border-[#1E222D] pt-4">
          <div className="text-xs font-semibold text-[#F1F3F6]">Edit Selected Text</div>
          <textarea
            rows={2}
            value={activeLayer.textStyle.text}
            onChange={(e) => updateText({ text: e.target.value })}
            className="w-full rounded-md border border-[#242834] bg-[#0A0B0E] px-2.5 py-2 text-xs text-[#F1F3F6] focus:border-[#2F80ED] focus:outline-none"
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={activeLayer.textStyle.fontFamily}
              onChange={(e) => updateText({ fontFamily: e.target.value })}
              className="rounded-md border border-[#242834] bg-[#0A0B0E] px-2 py-1.5 text-xs text-[#F1F3F6]"
            >
              {TEXT_FONTS.map((f) => (
                <option key={f.value} value={f.value}>
                  {f.label}
                </option>
              ))}
            </select>
            <select
              value={activeLayer.textStyle.fontWeight}
              onChange={(e) => updateText({ fontWeight: Number(e.target.value) })}
              className="rounded-md border border-[#242834] bg-[#0A0B0E] px-2 py-1.5 text-xs text-[#F1F3F6]"
            >
              {FONT_WEIGHTS.map((w) => (
                <option key={w.value} value={w.value}>
                  {w.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => updateText({ fontWeight: activeLayer.textStyle!.fontWeight >= 700 ? 400 : 700 })}
              className={`min-h-[32px] flex-1 rounded-md border text-xs font-bold ${
                activeLayer.textStyle.fontWeight >= 700
                  ? "border-[#2F80ED] bg-[#2F80ED]/18 text-white"
                  : "border-[#242834] bg-[#181B22] text-[#9AA1B0]"
              }`}
            >
              B
            </button>
            <button
              type="button"
              onClick={() => updateText({ italic: !activeLayer.textStyle!.italic })}
              className={`min-h-[32px] flex-1 rounded-md border text-xs italic ${
                activeLayer.textStyle.italic
                  ? "border-[#2F80ED] bg-[#2F80ED]/18 text-white"
                  : "border-[#242834] bg-[#181B22] text-[#9AA1B0]"
              }`}
            >
              I
            </button>
            <button
              type="button"
              onClick={() => updateText({ shadow: !activeLayer.textStyle!.shadow })}
              className={`min-h-[32px] flex-1 rounded-md border text-[11px] ${
                activeLayer.textStyle.shadow
                  ? "border-[#2F80ED] bg-[#2F80ED]/18 text-white"
                  : "border-[#242834] bg-[#181B22] text-[#9AA1B0]"
              }`}
            >
              Shadow
            </button>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex gap-1 rounded-md bg-[#0A0B0E] p-0.5">
              {(["left", "center", "right"] as const).map((a) => (
                <button
                  key={a}
                  type="button"
                  onClick={() => updateText({ align: a })}
                  className={`rounded px-2 py-1 text-[10px] capitalize ${
                    activeLayer.textStyle?.align === a
                      ? "bg-[#20242E] text-white"
                      : "text-[#697182]"
                  }`}
                >
                  {a}
                </button>
              ))}
            </div>
            <label className="inline-flex items-center gap-1.5 text-[11px] text-[#9AA1B0]">
              <span>Fill</span>
              <input
                type="color"
                value={activeLayer.textStyle.color}
                onChange={(e) => updateText({ color: e.target.value })}
                className="h-6 w-8 cursor-pointer rounded border border-[#242834] bg-transparent"
              />
            </label>
          </div>

          <div className="flex items-center justify-between gap-2 text-[11px] text-[#9AA1B0]">
            <span>Outline Stroke</span>
            <input
              type="color"
              value={activeLayer.textStyle.strokeColor || "#000000"}
              onChange={(e) => updateText({ strokeColor: e.target.value })}
              className="h-6 w-8 cursor-pointer rounded border border-[#242834] bg-transparent"
            />
          </div>
          <RangeRow
            label="Outline Width"
            value={activeLayer.textStyle.strokeWidth ?? 0}
            min={0}
            max={12}
            suffix="px"
            onChange={(v) => updateText({ strokeWidth: v })}
          />
          <RangeRow
            label="Font Size"
            value={activeLayer.textStyle.fontSize}
            min={18}
            max={240}
            suffix="px"
            onChange={(v) => updateText({ fontSize: v })}
          />
          <RangeRow
            label="Letter Spacing"
            value={activeLayer.textStyle.letterSpacing}
            min={-4}
            max={28}
            suffix="px"
            onChange={(v) => updateText({ letterSpacing: v })}
          />
          <RangeRow
            label="Rotation"
            value={activeLayer.textStyle.rotation ?? 0}
            min={-180}
            max={180}
            suffix="°"
            onChange={(v) => updateText({ rotation: v })}
          />
        </div>
      )}

      {/* Selected Shape Inspector */}
      {activeLayer?.type === "shape" && activeLayer.shapeStyle && (
        <div className="space-y-3 border-t border-[#1E222D] pt-4">
          <div className="text-xs font-semibold text-[#F1F3F6]">Edit Selected Shape</div>
          <div className="flex items-center justify-between text-[11px] text-[#9AA1B0]">
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={activeLayer.shapeStyle.fillEnabled}
                onChange={(e) => updateShape({ fillEnabled: e.target.checked })}
                className="h-3.5 w-3.5 accent-[#2F80ED]"
              />
              <span>Fill</span>
            </label>
            <input
              type="color"
              value={activeLayer.shapeStyle.fill}
              onChange={(e) => updateShape({ fill: e.target.value, fillEnabled: true })}
              className="h-6 w-8 cursor-pointer rounded border border-[#242834] bg-transparent"
            />
          </div>
          <div className="flex items-center justify-between text-[11px] text-[#9AA1B0]">
            <span>Stroke Color</span>
            <input
              type="color"
              value={activeLayer.shapeStyle.stroke}
              onChange={(e) => updateShape({ stroke: e.target.value })}
              className="h-6 w-8 cursor-pointer rounded border border-[#242834] bg-transparent"
            />
          </div>
          <RangeRow
            label="Stroke Width"
            value={activeLayer.shapeStyle.strokeWidth}
            min={0}
            max={24}
            onChange={(v) => updateShape({ strokeWidth: v })}
          />
          <RangeRow
            label="Width"
            value={Math.round(activeLayer.shapeStyle.width * 100)}
            min={5}
            max={95}
            suffix="%"
            onChange={(v) => updateShape({ width: v / 100 })}
          />
          <RangeRow
            label="Height"
            value={Math.round(activeLayer.shapeStyle.height * 100)}
            min={5}
            max={95}
            suffix="%"
            onChange={(v) => updateShape({ height: v / 100 })}
          />
          <RangeRow
            label="Rotation"
            value={activeLayer.shapeStyle.rotation}
            min={-180}
            max={180}
            suffix="°"
            onChange={(v) => updateShape({ rotation: v })}
          />
        </div>
      )}

      {/* Selected Sticker Inspector */}
      {activeLayer?.type === "sticker" && activeLayer.stickerStyle && (
        <div className="space-y-3 border-t border-[#1E222D] pt-4">
          <div className="text-xs font-semibold text-[#F1F3F6]">Edit Selected Sticker</div>
          <div className="flex items-center justify-between text-[11px] text-[#9AA1B0]">
            <span>Icon Color</span>
            <input
              type="color"
              value={activeLayer.stickerStyle.color}
              onChange={(e) => updateSticker({ color: e.target.value })}
              className="h-6 w-8 cursor-pointer rounded border border-[#242834] bg-transparent"
            />
          </div>
          <div className="flex items-center justify-between text-[11px] text-[#9AA1B0]">
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={activeLayer.stickerStyle.showBadge}
                onChange={(e) => updateSticker({ showBadge: e.target.checked })}
                className="h-3.5 w-3.5 accent-[#2F80ED]"
              />
              <span>Badge Background</span>
            </label>
            <input
              type="color"
              value={activeLayer.stickerStyle.badgeFill}
              onChange={(e) => updateSticker({ badgeFill: e.target.value })}
              className="h-6 w-8 cursor-pointer rounded border border-[#242834] bg-transparent"
            />
          </div>
          <RangeRow
            label="Size"
            value={Math.round(activeLayer.stickerStyle.size * 100)}
            min={6}
            max={50}
            suffix="%"
            onChange={(v) => updateSticker({ size: v / 100 })}
          />
          <RangeRow
            label="Rotation"
            value={activeLayer.stickerStyle.rotation}
            min={-180}
            max={180}
            suffix="°"
            onChange={(v) => updateSticker({ rotation: v })}
          />
        </div>
      )}
    </div>
  );
}

function RangeRow({
  label,
  value,
  min,
  max,
  suffix = "",
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  suffix?: string;
  onChange: (v: number) => void;
}) {
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-[11px] text-[#9AA1B0]">
        <span>{label}</span>
        <span className="font-mono-tabular text-[#F1F3F6]">
          {value}
          {suffix}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="studio-slider"
      />
    </div>
  );
}
