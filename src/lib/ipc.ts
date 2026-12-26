import { invoke } from '@tauri-apps/api/core';
import type {
  SettingsData,
  ApiKeysData,
  CharactersIndex,
  CharacterShard,
  ChubSearchResult,
  TagSuggestion,
  BotbooruAuthResult,
  SoulStageScene,
  AmbientTrackInfo,
  AmbientStatus,
  VrmServerStatus,
  RestoreResult,
  SafetySnapshotItem,
  LocalGgufModelItem,
  LocalServerStatus,
  LocalServerLaunchConfig,
  ImageGenResponse,
  VisualModelEntry,
  WebServerStatus,
  SoulRegistryResult,
  SharedLorebooksResult,
  SharedScenesResult,
  DiscordBotConfig,
  DiscordBotStatus,
  DiscordIncomingEvent,
  DiscordGuildInfo,
  DiscordChannelInfo,
  DiscordMemberInfo,
  DiscordMessageRecord,
} from './types/contracts';
export function isTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}
export async function invokeSafe<T>(cmd: string, args: Record<string, any> = {}, fallback: T): Promise<T> {
  if (!isTauri()) {
    return fallback;
  }
  try {
    return await invoke<T>(cmd, args);
  } catch (err) {
    console.warn(`[IPC] ${cmd} failed:`, err);
    return fallback;
  }
}


export async function getAppLogs(lines = 300): Promise<string[]> {
  if (!isTauri()) return [];
  try {
    return await invoke<string[]>('get_app_logs', { lines });
  } catch {
    return [];
  }
}


export async function getLogsDir(): Promise<string> {
  if (!isTauri()) return '';
  try {
    return await invoke<string>('get_logs_dir');
  } catch {
    return '';
  }
}


export async function openLogsDir(): Promise<string | null> {
  if (!isTauri()) return null;
  try {
    return await invoke<string>('open_logs_dir');
  } catch {
    return null;
  }
}


export async function clearAppLogs(): Promise<void> {
  if (!isTauri()) return;
  try {
    await invoke('clear_app_logs');
  } catch {}
}


export async function appendFrontendLog(level: string, target: string, message: string): Promise<void> {
  if (!isTauri()) return;
  try {
    await invoke('append_frontend_log', { level, target, message });
  } catch {}
}


export async function getSettings(): Promise<SettingsData | null> {
  if (!isTauri()) return null;
  return await invoke<SettingsData>('get_settings');
}

export async function saveSettings(settings: SettingsData): Promise<void> {
  if (!isTauri()) return;
  await invoke('save_settings', { settings });
}

export async function getApiKeys(): Promise<ApiKeysData | null> {
  if (!isTauri()) return null;
  return await invoke<ApiKeysData>('get_api_keys');
}

export async function saveApiKeys(keys: ApiKeysData): Promise<void> {
  if (!isTauri()) return;
  await invoke('save_api_keys', { keys });
}

export async function saveApiToken(key: string, value: string): Promise<void> {
  if (!isTauri()) return;
  await invoke('save_api_token', { key, value });
}

export async function getCharactersIndex(): Promise<CharactersIndex | null> {
  if (!isTauri()) return null;
  return await invoke<CharactersIndex>('get_characters_index');
}

export async function getCharacterShard(name: string): Promise<CharacterShard | null> {
  if (!isTauri()) return null;
  return await invoke<CharacterShard>('get_character_shard', { name });
}

export async function saveCharacterShard(name: string, data: CharacterShard): Promise<void> {
  if (!isTauri()) return;
  await invoke('save_character_shard', { name, data });
}

export async function renameCharacter(oldName: string, newName: string): Promise<void> {
  if (!isTauri()) return;
  await invoke('rename_character', { oldName, newName });
}

export async function deleteCharacter(name: string): Promise<void> {
  if (!isTauri()) return;
  await invoke('delete_character', { name });
}

export async function readAvatarDataUrl(path: string): Promise<string> {
  if (!isTauri()) return '';
  try {
    return await invoke<string>('read_avatar_data_url', { path });
  } catch {
    return '';
  }
}

export async function getAppRootDir(): Promise<string> {
  if (!isTauri()) return '';
  try {
    return await invoke<string>('get_app_root_dir');
  } catch {
    return '';
  }
}

let installRootPromise: Promise<string> | null = null;
export async function getInstallRootDir(): Promise<string> {
  if (!isTauri()) return '';
  if (!installRootPromise) {
    installRootPromise = invoke<string>('get_install_root_dir')
      .then((root) => (root || '').trim())
      .catch(() => '')
      .then((root) => root || getAppRootDir());
  }
  return installRootPromise;
}

export function makePortableStoredPath(path: string, root: string): string {
  const value = (path || '').trim();
  if (!value || !root.trim()) return value;
  if (value.startsWith('{app}')) return value;
  const norm = (s: string) => s.replace(/\\/g, '/').replace(/\/+$/, '');
  const base = norm(root);
  const target = norm(value);
  if (!base) return value;
  const fold = /^[a-zA-Z]:[\\/]/.test(root) || root.startsWith('\\\\');
  const cmpBase = fold ? base.toLowerCase() : base;
  const cmpTarget = fold ? target.toLowerCase() : target;
  if (cmpTarget === cmpBase) return '{app}';
  if (cmpTarget.startsWith(`${cmpBase}/`)) {
    return `{app}/${target.slice(base.length + 1)}`;
  }
  return value;
}

export function resolveStoredPath(path: string, root: string): string {
  const value = (path || '').trim();
  if (!value.startsWith('{app}')) return value;
  if (!root.trim()) return value;
  const rel = value.slice('{app}'.length).replace(/^[\\/]+/, '').replace(/\\/g, '/');
  return `${root.replace(/\\/g, '/').replace(/\/+$/, '')}/${rel}`;
}

export async function resolveStoredPathAsync(path: string, fallbackRoot = ''): Promise<string> {
  const value = (path || '').trim();
  if (!value) return '';
  if (isTauri()) {
    try {
      const resolved = await invoke<string>('resolve_stored_path', { path: value });
      if (resolved) return resolved;
    } catch {}
  }
  return value.startsWith('{app}')
    ? resolveStoredPath(value, fallbackRoot || await getInstallRootDir())
    : value;
}

export async function branchChat(
  charName: string,
  sourceChatId: string,
  forkMsgId?: string,
  newName?: string,
): Promise<string> {
  if (!isTauri()) {
    return `${sourceChatId}_fork_${Date.now()}`;
  }
  return await invoke<string>('branch_chat', {
    charName,
    sourceChatId,
    forkMsgId: forkMsgId || null,
    newName: newName || null,
  });
}

export async function mutateVariables(
  charName: string,
  chatId: string,
  updates: Record<string, any>,
  operation?: string,
): Promise<Record<string, any>> {
  if (!isTauri()) return updates;
  return await invoke<Record<string, any>>('mutate_variables', {
    charName,
    chatId,
    updates,
    operation: operation || null,
  });
}

export async function deleteChatMessage(
  charName: string,
  messageId: string,
  chatId?: string,
): Promise<boolean> {
  if (!isTauri()) return false;
  return await invoke<boolean>('delete_chat_message', {
    charName,
    chatId: chatId || null,
    messageId,
  });
}

export interface AppendChatMessageParams {
  charName: string;
  chatId?: string;
  authorName: string;
  isUser: boolean;
  text: string;
  messageId?: string;
  thought?: string;
  emotion?: string;
  timestamp?: number;
  variablesStateBefore?: Record<string, any>;
  extra?: Record<string, any>;
}

export async function summarizeChat(
  charName: string,
  chatId?: string,
  overwrite?: string,
  coveredUntil?: number,
): Promise<string> {
  if (!isTauri()) return overwrite ?? '';
  return await invoke<string>('summarize_chat', {
    charName,
    chatId: chatId || null,
    overwrite: overwrite ?? null,
    coveredUntil: coveredUntil ?? null,
  });
}

export async function setMessageExtra(
  charName: string,
  messageId: string,
  key: string,
  value: any,
  chatId?: string,
): Promise<void> {
  if (!isTauri()) return;
  await invoke('set_message_extra', {
    charName,
    chatId: chatId || null,
    messageId,
    key,
    value,
  });
}


