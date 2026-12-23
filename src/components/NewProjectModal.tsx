import React, { useState } from "react";
import { Upload, X } from "lucide-react";
import { CANVAS_PRESETS } from "../data/presets";

interface NewProjectModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreateBlank: (name: string, width: number, height: number, background: string) => void;
  onTriggerImport: () => void;
}

const BACKGROUNDS = [
  { label: "Dark Slate", value: "#12141A" },
  { label: "Pure Black", value: "#000000" },
  { label: "Studio Gray", value: "#787D87" },
  { label: "Pure White", value: "#FFFFFF" },
  { label: "Transparent", value: "transparent" },
];

export function NewProjectModal({
  isOpen,
  onClose,
  onCreateBlank,
  onTriggerImport,
}: NewProjectModalProps) {
  const [name, setName] = useState("Untitled Studio Project");
  const [width, setWidth] = useState(1200);
  const [height, setHeight] = useState(1500);
  const [background, setBackground] = useState("#12141A");

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const safeW = Math.max(200, Math.min(4096, Math.round(Number(width) || 1200)));
    const safeH = Math.max(200, Math.min(4096, Math.round(Number(height) || 1500)));
    onCreateBlank(name.trim() || "Untitled Studio Project", safeW, safeH, background);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-project-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-xl border border-[#242834] bg-[#12141A] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#242834] px-6 py-4">
          <h2 id="new-project-title" className="text-base font-semibold text-[#F1F3F6]">
            New Project
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-md p-1.5 text-[#9AA1B0] hover:bg-[#20242E] hover:text-white transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 p-6">
          <div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onTriggerImport();
              }}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-[#323848] bg-[#181B22] px-4 py-3.5 text-sm font-medium text-[#F1F3F6] hover:border-[#2F80ED] hover:bg-[#20242E] transition-colors"
            >
              <Upload className="h-4 w-4 text-[#2F80ED]" />
              <span>Import Photo from Device</span>
            </button>
          </div>

          <div className="flex items-center gap-3 text-xs text-[#697182]">
            <div className="h-px flex-1 bg-[#242834]" />
            <span>or create blank canvas</span>
            <div className="h-px flex-1 bg-[#242834]" />
          </div>

          <div>
            <label htmlFor="project-name-input" className="mb-1.5 block text-xs font-medium text-[#9AA1B0]">
              Project Name
            </label>
            <input
              id="project-name-input"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-[#242834] bg-[#0A0B0E] px-3 py-2 text-sm text-[#F1F3F6] placeholder-[#697182] focus:border-[#2F80ED] focus:outline-none"
              placeholder="Enter project title"
            />
          </div>

          <div>
            <span className="mb-2 block text-xs font-medium text-[#9AA1B0]">Aspect Presets</span>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {CANVAS_PRESETS.map((preset) => {
                const active = width === preset.width && height === preset.height;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setWidth(preset.width);
                      setHeight(preset.height);
                    }}
                    className={`rounded-lg border px-3 py-2 text-left transition-colors ${
                      active
                        ? "border-[#2F80ED] bg-[#2F80ED]/10 text-[#F1F3F6]"
                        : "border-[#242834] bg-[#181B22] text-[#9AA1B0] hover:border-[#323848] hover:text-[#F1F3F6]"
                    }`}
                  >
                    <div className="text-xs font-medium whitespace-nowrap">{preset.label}</div>
                    <div className="font-mono-tabular text-[11px] text-[#697182]">
                      {preset.width} × {preset.height}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="canvas-w" className="mb-1.5 block text-xs font-medium text-[#9AA1B0]">
                Width (px)
              </label>
              <input
                id="canvas-w"
                type="number"
                min={200}
                max={4096}
                value={width}
                onChange={(e) => setWidth(Number(e.target.value))}
                className="font-mono-tabular w-full rounded-lg border border-[#242834] bg-[#0A0B0E] px-3 py-2 text-sm text-[#F1F3F6] focus:border-[#2F80ED] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="canvas-h" className="mb-1.5 block text-xs font-medium text-[#9AA1B0]">
                Height (px)
              </label>
              <input
                id="canvas-h"
                type="number"
                min={200}
                max={4096}
                value={height}
                onChange={(e) => setHeight(Number(e.target.value))}
                className="font-mono-tabular w-full rounded-lg border border-[#242834] bg-[#0A0B0E] px-3 py-2 text-sm text-[#F1F3F6] focus:border-[#2F80ED] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <span className="mb-2 block text-xs font-medium text-[#9AA1B0]">Background Fill</span>
            <div className="flex flex-wrap items-center gap-2">
              {BACKGROUNDS.map((bg) => (
                <button
                  key={bg.label}
                  type="button"
                  onClick={() => setBackground(bg.value)}
                  className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition-colors whitespace-nowrap ${
                    background === bg.value
                      ? "border-[#2F80ED] bg-[#2F80ED]/10 text-[#F1F3F6]"
                      : "border-[#242834] bg-[#181B22] text-[#9AA1B0] hover:text-[#F1F3F6]"
                  }`}
                >
                  <span
                    className={`h-3.5 w-3.5 rounded-sm border border-white/20 ${
                      bg.value === "transparent" ? "studio-checkerboard" : ""
                    }`}
                    style={bg.value === "transparent" ? undefined : { backgroundColor: bg.value }}
                  />
                  <span>{bg.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-[#242834] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-4 py-2 text-sm font-medium text-[#9AA1B0] hover:bg-[#20242E] hover:text-white transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#2F80ED] px-4 py-2 text-sm font-medium text-white hover:bg-[#3D8EF5] transition-colors whitespace-nowrap"
            >
              Create Canvas
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
