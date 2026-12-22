import type { HomeworkPack, RenderJobState, VideoProject } from '../types/studio.ts';

const DB_NAME = 'natton_skillx_permanent_archive';
const DB_VERSION = 1;
const STORE_PROJECTS = 'projects';
const STORE_VIDEOS = 'videoBlobs';

const LS_PROJECTS_KEY = 'natton_skillx_saved_projects_v1';
const LS_DELETED_KEY = 'natton_skillx_deleted_project_ids_v1';
const LS_HOMEWORK_KEY = 'natton_skillx_homework_bank_v1';

interface StoredVideoRecord {
  projectId: string;
  blob: Blob;
  jobState: RenderJobState;
  savedAt: string;
}

function getDeletedIdsSet(): Set<string> {
  try {
    const raw = localStorage.getItem(LS_DELETED_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((x) => typeof x === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

export function isProjectDeleted(projectId: string): boolean {
  return getDeletedIdsSet().has(projectId);
}

function markProjectDeleted(projectId: string): void {
  try {
    const set = getDeletedIdsSet();
    set.add(projectId);
    const bounded = Array.from(set).slice(-300);
    localStorage.setItem(LS_DELETED_KEY, JSON.stringify(bounded));
  } catch {
    // Ignore storage quota errors
  }
}

export function unmarkProjectDeleted(projectId: string): void {
  try {
    const set = getDeletedIdsSet();
    if (set.delete(projectId)) {
      localStorage.setItem(LS_DELETED_KEY, JSON.stringify(Array.from(set)));
    }
  } catch {
    // Ignore storage errors
  }
}

function readLocalStorageProjects(): VideoProject[] {
  try {
    const raw = localStorage.getItem(LS_PROJECTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const deleted = getDeletedIdsSet();
    return (parsed as VideoProject[]).filter((p) => p && typeof p.id === 'string' && !deleted.has(p.id));
  } catch {
    return [];
  }
}

function writeLocalStorageProjects(projects: VideoProject[]): void {
  try {
    const deleted = getDeletedIdsSet();
    const filtered = projects
      .filter((p) => !deleted.has(p.id))
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
      .slice(0, 60);
    localStorage.setItem(LS_PROJECTS_KEY, JSON.stringify(filtered));
  } catch {
    // Ignore localStorage size limits; IndexedDB holds full library
  }
}

function openArchiveDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
          db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_VIDEOS)) {
          db.createObjectStore(STORE_VIDEOS, { keyPath: 'projectId' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function savePermanentProject(project: VideoProject): Promise<void> {
  if (isProjectDeleted(project.id)) return;

  const existing = readLocalStorageProjects().filter((p) => p.id !== project.id);
  writeLocalStorageProjects([project, ...existing]);

  const db = await openArchiveDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_PROJECTS, 'readwrite');
      tx.objectStore(STORE_PROJECTS).put(project);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function loadPermanentProjects(): Promise<VideoProject[]> {
  const deleted = getDeletedIdsSet();
  const db = await openArchiveDb();
  if (!db) {
    return readLocalStorageProjects().sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  }

  const fromIdb = await new Promise<VideoProject[]>((resolve) => {
    try {
      const tx = db.transaction(STORE_PROJECTS, 'readonly');
      const req = tx.objectStore(STORE_PROJECTS).getAll();
      req.onsuccess = () => {
        const rows = Array.isArray(req.result) ? (req.result as VideoProject[]) : [];
        resolve(rows.filter((p) => p && typeof p.id === 'string' && !deleted.has(p.id)));
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });

  const fromLs = readLocalStorageProjects();
  const map = new Map<string, VideoProject>();
  for (const p of fromLs) map.set(p.id, p);
  for (const p of fromIdb) {
    const prev = map.get(p.id);
    if (!prev || (p.updatedAt || '') >= (prev.updatedAt || '')) {
      map.set(p.id, p);
    }
  }
  return Array.from(map.values()).sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
}

export async function savePermanentVideoBlob(
  projectId: string,
  blob: Blob,
  jobState: RenderJobState
): Promise<void> {
  if (isProjectDeleted(projectId) || !blob || blob.size === 0) return;
  const db = await openArchiveDb();
  if (!db) return;

  const record: StoredVideoRecord = {
    projectId,
    blob,
    jobState: {
      ...jobState,
      mp4Url: undefined, // Recreated with fresh ObjectURL on load
    },
    savedAt: new Date().toISOString(),
  };

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_VIDEOS, 'readwrite');
      tx.objectStore(STORE_VIDEOS).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function loadAllPermanentVideoJobs(): Promise<RenderJobState[]> {
  const deleted = getDeletedIdsSet();
  const db = await openArchiveDb();
  if (!db) return [];

  const records = await new Promise<StoredVideoRecord[]>((resolve) => {
    try {
      const tx = db.transaction(STORE_VIDEOS, 'readonly');
      const req = tx.objectStore(STORE_VIDEOS).getAll();
      req.onsuccess = () => {
        const rows = Array.isArray(req.result) ? (req.result as StoredVideoRecord[]) : [];
        resolve(rows.filter((r) => r && r.projectId && !deleted.has(r.projectId) && r.blob));
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });

  return records.map((rec) => {
    const freshUrl = URL.createObjectURL(rec.blob);
    return {
      ...rec.jobState,
      mp4Url: freshUrl,
      fileSizeBytes: rec.blob.size,
      status: 'Completed',
      progress: 100,
    };
  });
}

export async function deletePermanentProject(projectId: string): Promise<void> {
  markProjectDeleted(projectId);

  const remaining = readLocalStorageProjects().filter((p) => p.id !== projectId);
  writeLocalStorageProjects(remaining);

  const db = await openArchiveDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction([STORE_PROJECTS, STORE_VIDEOS], 'readwrite');
      tx.objectStore(STORE_PROJECTS).delete(projectId);
      tx.objectStore(STORE_VIDEOS).delete(projectId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export function loadHomeworkBankLocal(): HomeworkPack[] {
  try {
    const raw = localStorage.getItem(LS_HOMEWORK_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return (parsed as HomeworkPack[])
      .filter((h) => h && typeof h.id === 'string' && Array.isArray(h.items))
      .sort((a, b) => (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || ''));
  } catch {
    return [];
  }
}

export function saveHomeworkPackLocal(pack: HomeworkPack): void {
  try {
    const existing = loadHomeworkBankLocal().filter((h) => h.id !== pack.id);
    const next = [pack, ...existing]
      .sort((a, b) => (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || ''))
      .slice(0, 100);
    localStorage.setItem(LS_HOMEWORK_KEY, JSON.stringify(next));
  } catch {
    // Ignore quota errors
  }
}

export function deleteHomeworkPackLocal(homeworkId: string): void {
  try {
    const next = loadHomeworkBankLocal().filter((h) => h.id !== homeworkId);
    localStorage.setItem(LS_HOMEWORK_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
}

