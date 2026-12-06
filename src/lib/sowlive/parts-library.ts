export interface LibraryPartSummary {
  id: string;
  name: string;
  tags: string[];
  license: string;
  createdAt: number;
  preview: string;
}

export interface LibraryPartRecord extends LibraryPartSummary {
  package: string;
}

const DB_NAME = 'sow-live-parts';
const DB_VERSION = 1;
const STORE = 'parts';
const MAX_PART_BYTES = 12 * 1024 * 1024;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: 'id' });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('parts library open failed'));
  });
}

function tx<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    openDb().then((db) => {
      try {
        const t = db.transaction(STORE, mode);
        const req = run(t.objectStore(STORE));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || new Error('parts library request failed'));
        t.oncomplete = () => db.close();
        t.onerror = () => {
          db.close();
          reject(t.error || new Error('parts library transaction failed'));
        };
      } catch (e) {
        db.close();
        reject(e);
      }
    }, reject);
  });
}

function normalizeTags(tags: string[]): string[] {
  return [...new Set((tags || []).map((t) => String(t).trim().toLowerCase()).filter(Boolean))].slice(0, 12);
}

export async function savePartToLibrary(
  packageJson: string,
  meta: { name?: string; tags?: string[]; license?: string },
): Promise<LibraryPartSummary> {
  if (!packageJson || packageJson.length > MAX_PART_BYTES) throw new Error('part is too large');
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(packageJson) as Record<string, unknown>;
  } catch {
    throw new Error('invalid part package');
  }
  if (raw.format !== 'sowpart' || typeof raw.imagePngBase64 !== 'string') {
    throw new Error('invalid part package');
  }
  const mime = typeof raw.mimeType === 'string' ? raw.mimeType : 'image/png';
  const id = `part_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const record: LibraryPartRecord = {
    id,
    name: String(meta.name || raw.id || 'part').slice(0, 64),
    tags: normalizeTags(meta.tags || []),
    license: String(meta.license || '').slice(0, 64),
    createdAt: Date.now(),
    preview: `data:${mime};base64,${raw.imagePngBase64}`,
    package: packageJson,
  };
  await tx('readwrite', (store) => store.put(record));
  const { package: _package, ...summary } = record;
  return summary;
}

export async function listLibraryParts(): Promise<LibraryPartSummary[]> {
  const records = await tx<LibraryPartRecord[]>('readonly', (store) => store.getAll());
  return records
    .filter((r) => r && typeof r.package === 'string')
    .map(({ package: _package, ...summary }) => summary)
    .sort((a, b) => b.createdAt - a.createdAt);
}

export async function getLibraryPart(id: string): Promise<LibraryPartRecord | null> {
  const rec = await tx<LibraryPartRecord | undefined>('readonly', (store) => store.get(id));
  return rec && typeof rec.package === 'string' ? rec : null;
}

export async function deleteLibraryPart(id: string): Promise<void> {
  await tx('readwrite', (store) => store.delete(id));
}
