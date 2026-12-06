import type { SoulStageScene, StageSessionState, StageSnapshot } from '../schema/contracts';
import {
  STORAGE_KEY_STAGE_SCENES,
  STORAGE_KEY_STAGE_FOLDERS,
  STORAGE_KEY_STAGE_SESSION,
  MAX_CHECKPOINTS_RING,
} from '../schema/constants';
import {
  isTauri,
  loadStageScenesFile,
  saveStageScenesFile,
  loadStageFoldersFile,
  saveStageFoldersFile,
  loadStageSessionFile,
  saveStageSessionFile,
  deleteStageSessionFile,
} from '../../ipc';
import { migrateSceneV1toV2, migrateSessionV3toV5 } from '../schema/migrations';
import { appLogger } from '../../utils/logger';
export interface StageStorage {
  isDesktopFileMode(): boolean;
  listScenes(): Promise<Record<string, SoulStageScene>>;
  loadScene(id: string): Promise<SoulStageScene | null>;
  saveScene(scene: SoulStageScene): Promise<void>;
  deleteScene(id: string): Promise<void>;
  loadSession(sceneId: string): Promise<StageSessionState | null>;
  saveSession(session: StageSessionState): Promise<void>;
  deleteSession(sceneId: string): Promise<void>;
  loadFolders(): Promise<Record<string, string[]>>;
  saveFolders(folders: Record<string, string[]>): Promise<void>;
}
export interface CorruptSessionBackup {
  id: string;
  sceneId: string;
  createdAt: number;
  storage: 'file' | 'local';
}
const CORRUPT_INDEX_KEY = 'sow_stage_corrupt_index_v1';
const CORRUPT_PREFIX = `${STORAGE_KEY_STAGE_SESSION}_corrupt_`;

function readCorruptIndex(): CorruptSessionBackup[] {
  const raw = safeLocalStorageGet<unknown>(CORRUPT_INDEX_KEY, []);
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((x): x is CorruptSessionBackup =>
      !!x && typeof x === 'object' &&
      typeof (x as any).id === 'string' &&
      typeof (x as any).sceneId === 'string' &&
      typeof (x as any).createdAt === 'number')
    .map((x) => ({
      id: x.id,
      sceneId: x.sceneId,
      createdAt: x.createdAt,
      storage: x.storage === 'file' ? 'file' : 'local',
    }));
}

function writeCorruptIndex(list: CorruptSessionBackup[]): void {
  safeLocalStorageSet(CORRUPT_INDEX_KEY, list.slice(0, 30));
}

function rememberCorruptBackup(entry: CorruptSessionBackup): void {
  const list = readCorruptIndex().filter((b) => b.id !== entry.id);
  list.unshift(entry);
  writeCorruptIndex(list);
}
function safeLocalStorageGet<T>(key: string, fallback: T): T {
  if (typeof localStorage === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}
function safeLocalStorageSet(key: string, value: any): boolean {
  if (typeof localStorage === 'undefined') return false;
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (err) {
    appLogger.warn('StageStorage', `Failed to save key "${key}": ${String((err as Error)?.message || err).slice(0, 200)}`);
    return false;
  }
}

function safeLocalStorageRemove(key: string): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(key);
  } catch {}
}


export const SNAPSHOT_STORAGE_BUDGET_CHARS = 1_200_000;

const STORAGE_CHECKPOINT_KEEP = Math.min(MAX_CHECKPOINTS_RING, 4);


function safeSize(value: unknown): number {
  try {
    return JSON.stringify(value)?.length ?? 0;
  } catch {
    const seen = new WeakSet<object>();
    try {
      return JSON.stringify(value, (_k, v) => {
        if (typeof v === 'object' && v !== null) {
          if (seen.has(v as object)) return '[cycle]';
          seen.add(v as object);
        }
        return v;
      })?.length ?? 0;
    } catch {
      return 50_000;
    }
  }
}


function trimSnapshotsByBudget(snapshots: StageSnapshot[], budget: number): StageSnapshot[] {
  const trimmed: StageSnapshot[] = [];
  let used = 0;
  for (let i = snapshots.length - 1; i >= 0; i--) {
    const snap = snapshots[i];
    const size = safeSize(snap);
    if (used + size > budget && trimmed.length > 0) break;
    trimmed.unshift(snap);
    used += size;
  }
  return trimmed;
}


