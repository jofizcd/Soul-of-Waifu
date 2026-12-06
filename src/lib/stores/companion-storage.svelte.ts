const memoryStore = new Map<string, string>();
export const companionStorage = {
  get(key: string): string | null {
    try {
      if (typeof localStorage !== 'undefined') return localStorage.getItem(key);
    } catch (err) {
      console.warn(`[CompanionStorage] read failed for ${key}:`, err);
    }
    return memoryStore.has(key) ? memoryStore.get(key)! : null;
  },
  set(key: string, value: string): void {
    memoryStore.set(key, value);
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(key, value);
    } catch (err) {
      console.warn(`[CompanionStorage] write failed for ${key}:`, err);
    }
  },
  remove(key: string): void {
    memoryStore.delete(key);
    try {
      if (typeof localStorage !== 'undefined') localStorage.removeItem(key);
    } catch (err) {
      console.warn(`[CompanionStorage] remove failed for ${key}:`, err);
    }
  },
};