export async function backfillMessageTimestamps(
  charName: string,
  chatId?: string,
): Promise<number> {
  if (!isTauri()) return 0;
  try {
    return await invoke<number>('backfill_message_timestamps', {
      charName,
      chatId: chatId || null,
    });
  } catch {
    return 0;
  }
}

export async function setChatAuthorNotes(
  charName: string,
  content: string,
  depth: number,
  chatId?: string,
): Promise<void> {
  if (!isTauri()) return;
  await invoke('set_chat_author_notes', {
    charName,
    chatId: chatId || null,
    content,
    depth,
  });
}

export async function countTokensExact(text: string): Promise<number | null> {
  if (!isTauri()) return null;
  try {
    return await invoke<number>('count_tokens', { text });
  } catch {
    return null;
  }
}

export async function appendChatMessage(
  params: AppendChatMessageParams,
): Promise<import('./types/contracts').ShardChatMessage | null> {
  if (!isTauri()) return null;
  return await invoke<import('./types/contracts').ShardChatMessage>('append_chat_message', {
    charName: params.charName,
    chatId: params.chatId || null,
    authorName: params.authorName,
    isUser: params.isUser,
    text: params.text,
    messageId: params.messageId || null,
    thought: params.thought || null,
    emotion: params.emotion || null,
    timestamp: params.timestamp ?? null,
    variablesStateBefore: params.variablesStateBefore || null,
    extra: params.extra || null,
  });
}


export async function importPngCard(filePath: string): Promise<any> {
  if (!isTauri()) throw new Error('PNG Card import requires desktop Tauri environment');
  return await invoke('import_png_card', { filePath });
}



export async function importCardFile(filePath: string): Promise<any> {
  if (!isTauri()) throw new Error('Card import requires desktop Tauri environment');
  return await invoke('import_card_file', { filePath });
}

export async function exportPngCard(charName: string, targetPath: string): Promise<string> {
  if (!isTauri()) throw new Error('PNG Card export requires desktop Tauri environment');
  return await invoke<string>('export_png_card', { charName, targetPath });
}

export async function importSoulStage(filePath: string): Promise<{ scene: unknown; session: unknown | null }> {
  if (!isTauri()) throw new Error('.soul_stage import requires desktop Tauri environment');
  return await invoke<{ scene: unknown; session: unknown | null }>('import_soul_stage', { filePath });
}

export async function exportSoulStage(sceneJson: string, sessionJson: string | null, targetPath: string): Promise<string> {
  if (!isTauri()) throw new Error('.soul_stage export requires desktop Tauri environment');
  return await invoke<string>('export_soul_stage', { sceneJson, sessionJson, targetPath });
}


export async function loadStageScenesFile(): Promise<string> {
  if (!isTauri()) return '{}';
  return await invoke<string>('load_stage_scenes_file');
}

export async function saveStageScenesFile(json: string): Promise<void> {
  if (!isTauri()) return;
  await invoke('save_stage_scenes_file', { json });
}

export async function loadStageFoldersFile(): Promise<string> {
  if (!isTauri()) return '{}';
  return await invoke<string>('load_stage_folders_file');
}

export async function saveStageFoldersFile(json: string): Promise<void> {
  if (!isTauri()) return;
  await invoke('save_stage_folders_file', { json });
}

export async function loadStageSessionFile(sceneId: string): Promise<string> {
  if (!isTauri()) return '';
  return await invoke<string>('load_stage_session_file', { sceneId });
}

export async function saveStageSessionFile(sceneId: string, json: string): Promise<void> {
  if (!isTauri()) return;
  await invoke('save_stage_session_file', { sceneId, json });
}

export async function deleteStageSessionFile(sceneId: string): Promise<void> {
  if (!isTauri()) return;
  await invoke('delete_stage_session_file', { sceneId });
}

export async function loadAllStageSessions(): Promise<Record<string, string>> {
  if (!isTauri()) return {};
  try {
    return await invoke<Record<string, string>>('load_all_stage_sessions');
  } catch (e) {
    console.warn('[IPC] load_all_stage_sessions failed:', e);
    return {};
  }
}

export async function loadStageUi(): Promise<string> {
  if (!isTauri()) return '{}';
  try {
    return await invoke<string>('load_stage_ui');
  } catch {
    return '{}';
  }
}

export async function saveStageUi(json: string): Promise<void> {
  if (!isTauri()) return;
  try {
    await invoke('save_stage_ui', { json });
  } catch (e) {
    console.warn('[IPC] save_stage_ui failed:', e);
  }
}


export async function searchChubCards(
  query: string,
  page: number = 1,
  nsfw: boolean = false,
  sort?: string,
  topics?: string,
  excludeTopics?: string,
): Promise<ChubSearchResult> {
  if (!isTauri()) {
    return { nodes: [], has_more: false, total_count: 0 };
  }
  return await invoke<ChubSearchResult>('search_chub_cards', {
    query,
    page,
    nsfw,
    sort: sort || null,
    topics: topics || null,
    excludeTopics: excludeTopics || null,
  });
}

