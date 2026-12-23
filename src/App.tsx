/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  HistoryEntry,
  InspectorTab,
  StudioProject,
  StudioSettings,
  UserProfile,
} from "./types/studio";
import { DEFAULT_ADJUSTMENTS } from "./data/presets";
import {
  appendHistory,
  clearAllLocalData,
  deleteProject,
  loadHistory,
  loadProjects,
  loadStudioSettings,
  loadUserProfile,
  saveProject,
  saveStudioSettings,
  saveUserProfile,
} from "./utils/storage";
import { detectFacesInImage, resizeFileToDataUrl } from "./utils/imageEngine";
import { resolveApiUrl } from "./utils/apiConfig";
import {
  initializeNativeShell,
  isNativePlatform,
  pickNativePhoto,
} from "./utils/nativeMedia";
import { Dashboard } from "./components/Dashboard";
import { EditorWorkspace } from "./components/EditorWorkspace";
import { NewProjectModal } from "./components/NewProjectModal";

export default function App() {
  const [projects, setProjects] = useState<StudioProject[]>([]);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [profile, setProfile] = useState<UserProfile>(() => loadUserProfile());
  const [settings, setSettings] = useState<StudioSettings>(() => loadStudioSettings());
  const [aiConfigured, setAiConfigured] = useState(false);

  const [activeProject, setActiveProject] = useState<StudioProject | null>(null);
  const [initialEditorTab, setInitialEditorTab] = useState<InspectorTab>("adjust");
  const [newProjectOpen, setNewProjectOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    void (async () => {
      const [loadedProjects, loadedHistory] = await Promise.all([
        loadProjects(),
        loadHistory(80),
      ]);
      if (!active) return;
      setProjects(loadedProjects);
      setHistory(loadedHistory);
      setLoading(false);
    })();

    void initializeNativeShell();

    void fetch(resolveApiUrl("/api/health"))
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { aiConfigured?: boolean } | null) => {
        if (active && data) setAiConfigured(Boolean(data.aiConfigured));
      })
      .catch(() => {
        // Server check unavailable
      });

    return () => {
      active = false;
    };
  }, []);

  const handleSaveProject = useCallback(
    async (updated: StudioProject, historyEntry?: HistoryEntry) => {
      await saveProject(updated);
      setProjects((prev) => {
        const filtered = prev.filter((p) => p.id !== updated.id);
        return [updated, ...filtered].sort((a, b) => b.updatedAt - a.updatedAt);
      });
      if (historyEntry) {
        await appendHistory(historyEntry);
        setHistory((prev) => [historyEntry, ...prev].slice(0, 80));
      }
    },
    []
  );

  const handleImportFile = useCallback(
    async (file: File) => {
      if (!file.type.startsWith("image/")) return;
      const { dataUrl, width, height } = await resizeFileToDataUrl(file, 1800);
      const now = Date.now();
      const baseName = file.name.replace(/\.[^.]+$/, "").slice(0, 40) || "Imported Photo";

      let faceRegions: StudioProject["faceRegions"] = [];
      if (settings.autoProtectFaces) {
        const detected = await detectFacesInImage(dataUrl);
        if (detected.supported && detected.regions.length > 0) {
          faceRegions = detected.regions;
        }
      }

      const project: StudioProject = {
        id: `proj_${now}`,
        name: baseName,
        width,
        height,
        category: "Imported",
        thumbnailDataUrl: dataUrl,
        createdAt: now,
        updatedAt: now,
        adjustments: { ...DEFAULT_ADJUSTMENTS },
        activeFilterId: "original",
        filterStrength: 100,
        transform: { rotation: 0, straighten: 0, flipH: false, flipV: false },
        identityProtectionEnabled: settings.autoProtectFaces,
        faceRegions,
        layers: [
          {
            id: `layer_base_${now}`,
            name: "Original Photo",
            type: "image",
            visible: true,
            locked: false,
            opacity: 100,
            blendMode: "source-over",
            imageDataUrl: dataUrl,
            maskEnabled: false,
            createdAt: now,
          },
        ],
      };

      await handleSaveProject(project, {
        id: `hist_imp_${now}`,
        projectId: project.id,
        projectName: project.name,
        action: `Imported photo (${width} × ${height})`,
        category: "project",
        timestamp: now,
      });

      setInitialEditorTab("adjust");
      setActiveProject(project);
    },
    [handleSaveProject, settings.autoProtectFaces]
  );

  const handleOpenPhotoPicker = useCallback(async () => {
    if (isNativePlatform()) {
      try {
        const picked = await pickNativePhoto("gallery");
        if (!picked) return;
        const response = await fetch(picked.dataUrl);
        const blob = await response.blob();
        const file = new File([blob], picked.name, { type: picked.mimeType });
        await handleImportFile(file);
        return;
      } catch {
        // Fall through to standard web input if native picker is unavailable
      }
    }
    fileInputRef.current?.click();
  }, [handleImportFile]);

  const handleCreateBlankProject = useCallback(
    async (name: string, width: number, height: number, background: string) => {
      const now = Date.now();
      const canvas = document.createElement("canvas");
      canvas.width = Math.min(1200, width);
      canvas.height = Math.round((canvas.width / width) * height);
      const ctx = canvas.getContext("2d");
      if (ctx && background !== "transparent") {
        ctx.fillStyle = background;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      const dataUrl = canvas.toDataURL("image/png");

      const project: StudioProject = {
        id: `proj_${now}`,
        name,
        width,
        height,
        category: "Canvas",
        thumbnailDataUrl: dataUrl,
        createdAt: now,
        updatedAt: now,
        adjustments: { ...DEFAULT_ADJUSTMENTS },
        activeFilterId: "original",
        filterStrength: 100,
        transform: { rotation: 0, straighten: 0, flipH: false, flipV: false },
        identityProtectionEnabled: settings.autoProtectFaces,
        faceRegions: [],
        layers: [
          {
            id: `layer_bg_${now}`,
            name: background === "transparent" ? "Transparent Base" : "Background",
            type: "image",
            visible: true,
            locked: false,
            opacity: 100,
            blendMode: "source-over",
            imageDataUrl: dataUrl,
            maskEnabled: false,
            createdAt: now,
          },
        ],
      };

      await handleSaveProject(project, {
        id: `hist_new_${now}`,
        projectId: project.id,
        projectName: project.name,
        action: `Created blank canvas (${width} × ${height})`,
        category: "project",
        timestamp: now,
      });

      setInitialEditorTab("layers");
      setActiveProject(project);
    },
    [handleSaveProject, settings.autoProtectFaces]
  );

  const handleDuplicateProject = useCallback(
    async (projectId: string) => {
      const src = projects.find((p) => p.id === projectId);
      if (!src) return;
      const now = Date.now();
      const copy: StudioProject = {
        ...src,
        id: `proj_dup_${now}`,
        name: `${src.name} Copy`,
        isSample: false,
        createdAt: now,
        updatedAt: now,
        layers: src.layers.map((l) => ({
          ...l,
          id: `${l.id}_c_${now}`,
          textStyle: l.textStyle ? { ...l.textStyle } : undefined,
        })),
      };
      await handleSaveProject(copy, {
        id: `hist_dup_${now}`,
        projectId: copy.id,
        projectName: copy.name,
        action: `Duplicated from "${src.name}"`,
        category: "project",
        timestamp: now,
      });
    },
    [projects, handleSaveProject]
  );

  const handleDeleteProject = useCallback(async (projectId: string) => {
    await deleteProject(projectId);
    setProjects((prev) => prev.filter((p) => p.id !== projectId));
  }, []);

  const handleUpdateProfile = (next: UserProfile) => {
    setProfile(next);
    saveUserProfile(next);
  };

  const handleUpdateSettings = (next: StudioSettings) => {
    setSettings(next);
    saveStudioSettings(next);
  };

  const handleResetLocalWorkspace = async () => {
    const fresh = await clearAllLocalData();
    const freshHistory = await loadHistory(80);
    setProjects(fresh);
    setHistory(freshHistory);
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0A0B0E] text-sm text-[#9AA1B0]">
        Loading AI Photo Studio...
      </div>
    );
  }

  return (
    <>
      {/* Hidden device photo picker */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void handleImportFile(file);
          e.target.value = "";
        }}
      />

      {activeProject ? (
        <EditorWorkspace
          key={activeProject.id}
          project={activeProject}
          initialInspectorTab={initialEditorTab}
          settings={settings}
          aiConfigured={aiConfigured}
          onBack={() => setActiveProject(null)}
          onSaveProject={handleSaveProject}
        />
      ) : (
        <Dashboard
          projects={projects}
          history={history}
          profile={profile}
          settings={settings}
          aiConfigured={aiConfigured}
          onOpenProject={(project, initialTool) => {
            setInitialEditorTab(initialTool === "ai" ? "ai" : "adjust");
            setActiveProject(project);
          }}
          onNewProject={() => setNewProjectOpen(true)}
          onImportPhoto={() => void handleOpenPhotoPicker()}
          onImportDropFile={(file) => void handleImportFile(file)}
          onDuplicateProject={(id) => void handleDuplicateProject(id)}
          onDeleteProject={(id) => void handleDeleteProject(id)}
          onUpdateProfile={handleUpdateProfile}
          onUpdateSettings={handleUpdateSettings}
          onResetLocalWorkspace={() => void handleResetLocalWorkspace()}
        />
      )}

      <NewProjectModal
        isOpen={newProjectOpen}
        onClose={() => setNewProjectOpen(false)}
        onCreateBlank={(n, w, h, bg) => void handleCreateBlankProject(n, w, h, bg)}
        onTriggerImport={() => void handleOpenPhotoPicker()}
      />
    </>
  );
}
