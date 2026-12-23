import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Brush,
  Columns2,
  Copy,
  Crop,
  Download,
  Eraser,
  Eye,
  History,
  Image as ImageIcon,
  Layers,
  Maximize2,
  Minus,
  PaintBucket,
  Palette,
  Plus,
  Redo2,
  Save,
  ScanFace,
  Shirt,
  Sliders,
  Sparkles,
  Trash2,
  Type,
  Undo2,
  UserCheck,
  X,
} from "lucide-react";
import type {
  AIToolDefinition,
  BrushSettings,
  CropRect,
  EditorSnapshot,
  FaceProtectionRegion,
  FilterPreset,
  GenerationHistoryItem,
  HistoryEntry,
  ImageAdjustments,
  InspectorTab,
  ProjectVersion,
  SelectionRect,
  ShapeType,
  StickerIconId,
  StudioLayer,
  StudioProject,
  StudioSettings,
  ToolId,
  WorkspaceSection,
} from "../types/studio";
import {
  applyCropToDataUrl,
  buildGuidanceMaskDataUrl,
  compositeProtectedFaces,
  createBlankMaskDataUrl,
  dataUrlToParts,
  detectFacesInImage,
  generateThumbnail,
  invertMaskDataUrl,
  loadImageElement,
  renderComposition,
  resizeFileToDataUrl,
} from "../utils/imageEngine";
import { DEFAULT_ADJUSTMENTS } from "../data/presets";
import { AdjustPanel } from "./panels/AdjustPanel";
import { FiltersPanel } from "./panels/FiltersPanel";
import { LayersPanel } from "./panels/LayersPanel";
import { AIToolsPanel } from "./panels/AIToolsPanel";
import { CropTransformPanel } from "./panels/CropTransformPanel";
import { BackgroundStudioPanel } from "./panels/BackgroundStudioPanel";
import { ClothingStudioPanel } from "./panels/ClothingStudioPanel";
import { RetouchStudioPanel } from "./panels/RetouchStudioPanel";
import { ObjectStudioPanel } from "./panels/ObjectStudioPanel";
import { GenerateStudioPanel } from "./panels/GenerateStudioPanel";
import { GraphicsStudioPanel } from "./panels/GraphicsStudioPanel";
import { ExportModal } from "./ExportModal";
import {
  DEFAULT_BACKGROUND_SETTINGS,
  type BackgroundEditSettings,
} from "../data/backgroundPresets";
import {
  renderBackgroundComposition,
  separateSubjectLocally,
  type SubjectCutoutResult,
} from "../utils/backgroundEngine";
import {
  DEFAULT_CLOTHING_SETTINGS,
  detectGarmentMaskLocally,
  renderClothingCustomization,
  type ClothingCustomizationSettings,
  type GarmentType,
} from "../utils/clothingEngine";
import {
  DEFAULT_RETOUCH_SETTINGS,
  hasActiveRetouchAdjustments,
  renderPortraitRetouch,
  type PortraitRetouchSettings,
} from "../utils/retouchEngine";
import {
  cancelServerJob,
  createClientJobId,
  getSpecializedEndpointForTool,
  pollServerJob,
} from "../utils/aiApiClient";
import { getBackendConfigurationError, resolveApiUrl } from "../utils/apiConfig";

interface EditorWorkspaceProps {
  project: StudioProject;
  initialInspectorTab?: InspectorTab;
  settings: StudioSettings;
  aiConfigured: boolean;
  onBack: () => void;
  onSaveProject: (updated: StudioProject, historyEntry?: HistoryEntry) => Promise<void>;
}

const BOTTOM_TOOLBAR_ITEMS: Array<{
  id: Exclude<WorkspaceSection, "layers">;
  label: string;
  icon: typeof ImageIcon;
}> = [
  { id: "background", label: "Background", icon: ImageIcon },
  { id: "clothing", label: "Clothing", icon: Shirt },
  { id: "retouch", label: "Retouch", icon: UserCheck },
  { id: "objects", label: "Objects", icon: Eraser },
  { id: "generate", label: "Generate", icon: Sparkles },
  { id: "adjustments", label: "Adjustments", icon: Sliders },
  { id: "filters", label: "Filters", icon: Palette },
  { id: "text", label: "Text", icon: Type },
  { id: "crop", label: "Crop", icon: Crop },
];

const AI_SECTION_META: Record<
  "background" | "clothing" | "retouch" | "objects",
  { category: AIToolDefinition["category"]; title: string }
> = {
  background: { category: "Background", title: "Background Tools" },
  clothing: { category: "Wardrobe", title: "Clothing Tools" },
  retouch: { category: "Retouch", title: "Retouch & Enhance" },
  objects: { category: "Object", title: "Object Tools" },
};

const BRUSH_SWATCHES = ["#FFFFFF", "#0A0B0E", "#2F80ED", "#E5484D", "#F59E0B", "#22C55E"];

const CUSTOM_FILTERS_KEY = "aps_custom_filters_v1";
const GEN_HISTORY_KEY = "aps_gen_history_v1";

function cloneSnapshot(s: EditorSnapshot): EditorSnapshot {
  return {
    width: s.width,
    height: s.height,
    layers: s.layers.map((l) => ({
      ...l,
      textStyle: l.textStyle ? { ...l.textStyle } : undefined,
      shapeStyle: l.shapeStyle ? { ...l.shapeStyle } : undefined,
      stickerStyle: l.stickerStyle ? { ...l.stickerStyle } : undefined,
    })),
    adjustments: { ...s.adjustments },
    activeFilterId: s.activeFilterId,
    filterStrength: s.filterStrength,
    transform: { ...s.transform },
    faceRegions: s.faceRegions.map((f) => ({ ...f })),
    identityProtectionEnabled: s.identityProtectionEnabled,
  };
}

function makeSnapshot(project: StudioProject): EditorSnapshot {
  return cloneSnapshot({
    width: project.width,
    height: project.height,
    layers: project.layers,
    adjustments: project.adjustments,
    activeFilterId: project.activeFilterId,
    filterStrength: project.filterStrength,
    transform: project.transform,
    faceRegions: project.faceRegions,
    identityProtectionEnabled: project.identityProtectionEnabled,
  });
}

function mapInitialSection(tab: InspectorTab): WorkspaceSection {
  if (tab === "ai") return "background";
  if (tab === "filters") return "filters";
  if (tab === "layers") return "layers";
  return "adjustments";
}