export async function searchChubTags(query: string, limit: number = 30): Promise<TagSuggestion[]> {
  if (!isTauri()) {
    try {
      const url = `https://gateway.chub.ai/tags?search=${encodeURIComponent(query.trim())}&limit=${limit}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
      if (!res.ok) return [];
      const data = await res.json();
      if (!data || !Array.isArray(data.tags)) return [];
      return data.tags
        .map((t: any) => ({
          name: String(t?.name || '').trim(),
          project_count: Number(t?.non_private_projects_count) || 0,
        }))
        .filter((t: TagSuggestion) => t.name.length > 0);
    } catch {
      return [];
    }
  }
  return await invoke<TagSuggestion[]>('search_chub_tags', { query, limit });
}

export async function downloadChubCard(fullPath: string): Promise<Uint8Array> {
  if (!isTauri()) throw new Error('Card download requires desktop Tauri environment');
  const bytes = await invoke<number[]>('download_chub_card', { fullPath });
  return new Uint8Array(bytes);
}

export interface BotbooruSearchResult {
  total: number;
  posts: any[];
  has_more: boolean;
}

export async function searchBotbooruCards(
  query: string,
  page: number = 1,
  nsfw: boolean = false,
  nsfl: boolean = false,
  sort?: string,
  tag?: string,
  excludeTags?: string,
  token?: string,
  timeWindow?: string,
  curatedSort?: string,
): Promise<BotbooruSearchResult> {
  if (!isTauri()) {
    try {
      const limit = 50;
      const offset = (page - 1) * limit;
      const sortParam = sort || 'latest';
      const sfwOnly = !nsfw;
      const normalizeTag = (raw: string) =>
        raw.trim().replace(/^[-~+]+/, '').trim().toLowerCase().replace(/\s+/g, '_');
      const qParts: string[] = [];
      if (query.trim()) qParts.push(query.trim());
      if (tag && tag !== 'Все теги' && tag !== 'All Tags' && tag.toLowerCase() !== 'all') {
        for (const part of tag.split(',')) {
          const normalized = normalizeTag(part);
          if (normalized) qParts.push(normalized);
        }
      }
      if (excludeTags) {
        for (const part of excludeTags.split(',')) {
          const normalized = normalizeTag(part);
          if (normalized) qParts.push(`-${normalized}`);
        }
      }
      if (!nsfl) qParts.push('-nsfl');
      let url = `https://botbooru.com/posts/?limit=${limit}&offset=${offset}&sort=${sortParam}&sfw_only=${sfwOnly}`;
      if (qParts.length > 0) {
        url += `&q=${encodeURIComponent(qParts.join(' '))}`;
      }
      if (['favorites', 'views', 'downloads'].includes(sortParam)) {
        const win = ['day', 'week', 'month'].includes(timeWindow || '') ? timeWindow : 'all';
        url += `&time_window=${win}`;
      }
      if (sortParam === 'curated') {
        const cs = ['score', 'followed', 'random'].includes(curatedSort || '') ? curatedSort : 'recent';
        url += `&curated_sort=${cs}`;
      }
      const headers: Record<string, string> = {};
      if (token && token.trim()) headers.Authorization = `Bearer ${token.trim()}`;
      const res = await fetch(url, { headers, signal: AbortSignal.timeout(2500) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const total = data.total || 0;
      const posts = data.posts || [];
      return { total, posts, has_more: offset + posts.length < total };
    } catch {
      return { total: 0, posts: [], has_more: false };
    }
  }
  const res = await invoke<any>('search_botbooru_cards', {
    query,
    page,
    nsfw,
    nsfl,
    sort: sort || null,
    tag: tag || null,
    excludeTags: excludeTags || null,
    token: token || null,
    timeWindow: timeWindow || null,
    curatedSort: curatedSort || null,
  });
  const total = res?.total || 0;
  const posts = res?.posts || [];
  const limit = 50;
  const offset = (page - 1) * limit;
  return {
    total,
    posts,
    has_more: offset + posts.length < total,
  };
}

export async function botbooruMe(token: string): Promise<BotbooruAuthResult> {
  if (!isTauri()) throw new Error('BOTBOORU_DESKTOP_ONLY');
  return await invoke<BotbooruAuthResult>('botbooru_me', { token });
}

export async function botbooruSetShowNsfw(token: string, enabled: boolean): Promise<BotbooruAuthResult> {
  if (!isTauri()) throw new Error('BOTBOORU_DESKTOP_ONLY');
  return await invoke<BotbooruAuthResult>('botbooru_set_show_nsfw', { token, enabled });
}

export async function searchBotbooruTags(
  query: string,
  limit: number = 30,
  includeNsfw: boolean = false,
): Promise<TagSuggestion[]> {
  if (!isTauri()) {
    try {
      const res = await fetch('https://botbooru.com/tags/', {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(12000),
      });
      if (!res.ok) return [];
      const raw = await res.json();
      if (!Array.isArray(raw)) return [];
      const q = query
        .trim()
        .replace(/^[-~+]+/, '')
        .split(/\s+/)
        .filter(Boolean)
        .join('_')
        .toLowerCase();
      const needle = `_${q}`;
      const seen = new Set<string>();
      const items: (TagSuggestion & { tier: number })[] = [];
      for (const t of raw) {
        const name = String(t?.name || '').trim();
        const lower = name.toLowerCase();
        if (!name || t?.alias_of || seen.has(lower)) continue;
        if (/^[-~#]/.test(name) || /[\s,]/.test(name)) continue;
        const total = Number(t?.count) || 0;
        const nsfw = Number(t?.count_nsfw) || 0;
        const nsfl = Number(t?.count_nsfl) || 0;
        const visible = includeNsfw
          ? Math.max(0, total - nsfl)
          : Math.max(0, total - nsfw - nsfl);
        let tier = -1;
        if (!q) tier = 1;
        else if (lower === q) tier = 0;
        else if (lower.startsWith(q)) tier = 1;
        else if (lower.includes(needle)) tier = 2;
        if (tier < 0) continue;
        seen.add(lower);
        items.push({
          name,
          category: String(t?.category || ''),
          project_count: visible,
          tier,
        });
      }
      items.sort(
        (a, b) =>
          a.tier - b.tier ||
          b.project_count - a.project_count ||
          a.name.length - b.name.length ||
          a.name.localeCompare(b.name),
      );
      return items
        .slice(0, Math.max(1, Math.min(200, limit)))
        .map(({ name, category, project_count }) => ({ name, category, project_count }));
    } catch {
      return [];
    }
  }
  return await invoke<TagSuggestion[]>('search_botbooru_tags', { query, limit, includeNsfw });
}

export async function downloadBotbooruCard(cardId: number | string): Promise<Uint8Array> {
  return await downloadGatewayBytes(`https://botbooru.com/download/png/${cardId}`);
}

export interface BotbooruLorebookSearchResult {
  total: number;
  items: any[];
  has_more: boolean;
}

export async function searchBotbooruLorebooks(
  query: string,
  page: number = 1,
  nsfw: boolean = false,
  sort?: string,
): Promise<BotbooruLorebookSearchResult> {
  if (!isTauri()) {
    return { total: 0, items: [], has_more: false };
  }
  const res = await invoke<any>('search_botbooru_lorebooks', {
    query,
    page,
    nsfw,
    sort: sort || null,
  });
  const total = res?.total || 0;
  const items = res?.items || [];
  const offset = (Math.max(1, page) - 1) * 50;
  return {
    total,
    items,
    has_more: offset + items.length < total,
  };
}

export async function downloadBotbooruLorebook(number: number | string): Promise<Uint8Array> {
  if (!isTauri()) throw new Error('Lorebook download requires desktop Tauri environment');
  const num = typeof number === 'string' ? Number(number) : number;
  if (!Number.isFinite(num) || num <= 0) {
    throw new Error('Invalid Botbooru lorebook id');
  }
  const bytes = await invoke<number[]>('download_botbooru_lorebook', { number: num });
  return new Uint8Array(bytes);
}

export async function importCardFromUrl(url: string): Promise<any> {
  if (!isTauri()) throw new Error('Card import requires desktop Tauri environment');
  return await invoke('import_card_from_url', { url });
}

export async function getSoulRegistry(forceRefresh: boolean = false): Promise<SoulRegistryResult> {
  if (!isTauri()) return { characters: [], from_cache: false };
  return await invoke<SoulRegistryResult>('get_soul_registry', { forceRefresh });
}

export async function getLorebooksRegistry(forceRefresh: boolean = false): Promise<SharedLorebooksResult> {
  if (!isTauri()) return { lorebooks: [], from_cache: false };
  return await invoke<SharedLorebooksResult>('get_lorebooks_registry', { forceRefresh });
}

export async function getScenesRegistry(forceRefresh: boolean = false): Promise<SharedScenesResult> {
  if (!isTauri()) return { scenes: [], from_cache: false };
  return await invoke<SharedScenesResult>('get_scenes_registry', { forceRefresh });
}

export async function downloadGatewayBytes(url: string): Promise<Uint8Array> {
  if (!isTauri()) throw new Error('Gateway download requires desktop Tauri environment');
  const bytes = await invoke<number[]>('download_gateway_bytes', { url });
  return new Uint8Array(bytes);
}
export interface CharaVaultCard {
  folder: string;
  file: string;
  name: string;
  creator?: string;
  description_preview?: string;
  tags?: string[];
  nsfw?: boolean;
}

export interface CharaVaultLorebook {
  id: number;
  name: string;
  creator?: string;
  description?: string;
  topics?: string[];
  entry_count?: number;
  nsfw?: boolean | number;
}

export async function searchCharaVault(lorebooks: boolean, query: string, offset: number) {
  return invoke<{ total: number; results?: CharaVaultCard[]; lorebooks?: CharaVaultLorebook[] }>(
    'search_charavault', { lorebooks, query, offset },
  );
}


export async function ambientPlay(trackName: string, volume?: number): Promise<void> {
  if (!isTauri()) return;
  await invoke('ambient_play', { trackName, volume });
}

export async function ambientStop(): Promise<void> {
  if (!isTauri()) return;
  await invoke('ambient_stop');
}

export async function ambientSetVolume(volume: number): Promise<void> {
  if (!isTauri()) return;
  await invoke('ambient_set_volume', { volume });
}

export async function ambientSetOutput(deviceId: string): Promise<void> {
  if (!isTauri()) return;
  await invoke('ambient_set_output', { device: deviceId });
}

export async function ambientListTracks(): Promise<AmbientTrackInfo[]> {
  if (!isTauri()) return [];
  return await invoke<AmbientTrackInfo[]>('ambient_list_tracks');
}

export async function ambientGetStatus(): Promise<AmbientStatus | null> {
  if (!isTauri()) return null;
  return await invoke<AmbientStatus>('ambient_get_status');
}

export async function vrmServerStart(preferredPort?: number): Promise<VrmServerStatus | null> {
  if (!isTauri()) return null;
  return await invoke<VrmServerStatus>('vrm_server_start', { preferredPort });
}

export async function vrmServerStop(): Promise<void> {
  if (!isTauri()) return;
  await invoke('vrm_server_stop');
}

export async function vrmServerGetStatus(): Promise<VrmServerStatus | null> {
  if (!isTauri()) return null;
  return await invoke<VrmServerStatus>('vrm_server_get_status');
}

export async function vrmGetModelUrl(modelRelPath: string): Promise<string> {
  if (!isTauri()) return `/models/${modelRelPath}`;
  return await invoke<string>('vrm_get_model_url', { modelRelPath });
}

export interface TtsSpeakParams {
  engine?: string;
  voice?: string;
  extra?: Record<string, unknown>;
}

export async function ttsSpeak(
  text: string,
  characterName: string,
  messageId?: string,
  params: TtsSpeakParams = {},
): Promise<{ success: boolean; message?: string; audio_path?: string }> {
  if (!isTauri()) {
    throw new Error(
      'TTS_NEEDS_DESKTOP: speech synthesis runs in the desktop app (local engine or cloud API).',
    );
  }
  return await invoke('tts_speak', {
    text,
    characterName,
    messageId,
    engine: params.engine || 'Edge-TTS',
    voice: params.voice || '',
    extra: params.extra || {},
  });
}

export async function ttsSpeakChunk(
  text: string,
  characterName: string,
  messageId: string,
  chunkIndex: number,
  params: TtsSpeakParams = {},
): Promise<{ success: boolean; message?: string; audio_path?: string }> {
  if (!isTauri()) {
    throw new Error(
      'TTS_NEEDS_DESKTOP: speech synthesis runs in the desktop app (local engine or cloud API).',
    );
  }
  return await invoke('tts_speak_chunk', {
    text,
    characterName,
    messageId,
    chunkIndex,
    engine: params.engine || 'Edge-TTS',
    voice: params.voice || '',
    extra: params.extra || {},
  });
}

export async function ttsConcatChunks(
  characterName: string,
  messageId: string,
  count: number,
  pauseMs = 120,
): Promise<{ success: boolean; message?: string; audio_path?: string }> {
  if (!isTauri()) {
    throw new Error(
      'TTS_NEEDS_DESKTOP: speech synthesis runs in the desktop app (local engine or cloud API).',
    );
  }
  return await invoke('tts_concat_chunks', {
    characterName,
    messageId,
    count,
    pauseMs,
  });
}

export interface TtsLocalPack {
  id: string;
  kind: string;
  label: string;
  lang: string;
  license: string;
  sizeApproxMb: number;
  ready: boolean;
  haveFiles: number;
  totalFiles: number;
  sizeBytes: number;
}

export async function ttsListLocalModels(): Promise<TtsLocalPack[]> {
  if (!isTauri()) return [];
  return await invoke<TtsLocalPack[]>('tts_list_local_models');
}

export async function ttsDownloadPack(packId: string): Promise<string> {
  if (!isTauri()) throw new Error('Model download requires desktop Tauri environment');
  return await invoke<string>('tts_download_pack', { packId });
}

export async function ttsCancelPackDownload(): Promise<void> {
  if (!isTauri()) return;
  await invoke('tts_cancel_pack_download');
}

export async function ttsDeletePack(packId: string): Promise<void> {
  if (!isTauri()) throw new Error('Model delete requires desktop Tauri environment');
  await invoke('tts_delete_pack', { packId });
}

export async function ttsEspeakStatus(): Promise<{ found: boolean; path: string }> {
  if (!isTauri()) return { found: false, path: '' };
  return await invoke('tts_espeak_status');
}

export async function ttsDownloadEspeakData(): Promise<string> {
  if (!isTauri()) throw new Error('espeak-ng-data download requires desktop Tauri environment');
  return await invoke<string>('tts_download_espeak_data');
}

export async function ttsStop(): Promise<void> {
  if (!isTauri()) return;
  await invoke('tts_stop');
}

export async function ttsReplayMessage(characterName: string, messageId: string): Promise<void> {
  if (!isTauri()) return;
  await invoke('tts_replay_message', { characterName, messageId });
}

export async function ttsDeleteCharacterAudio(characterName: string): Promise<void> {
  if (!isTauri()) return;
  await invoke('tts_delete_character_audio', { characterName });
}

export async function ttsDeleteMessageAudio(characterName: string, messageId: string): Promise<void> {
  if (!isTauri()) return;
  await invoke('tts_delete_message_audio', { characterName, messageId });
}

export async function ttsListRvcModels(): Promise<any[]> {
  if (!isTauri()) return [];
  return await invoke<any[]>('tts_list_rvc_models');
}


export interface SttTranscribeResult {
  success: boolean;
  text: string;
  engine: string;

  durationMs: number;
  audioMs: number;

  vad: string;

  hasSpeech: boolean;
}


export async function sttTranscribePcm(
  samplesBase64: string | Float32Array,
  sampleRate: number,
  packId?: string
): Promise<SttTranscribeResult> {
  if (!isTauri()) throw new Error('STT_NO_ENGINE: local speech-to-text requires the desktop app.');
  if (typeof samplesBase64 !== 'string') {
    const bytes = new Uint8Array(8 + samplesBase64.byteLength);
    new DataView(bytes.buffer).setUint32(0, sampleRate, true);
    bytes[4] = packId === 'zipformer-ru' ? 1 : packId === 'whisper-base' ? 2 : 0;
    new Float32Array(bytes.buffer, 8).set(samplesBase64);
    return invoke<SttTranscribeResult>('stt_binary', bytes);
  }
  return await invoke<SttTranscribeResult>('stt_transcribe_pcm', {
    samplesBase64,
    sampleRate,
    packId: packId ?? null,
  });
}


export async function sttListModels(): Promise<SttPackStatus[]> {
  if (!isTauri()) return [];
  return await invoke<SttPackStatus[]>('stt_list_models');
}


export async function sttDownloadPack(packId: string): Promise<string> {
  if (!isTauri()) return 'done';
  return await invoke<string>('stt_download_pack', { packId });
}

export async function sttCancelDownload(): Promise<void> {
  if (!isTauri()) return;
  await invoke('stt_cancel_download');
}

export async function sttDeletePack(packId: string): Promise<void> {
  if (!isTauri()) return;
  await invoke('stt_delete_pack', { packId });
}


export async function sttDownloadVad(): Promise<string> {
  if (!isTauri()) return 'done';
  return await invoke<string>('stt_download_vad');
}

export interface VadStatus {
  installed: boolean;
  path: string;
  license: string;
}

export async function sttVadStatus(): Promise<VadStatus> {
  if (!isTauri()) return { installed: false, path: '', license: 'MIT' };
  return await invoke<VadStatus>('stt_vad_status');
}

export interface SttPackStatus {
  id: string;
  kind: string;
  label: string;
  lang: string;
  license: string;
  sizeApproxMb: number;
  ready: boolean;
  haveFiles: number;
  totalFiles: number;
  sizeBytes: number;
}


export async function createBackup(targetPath: string, groups: string[]): Promise<string> {
  if (!isTauri()) return targetPath;
  return await invoke<string>('create_backup', { targetPath, groups });
}

export async function restoreBackup(archivePath: string): Promise<RestoreResult | null> {
  if (!isTauri()) return null;
  return await invoke<RestoreResult>('restore_backup', { archivePath });
}


export async function relaunchApp(): Promise<string | null> {
  if (!isTauri()) return 'Not running inside the desktop app';
  try {
    await invoke('relaunch_app');
    return null;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err ?? 'unknown error');
    console.error('[ipc] relaunch_app failed:', msg);
    return msg;
  }
}

export async function listBackups(): Promise<SafetySnapshotItem[]> {
  if (!isTauri()) return [];
  return await invoke<SafetySnapshotItem[]>('list_backups');
}

export async function listSafetySnapshots(): Promise<SafetySnapshotItem[]> {
  if (!isTauri()) return [];
  return await invoke<SafetySnapshotItem[]>('list_safety_snapshots');
}

export async function rollbackSnapshot(snapshotPath: string): Promise<void> {
  if (!isTauri()) return;
  await invoke('rollback_snapshot', { snapshotPath });
}

export async function deleteSafetySnapshot(snapshotPath: string): Promise<void> {
  if (!isTauri()) return;
  await invoke('delete_safety_snapshot', { snapshotPath });
}

export interface SupportReport {
  markdown: string;
  app_version: string;
  os: string;
  arch: string;
  data_format_version: number;
  channel: string;
  log_lines_included: number;
  redaction_notes: string[];
}

export interface SupportBuildInfo {
  app_version: string;
  os: string;
  os_version: string;
  arch: string;
  channel: string;
  data_format_version: number;
  data_format_known: boolean;
  log_dir: string;
  data_root: string;
  write_root_is_program_folder: boolean;
}

export interface MigrationPlanStep {
  id: string;
  from: number;
  to: number;
  description: string;
}

export interface MigrationPlan {
  current_version: number;
  target_version: number;
  pending_steps: MigrationPlanStep[];
}

export interface MigrationOutcome {
  ok: boolean;
  error: string | null;
  from_version: number;
  to_version: number;
  applied_steps: string[];
  safety_snapshot: string | null;
}

export async function buildSupportReport(lines?: number): Promise<SupportReport | null> {
  if (!isTauri()) return null;
  return await invoke<SupportReport>('build_support_report', { lines: lines ?? null });
}

export async function getSupportBuildInfo(): Promise<SupportBuildInfo | null> {
  if (!isTauri()) return null;
  return await invoke<SupportBuildInfo>('support_build_info');
}

export async function getMigrationPlan(): Promise<MigrationPlan | null> {
  if (!isTauri()) return null;
  return await invoke<MigrationPlan>('get_migration_plan');
}

export async function getMigrationOutcome(): Promise<MigrationOutcome | null> {
  if (!isTauri()) return null;
  return await invoke<MigrationOutcome>('get_migration_outcome');
}

export interface ConsentDocument {
  id: string;
  title: string;
  available: boolean;
  required: boolean;
  body: string;
  searched_path: string;
}

export interface ConsentStatus {
  required: boolean;
  accepted: boolean;
  app_version: string;
  accepted_at: number | null;
  accepted_app_version: string | null;
  stale: boolean;
  documents: ConsentDocument[];
}

export interface ConsentRequest {
  age_confirmed: boolean;
  terms_read: boolean;
}

export interface SystemStatus {
  version: string;
  platform: string;
  gpu_backend: string;
}


export async function getSystemStatus(): Promise<SystemStatus | null> {
  if (!isTauri()) return null;
  return await invoke<SystemStatus>('get_system_status');
}

export async function getConsentStatus(): Promise<ConsentStatus | null> {
  if (!isTauri()) return null;
  return await invoke<ConsentStatus>('get_consent_status');
}

export async function acceptLicenseTerms(req: ConsentRequest): Promise<ConsentStatus> {
  return await invoke<ConsentStatus>('accept_license_terms', { req });
}

export async function revokeLicenseConsent(): Promise<ConsentStatus> {
  return await invoke<ConsentStatus>('revoke_license_consent');
}

export async function updateDiscordRpc(
  state: string,
  details: string,
  charName?: string,
  mode?: string,
): Promise<void> {
  return updateDiscordRpcIpc(state, details, charName, mode);
}

export async function clearDiscordRpc(): Promise<void> {
  return clearDiscordRpcIpc();
}

export interface GenerateImageOptions {
  provider?: string;
  width?: number;
  height?: number;
  steps?: number;
  cfgScale?: number;
  seed?: number;
  samplerName?: string;
  negativePrompt?: string;
  prefixPrompt?: string;
  apiUrl?: string;
  apiKey?: string;
  checkpoint?: string;
  workflowJson?: string;
  overrideParams?: boolean;
  messageId?: string;
}


export interface GeneratedImageEntry {
  relativePath: string;
  absolutePath: string;
  fileName: string;
  modifiedMs: number;
  byteSize: number;
}

export async function listGeneratedImages(characterName: string): Promise<GeneratedImageEntry[]> {
  if (!isTauri()) return [];
  return await invoke<GeneratedImageEntry[]>('list_generated_images', { characterName });
}

export async function deleteGeneratedImage(characterName: string, relative: string): Promise<void> {
  if (!isTauri()) return;
  await invoke('delete_generated_image', { characterName, relative });
}

export async function resolveGeneratedImage(characterName: string, relative: string): Promise<string> {
  if (!isTauri()) return '';
  return await invoke<string>('resolve_generated_image', { characterName, relative });
}

export async function generateImage(
  prompt: string,
  characterName: string,
  options: GenerateImageOptions = {},
): Promise<ImageGenResponse> {
  if (!isTauri()) {
    throw new Error(
      'Image generation needs the desktop app: the backend runs on the local Stable Diffusion server, which only the Tauri build can reach.',
    );
  }
  return await invoke<ImageGenResponse>('generate_image', {
    prompt,
    characterName,
    provider: options.provider ?? null,
    width: options.width ?? null,
    height: options.height ?? null,
    steps: options.steps ?? null,
    cfgScale: options.cfgScale ?? null,
    seed: options.seed ?? null,
    samplerName: options.samplerName ?? null,
    negativePrompt: options.negativePrompt ?? null,
    prefixPrompt: options.prefixPrompt ?? null,
    apiUrl: options.apiUrl ?? null,
    apiKey: options.apiKey ?? null,
    checkpoint: options.checkpoint ?? null,
    workflowJson: options.workflowJson ?? null,
    overrideParams: options.overrideParams ?? null,
    messageId: options.messageId ?? null,
  });
}


export async function scanLocalModels(modelsDir?: string): Promise<LocalGgufModelItem[]> {
  if (!isTauri()) return [];
  return await invoke<LocalGgufModelItem[]>('scan_local_models', { modelsDir: modelsDir ?? null });
}

export async function startLocalServer(
  config: LocalServerLaunchConfig,
): Promise<LocalServerStatus | null> {
  if (!isTauri()) return null;
  return await invoke<LocalServerStatus>('start_local_server', { config });
}

export async function stopLocalServer(): Promise<void> {
  if (!isTauri()) return;
  await invoke('stop_local_server');
}

export async function getLocalServerStatus(): Promise<LocalServerStatus | null> {
  if (!isTauri()) return null;
  return await invoke<LocalServerStatus>('get_local_server_status');
}


export async function checkLocalServerHealth(port?: number): Promise<boolean> {
  if (!isTauri()) return false;
  try {
    return await invoke<boolean>('check_local_server_health', { port: port ?? null });
  } catch {
    return false;
  }
}

 export async function detectGpuVram(): Promise<number> {
  if (!isTauri()) return 0;
  try {
    const v = await invoke<number>('detect_gpu_vram');
    return typeof v === 'number' && v > 0 ? v : 0;
  } catch {
    return 0;
  }
}

export interface BenchResult {
  ppS: number;
  ppStd: number;
  ppTest: string;
  tgS: number;
  tgStd: number;
  tgTest: string;
  backend: string;
  modelPath: string;
}

export interface BenchRunOptions {
  engine: string;
  gpuLayers: number;
  promptTokens?: number;
  genTokens?: number;
  mainGpu?: number;
  tensorSplit?: string;
}


export async function runLlamaBenchmark(modelPath: string, opts: BenchRunOptions): Promise<BenchResult> {
  return await invoke<BenchResult>('run_benchmark', {
    modelPath,
    engine: opts.engine,
    gpuLayers: opts.gpuLayers,
    promptTokens: opts.promptTokens ?? 512,
    genTokens: opts.genTokens ?? 128,
    mainGpu: opts.mainGpu ?? -1,
    tensorSplit: opts.tensorSplit ?? '',
  });
}


export interface EngineUpdateInfo {
  backend: string;
  current: string;
  latest: string;
  updateAvailable: boolean;
  assetName?: string;
  assetUrl?: string;
  releaseUrl?: string;
  note?: string;

  companionName?: string;
  companionUrl?: string;

  cudaVariant?: string;


  installed?: boolean;
  installedVariant?: string;
  missingFiles?: string[];
}

export const CUDA_VARIANTS = ['12.4', '13.5'] as const;
export type CudaVariant = (typeof CUDA_VARIANTS)[number];

export function normalizeCudaVariant(variant?: string | null): CudaVariant {
  const v = (variant ?? '').trim();
  if (v.startsWith('13.')) return '13.5';
  return '12.4';
}


export interface EngineStatus {
  backend: string;
  version: string;
  installed: boolean;
  missing: string[];
  cudaVariant?: string;
}

export interface EngineProgress {
  backend: string;
  stage: 'downloading' | 'extracting' | 'done' | 'error' | string;
  downloaded: number;
  total: number;
  percent: number;
  message: string;
}


export function resolveEngineKey(computeDevice: string, gpuBackend: string): string {
  if ((computeDevice || '').toUpperCase() === 'CPU') return 'cpu';
  const b = (gpuBackend || '').toUpperCase();
  if (b.includes('VULKAN')) return 'vulkan';
  if (b.includes('CUDA') || b.includes('NVIDIA')) return 'cuda';
  if (b.includes('HIP') || b.includes('ROCM') || b.includes('AMD')) return 'hip';
  if (b.includes('SYCL') || b.includes('INTEL')) return 'sycl';


  return 'vulkan';
}

export async function getEngineVersions(): Promise<Record<string, string>> {
  if (!isTauri()) return {};
  try {
    return await invoke<Record<string, string>>('get_engine_versions');
  } catch {
    return {};
  }
}


export async function getEngineStatus(): Promise<Record<string, EngineStatus>> {
  if (!isTauri()) return {};
  try {
    return await invoke<Record<string, EngineStatus>>('get_engine_status');
  } catch {
    return {};
  }
}


export async function probeBackendDevices(backend: string): Promise<string[]> {
  if (!isTauri()) return [];
  try {
    return await invoke<string[]>('probe_backend_devices', { backend });
  } catch {
    return [];
  }
}

export async function checkEngineUpdate(backend: string, variant?: string | null): Promise<EngineUpdateInfo> {
  return await invoke<EngineUpdateInfo>('check_engine_update', { backend, variant: variant ?? null });
}

export async function updateEngine(backend: string, variant?: string | null): Promise<string> {
  return await invoke<string>('update_engine', { backend, variant: variant ?? null });
}

export interface ContentPackStatus {
  installed: boolean;
  missing: string[];
  packVersion: string;
  packFile: string;
  packUrl: string;
}

export interface ContentPackProgress {
  stage: string;
  downloaded: number;
  total: number;
  percent: number;
  message: string;
}

export async function getContentPackStatus(): Promise<ContentPackStatus | null> {
  if (!isTauri()) return null;
  try {
    return await invoke<ContentPackStatus>('get_content_pack_status');
  } catch {
    return null;
  }
}

export async function downloadContentPack(): Promise<string> {
  return await invoke<string>('download_content_pack');
}

export async function cancelContentPackDownload(): Promise<void> {
  if (!isTauri()) return;
  try {
    await invoke<void>('cancel_content_pack_download');
  } catch {}
}


export interface ModelDownloadProgress {
  id: string;
  fileName: string;
  stage: 'downloading' | 'done' | 'error' | 'cancelled' | string;
  downloaded: number;
  total: number;
  percent: number;
  speedBps: number;
  message: string;
}


export async function downloadHfModel(repo: string, filename: string, modelsDir?: string): Promise<string> {
  return await invoke<string>('download_hf_model', { repo, filename, modelsDir: modelsDir ?? null });
}

export async function cancelHfDownload(): Promise<void> {
  if (!isTauri()) return;
  await invoke('cancel_hf_download');
}

export async function deleteLocalModel(fullPath: string, modelsDir?: string): Promise<void> {
  await invoke('delete_local_model', { fullPath, modelsDir: modelsDir ?? null });
}

export async function openModelsDir(path?: string): Promise<string | null> {
  if (!isTauri()) return null;
  return await invoke<string>('open_models_dir', { path: path ?? null });
}


export async function openFolder(path: string): Promise<string | null> {
  if (!isTauri()) return null;
  try {
    return await invoke<string>('open_models_dir', { path });
  } catch {
    return null;
  }
}


export async function translateText(text: string, engine: string, targetLang: string): Promise<string> {
  return await invoke<string>('translate_text', { text, engine, targetLang });
}


export async function resolveEmotionImage(folder: string, emotion: string): Promise<string | null> {
  if (!isTauri()) return null;
  try {
    return await invoke<string | null>('resolve_emotion_image', { folder, emotion });
  } catch {
    return null;
  }
}


export async function listVrmModels(): Promise<VisualModelEntry[]> {
  if (!isTauri()) return [];
  try {
    return (await invoke<VisualModelEntry[]>('list_vrm_models')) || [];
  } catch {
    return [];
  }
}


export async function listSowLiveModels(): Promise<VisualModelEntry[]> {
  if (!isTauri()) return [];
  try {
    return (await invoke<VisualModelEntry[]>('list_sowlive_models')) || [];
  } catch {
    return [];
  }
}

export async function deleteSowLiveModel(path: string): Promise<void> {
  if (!isTauri()) throw new Error('available in the desktop app only');
  await invoke('delete_sowlive_model', { path });
}


export async function listEmotionImageFolders(): Promise<VisualModelEntry[]> {
  if (!isTauri()) return [];
  try {
    return (await invoke<VisualModelEntry[]>('list_emotion_image_folders')) || [];
  } catch {
    return [];
  }
}


export async function listBackgroundImages(): Promise<VisualModelEntry[]> {
  if (!isTauri()) return [];
  try {
    return (await invoke<VisualModelEntry[]>('list_background_images')) || [];
  } catch {
    return [];
  }
}


export async function openVisualModelsFolder(kind: 'images' | 'vrm' | 'sowlive'): Promise<void> {
  if (!isTauri()) return;
  await invoke('open_visual_models_folder', { kind });
}

export async function saveTextFile(path: string, content: string): Promise<void> {
  if (!isTauri()) throw new Error('saveTextFile requires Tauri environment');
  await invoke('save_text_file', { path, content });
}

export async function saveBinaryFile(path: string, bytes: Uint8Array | number[]): Promise<void> {
  if (!isTauri()) throw new Error('saveBinaryFile requires Tauri environment');
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  await invoke('save_binary_file', { path, bytes: Array.from(u8) });
}

export async function readTextFile(path: string): Promise<string> {
  if (!isTauri()) throw new Error('readTextFile requires Tauri environment');
  return await invoke<string>('read_text_file', { path });
}



export async function readFileBase64(path: string, maxBytes?: number): Promise<string> {
  if (!isTauri()) throw new Error('readFileBase64 requires Tauri environment');
  return await invoke<string>('read_file_base64', { path, maxBytes: maxBytes ?? null });
}

export async function listSowliveProjectFiles(): Promise<string[]> {
  if (!isTauri()) return [];
  return await invoke<string[]>('list_sowlive_project_files');
}

export async function deleteSowliveProjectFile(name: string): Promise<void> {
  if (!isTauri()) return;
  await invoke('delete_sowlive_project_file', { name });
}


export async function saveChatAttachment(
  characterName: string,
  messageId: string,
  fileName: string,
  bytes: Uint8Array,
): Promise<string> {
  if (!isTauri()) throw new Error('saveChatAttachment requires Tauri environment');
  return await invoke<string>('save_chat_attachment', {
    characterName,
    messageId,
    fileName,
    bytes: Array.from(bytes),
  });
}


export async function resolveChatAttachment(characterName: string, relative: string): Promise<string> {
  if (!isTauri()) throw new Error('resolveChatAttachment requires Tauri environment');
  return await invoke<string>('resolve_chat_attachment', { characterName, relative });
}


export async function readChatAttachment(characterName: string, relative: string): Promise<Uint8Array> {
  if (!isTauri()) throw new Error('readChatAttachment requires Tauri environment');
  const bytes = await invoke<number[]>('read_chat_attachment', { characterName, relative });
  return new Uint8Array(bytes);
}

export interface SystemGpuInfo {
  index: number;
  gpuName: string;
  vendor: string;
  vramGb: number;
  isSupported: boolean;
  computeBackendRecommended: string;
}

export async function detectSystemGpuInfo(): Promise<SystemGpuInfo | null> {
  if (!isTauri()) return null;
  return await invokeSafe<SystemGpuInfo | null>('detect_system_gpu_info', {}, null);
}


export async function listSystemGpus(): Promise<SystemGpuInfo[]> {
  if (!isTauri()) return [];
  return await invokeSafe<SystemGpuInfo[]>('list_system_gpus', {}, []);
}

export interface SystemHardwareInfo {
  ramTotalGb: number;
  ramTotalBytes: number;
  primaryGpuName: string;
  primaryVramGb: number;
  gpus: SystemGpuInfo[];
}

export async function getSystemHardwareInfo(): Promise<SystemHardwareInfo | null> {
  if (!isTauri()) return null;
  return await invokeSafe<SystemHardwareInfo | null>('get_system_hardware_info', {}, null);
}

export async function toggleWebServerIpc(enabled: boolean, port?: number): Promise<WebServerStatus> {
  return await invokeSafe<WebServerStatus>('toggle_web_server', { enabled, port }, {
    is_running: enabled,
    host: '0.0.0.0',
    port: port ?? 8000,
    token: 'sow_mock_token',
    local_ip: '127.0.0.1',
    url: `http://127.0.0.1:${port ?? 8000}/?token=sow_mock_token`
  });
}

export async function getWebServerStatusIpc(): Promise<WebServerStatus> {
  return await invokeSafe<WebServerStatus>('get_web_server_status', {}, {
    is_running: false,
    host: '0.0.0.0',
    port: 8000,
    token: '',
    local_ip: '127.0.0.1',
    url: ''
  });
}

export async function regenerateWebServerTokenIpc(): Promise<WebServerStatus> {
  return await invokeSafe<WebServerStatus>('regenerate_web_server_token', {}, {
    is_running: false,
    host: '0.0.0.0',
    port: 8000,
    token: '',
    local_ip: '127.0.0.1',
    url: ''
  });
}






export interface DiscoveredApp {
  id: string;
  name: string;
  target: string;
  kind: 'app' | 'uwp' | 'protocol' | 'folder';
  aliases?: string[];
  is_game?: boolean;
  pinned?: boolean;
  blocked?: boolean;
  protected?: boolean;
}

export interface AppCatalogResult {
  apps: DiscoveredApp[];
  total: number;
  games: number;
  ambiguous?: string[];
}


export async function listInstalledApps(): Promise<AppCatalogResult | null> {
  if (!isTauri()) return null;
  try {
    return await invoke<AppCatalogResult>('app_catalog_list');
  } catch (e) {
    console.warn('[IPC] app_catalog_list failed:', e);
    return null;
  }
}


export async function refreshInstalledApps(): Promise<AppCatalogResult | null> {
  if (!isTauri()) return null;
  try {
    return await invoke<AppCatalogResult>('app_catalog_refresh');
  } catch (e) {
    console.warn('[IPC] app_catalog_refresh failed:', e);
    return null;
  }
}


export async function searchInstalledApps(
  query: string,
  limit?: number
): Promise<DiscoveredApp[]> {
  if (!isTauri()) return [];
  try {
    return await invoke<DiscoveredApp[]>('app_catalog_search', {
      query: query ?? null,
      limit: limit ?? null,
    });
  } catch (e) {
    console.warn('[IPC] app_catalog_search failed:', e);
    return [];
  }
}


export async function addManualApp(path: string, isGame?: boolean): Promise<DiscoveredApp | null> {
  if (!isTauri()) return null;
  try {
    return await invoke<DiscoveredApp>('app_manual_add', { path, isGame: isGame ?? null });
  } catch (e) {
    console.warn('[IPC] app_manual_add failed:', e);
    throw e;
  }
}


export async function removeManualApp(id: string): Promise<boolean> {
  if (!isTauri()) return false;
  try {
    return await invoke<boolean>('app_manual_remove', { id });
  } catch (e) {
    console.warn('[IPC] app_manual_remove failed:', e);
    return false;
  }
}


export async function listManualApps(): Promise<DiscoveredApp[]> {
  if (!isTauri()) return [];
  try {
    return await invoke<DiscoveredApp[]>('app_manual_list');
  } catch (e) {
    console.warn('[IPC] app_manual_list failed:', e);
    return [];
  }
}


export async function setBlockedApps(ids: string[]): Promise<void> {
  if (!isTauri()) return;
  try {
    await invoke('app_blocked_set', { ids });
  } catch (e) {
    console.warn('[IPC] app_blocked_set failed:', e);
  }
}

export async function openInBrowser(url: string): Promise<void> {
  if (isTauri()) {
    try {
      await invoke('open_in_browser', { url });
    } catch (e) {
      console.warn('[IPC] open_in_browser failed:', e);
    }
    return;
  }
  window.open(url, '_blank');
}

export async function broadcastWebBridgeEvent(eventType: string, data: any): Promise<void> {
  if (isTauri()) {
    try {
      await invoke('broadcast_web_bridge_event', { eventType, data });
    } catch (e) {
      console.debug('[WebBridge] broadcast failed:', e);
    }
  }
}

export async function updateSoulMemory(
  character: string,
  chat: string,
  force: boolean = false,
  maxDeltaChars?: number,
): Promise<any> {
  if (!isTauri()) return null;
  return await invoke('update_soul_memory', { character, chat, force, maxDeltaChars });
}

export async function commitMemoryUpdate(
  character: string,
  chat: string,
  msgCount: number,
): Promise<void> {
  if (!isTauri()) return;
  await invoke('commit_memory_update', { character, chat, msgCount });
}

export async function copySoulMemory(
  charName: string,
  fromChatId: string | null,
  toChatId: string,
): Promise<number> {
  if (!isTauri()) return 0;
  return await invoke<number>('copy_soul_memory', { charName, fromChatId, toChatId });
}

export async function resetSoulMemory(charName: string, chatId?: string): Promise<void> {
  if (!isTauri()) return;
  await invoke('reset_soul_memory', { charName, chatId: chatId || null });
}

export interface MemoryBatchProgressDto {
  accumulated: number;
  batch_size: number;
  ready: boolean;
  msg_count: number;
  last_count: number;
}

export async function getMemoryBatchProgress(
  charName: string,
  chatId?: string,
): Promise<MemoryBatchProgressDto | null> {
  if (!isTauri()) return null;
  try {
    return await invoke<MemoryBatchProgressDto>('get_memory_batch_progress', {
      charName,
      chatId: chatId || null,
    });
  } catch (e) {
    console.debug('[SoulMemory] get_memory_batch_progress failed:', e);
    return null;
  }
}

export interface MemorySearchResultDto {
  id: string;
  title: string;
  content: string;
  score: number;
  date: string;
  degraded?: boolean;
}

export async function rerankLoreCandidatesIpc(
  query: string,
  candidates: string[],
  topK: number = 2,
): Promise<Array<[number, number]>> {
  if (!isTauri() || candidates.length === 0) return [];
  try {
    return await invoke<Array<[number, number]>>('rerank_lore_candidates', {
      query,
      candidates,
      topK,
    });
  } catch (e) {
    console.debug('[Lore] rerank_lore_candidates failed:', e);
    return [];
  }
}

export interface EmbeddingStatusDto {
  e5_available: boolean;
  degraded: boolean;
  reranker_available: boolean;
  model: string;
}

export async function getEmbeddingStatusIpc(): Promise<EmbeddingStatusDto | null> {
  if (!isTauri()) return null;
  try {
    return await invoke<EmbeddingStatusDto>('get_embedding_status', {});
  } catch {
    return null;
  }
}

export async function searchMemoryEpisodes(
  charName: string,
  chatId?: string,
  query: string = '',
  limit: number = 3
): Promise<MemorySearchResultDto[]> {
  if (!isTauri()) return [];
  try {
    return await invoke<MemorySearchResultDto[]>('search_memory_episodes', {
      charName,
      chatId: chatId || null,
      query,
      limit,
    });
  } catch (e) {
    console.debug('[SoulMemory] search_memory_episodes failed:', e);
    return [];
  }
}

export async function forgetMemoryFact(
  charName: string,
  chatId: string | undefined,
  factText: string
): Promise<void> {
  if (!isTauri()) return;
  await invoke('forget_memory_fact', {
    charName,
    chatId: chatId || null,
    factText,
  });
}

export async function detectEmotion(text: string): Promise<string> {
  if (!isTauri()) {
    const match = text.match(/\[([a-z_]+)\]/i);
    return match ? match[1].toLowerCase() : '';
  }
  try {
    return await invoke<string>('detect_emotion', { text });
  } catch {
    return '';
  }
}


export async function countTokensBatchExact(texts: string[]): Promise<number[]> {
  if (!isTauri() || texts.length === 0) return texts.map(() => 0);
  try {
    return await invoke<number[]>('count_tokens_batch', { texts });
  } catch {
    return texts.map(() => 0);
  }
}

export async function ensureSoulMemoryIpc(charName: string): Promise<void> {
  if (!isTauri()) return;
  const name = (charName || '').trim();
  if (!name) return;
  try {
    await invoke('ensure_soul_memory', { charName: name });
  } catch (e) {
    console.warn('[IPC] ensure_soul_memory failed:', e);
  }
}

export async function stageAddNpcMemoryIpc(
  npcName: string,
  scope: string,
  text: string,
  turnIdx: number,
): Promise<void> {
  if (!isTauri()) return;
  try {
    await invoke('stage_add_npc_memory', { npcName, scope, text, turnIdx });
  } catch (e) {
    console.warn('[IPC] stage_add_npc_memory failed:', e);
  }
}

export async function stageRecallNpcMemoryIpc(
  npcName: string,
  scope: string,
  query: string,
  topK?: number,
): Promise<string[]> {
  if (!isTauri()) return [];
  try {
    return await invoke<string[]>('stage_recall_npc_memory', { npcName, scope, query, topK });
  } catch (e) {
    console.warn('[IPC] stage_recall_npc_memory failed:', e);
    return [];
  }
}


export async function updateDiscordRpcIpc(
  state: string,
  details: string,
  charName?: string,
  mode?: string,
): Promise<void> {
  if (!isTauri()) return;
  try {
    await invoke('update_discord_rpc', { state, details, charName: charName || null, mode: mode || null });
  } catch (e) {
    console.warn('[IPC] update_discord_rpc failed:', e);
  }
}

export async function clearDiscordRpcIpc(): Promise<void> {
  if (!isTauri()) return;
  try {
    await invoke('clear_discord_rpc');
  } catch (e) {
    console.warn('[IPC] clear_discord_rpc failed:', e);
  }
}

export async function startDiscordBotIpc(token?: string): Promise<DiscordBotStatus> {
  return await invokeSafe<DiscordBotStatus>('start_discord_bot', { token: token || null }, {
    state: 'stopped',
    guildCount: 0,
  });
}

export async function stopDiscordBotIpc(): Promise<void> {
  if (!isTauri()) return;
  try {
    await invoke('stop_discord_bot');
  } catch (e) {
    console.warn('[IPC] stop_discord_bot failed:', e);
  }
}

export async function getDiscordBotStatusIpc(): Promise<DiscordBotStatus> {
  return await invokeSafe<DiscordBotStatus>('get_discord_bot_status', {}, {
    state: 'stopped',
    guildCount: 0,
  });
}

export async function getDiscordBotConfigIpc(): Promise<DiscordBotConfig> {
  return await invokeSafe<DiscordBotConfig>('get_discord_bot_config', {}, {
    token: '',
    autoStart: false,
    allowedUserIds: [],
    allowedGuildIds: [],
    allowedChannelIds: [],
    cooldownSeconds: 5,
    defaultCharacter: '',
    channelBindings: {},
  });
}

export async function saveDiscordBotConfigIpc(config: DiscordBotConfig): Promise<void> {
  if (!isTauri()) return;
  await invoke('save_discord_bot_config', { config });
}

export async function getDiscordBindingsIpc(): Promise<Record<string, string>> {
  return await invokeSafe<Record<string, string>>('get_discord_bindings', {}, {});
}

export async function saveDiscordBindingsIpc(bindings: Record<string, string>): Promise<void> {
  if (!isTauri()) return;
  await invoke('save_discord_bindings', { bindings });
}

export async function sendDiscordReplyIpc(
  token: string,
  channelId: string,
  content: string,
  replyToMessageId?: string,
  isInteraction?: boolean,
  interactionToken?: string,
  characterName?: string,
): Promise<void> {
  if (!isTauri()) return;
  try {
    await invoke('send_discord_reply', {
      token,
      channelId,
      content,
      replyToMessageId: replyToMessageId || null,
      isInteraction: isInteraction ?? false,
      interactionToken: interactionToken || null,
      characterName: characterName || null,
    });
  } catch (e) {
    console.warn('[IPC] send_discord_reply failed:', e);
  }
}

export async function fetchDiscordGuildsIpc(token?: string): Promise<DiscordGuildInfo[]> {
  if (!isTauri()) return [];
  try {
    return await invoke<DiscordGuildInfo[]>('fetch_discord_guilds', { token: token || null });
  } catch (e) {
    console.warn('[IPC] fetch_discord_guilds failed:', e);
    return [];
  }
}

export async function fetchDiscordChannelsIpc(guildId: string, token?: string): Promise<DiscordChannelInfo[]> {
  if (!isTauri()) return [];
  try {
    return await invoke<DiscordChannelInfo[]>('fetch_discord_channels', { guildId, token: token || null });
  } catch (e) {
    console.warn('[IPC] fetch_discord_channels failed:', e);
    return [];
  }
}

export async function fetchDiscordMembersIpc(guildId: string, token?: string): Promise<DiscordMemberInfo[]> {
  if (!isTauri()) return [];
  try {
    return await invoke<DiscordMemberInfo[]>('fetch_discord_members', { guildId, token: token || null });
  } catch (e) {
    console.warn('[IPC] fetch_discord_members failed:', e);
    return [];
  }
}

export async function getDiscordChannelHistoryIpc(channelId: string, limit?: number): Promise<DiscordMessageRecord[]> {
  if (!isTauri()) return [];
  try {
    return await invoke<DiscordMessageRecord[]>('get_discord_channel_history', { channelId, limit: limit ?? null });
  } catch (e) {
    console.warn('[IPC] get_discord_channel_history failed:', e);
    return [];
  }
}

export async function fetchDiscordChannelMessagesIpc(
  channelId: string,
  limit?: number,
  token?: string,
): Promise<DiscordMessageRecord[]> {
  if (!isTauri()) return [];
  try {
    return await invoke<DiscordMessageRecord[]>('fetch_discord_channel_messages', {
      channelId,
      limit: limit ?? null,
      token: token || null,
    });
  } catch (e) {
    console.warn('[IPC] fetch_discord_channel_messages failed:', e);
    return [];
  }
}

export async function clearDiscordChannelHistoryIpc(channelId: string): Promise<void> {
  if (!isTauri()) return;
  try {
    await invoke('clear_discord_channel_history', { channelId });
  } catch (e) {
    console.warn('[IPC] clear_discord_channel_history failed:', e);
  }
}

export async function triggerDiscordTypingIpc(token?: string, channelId?: string): Promise<void> {
  if (!isTauri() || !channelId) return;
  try {
    await invoke('trigger_discord_typing', { token: token || null, channelId });
  } catch (e) {
    console.debug('[IPC] trigger_discord_typing failed:', e);
  }
}

export async function sendDiscordManualMessageIpc(
  channelId: string,
  content: string,
  token?: string,
  characterName?: string,
): Promise<void> {
  if (!isTauri()) return;
  try {
    await invoke('send_discord_manual_message', {
      channelId,
      content,
      token: token || null,
      characterName: characterName || null,
    });
  } catch (e) {
    console.warn('[IPC] send_discord_manual_message failed:', e);
  }
}

export async function acquireVoiceOwner(owner: string): Promise<boolean> {
  return invokeSafe('acquire_voice_owner', { owner }, false);
}
export async function releaseVoiceOwner(owner: string): Promise<void> {
  if (!isTauri()) return;
  try { await invoke('release_voice_owner', { owner }); } catch {}
}


export async function listLoungeRooms(): Promise<any[]> {
  return invokeSafe('list_lounge_rooms', {}, []);
}
export async function getLoungeRoom(roomId: string): Promise<any | null> {
  return invokeSafe('get_lounge_room', { roomId }, null);
}
export async function createLoungeRoom(room: any): Promise<any | null> {
  if (!isTauri()) return room;
  return invoke('create_lounge_room', { room });
}
export async function saveLoungeRoom(room: any): Promise<any | null> {
  if (!isTauri()) return room;
  return invoke('save_lounge_room', { room });
}
export async function deleteLoungeRoom(roomId: string): Promise<void> {
  if (!isTauri()) return;
  await invoke('delete_lounge_room', { roomId });
}
export async function appendLoungeMessage(roomId: string, message: any): Promise<any> {
  if (!isTauri()) return message;
  return invoke('append_lounge_message', { roomId, message });
}
export async function listLoungeMessages(roomId: string, limit?: number, offset?: number): Promise<any[]> {
  return invokeSafe('list_lounge_messages', { roomId, limit: limit ?? null, offset: offset ?? null }, []);
}
export async function saveLoungeSummary(roomId: string, summary: any): Promise<any> {
  if (!isTauri()) return summary;
  return invoke('save_lounge_summary', { roomId, summary });
}
export async function getLoungeSummary(roomId: string): Promise<any | null> {
  return invokeSafe('get_lounge_summary', { roomId }, null);
}
export async function editLoungeMessage(roomId: string, messageId: string, content: string): Promise<any | null> {
  if (!isTauri()) return { id: messageId, content };
  return invoke('edit_lounge_message', { roomId, messageId, content });
}
export async function clearLoungeHistory(roomId: string): Promise<void> {
  if (!isTauri()) return;
  await invoke('clear_lounge_history', { roomId });
}
export async function deleteLoungeMessage(roomId: string, messageId: string): Promise<void> {
  if (!isTauri()) return;
  await invoke('delete_lounge_message', { roomId, messageId });
}
