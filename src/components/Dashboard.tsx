import React, { useMemo, useState } from "react";
import {
  Clock,
  Copy,
  ImagePlus,
  Layers,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
} from "lucide-react";
import type {
  HistoryEntry,
  StudioProject,
  StudioSettings,
  UserProfile,
} from "../types/studio";
import { AI_TOOLS, SAMPLE_IMAGES } from "../data/presets";
import { formatRelativeTime } from "../utils/storage";
import { StudioLogo } from "./StudioLogo";

type DashboardTab = "projects" | "history" | "settings";

interface DashboardProps {
  projects: StudioProject[];
  history: HistoryEntry[];
  profile: UserProfile;
  settings: StudioSettings;
  aiConfigured: boolean;
  onOpenProject: (project: StudioProject, initialTool?: "ai" | "adjust") => void;
  onNewProject: () => void;
  onImportPhoto: () => void;
  onImportDropFile: (file: File) => void;
  onDuplicateProject: (projectId: string) => void;
  onDeleteProject: (projectId: string) => void;
  onUpdateProfile: (profile: UserProfile) => void;
  onUpdateSettings: (settings: StudioSettings) => void;
  onResetLocalWorkspace: () => void;
}

export function Dashboard({
  projects,
  history,
  profile,
  settings,
  aiConfigured,
  onOpenProject,
  onNewProject,
  onImportPhoto,
  onImportDropFile,
  onDuplicateProject,
  onDeleteProject,
  onUpdateProfile,
  onUpdateSettings,
  onResetLocalWorkspace,
}: DashboardProps) {
  const [activeTab, setActiveTab] = useState<DashboardTab>("projects");
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("All");
  const [isDragging, setIsDragging] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [profileSaved, setProfileSaved] = useState(false);

  const categories = useMemo(() => {
    const unique = new Set<string>(["All"]);
    projects.forEach((p) => {
      if (p.category) unique.add(p.category);
    });
    return Array.from(unique);
  }, [projects]);

  const filteredProjects = useMemo(() => {
    return projects.filter((p) => {
      const matchesCat = categoryFilter === "All" || p.category === categoryFilter;
      const q = searchQuery.trim().toLowerCase();
      const matchesQuery = !q || p.name.toLowerCase().includes(q) || (p.category || "").toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [projects, categoryFilter, searchQuery]);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith("image/")) {
      onImportDropFile(file);
    }
  };

  return (
    <div
      className="flex min-h-screen flex-col bg-[#0A0B0E] text-[#F1F3F6]"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Clean 3-zone Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#242834] bg-[#0A0B0E]/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1320px] items-center justify-between gap-8 px-4 py-3.5 sm:px-6 lg:px-8">
          <StudioLogo />

          <nav className="hidden items-center gap-7 text-sm font-medium md:flex" aria-label="Primary">
            {(
              [
                { id: "projects", label: "Projects" },
                { id: "history", label: "History" },
                { id: "settings", label: "Settings" },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`relative py-1 whitespace-nowrap shrink-0 transition-colors ${
                  activeTab === item.id
                    ? "text-[#F1F3F6]"
                    : "text-[#9AA1B0] hover:text-[#F1F3F6]"
                }`}
              >
                {item.label}
                {activeTab === item.id && (
                  <span className="absolute inset-x-0 -bottom-[15px] h-[2px] bg-[#2F80ED]" />
                )}
              </button>
            ))}
          </nav>

          <button
            type="button"
            onClick={onNewProject}
            className="inline-flex items-center gap-2 rounded-lg bg-[#2F80ED] px-4 py-2 text-sm font-medium text-white hover:bg-[#3D8EF5] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>New Project</span>
          </button>
        </div>

        {/* Mobile segmented nav */}
        <div className="flex items-center gap-1 border-t border-[#1D202A] px-4 py-2 md:hidden">
          {(
            [
              { id: "projects", label: "Projects" },
              { id: "history", label: "History" },
              { id: "settings", label: "Settings" },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex-1 rounded-md py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                activeTab === item.id
                  ? "bg-[#20242E] text-white"
                  : "text-[#9AA1B0]"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </header>

      {/* Drag & drop overlay */}
      {isDragging && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-[#0A0B0E]/85 p-6">
          <div className="flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-[#2F80ED] bg-[#12141A] px-10 py-12 text-center">
            <Upload className="h-8 w-8 text-[#2F80ED]" />
            <p className="text-lg font-semibold text-white">Drop photo to open in editor</p>
            <p className="text-sm text-[#9AA1B0]">Supports PNG, JPEG, and WebP</p>
          </div>
        </div>
      )}

      <main className="mx-auto w-full max-w-[1320px] flex-1 px-4 py-8 sm:px-6 lg:px-8">
        {activeTab === "projects" && (
          <div className="space-y-10">
            {/* Hero Workspace Launch Split */}
            <section className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
              <div className="flex flex-col justify-between rounded-xl border border-[#242834] bg-[#12141A] p-6 sm:p-8 lg:col-span-7">
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#9AA1B0]">
                    <span>Darkroom Workspace</span>
                    <span aria-hidden="true">·</span>
                    <span>Layers &amp; Masks</span>
                    <span aria-hidden="true">·</span>
                    <span>Identity-Preserving AI</span>
                  </div>
                  <h1
                    className="max-w-xl text-3xl font-semibold leading-tight tracking-tight text-[#F1F3F6] sm:text-4xl"
                    style={{ fontFamily: '"Outfit", "Plus Jakarta Sans", sans-serif' }}
                  >
                    Precision editing studio built for real retouching workflows.
                  </h1>
                  <p className="max-w-xl text-sm leading-relaxed text-[#9AA1B0]">
                    Import portraits, products, or landscapes into a non-destructive canvas with
                    real tone adjustments, unsharp sharpening, layer masks, face-region protection,
                    and server-side Gemini image editing.
                  </p>
                </div>

                <div className="mt-8 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={onImportPhoto}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#F1F3F6] px-5 py-2.5 text-sm font-medium text-[#0A0B0E] hover:bg-white transition-colors whitespace-nowrap"
                  >
                    <ImagePlus className="h-4 w-4" />
                    <span>Import Photo</span>
                  </button>
                  <button
                    type="button"
                    onClick={onNewProject}
                    className="inline-flex items-center gap-2 rounded-lg border border-[#323848] bg-[#181B22] px-5 py-2.5 text-sm font-medium text-[#F1F3F6] hover:bg-[#20242E] transition-colors whitespace-nowrap"
                  >
                    <Plus className="h-4 w-4" />
                    <span>New Canvas</span>
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (projects[0]) onOpenProject(projects[0], "ai");
                }}
                className="group relative overflow-hidden rounded-xl border border-[#242834] bg-[#12141A] text-left lg:col-span-5"
              >
                <div className="aspect-[4/3] w-full overflow-hidden lg:h-full lg:aspect-auto">
                  <img
                    src={projects[0]?.thumbnailDataUrl || SAMPLE_IMAGES.portraitStudio}
                    alt={projects[0]?.name || "Featured Studio Portrait"}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                </div>
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-6">
                  <p className="text-xs text-[#D1D5DB]">Resume Recent Session</p>
                  <h2 className="mt-1 text-lg font-semibold text-white">
                    {projects[0]?.name || "Editorial Blazer Portrait"}
                  </h2>
                  <p className="mt-1 font-mono-tabular text-xs text-[#C7CDD8]">
                    {projects[0]
                      ? `${projects[0].width} × ${projects[0].height} · ${projects[0].layers.length} layer${
                          projects[0].layers.length === 1 ? "" : "s"
                        } · ${formatRelativeTime(projects[0].updatedAt)}`
                      : "Click to open editor"}
                  </p>
                </div>
              </button>
            </section>

            {/* Studio Capabilities Overview Strip */}
            <section className="grid grid-cols-2 gap-4 border-y border-[#1E222D] py-5 sm:grid-cols-4">
              <div>
                <div className="font-mono-tabular text-xl font-semibold text-[#F1F3F6]">
                  {projects.length}
                </div>
                <div className="text-xs text-[#9AA1B0]">Local projects saved</div>
              </div>
              <div>
                <div className="font-mono-tabular text-xl font-semibold text-[#F1F3F6]">
                  {AI_TOOLS.length}
                </div>
                <div className="text-xs text-[#9AA1B0]">AI editing tools ready</div>
              </div>
              <div>
                <div className="font-mono-tabular text-xl font-semibold text-[#F1F3F6]">
                  {history.length}
                </div>
                <div className="text-xs text-[#9AA1B0]">Recorded edit actions</div>
              </div>
              <div>
                <div className="text-xl font-semibold text-[#F1F3F6]">
                  {settings.autoProtectFaces ? "Locked" : "Manual"}
                </div>
                <div className="text-xs text-[#9AA1B0]">Face identity guard</div>
              </div>
            </section>

            {/* Recent Projects */}
            <section className="space-y-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <h2 className="text-xl font-semibold tracking-tight text-[#F1F3F6]">
                  Recent Projects
                </h2>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-1 rounded-lg bg-[#12141A] p-1 border border-[#242834]">
                    {categories.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategoryFilter(cat)}
                        className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          categoryFilter === cat
                            ? "bg-[#232834] text-white"
                            : "text-[#9AA1B0] hover:text-white"
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>

                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#697182]" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search projects..."
                      className="w-48 rounded-lg border border-[#242834] bg-[#12141A] py-1.5 pl-8 pr-3 text-xs text-[#F1F3F6] placeholder-[#697182] focus:border-[#2F80ED] focus:outline-none sm:w-56"
                    />
                  </div>
                </div>
              </div>

              {filteredProjects.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#2A2F3D] bg-[#12141A] px-6 py-16 text-center">
                  <Layers className="h-7 w-7 text-[#697182]" />
                  <h3 className="mt-3 text-sm font-medium text-[#F1F3F6]">No matching projects</h3>
                  <p className="mt-1 text-xs text-[#9AA1B0]">
                    Import a photo from your device or clear your current filter.
                  </p>
                  <button
                    type="button"
                    onClick={onImportPhoto}
                    className="mt-5 rounded-lg bg-[#2F80ED] px-4 py-2 text-xs font-medium text-white hover:bg-[#3D8EF5] transition-colors"
                  >
                    Import Photo
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                  {filteredProjects.map((project) => (
                    <article
                      key={project.id}
                      className="group flex flex-col overflow-hidden rounded-xl border border-[#242834] bg-[#12141A] transition-colors hover:border-[#323848]"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenProject(project)}
                        className="relative aspect-[4/3] w-full overflow-hidden bg-[#181B22] text-left"
                      >
                        {project.thumbnailDataUrl ? (
                          <img
                            src={project.thumbnailDataUrl}
                            alt={project.name}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.03]"
                          />
                        ) : (
                          <div className="studio-checkerboard flex h-full w-full items-center justify-center">
                            <Layers className="h-6 w-6 text-[#697182]" />
                          </div>
                        )}
                      </button>

                      <div className="flex flex-1 flex-col justify-between p-4">
                        <div>
                          <button
                            type="button"
                            onClick={() => onOpenProject(project)}
                            className="block w-full truncate text-left text-sm font-medium text-[#F1F3F6] hover:text-[#2F80ED] transition-colors"
                          >
                            {project.name}
                          </button>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 font-mono-tabular text-[11px] text-[#697182]">
                            <span>{project.width}×{project.height}</span>
                            <span aria-hidden="true">·</span>
                            <span>{project.layers.length} layer{project.layers.length === 1 ? "" : "s"}</span>
                            <span aria-hidden="true">·</span>
                            <span>{formatRelativeTime(project.updatedAt)}</span>
                          </div>
                        </div>

                        <div className="mt-4 flex items-center justify-between border-t border-[#1E222D] pt-3">
                          <span className="text-[11px] text-[#9AA1B0]">
                            {project.category || "Custom"}
                            {project.faceRegions.some((f) => f.locked) ? " · Face guard" : ""}
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              title="Duplicate project"
                              onClick={() => onDuplicateProject(project.id)}
                              className="rounded-md p-1.5 text-[#9AA1B0] hover:bg-[#20242E] hover:text-white transition-colors"
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </button>
                            {confirmDeleteId === project.id ? (
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteProject(project.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="rounded-md bg-[#E5484D] px-2 py-1 text-[11px] font-medium text-white hover:bg-[#F0555A]"
                              >
                                Delete
                              </button>
                            ) : (
                              <button
                                type="button"
                                title="Delete project"
                                onClick={() => setConfirmDeleteId(project.id)}
                                className="rounded-md p-1.5 text-[#9AA1B0] hover:bg-[#20242E] hover:text-[#E5484D] transition-colors"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {activeTab === "history" && (
          <section className="space-y-6">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-[#F1F3F6]">
                Editing History
              </h1>
              <p className="mt-1 text-sm text-[#9AA1B0]">
                Chronological log of edits saved in your local browser workspace.
              </p>
            </div>

            {history.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#242834] bg-[#12141A] py-16 text-center">
                <Clock className="h-6 w-6 text-[#697182]" />
                <p className="mt-3 text-sm font-medium text-[#F1F3F6]">No editing history yet</p>
                <p className="mt-1 text-xs text-[#9AA1B0]">
                  Open a project and apply adjustments, layers, or AI edits to track changes here.
                </p>
              </div>
            ) : (
              <div className="overflow-hidden rounded-xl border border-[#242834] bg-[#12141A]">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#242834] text-xs font-medium text-[#697182]">
                      <th className="px-5 py-3">Action</th>
                      <th className="hidden px-5 py-3 sm:table-cell">Project</th>
                      <th className="hidden px-5 py-3 md:table-cell">Category</th>
                      <th className="px-5 py-3 text-right">Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1D202A]">
                    {history.map((entry) => {
                      const target = projects.find((p) => p.id === entry.projectId);
                      return (
                        <tr
                          key={entry.id}
                          onClick={() => {
                            if (target) onOpenProject(target);
                          }}
                          className={`${
                            target ? "cursor-pointer hover:bg-[#181B22]" : ""
                          } transition-colors`}
                        >
                          <td className="px-5 py-3.5 text-[#F1F3F6]">{entry.action}</td>
                          <td className="hidden px-5 py-3.5 text-[#9AA1B0] sm:table-cell">
                            {entry.projectName}
                          </td>
                          <td className="hidden px-5 py-3.5 capitalize text-[#697182] md:table-cell">
                            {entry.category}
                          </td>
                          <td className="font-mono-tabular whitespace-nowrap px-5 py-3.5 text-right text-xs text-[#697182]">
                            {formatRelativeTime(entry.timestamp)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {activeTab === "settings" && (
          <section className="mx-auto max-w-3xl space-y-8">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-[#F1F3F6]">
                Profile &amp; Studio Settings
              </h1>
              <p className="mt-1 text-sm text-[#9AA1B0]">
                Manage workspace defaults, identity-preservation behavior, and local storage.
              </p>
            </div>

            {/* Profile */}
            <div className="rounded-xl border border-[#242834] bg-[#12141A] p-6">
              <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
                <img
                  src={profile.avatarUrl}
                  alt={profile.name}
                  referrerPolicy="no-referrer"
                  className="h-16 w-16 rounded-full object-cover border border-[#323848]"
                />
                <div className="grid flex-1 grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="profile-name" className="mb-1 block text-xs font-medium text-[#9AA1B0]">
                      Display Name
                    </label>
                    <input
                      id="profile-name"
                      type="text"
                      value={profile.name}
                      onChange={(e) => {
                        onUpdateProfile({ ...profile, name: e.target.value });
                        setProfileSaved(true);
                        setTimeout(() => setProfileSaved(false), 1800);
                      }}
                      className="w-full rounded-lg border border-[#242834] bg-[#0A0B0E] px-3 py-2 text-sm text-[#F1F3F6] focus:border-[#2F80ED] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="profile-role" className="mb-1 block text-xs font-medium text-[#9AA1B0]">
                      Studio Role
                    </label>
                    <input
                      id="profile-role"
                      type="text"
                      value={profile.role}
                      onChange={(e) => {
                        onUpdateProfile({ ...profile, role: e.target.value });
                        setProfileSaved(true);
                        setTimeout(() => setProfileSaved(false), 1800);
                      }}
                      className="w-full rounded-lg border border-[#242834] bg-[#0A0B0E] px-3 py-2 text-sm text-[#F1F3F6] focus:border-[#2F80ED] focus:outline-none"
                    />
                  </div>
                </div>
              </div>
              {profileSaved && (
                <p className="mt-3 text-xs text-[#22C55E]">Profile saved locally.</p>
              )}
            </div>

            {/* Preferences */}
            <div className="divide-y divide-[#1E222D] rounded-xl border border-[#242834] bg-[#12141A]">
              <div className="flex items-center justify-between gap-4 p-5">
                <div>
                  <h3 className="text-sm font-medium text-[#F1F3F6]">Auto-save projects</h3>
                  <p className="text-xs text-[#9AA1B0]">
                    Save layer, adjustment, and transform changes to local IndexedDB storage.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.autoSave}
                  onClick={() => onUpdateSettings({ ...settings, autoSave: !settings.autoSave })}
                  className={`h-6 w-11 shrink-0 rounded-full p-0.5 transition-colors ${
                    settings.autoSave ? "bg-[#2F80ED]" : "bg-[#282D3A]"
                  }`}
                >
                  <span
                    className={`block h-5 w-5 rounded-full bg-white transition-transform ${
                      settings.autoSave ? "translate-x-5" : "translate-x-0"
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between gap-4 p-5">
                <div>
                  <h3 className="text-sm font-medium text-[#F1F3F6]">
                    Protect face identity by default
                  </h3>
                  <p className="text-xs text-[#9AA1B0]">
                    Preserve original face regions during background and clothing AI edits.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.autoProtectFaces}
                  onClick={() =>
                    onUpdateSettings({ ...settings, autoProtectFaces: !settings.autoProtectFaces })
                  }
                  className={`h-6 w-11 shrink-0 rounded-full p-0.5 transition-colors ${
                    settings.autoProtectFaces ? "bg-[#2F80ED]" : "bg-[#282D3A]"
                  }`}
                >
                  <span
                    className={`block h-5 w-5 rounded-full bg-white transition-transform ${
                      settings.autoProtectFaces ? "translate-x-5" : "translate-x-0"
                    }`}
                  />
                </button>
              </div>

              <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="text-sm font-medium text-[#F1F3F6]">Default export format</h3>
                  <p className="text-xs text-[#9AA1B0]">Used when opening the Export Image dialog.</p>
                </div>
                <div className="flex items-center gap-1 rounded-lg bg-[#0A0B0E] p-1">
                  {(
                    [
                      { value: "image/jpeg", label: "JPEG" },
                      { value: "image/png", label: "PNG" },
                      { value: "image/webp", label: "WebP" },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.value}
                      type="button"
                      onClick={() => onUpdateSettings({ ...settings, defaultExportFormat: f.value })}
                      className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                        settings.defaultExportFormat === f.value
                          ? "bg-[#20242E] text-white"
                          : "text-[#9AA1B0] hover:text-white"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-5">
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="font-medium text-[#F1F3F6]">Default export quality</span>
                  <span className="font-mono-tabular text-[#9AA1B0]">
                    {settings.defaultExportQuality}%
                  </span>
                </div>
                <input
                  type="range"
                  min={50}
                  max={100}
                  value={settings.defaultExportQuality}
                  onChange={(e) =>
                    onUpdateSettings({ ...settings, defaultExportQuality: Number(e.target.value) })
                  }
                  className="studio-slider"
                />
              </div>
            </div>

            {/* Server-side AI Architecture Info */}
            <div className="rounded-xl border border-[#242834] bg-[#12141A] p-5 space-y-2">
              <div className="flex items-center gap-2 text-sm font-medium text-[#F1F3F6]">
                <ShieldCheck className="h-4 w-4 text-[#2F80ED]" />
                <span>Server-side AI &amp; Identity Guard</span>
              </div>
              <p className="text-xs leading-relaxed text-[#9AA1B0]">
                All Gemini image-editing requests route through the secure backend endpoint
                (<span className="font-mono-tabular text-[#D1D5DB]">/api/ai-edit</span>) using the
                server-side <span className="font-mono-tabular text-[#D1D5DB]">GEMINI_API_KEY</span>{" "}
                — keys are never exposed in client code.{" "}
                {aiConfigured
                  ? "A Gemini API key is detected on the server."
                  : "Live Gemini image editing requires a billing-enabled key configured in Settings > Secrets."}
              </p>
            </div>

            {/* Local Data Reset */}
            <div className="flex items-center justify-between rounded-xl border border-[#242834] bg-[#12141A] p-5">
              <div>
                <h3 className="text-sm font-medium text-[#F1F3F6]">Reset local workspace</h3>
                <p className="text-xs text-[#9AA1B0]">
                  Restore the starter studio sample projects and clear local history.
                </p>
              </div>
              {confirmReset ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="rounded-lg px-3 py-1.5 text-xs text-[#9AA1B0] hover:bg-[#20242E]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onResetLocalWorkspace();
                      setConfirmReset(false);
                    }}
                    className="rounded-lg bg-[#E5484D] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#F0555A]"
                  >
                    Confirm Reset
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="rounded-lg border border-[#323848] px-3.5 py-1.5 text-xs font-medium text-[#E5484D] hover:bg-[#E5484D]/10 transition-colors"
                >
                  Reset Data
                </button>
              )}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
