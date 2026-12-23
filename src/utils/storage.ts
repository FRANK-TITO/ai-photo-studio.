import type {
  HistoryEntry,
  StudioProject,
  StudioSettings,
  UserProfile,
} from "../types/studio";
import {
  DEFAULT_STUDIO_SETTINGS,
  DEFAULT_USER_PROFILE,
  createStarterProjects,
} from "../data/presets";

const DB_NAME = "ai-photo-studio-local";
const DB_VERSION = 1;
const STORE_PROJECTS = "projects";
const STORE_HISTORY = "history";

const KEY_PROFILE = "aps_profile_v1";
const KEY_SETTINGS = "aps_settings_v1";
const KEY_SEEDED = "aps_seeded_v1";

function openStudioDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onerror = () => reject(req.error || new Error("Unable to open local project database."));
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        const projectStore = db.createObjectStore(STORE_PROJECTS, { keyPath: "id" });
        projectStore.createIndex("updatedAt", "updatedAt", { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_HISTORY)) {
        const historyStore = db.createObjectStore(STORE_HISTORY, { keyPath: "id" });
        historyStore.createIndex("timestamp", "timestamp", { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
  });
}

export async function loadProjects(): Promise<StudioProject[]> {
  try {
    const db = await openStudioDB();
    const existing = await new Promise<StudioProject[]>((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, "readonly");
      const store = tx.objectStore(STORE_PROJECTS);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as StudioProject[]) || []);
      req.onerror = () => reject(req.error);
    });

    const hasSeeded = localStorage.getItem(KEY_SEEDED) === "true";
    if (existing.length === 0 && !hasSeeded) {
      const starters = createStarterProjects();
      await Promise.all(starters.map((proj) => saveProject(proj)));
      localStorage.setItem(KEY_SEEDED, "true");
      await seedInitialHistory(starters);
      db.close();
      return starters.sort((a, b) => b.updatedAt - a.updatedAt);
    }

    db.close();
    return existing.sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return createStarterProjects();
  }
}

async function seedInitialHistory(starters: StudioProject[]) {
  const entries: HistoryEntry[] = [
    {
      id: "hist_seed_1",
      projectId: starters[0].id,
      projectName: starters[0].name,
      action: "Applied face-region protection lock (Face 1)",
      category: "ai",
      timestamp: starters[0].updatedAt,
    },
    {
      id: "hist_seed_2",
      projectId: starters[1].id,
      projectName: starters[1].name,
      action: "Applied Matte Slate filter at 45%",
      category: "filter",
      timestamp: starters[1].updatedAt,
    },
    {
      id: "hist_seed_3",
      projectId: starters[2].id,
      projectName: starters[2].name,
      action: "Adjusted contrast +12, sharpness +20, vignette +18",
      category: "adjustment",
      timestamp: starters[2].updatedAt,
    },
    {
      id: "hist_seed_4",
      projectId: starters[3].id,
      projectName: starters[3].name,
      action: "Created twilight architectural study",
      category: "project",
      timestamp: starters[3].updatedAt,
    },
  ];
  await Promise.all(entries.map((entry) => appendHistory(entry)));
}

export async function saveProject(project: StudioProject): Promise<void> {
  const db = await openStudioDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, "readwrite");
    const store = tx.objectStore(STORE_PROJECTS);
    const req = store.put(project);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error || new Error("Failed to save project locally."));
  });
  db.close();
}

export async function deleteProject(projectId: string): Promise<void> {
  const db = await openStudioDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, "readwrite");
    const store = tx.objectStore(STORE_PROJECTS);
    const req = store.delete(projectId);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
  db.close();
}

export async function loadHistory(limit = 60): Promise<HistoryEntry[]> {
  try {
    const db = await openStudioDB();
    const entries = await new Promise<HistoryEntry[]>((resolve, reject) => {
      const tx = db.transaction(STORE_HISTORY, "readonly");
      const store = tx.objectStore(STORE_HISTORY);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as HistoryEntry[]) || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return entries.sort((a, b) => b.timestamp - a.timestamp).slice(0, limit);
  } catch {
    return [];
  }
}

export async function appendHistory(entry: HistoryEntry): Promise<void> {
  try {
    const db = await openStudioDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_HISTORY, "readwrite");
      const store = tx.objectStore(STORE_HISTORY);
      const req = store.put(entry);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
    db.close();
  } catch {
    // Non-fatal if history store is unavailable
  }
}

export async function clearAllLocalData(): Promise<StudioProject[]> {
  const db = await openStudioDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_PROJECTS, STORE_HISTORY], "readwrite");
    tx.objectStore(STORE_PROJECTS).clear();
    tx.objectStore(STORE_HISTORY).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
  localStorage.removeItem(KEY_SEEDED);
  return loadProjects();
}

export function loadUserProfile(): UserProfile {
  try {
    const raw = localStorage.getItem(KEY_PROFILE);
    if (!raw) return DEFAULT_USER_PROFILE;
    const parsed = JSON.parse(raw) as Partial<UserProfile>;
    return { ...DEFAULT_USER_PROFILE, ...parsed };
  } catch {
    return DEFAULT_USER_PROFILE;
  }
}

export function saveUserProfile(profile: UserProfile): void {
  localStorage.setItem(KEY_PROFILE, JSON.stringify(profile));
}

export function loadStudioSettings(): StudioSettings {
  try {
    const raw = localStorage.getItem(KEY_SETTINGS);
    if (!raw) return DEFAULT_STUDIO_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<StudioSettings>;
    return { ...DEFAULT_STUDIO_SETTINGS, ...parsed };
  } catch {
    return DEFAULT_STUDIO_SETTINGS;
  }
}

export function saveStudioSettings(settings: StudioSettings): void {
  localStorage.setItem(KEY_SETTINGS, JSON.stringify(settings));
}

export function formatRelativeTime(timestamp: number): string {
  const diff = Math.max(0, Date.now() - timestamp);
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(timestamp).toLocaleDateString();
}
