import { useCallback, useEffect, useState } from "react";
import { Download, Loader2, Share2, X } from "lucide-react";
import type { FilterPreset, StudioProject } from "../types/studio";
import { renderComposition } from "../utils/imageEngine";
import {
  isNativePlatform,
  saveImageToNativeDevice,
  shareImageNatively,
} from "../utils/nativeMedia";

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  project: StudioProject;
  defaultFormat: "image/png" | "image/jpeg" | "image/webp";
  defaultQuality: number;
  customPresets?: FilterPreset[];
  onExported: (message: string) => void;
}

const FORMAT_OPTIONS: Array<{
  value: "image/jpeg" | "image/png" | "image/webp";
  label: string;
  ext: string;
}> = [
  { value: "image/jpeg", label: "JPEG", ext: "jpg" },
  { value: "image/png", label: "PNG", ext: "png" },
  { value: "image/webp", label: "WebP", ext: "webp" },
];

const SCALE_OPTIONS = [
  { value: 0.5, label: "0.5×" },
  { value: 1, label: "1×" },
  { value: 1.5, label: "1.5×" },
  { value: 2, label: "2×" },
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function ExportModal({
  isOpen,
  onClose,
  project,
  defaultFormat,
  defaultQuality,
  customPresets = [],
  onExported,
}: ExportModalProps) {
  const [format, setFormat] = useState<"image/png" | "image/jpeg" | "image/webp">(defaultFormat);
  const [quality, setQuality] = useState(defaultQuality);
  const [scale, setScale] = useState(1);
  const [transparentBg, setTransparentBg] = useState(false);
  const [estimatedSize, setEstimatedSize] = useState<string | null>(null);
  const [estimating, setEstimating] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const supportsAlpha = format === "image/png" || format === "image/webp";
  const ext = FORMAT_OPTIONS.find((f) => f.value === format)?.ext ?? "jpg";
  const safeName =
    project.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "studio-export";

  const renderExportBlob = useCallback(async (): Promise<Blob> => {
    const canvas = document.createElement("canvas");
    const effectiveLayers =
      supportsAlpha && transparentBg && project.layers.length > 1
        ? project.layers.map((layer, idx) =>
            idx === 0 && layer.type === "image" ? { ...layer, visible: false } : layer
          )
        : project.layers;

    await renderComposition(canvas, {
      width: Math.round(project.width * scale),
      height: Math.round(project.height * scale),
      layers: effectiveLayers,
      adjustments: project.adjustments,
      activeFilterId: project.activeFilterId,
      filterStrength: project.filterStrength,
      transform: project.transform,
      customPresets,
    });

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, format, format === "image/png" ? undefined : quality / 100)
    );
    if (!blob) throw new Error("Unable to encode exported image.");
    return blob;
  }, [
    customPresets,
    format,
    project.activeFilterId,
    project.adjustments,
    project.filterStrength,
    project.height,
    project.layers,
    project.transform,
    project.width,
    quality,
    scale,
    supportsAlpha,
    transparentBg,
  ]);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setEstimating(true);
    const timer = window.setTimeout(async () => {
      try {
        const blob = await renderExportBlob();
        if (!cancelled) {
          setEstimatedSize(formatBytes(blob.size));
        }
      } catch {
        if (!cancelled) {
          setEstimatedSize(null);
        }
      } finally {
        if (!cancelled) {
          setEstimating(false);
        }
      }
    }, 280);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isOpen, renderExportBlob]);

  if (!isOpen) return null;

  const rotated90 = project.transform.rotation % 180 !== 0;
  const baseW = rotated90 ? project.height : project.width;
  const baseH = rotated90 ? project.width : project.height;
  const outW = Math.round(baseW * scale);
  const outH = Math.round(baseH * scale);

  const handleDownload = async () => {
    setExporting(true);
    setError(null);
    try {
      const blob = await renderExportBlob();
      const fileName = `${safeName}.${ext}`;

      if (isNativePlatform()) {
        const saved = await saveImageToNativeDevice(blob, fileName);
        onExported(
          `Saved ${fileName} to Documents/${saved.path} (${outW} × ${outH}, ${formatBytes(blob.size)})`
        );
        onClose();
        return;
      }

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      onExported(`Exported ${fileName} (${outW} × ${outH}, ${formatBytes(blob.size)})`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Export failed. Please try again.");
    } finally {
      setExporting(false);
    }
  };

  const handleShare = async () => {
    setSharing(true);
    setError(null);
    try {
      const blob = await renderExportBlob();
      const fileName = `${safeName}.${ext}`;

      if (isNativePlatform()) {
        await shareImageNatively(blob, fileName, project.name);
        onExported(`Shared ${fileName}`);
        onClose();
        return;
      }

      const file = new File([blob], fileName, { type: format });
      if (typeof navigator !== "undefined" && navigator.canShare?.({ files: [file] })) {
        await navigator.share({
          title: project.name,
          files: [file],
        });
        onExported(`Shared ${fileName}`);
        onClose();
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        onExported(`Direct share is unavailable in this browser; downloaded ${fileName}`);
        onClose();
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      setError(err instanceof Error ? err.message : "Share failed. Please download instead.");
    } finally {
      setSharing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-xl border border-[#242834] bg-[#12141A] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#242834] px-6 py-4">
          <h2 id="export-modal-title" className="text-base font-semibold text-[#F1F3F6]">
            Export Image
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export modal"
            className="rounded-md p-1.5 text-[#9AA1B0] hover:bg-[#20242E] hover:text-white transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          <div className="grid grid-cols-2 gap-3 border-b border-[#242834] pb-4 text-sm">
            <div>
              <span className="block text-[11px] text-[#9AA1B0]">Output Dimensions</span>
              <span className="font-mono-tabular text-[#F1F3F6]">
                {outW} × {outH} px
              </span>
            </div>
            <div className="text-right">
              <span className="block text-[11px] text-[#9AA1B0]">Estimated File Size</span>
              <span className="font-mono-tabular text-[#F1F3F6]">
                {estimating ? "Calculating..." : estimatedSize ?? "—"}
              </span>
            </div>
          </div>

          <div>
            <span className="mb-2 block text-xs font-medium text-[#9AA1B0]">Format</span>
            <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#0A0B0E] p-1">
              {FORMAT_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setFormat(opt.value)}
                  className={`rounded-md py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    format === opt.value
                      ? "bg-[#20242E] text-white"
                      : "text-[#9AA1B0] hover:text-white"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="mb-2 block text-xs font-medium text-[#9AA1B0]">Resolution Scale</span>
            <div className="grid grid-cols-4 gap-1 rounded-lg bg-[#0A0B0E] p-1">
              {SCALE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setScale(opt.value)}
                  className={`font-mono-tabular rounded-md py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    scale === opt.value
                      ? "bg-[#20242E] text-white"
                      : "text-[#9AA1B0] hover:text-white"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {supportsAlpha && (
            <label className="flex cursor-pointer items-center justify-between rounded-lg border border-[#242834] bg-[#181B22] px-3 py-2.5">
              <div>
                <span className="block text-xs font-medium text-[#F1F3F6]">
                  Transparent Background
                </span>
                <span className="block text-[10px] text-[#697182]">
                  {project.layers.length > 1
                    ? "Hides the base background layer on export"
                    : "Preserves existing alpha transparency"}
                </span>
              </div>
              <input
                type="checkbox"
                checked={transparentBg}
                onChange={(e) => setTransparentBg(e.target.checked)}
                className="h-4 w-4 accent-[#2F80ED]"
              />
            </label>
          )}

          {format !== "image/png" && (
            <div>
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-medium text-[#9AA1B0]">Compression Quality</span>
                <span className="font-mono-tabular text-[#F1F3F6]">{quality}%</span>
              </div>
              <input
                type="range"
                min={40}
                max={100}
                value={quality}
                onChange={(e) => setQuality(Number(e.target.value))}
                className="studio-slider"
              />
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-[#E5484D]/40 bg-[#E5484D]/10 px-3 py-2 text-xs text-[#FCA5A5]">
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#242834] pt-4">
            <button
              type="button"
              disabled={exporting || sharing}
              onClick={handleShare}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#242834] bg-[#181B22] px-3 py-2 text-xs font-medium text-[#F1F3F6] hover:border-[#323848] hover:bg-[#20242E] disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              {sharing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Share2 className="h-3.5 w-3.5" />}
              <span>Share</span>
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg px-3 py-2 text-xs font-medium text-[#9AA1B0] hover:bg-[#20242E] hover:text-white transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={exporting || sharing}
                onClick={handleDownload}
                className="inline-flex items-center gap-2 rounded-lg bg-[#2F80ED] px-4 py-2 text-xs font-medium text-white hover:bg-[#3D8EF5] disabled:opacity-60 transition-colors whitespace-nowrap"
              >
                {exporting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Rendering...</span>
                  </>
                ) : (
                  <>
                    <Download className="h-3.5 w-3.5" />
                    <span>Download {ext.toUpperCase()}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
