import { draft as neuralDraft } from './neural-draft';
import type { SowStudioProject } from './studio';
import { validateSowMotion } from './motion';
import { defaultAnchors, defaultPartGroups, ensureBodySlots, ensureBrowPupilAnchors, ensureMouthAnchor, ensurePartGroups, ensureSkeleton, normalizeProjectBounds, plainClone } from './studio';
import { ensureEyeContours, ensureMouthLine, sanitizeRigContours } from './contours';
const DB_NAME = 'sow-live-studio';
const DB_VERSION = 4;
const STORE = 'projects';
const VERSIONS = 'versions';

function ensureIndex(store: IDBObjectStore, name: string, keyPath: string): void {
  if (!store.indexNames.contains(name)) {
    store.createIndex(name, keyPath, { unique: false });
  }
}

export interface SowStudioRecord {
  id: string;
  name: string;
  updatedAt: number;
  project: SowStudioProject;
}
export interface SowStudioSummary {
  id: string;
  name: string;
  updatedAt: number;
  layers: number;
}
export interface SowStudioVersionSummary {
  id: string;
  projectName: string;
  label: string;
  updatedAt: number;
  layers: number;
}
function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      const upgrade = req.transaction;
      if (!upgrade) return;
      const projects = db.objectStoreNames.contains(STORE)
        ? upgrade.objectStore(STORE)
        : db.createObjectStore(STORE, { keyPath: 'id' });
      ensureIndex(projects, 'name', 'name');
      const versions = db.objectStoreNames.contains(VERSIONS)
        ? upgrade.objectStore(VERSIONS)
        : db.createObjectStore(VERSIONS, { keyPath: 'id' });
      ensureIndex(versions, 'projectName', 'projectName');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('indexedDB open failed'));
  });
}
function tx<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return txStore(STORE, mode, run);
}
function txStore<T>(
  storeName: string,
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        let settled = false;
        const t = db.transaction(storeName, mode);
        const req = run(t.objectStore(storeName));
        req.onsuccess = () => {
          settled = true;
          resolve(req.result);
        };
        req.onerror = () => {
          settled = true;
          reject(req.error || new Error('indexedDB request failed'));
        };
        t.oncomplete = () => db.close();
        t.onerror = () => {
          try {
            db.close();
          } catch {}
          if (!settled) reject(t.error || new Error('indexedDB transaction failed'));
        };
      }),
  );
}
export function normalizeProject(raw: SowStudioProject): SowStudioProject {
  const project = plainClone(raw);
  if (!project.id) project.id = `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  project.schemaVersion = 1;
  if (!Array.isArray(project.outfits)) project.outfits = [];
  if (!Array.isArray(project.expressions)) project.expressions = [];
  if (!Array.isArray(project.parts)) project.parts = [];
  if (!Array.isArray(project.slots)) project.slots = [];
  ensureBodySlots(project);
  if (!Array.isArray(project.parts)) project.parts = defaultPartGroups();
  if (project.parts.length === 0) project.parts = defaultPartGroups();
  ensurePartGroups(project);
  if (!Array.isArray(project.effects)) project.effects = [];
  if (!Array.isArray((project as unknown as Record<string, unknown>).motions)) {
    (project as unknown as Record<string, unknown>).motions = [];
  } else {
    project.motions = (project.motions || []).filter((m) => m && typeof m.id === 'string' && validateSowMotion(m.file).length === 0);
  }
  if (!Array.isArray(project.layers)) project.layers = [];
  if (!project.anchors || typeof project.anchors !== 'object') {
    project.canvasW = Math.max(16, Number(project.canvasW) || 512);
    project.canvasH = Math.max(16, Number(project.canvasH) || 768);
    project.anchors = defaultAnchors(project.canvasW, project.canvasH);
  } else {
    ensureMouthAnchor(project.anchors);
    ensureBrowPupilAnchors(project.anchors);
    ensureEyeContours(project.anchors);
    ensureMouthLine(project.anchors);
    sanitizeRigContours(project.anchors);
  }
  if (!project.canvasW || !project.canvasH) {
    let w = 16;
    let h = 16;
    for (const l of project.layers) {
      w = Math.max(w, l.x + l.w);
      h = Math.max(h, l.y + l.h);
    }
    project.canvasW = Math.max(16, Math.round(w));
    project.canvasH = Math.max(16, Math.round(h));
  }
  ensureSkeleton(project);
  for (const l of project.layers) {
    if (!l.id) l.id = `layer_${Math.random().toString(36).slice(2, 8)}`;
    if (!l.group) l.group = 'body';
    if (typeof l.visible !== 'boolean') l.visible = true;
    if (typeof l.mask !== 'string') l.mask = '';
    if (typeof l.maskInvert !== 'boolean') l.maskInvert = false;
    if (!l.blend) l.blend = 'normal';
    if (typeof l.opacity !== 'number') l.opacity = 1;
    if (typeof l.depth !== 'number') l.depth = 0;
    if (typeof l.weight !== 'number') l.weight = 1;
    if (typeof l.part !== 'string') l.part = '';
    if (typeof l.locked !== 'boolean') l.locked = false;
    if (typeof l.solo !== 'boolean') l.solo = false;
  }
  normalizeProjectBounds(project);
  return project;
}
export async function saveStudioProject(project: SowStudioProject): Promise<void> {
  const plain = normalizeProject(project);
  const record: SowStudioRecord = {
    id: plain.id,
    name: plain.name || 'Untitled',
    updatedAt: Date.now(),
    project: plain,
  };
  try {
    await tx('readwrite', (s) => s.put(record));
  } catch (e) {
    const err = e as { name?: string; message?: string };
    if (err && err.name === 'QuotaExceededError') {
      throw new Error('Хранилище переполнено: удалите старые проекты или уменьшите текстуры');
    }
    throw e;
  }
}
export async function listStudioProjects(): Promise<SowStudioSummary[]> {
  const all = await tx('readonly', (s) => s.getAll());
  return (all as SowStudioRecord[])
    .filter((r) => r && r.project)
    .map((r) => ({
      id: r.id || r.project.id,
      name: r.name,
      updatedAt: r.updatedAt,
      layers: Array.isArray(r.project.layers) ? r.project.layers.length : 0,
    }))
    .sort((a, b) => b.updatedAt - a.updatedAt);
}
export async function loadStudioProject(id: string): Promise<SowStudioProject | null> {
  const rec = await tx('readonly', (s) => s.get(id));
  const r = rec as unknown as SowStudioRecord | undefined;
  if (!r || !r.project) return null;
  try {
    return normalizeProject(r.project);
  } catch {
    return null;
  }
}
export async function loadStudioProjectByName(name: string): Promise<SowStudioProject | null> {
  const rec = await tx('readonly', (s) => s.index('name').get(name));
  const r = rec as unknown as SowStudioRecord | undefined;
  if (!r || !r.project) return null;
  try {
    return normalizeProject(r.project);
  } catch {
    return null;
  }
}
export async function projectNameExists(name: string): Promise<boolean> {
  if (!name) return false;
  const count = await tx('readonly', (s) => s.index('name').count(name));
  return count > 0;
}
export async function uniqueProjectName(base: string): Promise<string> {
  const clean = base.trim() || 'Untitled';
  if (!(await projectNameExists(clean))) return clean;
  for (let i = 2; i < 1000; i++) {
    const candidate = `${clean} (${i})`;
    if (!(await projectNameExists(candidate))) return candidate;
  }
  return `${clean} ${Date.now()}`;
}
async function renameProjectVersions(oldName: string, nextName: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const t = db.transaction(VERSIONS, 'readwrite');
    const idx = t.objectStore(VERSIONS).index('projectName');
    const cur = idx.openCursor(oldName);
    cur.onsuccess = () => {
      const c = cur.result;
      if (!c) return;
      const value = c.value as SowStudioVersionRecord;
      c.update({ ...value, projectName: nextName, project: { ...value.project, name: nextName } });
      c.continue();
    };
    t.oncomplete = () => { db.close(); resolve(); };
    t.onerror = () => { db.close(); reject(t.error || new Error('indexedDB transaction failed')); };
    t.onabort = () => { db.close(); reject(t.error || new Error('indexedDB transaction aborted')); };
  });
}
export async function deleteStudioProject(id: string): Promise<void> {
  const db = await openDb();
  const record = await new Promise<SowStudioRecord | undefined>((resolve, reject) => {
    const t = db.transaction(STORE, 'readonly');
    const req = t.objectStore(STORE).get(id);
    req.onsuccess = () => resolve(req.result as SowStudioRecord | undefined);
    req.onerror = () => reject(req.error || new Error('indexedDB request failed'));
  });
  if (!record) {
    try { db.close(); } catch {}
    return;
  }
  await new Promise<void>((resolve, reject) => {
    const t = db.transaction([STORE, VERSIONS], 'readwrite');
    t.objectStore(STORE).delete(id);
    const idx = t.objectStore(VERSIONS).index('projectName');
    const cur = idx.openCursor(record.name);
    cur.onsuccess = () => {
      const c = cur.result;
      if (!c) return;
      c.delete();
      c.continue();
    };
    t.oncomplete = () => { db.close(); resolve(); };
    t.onerror = () => { db.close(); reject(t.error || new Error('indexedDB transaction failed')); };
    t.onabort = () => { db.close(); reject(t.error || new Error('indexedDB transaction aborted')); };
  });
  await neuralDraft(id,null).catch(()=>{});
}
export type RenameStudioResult = 'ok' | 'missing' | 'exists';
export async function renameStudioProject(id: string, nextName: string): Promise<RenameStudioResult> {
  if (!id || !nextName) return 'missing';
  const project = await loadStudioProject(id);
  if (!project) return 'missing';
  if (project.name === nextName) return 'ok';
  if (await projectNameExists(nextName)) return 'exists';
  const oldName = project.name;
  project.name = nextName;
  await saveStudioProject(project);
  await renameProjectVersions(oldName, nextName);
  return 'ok';
}
export interface SowStudioVersionRecord {
  id: string;
  projectName: string;
  label: string;
  updatedAt: number;
  project: SowStudioProject;
}
const MAX_VERSIONS_PER_PROJECT = 12;
export async function listStudioVersions(projectName: string): Promise<SowStudioVersionSummary[]> {
  const records = await new Promise<SowStudioVersionRecord[]>((resolve, reject) => {
    openDb().then(
      (db) => {
        try {
          const t = db.transaction(VERSIONS, 'readonly');
          const req = t.objectStore(VERSIONS).index('projectName').getAll(projectName);
          req.onsuccess = () => resolve((req.result || []) as SowStudioVersionRecord[]);
          req.onerror = () => reject(req.error || new Error('indexedDB request failed'));
          t.oncomplete = () => db.close();
          t.onerror = () => {
            db.close();
            reject(t.error || new Error('indexedDB transaction failed'));
          };
        } catch (e) {
          db.close();
          reject(e);
        }
      },
      reject,
    );
  });
  return records
    .filter((r) => r && r.project)
    .map((r) => ({
      id: r.id,
      projectName: r.projectName,
      label: r.label || '',
      updatedAt: r.updatedAt,
      layers: Array.isArray(r.project.layers) ? r.project.layers.length : 0,
    }))
    .sort((a, b) => b.updatedAt - a.updatedAt);
}
export async function listStudioVersionRecords(): Promise<SowStudioVersionRecord[]> {
  const records = await new Promise<SowStudioVersionRecord[]>((resolve, reject) => {
    openDb().then(
      (db) => {
        try {
          const t = db.transaction(VERSIONS, 'readonly');
          const req = t.objectStore(VERSIONS).getAll();
          req.onsuccess = () => resolve((req.result || []) as SowStudioVersionRecord[]);
          req.onerror = () => reject(req.error || new Error('indexedDB request failed'));
          t.oncomplete = () => db.close();
          t.onerror = () => {
            db.close();
            reject(t.error || new Error('indexedDB transaction failed'));
          };
        } catch (e) {
          db.close();
          reject(e);
        }
      },
      reject,
    );
  });
  return records.filter((r) => r && r.project);
}
export async function saveStudioVersionRecord(record: SowStudioVersionRecord): Promise<void> {
  const normalized: SowStudioVersionRecord = {
    ...record,
    project: normalizeProject(record.project),
  };
  await txStore(VERSIONS, 'readwrite', (s) => s.put(normalized));
}
export async function createStudioVersion(project: SowStudioProject, label?: string): Promise<SowStudioVersionSummary> {
  const plain = normalizeProject(project);
  const id = `v_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const projectName = plain.name || 'Untitled';
  const record: SowStudioVersionRecord = {
    id,
    projectName,
    label: label || '',
    updatedAt: Date.now(),
    project: plain,
  };
  await txStore(VERSIONS, 'readwrite', (s) => s.put(record));
  const versions = await listStudioVersions(projectName);
  for (const stale of versions.slice(MAX_VERSIONS_PER_PROJECT)) {
    await deleteStudioVersion(stale.id);
  }
  return {
    id: record.id,
    projectName,
    label: record.label,
    updatedAt: record.updatedAt,
    layers: plain.layers.length,
  };
}
export async function loadStudioVersion(id: string): Promise<SowStudioProject | null> {
  const rec = await txStore(VERSIONS, 'readonly', (s) => s.get(id));
  const r = rec as unknown as SowStudioVersionRecord | undefined;
  if (!r || !r.project) return null;
  try {
    return normalizeProject(r.project);
  } catch {
    return null;
  }
}
export async function deleteStudioVersion(id: string): Promise<void> {
  await txStore(VERSIONS, 'readwrite', (s) => s.delete(id));
}
