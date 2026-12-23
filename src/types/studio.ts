export type ToolId =
  | "move"
  | "select"
  | "brush"
  | "eraser"
  | "mask"
  | "crop"
  | "rotate"
  | "text"
  | "face_protect"
  | "ai";

export type InspectorTab = "ai" | "adjust" | "filters" | "layers";

export type WorkspaceSection =
  | "background"
  | "clothing"
  | "retouch"
  | "objects"
  | "adjustments"
  | "filters"
  | "text"
  | "generate"
  | "crop"
  | "layers";

export type AIToolId =
  | "bg_remove"
  | "bg_replace"
  | "bg_generate"
  | "clothes_change"
  | "outfit_color"
  | "object_remove"
  | "object_replace"
  | "object_insert"
  | "generative_fill"
  | "text_to_image"
  | "image_to_image"
  | "photo_enhance"
  | "portrait_retouch";

export type BlendMode =
  | "source-over"
  | "multiply"
  | "screen"
  | "overlay"
  | "soft-light"
  | "darken"
  | "lighten";

export type LayerType = "image" | "paint" | "text" | "shape" | "sticker" | "ai_edit";

export type ShapeType =
  | "rect"
  | "rounded_rect"
  | "circle"
  | "triangle"
  | "star"
  | "arrow"
  | "line"
  | "heart";

export type StickerIconId =
  | "sparkle"
  | "camera"
  | "crown"
  | "bolt"
  | "frame"
  | "check_badge"
  | "pin"
  | "sunburst";

export interface ImageAdjustments {
  exposure: number; // -100 to 100
  contrast: number; // -100 to 100
  brightness: number; // -100 to 100
  highlights: number; // -100 to 100
  shadows: number; // -100 to 100
  whites: number; // -100 to 100
  blacks: number; // -100 to 100
  saturation: number; // -100 to 100
  vibrance: number; // -100 to 100
  temperature: number; // -100 to 100
  tint: number; // -100 to 100
  hue: number; // -180 to 180
  gamma: number; // -50 to 50
  sharpness: number; // 0 to 100
  clarity: number; // 0 to 100
  blur: number; // 0 to 100
  vignette: number; // 0 to 100
  grain: number; // 0 to 100
}

export interface TextLayerStyle {
  text: string;
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  italic?: boolean;
  color: string;
  strokeColor?: string;
  strokeWidth?: number;
  align: "left" | "center" | "right";
  letterSpacing: number;
  lineHeight: number;
  rotation?: number; // -180 to 180 degrees
  shadow: boolean;
  x: number; // normalized 0..1
  y: number; // normalized 0..1
}

export interface ShapeLayerStyle {
  shapeType: ShapeType;
  fill: string;
  fillEnabled: boolean;
  stroke: string;
  strokeWidth: number;
  x: number; // normalized center 0..1
  y: number; // normalized center 0..1
  width: number; // normalized 0..1
  height: number; // normalized 0..1
  rotation: number; // -180 to 180
}

export interface StickerLayerStyle {
  icon: StickerIconId;
  color: string;
  badgeFill: string;
  showBadge: boolean;
  x: number; // normalized center 0..1
  y: number; // normalized center 0..1
  size: number; // normalized relative to width 0.04..0.5
  rotation: number; // -180 to 180
}

export interface StudioLayer {
  id: string;
  name: string;
  type: LayerType;
  visible: boolean;
  locked: boolean;
  opacity: number; // 0 to 100
  blendMode: BlendMode;
  groupName?: string;
  imageDataUrl?: string; // for image, paint, or ai_edit layers
  maskDataUrl?: string; // grayscale PNG where white=reveal, black=hide
  maskEnabled: boolean;
  textStyle?: TextLayerStyle;
  shapeStyle?: ShapeLayerStyle;
  stickerStyle?: StickerLayerStyle;
  createdAt: number;
}

export interface FaceProtectionRegion {
  id: string;
  label: string;
  // Normalized coordinates (0..1 relative to canvas width/height)
  x: number;
  y: number;
  width: number;
  height: number;
  feather: number; // 0..1 softness
  locked: boolean;
  source: "auto" | "manual";
}

export interface CropRect {
  x: number; // normalized 0..1
  y: number;
  width: number;
  height: number;
}

export interface SelectionRect {
  shape: "rect" | "ellipse";
  x: number; // normalized 0..1
  y: number;
  width: number;
  height: number;
}

export interface TransformState {
  rotation: number; // 90-degree increments: 0, 90, 180, 270
  straighten: number; // -45 to 45 degrees
  flipH: boolean;
  flipV: boolean;
}

export interface HistoryEntry {
  id: string;
  projectId: string;
  projectName: string;
  action: string;
  category: "adjustment" | "filter" | "layer" | "transform" | "paint" | "text" | "ai" | "project";
  timestamp: number;
}

export interface FilterPreset {
  id: string;
  name: string;
  category: string;
  adjustments: Partial<ImageAdjustments>;
  cssPreviewFilter: string;
  isCustom?: boolean;
}

export interface GenerationHistoryItem {
  id: string;
  prompt: string;
  mode: "text_to_image" | "image_to_image" | "bg_generate";
  imageDataUrl: string;
  timestamp: number;
}

export interface ProjectVersion {
  id: string;
  label: string;
  timestamp: number;
  snapshot: EditorSnapshot;
}

export interface AIToolDefinition {
  id: AIToolId;
  name: string;
  shortName: string;
  description: string;
  category: "Background" | "Wardrobe" | "Retouch" | "Object" | "Generate";
  defaultIdentityProtection: boolean;
  promptPlaceholder: string;
  promptRequired: boolean;
  presets: string[];
}

export interface StudioProject {
  id: string;
  name: string;
  width: number;
  height: number;
  layers: StudioLayer[];
  adjustments: ImageAdjustments;
  activeFilterId: string;
  filterStrength: number; // 0 to 100
  transform: TransformState;
  faceRegions: FaceProtectionRegion[];
  identityProtectionEnabled: boolean;
  thumbnailDataUrl: string;
  versions?: ProjectVersion[];
  createdAt: number;
  updatedAt: number;
  isSample?: boolean;
  category?: string;
}

export interface UserProfile {
  name: string;
  role: string;
  email: string;
  avatarUrl: string;
}

export interface StudioSettings {
  autoSave: boolean;
  defaultExportFormat: "image/png" | "image/jpeg" | "image/webp";
  defaultExportQuality: number;
  autoProtectFaces: boolean;
  showGridOnCrop: boolean;
  preserveExifNotice: boolean;
}

export interface BrushSettings {
  size: number;
  opacity: number;
  hardness: number;
  color: string;
  maskMode: "reveal" | "hide";
  showMaskOverlay: boolean;
}

export interface EditorSnapshot {
  width: number;
  height: number;
  layers: StudioLayer[];
  adjustments: ImageAdjustments;
  activeFilterId: string;
  filterStrength: number;
  transform: TransformState;
  faceRegions: FaceProtectionRegion[];
  identityProtectionEnabled: boolean;
}