export function slimSessionForStorage(session: StageSessionState): StageSessionState {
  const checkpoints = (session.checkpoints || [])
    .slice(-STORAGE_CHECKPOINT_KEEP)
    .map((cp) => ({
      ...cp,
      snapshot: cp.snapshot
        ? { ...cp.snapshot, chatLog: (cp.snapshot.chatLog || []).slice(-40) }
        : cp.snapshot,
    }));
  const snapshots = trimSnapshotsByBudget(
    (session.snapshots || []).map((snap) => ({
      ...snap,
      state: snap.state ? { ...snap.state, chatLog: (snap.state.chatLog || []).slice(-60) } : snap.state,
    })),
    SNAPSHOT_STORAGE_BUDGET_CHARS,
  );
  const rawChat = session.chatLog || [];
  const trimmedChat = rawChat.slice(-150);
  const droppedCount = rawChat.length - trimmedChat.length;
  const nextSummary = session.summary
    ? {
        ...session.summary,
        covered_until: Math.max(0, (session.summary.covered_until ?? 0) - droppedCount),
      }
    : session.summary;
  const nextMirrorCursor = session.soulMirrorCursor != null
    ? Math.max(0, session.soulMirrorCursor - droppedCount)
    : session.soulMirrorCursor;

  return {
    ...session,
    chatLog: trimmedChat,
    summary: nextSummary,
    soulMirrorCursor: nextMirrorCursor,
    diagnostics: (session.diagnostics || []).slice(-40),
    rawGmLog: (session.rawGmLog || []).slice(-5),
    snapshots,
    checkpoints,
  };
}

export class UniversalStageStorage implements StageStorage {
  private inMemoryScenes: Record<string, SoulStageScene> = {};
  private inMemorySessions: Record<string, StageSessionState> = {};
  private inMemoryFolders: Record<string, string[]> = {};
  private initialized = false;
  private initPromise: Promise<void> | null = null;
  private sessionWrites = new Map<string, Promise<void>>();
  lastSessionReadError: string | null = null;
  lastSessionRaw: string | null = null;

  isDesktopFileMode(): boolean {
    return isTauri();
  }

  async init(): Promise<void> {
    if (this.initialized) return;
    if (this.initPromise) return this.initPromise;
    this.initPromise = this.loadAll();
    try {
      await this.initPromise;
    } finally {
      this.initPromise = null;
    }
  }

  private async loadAll(): Promise<void> {
    if (isTauri()) {
      try {
        const rawJson = await loadStageScenesFile();
        const parsed = JSON.parse(rawJson || '{}');
        for (const [id, s] of Object.entries(parsed)) {
          this.inMemoryScenes[id] = migrateSceneV1toV2(s);
        }
      } catch (e) {
        appLogger.warn('StageStorage', `Failed to load scenes from disk: ${String((e as Error)?.message || e)}`);
      }

      try {
        const rawFolders = await loadStageFoldersFile();
        this.inMemoryFolders = JSON.parse(rawFolders || '{}');
      } catch (e) {
        appLogger.warn('StageStorage', `Failed to load folders from disk: ${String((e as Error)?.message || e)}`);
      }
    } else {
      this.inMemoryFolders = safeLocalStorageGet<Record<string, string[]>>(STORAGE_KEY_STAGE_FOLDERS, {});
      const rawScenes = safeLocalStorageGet<Record<string, any>>(STORAGE_KEY_STAGE_SCENES, {});
      for (const [id, s] of Object.entries(rawScenes)) {
        this.inMemoryScenes[id] = migrateSceneV1toV2(s);
      }
    }
    this.initialized = true;
  }

  async listScenes(): Promise<Record<string, SoulStageScene>> {
    await this.init();
    return { ...this.inMemoryScenes };
  }

  async loadScene(id: string): Promise<SoulStageScene | null> {
    await this.init();
    return this.inMemoryScenes[id] || null;
  }

