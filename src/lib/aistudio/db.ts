import type { StudioDraft, StudioVersion } from './types';

const DB_NAME = 'sow-ai-studio';
const DB_VERSION = 2;
const DRAFTS = 'drafts';
const VERSIONS = 'versions';
export const STUDIO_VERSION_LIMIT = 30;

function ensureIndex(store: IDBObjectStore, name: string, keyPath: string): void {
  if (!store.indexNames.contains(name)) {
    store.createIndex(name, keyPath, { unique: false });
  }
}

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined';
}

function toPlain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      const upgrade = req.transaction;
      if (!upgrade) return;
      const drafts = db.objectStoreNames.contains(DRAFTS)
        ? upgrade.objectStore(DRAFTS)
        : db.createObjectStore(DRAFTS, { keyPath: 'id' });
      ensureIndex(drafts, 'updatedAt', 'updatedAt');
      const versions = db.objectStoreNames.contains(VERSIONS)
        ? upgrade.objectStore(VERSIONS)
        : db.createObjectStore(VERSIONS, { keyPath: 'id' });
      ensureIndex(versions, 'draftId', 'draftId');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open AI Studio database'));
  });
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('AI Studio transaction failed'));
    tx.onabort = () => reject(tx.error || new Error('AI Studio transaction aborted'));
  });
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('AI Studio request failed'));
  });
}

export async function listStudioDrafts(): Promise<StudioDraft[]> {
  if (!hasIndexedDb()) return [];
  const db = await openDb();
  try {
    const tx = db.transaction(DRAFTS, 'readonly');
    const rows = await requestResult(tx.objectStore(DRAFTS).getAll() as IDBRequest<StudioDraft[]>);
    await transactionDone(tx);
    return rows.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  } finally {
    db.close();
  }
}

export async function getStudioDraft(id: string): Promise<StudioDraft | null> {
  if (!hasIndexedDb() || !id) return null;
  const db = await openDb();
  try {
    const tx = db.transaction(DRAFTS, 'readonly');
    const row = await requestResult(tx.objectStore(DRAFTS).get(id) as IDBRequest<StudioDraft | undefined>);
    await transactionDone(tx);
    return row ?? null;
  } finally {
    db.close();
  }
}

export async function putStudioDrafts(drafts: readonly StudioDraft[]): Promise<void> {
  if (!hasIndexedDb()) throw new Error('IndexedDB is unavailable');
  const db = await openDb();
  try {
    const tx = db.transaction(DRAFTS, 'readwrite');
    for (const draft of drafts) tx.objectStore(DRAFTS).put(toPlain(draft));
    await transactionDone(tx);
  } finally {
    db.close();
  }
}

export async function deleteStudioDrafts(ids: readonly string[]): Promise<void> {
  if (!ids.length) return;
  if (!hasIndexedDb()) throw new Error('IndexedDB is unavailable');
  const db = await openDb();
  try {
    const tx = db.transaction([DRAFTS, VERSIONS], 'readwrite');
    const versions = tx.objectStore(VERSIONS);
    const index = versions.index('draftId');
    for (const id of ids) {
      tx.objectStore(DRAFTS).delete(id);
      const request = index.getAllKeys(id);
      request.onsuccess = () => {
        for (const key of request.result) versions.delete(key);
      };
    }
    await transactionDone(tx);
  } finally {
    db.close();
  }
}

export async function listStudioVersions(draftId: string): Promise<StudioVersion[]> {
  if (!hasIndexedDb() || !draftId) return [];
  const db = await openDb();
  try {
    const tx = db.transaction(VERSIONS, 'readonly');
    const index = tx.objectStore(VERSIONS).index('draftId');
    const rows = await requestResult(index.getAll(IDBKeyRange.only(draftId)) as IDBRequest<StudioVersion[]>);
    await transactionDone(tx);
    return rows.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  } finally {
    db.close();
  }
}

export async function listAllStudioVersions(): Promise<StudioVersion[]> {
  if (!hasIndexedDb()) return [];
  const db = await openDb();
  try {
    const tx = db.transaction(VERSIONS, 'readonly');
    const rows = await requestResult(tx.objectStore(VERSIONS).getAll() as IDBRequest<StudioVersion[]>);
    await transactionDone(tx);
    return rows.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  } finally {
    db.close();
  }
}

export async function replaceStudioData(
  drafts: StudioDraft[],
  versions: StudioVersion[],
): Promise<void> {
  if (!hasIndexedDb()) throw new Error('IndexedDB is unavailable');
  const db = await openDb();
  try {
    const tx = db.transaction([DRAFTS, VERSIONS], 'readwrite');
    const draftStore = tx.objectStore(DRAFTS);
    const versionStore = tx.objectStore(VERSIONS);
    draftStore.clear();
    versionStore.clear();
    for (const draft of drafts) draftStore.put(toPlain(draft));
    for (const version of versions) versionStore.put(toPlain(version));
    await transactionDone(tx);
  } finally {
    db.close();
  }
}

export async function putStudioVersion(version: StudioVersion): Promise<void> {
  if (!hasIndexedDb()) throw new Error('IndexedDB is unavailable');
  const db = await openDb();
  try {
    const tx = db.transaction(VERSIONS, 'readwrite');
    tx.objectStore(VERSIONS).put(toPlain(version));
    await transactionDone(tx);
  } finally {
    db.close();
  }
}

export async function deleteStudioVersion(id: string): Promise<void> {
  if (!hasIndexedDb() || !id) return;
  const db = await openDb();
  try {
    const tx = db.transaction(VERSIONS, 'readwrite');
    tx.objectStore(VERSIONS).delete(id);
    await transactionDone(tx);
  } finally {
    db.close();
  }
}

export async function pruneStudioVersions(draftId: string, limit = STUDIO_VERSION_LIMIT): Promise<number> {
  const versions = await listStudioVersions(draftId);
  const extra = versions.slice(Math.max(1, limit));
  if (extra.length === 0) return 0;
  const db = await openDb();
  try {
    const tx = db.transaction(VERSIONS, 'readwrite');
    for (const version of extra) tx.objectStore(VERSIONS).delete(version.id);
    await transactionDone(tx);
    return extra.length;
  } finally {
    db.close();
  }
}

export async function deleteStudioDatabase(): Promise<void> {
  if (!hasIndexedDb()) return;
  await new Promise<void>((resolve, reject) => {
    const req = indexedDB.deleteDatabase(DB_NAME);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error || new Error('Failed to delete AI Studio database'));
    req.onblocked = () => resolve();
  });
}
