export interface ToolCallingDiskShape {
  enableToolCalling: boolean;
  enabledTools: Record<string, boolean>;
  enableMcp: boolean;
  mcpServerUrl: string;
  companion_require_approval?: boolean;
  toolPermissions?: Record<string, string>;
  actionPermissions?: Record<string, boolean>;
  appAliases?: Record<string, string>;
  appPinned?: string[];
  appPinnedNames?: Record<string, string>;
  appBlocked?: string[];
  searxng_url?: string;
  searxng_public?: boolean;
}
const BOOL_KEYS = ['enableToolCalling', 'enableMcp'] as const;
const PERMISSION_LEVELS = ['auto', 'ask', 'deny'] as const;
type PermissionLevel = (typeof PERMISSION_LEVELS)[number];
function cleanPermissions(raw: unknown): Record<string, PermissionLevel> {
  const out: Record<string, PermissionLevel> = {};
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      if (!k) continue;
      if (PERMISSION_LEVELS.includes(v as PermissionLevel)) {
        out[k] = v as PermissionLevel;
      } else {
        out[k] = 'ask';
      }
    }
  }
  return out;
}
function cleanActionPermissions(raw: unknown): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      if (k && typeof v === 'boolean') out[k] = v;
    }
  }
  return out;
}
function cleanStringMap(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      const key = String(k || '').trim();
      const val = String(v ?? '').trim();
      if (key && val) out[key] = val;
    }
  }
  return out;
}
function cleanIdList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const v of raw) {
    if (typeof v !== 'string') continue;
    const id = v.trim();
    if (id && !seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  return out;
}
function cleanTools(raw: unknown): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      if (typeof k === 'string' && k) out[k] = v === true || v === 1 || v === 'true';
    }
  }
  return out;
}
export function serializeToolsForDisk(tools: ToolCallingDiskShape): Record<string, unknown> {
  return {
    tool_calling: {
      enableToolCalling: !!tools.enableToolCalling,
      enabledTools: { ...(tools.enabledTools || {}) },
      enableMcp: !!tools.enableMcp,
      mcpServerUrl: String(tools.mcpServerUrl || ''),
      companion_require_approval: tools.companion_require_approval === true,
      toolPermissions: cleanPermissions(tools.toolPermissions),
      actionPermissions: cleanActionPermissions(tools.actionPermissions),
      appAliases: cleanStringMap(tools.appAliases),
      appPinned: cleanIdList(tools.appPinned),
      appPinnedNames: cleanStringMap((tools as any).appPinnedNames),
      appBlocked: cleanIdList(tools.appBlocked),
      searxng_url: String(tools.searxng_url || ''),
      searxng_public: tools.searxng_public !== false,
    },
  };
}
export function applyToolsFromDisk<T extends ToolCallingDiskShape>(
  tools: T,
  ms: Record<string, any>,
): { tools: T; applied: number } {
  if (!ms || typeof ms !== 'object') return { tools, applied: 0 };
  const src = ms.tool_calling;
  if (!src || typeof src !== 'object') return { tools, applied: 0 };
  let applied = 0;
  const s = src as Record<string, unknown>;
  for (const k of BOOL_KEYS) {
    if (s[k] !== undefined) {
      (tools as Record<string, unknown>)[k] = s[k] === true || s[k] === 1 || s[k] === 'true';
      applied++;
    }
  }
  if (s.enabledTools !== undefined) {
    tools.enabledTools = { ...tools.enabledTools, ...cleanTools(s.enabledTools) };
    applied++;
  }
  if (typeof s.mcpServerUrl === 'string' || typeof s.mcpServerUrl === 'number') {
    tools.mcpServerUrl = String(s.mcpServerUrl);
    applied++;
  }
  if ('companion_require_approval' in s) {
    (tools as Record<string, unknown>).companion_require_approval =
      s.companion_require_approval !== false;
    applied++;
  }
  if (s.toolPermissions !== undefined) {
    tools.toolPermissions = { ...(tools.toolPermissions || {}), ...cleanPermissions(s.toolPermissions) };
    applied++;
  }
  if (s.actionPermissions !== undefined) {
    tools.actionPermissions = {
      ...(tools.actionPermissions || {}),
      ...cleanActionPermissions(s.actionPermissions),
    };
    applied++;
  }
  if (s.appAliases !== undefined) {
    tools.appAliases = {
      ...(tools.appAliases || {}),
      ...cleanStringMap(s.appAliases),
    };
    applied++;
  }
  if (s.appPinned !== undefined) {
    tools.appPinned = cleanIdList(s.appPinned);
    applied++;
  }
  if ((s as any).appPinnedNames !== undefined) {
    (tools as any).appPinnedNames = cleanStringMap((s as any).appPinnedNames);
    applied++;
  }
  if (s.appBlocked !== undefined) {
    tools.appBlocked = cleanIdList(s.appBlocked);
    applied++;
  }
  if (typeof s.searxng_url === 'string' || typeof s.searxng_url === 'number') {
    tools.searxng_url = String(s.searxng_url);
    applied++;
  }
  if (s.searxng_public !== undefined) {
    tools.searxng_public = s.searxng_public !== false;
    applied++;
  }
  return { tools, applied };
}