  private liveSceneIndex(): Record<string, SoulStageScene> {
    const merged: Record<string, SoulStageScene> = {};
    for (const [id, s] of Object.entries(this.inMemoryScenes)) merged[id] = s;
    if (!isTauri()) {
      const disk = safeLocalStorageGet<Record<string, SoulStageScene>>(STORAGE_KEY_STAGE_SCENES, {});
      for (const [id, s] of Object.entries(disk || {})) {
        if (s && typeof s === 'object') merged[id] = s;
      }
    }
    return merged;
  }

  private async commitScenes(index: Record<string, SoulStageScene>): Promise<void> {
    this.inMemoryScenes = index;
    if (isTauri()) {
      await saveStageScenesFile(JSON.stringify(index, null, 2));
    } else {
      safeLocalStorageSet(STORAGE_KEY_STAGE_SCENES, index);
    }
  }

  async saveScene(scene: SoulStageScene): Promise<void> {
    await this.init();
    const index = this.liveSceneIndex();
    index[scene.id] = migrateSceneV1toV2(scene);
    await this.commitScenes(index);
  }


  async saveAllScenes(scenes: Record<string, SoulStageScene>): Promise<void> {
    await this.init();
    const migrated: Record<string, SoulStageScene> = {};
    for (const [id, scene] of Object.entries(scenes || {})) {
      migrated[id] = migrateSceneV1toV2(scene);
    }
    await this.commitScenes(migrated);
  }

  async deleteScene(id: string): Promise<void> {
    await this.init();
    const index = this.liveSceneIndex();
    delete index[id];
    await this.commitScenes(index);
    await this.deleteSession(id);
  }

  async loadSession(sceneId: string): Promise<StageSessionState | null> {
    await this.init();
    this.lastSessionReadError = null;
    this.lastSessionRaw = null;
    if (this.inMemorySessions[sceneId]) {
      return JSON.parse(JSON.stringify(this.inMemorySessions[sceneId]));
    }

    const scene = this.inMemoryScenes[sceneId];
    if (!scene) return null;

    if (isTauri()) {
      try {
        const rawStr = await loadStageSessionFile(sceneId);
        if (rawStr && rawStr.trim().length > 0) {
          const parsed = JSON.parse(rawStr);
          if (parsed && (parsed.sceneId === sceneId || !parsed.sceneId)) {
            const session = migrateSessionV3toV5(parsed, scene);
            this.inMemorySessions[sceneId] = session;
            return session;
          }
        }
      } catch (e) {
        this.lastSessionReadError = String((e as Error)?.message || e).slice(0, 200);
        try {
          this.lastSessionRaw = await loadStageSessionFile(sceneId);
        } catch {}
        appLogger.warn('StageStorage', `Failed to read disk session for ${sceneId}: ${this.lastSessionReadError}`);
      }
      return null;
    }

    const raw = safeLocalStorageGet<any>(`${STORAGE_KEY_STAGE_SESSION}_${sceneId}`, null) ||
      safeLocalStorageGet<any>(STORAGE_KEY_STAGE_SESSION, null);

    if (!raw || raw.sceneId !== sceneId) return null;

    try {
      const session = migrateSessionV3toV5(raw, scene);
      this.inMemorySessions[sceneId] = session;
      return session;
    } catch (err) {
      this.lastSessionReadError = String((err as Error)?.message || err).slice(0, 200);
      try {
        this.lastSessionRaw = JSON.stringify(raw);
      } catch {}
      appLogger.warn('StageStorage', `session ${sceneId} unreadable: ${this.lastSessionReadError}`);
      return null;
    }
  }

  async backupCorruptSession(sceneId: string, raw: string): Promise<string | null> {
    if (!raw) return null;
    const backupId = `${sceneId}_corrupt_${Date.now()}`;
    if (isTauri()) {
      try {
        await saveStageSessionFile(backupId, raw);
        rememberCorruptBackup({ id: backupId, sceneId, createdAt: Date.now(), storage: 'file' });
        return backupId;
      } catch {
        return null;
      }
    }
    const key = `${CORRUPT_PREFIX}${backupId}`;
    if (!safeLocalStorageSet(key, raw)) return null;
    rememberCorruptBackup({ id: backupId, sceneId, createdAt: Date.now(), storage: 'local' });
    return backupId;
  }