export function EditorWorkspace({
  project: initialProject,
  initialInspectorTab = "adjust",
  settings,
  aiConfigured,
  onBack,
  onSaveProject,
}: EditorWorkspaceProps) {
  const [name, setName] = useState(initialProject.name);
  const [width, setWidth] = useState(initialProject.width);
  const [height, setHeight] = useState(initialProject.height);
  const [layers, setLayers] = useState<StudioLayer[]>(initialProject.layers);
  const [adjustments, setAdjustments] = useState(initialProject.adjustments);
  const [activeFilterId, setActiveFilterId] = useState(initialProject.activeFilterId);
  const [filterStrength, setFilterStrength] = useState(initialProject.filterStrength);
  const [transform, setTransform] = useState(initialProject.transform);
  const [faceRegions, setFaceRegions] = useState<FaceProtectionRegion[]>(initialProject.faceRegions);
  const [identityProtectionEnabled, setIdentityProtectionEnabled] = useState(
    initialProject.identityProtectionEnabled
  );

  const [section, setSection] = useState<WorkspaceSection>(() =>
    mapInitialSection(initialInspectorTab)
  );
  const [activeTool, setActiveTool] = useState<ToolId>("move");
  const [activeLayerId, setActiveLayerId] = useState(
    initialProject.layers[initialProject.layers.length - 1]?.id || ""
  );
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

  // Undo / Redo history stacks
  const [undoStack, setUndoStack] = useState<EditorSnapshot[]>(() => [makeSnapshot(initialProject)]);
  const [redoStack, setRedoStack] = useState<EditorSnapshot[]>([]);

  // Viewport zoom / pan + pinch tracking
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [compareMode, setCompareMode] = useState(false);
  const [holdOriginal, setHoldOriginal] = useState(false);
  const [splitPos, setSplitPos] = useState(50);

  // Active canvas tools
  const [brush, setBrush] = useState<BrushSettings>({
    size: 32,
    opacity: 90,
    hardness: 75,
    color: "#2F80ED",
    maskMode: "hide",
    showMaskOverlay: true,
  });
  const [selection, setSelection] = useState<SelectionRect | null>(null);
  const [selectionShape, setSelectionShape] = useState<"rect" | "ellipse">("rect");
  const [cropRect, setCropRect] = useState<CropRect>({ x: 0.08, y: 0.08, width: 0.84, height: 0.84 });
  const [cropAspect, setCropAspect] = useState<number | null>(null);
  const [selectedFaceId, setSelectedFaceId] = useState<string | null>(
    initialProject.faceRegions[0]?.id || null
  );

  // AI states
  const [aiProcessing, setAiProcessing] = useState(false);
  const [aiProgressStage, setAiProgressStage] = useState("");
  const [aiProgressPercent, setAiProgressPercent] = useState(0);
  const [aiPendingResultUrl, setAiPendingResultUrl] = useState<string | null>(null);
  const [aiPendingToolLabel, setAiPendingToolLabel] = useState("");
  const [aiError, setAiError] = useState<string | null>(null);

  // Local Background Editing Module states
  const [bgSettings, setBgSettings] = useState<BackgroundEditSettings>({
    ...DEFAULT_BACKGROUND_SETTINGS,
  });
  const [bgCutout, setBgCutout] = useState<SubjectCutoutResult | null>(null);
  const [isSegmenting, setIsSegmenting] = useState(false);

  // Local AI Clothes Changer Module states
  type ClothingMaskState = {
    maskDataUrl: string;
    sourceDataUrl: string;
    width: number;
    height: number;
    coveragePercent: number;
  };
  type ClothingHistoryEntry = {
    mask: ClothingMaskState | null;
    settings: ClothingCustomizationSettings;
  };

  const [clothingSettings, setClothingSettings] = useState<ClothingCustomizationSettings>({
    ...DEFAULT_CLOTHING_SETTINGS,
  });
  const [clothingMask, setClothingMask] = useState<ClothingMaskState | null>(null);
  const [clothingUndoStack, setClothingUndoStack] = useState<ClothingHistoryEntry[]>([]);
  const [clothingRedoStack, setClothingRedoStack] = useState<ClothingHistoryEntry[]>([]);
  const [isDetectingClothing, setIsDetectingClothing] = useState(false);
  const [isPaintingClothingMask, setIsPaintingClothingMask] = useState(false);
  const [clothingRefImageUrl, setClothingRefImageUrl] = useState<string | null>(null);
  const [clothingRefName, setClothingRefName] = useState<string | null>(null);

  // Local AI Portrait Retouching Module states
  type RetouchHistoryEntry = {
    settings: PortraitRetouchSettings;
    maskDataUrl: string | null;
  };
  const [retouchSettings, setRetouchSettings] = useState<PortraitRetouchSettings>({
    ...DEFAULT_RETOUCH_SETTINGS,
  });
  const [retouchSourceUrl, setRetouchSourceUrl] = useState<string | null>(null);
  const [retouchMaskDataUrl, setRetouchMaskDataUrl] = useState<string | null>(null);
  const [retouchUndoStack, setRetouchUndoStack] = useState<RetouchHistoryEntry[]>([]);
  const [retouchRedoStack, setRetouchRedoStack] = useState<RetouchHistoryEntry[]>([]);
  const [isPaintingRetouchMask, setIsPaintingRetouchMask] = useState(false);

  // Advanced Object Editing Module states
  const [objectMaskDataUrl, setObjectMaskDataUrl] = useState<string | null>(null);
  const [isPaintingObjectMask, setIsPaintingObjectMask] = useState(false);
  const [objectBrushMode, setObjectBrushMode] = useState<"add" | "erase">("add");
  const [objectBrushSize, setObjectBrushSize] = useState(34);
  const [objectShowMaskOverlay, setObjectShowMaskOverlay] = useState(true);

  // Generate Studio states
  const [genRefImageUrl, setGenRefImageUrl] = useState<string | null>(null);
  const [genRefName, setGenRefName] = useState<string | null>(null);
  const [generationHistory, setGenerationHistory] = useState<GenerationHistoryItem[]>(() => {
    try {
      const raw = localStorage.getItem(GEN_HISTORY_KEY);
      return raw ? (JSON.parse(raw) as GenerationHistoryItem[]) : [];
    } catch {
      return [];
    }
  });

  // Custom Filter Presets (localStorage)
  const [customPresets, setCustomPresets] = useState<FilterPreset[]>(() => {
    try {
      const raw = localStorage.getItem(CUSTOM_FILTERS_KEY);
      return raw ? (JSON.parse(raw) as FilterPreset[]) : [];
    } catch {
      return [];
    }
  });

  // Adjustments Cancel / Apply snapshot
  const [adjustBeforeEdit, setAdjustBeforeEdit] = useState<ImageAdjustments | null>(null);

  // Project Versions
  const [versions, setVersions] = useState<ProjectVersion[]>(initialProject.versions ?? []);
  const [versionsOpen, setVersionsOpen] = useState(false);

  // UI feedback states
  const [toast, setToast] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [faceDetectNotice, setFaceDetectNotice] = useState<string | null>(null);
  const [spacePressed, setSpacePressed] = useState(false);

  const mainCanvasRef = useRef<HTMLCanvasElement>(null);
  const beforeCanvasRef = useRef<HTMLCanvasElement>(null);
  const importLayerInputRef = useRef<HTMLInputElement>(null);
  const paintingCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const clothingMaskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const retouchMaskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const objectMaskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const aiAbortRef = useRef<AbortController | null>(null);
  const aiActiveJobIdRef = useRef<string | null>(null);
  const aiPollTimerRef = useRef<number | null>(null);

  // Multi-touch pinch state for Android phones & tablets
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStateRef = useRef<{ initialDist: number; initialZoom: number } | null>(null);

  const dragStateRef = useRef<{
    kind:
      | "pan"
      | "paint"
      | "clothing_mask"
      | "retouch_mask"
      | "object_mask"
      | "select"
      | "split"
      | "crop"
      | "face"
      | "text"
      | "graphic";
    startX: number;
    startY: number;
    startPanX?: number;
    startPanY?: number;
    startRect?: CropRect;
    faceId?: string;
    layerId?: string;
    lastPt?: { x: number; y: number };
    mode?: "move" | "resize-br";
  } | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2400);
  }, []);

  const currentProjectState = useCallback((): StudioProject => {
    return {
      ...initialProject,
      name: name.trim() || "Untitled Project",
      width,
      height,
      layers,
      adjustments,
      activeFilterId,
      filterStrength,
      transform,
      faceRegions,
      identityProtectionEnabled,
      versions,
      updatedAt: Date.now(),
    };
  }, [
    initialProject,
    name,
    width,
    height,
    layers,
    adjustments,
    activeFilterId,
    filterStrength,
    transform,
    faceRegions,
    identityProtectionEnabled,
    versions,
  ]);

  const pushSnapshot = useCallback(
    (
      override?: Partial<EditorSnapshot>,
      historyLabel?: string,
      category: HistoryEntry["category"] = "adjustment"
    ) => {
      const snap = cloneSnapshot({
        width: override?.width ?? width,
        height: override?.height ?? height,
        layers: override?.layers ?? layers,
        adjustments: override?.adjustments ?? adjustments,
        activeFilterId: override?.activeFilterId ?? activeFilterId,
        filterStrength: override?.filterStrength ?? filterStrength,
        transform: override?.transform ?? transform,
        faceRegions: override?.faceRegions ?? faceRegions,
        identityProtectionEnabled:
          override?.identityProtectionEnabled ?? identityProtectionEnabled,
      });
      setUndoStack((prev) => [...prev.slice(-24), snap]);
      setRedoStack([]);

      if (historyLabel && settings.autoSave) {
        const entry: HistoryEntry = {
          id: `hist_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          projectId: initialProject.id,
          projectName: name.trim() || initialProject.name,
          action: historyLabel,
          category,
          timestamp: Date.now(),
        };
        const proj: StudioProject = {
          ...initialProject,
          name: name.trim() || initialProject.name,
          width: snap.width,
          height: snap.height,
          layers: snap.layers,
          adjustments: snap.adjustments,
          activeFilterId: snap.activeFilterId,
          filterStrength: snap.filterStrength,
          transform: snap.transform,
          faceRegions: snap.faceRegions,
          identityProtectionEnabled: snap.identityProtectionEnabled,
          updatedAt: Date.now(),
        };
        void generateThumbnail(
          snap.layers,
          snap.adjustments,
          snap.activeFilterId,
          snap.filterStrength,
          snap.transform,
          snap.width,
          snap.height
        ).then((thumb) => {
          void onSaveProject({ ...proj, thumbnailDataUrl: thumb }, entry);
        });
      }
    },
    [
      width,
      height,
      layers,
      adjustments,
      activeFilterId,
      filterStrength,
      transform,
      faceRegions,
      identityProtectionEnabled,
      settings.autoSave,
      initialProject,
      name,
      onSaveProject,
    ]
  );

  const restoreSnapshot = useCallback((snap: EditorSnapshot) => {
    setWidth(snap.width);
    setHeight(snap.height);
    setLayers(snap.layers);
    setAdjustments(snap.adjustments);
    setActiveFilterId(snap.activeFilterId);
    setFilterStrength(snap.filterStrength);
    setTransform(snap.transform);
    setFaceRegions(snap.faceRegions);
    setIdentityProtectionEnabled(snap.identityProtectionEnabled);
  }, []);

  const handleUndo = useCallback(() => {
    if (undoStack.length <= 1) return;
    const current = undoStack[undoStack.length - 1];
    const previous = undoStack[undoStack.length - 2];
    setUndoStack((prev) => prev.slice(0, -1));
    setRedoStack((prev) => [...prev, current]);
    restoreSnapshot(previous);
    showToast("Undid last change");
  }, [undoStack, restoreSnapshot, showToast]);

  const handleRedo = useCallback(() => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((prev) => prev.slice(0, -1));
    setUndoStack((prev) => [...prev, next]);
    restoreSnapshot(next);
    showToast("Redid change");
  }, [redoStack, restoreSnapshot, showToast]);

  const handleManualSave = useCallback(async () => {
    setSaving(true);
    try {
      const proj = currentProjectState();
      const thumb = await generateThumbnail(
        proj.layers,
        proj.adjustments,
        proj.activeFilterId,
        proj.filterStrength,
        proj.transform,
        proj.width,
        proj.height
      );
      await onSaveProject(
        { ...proj, thumbnailDataUrl: thumb },
        {
          id: `hist_${Date.now()}`,
          projectId: proj.id,
          projectName: proj.name,
          action: "Saved project snapshot",
          category: "project",
          timestamp: Date.now(),
        }
      );
      showToast("Project saved locally");
    } catch {
      showToast("Unable to save project");
    } finally {
      setSaving(false);
    }
  }, [currentProjectState, onSaveProject, showToast]);

  const handleFitView = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  const handleSelectSection = (next: WorkspaceSection, openMobileSheet = true) => {
    setSection(next);
    if (next !== "clothing") {
      setIsPaintingClothingMask(false);
    }
    if (next !== "retouch") {
      setIsPaintingRetouchMask(false);
    }
    if (next !== "objects") {
      setIsPaintingObjectMask(false);
    }
    if (next === "adjustments") {
      setAdjustBeforeEdit({ ...adjustments });
    }
    if (next === "crop") {
      setActiveTool("crop");
      setCropRect({ x: 0.08, y: 0.08, width: 0.84, height: 0.84 });
    } else if (activeTool === "crop") {
      setActiveTool("move");
    }
    if (
      next === "background" ||
      next === "clothing" ||
      next === "retouch" ||
      next === "objects" ||
      next === "generate"
    ) {
      setAiError(null);
    }
    if (openMobileSheet) {
      setMobileSheetOpen(true);
    }
  };

  // Cache flattened preview source while in Portrait Retouching for responsive live sliders
  useEffect(() => {
    if (section !== "retouch") return;
    let cancelled = false;
    const capture = async () => {
      const c = document.createElement("canvas");
      await renderComposition(c, {
        width,
        height,
        layers,
        adjustments,
        activeFilterId,
        filterStrength,
        transform,
        maxDimension: 1000,
      });
      if (!cancelled) {
        setRetouchSourceUrl(c.toDataURL("image/png"));
      }
    };
    void capture();
    return () => {
      cancelled = true;
    };
  }, [section, width, height, layers, adjustments, activeFilterId, filterStrength, transform]);

  // Re-render main edited canvas (with live Background & Clothing Studio draft compositing)
  useEffect(() => {
    let cancelled = false;
    const render = async () => {
      if (!mainCanvasRef.current) return;

      if (bgCutout && !holdOriginal && section === "background") {
        if (bgSettings.showMaskPreview) {
          const maskImg = await loadImageElement(bgCutout.maskDataUrl);
          if (cancelled || !mainCanvasRef.current) return;
          mainCanvasRef.current.width = bgCutout.width;
          mainCanvasRef.current.height = bgCutout.height;
          const mCtx = mainCanvasRef.current.getContext("2d");
          mCtx?.drawImage(maskImg, 0, 0, bgCutout.width, bgCutout.height);
        } else {
          await renderBackgroundComposition(
            mainCanvasRef.current,
            bgCutout.foregroundDataUrl,
            bgSettings,
            width,
            height,
            1200
          );
        }
      } else if (
        (section === "clothing" ||
          section === "retouch" ||
          section === "objects" ||
          section === "generate") &&
        aiPendingResultUrl &&
        !holdOriginal
      ) {
        const aiImg = await loadImageElement(aiPendingResultUrl);
        if (cancelled || !mainCanvasRef.current) return;
        const maxD = 1200;
        let dw = aiImg.naturalWidth || width;
        let dh = aiImg.naturalHeight || height;
        if (Math.max(dw, dh) > maxD) {
          const scale = maxD / Math.max(dw, dh);
          dw = Math.max(1, Math.round(dw * scale));
          dh = Math.max(1, Math.round(dh * scale));
        }
        mainCanvasRef.current.width = dw;
        mainCanvasRef.current.height = dh;
        const ctx = mainCanvasRef.current.getContext("2d");
        ctx?.drawImage(aiImg, 0, 0, dw, dh);
      } else if (
        section === "retouch" &&
        retouchSourceUrl &&
        !holdOriginal &&
        (hasActiveRetouchAdjustments(retouchSettings) ||
          (retouchSettings.selectiveMode && retouchSettings.showBrushOverlay && retouchMaskDataUrl))
      ) {
        await renderPortraitRetouch(
          mainCanvasRef.current,
          retouchSourceUrl,
          retouchMaskDataUrl,
          retouchSettings,
          faceRegions,
          1000
        );
      } else if (clothingMask && !holdOriginal && section === "clothing") {
        await renderClothingCustomization(
          mainCanvasRef.current,
          clothingMask.sourceDataUrl,
          clothingMask.maskDataUrl,
          clothingSettings,
          faceRegions,
          identityProtectionEnabled,
          1200
        );
      } else {
        const showMaskLayerId =
          activeTool === "mask" && brush.showMaskOverlay ? activeLayerId : null;
        await renderComposition(mainCanvasRef.current, {
          width,
          height,
          layers,
          adjustments,
          activeFilterId,
          filterStrength,
          transform,
          originalOnly: holdOriginal,
          maxDimension: 1200,
          showMaskOverlayLayerId: showMaskLayerId,
          customPresets,
        });
      }

      if (!cancelled && compareMode && beforeCanvasRef.current) {
        await renderComposition(beforeCanvasRef.current, {
          width,
          height,
          layers,
          adjustments,
          activeFilterId,
          filterStrength,
          transform,
          originalOnly: true,
          maxDimension: 1200,
          customPresets,
        });
      }
    };
    const raf = requestAnimationFrame(() => {
      void render();
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, [
    width,
    height,
    layers,
    adjustments,
    activeFilterId,
    filterStrength,
    transform,
    compareMode,
    holdOriginal,
    activeTool,
    brush.showMaskOverlay,
    activeLayerId,
    bgCutout,
    bgSettings,
    clothingMask,
    clothingSettings,
    retouchSourceUrl,
    retouchMaskDataUrl,
    retouchSettings,
    aiPendingResultUrl,
    faceRegions,
    identityProtectionEnabled,
    customPresets,
    section,
  ]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if (e.code === "Space" && !inInput) {
        e.preventDefault();
        setSpacePressed(true);
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        if (inInput) return;
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void handleManualSave();
        return;
      }
      if (inInput) return;

      if (e.key === "=" || e.key === "+") {
        setZoom((z) => Math.min(4, Number((z + 0.15).toFixed(2))));
      } else if (e.key === "-") {
        setZoom((z) => Math.max(0.35, Number((z - 0.15).toFixed(2))));
      } else if (e.key === "0") {
        handleFitView();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") setSpacePressed(false);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [handleUndo, handleRedo, handleManualSave, handleFitView]);

  // Layer operations
  const handleAddPaintLayer = () => {
    const empty = document.createElement("canvas");
    empty.width = Math.min(1200, width);
    empty.height = Math.round((empty.width / width) * height);
    const layer: StudioLayer = {
      id: `layer_paint_${Date.now()}`,
      name: `Paint Layer ${layers.filter((l) => l.type === "paint").length + 1}`,
      type: "paint",
      visible: true,
      locked: false,
      opacity: 100,
      blendMode: "source-over",
      imageDataUrl: empty.toDataURL("image/png"),
      maskEnabled: false,
      createdAt: Date.now(),
    };
    const next = [...layers, layer];
    setLayers(next);
    setActiveLayerId(layer.id);
    setActiveTool("brush");
    pushSnapshot({ layers: next }, `Added ${layer.name}`, "layer");
  };

  const handleAddTextLayer = () => {
    const layer: StudioLayer = {
      id: `layer_text_${Date.now()}`,
      name: `Text ${layers.filter((l) => l.type === "text").length + 1}`,
      type: "text",
      visible: true,
      locked: false,
      opacity: 100,
      blendMode: "source-over",
      maskEnabled: false,
      textStyle: {
        text: "Studio Title",
        fontFamily: "Outfit",
        fontSize: 88,
        fontWeight: 600,
        color: "#FFFFFF",
        align: "center",
        letterSpacing: 1,
        lineHeight: 1.15,
        shadow: true,
        x: 0.5,
        y: 0.82,
      },
      createdAt: Date.now(),
    };
    const next = [...layers, layer];
    setLayers(next);
    setActiveLayerId(layer.id);
    setSection("text");
    setActiveTool("move");
    pushSnapshot({ layers: next }, `Added text layer "${layer.name}"`, "text");
  };

  const handleAddShapeLayer = (shapeType: ShapeType) => {
    const label = shapeType.replace("_", " ");
    const layer: StudioLayer = {
      id: `layer_shape_${Date.now()}`,
      name: `Shape: ${label.charAt(0).toUpperCase() + label.slice(1)}`,
      type: "shape",
      visible: true,
      locked: false,
      opacity: 100,
      blendMode: "source-over",
      maskEnabled: false,
      shapeStyle: {
        shapeType,
        fill: "#2F80ED",
        fillEnabled: true,
        stroke: "#FFFFFF",
        strokeWidth: 4,
        x: 0.5,
        y: 0.5,
        width: shapeType === "line" ? 0.36 : 0.22,
        height: shapeType === "line" ? 0.04 : 0.22,
        rotation: 0,
      },
      createdAt: Date.now(),
    };
    const next = [...layers, layer];
    setLayers(next);
    setActiveLayerId(layer.id);
    setSection("text");
    setActiveTool("move");
    pushSnapshot({ layers: next }, `Added ${layer.name}`, "layer");
  };

  const handleAddStickerLayer = (icon: StickerIconId) => {
    const layer: StudioLayer = {
      id: `layer_sticker_${Date.now()}`,
      name: `Sticker: ${icon.replace("_", " ")}`,
      type: "sticker",
      visible: true,
      locked: false,
      opacity: 100,
      blendMode: "source-over",
      maskEnabled: false,
      stickerStyle: {
        icon,
        color: "#FFFFFF",
        badgeFill: "#2F80ED",
        showBadge: true,
        x: 0.5,
        y: 0.38,
        size: 0.16,
        rotation: 0,
      },
      createdAt: Date.now(),
    };
    const next = [...layers, layer];
    setLayers(next);
    setActiveLayerId(layer.id);
    setSection("text");
    setActiveTool("move");
    pushSnapshot({ layers: next }, `Added ${layer.name}`, "layer");
  };

  const handleMergeVisibleLayers = async () => {
    const visibleCount = layers.filter((l) => l.visible).length;
    if (visibleCount <= 1) return;
    const flatCanvas = document.createElement("canvas");
    await renderComposition(flatCanvas, {
      width,
      height,
      layers,
      adjustments: DEFAULT_ADJUSTMENTS,
      activeFilterId: "original",
      filterStrength: 100,
      transform: { rotation: 0, straighten: 0, flipH: false, flipV: false },
      maxDimension: 1440,
      customPresets,
    });
    const mergedLayer: StudioLayer = {
      id: `layer_merged_${Date.now()}`,
      name: "Merged Layer",
      type: "image",
      visible: true,
      locked: false,
      opacity: 100,
      blendMode: "source-over",
      imageDataUrl: flatCanvas.toDataURL("image/png"),
      maskEnabled: false,
      createdAt: Date.now(),
    };
    const hiddenLayers = layers.filter((l) => !l.visible);
    const next = [mergedLayer, ...hiddenLayers];
    setLayers(next);
    setActiveLayerId(mergedLayer.id);
    pushSnapshot({ layers: next }, `Merged ${visibleCount} visible layers`, "layer");
    showToast(`Merged ${visibleCount} visible layers`);
  };

  const handleSaveCustomPreset = (presetName: string) => {
    const preset: FilterPreset = {
      id: `custom_${Date.now()}`,
      name: presetName,
      category: "Custom",
      adjustments: { ...adjustments },
      cssPreviewFilter: "none",
      isCustom: true,
    };
    const next = [preset, ...customPresets].slice(0, 24);
    setCustomPresets(next);
    setActiveFilterId(preset.id);
    try {
      localStorage.setItem(CUSTOM_FILTERS_KEY, JSON.stringify(next));
    } catch {
      // storage quota
    }
    showToast(`Saved custom preset "${presetName}"`);
  };

  const handleDeleteCustomPreset = (id: string) => {
    const next = customPresets.filter((p) => p.id !== id);
    setCustomPresets(next);
    if (activeFilterId === id) {
      setActiveFilterId("original");
    }
    try {
      localStorage.setItem(CUSTOM_FILTERS_KEY, JSON.stringify(next));
    } catch {
      // storage quota
    }
    showToast("Deleted custom preset");
  };

  const handleSaveVersion = async () => {
    const snap = cloneSnapshot({
      width,
      height,
      layers,
      adjustments,
      activeFilterId,
      filterStrength,
      transform,
      faceRegions,
      identityProtectionEnabled,
    });
    const nextVersion: ProjectVersion = {
      id: `ver_${Date.now()}`,
      label: `Version ${versions.length + 1}`,
      timestamp: Date.now(),
      snapshot: snap,
    };
    const nextVersions = [nextVersion, ...versions].slice(0, 12);
    setVersions(nextVersions);
    const proj = { ...currentProjectState(), versions: nextVersions };
    await onSaveProject(proj);
    showToast(`Saved ${nextVersion.label}`);
  };

  const handleRestoreVersion = (version: ProjectVersion) => {
    restoreSnapshot(version.snapshot);
    pushSnapshot(version.snapshot, `Restored ${version.label}`, "adjustment");
    setVersionsOpen(false);
    showToast(`Restored ${version.label}`);
  };

  const handleSaveAsCopy = async () => {
    const copyId = `proj_${Date.now()}`;
    const copyName = `${name.trim() || "Untitled"} (Copy)`;
    const proj: StudioProject = {
      ...currentProjectState(),
      id: copyId,
      name: copyName,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    const thumb = await generateThumbnail(
      proj.layers,
      proj.adjustments,
      proj.activeFilterId,
      proj.filterStrength,
      proj.transform,
      proj.width,
      proj.height
    );
    await onSaveProject({ ...proj, thumbnailDataUrl: thumb });
    setVersionsOpen(false);
    showToast(`Saved copy "${copyName}" to dashboard`);
  };

  const handleUploadGenRef = async (file: File) => {
    try {
      const { dataUrl } = await resizeFileToDataUrl(file, 1024);
      setGenRefImageUrl(dataUrl);
      setGenRefName(file.name);
    } catch {
      showToast("Unable to load reference image");
    }
  };

  const handleImportImageLayerFile = async (file: File) => {
    try {
      const { dataUrl } = await resizeFileToDataUrl(file, 1600);
      const layer: StudioLayer = {
        id: `layer_img_${Date.now()}`,
        name: file.name.replace(/\.[^.]+$/, "").slice(0, 28) || "Imported Layer",
        type: "image",
        visible: true,
        locked: false,
        opacity: 100,
        blendMode: "source-over",
        imageDataUrl: dataUrl,
        maskEnabled: false,
        createdAt: Date.now(),
      };
      const next = [...layers, layer];
      setLayers(next);
      setActiveLayerId(layer.id);
      pushSnapshot({ layers: next }, `Imported layer "${layer.name}"`, "layer");
      showToast("Added image as new layer");
    } catch {
      showToast("Could not load image layer");
    }
  };

  const handleUpdateLayer = (
    layerId: string,
    patch: Partial<StudioLayer>,
    commitLabel?: string
  ) => {
    const next = layers.map((l) => (l.id === layerId ? { ...l, ...patch } : l));
    setLayers(next);
    if (commitLabel) {
      pushSnapshot({ layers: next }, commitLabel, "layer");
    }
  };

  const handleMoveLayer = (layerId: string, direction: "up" | "down") => {
    const idx = layers.findIndex((l) => l.id === layerId);
    if (idx === -1) return;
    const targetIdx = direction === "up" ? idx + 1 : idx - 1;
    if (targetIdx < 0 || targetIdx >= layers.length) return;
    const next = [...layers];
    const [moved] = next.splice(idx, 1);
    next.splice(targetIdx, 0, moved);
    setLayers(next);
    pushSnapshot({ layers: next }, `Reordered layer "${moved.name}"`, "layer");
  };

  const handleDuplicateLayer = (layerId: string) => {
    const src = layers.find((l) => l.id === layerId);
    if (!src) return;
    const copy: StudioLayer = {
      ...src,
      id: `layer_dup_${Date.now()}`,
      name: `${src.name} Copy`,
      textStyle: src.textStyle ? { ...src.textStyle } : undefined,
      createdAt: Date.now(),
    };
    const idx = layers.findIndex((l) => l.id === layerId);
    const next = [...layers];
    next.splice(idx + 1, 0, copy);
    setLayers(next);
    setActiveLayerId(copy.id);
    pushSnapshot({ layers: next }, `Duplicated "${src.name}"`, "layer");
  };

  const handleDeleteLayer = (layerId: string) => {
    if (layers.length <= 1) return;
    const src = layers.find((l) => l.id === layerId);
    const next = layers.filter((l) => l.id !== layerId);
    setLayers(next);
    if (activeLayerId === layerId) {
      setActiveLayerId(next[next.length - 1].id);
    }
    pushSnapshot({ layers: next }, `Deleted layer "${src?.name || "Layer"}"`, "layer");
  };

  const handleAddMask = (layerId: string) => {
    const maskUrl = createBlankMaskDataUrl(width, height, true);
    handleUpdateLayer(layerId, { maskDataUrl: maskUrl, maskEnabled: true }, "Added layer mask");
    setActiveLayerId(layerId);
    setActiveTool("mask");
    setMobileSheetOpen(false);
    showToast("Mask added — paint Black to hide, White to reveal");
  };

  const handleInvertMask = async (layerId: string) => {
    const target = layers.find((l) => l.id === layerId);
    if (!target?.maskDataUrl) return;
    const inverted = await invertMaskDataUrl(target.maskDataUrl);
    handleUpdateLayer(layerId, { maskDataUrl: inverted, maskEnabled: true }, "Inverted layer mask");
  };

  // Crop application
  const handleApplyCrop = async () => {
    const newW = Math.max(100, Math.round(width * cropRect.width));
    const newH = Math.max(100, Math.round(height * cropRect.height));
    const croppedLayers: StudioLayer[] = await Promise.all(
      layers.map(async (layer) => {
        if (layer.type === "text" && layer.textStyle) {
          return {
            ...layer,
            textStyle: {
              ...layer.textStyle,
              x: (layer.textStyle.x - cropRect.x) / cropRect.width,
              y: (layer.textStyle.y - cropRect.y) / cropRect.height,
            },
          };
        }
        const imgUrl = layer.imageDataUrl
          ? await applyCropToDataUrl(layer.imageDataUrl, cropRect, width, height)
          : undefined;
        const maskUrl = layer.maskDataUrl
          ? await applyCropToDataUrl(layer.maskDataUrl, cropRect, width, height)
          : undefined;
        return { ...layer, imageDataUrl: imgUrl, maskDataUrl: maskUrl };
      })
    );
    const remappedFaces = faceRegions
      .map((f) => ({
        ...f,
        x: Math.max(0, (f.x - cropRect.x) / cropRect.width),
        y: Math.max(0, (f.y - cropRect.y) / cropRect.height),
        width: Math.min(1, f.width / cropRect.width),
        height: Math.min(1, f.height / cropRect.height),
      }))
      .filter((f) => f.x < 1 && f.y < 1 && f.width > 0.04 && f.height > 0.04);

    setWidth(newW);
    setHeight(newH);
    setLayers(croppedLayers);
    setFaceRegions(remappedFaces);
    setActiveTool("move");
    setSection("adjustments");
    setMobileSheetOpen(false);
    pushSnapshot(
      { width: newW, height: newH, layers: croppedLayers, faceRegions: remappedFaces },
      `Cropped canvas to ${newW} × ${newH}`,
      "transform"
    );
    showToast(`Cropped to ${newW} × ${newH}`);
  };

  const handleSelectCropRatio = (ratio: number | null) => {
    setCropAspect(ratio);
    if (!ratio) return;
    const canvasRatio = width / Math.max(1, height);
    const targetNormRatio = ratio / canvasRatio;
    let cw = 0.86;
    let ch = cw / targetNormRatio;
    if (ch > 0.86) {
      ch = 0.86;
      cw = ch * targetNormRatio;
    }
    setCropRect({ x: (1 - cw) / 2, y: (1 - ch) / 2, width: cw, height: ch });
  };

  // Face Guard detection & manual box
  const handleAutoDetectFaces = async () => {
    const baseLayer = layers.find((l) => l.type === "image" && l.imageDataUrl);
    if (!baseLayer?.imageDataUrl) {
      setFaceDetectNotice("Import a portrait image first to detect faces.");
      return;
    }
    const result = await detectFacesInImage(baseLayer.imageDataUrl);
    if (result.supported && result.regions.length > 0) {
      setFaceRegions(result.regions);
      setSelectedFaceId(result.regions[0].id);
      setIdentityProtectionEnabled(true);
      pushSnapshot(
        { faceRegions: result.regions, identityProtectionEnabled: true },
        `Protected ${result.regions.length} detected face region(s)`,
        "ai"
      );
      setFaceDetectNotice(`Detected and locked ${result.regions.length} face region(s).`);
    } else if (result.supported && result.regions.length === 0) {
      setFaceDetectNotice("No faces detected automatically. Add a manual region below.");
    } else {
      setFaceDetectNotice(
        "Automatic face detection is unavailable in this browser. Add a manual box and drag it over the face."
      );
    }
  };

  const handleAddManualFaceRegion = () => {
    const newRegion: FaceProtectionRegion = {
      id: `face_manual_${Date.now()}`,
      label: `Face ${faceRegions.length + 1}`,
      x: 0.36,
      y: 0.16,
      width: 0.28,
      height: 0.24,
      feather: 0.35,
      locked: true,
      source: "manual",
    };
    const next = [...faceRegions, newRegion];
    setFaceRegions(next);
    setSelectedFaceId(newRegion.id);
    setIdentityProtectionEnabled(true);
    pushSnapshot(
      { faceRegions: next, identityProtectionEnabled: true },
      `Added manual face guard (${newRegion.label})`,
      "ai"
    );
  };

  const stopJobPolling = () => {
    if (aiPollTimerRef.current !== null) {
      window.clearInterval(aiPollTimerRef.current);
      aiPollTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      if (aiPollTimerRef.current !== null) {
        window.clearInterval(aiPollTimerRef.current);
        aiPollTimerRef.current = null;
      }
      if (aiAbortRef.current) {
        aiAbortRef.current.abort();
        aiAbortRef.current = null;
      }
      if (aiActiveJobIdRef.current) {
        void cancelServerJob(aiActiveJobIdRef.current);
        aiActiveJobIdRef.current = null;
      }
    };
  }, []);

  const handleCancelAIRequest = () => {
    const activeJobId = aiActiveJobIdRef.current;
    aiActiveJobIdRef.current = null;
    stopJobPolling();
    if (aiAbortRef.current) {
      aiAbortRef.current.abort();
      aiAbortRef.current = null;
    }
    if (activeJobId) {
      void cancelServerJob(activeJobId);
    }
    setAiProcessing(false);
    setAiProgressStage("");
    setAiProgressPercent(0);
    showToast("Cancelled AI request");
  };

  // Real Server-Side Gemini AI Editing Execution via Specialized Service Endpoints
  const handleRunAITool = async (
    tool: AIToolDefinition,
    prompt: string,
    presetOption: string,
    referenceImageUrl?: string | null,
    textOnly = false
  ) => {
    if (!textOnly && !mainCanvasRef.current) return;
    const backendConfigError = getBackendConfigurationError();
    if (backendConfigError) {
      setAiError(backendConfigError);
      return;
    }
    if (aiAbortRef.current) {
      aiAbortRef.current.abort();
    }
    if (aiActiveJobIdRef.current) {
      void cancelServerJob(aiActiveJobIdRef.current);
    }
    stopJobPolling();

    const controller = new AbortController();
    const jobId = createClientJobId();
    const endpoint = getSpecializedEndpointForTool(tool.id);
    aiAbortRef.current = controller;
    aiActiveJobIdRef.current = jobId;

    setAiError(null);
    setAiPendingResultUrl(null);
    setAiProcessing(true);
    setAiProgressStage(
      textOnly ? "Preparing generation prompt..." : "Preparing photo & protected mask..."
    );
    setAiProgressPercent(12);

    try {
      let base64: string | undefined;
      let mimeType: string | undefined;
      let sourceDataUrl: string | null = null;
      let maskDataUrl: string | null = null;

      if (!textOnly) {
        const exportCanvas = document.createElement("canvas");
        await renderComposition(exportCanvas, {
          width,
          height,
          layers,
          adjustments,
          activeFilterId,
          filterStrength,
          transform,
          maxDimension: 1280,
          customPresets,
        });
        sourceDataUrl = exportCanvas.toDataURL("image/png");
        const parts = dataUrlToParts(sourceDataUrl);
        base64 = parts.base64;
        mimeType = parts.mimeType;

        if (
          section === "clothing" &&
          clothingMask &&
          ["clothes_change", "outfit_color"].includes(tool.id)
        ) {
          const mCanvas = document.createElement("canvas");
          mCanvas.width = clothingMask.width;
          mCanvas.height = clothingMask.height;
          const mCtx = mCanvas.getContext("2d");
          if (mCtx) {
            const mImg = await loadImageElement(clothingMask.maskDataUrl);
            mCtx.drawImage(mImg, 0, 0, mCanvas.width, mCanvas.height);
            if (identityProtectionEnabled) {
              mCtx.fillStyle = "#000000";
              for (const f of faceRegions.filter((r) => r.locked)) {
                const cx = (f.x + f.width / 2) * mCanvas.width;
                const cy = (f.y + f.height / 2) * mCanvas.height;
                const rx = Math.max(4, f.width * 0.56 * mCanvas.width);
                const ry = Math.max(4, f.height * 0.56 * mCanvas.height);
                mCtx.beginPath();
                mCtx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
                mCtx.fill();
              }
            }
            maskDataUrl = mCanvas.toDataURL("image/png");
          }
        } else if (section === "objects" && objectMaskDataUrl) {
          maskDataUrl = objectMaskDataUrl;
        } else {
          maskDataUrl = buildGuidanceMaskDataUrl(
            exportCanvas.width,
            exportCanvas.height,
            selection,
            faceRegions,
            identityProtectionEnabled
          );
        }
      }

      const refParts = referenceImageUrl ? dataUrlToParts(referenceImageUrl) : null;

      setAiProgressStage(`Sending to ${endpoint}...`);
      setAiProgressPercent(30);

      // Poll real server-side job status while request runs
      aiPollTimerRef.current = window.setInterval(() => {
        if (aiActiveJobIdRef.current !== jobId) return;
        void pollServerJob(jobId).then((status) => {
          if (!status || aiActiveJobIdRef.current !== jobId) return;
          if (status.status === "processing" || status.status === "validating" || status.status === "compositing") {
            setAiProgressStage(status.stage);
            setAiProgressPercent((prev) => Math.max(prev, status.progressPercent));
          }
        });
      }, 650);

      const response = await fetch(resolveApiUrl(endpoint), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          jobId,
          toolId: tool.id,
          prompt,
          presetOption,
          imageBase64: base64,
          imageMimeType: mimeType,
          maskBase64: maskDataUrl ? dataUrlToParts(maskDataUrl).base64 : undefined,
          referenceImageBase64: refParts?.base64,
          referenceImageMimeType: refParts?.mimeType,
          identityProtection: identityProtectionEnabled,
          protectedRegionCount: faceRegions.filter((r) => r.locked).length,
        }),
      });

      stopJobPolling();
      setAiProgressStage("Verifying returned image...");
      setAiProgressPercent(86);

      const payload = (await response.json()) as {
        imageDataUrl?: string;
        message?: string;
        error?: string;
      };

      if (!response.ok || !payload.imageDataUrl) {
        if (payload.error === "CANCELLED") {
          return;
        }
        setAiError(
          payload.message ||
            "AI editing could not be completed. Check your server Gemini configuration."
        );
        return;
      }

      let finalUrl = payload.imageDataUrl;
      const shouldHardCompositeFaces =
        Boolean(sourceDataUrl) &&
        identityProtectionEnabled &&
        faceRegions.some((r) => r.locked) &&
        [
          "bg_remove",
          "bg_replace",
          "bg_generate",
          "clothes_change",
          "outfit_color",
          "object_remove",
          "object_replace",
          "object_insert",
          "generative_fill",
        ].includes(tool.id);

      if (shouldHardCompositeFaces && sourceDataUrl) {
        setAiProgressStage("Locking original face & identity...");
        setAiProgressPercent(94);
        finalUrl = await compositeProtectedFaces(sourceDataUrl, payload.imageDataUrl, faceRegions);
      }

      setAiProgressPercent(100);
      setAiPendingResultUrl(finalUrl);
      setAiPendingToolLabel(tool.shortName);

      if (
        tool.id === "text_to_image" ||
        tool.id === "image_to_image" ||
        tool.id === "bg_generate"
      ) {
        const entry: GenerationHistoryItem = {
          id: `gen_${Date.now()}`,
          prompt: prompt || presetOption || tool.shortName,
          mode: tool.id,
          imageDataUrl: finalUrl,
          timestamp: Date.now(),
        };
        setGenerationHistory((prev) => {
          const next = [entry, ...prev].slice(0, 12);
          try {
            localStorage.setItem(GEN_HISTORY_KEY, JSON.stringify(next));
          } catch {
            // quota
          }
          return next;
        });
      }

      showToast("AI edit ready — compare & apply");
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      setAiError("Unable to reach the AI editing server. Confirm your connection and try again.");
    } finally {
      stopJobPolling();
      if (aiAbortRef.current === controller) {
        aiAbortRef.current = null;
      }
      if (aiActiveJobIdRef.current === jobId) {
        aiActiveJobIdRef.current = null;
      }
      setAiProcessing(false);
      setAiProgressStage("");
      setAiProgressPercent(0);
    }
  };

  const handleApplyAIResult = () => {
    if (!aiPendingResultUrl) return;
    const layer: StudioLayer = {
      id: `layer_ai_${Date.now()}`,
      name: `AI ${aiPendingToolLabel || "Edit"}`,
      type: "ai_edit",
      visible: true,
      locked: false,
      opacity: 100,
      blendMode: "source-over",
      imageDataUrl: aiPendingResultUrl,
      maskEnabled: false,
      createdAt: Date.now(),
    };
    const next = [...layers, layer];
    setLayers(next);
    setActiveLayerId(layer.id);
    setAiPendingResultUrl(null);
    pushSnapshot({ layers: next }, `Applied AI edit: ${layer.name}`, "ai");
    showToast(`Applied "${layer.name}" as new layer`);
  };

  // Local Background Editing Module handlers
  const handleRunLocalBgRemoval = async () => {
    setIsSegmenting(true);
    setAiError(null);
    try {
      const sourceCanvas = document.createElement("canvas");
      await renderComposition(sourceCanvas, {
        width,
        height,
        layers,
        adjustments,
        activeFilterId,
        filterStrength,
        transform,
        maxDimension: 1100,
      });
      const sourceUrl = sourceCanvas.toDataURL("image/png");
      const cutout = await separateSubjectLocally(
        sourceUrl,
        {
          sensitivity: bgSettings.sensitivity,
          edgeFeather: bgSettings.edgeFeather,
          hairSoftness: bgSettings.hairSoftness,
          spillSuppression: bgSettings.spillSuppression,
        },
        faceRegions,
        identityProtectionEnabled
      );
      setBgCutout(cutout);
      showToast(`Subject separated (${cutout.coveragePercent}% foreground kept)`);
    } catch {
      showToast("Unable to separate subject locally.");
    } finally {
      setIsSegmenting(false);
    }
  };

  const handleUploadCustomBackground = async (file: File) => {
    if (!file.type.startsWith("image/")) return;
    try {
      const { dataUrl } = await resizeFileToDataUrl(file, 1600);
      setBgSettings((prev) => ({
        ...prev,
        mode: "replace",
        customImageUrl: dataUrl,
      }));
      if (!bgCutout) {
        await handleRunLocalBgRemoval();
      } else {
        showToast("Loaded custom background from gallery");
      }
    } catch {
      showToast("Could not load selected background image");
    }
  };

  const handleApplyBackgroundEdit = async () => {
    if (!bgCutout) return;
    try {
      const outCanvas = document.createElement("canvas");
      await renderBackgroundComposition(
        outCanvas,
        bgCutout.foregroundDataUrl,
        bgSettings,
        width,
        height
      );
      const isTransparent =
        !bgSettings.customImageUrl && bgSettings.presetId === "bg_transparent";
      const dataUrl = outCanvas.toDataURL("image/png");
      const newLayer: StudioLayer = {
        id: `layer_bg_edit_${Date.now()}`,
        name: isTransparent ? "Subject Cutout" : "Background Edit",
        type: "image",
        visible: true,
        locked: false,
        opacity: 100,
        blendMode: "source-over",
        imageDataUrl: dataUrl,
        maskDataUrl: bgCutout.maskDataUrl,
        maskEnabled: false,
        createdAt: Date.now(),
      };
      // If transparent cutout, hide older opaque layers so checkerboard transparency shows clearly
      const updatedBase = isTransparent
        ? layers.map((l) => ({ ...l, visible: false }))
        : layers;
      const next = [...updatedBase, newLayer];
      setLayers(next);
      setActiveLayerId(newLayer.id);
      setBgCutout(null);
      setBgSettings({ ...DEFAULT_BACKGROUND_SETTINGS });
      pushSnapshot(
        { layers: next },
        isTransparent
          ? "Removed background (transparent cutout)"
          : "Replaced background with studio controls",
        "layer"
      );
      showToast(
        isTransparent ? "Cutout applied to layer stack" : "Background edit applied"
      );
    } catch {
      showToast("Could not apply background edit");
    }
  };

  const handleCancelBackgroundEdit = () => {
    setBgCutout(null);
    setBgSettings({ ...DEFAULT_BACKGROUND_SETTINGS });
    showToast("Background edit canceled");
  };

  const handleExportBackgroundDirect = async (format: "image/png" | "image/jpeg") => {
    if (!bgCutout) return;
    try {
      const outCanvas = document.createElement("canvas");
      await renderBackgroundComposition(
        outCanvas,
        bgCutout.foregroundDataUrl,
        bgSettings,
        width,
        height
      );
      const blob = await new Promise<Blob | null>((resolve) =>
        outCanvas.toBlob(resolve, format, format === "image/png" ? undefined : 0.94)
      );
      if (!blob) throw new Error("Encode failed");
      const url = URL.createObjectURL(blob);
      const ext = format === "image/png" ? "png" : "jpg";
      const safeName =
        name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") ||
        "ai-photo-studio";
      const a = document.createElement("a");
      a.href = url;
      a.download = `${safeName}-background.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast(`Saved ${safeName}-background.${ext}`);
    } catch {
      showToast("Unable to export background image");
    }
  };

  // Local AI Clothes Changer handlers
  const handleDetectGarment = async (type: GarmentType) => {
    setIsDetectingClothing(true);
    setAiError(null);
    try {
      const sourceCanvas = document.createElement("canvas");
      await renderComposition(sourceCanvas, {
        width,
        height,
        layers,
        adjustments,
        activeFilterId,
        filterStrength,
        transform,
        maxDimension: 1000,
      });
      const sourceUrl = sourceCanvas.toDataURL("image/png");
      const detected = await detectGarmentMaskLocally(
        sourceUrl,
        type,
        faceRegions,
        identityProtectionEnabled
      );
      setClothingUndoStack((prev) => [
        ...prev.slice(-19),
        { mask: clothingMask, settings: { ...clothingSettings } },
      ]);
      setClothingRedoStack([]);
      setClothingMask({
        ...detected,
        sourceDataUrl: sourceUrl,
      });
      setClothingSettings((prev) => ({
        ...prev,
        garmentType: type,
        showMaskOverlay: true,
      }));
      showToast(`Detected ${type} (${detected.coveragePercent}% selected)`);
    } catch {
      showToast("Unable to detect clothing region locally.");
    } finally {
      setIsDetectingClothing(false);
    }
  };

  const pushClothingSnapshot = () => {
    setClothingUndoStack((prev) => [
      ...prev.slice(-19),
      { mask: clothingMask, settings: { ...clothingSettings } },
    ]);
    setClothingRedoStack([]);
  };

  const handleClothingUndo = () => {
    if (clothingUndoStack.length > 0) {
      const prevEntry = clothingUndoStack[clothingUndoStack.length - 1];
      setClothingRedoStack((prev) => [
        ...prev,
        { mask: clothingMask, settings: { ...clothingSettings } },
      ]);
      setClothingUndoStack((prev) => prev.slice(0, -1));
      setClothingMask(prevEntry.mask);
      setClothingSettings(prevEntry.settings);
      showToast("Undid clothing edit");
      return;
    }
    handleUndo();
  };

  const handleClothingRedo = () => {
    if (clothingRedoStack.length > 0) {
      const nextEntry = clothingRedoStack[clothingRedoStack.length - 1];
      setClothingUndoStack((prev) => [
        ...prev,
        { mask: clothingMask, settings: { ...clothingSettings } },
      ]);
      setClothingRedoStack((prev) => prev.slice(0, -1));
      setClothingMask(nextEntry.mask);
      setClothingSettings(nextEntry.settings);
      showToast("Redid clothing edit");
      return;
    }
    handleRedo();
  };

  const handleUploadClothingRef = async (file: File) => {
    if (!file.type.startsWith("image/")) return;
    try {
      const { dataUrl } = await resizeFileToDataUrl(file, 1200);
      setClothingRefImageUrl(dataUrl);
      setClothingRefName(file.name);
      setAiError(null);
      showToast("Loaded reference outfit photograph");
    } catch {
      showToast("Could not load reference clothing image");
    }
  };

  const handleApplyClothingEdit = async () => {
    if (aiPendingResultUrl) {
      handleApplyAIResult();
      setClothingMask(null);
      setClothingUndoStack([]);
      setClothingRedoStack([]);
      setIsPaintingClothingMask(false);
      setClothingRefImageUrl(null);
      setClothingRefName(null);
      return;
    }
    if (!clothingMask) return;
    try {
      const outCanvas = document.createElement("canvas");
      await renderClothingCustomization(
        outCanvas,
        clothingMask.sourceDataUrl,
        clothingMask.maskDataUrl,
        { ...clothingSettings, showMaskOverlay: false, mode: "customize" },
        faceRegions,
        identityProtectionEnabled,
        1600
      );
      const dataUrl = outCanvas.toDataURL("image/png");
      const newLayer: StudioLayer = {
        id: `layer_clothing_${Date.now()}`,
        name: `Outfit (${clothingSettings.garmentType})`,
        type: "image",
        visible: true,
        locked: false,
        opacity: 100,
        blendMode: "source-over",
        imageDataUrl: dataUrl,
        maskDataUrl: clothingMask.maskDataUrl,
        maskEnabled: false,
        createdAt: Date.now(),
      };
      const next = [...layers, newLayer];
      setLayers(next);
      setActiveLayerId(newLayer.id);
      setClothingMask(null);
      setClothingUndoStack([]);
      setClothingRedoStack([]);
      setIsPaintingClothingMask(false);
      setClothingSettings({ ...DEFAULT_CLOTHING_SETTINGS });
      setClothingRefImageUrl(null);
      setClothingRefName(null);
      pushSnapshot({ layers: next }, `Applied clothing edit (${newLayer.name})`, "layer");
      showToast("Clothing edit applied to layer stack");
    } catch {
      showToast("Could not apply clothing edit");
    }
  };

  const handleCancelClothingEdit = () => {
    setClothingMask(null);
    setClothingUndoStack([]);
    setClothingRedoStack([]);
    setIsPaintingClothingMask(false);
    setClothingSettings({ ...DEFAULT_CLOTHING_SETTINGS });
    setClothingRefImageUrl(null);
    setClothingRefName(null);
    setAiPendingResultUrl(null);
    setAiError(null);
    setCompareMode(false);
    showToast("Canceled clothing edits");
  };

  const handleExportClothingDirect = async (format: "image/png" | "image/jpeg") => {
    try {
      const outCanvas = document.createElement("canvas");
      if (aiPendingResultUrl) {
        const aiImg = await loadImageElement(aiPendingResultUrl);
        outCanvas.width = aiImg.naturalWidth || width;
        outCanvas.height = aiImg.naturalHeight || height;
        const ctx = outCanvas.getContext("2d");
        ctx?.drawImage(aiImg, 0, 0, outCanvas.width, outCanvas.height);
      } else if (clothingMask) {
        await renderClothingCustomization(
          outCanvas,
          clothingMask.sourceDataUrl,
          clothingMask.maskDataUrl,
          { ...clothingSettings, showMaskOverlay: false, mode: "customize" },
          faceRegions,
          identityProtectionEnabled,
          2048
        );
      } else {
        return;
      }
      const blob = await new Promise<Blob | null>((resolve) =>
        outCanvas.toBlob(resolve, format, format === "image/png" ? undefined : 0.94)
      );
      if (!blob) throw new Error("Encode failed");
      const url = URL.createObjectURL(blob);
      const ext = format === "image/png" ? "png" : "jpg";
      const safeName =
        name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") ||
        "ai-photo-studio";
      const a = document.createElement("a");
      a.href = url;
      a.download = `${safeName}-outfit.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast(`Saved ${safeName}-outfit.${ext}`);
    } catch {
      showToast("Unable to export edited outfit image");
    }
  };

  const drawClothingMaskSegment = (
    ctx: CanvasRenderingContext2D,
    from: { x: number; y: number },
    to: { x: number; y: number },
    cw: number,
    ch: number
  ) => {
    ctx.save();
    const radius = Math.max(4, (clothingSettings.maskBrushSize * cw) / 1000);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = radius * 2;
    ctx.globalCompositeOperation = "source-over";
    ctx.strokeStyle = clothingSettings.maskBrushMode === "add" ? "#ffffff" : "#000000";
    ctx.beginPath();
    ctx.moveTo(from.x * cw, from.y * ch);
    ctx.lineTo(to.x * cw, to.y * ch);
    ctx.stroke();
    ctx.restore();
  };

  const computeMaskCoverage = (canvas: HTMLCanvasElement): number => {
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return 0;
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let selected = 0;
    const total = Math.max(1, canvas.width * canvas.height);
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] > 80) selected++;
    }
    return Math.round((selected / total) * 100);
  };

  const beginClothingMaskStroke = async (pt: { x: number; y: number }) => {
    pushClothingSnapshot();
    let targetW = clothingMask?.width ?? 0;
    let targetH = clothingMask?.height ?? 0;
    let sourceUrl = clothingMask?.sourceDataUrl ?? "";

    if (!clothingMask) {
      const sourceCanvas = document.createElement("canvas");
      await renderComposition(sourceCanvas, {
        width,
        height,
        layers,
        adjustments,
        activeFilterId,
        filterStrength,
        transform,
        maxDimension: 900,
      });
      targetW = sourceCanvas.width;
      targetH = sourceCanvas.height;
      sourceUrl = sourceCanvas.toDataURL("image/png");
    }

    const maskCanvas = document.createElement("canvas");
    maskCanvas.width = targetW;
    maskCanvas.height = targetH;
    const mCtx = maskCanvas.getContext("2d");
    if (!mCtx) return;

    if (clothingMask?.maskDataUrl) {
      try {
        const mImg = await loadImageElement(clothingMask.maskDataUrl);
        mCtx.drawImage(mImg, 0, 0, targetW, targetH);
      } catch {
        mCtx.fillStyle = "#000000";
        mCtx.fillRect(0, 0, targetW, targetH);
      }
    } else {
      mCtx.fillStyle = "#000000";
      mCtx.fillRect(0, 0, targetW, targetH);
    }

    clothingMaskCanvasRef.current = maskCanvas;
    drawClothingMaskSegment(mCtx, pt, pt, targetW, targetH);
    const updatedMaskUrl = maskCanvas.toDataURL("image/png");
    setClothingMask({
      maskDataUrl: updatedMaskUrl,
      sourceDataUrl: sourceUrl,
      width: targetW,
      height: targetH,
      coveragePercent: clothingMask?.coveragePercent ?? 0,
    });
  };

  // Local AI Portrait Retouching handlers
  const pushRetouchSnapshot = () => {
    setRetouchUndoStack((prev) => [
      ...prev.slice(-19),
      { settings: { ...retouchSettings }, maskDataUrl: retouchMaskDataUrl },
    ]);
    setRetouchRedoStack([]);
  };

  const handleRetouchUndo = () => {
    if (retouchUndoStack.length > 0) {
      const prevEntry = retouchUndoStack[retouchUndoStack.length - 1];
      setRetouchRedoStack((prev) => [
        ...prev,
        { settings: { ...retouchSettings }, maskDataUrl: retouchMaskDataUrl },
      ]);
      setRetouchUndoStack((prev) => prev.slice(0, -1));
      setRetouchSettings(prevEntry.settings);
      setRetouchMaskDataUrl(prevEntry.maskDataUrl);
      showToast("Undid portrait retouch");
      return;
    }
    handleUndo();
  };

  const handleRetouchRedo = () => {
    if (retouchRedoStack.length > 0) {
      const nextEntry = retouchRedoStack[retouchRedoStack.length - 1];
      setRetouchUndoStack((prev) => [
        ...prev,
        { settings: { ...retouchSettings }, maskDataUrl: retouchMaskDataUrl },
      ]);
      setRetouchRedoStack((prev) => prev.slice(0, -1));
      setRetouchSettings(nextEntry.settings);
      setRetouchMaskDataUrl(nextEntry.maskDataUrl);
      showToast("Redid portrait retouch");
      return;
    }
    handleRedo();
  };

  const handleFillRetouchFaceMask = () => {
    pushRetouchSnapshot();
    const cw = Math.min(900, width);
    const ch = Math.max(1, Math.round((cw / width) * height));
    const mc = document.createElement("canvas");
    mc.width = cw;
    mc.height = ch;
    const ctx = mc.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, cw, ch);
    ctx.fillStyle = "#ffffff";
    const targets =
      faceRegions.length > 0
        ? faceRegions
        : [{ x: 0.25, y: 0.14, width: 0.5, height: 0.44 }];
    for (const f of targets) {
      ctx.beginPath();
      ctx.ellipse(
        (f.x + f.width / 2) * cw,
        (f.y + f.height / 2) * ch,
        f.width * 0.56 * cw,
        f.height * 0.56 * ch,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
    setRetouchMaskDataUrl(mc.toDataURL("image/png"));
    setRetouchSettings((prev) => ({
      ...prev,
      selectiveMode: true,
      showBrushOverlay: true,
    }));
    showToast("Selected face area for selective retouching");
  };

  const drawRetouchMaskSegment = (
    ctx: CanvasRenderingContext2D,
    from: { x: number; y: number },
    to: { x: number; y: number },
    cw: number,
    ch: number
  ) => {
    ctx.save();
    const radius = Math.max(4, (retouchSettings.brushSize * cw) / 1000);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = radius * 2;
    ctx.globalCompositeOperation = "source-over";
    ctx.strokeStyle = retouchSettings.brushMode === "add" ? "#ffffff" : "#000000";
    ctx.beginPath();
    ctx.moveTo(from.x * cw, from.y * ch);
    ctx.lineTo(to.x * cw, to.y * ch);
    ctx.stroke();
    ctx.restore();
  };

  const beginRetouchMaskStroke = async (pt: { x: number; y: number }) => {
    pushRetouchSnapshot();
    const cw = Math.min(900, width);
    const ch = Math.max(1, Math.round((cw / width) * height));
    const mc = document.createElement("canvas");
    mc.width = cw;
    mc.height = ch;
    const ctx = mc.getContext("2d");
    if (!ctx) return;
    if (retouchMaskDataUrl) {
      try {
        const img = await loadImageElement(retouchMaskDataUrl);
        ctx.drawImage(img, 0, 0, cw, ch);
      } catch {
        ctx.fillStyle = "#000000";
        ctx.fillRect(0, 0, cw, ch);
      }
    } else {
      ctx.fillStyle = "#000000";
      ctx.fillRect(0, 0, cw, ch);
    }
    retouchMaskCanvasRef.current = mc;
    drawRetouchMaskSegment(ctx, pt, pt, cw, ch);
    setRetouchMaskDataUrl(mc.toDataURL("image/png"));
  };

  const drawObjectMaskSegment = (
    ctx: CanvasRenderingContext2D,
    from: { x: number; y: number },
    to: { x: number; y: number },
    cw: number,
    ch: number
  ) => {
    ctx.save();
    const radius = Math.max(4, (objectBrushSize * cw) / 1000);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = radius * 2;
    ctx.globalCompositeOperation = "source-over";
    ctx.strokeStyle = objectBrushMode === "add" ? "#ffffff" : "#000000";
    ctx.beginPath();
    ctx.moveTo(from.x * cw, from.y * ch);
    ctx.lineTo(to.x * cw, to.y * ch);
    ctx.stroke();
    ctx.restore();
  };

  const beginObjectMaskStroke = async (pt: { x: number; y: number }) => {
    const cw = Math.min(900, width);
    const ch = Math.max(1, Math.round((cw / width) * height));
    const mc = document.createElement("canvas");
    mc.width = cw;
    mc.height = ch;
    const ctx = mc.getContext("2d");
    if (!ctx) return;
    if (objectMaskDataUrl) {
      try {
        const img = await loadImageElement(objectMaskDataUrl);
        ctx.drawImage(img, 0, 0, cw, ch);
      } catch {
        ctx.fillStyle = "#000000";
        ctx.fillRect(0, 0, cw, ch);
      }
    } else {
      ctx.fillStyle = "#000000";
      ctx.fillRect(0, 0, cw, ch);
    }
    objectMaskCanvasRef.current = mc;
    drawObjectMaskSegment(ctx, pt, pt, cw, ch);
    setObjectMaskDataUrl(mc.toDataURL("image/png"));
  };

  const handleApplyRetouchEdit = async () => {
    if (aiPendingResultUrl) {
      handleApplyAIResult();
      setRetouchMaskDataUrl(null);
      setRetouchUndoStack([]);
      setRetouchRedoStack([]);
      setIsPaintingRetouchMask(false);
      setRetouchSettings({ ...DEFAULT_RETOUCH_SETTINGS });
      return;
    }
    if (!hasActiveRetouchAdjustments(retouchSettings)) return;
    try {
      // Render at full original resolution preserving crisp natural detail
      const fullSource = document.createElement("canvas");
      await renderComposition(fullSource, {
        width,
        height,
        layers,
        adjustments,
        activeFilterId,
        filterStrength,
        transform,
      });
      const outCanvas = document.createElement("canvas");
      await renderPortraitRetouch(
        outCanvas,
        fullSource.toDataURL("image/png"),
        retouchMaskDataUrl,
        { ...retouchSettings, showBrushOverlay: false },
        faceRegions
      );
      const dataUrl = outCanvas.toDataURL("image/png");
      const newLayer: StudioLayer = {
        id: `layer_retouch_${Date.now()}`,
        name: "Portrait Retouch",
        type: "image",
        visible: true,
        locked: false,
        opacity: 100,
        blendMode: "source-over",
        imageDataUrl: dataUrl,
        maskDataUrl: retouchSettings.selectiveMode ? retouchMaskDataUrl ?? undefined : undefined,
        maskEnabled: false,
        createdAt: Date.now(),
      };
      const next = [...layers, newLayer];
      setLayers(next);
      setActiveLayerId(newLayer.id);
      setRetouchMaskDataUrl(null);
      setRetouchUndoStack([]);
      setRetouchRedoStack([]);
      setIsPaintingRetouchMask(false);
      setRetouchSettings({ ...DEFAULT_RETOUCH_SETTINGS });
      pushSnapshot({ layers: next }, "Applied portrait retouch", "ai");
      showToast("Portrait retouch applied at full resolution");
    } catch {
      showToast("Could not apply portrait retouch");
    }
  };

  const handleResetRetouchEdit = () => {
    setRetouchSettings({ ...DEFAULT_RETOUCH_SETTINGS });
    setRetouchMaskDataUrl(null);
    setRetouchUndoStack([]);
    setRetouchRedoStack([]);
    setIsPaintingRetouchMask(false);
    setAiPendingResultUrl(null);
    setAiError(null);
    setCompareMode(false);
    showToast("Reset portrait retouch edits");
  };

  const handleExportRetouchDirect = async (format: "image/png" | "image/jpeg") => {
    try {
      const outCanvas = document.createElement("canvas");
      if (aiPendingResultUrl) {
        const aiImg = await loadImageElement(aiPendingResultUrl);
        outCanvas.width = aiImg.naturalWidth || width;
        outCanvas.height = aiImg.naturalHeight || height;
        const ctx = outCanvas.getContext("2d");
        ctx?.drawImage(aiImg, 0, 0, outCanvas.width, outCanvas.height);
      } else {
        const fullSource = document.createElement("canvas");
        await renderComposition(fullSource, {
          width,
          height,
          layers,
          adjustments,
          activeFilterId,
          filterStrength,
          transform,
        });
        await renderPortraitRetouch(
          outCanvas,
          fullSource.toDataURL("image/png"),
          retouchMaskDataUrl,
          { ...retouchSettings, showBrushOverlay: false },
          faceRegions
        );
      }
      const blob = await new Promise<Blob | null>((resolve) =>
        outCanvas.toBlob(resolve, format, format === "image/png" ? undefined : 0.95)
      );
      if (!blob) throw new Error("Encode failed");
      const url = URL.createObjectURL(blob);
      const ext = format === "image/png" ? "png" : "jpg";
      const safeName =
        name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") ||
        "ai-photo-studio";
      const a = document.createElement("a");
      a.href = url;
      a.download = `${safeName}-retouched.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast(`Saved ${safeName}-retouched.${ext}`);
    } catch {
      showToast("Unable to export retouched portrait");
    }
  };

  // Pointer & touch helpers
  const getNormalizedCanvasPoint = (clientX: number, clientY: number) => {
    const canvas = mainCanvasRef.current;
    if (!canvas) return { x: 0.5, y: 0.5 };
    const rect = canvas.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    const y = Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height)));
    return { x, y };
  };

  const drawStrokeSegment = (
    ctx: CanvasRenderingContext2D,
    from: { x: number; y: number },
    to: { x: number; y: number },
    cw: number,
    ch: number,
    isMaskMode: boolean
  ) => {
    ctx.save();
    const radius = Math.max(2, (brush.size * cw) / 1000);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = radius * 2;
    ctx.globalAlpha = Math.max(0.05, brush.opacity / 100);

    if (isMaskMode) {
      ctx.globalCompositeOperation = "source-over";
      ctx.strokeStyle = brush.maskMode === "hide" ? "#000000" : "#ffffff";
    } else if (activeTool === "eraser") {
      ctx.globalCompositeOperation = "destination-out";
      ctx.strokeStyle = "rgba(0,0,0,1)";
    } else {
      ctx.globalCompositeOperation = "source-over";
      ctx.strokeStyle = brush.color;
    }

    ctx.beginPath();
    ctx.moveTo(from.x * cw, from.y * ch);
    ctx.lineTo(to.x * cw, to.y * ch);
    ctx.stroke();
    ctx.restore();
  };

  const beginPaintStroke = async (
    targetLayerId: string,
    pt: { x: number; y: number },
    isMaskMode: boolean
  ) => {
    const targetLayer = layers.find((l) => l.id === targetLayerId);
    if (!targetLayer || targetLayer.locked) return;

    const canvas = document.createElement("canvas");
    const targetW = Math.min(1200, width);
    const targetH = Math.max(1, Math.round((targetW / width) * height));
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const existingUrl = isMaskMode ? targetLayer.maskDataUrl : targetLayer.imageDataUrl;
    if (existingUrl) {
      try {
        const img = await loadImageElement(existingUrl);
        ctx.drawImage(img, 0, 0, targetW, targetH);
      } catch {
        // fresh buffer
      }
    } else if (isMaskMode) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, targetW, targetH);
    }

    paintingCanvasRef.current = canvas;
    drawStrokeSegment(ctx, pt, pt, targetW, targetH, isMaskMode);
    const updatedUrl = canvas.toDataURL("image/png");
    setLayers((prev) =>
      prev.map((l) =>
        l.id === targetLayerId
          ? isMaskMode
            ? { ...l, maskDataUrl: updatedUrl, maskEnabled: true }
            : { ...l, imageDataUrl: updatedUrl }
          : l
      )
    );
  };

  const handleCanvasPointerDown = async (e: React.PointerEvent<HTMLDivElement>) => {
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // Multi-touch pinch-to-zoom on Android phones & tablets
    if (activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      pinchStateRef.current = { initialDist: Math.max(10, dist), initialZoom: zoom };
      dragStateRef.current = null;
      return;
    }

    if (e.pointerType === "mouse" && e.button !== 0) return;

    if (section === "clothing" && isPaintingClothingMask && !spacePressed) {
      const pt = getNormalizedCanvasPoint(e.clientX, e.clientY);
      dragStateRef.current = {
        kind: "clothing_mask",
        startX: pt.x,
        startY: pt.y,
        lastPt: pt,
      };
      await beginClothingMaskStroke(pt);
      return;
    }

    if (
      section === "retouch" &&
      retouchSettings.selectiveMode &&
      isPaintingRetouchMask &&
      !spacePressed
    ) {
      const pt = getNormalizedCanvasPoint(e.clientX, e.clientY);
      dragStateRef.current = {
        kind: "retouch_mask",
        startX: pt.x,
        startY: pt.y,
        lastPt: pt,
      };
      await beginRetouchMaskStroke(pt);
      return;
    }

    if (section === "objects" && isPaintingObjectMask && !spacePressed) {
      const pt = getNormalizedCanvasPoint(e.clientX, e.clientY);
      dragStateRef.current = {
        kind: "object_mask",
        startX: pt.x,
        startY: pt.y,
        lastPt: pt,
      };
      await beginObjectMaskStroke(pt);
      return;
    }

    if (activeTool === "move" || spacePressed) {
      const activeLayer = layers.find((l) => l.id === activeLayerId);
      if (
        activeTool === "move" &&
        !spacePressed &&
        activeLayer?.type === "text" &&
        activeLayer.textStyle
      ) {
        dragStateRef.current = {
          kind: "text",
          startX: e.clientX,
          startY: e.clientY,
          layerId: activeLayer.id,
        };
        return;
      }
      if (
        activeTool === "move" &&
        !spacePressed &&
        (activeLayer?.type === "shape" || activeLayer?.type === "sticker")
      ) {
        dragStateRef.current = {
          kind: "graphic",
          startX: e.clientX,
          startY: e.clientY,
          layerId: activeLayer.id,
        };
        return;
      }
      dragStateRef.current = {
        kind: "pan",
        startX: e.clientX,
        startY: e.clientY,
        startPanX: pan.x,
        startPanY: pan.y,
      };
      return;
    }

    const pt = getNormalizedCanvasPoint(e.clientX, e.clientY);

    if (activeTool === "select") {
      setSelection({ shape: selectionShape, x: pt.x, y: pt.y, width: 0, height: 0 });
      dragStateRef.current = { kind: "select", startX: pt.x, startY: pt.y };
      return;
    }

    if (activeTool === "brush" || activeTool === "eraser" || activeTool === "mask") {
      let targetLayer = layers.find((l) => l.id === activeLayerId);
      let targetId = activeLayerId;

      if (activeTool === "mask") {
        if (!targetLayer) return;
        if (!targetLayer.maskDataUrl) {
          const freshMask = createBlankMaskDataUrl(width, height, true);
          setLayers((prev) =>
            prev.map((l) =>
              l.id === targetLayer!.id ? { ...l, maskDataUrl: freshMask, maskEnabled: true } : l
            )
          );
        }
      } else if (
        activeTool === "brush" &&
        (!targetLayer || targetLayer.type !== "paint" || targetLayer.locked)
      ) {
        const empty = document.createElement("canvas");
        empty.width = Math.min(1200, width);
        empty.height = Math.round((empty.width / width) * height);
        const newLayer: StudioLayer = {
          id: `layer_paint_${Date.now()}`,
          name: `Paint Layer ${layers.filter((l) => l.type === "paint").length + 1}`,
          type: "paint",
          visible: true,
          locked: false,
          opacity: 100,
          blendMode: "source-over",
          imageDataUrl: empty.toDataURL("image/png"),
          maskEnabled: false,
          createdAt: Date.now(),
        };
        setLayers((prev) => [...prev, newLayer]);
        setActiveLayerId(newLayer.id);
        targetId = newLayer.id;
        targetLayer = newLayer;
      }

      if (!targetLayer || targetLayer.locked) return;
      dragStateRef.current = {
        kind: "paint",
        startX: pt.x,
        startY: pt.y,
        layerId: targetId,
        lastPt: pt,
      };
      await beginPaintStroke(targetId, pt, activeTool === "mask");
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    // Pinch zoom update
    if (activePointersRef.current.size === 2 && pinchStateRef.current) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const scale = dist / pinchStateRef.current.initialDist;
      const nextZoom = Math.max(0.35, Math.min(4, pinchStateRef.current.initialZoom * scale));
      setZoom(Number(nextZoom.toFixed(2)));
      return;
    }

    const drag = dragStateRef.current;
    if (!drag) return;

    if (drag.kind === "pan") {
      setPan({
        x: (drag.startPanX ?? 0) + (e.clientX - drag.startX),
        y: (drag.startPanY ?? 0) + (e.clientY - drag.startY),
      });
      return;
    }

    if (drag.kind === "split" && mainCanvasRef.current) {
      const rect = mainCanvasRef.current.getBoundingClientRect();
      const pct = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100;
      setSplitPos(Math.max(0, Math.min(100, pct)));
      return;
    }

    const pt = getNormalizedCanvasPoint(e.clientX, e.clientY);

    if (drag.kind === "text" && drag.layerId) {
      setLayers((prev) =>
        prev.map((l) =>
          l.id === drag.layerId && l.textStyle
            ? { ...l, textStyle: { ...l.textStyle, x: pt.x, y: pt.y } }
            : l
        )
      );
      return;
    }

    if (drag.kind === "select") {
      const x = Math.min(drag.startX, pt.x);
      const y = Math.min(drag.startY, pt.y);
      const w = Math.abs(pt.x - drag.startX);
      const h = Math.abs(pt.y - drag.startY);
      setSelection({ shape: selectionShape, x, y, width: w, height: h });
      return;
    }

    if (
      drag.kind === "retouch_mask" &&
      drag.lastPt &&
      retouchMaskCanvasRef.current
    ) {
      const mCanvas = retouchMaskCanvasRef.current;
      const mCtx = mCanvas.getContext("2d");
      if (mCtx) {
        drawRetouchMaskSegment(mCtx, drag.lastPt, pt, mCanvas.width, mCanvas.height);
        drag.lastPt = pt;
        setRetouchMaskDataUrl(mCanvas.toDataURL("image/png"));
      }
      return;
    }

    if (drag.kind === "graphic" && drag.layerId) {
      setLayers((prev) =>
        prev.map((l) => {
          if (l.id !== drag.layerId) return l;
          if (l.shapeStyle) return { ...l, shapeStyle: { ...l.shapeStyle, x: pt.x, y: pt.y } };
          if (l.stickerStyle) return { ...l, stickerStyle: { ...l.stickerStyle, x: pt.x, y: pt.y } };
          return l;
        })
      );
      return;
    }

    if (
      drag.kind === "object_mask" &&
      drag.lastPt &&
      objectMaskCanvasRef.current
    ) {
      const mCanvas = objectMaskCanvasRef.current;
      const mCtx = mCanvas.getContext("2d");
      if (mCtx) {
        drawObjectMaskSegment(mCtx, drag.lastPt, pt, mCanvas.width, mCanvas.height);
        drag.lastPt = pt;
        setObjectMaskDataUrl(mCanvas.toDataURL("image/png"));
      }
      return;
    }

    if (
      drag.kind === "clothing_mask" &&
      drag.lastPt &&
      clothingMaskCanvasRef.current
    ) {
      const mCanvas = clothingMaskCanvasRef.current;
      const mCtx = mCanvas.getContext("2d");
      if (mCtx) {
        drawClothingMaskSegment(mCtx, drag.lastPt, pt, mCanvas.width, mCanvas.height);
        drag.lastPt = pt;
        const updatedMaskUrl = mCanvas.toDataURL("image/png");
        setClothingMask((prev) =>
          prev ? { ...prev, maskDataUrl: updatedMaskUrl } : prev
        );
      }
      return;
    }

    if (drag.kind === "paint" && drag.layerId && drag.lastPt && paintingCanvasRef.current) {
      const canvas = paintingCanvasRef.current;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        drawStrokeSegment(ctx, drag.lastPt, pt, canvas.width, canvas.height, activeTool === "mask");
        const updatedUrl = canvas.toDataURL("image/png");
        drag.lastPt = pt;
        setLayers((prev) =>
          prev.map((l) =>
            l.id === drag.layerId
              ? activeTool === "mask"
                ? { ...l, maskDataUrl: updatedUrl, maskEnabled: true }
                : { ...l, imageDataUrl: updatedUrl }
              : l
          )
        );
      }
      return;
    }

    if (drag.kind === "crop" && drag.startRect) {
      const dx = pt.x - drag.startX;
      const dy = pt.y - drag.startY;
      if (drag.mode === "resize-br") {
        const nw = Math.max(0.15, Math.min(1 - drag.startRect.x, drag.startRect.width + dx));
        let nh = Math.max(0.15, Math.min(1 - drag.startRect.y, drag.startRect.height + dy));
        if (cropAspect) {
          const canvasRatio = width / Math.max(1, height);
          nh = Math.max(0.12, Math.min(1 - drag.startRect.y, nw / (cropAspect / canvasRatio)));
        }
        setCropRect({ ...drag.startRect, width: nw, height: nh });
      } else {
        const nx = Math.max(0, Math.min(1 - drag.startRect.width, drag.startRect.x + dx));
        const ny = Math.max(0, Math.min(1 - drag.startRect.height, drag.startRect.y + dy));
        setCropRect({ ...drag.startRect, x: nx, y: ny });
      }
      return;
    }

    if (drag.kind === "face" && drag.faceId && drag.startRect) {
      const dx = pt.x - drag.startX;
      const dy = pt.y - drag.startY;
      setFaceRegions((prev) =>
        prev.map((r) => {
          if (r.id !== drag.faceId) return r;
          if (drag.mode === "resize-br") {
            return {
              ...r,
              width: Math.max(0.08, Math.min(1 - drag.startRect!.x, drag.startRect!.width + dx)),
              height: Math.max(0.08, Math.min(1 - drag.startRect!.y, drag.startRect!.height + dy)),
            };
          }
          return {
            ...r,
            x: Math.max(0, Math.min(1 - drag.startRect!.width, drag.startRect!.x + dx)),
            y: Math.max(0, Math.min(1 - drag.startRect!.height, drag.startRect!.y + dy)),
          };
        })
      );
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      pinchStateRef.current = null;
    }

    const drag = dragStateRef.current;
    dragStateRef.current = null;
    if (!drag) return;

    if (drag.kind === "retouch_mask") {
      const mCanvas = retouchMaskCanvasRef.current;
      retouchMaskCanvasRef.current = null;
      if (mCanvas) {
        setRetouchMaskDataUrl(mCanvas.toDataURL("image/png"));
      }
      return;
    }

    if (drag.kind === "clothing_mask") {
      const mCanvas = clothingMaskCanvasRef.current;
      clothingMaskCanvasRef.current = null;
      if (mCanvas) {
        const mCtx = mCanvas.getContext("2d");
        if (mCtx && identityProtectionEnabled) {
          mCtx.fillStyle = "#000000";
          for (const f of faceRegions.filter((r) => r.locked)) {
            const cx = (f.x + f.width / 2) * mCanvas.width;
            const cy = (f.y + f.height / 2) * mCanvas.height;
            const rx = Math.max(4, f.width * 0.56 * mCanvas.width);
            const ry = Math.max(4, f.height * 0.56 * mCanvas.height);
            mCtx.beginPath();
            mCtx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
            mCtx.fill();
          }
        }
        const finalMaskUrl = mCanvas.toDataURL("image/png");
        const coverage = computeMaskCoverage(mCanvas);
        setClothingMask((prev) =>
          prev ? { ...prev, maskDataUrl: finalMaskUrl, coveragePercent: coverage } : prev
        );
      }
      return;
    }

    if (drag.kind === "object_mask") {
      const mCanvas = objectMaskCanvasRef.current;
      objectMaskCanvasRef.current = null;
      if (mCanvas) {
        setObjectMaskDataUrl(mCanvas.toDataURL("image/png"));
      }
      return;
    }

    if (drag.kind === "paint") {
      paintingCanvasRef.current = null;
      pushSnapshot(
        undefined,
        activeTool === "mask"
          ? "Painted layer mask"
          : activeTool === "eraser"
            ? "Erased pixels on layer"
            : "Applied brush stroke",
        "paint"
      );
    } else if (drag.kind === "select") {
      setSelection((prev) => (prev && (prev.width < 0.02 || prev.height < 0.02) ? null : prev));
    } else if (drag.kind === "text") {
      pushSnapshot(undefined, "Moved text layer", "text");
    } else if (drag.kind === "graphic") {
      pushSnapshot(undefined, "Moved graphic layer", "layer");
    } else if (drag.kind === "face") {
      pushSnapshot(undefined, "Adjusted face protection region", "ai");
    }
  };

  const handleWheelZoom = (e: React.WheelEvent) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.14 : -0.14;
      setZoom((prev) => Math.max(0.35, Math.min(4, Number((prev + delta).toFixed(2)))));
    }
  };

  const basePreviewUrl = layers.find((l) => l.type === "image" && l.imageDataUrl)?.imageDataUrl;
  const isAISection =
    section === "background" ||
    section === "clothing" ||
    section === "retouch" ||
    section === "objects";
  const showContextualCanvasBar =
    activeTool === "brush" ||
    activeTool === "eraser" ||
    activeTool === "mask" ||
    activeTool === "select" ||
    activeTool === "face_protect";

  const cursorClass = spacePressed
    ? "cursor-grab"
    : (section === "clothing" && isPaintingClothingMask) ||
        (section === "retouch" && retouchSettings.selectiveMode && isPaintingRetouchMask) ||
        (section === "objects" && isPaintingObjectMask)
      ? "cursor-crosshair"
      : activeTool === "move"
        ? "cursor-grab"
        : activeTool === "brush" ||
            activeTool === "eraser" ||
            activeTool === "mask" ||
            activeTool === "select"
          ? "cursor-crosshair"
          : "cursor-default";

  // Reusable inspector content for both Right-Side Panel (tablet/desktop) and Mobile Sheet
  const renderSectionContent = () => {
    if (section === "background") {
      return (
        <BackgroundStudioPanel
          settings={bgSettings}
          hasCutout={Boolean(bgCutout)}
          cutoutCoveragePercent={bgCutout?.coveragePercent ?? null}
          isSegmenting={isSegmenting}
          identityProtectionEnabled={identityProtectionEnabled}
          faceRegions={faceRegions}
          aiConfigured={aiConfigured}
          aiProcessing={aiProcessing}
          aiPendingResultUrl={aiPendingResultUrl}
          aiError={aiError}
          onChangeSettings={setBgSettings}
          onRunLocalRemoval={() => void handleRunLocalBgRemoval()}
          onUploadCustomBackground={(file) => void handleUploadCustomBackground(file)}
          onClearCustomBackground={() =>
            setBgSettings((prev) => ({ ...prev, customImageUrl: null }))
          }
          onToggleIdentityProtection={(enabled) => {
            setIdentityProtectionEnabled(enabled);
            pushSnapshot(
              { identityProtectionEnabled: enabled },
              enabled
                ? "Enabled face identity protection"
                : "Disabled face identity protection",
              "ai"
            );
          }}
          onOpenFaceGuardTool={() => {
            setActiveTool("face_protect");
            setMobileSheetOpen(false);
          }}
          onApplyBackground={() => void handleApplyBackgroundEdit()}
          onCancelBackground={handleCancelBackgroundEdit}
          onExportDirect={(fmt) => void handleExportBackgroundDirect(fmt)}
          onRunAIGenerate={(tool, prompt, presetOption) =>
            void handleRunAITool(tool, prompt, presetOption)
          }
          onApplyAIResult={handleApplyAIResult}
          onDiscardAIResult={() => setAiPendingResultUrl(null)}
          onClearAIError={() => setAiError(null)}
        />
      );
    }

    if (section === "clothing") {
      return (
        <ClothingStudioPanel
          settings={clothingSettings}
          hasMask={Boolean(clothingMask)}
          maskCoveragePercent={clothingMask?.coveragePercent ?? null}
          isDetecting={isDetectingClothing}
          isPaintingClothingMask={isPaintingClothingMask}
          identityProtectionEnabled={identityProtectionEnabled}
          faceRegions={faceRegions}
          referenceImageUrl={clothingRefImageUrl}
          referenceImageName={clothingRefName}
          compareMode={compareMode}
          canUndo={clothingUndoStack.length > 0 || undoStack.length > 1}
          canRedo={clothingRedoStack.length > 0 || redoStack.length > 0}
          aiConfigured={aiConfigured}
          aiProcessing={aiProcessing}
          aiProgressStage={aiProgressStage}
          aiProgressPercent={aiProgressPercent}
          aiPendingResultUrl={aiPendingResultUrl}
          aiError={aiError}
          onChangeSettings={setClothingSettings}
          onCommitSettings={pushClothingSnapshot}
          onDetectGarment={(type) => void handleDetectGarment(type)}
          onTogglePaintMaskMode={setIsPaintingClothingMask}
          onClearMask={() => {
            pushClothingSnapshot();
            setClothingMask(null);
            setIsPaintingClothingMask(false);
          }}
          onToggleIdentityProtection={(enabled) => {
            setIdentityProtectionEnabled(enabled);
            pushSnapshot(
              { identityProtectionEnabled: enabled },
              enabled
                ? "Enabled face identity protection"
                : "Disabled face identity protection",
              "ai"
            );
          }}
          onOpenFaceGuardTool={() => {
            setIsPaintingClothingMask(false);
            setActiveTool("face_protect");
            setMobileSheetOpen(false);
          }}
          onUploadReferenceImage={(file) => void handleUploadClothingRef(file)}
          onClearReferenceImage={() => {
            setClothingRefImageUrl(null);
            setClothingRefName(null);
          }}
          onToggleCompare={() => setCompareMode((prev) => !prev)}
          onUndo={handleClothingUndo}
          onRedo={handleClothingRedo}
          onApply={() => void handleApplyClothingEdit()}
          onCancel={handleCancelClothingEdit}
          onExportDirect={(fmt) => void handleExportClothingDirect(fmt)}
          onRunAIReplace={(tool, prompt, presetOption, refUrl) =>
            void handleRunAITool(tool, prompt, presetOption, refUrl)
          }
          onClearAIError={() => setAiError(null)}
        />
      );
    }

    if (section === "retouch") {
      return (
        <RetouchStudioPanel
          settings={retouchSettings}
          hasBrushMask={Boolean(retouchMaskDataUrl)}
          isPaintingRetouchMask={isPaintingRetouchMask}
          identityProtectionEnabled={identityProtectionEnabled}
          faceRegions={faceRegions}
          compareMode={compareMode}
          canUndo={retouchUndoStack.length > 0 || undoStack.length > 1}
          canRedo={retouchRedoStack.length > 0 || redoStack.length > 0}
          aiConfigured={aiConfigured}
          aiProcessing={aiProcessing}
          aiProgressStage={aiProgressStage}
          aiProgressPercent={aiProgressPercent}
          aiPendingResultUrl={aiPendingResultUrl}
          aiError={aiError}
          onChangeSettings={setRetouchSettings}
          onCommitSettings={pushRetouchSnapshot}
          onTogglePaintMaskMode={setIsPaintingRetouchMask}
          onFillFaceMask={handleFillRetouchFaceMask}
          onClearMask={() => {
            pushRetouchSnapshot();
            setRetouchMaskDataUrl(null);
            setIsPaintingRetouchMask(false);
          }}
          onToggleIdentityProtection={(enabled) => {
            setIdentityProtectionEnabled(enabled);
            pushSnapshot(
              { identityProtectionEnabled: enabled },
              enabled
                ? "Enabled identity preservation"
                : "Disabled identity preservation",
              "ai"
            );
          }}
          onOpenFaceGuardTool={() => {
            setIsPaintingRetouchMask(false);
            setActiveTool("face_protect");
            setMobileSheetOpen(false);
          }}
          onToggleCompare={() => setCompareMode((prev) => !prev)}
          onUndo={handleRetouchUndo}
          onRedo={handleRetouchRedo}
          onApply={() => void handleApplyRetouchEdit()}
          onReset={handleResetRetouchEdit}
          onExportDirect={(fmt) => void handleExportRetouchDirect(fmt)}
          onRunAIRetouch={(tool, prompt, presetOption) =>
            void handleRunAITool(tool, prompt, presetOption)
          }
          onClearAIError={() => setAiError(null)}
        />
      );
    }

    if (section === "objects") {
      return (
        <ObjectStudioPanel
          hasObjectMask={Boolean(objectMaskDataUrl)}
          hasRectSelection={Boolean(selection)}
          isPaintingObjectMask={isPaintingObjectMask}
          objectBrushMode={objectBrushMode}
          objectBrushSize={objectBrushSize}
          showMaskOverlay={objectShowMaskOverlay}
          identityProtectionEnabled={identityProtectionEnabled}
          faceRegions={faceRegions}
          compareMode={compareMode}
          canUndo={undoStack.length > 1}
          canRedo={redoStack.length > 0}
          aiConfigured={aiConfigured}
          aiProcessing={aiProcessing}
          aiProgressStage={aiProgressStage}
          aiProgressPercent={aiProgressPercent}
          aiPendingResultUrl={aiPendingResultUrl}
          aiError={aiError}
          onChangeBrushMode={setObjectBrushMode}
          onChangeBrushSize={setObjectBrushSize}
          onToggleMaskOverlay={setObjectShowMaskOverlay}
          onTogglePaintMaskMode={setIsPaintingObjectMask}
          onOpenRectSelection={() => {
            setIsPaintingObjectMask(false);
            setActiveTool("select");
            setMobileSheetOpen(false);
          }}
          onClearMask={() => {
            setObjectMaskDataUrl(null);
            setIsPaintingObjectMask(false);
            setSelection(null);
          }}
          onToggleIdentityProtection={(enabled) => {
            setIdentityProtectionEnabled(enabled);
            pushSnapshot(
              { identityProtectionEnabled: enabled },
              enabled ? "Enabled face identity protection" : "Disabled face identity protection",
              "ai"
            );
          }}
          onOpenFaceGuardTool={() => {
            setIsPaintingObjectMask(false);
            setActiveTool("face_protect");
            setMobileSheetOpen(false);
          }}
          onToggleCompare={() => setCompareMode((prev) => !prev)}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onRunObjectAI={(tool, prompt, presetOption) =>
            void handleRunAITool(tool, prompt, presetOption)
          }
          onCancelAIRequest={handleCancelAIRequest}
          onApply={handleApplyAIResult}
          onCancel={() => {
            setAiPendingResultUrl(null);
            setObjectMaskDataUrl(null);
            setIsPaintingObjectMask(false);
          }}
          onClearAIError={() => setAiError(null)}
        />
      );
    }

    if (section === "generate") {
      return (
        <GenerateStudioPanel
          aiConfigured={aiConfigured}
          aiProcessing={aiProcessing}
          aiProgressStage={aiProgressStage}
          aiProgressPercent={aiProgressPercent}
          aiPendingResultUrl={aiPendingResultUrl}
          aiError={aiError}
          referenceImageUrl={genRefImageUrl}
          referenceImageName={genRefName}
          generationHistory={generationHistory}
          onUploadReferenceImage={(file) => void handleUploadGenRef(file)}
          onClearReferenceImage={() => {
            setGenRefImageUrl(null);
            setGenRefName(null);
          }}
          onRunGeneration={(tool, prompt, presetOption, refUrl, textOnly) =>
            void handleRunAITool(tool, prompt, presetOption, refUrl, textOnly)
          }
          onCancelAIRequest={handleCancelAIRequest}
          onSelectHistoryItem={(item) => {
            setAiPendingResultUrl(item.imageDataUrl);
            setAiPendingToolLabel("Generated");
            showToast("Loaded generation preview");
          }}
          onClearHistory={() => {
            setGenerationHistory([]);
            try {
              localStorage.removeItem(GEN_HISTORY_KEY);
            } catch {
              // ignore
            }
          }}
          onApplyToCanvas={handleApplyAIResult}
          onDiscardResult={() => setAiPendingResultUrl(null)}
          onClearAIError={() => setAiError(null)}
        />
      );
    }

    if (isAISection && section in AI_SECTION_META) {
      const meta = AI_SECTION_META[section as keyof typeof AI_SECTION_META];
      return (
        <AIToolsPanel
          categoryFilter={meta.category}
          sectionTitle={meta.title}
          identityProtectionEnabled={identityProtectionEnabled}
          faceRegions={faceRegions}
          aiConfigured={aiConfigured}
          hasSelection={Boolean(selection)}
          isProcessing={aiProcessing}
          pendingResultUrl={aiPendingResultUrl}
          errorMessage={aiError}
          onToggleIdentityProtection={(enabled) => {
            setIdentityProtectionEnabled(enabled);
            pushSnapshot(
              { identityProtectionEnabled: enabled },
              enabled ? "Enabled face identity protection" : "Disabled face identity protection",
              "ai"
            );
          }}
          onOpenFaceGuardTool={() => {
            setActiveTool("face_protect");
            setMobileSheetOpen(false);
          }}
          onOpenSelectTool={() => {
            setActiveTool("select");
            setMobileSheetOpen(false);
          }}
          onRunTool={(tool, prompt, presetOption) =>
            void handleRunAITool(tool, prompt, presetOption)
          }
          onApplyPendingResult={handleApplyAIResult}
          onDiscardPendingResult={() => setAiPendingResultUrl(null)}
          onClearError={() => setAiError(null)}
        />
      );
    }

    if (section === "adjustments") {
      return (
        <AdjustPanel
          adjustments={adjustments}
          onChange={setAdjustments}
          onCommit={(label) => pushSnapshot(undefined, label, "adjustment")}
          onCancel={() => {
            if (adjustBeforeEdit) {
              setAdjustments({ ...adjustBeforeEdit });
            }
            setAdjustBeforeEdit(null);
            showToast("Reverted adjustments");
          }}
          onApply={() => {
            setAdjustBeforeEdit({ ...adjustments });
            pushSnapshot({ adjustments }, "Applied color & tone adjustments", "adjustment");
            showToast("Applied adjustments");
          }}
        />
      );
    }

    if (section === "filters") {
      return (
        <FiltersPanel
          previewImageUrl={basePreviewUrl}
          activeFilterId={activeFilterId}
          filterStrength={filterStrength}
          currentAdjustments={adjustments}
          customPresets={customPresets}
          onSelectFilter={(id) => {
            setActiveFilterId(id);
            pushSnapshot({ activeFilterId: id }, `Applied filter: ${id}`, "filter");
          }}
          onChangeStrength={setFilterStrength}
          onCommitStrength={() => pushSnapshot(undefined, "Adjusted filter strength", "filter")}
          onSaveCustomPreset={handleSaveCustomPreset}
          onDeleteCustomPreset={handleDeleteCustomPreset}
        />
      );
    }

    if (section === "text") {
      return (
        <GraphicsStudioPanel
          activeLayer={layers.find((l) => l.id === activeLayerId)}
          onAddTextLayer={handleAddTextLayer}
          onAddShapeLayer={handleAddShapeLayer}
          onAddStickerLayer={handleAddStickerLayer}
          onUpdateLayer={handleUpdateLayer}
        />
      );
    }

    if (section === "crop") {
      return (
        <CropTransformPanel
          width={width}
          height={height}
          cropAspect={cropAspect}
          transform={transform}
          onSelectRatio={handleSelectCropRatio}
          onApplyCrop={() => void handleApplyCrop()}
          onCancelCrop={() => {
            setActiveTool("move");
            setSection("adjustments");
          }}
          onRotateLeft={() => {
            const next = { ...transform, rotation: (transform.rotation + 270) % 360 };
            setTransform(next);
            pushSnapshot({ transform: next }, "Rotated 90° left", "transform");
          }}
          onRotateRight={() => {
            const next = { ...transform, rotation: (transform.rotation + 90) % 360 };
            setTransform(next);
            pushSnapshot({ transform: next }, "Rotated 90° right", "transform");
          }}
          onFlipH={() => {
            const next = { ...transform, flipH: !transform.flipH };
            setTransform(next);
            pushSnapshot({ transform: next }, "Flipped horizontally", "transform");
          }}
          onFlipV={() => {
            const next = { ...transform, flipV: !transform.flipV };
            setTransform(next);
            pushSnapshot({ transform: next }, "Flipped vertically", "transform");
          }}
          onStraightenChange={(val) => setTransform({ ...transform, straighten: val })}
          onStraightenCommit={() =>
            pushSnapshot(undefined, `Straightened ${transform.straighten}°`, "transform")
          }
          onResetTransform={() => {
            const next = { rotation: 0, straighten: 0, flipH: false, flipV: false };
            setTransform(next);
            pushSnapshot({ transform: next }, "Reset geometry transform", "transform");
          }}
        />
      );
    }

    return (
      <LayersPanel
        layers={layers}
        activeLayerId={activeLayerId}
        onSelectLayer={setActiveLayerId}
        onAddPaintLayer={handleAddPaintLayer}
        onAddTextLayer={handleAddTextLayer}
        onImportImageLayer={() => importLayerInputRef.current?.click()}
        onUpdateLayer={handleUpdateLayer}
        onMoveLayer={handleMoveLayer}
        onDuplicateLayer={handleDuplicateLayer}
        onDeleteLayer={handleDeleteLayer}
        onAddMask={handleAddMask}
        onInvertMask={(id) => void handleInvertMask(id)}
        onSelectMaskPaintTool={(id) => {
          setActiveLayerId(id);
          setActiveTool("mask");
          setMobileSheetOpen(false);
        }}
        onMergeVisible={() => void handleMergeVisibleLayers()}
      />
    );
  };

  // Secondary canvas tools strip inside right panel & mobile drawer header
  const renderQuickCanvasTools = () => (
    <div className="flex items-center gap-1 border-b border-[#242834] px-2.5 py-2">
      {(
        [
          {
            id: "layers",
            label: "Layers",
            icon: Layers,
            active: section === "layers",
            onClick: () => setSection("layers"),
          },
          {
            id: "brush",
            label: "Brush",
            icon: Brush,
            active: activeTool === "brush",
            onClick: () => {
              setActiveTool(activeTool === "brush" ? "move" : "brush");
              setMobileSheetOpen(false);
            },
          },
          {
            id: "eraser",
            label: "Erase",
            icon: Eraser,
            active: activeTool === "eraser",
            onClick: () => {
              setActiveTool(activeTool === "eraser" ? "move" : "eraser");
              setMobileSheetOpen(false);
            },
          },
          {
            id: "mask",
            label: "Mask",
            icon: PaintBucket,
            active: activeTool === "mask",
            onClick: () => {
              setActiveTool(activeTool === "mask" ? "move" : "mask");
              setMobileSheetOpen(false);
            },
          },
          {
            id: "text",
            label: "Text",
            icon: Type,
            active: false,
            onClick: () => handleAddTextLayer(),
          },
          {
            id: "face",
            label: "Face",
            icon: ScanFace,
            active: activeTool === "face_protect",
            onClick: () => {
              setActiveTool(activeTool === "face_protect" ? "move" : "face_protect");
              setMobileSheetOpen(false);
            },
          },
        ] as const
      ).map((tool) => {
        const Icon = tool.icon;
        return (
          <button
            key={tool.id}
            type="button"
            title={tool.label}
            aria-label={tool.label}
            onClick={tool.onClick}
            className={`flex flex-1 flex-col items-center justify-center gap-0.5 rounded-md py-1.5 text-[10px] font-medium transition-colors ${
              tool.active
                ? "bg-[#2F80ED]/18 text-[#60A5FA]"
                : "text-[#9AA1B0] hover:bg-[#1E222D] hover:text-white"
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            <span className="truncate">{tool.label}</span>
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden bg-[#0A0B0E] text-[#F1F3F6]">
      <input
        ref={importLayerInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleImportImageLayerFile(f);
          e.target.value = "";
        }}
      />

      {/* Top Studio Header Bar (optimized for Android phones, tablets & desktop) */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-[#242834] bg-[#12141A] px-2.5 sm:px-4">
        {/* Left: Back + Project Title */}
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to Dashboard"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[#9AA1B0] hover:bg-[#20242E] hover:text-white transition-colors"
          >
            <ArrowLeft className="h-[18px] w-[18px]" />
          </button>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => void handleManualSave()}
            aria-label="Project Name"
            className="hidden w-40 truncate rounded px-1.5 py-1 text-sm font-medium text-[#F1F3F6] bg-transparent hover:bg-[#1C2029] focus:bg-[#0A0B0E] focus:outline-none sm:block lg:w-56"
          />
        </div>

        {/* Center: Undo / Redo / Before-After Compare (always accessible!) */}
        <div className="flex items-center gap-0.5 sm:gap-1">
          <button
            type="button"
            disabled={undoStack.length <= 1}
            onClick={handleUndo}
            title="Undo (Ctrl+Z)"
            aria-label="Undo"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-[#9AA1B0] hover:bg-[#20242E] hover:text-white disabled:opacity-30 transition-colors"
          >
            <Undo2 className="h-[18px] w-[18px]" />
          </button>
          <button
            type="button"
            disabled={redoStack.length === 0}
            onClick={handleRedo}
            title="Redo (Ctrl+Shift+Z)"
            aria-label="Redo"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-[#9AA1B0] hover:bg-[#20242E] hover:text-white disabled:opacity-30 transition-colors"
          >
            <Redo2 className="h-[18px] w-[18px]" />
          </button>
          <div className="mx-1 hidden h-5 w-px bg-[#242834] sm:block" />
          <button
            type="button"
            onClick={() => setCompareMode((v) => !v)}
            title="Toggle split Before / After comparison"
            aria-label="Compare before and after"
            className={`inline-flex h-10 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
              compareMode
                ? "bg-[#2F80ED]/18 text-[#60A5FA]"
                : "text-[#9AA1B0] hover:bg-[#20242E] hover:text-white"
            }`}
          >
            <Columns2 className="h-[17px] w-[17px]" />
            <span className="hidden md:inline">Compare</span>
          </button>
          <button
            type="button"
            title="Hold to view original"
            aria-label="Hold to view original"
            onPointerDown={() => setHoldOriginal(true)}
            onPointerUp={() => setHoldOriginal(false)}
            onPointerLeave={() => setHoldOriginal(false)}
            onPointerCancel={() => setHoldOriginal(false)}
            className={`hidden h-10 w-10 items-center justify-center rounded-lg transition-colors sm:flex ${
              holdOriginal
                ? "bg-[#F1F3F6] text-[#0A0B0E]"
                : "text-[#9AA1B0] hover:bg-[#20242E] hover:text-white"
            }`}
          >
            <Eye className="h-[17px] w-[17px]" />
          </button>
        </div>

        {/* Right: Versions, Save Project & Export Image */}
        <div className="relative flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            title="Project Versions & Save As"
            aria-label="Project Versions & Save As"
            onClick={() => setVersionsOpen((v) => !v)}
            className="hidden h-10 w-10 items-center justify-center rounded-lg border border-[#242834] bg-[#181B22] text-[#9AA1B0] hover:bg-[#20242E] hover:text-white transition-colors md:flex"
          >
            <History className="h-4 w-4" />
          </button>
          {versionsOpen && (
            <div className="absolute right-0 top-12 z-50 w-64 rounded-xl border border-[#242834] bg-[#12141A] p-3 shadow-2xl">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-[#F1F3F6]">Versions &amp; Copies</span>
                <button
                  type="button"
                  onClick={() => setVersionsOpen(false)}
                  className="rounded p-0.5 text-[#697182] hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="mb-3 grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleSaveVersion()}
                  className="inline-flex items-center justify-center gap-1 rounded-md bg-[#2F80ED]/20 px-2 py-1.5 text-[11px] font-medium text-[#60A5FA] hover:bg-[#2F80ED]/30 transition-colors"
                >
                  <Save className="h-3 w-3" />
                  <span>Save Version</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleSaveAsCopy()}
                  className="inline-flex items-center justify-center gap-1 rounded-md bg-[#20242E] px-2 py-1.5 text-[11px] font-medium text-[#F1F3F6] hover:bg-[#2A303E] transition-colors"
                >
                  <Copy className="h-3 w-3" />
                  <span>Save As Copy</span>
                </button>
              </div>
              {versions.length === 0 ? (
                <p className="text-[11px] text-[#697182]">
                  No saved checkpoints yet. Save a version before trying major edits.
                </p>
              ) : (
                <div className="studio-scroll max-h-44 space-y-1 overflow-y-auto">
                  {versions.map((v) => (
                    <div
                      key={v.id}
                      className="flex items-center justify-between rounded-md border border-[#242834] bg-[#181B22] px-2.5 py-1.5"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-[11px] font-medium text-[#F1F3F6]">
                          {v.label}
                        </div>
                        <div className="text-[10px] text-[#697182]">
                          {new Date(v.timestamp).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRestoreVersion(v)}
                        className="rounded bg-[#20242E] px-2 py-1 text-[10px] font-medium text-[#60A5FA] hover:bg-[#2F80ED]/20"
                      >
                        Restore
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleManualSave()}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#323848] bg-[#181B22] px-3 text-xs font-medium text-[#F1F3F6] hover:bg-[#20242E] transition-colors whitespace-nowrap"
          >
            <Save className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden sm:inline">{saving ? "Saving..." : "Save Project"}</span>
          </button>
          <button
            type="button"
            onClick={() => setExportOpen(true)}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#2F80ED] px-3 text-xs font-semibold text-white hover:bg-[#3D8EF5] transition-colors whitespace-nowrap sm:px-3.5"
          >
            <Download className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden sm:inline">Export Image</span>
            <span className="sm:hidden">Export</span>
          </button>
        </div>
      </header>

      {/* Main Content: Large Central Canvas + Right-Side Editing Panel (tablets & desktop) */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          {/* Minimal Contextual Bar (only appears when drawing/selecting/guarding faces) */}
          {showContextualCanvasBar && (
            <div className="flex min-h-11 shrink-0 flex-wrap items-center gap-2.5 border-b border-[#1D202A] bg-[#0F1117] px-3 py-1.5 text-xs">
              {(activeTool === "brush" || activeTool === "eraser" || activeTool === "mask") && (
                <>
                  <div className="flex items-center gap-2">
                    <span className="text-[#9AA1B0]">Size</span>
                    <input
                      type="range"
                      min={4}
                      max={120}
                      value={brush.size}
                      onChange={(e) => setBrush({ ...brush, size: Number(e.target.value) })}
                      className="studio-slider w-20 sm:w-24"
                    />
                    <span className="font-mono-tabular w-6 text-[#F1F3F6]">{brush.size}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[#9AA1B0]">Opacity</span>
                    <input
                      type="range"
                      min={10}
                      max={100}
                      value={brush.opacity}
                      onChange={(e) => setBrush({ ...brush, opacity: Number(e.target.value) })}
                      className="studio-slider w-16 sm:w-20"
                    />
                  </div>
                  {activeTool === "brush" && (
                    <div className="flex items-center gap-1.5">
                      {BRUSH_SWATCHES.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          aria-label={`Color ${hex}`}
                          onClick={() => setBrush({ ...brush, color: hex })}
                          className={`h-5 w-5 rounded-full border ${
                            brush.color === hex
                              ? "border-[#2F80ED] ring-1 ring-[#2F80ED]"
                              : "border-white/25"
                          }`}
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  )}
                  {activeTool === "mask" && (
                    <div className="flex items-center gap-1.5">
                      <div className="flex rounded-md border border-[#242834] bg-[#181B22] p-0.5">
                        {(["hide", "reveal"] as const).map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setBrush({ ...brush, maskMode: m })}
                            className={`rounded px-2 py-0.5 text-[11px] font-medium capitalize ${
                              brush.maskMode === m ? "bg-[#2F80ED] text-white" : "text-[#9AA1B0]"
                            }`}
                          >
                            {m}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setBrush({ ...brush, showMaskOverlay: !brush.showMaskOverlay })
                        }
                        className={`rounded-md border px-2 py-0.5 text-[11px] ${
                          brush.showMaskOverlay
                            ? "border-[#E5484D]/60 bg-[#E5484D]/15 text-[#FCA5A5]"
                            : "border-[#242834] text-[#9AA1B0]"
                        }`}
                      >
                        Overlay
                      </button>
                    </div>
                  )}
                </>
              )}

              {activeTool === "select" && (
                <>
                  <div className="flex rounded-md border border-[#242834] bg-[#181B22] p-0.5">
                    {(["rect", "ellipse"] as const).map((shape) => (
                      <button
                        key={shape}
                        type="button"
                        onClick={() => setSelectionShape(shape)}
                        className={`rounded px-2.5 py-0.5 text-[11px] capitalize ${
                          selectionShape === shape ? "bg-[#2F80ED] text-white" : "text-[#9AA1B0]"
                        }`}
                      >
                        {shape === "rect" ? "Rect" : "Ellipse"}
                      </button>
                    ))}
                  </div>
                  {selection && (
                    <button
                      type="button"
                      onClick={() => setSelection(null)}
                      className="rounded-md border border-[#323848] px-2 py-0.5 text-[11px] text-[#9AA1B0] hover:text-white"
                    >
                      Clear
                    </button>
                  )}
                  <span className="text-[11px] text-[#697182]">Drag on canvas to select region</span>
                </>
              )}

              {activeTool === "face_protect" && (
                <>
                  <button
                    type="button"
                    onClick={() => void handleAutoDetectFaces()}
                    className="inline-flex items-center gap-1 rounded-md bg-[#2F80ED] px-2.5 py-1 text-[11px] font-medium text-white"
                  >
                    <ScanFace className="h-3.5 w-3.5" />
                    <span>Auto-Detect</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleAddManualFaceRegion}
                    className="inline-flex items-center gap-1 rounded-md border border-[#323848] bg-[#181B22] px-2.5 py-1 text-[11px] text-[#F1F3F6]"
                  >
                    <Plus className="h-3 w-3" />
                    <span>Add Box</span>
                  </button>
                  {selectedFaceId && (
                    <button
                      type="button"
                      onClick={() => {
                        const next = faceRegions.filter((r) => r.id !== selectedFaceId);
                        setFaceRegions(next);
                        setSelectedFaceId(next[0]?.id || null);
                        pushSnapshot({ faceRegions: next }, "Removed face protection region", "ai");
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-[#323848] px-2 py-1 text-[11px] text-[#E5484D]"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                  <span className="truncate text-[11px] text-[#9AA1B0]">
                    {faceDetectNotice || `${faceRegions.filter((r) => r.locked).length} locked`}
                  </span>
                </>
              )}

              <button
                type="button"
                onClick={() => setActiveTool("move")}
                className="ml-auto rounded-md border border-[#323848] bg-[#181B22] px-2.5 py-1 text-[11px] font-medium text-[#F1F3F6] hover:bg-[#20242E]"
              >
                Done
              </button>
            </div>
          )}

          {/* Central Image Canvas Stage */}
          <div
            onWheel={handleWheelZoom}
            onPointerDown={handleCanvasPointerDown}
            onPointerMove={handleCanvasPointerMove}
            onPointerUp={handleCanvasPointerUp}
            onPointerCancel={handleCanvasPointerUp}
            onPointerLeave={handleCanvasPointerUp}
            className={`relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-[#0A0B0E] p-3 sm:p-6 select-none touch-none ${cursorClass}`}
          >
            <div
              className="relative shadow-[0_24px_70px_rgba(0,0,0,0.72)]"
              style={{
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                transformOrigin: "center center",
              }}
            >
              <div className="studio-checkerboard relative overflow-hidden border border-[#242834]">
                <canvas
                  ref={mainCanvasRef}
                  className={`block object-contain ${
                    showContextualCanvasBar
                      ? "max-h-[calc(100dvh-215px)]"
                      : "max-h-[calc(100dvh-165px)]"
                  } max-w-[calc(100vw-24px)] md:max-w-[calc(100vw-348px)] lg:max-w-[calc(100vw-396px)]`}
                  style={{ width: "auto", height: "auto" }}
                />

                {/* Object Mask Overlay Preview */}
                {section === "objects" &&
                  objectShowMaskOverlay &&
                  objectMaskDataUrl &&
                  !holdOriginal &&
                  !aiPendingResultUrl && (
                    <img
                      src={objectMaskDataUrl}
                      alt="Object selection mask"
                      className="pointer-events-none absolute inset-0 h-full w-full opacity-45 mix-blend-screen"
                      style={{ filter: "sepia(1) hue-rotate(-50deg) saturate(6)" }}
                    />
                  )}

                {holdOriginal && (
                  <span className="pointer-events-none absolute left-3 top-3 rounded bg-black/80 px-2.5 py-1 text-[11px] font-medium text-white">
                    Original
                  </span>
                )}

                {/* Split Before / After Compare Layer */}
                {compareMode && !holdOriginal && (
                  <>
                    <div
                      className="pointer-events-none absolute inset-0 overflow-hidden"
                      style={{ clipPath: `inset(0 ${100 - splitPos}% 0 0)` }}
                    >
                      <canvas ref={beforeCanvasRef} className="block h-full w-full" />
                      <span className="absolute left-3 top-3 rounded bg-black/75 px-2 py-0.5 text-[10px] font-medium text-white">
                        Before
                      </span>
                    </div>
                    <span className="pointer-events-none absolute right-3 top-3 rounded bg-black/75 px-2 py-0.5 text-[10px] font-medium text-white">
                      After
                    </span>
                    <div
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        dragStateRef.current = { kind: "split", startX: e.clientX, startY: e.clientY };
                      }}
                      className="absolute inset-y-0 z-20 w-0.5 cursor-ew-resize bg-white"
                      style={{ left: `${splitPos}%` }}
                    >
                      <div className="absolute left-1/2 top-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/80 bg-[#0A0B0E]/90 text-white shadow-lg">
                        <Columns2 className="h-4 w-4" />
                      </div>
                    </div>
                  </>
                )}

                {/* Selection Marquee Overlay */}
                {selection && selection.width > 0.01 && (
                  <div
                    className={`pointer-events-none absolute border-2 border-dashed border-[#60A5FA] bg-[#2F80ED]/10 ${
                      selection.shape === "ellipse" ? "rounded-full" : ""
                    }`}
                    style={{
                      left: `${selection.x * 100}%`,
                      top: `${selection.y * 100}%`,
                      width: `${selection.width * 100}%`,
                      height: `${selection.height * 100}%`,
                    }}
                  />
                )}

                {/* Interactive Crop Overlay */}
                {activeTool === "crop" && (
                  <div className="absolute inset-0 z-20">
                    <div
                      className="absolute cursor-move border-2 border-white shadow-[0_0_0_9999px_rgba(0,0,0,0.62)]"
                      style={{
                        left: `${cropRect.x * 100}%`,
                        top: `${cropRect.y * 100}%`,
                        width: `${cropRect.width * 100}%`,
                        height: `${cropRect.height * 100}%`,
                      }}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        const pt = getNormalizedCanvasPoint(e.clientX, e.clientY);
                        dragStateRef.current = {
                          kind: "crop",
                          startX: pt.x,
                          startY: pt.y,
                          startRect: { ...cropRect },
                          mode: "move",
                        };
                      }}
                    >
                      <div className="pointer-events-none grid h-full w-full grid-cols-3 grid-rows-3">
                        {Array.from({ length: 9 }).map((_, idx) => (
                          <div key={idx} className="border border-white/25" />
                        ))}
                      </div>
                      <button
                        type="button"
                        aria-label="Resize crop area"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          const pt = getNormalizedCanvasPoint(e.clientX, e.clientY);
                          dragStateRef.current = {
                            kind: "crop",
                            startX: pt.x,
                            startY: pt.y,
                            startRect: { ...cropRect },
                            mode: "resize-br",
                          };
                        }}
                        className="absolute -bottom-2.5 -right-2.5 h-5 w-5 cursor-nwse-resize rounded-full border-2 border-[#0A0B0E] bg-white shadow"
                      />
                    </div>
                  </div>
                )}

                {/* Face Protection Region Boxes */}
                {(activeTool === "face_protect" || (isAISection && identityProtectionEnabled)) &&
                  faceRegions.map((face) => {
                    const selected = face.id === selectedFaceId;
                    const interactive = activeTool === "face_protect";
                    return (
                      <div
                        key={face.id}
                        onPointerDown={(e) => {
                          if (!interactive) return;
                          e.stopPropagation();
                          setSelectedFaceId(face.id);
                          const pt = getNormalizedCanvasPoint(e.clientX, e.clientY);
                          dragStateRef.current = {
                            kind: "face",
                            faceId: face.id,
                            startX: pt.x,
                            startY: pt.y,
                            startRect: {
                              x: face.x,
                              y: face.y,
                              width: face.width,
                              height: face.height,
                            },
                            mode: "move",
                          };
                        }}
                        className={`absolute rounded-full border ${
                          interactive ? "cursor-move" : "pointer-events-none"
                        } ${
                          selected
                            ? "border-[#38BDF8] bg-[#38BDF8]/12"
                            : "border-[#38BDF8]/65 bg-[#38BDF8]/6"
                        }`}
                        style={{
                          left: `${face.x * 100}%`,
                          top: `${face.y * 100}%`,
                          width: `${face.width * 100}%`,
                          height: `${face.height * 100}%`,
                        }}
                      >
                        <span className="absolute -top-5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded border border-[#38BDF8]/40 bg-[#0A0B0E]/90 px-1.5 py-0.5 text-[10px] font-medium text-[#38BDF8]">
                          {face.label} {face.locked ? "Locked" : "Open"}
                        </span>
                        {interactive && (
                          <button
                            type="button"
                            aria-label={`Resize ${face.label}`}
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              setSelectedFaceId(face.id);
                              const pt = getNormalizedCanvasPoint(e.clientX, e.clientY);
                              dragStateRef.current = {
                                kind: "face",
                                faceId: face.id,
                                startX: pt.x,
                                startY: pt.y,
                                startRect: {
                                  x: face.x,
                                  y: face.y,
                                  width: face.width,
                                  height: face.height,
                                },
                                mode: "resize-br",
                              };
                            }}
                            className="absolute -bottom-2 -right-2 h-4 w-4 cursor-nwse-resize rounded-full border border-[#0A0B0E] bg-[#38BDF8]"
                          />
                        )}
                      </div>
                    );
                  })}
              </div>
            </div>

            {/* Floating Zoom Controls (bottom-left of canvas) */}
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="absolute bottom-3 left-3 flex items-center gap-0.5 rounded-lg border border-[#242834] bg-[#12141A]/95 p-1 shadow-xl backdrop-blur"
            >
              <button
                type="button"
                aria-label="Zoom out"
                onClick={() => setZoom((z) => Math.max(0.35, Number((z - 0.15).toFixed(2))))}
                className="flex h-8 w-8 items-center justify-center rounded-md text-[#9AA1B0] hover:bg-[#20242E] hover:text-white transition-colors"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title="Fit canvas to screen"
                onClick={handleFitView}
                className="font-mono-tabular h-8 min-w-[48px] rounded-md px-1.5 text-[11px] font-medium text-[#F1F3F6] hover:bg-[#20242E] transition-colors"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                aria-label="Zoom in"
                onClick={() => setZoom((z) => Math.min(4, Number((z + 0.15).toFixed(2))))}
                className="flex h-8 w-8 items-center justify-center rounded-md text-[#9AA1B0] hover:bg-[#20242E] hover:text-white transition-colors"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title="Reset zoom and pan"
                aria-label="Fit to screen"
                onClick={handleFitView}
                className="flex h-8 w-8 items-center justify-center rounded-md text-[#9AA1B0] hover:bg-[#20242E] hover:text-white transition-colors"
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Canvas Dimension Readout on Tablets/Desktop */}
            <div className="pointer-events-none absolute bottom-3 right-3 hidden rounded-md border border-[#242834] bg-[#12141A]/90 px-2.5 py-1.5 font-mono-tabular text-[11px] text-[#9AA1B0] sm:block">
              {width} × {height} px
            </div>

            {toast && (
              <div className="pointer-events-none fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-lg border border-[#323848] bg-[#181B22] px-4 py-2 text-xs font-medium text-[#F1F3F6] shadow-2xl">
                {toast}
              </div>
            )}
          </div>
        </div>

        {/* Right-Side Editing Panel (Tablets md+ & Desktop lg+) */}
        <aside className="hidden shrink-0 flex-col border-l border-[#242834] bg-[#12141A] md:flex md:w-[300px] lg:w-[340px]">
          {renderQuickCanvasTools()}
          <div
            className={
              section === "clothing" ||
              section === "retouch" ||
              section === "objects" ||
              section === "generate" ||
              section === "adjustments"
                ? "min-h-0 flex-1 overflow-hidden"
                : "studio-scroll flex-1 overflow-y-auto"
            }
          >
            {renderSectionContent()}
          </div>
        </aside>
      </div>

      {/* Mobile Slide-Up Bottom Sheet (< md) */}
      {mobileSheetOpen && (
        <div
          className="fixed inset-x-0 bottom-[64px] z-40 flex max-h-[54dvh] flex-col rounded-t-2xl border-t border-[#2A2F3D] bg-[#12141A] shadow-[0_-16px_48px_rgba(0,0,0,0.65)] md:hidden"
          role="region"
          aria-label="Editing controls"
        >
          <div className="flex items-center justify-between border-b border-[#1E222D] px-4 py-2">
            <span className="text-xs font-semibold capitalize text-[#F1F3F6]">
              {section === "adjustments"
                ? "Adjustments"
                : section === "crop"
                  ? "Crop & Transform"
                  : section}
            </span>
            <button
              type="button"
              aria-label="Close panel"
              onClick={() => setMobileSheetOpen(false)}
              className="flex h-8 w-8 items-center justify-center rounded-md text-[#9AA1B0] hover:bg-[#20242E] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {renderQuickCanvasTools()}
          <div
            className={
              section === "clothing" ||
              section === "retouch" ||
              section === "objects" ||
              section === "generate" ||
              section === "adjustments"
                ? "min-h-0 flex-1 overflow-hidden"
                : "studio-scroll flex-1 overflow-y-auto"
            }
          >
            {renderSectionContent()}
          </div>
        </div>
      )}

      {/* Professional Bottom Toolbar (All screen sizes: Android phones, tablets & desktop) */}
      <nav
        aria-label="Studio editing tools"
        className="studio-scroll flex h-[64px] shrink-0 items-center justify-start gap-1 overflow-x-auto border-t border-[#242834] bg-[#12141A] px-2 sm:justify-center sm:gap-2"
      >
        {BOTTOM_TOOLBAR_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectSection(item.id, true)}
              className={`flex min-h-[48px] min-w-[68px] shrink-0 flex-col items-center justify-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap transition-colors sm:min-w-[80px] sm:px-3 ${
                active
                  ? "bg-[#2F80ED]/16 text-[#60A5FA]"
                  : "text-[#9AA1B0] hover:bg-[#1E222D] hover:text-[#F1F3F6]"
              }`}
            >
              <Icon className="h-[18px] w-[18px]" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Export Image Modal */}
      <ExportModal
        isOpen={exportOpen}
        onClose={() => setExportOpen(false)}
        project={currentProjectState()}
        defaultFormat={settings.defaultExportFormat}
        defaultQuality={settings.defaultExportQuality}
        customPresets={customPresets}
        onExported={(msg) => showToast(msg)}
      />
    </div>
  );
}
