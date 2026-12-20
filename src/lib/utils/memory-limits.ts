export const memoryTasks = ['router','profiler','archivist','reflection','diary'] as const;
export type MemoryTask = typeof memoryTasks[number];
export type MemoryLimits = Record<MemoryTask, number | null>;
export const memoryFloors = {router:2048, profiler:2048, archivist:1024, reflection:2048, diary:800};

export function normalizeLimits(raw?: unknown): MemoryLimits {
  const values = {} as MemoryLimits;
  for (const task of memoryTasks) {
    const n = (raw as Partial<MemoryLimits> | null)?.[task];
    values[task] = typeof n === 'number' && Number.isSafeInteger(n) && n > 0 ? n : null;
  }
  return values;
}

export function memoryLimit(task: MemoryTask, limits: MemoryLimits, configured: number, context: number, manual = false) {
  const windowSize = context > 0 ? context : Number.MAX_SAFE_INTEGER;
  const requested = limits[task];
  if (requested != null) return Math.min(requested, windowSize);
  const base = Number.isFinite(configured) && configured > 0 ? Math.floor(configured) : 4096;
  const legacy = Math.max(base, memoryFloors[task]);
  return manual ? legacy : Math.min(legacy, Math.max(256, Math.floor(windowSize / 4)));
}