  listCorruptBackups(): CorruptSessionBackup[] {
    const indexed = readCorruptIndex();
    const byId = new Map(indexed.map((b) => [b.id, b]));
    if (!isTauri() && typeof localStorage !== 'undefined') {
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (!key || !key.startsWith(CORRUPT_PREFIX)) continue;
          const id = key.slice(CORRUPT_PREFIX.length);
          if (byId.has(id)) continue;
          const match = id.match(/^(.*)_corrupt_(\d+)$/);
          byId.set(id, {
            id,
            sceneId: match?.[1] || 'unknown',
            createdAt: match ? Number(match[2]) : 0,
            storage: 'local',
          });
        }
      } catch {}
    }
    return Array.from(byId.values()).sort((a, b) => b.createdAt - a.createdAt);
  }

  async readCorruptBackup(id: string): Promise<string | null> {
    if (!id) return null;
    const entry = readCorruptIndex().find((b) => b.id === id);
    if (isTauri() && entry?.storage === 'file') {
      try {
        return await loadStageSessionFile(id);
      } catch {
        return null;
      }
    }
    if (typeof localStorage !== 'undefined') {
      try {
        const raw = localStorage.getItem(`${CORRUPT_PREFIX}${id}`);
        if (raw) {
          try {
            const parsed = JSON.parse(raw);
            return typeof parsed === 'string' ? parsed : raw;
          } catch {
            return raw;
          }
        }
      } catch {}
    }
    if (isTauri()) {
      try {
        return await loadStageSessionFile(id);
      } catch {
        return null;
      }
    }
    return null;
  }

  async deleteCorruptBackup(id: string): Promise<void> {
    if (!id) return;
    const entry = readCorruptIndex().find((b) => b.id === id);
    writeCorruptIndex(readCorruptIndex().filter((b) => b.id !== id));
    if (isTauri() && entry?.storage === 'file') {
      try {
        await deleteStageSessionFile(id);
      } catch {}
    }
    safeLocalStorageRemove(`${CORRUPT_PREFIX}${id}`);
  }

  private enqueueSessionOp(sceneId: string, op: () => Promise<void>): Promise<void> {
    const previous = this.sessionWrites.get(sceneId) || Promise.resolve();
    const next = previous.catch(() => undefined).then(op);
    this.sessionWrites.set(sceneId, next);
    return next.finally(() => {
      if (this.sessionWrites.get(sceneId) === next) this.sessionWrites.delete(sceneId);
    });
  }

  async saveSession(session: StageSessionState): Promise<void> {
    await this.init();
    return this.enqueueSessionOp(session.sceneId, async () => {
      this.inMemorySessions[session.sceneId] = session;
      if (isTauri()) {
        await saveStageSessionFile(session.sceneId, JSON.stringify(session, null, 2));
      } else {
        const slim = slimSessionForStorage(session);
        safeLocalStorageSet(`${STORAGE_KEY_STAGE_SESSION}_${session.sceneId}`, slim);
        safeLocalStorageSet(STORAGE_KEY_STAGE_SESSION, slim);
      }
    });
  }

  async deleteSession(sceneId: string): Promise<void> {
    await this.init();
    return this.enqueueSessionOp(sceneId, async () => {
      delete this.inMemorySessions[sceneId];

      if (isTauri()) {
        await deleteStageSessionFile(sceneId);
      } else {
        safeLocalStorageRemove(`${STORAGE_KEY_STAGE_SESSION}_${sceneId}`);
        const activeRaw = safeLocalStorageGet<any>(STORAGE_KEY_STAGE_SESSION, null);
        if (activeRaw?.sceneId === sceneId) {
          safeLocalStorageRemove(STORAGE_KEY_STAGE_SESSION);
        }
      }
    });
  }

  async loadFolders(): Promise<Record<string, string[]>> {
    await this.init();
    return { ...this.inMemoryFolders };
  }

  async saveFolders(folders: Record<string, string[]>): Promise<void> {
    await this.init();
    this.inMemoryFolders = { ...folders };
    if (isTauri()) {
      void saveStageFoldersFile(JSON.stringify(folders, null, 2));
    } else {
      safeLocalStorageSet(STORAGE_KEY_STAGE_FOLDERS, this.inMemoryFolders);
    }
  }
}

export const stageStorage = new UniversalStageStorage();
