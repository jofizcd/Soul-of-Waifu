import type { ChatMessage, MessageSender, InputMode, DiceRollResult } from '../types/chat';
import { charactersStore, compareShardMessages } from './characters.svelte';
import { dialogStore } from './dialog.svelte';
import { describeToolCall, resolveEnabledTools, getExternalTools, buildToolCapabilitiesPrompt } from '../tools/registry';
import { settingsStore } from './settings.svelte';
import { modelsStore } from './models.svelte';
import {
  extractThinkingBlock,
  formatCanonicalDirectorDirective,
  formatDirectorNoteDirective,
  parseModelOutput,
  estimateTokenCount,
  stripStateUpdateTags,
  extractEmotionTag,
  stripPartialStateTag,
  evaluateDiceRoll,
} from '../utils/chat-parsers';
import { stripReasoningForPrompt, mergeFinalThought } from '../utils/reasoning-tags';
import { buildAssembledPrompt, type ChatTurnInput, type AssembledPrompt, buildSummaryPromptBlocks, validateSummaryText, trimSummaryToBudget, applyMacros, resolveMacrosForDisplay, getLastMacroResolution, type LoreRuntimeState, selectLoreEntries, DEFAULT_SUMMARY_SYSTEM_PROMPT } from '../utils/prompt-engine';
import { contextFromChatMessages } from '../utils/time-context';
import {
  computeResponseReserve,
  computeSummaryChunkBudget,
  resolveContextSize,
  type ContextSizeResolution,
} from '../core/context';
import { evaluateVariableTurn, type VariableDiffItem } from '../agents/variable-agent';
import { addItemToList, removeItemFromList, parseItemNameAndQty, hydrateCustomItemMetadata, clearCustomItemMetadata } from '../utils/item-analyzer';
import { playPickupSound } from '../utils/rpg-audio';
import { seedVariablesState, migrateVariablesState } from '../utils/variable-utils';
import { looksLikeVisionRejection, chatSendWithTools, sendViaActiveProvider, resolveLocalEndpoint, sendSummary, sendSummaryDetailed, looksLikeContextOverflow, REASONING_EFFORT_TO_BUDGET, resolveChatProvider as resolveChatProviderFromNames } from '../api/chat-client';
import {
  resolveTranslateEngine,
  normalizeTranslateTarget,
  stripHtmlForTranslation,
  aiTranslateSystemPrompt,
  cleanAiTranslation,
  type CachedTranslation,
} from '../utils/translate';
import { resolveAvatarUrl } from '../utils/avatar';
import { clipTextSafe } from '../utils/bytes';
import { loadGeneratedImageSrc } from '../message-images';
import { mergeGreetingVariants, findGreetingMessage } from '../greeting-variants';
import { appLogger } from '../utils/logger';
import { branchChat, mutateVariables, isTauri, translateText, setMessageExtra, backfillMessageTimestamps, broadcastWebBridgeEvent, detectEmotion, invokeSafe, copySoulMemory, resetSoulMemory, rerankLoreCandidatesIpc } from '../ipc';
import { updateAfterResponse as soulMemoryUpdateAfterResponse } from '../soul-memory-agent';
import { i18n } from '../i18n/translations.svelte';
import { FOLDER_ALL, FOLDER_FAVORITES, isCustomFolder, normalizeFolderName } from '../i18n/chat-folders';
import { ttsStore } from './tts.svelte';
import { buildSpeakParams } from '../utils/tts-model-registry';
import { memoryStore } from './memory.svelte';
import { sow_toast } from './toast.svelte';
import { tokenStore } from './tokens.svelte';
import { EMPTY_TURN_PLACEHOLDER } from '../api/chat-client';
import type { ShardMessageAttachment, ShardToolUse } from '../types/contracts';
import {
  stageFiles,
  stagedToStored,
  persistStaged,
  toImageParts,
  attachmentTextBlock,
  attachmentImageMarker,
  attachmentNoVisionNotice,
  visionStyleFor,
  providerStyleFor,
  imageB64,
  type StagedAttachment,
} from '../chat-attachments';
import {
  saveChatAttachment,
  resolveChatAttachment,
  readChatAttachment,
} from '../ipc';
import {
  CHAT_CONTEXT_FALLBACK_TOKENS,
  CHAT_DEFAULT_MAX_TOKENS,
  CHAT_DEFAULT_TEMPERATURE,
  CHAT_DEFAULT_TOP_P,
  CHAT_LORE_MAX_TOKENS,
  CHAT_MEMORY_TRUNC_CHARS,
  CHAT_RAG_CONTEXT_CHARS,
  CHAT_RAG_QUERY_CHARS,
  CHAT_RAG_RECENT_TURNS,
  CHAT_SUMMARY_PRESSURE_RATIO,
  CHAT_SUMMARY_SOFT_RATIO,
  CHAT_SUMMARY_CHUNK_MESSAGES,
  CHAT_SUMMARY_CHUNK_TOKENS,
  CHAT_SUMMARY_MAX_OUTPUT_TOKENS,
  CHAT_SUMMARY_MIN_OUTPUT_TOKENS,
  CHAT_SUMMARY_MIN_CHUNK_TOKENS,
  CHAT_SUMMARY_TURNS,
  CHAT_TOPIC_TRUNC_CHARS,
  CHAT_USER_TRUNC_CHARS,
  CHAT_VARIABLE_HISTORY_TOTAL_CHARS,
  CHAT_VARIABLE_HISTORY_TURNS,
  CHAT_VARIABLE_TOAST_MS,
  CHAT_VARIABLE_TURN_CHARS,
} from '../chat-constants';
function shortErr(err: unknown): string {
  return String((err as any)?.message || err || '').slice(0, 300);
}
function readDirectorNote(raw: unknown): string | undefined {
  return typeof raw === 'string' && raw.trim() ? raw.trim() : undefined;
}
function stripSystemSection(content: string, tag: string): string {
  if (typeof content !== 'string' || !content.includes(tag)) return content;
  const start = content.indexOf(tag);
  if (start < 0) return content;
  const rest = content.slice(start + tag.length);
  const next = rest.indexOf('\n\n');
  const tail = next >= 0 ? rest.slice(next) : '';
  return (content.slice(0, start) + tail).replace(/\n{3,}/g, '\n\n').trim();
}
export function shrinkMessagesForContext(
  messages: { role: string; content: any }[],
  level: number,
): { role: string; content: any }[] | null {
  const system = messages.filter((m) => m.role === 'system');
  const rest = messages.filter((m) => m.role !== 'system');
  if (!rest.length) return null;
  const trimSystem = (dropLore: boolean, dropSummary: boolean) =>
    system.map((m) => {
      let text = typeof m.content === 'string' ? m.content : '';
      if (dropLore) text = stripSystemSection(text, '[WORLD LORE & KNOWLEDGE]');
      if (dropSummary) text = stripSystemSection(text, '[Story Summary:');
      return { ...m, content: text };
    });
  if (level <= 1) {
    const keep = Math.max(2, Math.ceil(rest.length * 0.75));
    return [...system, ...rest.slice(-keep)];
  }
  if (level === 2) {
    const keep = Math.max(2, Math.ceil(rest.length * 0.4));
    return [...trimSystem(true, false), ...rest.slice(-keep)];
  }
  return [...trimSystem(true, true), rest[rest.length - 1]];
}
interface ResolvedSendAttachments {
  images: import('../utils/prompt-engine').ImageAttachment[];
  fileBlocks: string[];
  style: 'openai' | 'anthropic';
}
export let lastAssemblyFailure = '';
export function clearAssemblyFailure() {
  lastAssemblyFailure = '';
}
export interface CharacterItem {
  id: string;
  name: string;
  tagline: string;
  description?: string;
  descriptionSnippet?: string;
  selected_persona?: string;
  avatar: string;
  personality: string;
  scenario?: string;
  firstMessage: string;
  folder: string;
  provider: string;
  voice?: string;
  ttsSpeed?: number;
  tokensCount?: number;
  tags?: string[];
  current_text_to_speech?: string;
  voice_type?: string;
  custom_base_url?: string;
  custom_api_key?: string;
  custom_model?: string;
  custom_voice?: string;
  custom_response_format?: string;
  custom_speed?: number;
  custom_instructions?: string;
  alltalk_server_url?: string;
  alltalk_voice?: string;
  alltalk_lang?: string;
  supertonic_lang?: string;
  supertonic_sid?: number;
  supertonic_speed?: number;
  fish_model?: string;
  fish_speed?: number;
  tts_volume?: number;
  rvc_enabled?: boolean;
  rvc_strict?: boolean;
  rvc_file?: string;
  rvc_f0up_key?: number;
  rvc_index_rate?: number;
  rvc_protect?: number;
  qwen_model_size?: string;
  qwen_language?: string;
  qwen_device?: string;
  qwen_mode?: string;
  qwen_preset?: string;
  qwen_style?: string;
  qwen_prompt?: string;
  current_sow_system_mode?: string;
  expression_images_folder?: string;
  sowlive_model?: string;
  vrm_model_file?: string;
}
export interface UserPersona {
  id: string;
  name: string;
  avatar: string;
  description: string;
}
export interface SystemPromptPreset {
  id: string;
  name: string;
  content: string;
}
export interface LorebookItem {
  id: string;
  title: string;
  keys: string[];
  content: string;
  enabled: boolean;
}
export interface RpgQuest {
  id: string;
  title: string;
  description: string;
  step: string;
  completed: boolean;
}
export interface DangerClock {
  id: string;
  name: string;
  current: number;
  max: number;
  color: string;
}
export interface ChatSessionInfo {
  id: string;
  name: string;
  count: number;
  created_at: string;
  current: boolean;
}
class ChatStore {
  characters = $state<CharacterItem[]>([]);
  static readonly EMPTY_CHARACTER: CharacterItem = {
    id: '',
    name: 'No character',
    tagline: 'Create a character in the hub',
    avatar: '',
    personality: '',
    firstMessage: '',
    folder: FOLDER_ALL,
    provider: 'Local LLM',
  };
  folders = $state<string[]>([FOLDER_ALL]);
  activeFolder = $state<string>(FOLDER_ALL);
  activeCharacterId = $state<string>('');
  charFolders = $state<Record<string, string>>({});
  charFavorites = $state<Record<string, boolean>>({});
  scrollTrigger = $state<number>(0);
  requestScrollToBottom(): void {
    this.scrollTrigger++;
  }
  private static readonly FOLDERS_KEY = 'sow_folders_v3';
  private static readonly CHAR_FOLDERS_KEY = 'sow_char_folders_v3';
  private static readonly CHAR_FAVORITES_KEY = 'sow_char_favorites_v3';
  private static readonly CHAT_WALLPAPER_KEY = 'sow_chat_wallpaper_v3';
  private static readonly CHAT_WALLPAPER_OPACITY_KEY = 'sow_chat_wallpaper_opacity_v3';
  private static readonly STAGE_BG_KEY = 'sow_stage_bg_v3';
  private static readonly STAGE_BG_OPACITY_KEY = 'sow_stage_bg_opacity_v3';
  constructor() {
    this.loadFolders();
    this.loadBackdrops();
  }
  private loadFolders(): void {
    if (typeof localStorage === 'undefined') return;
    try {
      const rawFolders = localStorage.getItem(ChatStore.FOLDERS_KEY);
      if (rawFolders) {
        const parsed = JSON.parse(rawFolders);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const custom = parsed
            .filter((f) => typeof f === 'string')
            .map((f) => normalizeFolderName(f as string))
            .filter(isCustomFolder);
          this.folders = [FOLDER_ALL, ...new Set(custom)];
        }
      }
      this.folders = [FOLDER_ALL, ...this.folders.filter(isCustomFolder)];
      const rawMap = localStorage.getItem(ChatStore.CHAR_FOLDERS_KEY);
      if (rawMap) {
        const parsed = JSON.parse(rawMap);
        if (parsed && typeof parsed === 'object') this.charFolders = parsed;
      }
      const rawFavs = localStorage.getItem(ChatStore.CHAR_FAVORITES_KEY);
      if (rawFavs) {
        const parsed = JSON.parse(rawFavs);
        if (parsed && typeof parsed === 'object') this.charFavorites = parsed;
      }
      for (const [id, f] of Object.entries(this.charFolders)) {
        const normalized = normalizeFolderName(f);
        if (normalized === FOLDER_FAVORITES) {
          this.charFavorites[id] = true;
          this.charFolders[id] = FOLDER_ALL;
        } else {
          this.charFolders[id] = normalized;
        }
      }
    } catch (err) {
      appLogger.warn('chat', `Failed to load folders: ${shortErr(err)}`);
    }
  }

  private saveFolders(): void {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(ChatStore.FOLDERS_KEY, JSON.stringify(this.folders));
      localStorage.setItem(ChatStore.CHAR_FOLDERS_KEY, JSON.stringify(this.charFolders));
      localStorage.setItem(ChatStore.CHAR_FAVORITES_KEY, JSON.stringify(this.charFavorites));
    } catch (err) {
      appLogger.warn('chat', `Failed to save folders: ${shortErr(err)}`);
    }
    this.pushUiState();
  }


  private loadBackdrops(): void {
    if (typeof localStorage === 'undefined') return;
    try {
      const wp = localStorage.getItem(ChatStore.CHAT_WALLPAPER_KEY);
      if (typeof wp === 'string') this.chatWallpaper = wp;
      const wpo = Number(localStorage.getItem(ChatStore.CHAT_WALLPAPER_OPACITY_KEY));
      if (Number.isFinite(wpo)) this.chatWallpaperOpacity = Math.min(80, Math.max(10, wpo));
      const sb = localStorage.getItem(ChatStore.STAGE_BG_KEY);
      if (typeof sb === 'string') this.stageBackground = sb;
      const sbo = Number(localStorage.getItem(ChatStore.STAGE_BG_OPACITY_KEY));
      if (Number.isFinite(sbo)) this.stageBackgroundOpacity = Math.min(100, Math.max(10, sbo));
    } catch (err) {
      appLogger.warn('chat', `Failed to load backdrops: ${shortErr(err)}`);
    }
  }

  private saveBackdrops(): void {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(ChatStore.CHAT_WALLPAPER_KEY, this.chatWallpaper);
      localStorage.setItem(ChatStore.CHAT_WALLPAPER_OPACITY_KEY, String(this.chatWallpaperOpacity));
      localStorage.setItem(ChatStore.STAGE_BG_KEY, this.stageBackground);
      localStorage.setItem(ChatStore.STAGE_BG_OPACITY_KEY, String(this.stageBackgroundOpacity));
    } catch (err) {
      appLogger.warn('chat', `Failed to save backdrops: ${shortErr(err)}`);
    }
    this.pushUiState();
  }


  private pushUiState(): void {
    try {
      const settings: any = settingsStore as any;
      if (!settings || typeof settings.setUiState !== 'function') return;
      settings.setUiState({
        folders: [...this.folders],
        charFolders: { ...this.charFolders },
        chatWallpaper: this.chatWallpaper,
        chatWallpaperOpacity: this.chatWallpaperOpacity,
        stageBackground: this.stageBackground,
        stageBackgroundOpacity: this.stageBackgroundOpacity,
      });
    } catch {}
  }


  applyUiStateFromDisk(): void {
    try {
      const settings: any = settingsStore as any;
      if (!settings || settings.hasDiskUiState !== true) return;
      const ui = settings.uiState;
      if (!ui || typeof ui !== 'object') return;
      if (Array.isArray(ui.folders) && ui.folders.length > 0) {
        const custom: string[] = (ui.folders as unknown[])
          .filter((f: unknown) => typeof f === 'string')
          .map((f: unknown) => normalizeFolderName(f as string))
          .filter(isCustomFolder);
        this.folders = [FOLDER_ALL, ...new Set(custom)];
      }
      if (ui.charFolders && typeof ui.charFolders === 'object') {
        const next: Record<string, string> = {};
        for (const [id, folder] of Object.entries(ui.charFolders)) {
          next[id] = normalizeFolderName(folder as string);
        }
        this.charFolders = next;
      }
      if (typeof ui.chatWallpaper === 'string') this.chatWallpaper = ui.chatWallpaper;
      if (Number.isFinite(ui.chatWallpaperOpacity)) {
        this.chatWallpaperOpacity = Math.min(80, Math.max(10, ui.chatWallpaperOpacity));
      }
      if (typeof ui.stageBackground === 'string') this.stageBackground = ui.stageBackground;
      if (Number.isFinite(ui.stageBackgroundOpacity)) {
        this.stageBackgroundOpacity = Math.min(100, Math.max(10, ui.stageBackgroundOpacity));
      }
      this.saveFolders();
      this.saveBackdrops();
    } catch (err) {
      appLogger.warn('chat', `Failed to apply disk UI state: ${shortErr(err)}`);
    }
  }

  getCharacterFolder(id: string, fallback = FOLDER_ALL): string {
    const normalized = normalizeFolderName(this.charFolders[id] ?? fallback);
    if (normalized === FOLDER_FAVORITES) {
      this.charFavorites[id] = true;
      this.charFolders[id] = FOLDER_ALL;
      return FOLDER_ALL;
    }
    return normalized;
  }

  setCharacterFolder(id: string, folder: string): void {
    const normalized = normalizeFolderName(folder);
    if (normalized === FOLDER_FAVORITES) {
      this.charFavorites[id] = true;
      if (!this.charFolders[id] || normalizeFolderName(this.charFolders[id]) === FOLDER_FAVORITES) {
        this.charFolders[id] = FOLDER_ALL;
      }
    } else {
      this.charFolders[id] = normalized;
    }
    this.saveFolders();
  }

  isFavorite(id: string): boolean {
    return Boolean(this.charFavorites[id] || normalizeFolderName(this.charFolders[id]) === FOLDER_FAVORITES);
  }

  setFavorite(id: string, fav: boolean): void {
    if (fav) {
      this.charFavorites[id] = true;
    } else {
      delete this.charFavorites[id];
    }
    if (normalizeFolderName(this.charFolders[id]) === FOLDER_FAVORITES) {
      this.charFolders[id] = FOLDER_ALL;
    }
    this.saveFolders();
  }

  toggleFavorite(id: string): boolean {
    const next = !this.isFavorite(id);
    this.setFavorite(id, next);
    return next;
  }

  renameCharacter(oldName: string, newName: string): void {
    if (this.charFolders[oldName]) {
      this.charFolders[newName] = this.charFolders[oldName];
      delete this.charFolders[oldName];
    }
    if (this.charFavorites[oldName]) {
      this.charFavorites[newName] = this.charFavorites[oldName];
      delete this.charFavorites[oldName];
    }
    this.saveFolders();
  }

  activeCharacter = $derived<CharacterItem>(
    this.characters.find(c => c.id === this.activeCharacterId) ||
    charactersStore.characters.find(c => c.id === this.activeCharacterId || c.name === this.activeCharacterId) ||
    this.characters[0] ||
    charactersStore.characters[0] ||
    ChatStore.EMPTY_CHARACTER
  );

  activeChatId = $derived<string>(charactersStore.activeShard?.current_chat || 'default');

  messages = $state<ChatMessage[]>([]);

  activeInputMode = $state<InputMode>('say');
  isStreaming = $state<boolean>(false);

  stoppingTurn = $state<boolean>(false);
  directorNote = $state<string>('');
  chatWallpaper = $state<string>('');
  chatWallpaperOpacity = $state<number>(35);

  stageBackground = $state<string>('');
  stageBackgroundOpacity = $state<number>(100);
  isStatusHudOpen = $state<boolean>(false);
  latestVariableDiffs = $state<VariableDiffItem[]>([]);
  private variableToastTimeout: any = null;

  toggleStatusHud(): void {
    this.isStatusHudOpen = !this.isStatusHudOpen;
  }

  notifyVariableChanges(diffs: VariableDiffItem[]): void {
    if (!diffs || diffs.length === 0) return;
    this.latestVariableDiffs = diffs;

    try {
      for (const d of diffs) {
        if (d.type === 'list' && typeof d.changeDisplay === 'string' && d.changeDisplay.includes('+')) {
          playPickupSound();
          break;
        }
      }
    } catch {}

    if (this.variableToastTimeout) clearTimeout(this.variableToastTimeout);
    this.variableToastTimeout = setTimeout(() => {
      this.latestVariableDiffs = [];
    }, 4500);
  }

  clearVariableDiffs(): void {
    if (this.variableToastTimeout) clearTimeout(this.variableToastTimeout);
    this.latestVariableDiffs = [];
  }

  activeVariables = $derived.by(() => {
    return (charactersStore.activeShard?.sow_variables || []) as import('../types/contracts').SowVariableSchema[];
  });

  activeVariablesState = $derived.by(() => {
    const shard: any = charactersStore.activeShard;
    const cid = shard?.current_chat || 'default';
    const session = shard?.chats?.[cid];
    return (session?.variables_state || {}) as Record<string, any>;
  });


  private lastVariableTurnKey: string | null = null;

  private pushVariableHistory(session: any, entry: { msg_id: string; before: Record<string, any>; after: Record<string, any>; source: 'agent' | 'manual' | 'reset' | 'import' }): void {
    if (!session) return;
    session.variable_history = Array.isArray(session.variable_history) ? session.variable_history : [];
    session.variable_history.push({ ...entry, at: Date.now() });
    if (session.variable_history.length > 20) {
      session.variable_history = session.variable_history.slice(-20);
    }
  }

  async mutateActiveVariable(varId: string, value: any, operation: 'set' | 'add' = 'set'): Promise<void> {
    const shard: any = charactersStore.activeShard;
    if (!shard) return;
    const charName = shard.character_name || this.activeCharacter?.name || '';
    const chatId = shard.current_chat || 'default';
    const session = shard.chats?.[chatId];
    if (!session) return;

    const before = { ...(session.variables_state || {}) };
    try {
      const updates = { [varId]: value };
      const applied = await mutateVariables(charName, chatId, updates, operation);
      if (applied && typeof applied === 'object' && !Array.isArray(applied)) {
        const isFull = (shard.sow_variables || []).every((v: any) => v.id in (applied as any));
        session.variables_state = isFull
          ? { ...(applied as Record<string, any>) }
          : { ...before, ...(applied as Record<string, any>) };
      } else {
        session.variables_state = { ...before, [varId]: value };
      }
      this.pushVariableHistory(session, { msg_id: `manual-${Date.now()}`, before, after: { ...session.variables_state }, source: 'manual' });
      await charactersStore.saveActiveShard();
    } catch (err) {
      appLogger.warn('chat', `mutateActiveVariable failed: ${shortErr(err)}`);
    }
  }



  async addInventoryItem(name: string, quantity = 1, customVarId?: string): Promise<void> {
    const vars = this.activeVariables;
    const invVar = customVarId
      ? vars.find((v) => v.id === customVarId || v.name === customVarId)
      : vars.find((v) => v.type === 'list' || (!v.type && Array.isArray((v as any).default)));

    if (!invVar) return;
    const current = this.activeVariablesState[invVar.id] ?? this.activeVariablesState[invVar.name] ?? (invVar as any).default ?? [];
    const currentList: string[] = Array.isArray(current) ? [...current].map(String) : [];
    const nextList = addItemToList(currentList, name, quantity);
    await this.mutateActiveVariable(invVar.id, nextList, 'set');
  }

  async removeInventoryItem(name: string, quantity = 1, customVarId?: string): Promise<void> {
    const vars = this.activeVariables;
    const invVar = customVarId
      ? vars.find((v) => v.id === customVarId || v.name === customVarId)
      : vars.find((v) => v.type === 'list' || (!v.type && Array.isArray((v as any).default)));
    if (!invVar) return;
    const current = this.activeVariablesState[invVar.id] ?? this.activeVariablesState[invVar.name] ?? (invVar as any).default ?? [];
    const currentList: string[] = Array.isArray(current) ? [...current].map(String) : [];
    const nextList = removeItemFromList(currentList, name, quantity);
    await this.mutateActiveVariable(invVar.id, nextList, 'set');
  }





  async useInventoryItem(itemName: string, customVarId?: string): Promise<void> {
    const { name } = parseItemNameAndQty(itemName);
    const shard: any = charactersStore.activeShard;
    if (!shard) return;
    const charName = shard.character_name || this.activeCharacter?.name || '';
    const chatId = shard.current_chat || 'default';
    const session = shard.chats?.[chatId];
    if (!session) return;

    const vars = this.activeVariables;
    const invVar = customVarId
      ? vars.find((v) => v.id === customVarId || v.name === customVarId)
      : vars.find((v) => v.type === 'list' || (!v.type && Array.isArray((v as any).default)));
    const before = { ...(session.variables_state || {}) };
    const nextState: Record<string, any> = { ...before };

    if (invVar) {
      const current = before[invVar.id] ?? before[invVar.name] ?? (invVar as any).default ?? [];
      const currentList: string[] = Array.isArray(current) ? [...current].map(String) : [];
      nextState[invVar.id] = removeItemFromList(currentList, name, 1);
    }

    const usedLower = name.toLowerCase();
    const scopeVars = invVar ? [invVar] : (vars as any[]);
    for (const v of scopeVars) {
      const effects = Array.isArray((v as any).use_effects) ? (v as any).use_effects : [];
      for (const fx of effects) {
        if (!fx?.var) continue;
        if (typeof fx.item === 'string' && fx.item.trim()) {
          const needle = fx.item.trim().toLowerCase();
          if (!usedLower.includes(needle) && !needle.includes(usedLower)) continue;
        }
        const target = vars.find((t) => t.id === fx.var || t.name === fx.var);
        if (!target) continue;
        if (fx.set !== undefined) {
          nextState[target.id] = fx.set;
        } else if (typeof fx.delta === 'number' && fx.delta !== 0) {
          const cur = Number(nextState[target.id] ?? before[target.id] ?? (target as any).default ?? 0) || 0;
          let next = cur + fx.delta;
          if ((target as any).type === 'float') next = Math.round(next * 10) / 10;
          else next = Math.trunc(next);
          if ((target as any).min !== undefined) next = Math.max((target as any).min, next);
          if ((target as any).max !== undefined) next = Math.min((target as any).max, next);
          nextState[target.id] = next;
        }
      }
    }

    try {
      const applied = await mutateVariables(charName, chatId, nextState, 'set');
      if (applied && typeof applied === 'object' && !Array.isArray(applied)) {
        const isFull = (vars as any[]).every((v: any) => v.id in (applied as any));
        session.variables_state = isFull ? { ...(applied as Record<string, any>) } : { ...nextState };
      } else {
        session.variables_state = { ...nextState };
      }
      this.pushVariableHistory(session, { msg_id: `use-${Date.now()}`, before, after: { ...session.variables_state }, source: 'manual' });
      await charactersStore.saveActiveShard();
    } catch (err) {
      appLogger.warn('chat', `useInventoryItem failed: ${shortErr(err)}`);
    }
  }

  activePersonaId = $state<string>('');

  personas = $derived.by<UserPersona[]>(() => {
    const pObj = settingsStore.userData?.personas;
    if (!pObj || Object.keys(pObj).length === 0) {
      return [{
        id: 'default',
        name: 'User',
        avatar: '',
        description: ''
      }];
    }
    return Object.entries(pObj).map(([id, p]) => ({
      id,
      name: p.name || p.user_name || id,
      avatar: p.avatar || p.user_avatar || '',
      description: p.description || p.user_description || '',
    }));
  });

  activePersona = $derived.by<UserPersona>(() => {
    const list = this.personas;
    const shardPersona = (charactersStore.activeShard as any)?.selected_persona;
    const rawTarget =
      this.activePersonaId ||
      (shardPersona && shardPersona !== 'default' && shardPersona !== 'None' ? shardPersona : null) ||
      settingsStore.userData?.default_persona;
    const target =
      rawTarget === 'default' || rawTarget === 'None'
        ? settingsStore.userData?.default_persona || 'default'
        : rawTarget;
    return (
      list.find((p) => p.id === target || p.name === target) ||
      list.find((p) => p.id === settingsStore.userData?.default_persona || p.name === settingsStore.userData?.default_persona) ||
      list[0] || {
        id: 'default',
        name: 'User',
        avatar: '',
        description: '',
      }
    );
  });

  async setPersona(personaId: string): Promise<void> {
    this.activePersonaId = personaId;
    try {
      const shard: any = charactersStore.activeShard;
      if (shard) {
        shard.selected_persona = personaId;
        await charactersStore.saveActiveShard();
      }
      const activeChar = this.activeCharacter;
      if (activeChar?.id) {
        this.updateCharacter(activeChar.id, { selected_persona: personaId });
      }
    } catch (err) {
      appLogger.warn('chat', `setPersona persist failed: ${shortErr(err)}`);
    }
    const persona = this.personas.find((p) => p.id === personaId) || this.activePersona;
    void broadcastWebBridgeEvent('persona_changed', {
      id: persona.id,
      name: persona.name,
      has_avatar: Boolean(persona.avatar),
    });
  }


  defaultPersona = $derived.by<UserPersona>(() => {
    const list = this.personas;
    const target = settingsStore.userData?.default_persona;
    return (
      list.find((p) => p.id === target || p.name === target) ||
      list[0] || {
        id: 'default',
        name: 'User',
        avatar: '',
        description: '',
      }
    );
  });

  activeSystemPromptId = $state<string>('');

  systemPrompts = $derived.by<SystemPromptPreset[]>(() => {
    const presetsObj = settingsStore.userData?.presets;
    if (presetsObj && Object.keys(presetsObj).length > 0) {
      return Object.entries(presetsObj).map(([id, p]) => ({
        id,
        name: p.name || id,
        content: p.prompt || p.content || '',
      }));
    }
    return [
      {
        id: 'sow-classic',
        name: 'Soul of Waifu Classic (v3.0.0)',
        content: 'You are {{char}}. Your conversation partner is {{user}}. Stay in character.'
      }
    ];
  });

  activeSystemPrompt = $derived.by<SystemPromptPreset>(() => {
    const list = this.systemPrompts;
    return (
      list.find((p) => p.id === this.activeSystemPromptId || p.name === this.activeSystemPromptId) ||
      list[0] || {
        id: 'sow-classic',
        name: 'Soul of Waifu Classic (v3.0.0)',
        content: 'You are {{char}}. Your conversation partner is {{user}}. Stay in character.'
      }
    );
  });

  lorebooks = $state<LorebookItem[]>([]);

  rpgQuests = $state<RpgQuest[]>([]);

  dangerClocks = $state<DangerClock[]>([]);

  worldState = $state({
    location: '',
    weather: '',
    timeOfDay: ''
  });










  contextResolution = $derived.by((): ContextSizeResolution => {
    const llm: any = (settingsStore as any).localLlm;
    const bd: any = (llm as any)?.breakdown || llm;
    return resolveContextSize({
      configured: llm?.contextSize,
      modelMaxContext: bd?.max_context,
      fallback: CHAT_CONTEXT_FALLBACK_TOKENS,
    });
  });

  contextMaxTokens = $derived(this.contextResolution.tokens);

  isUnlimitedContext = $derived(this.contextResolution.unlimited);

  chatMaxOutputTokens = $derived.by(() => {
    const llm: any = (settingsStore as any).localLlm;
    const n = Number(llm?.maxTokens);
    let out = Number.isFinite(n) && n > 0 ? Math.floor(n) : CHAT_DEFAULT_MAX_TOKENS;
    if (llm?.enableReasoningMode !== false) {
      const effort = llm?.reasoningEffort || 'none';
      const budget = REASONING_EFFORT_TO_BUDGET[effort];
      if (effort !== 'none' && budget) out = Math.max(out, budget + 1024);
    }
    return out;
  });








  observedReplyTokens = $derived.by(() => {
    const out: number[] = [];
    for (let i = this.messages.length - 1; i >= 0; i--) {
      const m = this.messages[i];
      if (m.sender === 'user' || m.error) continue;
      const text = (m.text || '').trim();
      if (!text) continue;
      out.push(tokenStore.heuristic(text));
      if (out.length >= 24) break;
    }
    return out;
  });

  chatResponseReserve = $derived(
    computeResponseReserve(
      this.contextMaxTokens,
      this.chatMaxOutputTokens,
      this.observedReplyTokens,
    ),
  );
  private lastAssembly = $state<{key:string; prompt:AssembledPrompt} | null>(null);
  private get assemblyKey(){ return JSON.stringify([this.activeCharacterId,this.activeChatId,this.contextMaxTokens,this.chatMaxOutputTokens]); }
  get lastAssembledPrompt(){return this.lastAssembly?.key===this.assemblyKey ? this.lastAssembly.prompt : null}
  set lastAssembledPrompt(prompt:AssembledPrompt|null){this.lastAssembly=prompt?{key:this.assemblyKey,prompt}:null}


  loreRuntimeState: LoreRuntimeState = {};


  resetLoreRuntimeForChat(): void {
    this.loreRuntimeState = {};
  }


  resolveEnginePersonas(
    shard: any,
    userData: any,
  ): { personasMap: Record<string, any>; selectedPersonaId: string } {
    const rawPersonas = userData?.personas;
    const personasMap: Record<string, any> =
      rawPersonas && typeof rawPersonas === 'object' ? { ...rawPersonas } : {};
    const activeP = this.activePersona;
    if (activeP?.id) {
      personasMap[activeP.id] = {
        id: activeP.id,
        name: activeP.name,
        user_name: activeP.name,
        description: activeP.description,
        user_description: activeP.description,
      };
    }
    const selectedPersonaId = activeP?.id || 'default';
    return { personasMap, selectedPersonaId };
  }

  getAssembledPrompt(
    pendingPrompt: string = '',
    directorNoteOverride?: string,
    excludeUserId?: string,
  ): AssembledPrompt | null {
    try {
      const shard: any = charactersStore.activeShard;
      const chatId: string = shard?.current_chat || 'default';
      const session = shard?.chats?.[chatId];
      const llm: any = (settingsStore as any).localLlm;
      const userData: any = (settingsStore as any).userData;
      const char: any = this.activeCharacter;
      if (!char?.name) return null;
      const modules: any = (settingsStore as any).modules;
      const enableMemory = Boolean(modules?.enableSoulMemory);
      const enginePersonas = this.resolveEnginePersonas(shard, userData);

      const memoryBlocks: string[] = [];
      if (enableMemory) {
        const parts: string[] = [];
        const scoped = memoryStore.hasLoadedMemory(char.name, chatId);
        const memMd = scoped ? memoryStore.memoryMd : '';
        const usrMd = scoped ? memoryStore.userMd : '';
        const memCapped = memMd.trim().length > CHAT_MEMORY_TRUNC_CHARS ? clipTextSafe(memMd.trim(), CHAT_MEMORY_TRUNC_CHARS) + '\n…[MEMORY TRUNCATED]' : memMd.trim();
        const usrCapped = usrMd.trim().length > CHAT_USER_TRUNC_CHARS ? clipTextSafe(usrMd.trim(), CHAT_USER_TRUNC_CHARS) + '\n…[USER TRUNCATED]' : usrMd.trim();
        if (memCapped) parts.push(`[CHARACTER PSYCHOLOGY & COGNITIVE CACHE]\n${memCapped}`);
        if (usrCapped) parts.push(`[USER PROFILE & RELATIONSHIP HISTORIC METADATA]\n${usrCapped}`);


        if (scoped && memoryStore.lastSentTopicsText.trim()) {
          parts.push(...memoryStore.lastSentTopicsText.split(/\n\n(?=--- \[(?:DEEP MEMORY|DIARY ENTRY):)/));
        }
        memoryBlocks.push(...parts);
      }

      const note = directorNoteOverride !== undefined ? directorNoteOverride : (this.directorNote || '');

      const previewMethod = this.resolveChatProvider();
      const previewAtt = this.resolveStagedAttachments(this.pendingAttachments, previewMethod);
      const previewUserText = [pendingPrompt, ...previewAtt.fileBlocks].filter((s) => s && s.trim()).join('\n\n');
      const previewBase = contextFromChatMessages(this.messages);
      const previewNow = Date.now();
      const previewTimeContext = {
        ...previewBase,
        nowMs: previewNow,
        betweenUserPair: previewBase.lastUserTs
          ? ([previewBase.lastUserTs, previewNow] as [number, number])
          : null,
      };

      const out = buildAssembledPrompt({
        characterName: char.name,
        userName: this.activePersona?.name || 'User',
        userDescription: this.activePersona?.description || '',
        characterInformation: shard?.character_information || `${char.personality || ''}\n${char.scenario || ''}`,
        characterTitle: shard?.character_title || '',
        systemPrompt: String((shard as any)?.system_prompt || shard?.selected_system_prompt_preset || ''),
        exampleMessages: shard?.example_messages || (shard as any)?.mes_example || (char as any)?.example_messages || (char as any)?.mes_example || '',
        scenario: char.scenario || '',
        selectedPresetId: settingsStore.resolveSystemPromptPreset(shard?.selected_system_prompt_preset),
        selectedPersonaId: enginePersonas.selectedPersonaId,
        selectedLorebooks: (shard?.selected_lorebooks?.length
          ? shard.selected_lorebooks
          : (shard?.selected_lorebook ? [shard.selected_lorebook] : [])),
        legacySelectedLorebook: shard?.selected_lorebook,
        personas: enginePersonas.personasMap,
        presets: userData?.presets || {},
        globalAuthorNotes: userData?.author_notes || '',
        chatAuthorNote: session?.author_notes && typeof session.author_notes === 'object'
          ? { content: session.author_notes.content || '', depth: session.author_notes.depth ?? 3 }
          : null,
        sowVariables: shard?.sow_variables || [],
        variablesState: session?.variables_state || {},
        summaryText: session?.summary_text || '',
      history: this.buildPromptHistory(undefined, excludeUserId),
      historyCounter: text => tokenStore.count(text),
      pendingUserText: previewUserText,
      imageAttachments: previewAtt.images.length > 0 ? previewAtt.images : undefined,
      lorebooks: userData?.lorebooks || {},
      directorNote: note,
      extraSystemBlocks: [...memoryBlocks],
      toolSystemBlock: (() => {
        if (!settingsStore.tools?.enableToolCalling) return '';
        const toolBlock = buildToolCapabilitiesPrompt(resolveEnabledTools());
        return toolBlock || '';
      })(),
        contextSize: this.contextMaxTokens,
        responseReserve: this.chatResponseReserve,
        maxOutputTokens: this.chatMaxOutputTokens,
        summaryCoverageSeq: Number(session?.last_summarized_sequence) || 0,
        timeContext: previewTimeContext,
        providerStyle: previewAtt.style,
        loreState: {},
      });
      lastAssemblyFailure = '';
      return out;
    } catch (err) {
      lastAssemblyFailure = String((err as any)?.stack || err || 'unknown').slice(0, 500);
      return null;
    }
  }


  private previewKey = '';
  private previewCache: AssembledPrompt | null = null;

  currentAssembledPrompt = $derived.by(() => {
    const key = this.assemblyKey;
    if(this.previewKey!==key){this.previewCache=null; this.previewKey=key;}
    if (this.isStreaming || this.stoppingTurn) return this.previewCache;
    const out = this.getAssembledPrompt('');
    if (out) this.previewCache = out;
    return out ?? this.previewCache;
  });

  systemTokens = $derived.by(() => {
    if (this.currentAssembledPrompt) {
      return (
        this.currentAssembledPrompt.breakdown.system_prompt +
        this.currentAssembledPrompt.breakdown.character_info
      );
    }
    const char = this.activeCharacter;
    const prompt = this.activeSystemPrompt?.content || '';
    const text = `${char.name} ${char.personality} ${char.scenario || ''} ${char.firstMessage} ${prompt}`;
    return tokenStore.count(text);
  });

  loreTokens = $derived.by(() => {
    if (this.currentAssembledPrompt) {
      const bd = this.currentAssembledPrompt.breakdown;
      return bd.lore_active + (bd.lore_scenario || 0);
    }
    const text = this.lorebooks.filter(l => l.enabled).map(l => l.content).join('\n');
    return tokenStore.count(text);
  });

  memoryTokens = $derived.by(() => {
    if (this.currentAssembledPrompt) {
      return (
        this.currentAssembledPrompt.breakdown.persona +
        this.currentAssembledPrompt.breakdown.memory
      );
    }
    const text = `${this.activePersona?.name || ''} ${this.activePersona?.description || ''}`;
    return tokenStore.count(text);
  });

  historyTokens = $derived.by(() => {
    if (this.currentAssembledPrompt) {
      const bd = this.currentAssembledPrompt.breakdown;
      return bd.history_fitted - (bd.author_note_in_history ? bd.author_chat : 0);
    }
    const text = this.messages.map(m => m.text).join('\n');
    return tokenStore.count(text);
  });

  authorTokens = $derived.by(() => {
    if (this.currentAssembledPrompt) {
      return (
        this.currentAssembledPrompt.breakdown.author_chat +
        this.currentAssembledPrompt.breakdown.author_global
      );
    }
    const shard: any = charactersStore.activeShard;
    const chatId: string = shard?.current_chat || 'default';
    const session = shard?.chats?.[chatId];
    const userData: any = (settingsStore as any).userData;
    const globalNotes = userData?.author_notes || '';
    const chatNotes = session?.author_notes?.content || '';
    const text = [globalNotes, chatNotes].filter(Boolean).join('\n');
    return tokenStore.count(text);
  });

  totalTokens = $derived(
    this.currentAssembledPrompt
      ? this.currentAssembledPrompt.breakdown.total_fitted
      : this.systemTokens +
        this.loreTokens +
        this.memoryTokens +
        this.historyTokens +
        this.authorTokens
  );






  promptContentTokens = $derived.by(() => {
    const bd = this.currentAssembledPrompt?.breakdown;
    if (bd) {
      const reserve = bd.reserve || 0;
      return Math.max(0, bd.content_fitted ?? (bd.total_fitted - reserve));
    }
    return this.totalTokens;
  });






  conversationBudget = $derived(
    this.isUnlimitedContext ? 0 : Math.max(0, this.contextMaxTokens - this.chatResponseReserve),
  );

  tokenRatio = $derived(
    this.isUnlimitedContext
      ? 0
      : this.conversationBudget > 0
        ? this.promptContentTokens / this.conversationBudget
        : this.totalTokens / (this.contextMaxTokens || CHAT_CONTEXT_FALLBACK_TOKENS)
  );

  tokenStatus = $derived<'optimal' | 'moderate' | 'critical'>(
    this.tokenRatio < 0.60 ? 'optimal' : this.tokenRatio < 0.85 ? 'moderate' : 'critical'
  );

  tokenStatusColor = $derived<string>(
    this.tokenStatus === 'optimal' ? '#4ADE80' : this.tokenStatus === 'moderate' ? '#FBBF24' : '#F87171'
  );

  private streamAbortController: AbortController | null = null;







  private summaryAbortController: AbortController | null = null;

  private userStopRequested = false;

  private turnEpoch = 0;

  private userAppendQueue: Promise<void> = Promise.resolve();

  selectCharacter(id: string) {
    this.activeCharacterId = id;
    const shard: any = charactersStore.activeShard;
    const shardPersona = shard?.selected_persona;
    if (shardPersona && shardPersona !== 'default' && shardPersona !== 'None') {
      this.activePersonaId = shardPersona;
    } else {
      this.activePersonaId = '';
    }
  }


  async openCharacterChat(nameOrId: string): Promise<void> {
    this.abortActiveTurn();
    this.clearPendingAttachments();
    try {
      void ttsStore.stop();
    } catch {}

    this.resetLoreRuntimeForChat();

    const disk = charactersStore.characters.find((c) => c.id === nameOrId || c.name === nameOrId);
    const mock = this.characters.find((c) => c.id === nameOrId || c.name === nameOrId);
    const item = disk || mock;
    if (!item) return;

    const existing = this.characters.find((c) => c.id === item.id);
    if (existing) {
      Object.assign(existing, item);
    } else {
      this.characters.push({ ...item });
    }
    this.activeCharacterId = item.id;

    const shardName = disk ? disk.name || disk.id : item.name;
    try {
      await charactersStore.selectCharacter(shardName);
    } catch (err) {
      appLogger.warn('chat', `selectCharacter shard failed: ${shortErr(err)}`);
    }

    void charactersStore.touchLastOpened(shardName).catch(() => {});

    const shard: any = charactersStore.activeShard;
    const shardPersona = shard?.selected_persona;
    if (shardPersona && shardPersona !== 'default' && shardPersona !== 'None') {
      this.activePersonaId = shardPersona;
    } else {
      this.activePersonaId = '';
    }
    {
      const chatId0: string = shard?.current_chat || 'default';
      const session0 = shard?.chats?.[chatId0];
      if (shard && session0) {
        const greet: any = findGreetingMessage(session0.chat_content);
        if (greet && Array.isArray(greet.variants)) {
          const normalized = greet.variants.map((v: any) =>
            typeof v === 'string'
              ? { variant_id: '', text: v }
              : { variant_id: v.variant_id || '', text: v.text || '' },
          );
          if (!normalized[0]?.variant_id) {
            normalized.forEach((v: any, i: number) => {
              if (!v.variant_id) v.variant_id = i === 0 ? 'default' : `v${i}`;
            });
          }
          const { variants, changed } = mergeGreetingVariants(
            normalized,
            (shard as any).alternate_greetings,
          );
          if (changed) {
            greet.variants = variants;
            try {
              await charactersStore.saveActiveShard();
            } catch (err) {
              appLogger.warn('chat', `greeting variants persist failed: ${shortErr(err)}`);
            }
          }
        }
      }
    }
    const chatId: string = shard?.current_chat || 'default';
    const session = shard?.chats?.[chatId];
    const content = session?.chat_content || {};
    const ids = Object.keys(content);
    if (ids.length > 0) {
      const sorted = Object.values(content as Record<string, any>).sort(
        compareShardMessages,
      );

      let needsHeal = false;
      const healed: any[] = [];
      for (let i = 0; i < sorted.length; i++) {
        const m = sorted[i];
        const prev = healed[healed.length - 1];
        if (m.is_user) {
          const text = (m.variants?.find((v: any) => v.variant_id === m.current_variant_id)?.text ?? m.variants?.[0]?.text ?? '').trim();
          if (prev && prev.is_user) {
            const prevText = (prev.variants?.find((v: any) => v.variant_id === prev.current_variant_id)?.text ?? prev.variants?.[0]?.text ?? '').trim();
            if (!prevText && !text) {
              needsHeal = true;
              continue;
            } else if (!prevText && text) {
              needsHeal = true;
              healed[healed.length - 1] = m;
              continue;
            } else if (prevText && !text) {
              needsHeal = true;
              continue;
            } else {
              healed.push(m);
            }
          } else {
            healed.push(m);
          }
        } else {
          if (prev && !prev.is_user) {
            needsHeal = true;



            const contTurn: any = {
              message_id: `msg-cont-${prev.timestamp || Date.now()}-${i}-user`,
              sequence_number: (prev.sequence_number || 0) + 1,
              author_name: this.activePersona?.name || i18n.t.chat.runtime.userNameFallback,
              is_user: true,
              current_variant_id: 'default',
              variants: [{ variant_id: 'default', text: '' }],
              timestamp: (prev.timestamp || Date.now()) + 1,
            };
            healed.push(contTurn);
          }
          healed.push(m);
        }
      }

      const coveredThrough = Number(session.last_summarized_sequence) || 0;
      let healedCoverage = 0;
      let seqIndex = 1;
      for (const m of healed) {
        if (m.sequence_number > 0 && m.sequence_number <= coveredThrough && content[m.message_id]) healedCoverage = seqIndex;
        if (m.sequence_number !== seqIndex) {
          needsHeal = true;
          m.sequence_number = seqIndex;
        }
        seqIndex++;
      }

      if (needsHeal && session?.chat_content) {
        const newChatContent: Record<string, any> = {};
        for (const m of healed) {
          newChatContent[m.message_id] = m;
        }
        session.chat_content = newChatContent;
        if (coveredThrough > 0) session.last_summarized_sequence = healedCoverage;
        charactersStore.rebuildChatHistory(session);
        void charactersStore.saveActiveShard().catch((err) =>
          appLogger.warn('chat', `self-heal shard save failed: ${shortErr(err)}`),
        );
      }

      const tsOf = (idx: number): number => {
        const direct = (healed[idx] as any)?.timestamp;
        if (typeof direct === 'number' && Number.isFinite(direct)) return direct;
        for (let k = idx + 1; k < healed.length; k++) {
          const t = (healed[k] as any)?.timestamp;
          if (typeof t === 'number' && Number.isFinite(t)) return t;
        }
        for (let k = idx - 1; k >= 0; k--) {
          const t = (healed[k] as any)?.timestamp;
          if (typeof t === 'number' && Number.isFinite(t)) return t;
        }
        return Date.now();
      };
      let missingTs = false;
      this.messages = healed.map((m: any, i: number) => {
        if (typeof m.timestamp !== 'number') missingTs = true;
        const currentVariant = m.variants?.find((v: any) => v.variant_id === m.current_variant_id) ?? m.variants?.[0];
        const text = currentVariant?.text ?? '';
        const variants = (m.variants || []).map((v: any, vi: number) => ({
          variant_id: v.variant_id,
          text: v.text,
          thought: v.thought ?? (vi === 0 ? m.thought : undefined),
          created_at: v.created_at,
        }));
        const idx = Math.max(0, variants.findIndex((v: any) => v.variant_id === m.current_variant_id));
        const activeThought = variants[idx]?.thought ?? (idx === 0 ? m.thought : undefined);
        return {
          id: m.message_id,
          sender: (m.is_user ? 'user' : 'character') as MessageSender,
          senderName: m.is_user ? this.activePersona?.name || i18n.t.chat.runtime.userNameFallback : item.name,
          avatarUrl: m.is_user ? undefined : resolveAvatarUrl(item.avatar) || undefined,
          text,
          thought: activeThought || undefined,
          directorNote: readDirectorNote(m.extra?.director_note ?? m.director_note),
          emotion: m.emotion && String(m.emotion).toLowerCase() !== 'neutral' ? m.emotion : undefined,
          timestamp: tsOf(i),
          sequence_number: Number(m.sequence_number) || 0,
          translation: (m.extra?.translation ?? m.translation ?? undefined) as ChatMessage['translation'],
          tts_audio: (m.extra?.tts_audio ?? m.tts_audio ?? undefined) as string[] | undefined,
          variants,
          currentVariantIndex: idx,
          current_variant_id: m.current_variant_id,
          variables_state_before: m.variables_state_before || undefined,
          variables_state_snapshot: m.variables_state_snapshot || undefined,
          attachments: ((m.extra?.attachments ?? m.attachments ?? []) as ShardMessageAttachment[]),
          toolUses: ((m.extra?.tool_uses ?? m.toolUses ?? []) as ShardToolUse[]),
        } as ChatMessage;
      });

      const charNameForImages = item.name || this.activeCharacterId || '';
      for (const m of this.messages) {
        const raw = (content[m.id] as any)?.image;
        if (typeof raw === 'string' && raw.trim()) {
          const failed = (content[m.id] as any)?.image_status === 'failed';
          m.imageStatus = failed ? 'failed' : 'ready';
          m.imageError = (content[m.id] as any)?.image_error || undefined;
          if (!failed) {
            void loadGeneratedImageSrc(raw, charNameForImages).then((src) => {
              if (src) m.imageUrl = src;
              else if (!m.imageUrl) m.imageError = 'The generated image file is missing on disk.';
            });
          }
        }
      }

      const lastCharMsg = this.messages.slice().reverse().find((m) => m.sender !== 'user');
      if (lastCharMsg) {
        if (!lastCharMsg.emotion) {
          void (async () => {
            try {
              const detected = await detectEmotion(lastCharMsg.text);
              if (detected) {
                lastCharMsg.emotion = detected;
                if (session?.chat_content?.[lastCharMsg.id]) {
                  session.chat_content[lastCharMsg.id].emotion = detected;
                }
                if (session) {
                  session.current_emotion = detected;
                }
                await charactersStore.saveActiveShard();
              }
            } catch (err) {
              appLogger.warn('chat', `Emotion detection on open failed: ${shortErr(err)}`);
            }
          })();
        } else if (session) {
          session.current_emotion = lastCharMsg.emotion;
        }
      }

      if (missingTs && shard) {
        const charName = (shard as any)?.character_name || item.name;
        if (charName) {
          void backfillMessageTimestamps(charName, chatId).catch((err) =>
            appLogger.warn('chat', `timestamp backfill failed: ${shortErr(err)}`),
          );
        }
      }
    } else if (item.firstMessage) {
      const altGreetings = (item as any).alternate_greetings || (shard as any)?.alternate_greetings || (item as any).raw?.data?.alternate_greetings || [];
      const { variants: greetingVariants } = mergeGreetingVariants(
        [{ variant_id: 'default', text: item.firstMessage }],
        altGreetings,
      );
      const greet: ChatMessage = {
        id: `greet-${Date.now()}`,
        sender: 'character',
        senderName: item.name,
        avatarUrl: resolveAvatarUrl(item.avatar) || undefined,
        text: item.firstMessage,
        timestamp: Date.now(),
        variants: greetingVariants,
        currentVariantIndex: 0,
        current_variant_id: greetingVariants[0]?.variant_id || 'default',
      };
      this.messages = [greet];
      if (shard && session) {
        void charactersStore
          .appendMessageToActiveShard({
            messageId: greet.id,
            authorName: item.name,
            isUser: false,
            text: item.firstMessage,
            timestamp: greet.timestamp,
            charName: item.name,
            chatId,
            variants: greetingVariants,
          })
          .catch((err) => appLogger.warn('chat', `seed greeting failed: ${shortErr(err)}`));
      }
    } else {
      this.messages = [];
    }

    this.directorNote = '';
    const selPersona: string | undefined = shard?.selected_persona;
    if (selPersona && selPersona !== 'default' && selPersona !== 'None') {
      const found = this.personas.find((p) => p.id === selPersona || p.name === selPersona);
      this.activePersonaId = found ? found.id : '';
    } else {
      this.activePersonaId = '';
    }
    try {
      const session: any = (shard as any)?.chats?.[(shard as any)?.current_chat || 'default'];
      if (session) {
        clearCustomItemMetadata();
        if (session.item_metadata && typeof session.item_metadata === 'object') {
          hydrateCustomItemMetadata(session.item_metadata);
        }
        const migrated = migrateVariablesState((shard as any)?.sow_variables || [], session.variables_state || {});
        session.variables_state = migrated.state;
        if (!Array.isArray(session.variable_history)) session.variable_history = [];
        if (migrated.orphaned > 0 || migrated.added > 0) {
          void charactersStore.saveActiveShard().catch((err) =>
            appLogger.warn('chat', `variable hygiene shard save failed: ${shortErr(err)}`),
          );
        }
      }
    } catch {}
    this.requestScrollToBottom();
  }

  addCharacter(char: CharacterItem) {
    this.characters.push(char);
  }


  getChatList(): ChatSessionInfo[] {    const shard: any = charactersStore.activeShard;
    const chats = shard?.chats || {};
    const cur = shard?.current_chat || 'default';
    return Object.entries(chats).map(([id, c]: [string, any]) => ({
      id,
      name: c?.name || (id === 'default' ? i18n.t.chat.runtime.defaultChatName : id),
      count: c?.chat_content ? Object.keys(c.chat_content).length : 0,
      created_at: c?.created_at || '',
      current: id === cur,
    }));
  }


  async createChat(displayName?: string, opts?: { summaryText?: string; freshMemory?: boolean }): Promise<string> {
    this.abortActiveTurn();
    const shard: any = charactersStore.activeShard;
    if (!shard) throw new Error(i18n.t.chat.runtime.noActiveCharacter);
    const charName =
      (shard as any)?.character_name || this.activeCharacter?.name || '';
    if (!charName) throw new Error(i18n.t.chat.runtime.noActiveCharacter);
    shard.chats = shard.chats || {};
    const id = `chat-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    if (opts?.freshMemory && isTauri()) await resetSoulMemory(charName, id);
    const n = Object.keys(shard.chats).length + 1;
    const now = new Date().toISOString();
    shard.chats[id] = {
      name: (displayName || '').trim() || `New Chat ${n}`,
      created_at: now,
      current_emotion: 'neutral',
      summary_text: opts?.summaryText?.trim() || '',
      last_summarized_sequence: 0,
      chat_history: [],
      chat_content: {},
      variables_state: seedVariablesState(shard.sow_variables || []),
      item_metadata: {},
      variable_history: [],
    };
    shard.current_chat = id;
    await charactersStore.saveActiveShard();
    await this.openCharacterChat(charName);
    return id;
  }


  async createChatInteractive(displayName?: string): Promise<{
    id: string;
    summaryCarried: boolean;
    memoryCopied: number;
  } | null> {
    const shard: any = charactersStore.activeShard;
    if (!shard) throw new Error(i18n.t.chat.runtime.noActiveCharacter);
    const charName =
      (shard as any)?.character_name || this.activeCharacter?.name || '';
    if (!charName) throw new Error(i18n.t.chat.runtime.noActiveCharacter);
    const t = i18n.t.chatview;
    const oldChatId: string = shard?.current_chat || 'default';
    const oldSummary: string = (shard?.chats?.[oldChatId]?.summary_text || '').trim();

    let carrySummary = false;
    if (oldSummary) {
      carrySummary = await dialogStore.confirm(
        t.newChatSummaryTitle,
        t.newChatSummaryText,
        t.newChatSummaryYes,
        t.newChatSummaryNo,
      );
    }
    const memChoice = await dialogStore.select(
      t.newChatMemoryTitle,
      t.newChatMemoryText,
      [
        { value: 'fresh', label: t.newChatMemoryFresh },
        { value: 'copy', label: t.newChatMemoryCopy },
      ],
      'fresh',
    );
    if (memChoice === null) return null;

    const newId = await this.createChat(
      displayName,
      { summaryText: carrySummary ? oldSummary : undefined, freshMemory: memChoice === 'fresh' },
    );
    let copied = 0;
    if (memChoice === 'copy') {
      try {
        copied = await copySoulMemory(charName, oldChatId, newId);
        if (copied > 0) {
          sow_toast(t.newChatCarriedMemory.replace('{count}', String(copied)), t.toasts.chatTitle, 'success');
        } else {
          sow_toast(t.newChatMemoryEmpty, t.toasts.chatTitle, 'info');
        }
      } catch (err) {
        sow_toast(t.newChatMemoryCopyFail.replace('{error}', String(err)), t.toasts.chatTitle, 'warning');
      }
    } else {
      sow_toast(t.newChatMemoryCleared, t.toasts.chatTitle, 'success');
    }
    if (carrySummary) sow_toast(t.newChatCarriedSummary, t.toasts.chatTitle, 'info');
    try {
      memoryStore.charName = charName;
      memoryStore.chatId = newId;
      await memoryStore.loadMemory(charName, newId);
    } catch {}
    return { id: newId, summaryCarried: carrySummary, memoryCopied: copied };
  }


  async switchChat(chatId: string): Promise<void> {
    this.abortActiveTurn();
    const shard: any = charactersStore.activeShard;
    if (!shard?.chats?.[chatId]) throw new Error(i18n.t.chat.runtime.chatNotFound);
    const charName =
      (shard as any)?.character_name || this.activeCharacter?.name || '';
    if (!charName) throw new Error(i18n.t.chat.runtime.noActiveCharacter);
    shard.current_chat = chatId;
    await charactersStore.saveActiveShard();
    await this.openCharacterChat(charName);
  }


  async importChatSession(data: any): Promise<string> {
    this.abortActiveTurn();
    const shard: any = charactersStore.activeShard;
    if (!shard) throw new Error(i18n.t.chat.runtime.noActiveCharacter);
    const charName =
      (shard as any)?.character_name || this.activeCharacter?.name || '';
    if (!charName) throw new Error(i18n.t.chat.runtime.noActiveCharacter);

    shard.chats = shard.chats || {};
    const id = `chat-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const name = data.chat_name || data.name || `${i18n.t.chat.runtime.importChatPrefix} ${new Date().toLocaleDateString()}`;
    const now = new Date().toISOString();

    let chatContent: Record<string, any> = {};
    if (data.chat_content && typeof data.chat_content === 'object' && !Array.isArray(data.chat_content)) {
      chatContent = data.chat_content;
    } else if (Array.isArray(data.messages)) {
      data.messages.forEach((m: any, idx: number) => {
        const msgId = m.message_id || `msg-${idx}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        chatContent[msgId] = m;
      });
    }

    shard.chats[id] = {
      name,
      created_at: data.created_at || now,
      current_emotion: data.current_emotion || 'neutral',
      summary_text: data.summary_text || '',
      last_summarized_sequence: data.last_summarized_sequence || 0,
      chat_history: Array.isArray(data.chat_history) && data.chat_history.every((t: any) => t && typeof t === 'object' && ('user' in t || 'character' in t)) ? data.chat_history : [],
      chat_content: chatContent,
      variables_state: migrateVariablesState(shard.sow_variables || [], data.variables_state && typeof data.variables_state === 'object' ? data.variables_state : seedVariablesState(shard.sow_variables || [])).state,
      item_metadata: data.item_metadata && typeof data.item_metadata === 'object' ? data.item_metadata : {},
      variable_history: [],
      author_notes: data.author_notes ?? null,
    };

    shard.current_chat = id;
    await charactersStore.saveActiveShard();
    await this.openCharacterChat(charName);
    return id;
  }


  async renameChatSession(chatId: string, newName: string): Promise<void> {
    const shard: any = charactersStore.activeShard;
    const chats = shard?.chats || {};
    if (!chats[chatId]) throw new Error(i18n.t.chat.runtime.chatNotFound);
    chats[chatId].name = newName.trim();
    await charactersStore.saveActiveShard();
  }

  async deleteChatSession(chatId: string): Promise<void> {
    this.abortActiveTurn();
    const shard: any = charactersStore.activeShard;
    const chats = shard?.chats || {};
    if (!chats[chatId]) throw new Error(i18n.t.chat.runtime.chatNotFound);
    if (Object.keys(chats).length <= 1) {
      throw new Error(i18n.t.chat.runtime.cannotDeleteOnlyChat);
    }
    const charName =
      (shard as any)?.character_name || this.activeCharacter?.name || '';
    delete chats[chatId];
    if ((shard.current_chat || 'default') === chatId) {
      shard.current_chat = 'default' in chats ? 'default' : Object.keys(chats)[0];
    }
    await charactersStore.saveActiveShard();
    if (charName) await this.openCharacterChat(charName);
  }

  clearActiveChat() {
    this.abortActiveTurn();
    this.activeCharacterId = '';
    this.messages = [];
    this.lastAssembledPrompt = null;
  }

  deleteCharacter(id: string) {
    const char = this.characters.find(c => c.id === id || c.name === id);
    const charName = char?.name || id;
    this.characters = this.characters.filter(c => c.id !== id && c.name !== id && c.id !== charName && c.name !== charName);
    for (const key of Object.keys(this.charFolders)) {
      if (key === id || key === charName) delete this.charFolders[key];
    }
    for (const key of Object.keys(this.charFavorites)) {
      if (key === id || key === charName) delete this.charFavorites[key];
    }
    this.saveFolders();

    if (this.activeCharacterId === id || this.activeCharacterId === charName || this.activeCharacter?.name === charName || !this.characters.some(c => c.id === this.activeCharacterId)) {
      if (this.characters.length > 0) {
        this.activeCharacterId = this.characters[0].id;
        void this.openCharacterChat(this.characters[0].name || this.characters[0].id);
      } else {
        this.clearActiveChat();
      }
    }
  }

  updateCharacter(id: string, partial: Partial<CharacterItem>) {
    const char = this.characters.find(c => c.id === id);
    if (char) {
      Object.assign(char, partial);
    }
  }

  addFolder(name: string) {
    const normalized = normalizeFolderName(name);
    if (!isCustomFolder(normalized)) return;
    if (!this.folders.includes(normalized)) {
      this.folders.push(normalized);
      this.saveFolders();
    }
  }

  deleteFolder(name: string) {
    const normalized = normalizeFolderName(name);
    if (!isCustomFolder(normalized)) return;
    this.folders = this.folders.filter(f => normalizeFolderName(f) !== normalized);
    for (const c of this.characters) {
      if (normalizeFolderName(c.folder) === normalized) {
        c.folder = FOLDER_ALL;
      }
    }
    for (const id of Object.keys(this.charFolders)) {
      if (normalizeFolderName(this.charFolders[id]) === normalized) {
        this.charFolders[id] = FOLDER_ALL;
      }
    }
    this.saveFolders();
    if (normalizeFolderName(this.activeFolder) === normalized) {
      this.activeFolder = FOLDER_ALL;
    }
  }

  setWallpaper(url: string, opacity: number) {
    this.chatWallpaper = url;
    this.chatWallpaperOpacity = opacity;
    this.saveBackdrops();
  }

  setStageBackground(url: string, opacity: number) {
    this.stageBackground = url;
    this.stageBackgroundOpacity = opacity;
    this.saveBackdrops();
  }


  pendingAttachments = $state<StagedAttachment[]>([]);


  async addPendingAttachments(files: File[]): Promise<void> {
    if (!files || files.length === 0) return;
    const t = i18n.t.chatwidgets.input;
    const { staged, rejected } = await stageFiles(files, this.pendingAttachments.length);
    if (staged.length > 0) this.pendingAttachments = [...this.pendingAttachments, ...staged];
    for (const r of rejected) {
      const text =
        r.reason === 'limit'
          ? t.attachLimit
          : r.reason === 'too_large'
            ? t.attachTooLarge.replace('{name}', r.name)
            : r.reason === 'unsupported'
              ? t.attachUnsupportedType.replace('{name}', r.name)
              : r.reason === 'empty'
                ? t.attachEmpty.replace('{name}', r.name)
                : t.attachUnreadable.replace('{name}', r.name);
      sow_toast(text, t.attachTitle, 'warning', 4000);
    }
  }

  removePendingAttachment(id: string): void {
    this.pendingAttachments = this.pendingAttachments.filter((a) => a.id !== id);
  }

  clearPendingAttachments(): void {
    if (this.pendingAttachments.length > 0) this.pendingAttachments = [];
  }

  private beginTurn(): number {
    try {
      this.streamAbortController?.abort();
    } catch {}
    try {
      this.summaryAbortController?.abort();
    } catch {}
    this.turnEpoch++;
    this.streamAbortController = new AbortController();
    this.userStopRequested = false;
    this.stoppingTurn = false;
    this.isStreaming = true;
    return this.turnEpoch;
  }

  private isCurrentTurn(epoch: number): boolean {
    return epoch === this.turnEpoch;
  }


  abortActiveTurn(): void {
    this.stoppingTurn = false;
    if (!this.isStreaming && !this.streamAbortController) return;
    this.turnEpoch++;
    this.userStopRequested = false;
    try {
      this.streamAbortController?.abort();
    } catch {}
    this.streamAbortController = null;
    this.isStreaming = false;
    for (const m of this.messages) {
      if (m.isStreaming) m.isStreaming = false;
    }
  }


  private toastTurnBusy(): void {
    sow_toast(i18n.t.chat.turnBusyText, i18n.t.chat.turnBusyTitle, 'info', 2500);
  }


  private chainUserAppend(task: () => Promise<unknown>): Promise<unknown> {
    const run = this.userAppendQueue.then(() => task()).catch(() => null);
    this.userAppendQueue = run.then(() => undefined);
    return run;
  }









  syncMessageSeqFromShard(messageId: string): void {
    try {
      const shard: any = charactersStore.activeShard;
      const chatId: string = shard?.current_chat || 'default';
      const seq = Number(shard?.chats?.[chatId]?.chat_content?.[messageId]?.sequence_number);
      if (Number.isFinite(seq) && seq > 0) {
        const live = this.messages.find((m) => m.id === messageId);
        if (live) live.sequence_number = seq;
      }
    } catch {}
  }

  private resolveStagedAttachments(staged: StagedAttachment[], method: string): ResolvedSendAttachments {
    const style = providerStyleFor(method);
    const vision = visionStyleFor(method);
    const images: import('../utils/prompt-engine').ImageAttachment[] = [];
    const fileBlocks: string[] = [];
    for (const s of staged) {
      if (s.kind === 'image') {
        if (vision && s.imageB64) {
          images.push(...toImageParts([{ b64: s.imageB64, mime: 'image/png' }]));
        } else if (!vision) {
          fileBlocks.push(attachmentNoVisionNotice(s.name));
        } else {
          fileBlocks.push(attachmentImageMarker(s.name));
        }
      } else {
        fileBlocks.push(attachmentTextBlock(s.name, s.text || ''));
      }
    }
    return { images, fileBlocks, style };
  }


  private async resolveStoredAttachments(
    stored: ShardMessageAttachment[],
    method: string,
    charName: string,
  ): Promise<ResolvedSendAttachments> {
    const style = providerStyleFor(method);
    const vision = visionStyleFor(method);
    const images: import('../utils/prompt-engine').ImageAttachment[] = [];
    const fileBlocks: string[] = [];
    for (const a of stored || []) {
      if (a.kind === 'image') {
        const b64 = await imageB64(a, async (ref) => {
          if (!isTauri()) return null;
          try {
            return await readChatAttachment(charName, ref);
          } catch {
            return null;
          }
        });
        if (vision && b64) {
          images.push(...toImageParts([{ b64, mime: 'image/png' }]));
        } else if (!vision) {
          fileBlocks.push(attachmentNoVisionNotice(a.name));
        } else {
          throw new Error('ATTACHMENT_IMAGE_UNREADABLE');
        }
      } else {
        fileBlocks.push(attachmentTextBlock(a.name, a.text || ''));
      }
    }
    return { images, fileBlocks, style };
  }


  private async resolveTurnAttachments(
    opts: { stagedAttachments?: StagedAttachment[]; storedAttachments?: ShardMessageAttachment[] },
    method: string,
    charName: string,
  ): Promise<ResolvedSendAttachments> {
    if (opts.stagedAttachments && opts.stagedAttachments.length > 0) {
      return this.resolveStagedAttachments(opts.stagedAttachments, method);
    }
    if (opts.storedAttachments && opts.storedAttachments.length > 0) {
      return this.resolveStoredAttachments(opts.storedAttachments, method, charName);
    }
    return { images: [], fileBlocks: [], style: providerStyleFor(method) };
  }

  sendMessage(rawInput: string, staged?: StagedAttachment[]) {
    const trimmed = rawInput.trim();
    const files = staged ?? [...this.pendingAttachments];
    if (!trimmed && files.length === 0) return;
    if (this.isStreaming) {
      this.toastTurnBusy();
      return;
    }
    if (!this.activeCharacterId || !this.activeCharacter.id) {
      sow_toast(i18n.t.chat.runtime.selectCharacterFirst, i18n.t.chat.turnBusyTitle, 'info');
      return;
    }

    let formattedText = trimmed;
    if (this.activeInputMode === 'do') {
      formattedText = `*${trimmed.replace(/^\*+|\*+$/g, '')}*`;
    } else if (this.activeInputMode === 'think') {
      formattedText = `(${trimmed.replace(/^\(+|\)+$/g, '')})`;
    }

    const note = readDirectorNote(this.directorNote);
    const userMessage: ChatMessage = {
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      sender: 'user',
      senderName: this.activePersona.name || i18n.t.chat.runtime.userNameFallback,
      text: formattedText,
      directorNote: note,
      inputMode: this.activeInputMode,
      timestamp: Date.now(),
      attachments: files.map(stagedToStored),
    };

    this.messages.push(userMessage);
    this.requestScrollToBottom();
    if (!staged) this.clearPendingAttachments();
    appLogger.info('chat', `User turn started (provider ${this.resolveChatProvider()}, ${trimmed.length} chars, ${files.length} file(s)).`);

    void broadcastWebBridgeEvent('user_message', {
      character: this.activeCharacter.name,
      text: formattedText,
      raw_text: trimmed,
    });

    void this.chainUserAppend(() =>
      charactersStore
        .appendMessageToActiveShard({
          messageId: userMessage.id,
          authorName: userMessage.senderName,
          isUser: true,
          text: formattedText,
          timestamp: userMessage.timestamp,
          attachments: files.map(stagedToStored),
          charName: this.activeCharacter?.name,
          chatId: this.activeChatId,
          extra: note ? { director_note: note } : undefined,
        })
        .then((created) => {
          this.syncMessageSeqFromShard(userMessage.id);
          return created;
        })
        .catch((err) => appLogger.warn('chat', `append user message failed: ${shortErr(err)}`)),
    );

    if (files.length > 0 && isTauri()) {
      const charName = this.activeCharacter?.name || '';
      const msgId = userMessage.id;
      void (async () => {
        try {
          const stored = await persistStaged(
            (fileName, bytes) => saveChatAttachment(charName, msgId, fileName, bytes),
            files,
          );
          const live = this.messages.find((m) => m.id === msgId);
          if (live) live.attachments = stored;
          await charactersStore.setMessageAttachments(msgId, stored);
        } catch (err) {
          appLogger.warn('chat', `attachment persist failed: ${shortErr(err)}`);
        }
      })();
    }

    this.directorNote = '';
    this.handleResponse(trimmed, note || '', userMessage.id, files);
  }

  async submitExternalTurn(text: string, opts: { senderName?: string } = {}): Promise<string | null> {
    const trimmed = text.trim();
    if (!trimmed) return null;
    if (this.isStreaming) return null;
    if (!this.activeCharacterId || !this.activeCharacter.id) return null;

    const userMessage: ChatMessage = {
      id: `msg-${Date.now()}-ext`,
      sender: 'user',
      senderName: opts.senderName || this.activePersona.name || i18n.t.chat.runtime.userNameFallback,
      text: trimmed,
      inputMode: 'say',
      timestamp: Date.now(),
      attachments: [],
    };
    this.messages.push(userMessage);
    this.requestScrollToBottom();
    appLogger.info('chat', `External turn started (provider ${this.resolveChatProvider()}, ${trimmed.length} chars).`);
    void broadcastWebBridgeEvent('user_message', {
      character: this.activeCharacter.name,
      text: trimmed,
      raw_text: trimmed,
    });
    void this.chainUserAppend(() =>
      charactersStore
        .appendMessageToActiveShard({
          messageId: userMessage.id,
          authorName: userMessage.senderName,
          isUser: true,
          text: trimmed,
          timestamp: userMessage.timestamp,
          attachments: [],
          charName: this.activeCharacter?.name,
          chatId: this.activeChatId,
        })
        .then((created) => {
          this.syncMessageSeqFromShard(userMessage.id);
          return created;
        })
        .catch((err) => appLogger.warn('chat', `append user message failed: ${shortErr(err)}`)),
    );

    const epoch = this.beginTurn();
    const char = this.activeCharacter;
    const charMessage: ChatMessage = {
      id: `msg-${Date.now()}-ai`,
      sender: 'character',
      senderName: char.name,
      avatarUrl: char.avatar,
      text: '',
      thought: '',
      timestamp: Date.now(),
      isStreaming: true,
      variants: [{ variant_id: 'default', text: '', thought: '' }],
      currentVariantIndex: 0,
      current_variant_id: 'default',
    };
    this.messages.push(charMessage);
    this.requestScrollToBottom();
    void broadcastWebBridgeEvent('message_start', {
      character: char.name,
      id: charMessage.id,
    });
    const liveRef = this.messages[this.messages.length - 1];
    const ok = await this.streamViaActiveProvider(trimmed, liveRef, '', userMessage.id, epoch);
    if (!ok) return null;
    const live = this.messages.find((m) => m.id === charMessage.id);
    const finalText = ((live?.text || charMessage.text || '') as string).trim();
    return finalText || null;
  }

  appendExternalMessage(opts: {
    messageId: string;
    authorName: string;
    isUser: boolean;
    text: string;
    emotion?: string;
    thought?: string;
    timestamp?: number;
    charName?: string;
    chatId?: string;
  }): void {
    const charName = opts.charName || this.activeCharacter?.name;
    if (this.activeCharacter?.name && charName && this.activeCharacter.name !== charName) {
      return;
    }
    if (opts.chatId && this.activeChatId && opts.chatId !== this.activeChatId) {
      return;
    }
    const exists = this.messages.some((m) => m.id === opts.messageId);
    if (exists) return;

    const chatMsg: ChatMessage = {
      id: opts.messageId,
      sender: opts.isUser ? 'user' : 'character',
      senderName:
        opts.authorName ||
        (opts.isUser
          ? this.activePersona?.name || i18n.t.chat.runtime.userNameFallback
          : this.activeCharacter?.name || 'Character'),
      text: opts.text,
      timestamp: opts.timestamp ?? Date.now(),
      emotion: opts.emotion,
      thought: opts.thought,
      variants: [{ variant_id: 'default', text: opts.text, thought: opts.thought }],
      currentVariantIndex: 0,
      current_variant_id: 'default',
      inputMode: 'say',
    };
    this.messages.push(chatMsg);
    this.requestScrollToBottom();
  }


  continueStory() {
    if (this.isStreaming) {
      this.toastTurnBusy();
      return;
    }
    if (!this.activeCharacterId || !this.activeCharacter.id) {
      sow_toast(i18n.t.chat.runtime.selectCharacterFirst, i18n.t.chat.turnBusyTitle, 'info');
      return;
    }
    const note = readDirectorNote(this.directorNote);
    this.directorNote = '';
    const last = this.messages[this.messages.length - 1];
    let contUserId: string | undefined;
    if (!last || last.sender !== 'user') {
      const userMessage: ChatMessage = {
        id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        sender: 'user',
        senderName: this.activePersona.name || i18n.t.chat.runtime.userNameFallback,
        text: '',
        directorNote: note,
        inputMode: this.activeInputMode,
        timestamp: Date.now()
      };
      this.messages.push(userMessage);
      this.requestScrollToBottom();
      contUserId = userMessage.id;
      void this.chainUserAppend(() =>
        charactersStore
          .appendMessageToActiveShard({
            messageId: userMessage.id,
            authorName: userMessage.senderName,
            isUser: true,
            text: '',
            timestamp: userMessage.timestamp,
            charName: this.activeCharacter?.name,
            chatId: this.activeChatId,
            extra: note ? { director_note: note } : undefined,
          })
          .then((created) => {
            this.syncMessageSeqFromShard(userMessage.id);
            return created;
          })
          .catch((err) => appLogger.warn('chat', `append continuation message failed: ${shortErr(err)}`)),
      );
    } else if (note) {
      last.directorNote = note;
      void charactersStore
        .setMessageDirectorNote(last.id, note)
        .catch((err) => appLogger.warn('chat', `director note persist failed: ${shortErr(err)}`));
    }
    appLogger.info('chat', `Continuation turn (provider ${this.resolveChatProvider()}).`);
    this.handleResponse('', note || '', contUserId);
  }


  async truncateAfter(messageId: string): Promise<number> {
    const idx = this.messages.findIndex((m) => m.id === messageId);
    if (idx === -1) return 0;
    this.abortActiveTurn();
    const removed = this.messages.slice(idx + 1);
    if (removed.length === 0) return 0;
    this.messages = this.messages.slice(0, idx + 1);
    const shard: any = charactersStore.activeShard;
    const chatId = shard?.current_chat || 'default';
    const session = shard?.chats?.[chatId];
    if (session) {
      const beforeAll = { ...(session.variables_state || {}) };
      const firstContent = session.chat_content?.[removed[0].id];
      const before = firstContent?.variables_state_before;
      if (before && typeof before === 'object' && Object.keys(before).length > 0) {
        session.variables_state = { ...before };
      }
      if (session.chat_content) {
        for (const m of removed) delete session.chat_content[m.id];
        charactersStore.rebuildChatHistory(session);
      }
      this.pushVariableHistory(session, { msg_id: `truncate-${Date.now()}`, before: beforeAll, after: { ...(session.variables_state || {}) }, source: 'manual' });
      await charactersStore.saveActiveShard();
    }
    return removed.length;
  }

  private async handleResponse(prompt: string, directorNote?: string, excludeUserId?: string, staged?: StagedAttachment[], stored?: ShardMessageAttachment[]) {
    const epoch = this.beginTurn();

    const char = this.activeCharacter;
    const charMessageId = `msg-${Date.now()}-ai`;
    const charMessage: ChatMessage = {
      id: charMessageId,
      sender: 'character',
      senderName: char.name,
      avatarUrl: char.avatar,
      text: '',
      thought: '',
      timestamp: Date.now(),
      isStreaming: true,
      variants: [{ variant_id: 'default', text: '', thought: '' }],
      currentVariantIndex: 0,
      current_variant_id: 'default',
    };

    this.messages.push(charMessage);
    this.requestScrollToBottom();

    void broadcastWebBridgeEvent('message_start', {
      character: char.name,
      id: charMessageId,
    });

    const liveRef = this.messages[this.messages.length - 1];

    await this.streamViaActiveProvider(prompt, liveRef, directorNote, excludeUserId, epoch, staged, stored);
  }


  async continueFromMessage(messageId: string): Promise<boolean> {
    if (this.isStreaming) {
      this.toastTurnBusy();
      return false;
    }
    if (!this.activeCharacterId || !this.activeCharacter.id) {
      sow_toast(i18n.t.chat.runtime.selectCharacterFirst, i18n.t.chat.turnBusyTitle, 'info');
      return false;
    }
    const anchor = this.messages.find((m) => m.id === messageId);
    if (!anchor) return false;
    if (anchor.sender !== 'user') {
      await this.truncateAfter(messageId);
      return true;
    }
    const note = readDirectorNote(anchor.directorNote) || readDirectorNote(this.directorNote) || '';
    this.directorNote = '';
    const prompt = (anchor.text || '').trim();
    const stored = ((anchor.attachments || []) as ShardMessageAttachment[]);
    await this.truncateAfter(messageId);
    await this.handleResponse(prompt, note, anchor.id, undefined, stored.length > 0 ? stored : undefined);
    return true;
  }


  resolveChatProvider(): string {
    const char: any = this.activeCharacter;
    const api: any = (settingsStore as any).apiProviders;
    return resolveChatProviderFromNames(char?.provider, api?.activeProvider);
  }


  activeProviderName = $derived.by<string>(() => {
    try {
      return this.resolveChatProvider();
    } catch {
      return 'Local LLM';
    }
  });


  buildChatSnapshot(activeProvider: string) {
    const api: any = (settingsStore as any).apiProviders;
    const llm: any = (settingsStore as any).localLlm;
    return {
      activeProvider,
      apiKeys: api?.apiKeys || {},
      baseUrls: api?.baseUrls || {},
      models: api?.models || {},
      useEndpointSamplers: llm?.useEndpointSamplers === true,
      localEndpoint: resolveLocalEndpoint(llm?.serverEndpoint),
      temperature: llm?.temperature ?? CHAT_DEFAULT_TEMPERATURE,
      topP: llm?.topP ?? CHAT_DEFAULT_TOP_P,
      maxTokens: llm?.maxTokens ?? CHAT_DEFAULT_MAX_TOKENS,
      frequencyPenalty: llm?.frequencyPenalty ?? 0,
      presencePenalty: llm?.presencePenalty ?? 0,
      stopStrings: llm?.stopStrings || '',
      reasoningEffort: llm?.reasoningEffort || 'medium',
      enableReasoningMode: llm?.enableReasoningMode ?? false,
      enableAdvancedSampling: llm?.enableAdvancedSampling ?? false,
      minPEnabled: llm?.minPEnabled,
      dynamicTempEnabled: llm?.dynamicTempEnabled,
      xtcEnabled: llm?.xtcEnabled,
      topKEnabled: llm?.topKEnabled,
      topK: llm?.topK,
      repeatEnabled: llm?.repeatEnabled,
      repeatPenalty: llm?.repeatPenalty,
      repeatLastN: llm?.repeatLastN,
      dryPenaltyLastN: llm?.dryPenaltyLastN,
      dryEnabled: llm?.dryEnabled,
      adaptivePEnabled: llm?.adaptivePEnabled,
      adaptiveTarget: llm?.adaptiveTarget,
      adaptiveDecay: llm?.adaptiveDecay,
      topNSigmaEnabled: llm?.topNSigmaEnabled,
      topNSigma: llm?.topNSigma,
      minP: llm?.minP,
      dynamicTempMin: llm?.dynamicTempMin,
      dynamicTempMax: llm?.dynamicTempMax,
      xtcProbability: llm?.xtcProbability,
      xtcThreshold: llm?.xtcThreshold,
      dryMultiplier: llm?.dryMultiplier,
      dryBase: llm?.dryBase,
      dryAllowedLength: llm?.dryAllowedLength,


      contextSize: this.contextMaxTokens,
    };
  }


  private providerErrorText(err: any, activeProvider: string): string | null {
    const msg = String(err?.message || err || '');
    if (msg === 'ABORTED') return null;
    const t = i18n.t.chat.providerErrors;
    const fill = (tpl: string, extra?: Record<string, string>) =>
      tpl.replace('{provider}', activeProvider).replaceAll('{code}', extra?.code || '').replaceAll('{detail}', extra?.detail || '').replaceAll('{msg}', extra?.msg || '');
    if (msg === 'ATTACHMENT_IMAGE_UNREADABLE') return t.imageUnreadable;
    if (looksLikeVisionRejection(err)) {
      return fill(activeProvider === 'Local LLM' ? t.localVision : t.providerVision);
    }
    if (msg.startsWith('NEEDS_KEY:')) {
      const provider = msg.slice('NEEDS_KEY:'.length) || activeProvider;
      return t.needsKey.replace('{provider}', provider);
    }
    if (/HTTP_401|HTTP_403/.test(msg)) {
      return fill(t.http401);
    }
    if (/HTTP_429/.test(msg)) {
      return fill(t.http429);
    }
    if (/HTTP_5\d\d/.test(msg)) {
      const code = msg.match(/HTTP_(\d+)/)?.[1] || '5xx';
      return fill(t.http5xx, { code });
    }
    if (/HTTP_400/.test(msg)) {
      const detail = msg.split('::').slice(1).join('::').trim().slice(0, 300);
      const hint = detail ? `\n${detail}` : '';

      if (looksLikeContextOverflow(msg)) {
        return fill(t.contextOverflow, {
          limit: String(this.contextMaxTokens || CHAT_CONTEXT_FALLBACK_TOKENS),
          detail: hint,
        });
      }
      return fill(t.http400, { detail: hint });
    }
    if (/^LLAMA_/.test(msg) || /^LLAMA_FINISH_/.test(msg)) {
      const detail = msg.replace(/^LLAMA_(FINISH_)?/, '').slice(0, 300);
      return fill(t.llama, { detail });
    }
    if (/IDLE_TIMEOUT/.test(msg)) {
      return fill(t.idleTimeout);
    }
    if (/TTFB_TIMEOUT/.test(msg)) {
      if (activeProvider === 'Local LLM') {
        return fill(t.ttfbTimeoutLocal);
      }
      return fill(t.ttfbTimeout);
    }
    if (/Empty response/.test(msg)) {
      return fill(t.emptyResponse);
    }
    if (/ENGINE_NOT_INSTALLED/.test(msg)) {
      const engine = msg.match(/backend\s+"([^"]+)"/i)?.[1] || msg.match(/"([^"]+)"/)?.[1] || activeProvider;
      return t.engineNotInstalled.replace('{provider}', engine);
    }
    if (activeProvider === 'Local LLM' || msg === 'LOCAL_SERVER_UNAVAILABLE') {
      return fill(t.localUnavailable);
    }
    if (/ECONNREFUSED|ENOTFOUND|EAI_AGAIN|Failed to fetch|NetworkError|Load failed|Network request failed/i.test(msg)) {
      return fill(t.networkError, { msg: msg.slice(0, 120) });
    }
    return fill(t.generic, { msg });
  }


  private failTurn(charMessage: ChatMessage, err: any, activeProvider: string, epoch?: number): void {
    if (epoch !== undefined && !this.isCurrentTurn(epoch)) return;
    const text = this.providerErrorText(err, activeProvider);
    if (text === null) {
      charMessage.isStreaming = false;
      this.isStreaming = false;
      this.stoppingTurn = false;
      return;
    }
    try {
      appLogger.error('chat', `provider stream failed (${activeProvider}): ${String((err as any)?.message || err)}`.slice(0, 1000));
    } catch {}
    charMessage.error = text;
    charMessage.isStreaming = false;
    this.isStreaming = false;
    this.stoppingTurn = false;
    sow_toast(text, activeProvider, 'error', 5000);
  }

  buildPromptHistory(excludeId?: string, excludeUserId?: string): ChatTurnInput[] {
    const turns: ChatTurnInput[] = [];
    for (const m of this.messages) {
      if (excludeId && m.id === excludeId) continue;
      if (excludeUserId && m.id === excludeUserId) continue;
      if (m.error) continue;
      if (m.isStreaming) continue;
      const text = stripReasoningForPrompt((m.text || '').trim());
      if (m.sender === 'user') {
        let content = text || EMPTY_TURN_PLACEHOLDER;
        const past = (m.attachments || []) as ShardMessageAttachment[];
        if (past.length > 0) {
          const blocks = past.map((a) =>
            a.kind === 'image' ? attachmentImageMarker(a.name) : attachmentTextBlock(a.name, a.text || ''),
          );
          content = `${content}\n\n${blocks.join('\n\n')}`.trim();
        }
        turns.push({ role: 'user', content, seq: m.sequence_number, ts: m.timestamp });
      } else {
        if (!text) continue;
        turns.push({ role: 'assistant', content: text, seq: m.sequence_number, ts: m.timestamp });
      }
    }
    return turns;
  }


  translationView = $state<Record<string, boolean>>({});

  translatingIds = $state<Record<string, boolean>>({});

  private translatorConfig(): { engine: 'google' | 'ai' | null; target: 'Russian' | 'English' } {
    const sys: any = (settingsStore as any)?.system;
    return {
      engine: resolveTranslateEngine(sys?.translatorEngine),
      target: normalizeTranslateTarget(sys?.translatorTargetLang),
    };
  }


  private async translateMessageText(plain: string): Promise<string | null> {
    const text = (plain || '').trim();
    if (!text) return null;
    const { engine, target } = this.translatorConfig();
    if (!engine) return null;
    try {
      if (engine === 'google') {
        const out = await translateText(text, 'Google', target);
        return out && out.trim() ? out.trim() : null;
      }
      const activeProvider = this.resolveChatProvider();
      const snapshot = this.buildChatSnapshot(activeProvider);
      const messages = [
        { role: 'system', content: aiTranslateSystemPrompt(target) },
        { role: 'user', content: `Text to translate:\n${text}` },
      ];
      const out = await sendSummary(messages as any, snapshot as any);
      const clean = cleanAiTranslation(out || '');
      return clean ? clean : null;
    } catch (err) {
      appLogger.warn('chat', `translate failed: ${shortErr(err)}`);
      return null;
    }
  }


  async translateMessage(msgId: string, opts?: { show?: boolean }): Promise<void> {
    const msg = this.messages.find((m) => m.id === msgId);
    if (!msg || msg.sender === 'user') return;
    const { engine, target } = this.translatorConfig();
    if (!engine) {
      sow_toast(i18n.t.chat.runtime.translatorOff, i18n.t.chat.translate, 'warning');
      return;
    }
    if (opts?.show !== true && this.translationView[msgId]) {
      this.translationView[msgId] = false;
      return;
    }
    const cached = msg.translation;
    if (cached && cached.lang === target && cached.engine === engine) {
      this.translationView[msgId] = true;
      return;
    }
    if (this.translatingIds[msgId]) return;
    this.translatingIds[msgId] = true;
    try {
      const cur = msg.variants?.[msg.currentVariantIndex ?? 0];
      const variantText = typeof cur === 'string' ? cur : cur?.text ?? msg.text;
      const plain = stripHtmlForTranslation(variantText);
      if (!plain) return;
      const translated = await this.translateMessageText(plain);
      if (!translated) {
        sow_toast(i18n.t.chat.runtime.translateFailed, i18n.t.chat.translate, 'error');
        return;
      }
      const char: any = this.activeCharacter;
      const withMacros = applyMacros(
        translated,
        char?.name || '',
        this.activePersona?.name || 'User',
        this.activePersona?.description || '',
      );
      const entry: CachedTranslation = { text: withMacros, lang: target, engine };
      msg.translation = entry;
      this.translationView[msgId] = true;
      try {
        const shard: any = charactersStore.activeShard;
        const charName = shard?.character_name || char?.name || '';
        const chatId = shard?.current_chat || 'default';
        if (charName) await setMessageExtra(charName, msgId, 'translation', entry, chatId);
      } catch (e) {
        appLogger.warn('chat', `translation persist failed: ${shortErr(e)}`);
      }
    } finally {
      delete this.translatingIds[msgId];
    }
  }


  private async maybeAutoTranslateMessage(msgId: string): Promise<void> {
    const sys: any = (settingsStore as any)?.system;
    if (!sys?.autoTranslateNewMessages) return;
    const { engine } = this.translatorConfig();
    if (!engine) return;
    const msg = this.messages.find((m) => m.id === msgId);
    if (!msg || msg.sender === 'user' || msg.error) return;
    await this.translateMessage(msgId, { show: true });
  }

  private async streamViaActiveProvider(prompt: string, charMessage: ChatMessage, directorNote?: string, excludeUserId?: string, turnEpoch?: number, staged?: StagedAttachment[], stored?: ShardMessageAttachment[]): Promise<boolean> {
    const activeProvider = this.resolveChatProvider();
    const epoch = turnEpoch ?? this.turnEpoch;
    const ok = await this.streamTurn({
      prompt,
      charMessage,
      directorNote,
      excludeId: charMessage.id,
      excludeUserId,
      persistAppend: true,
      removeOnEmptyAbort: true,
      turnEpoch: epoch,
      stagedAttachments: staged,
      storedAttachments: stored,
    });
    if (ok) {
      if (!ttsStore.isLiveStreamed(charMessage.id)) this.autoSpeakCharacter(charMessage);
      void this.maybeAutoSummarize();
      void soulMemoryUpdateAfterResponse();
      void this.maybeAutoTranslateMessage(charMessage.id);
    } else if (!charMessage.error) {
      if (this.userStopRequested && this.isCurrentTurn(epoch)) {
        this.userStopRequested = false;
      } else if (this.isCurrentTurn(epoch)) {
        this.failTurn(charMessage, new Error('Empty response'), activeProvider, epoch);
      }
    }
    return true;
  }


  private assembleTurn(
    prompt: string,
    directorNote: string,
    excludeId: string,
    extraMemoryBlocks: string[] = [],
    excludeUserId?: string,
    sendAtt?: ResolvedSendAttachments,

    isolatedLore?: boolean,
    excludeDerivedMemory = false,
  ) {
    const activeProvider = this.resolveChatProvider();
    const shard: any = charactersStore.activeShard;
    const chatId: string = shard?.current_chat || 'default';
    const session = shard?.chats?.[chatId];
    const llm: any = (settingsStore as any).localLlm;
    const userData: any = (settingsStore as any).userData;
    const char: any = this.activeCharacter;
    const modules: any = (settingsStore as any).modules;
    const enableMemory = Boolean(modules?.enableSoulMemory) && !excludeDerivedMemory;
    const enginePersonas = this.resolveEnginePersonas(shard, userData);

    const memoryBlocks: string[] = [];
    if (enableMemory && char?.name) {
      const parts: string[] = [];
      const scoped = memoryStore.hasLoadedMemory(char.name, chatId);
      const memMd = scoped ? memoryStore.memoryMd : '';
      const usrMd = scoped ? memoryStore.userMd : '';
      const memCapped = memMd.trim().length > CHAT_MEMORY_TRUNC_CHARS ? clipTextSafe(memMd.trim(), CHAT_MEMORY_TRUNC_CHARS) + '\n…[MEMORY TRUNCATED]' : memMd.trim();
      const usrCapped = usrMd.trim().length > CHAT_USER_TRUNC_CHARS ? clipTextSafe(usrMd.trim(), CHAT_USER_TRUNC_CHARS) + '\n…[USER TRUNCATED]' : usrMd.trim();
      if (memCapped) {
        parts.push(`[CHARACTER PSYCHOLOGY & COGNITIVE CACHE]\n${memCapped}`);
      }
      if (usrCapped) {
        parts.push(`[USER PROFILE & RELATIONSHIP HISTORIC METADATA]\n${usrCapped}`);
      }
      for (const extra of extraMemoryBlocks) {
        if (extra && extra.trim()) parts.push(extra.trim());
      }
      if (parts.length > 0) {
        memoryBlocks.push(...parts);
      }
    }

    const timeContext = contextFromChatMessages(this.messages, { excludeId, excludeUserId });

    const assembled = buildAssembledPrompt({
      characterName: char.name,
      userName: this.activePersona?.name || 'User',
      userDescription: this.activePersona?.description || '',
      characterInformation: shard?.character_information || `${char.personality || ''}\n${char.scenario || ''}`,
      characterTitle: shard?.character_title || '',
      systemPrompt: String((shard as any)?.system_prompt || shard?.selected_system_prompt_preset || ''),
      exampleMessages: shard?.example_messages || (shard as any)?.mes_example || (char as any)?.example_messages || (char as any)?.mes_example || '',
      scenario: char.scenario || '',
      selectedPresetId: settingsStore.resolveSystemPromptPreset(shard?.selected_system_prompt_preset),
      selectedPersonaId: enginePersonas.selectedPersonaId,
      selectedLorebooks: (shard?.selected_lorebooks?.length
        ? shard.selected_lorebooks
        : (shard?.selected_lorebook ? [shard.selected_lorebook] : [])),
      legacySelectedLorebook: shard?.selected_lorebook,
      personas: enginePersonas.personasMap,
      presets: userData?.presets || {},
      globalAuthorNotes: userData?.author_notes || '',
      chatAuthorNote: session?.author_notes && typeof session.author_notes === 'object'
        ? { content: session.author_notes.content || '', depth: session.author_notes.depth ?? 3 }
        : null,
      sowVariables: shard?.sow_variables || [],
      variablesState: session?.variables_state || {},
      summaryText: excludeDerivedMemory && Number(session?.last_summarized_sequence) >=
        Number(session?.chat_content?.[excludeId]?.sequence_number ?? 0) ? '' : session?.summary_text || '',
      history: this.buildPromptHistory(excludeId, excludeUserId),
      historyCounter: text => tokenStore.count(text),
      pendingUserText: [prompt, ...(sendAtt?.fileBlocks || [])].filter((s) => s && s.trim()).join('\n\n'),
      imageAttachments: sendAtt?.images && sendAtt.images.length > 0 ? sendAtt.images : undefined,
      lorebooks: userData?.lorebooks || {},
      directorNote: directorNote || '',
      extraSystemBlocks: [...memoryBlocks],
      toolSystemBlock: (() => {
        if (!settingsStore.tools?.enableToolCalling) return '';
        const toolBlock = buildToolCapabilitiesPrompt(resolveEnabledTools());
        return toolBlock || '';
      })(),



      contextSize: this.contextMaxTokens,
      responseReserve: this.chatResponseReserve,
      maxOutputTokens: this.chatMaxOutputTokens,
      summaryCoverageSeq: Number(session?.last_summarized_sequence) || 0,
      providerStyle: sendAtt?.style || providerStyleFor(activeProvider),
      loreState: isolatedLore ? JSON.parse(JSON.stringify(this.loreRuntimeState)) : this.loreRuntimeState,
      timeContext,
    });
    if (this.activeChatId===chatId && this.activeCharacter?.name===char?.name) this.lastAssembledPrompt = assembled;

    return {
      activeProvider,
      assembled,
      snapshot: this.buildChatSnapshot(activeProvider),
      sessionId: `sow_${char.name}_${chatId}`,
      shard,
      chatId,
      session,
      char,
    };
  }


  async rerankActivatedLore(assembled: any, prompt: string): Promise<void> {
    const q = (prompt || '').trim();
    if (!q || !assembled?.activated) return;
    const activated = assembled.activated;
    const candidates: any[] = Array.isArray(activated.candidates)
      ? activated.candidates
      : Array.isArray(activated.details)
        ? activated.details
        : [];
    if (candidates.length <= 2) return;
    if (!isTauri()) return;

    const scoreMap = new Map<string, number>();
    const rerankBucket = async (bucket: 'classic' | 'scenario'): Promise<void> => {
      const pool = candidates.filter((c: any) => c?.bucket === bucket).slice(0, 10);
      if (pool.length <= 2) return;
      const texts = pool.map((c: any) => String(c?.text || ''));
      const ranked = await rerankLoreCandidatesIpc(q, texts, 5);
      if (!ranked || ranked.length === 0) return;
      for (const [idx, score] of ranked) {
        if (idx >= 0 && idx < pool.length) scoreMap.set(pool[idx].text, score);
      }
    };

    await Promise.all([rerankBucket('classic'), rerankBucket('scenario')]);
    if (scoreMap.size === 0) return;

    const prevScenario: string[] = Array.isArray(activated.scenario) ? [...activated.scenario] : [];
    const ordered = [...candidates].sort((a: any, b: any) => {
      const sa = scoreMap.has(a?.text) ? scoreMap.get(a.text)! : -1;
      const sb = scoreMap.has(b?.text) ? scoreMap.get(b.text)! : -1;
      return sb - sa;
    });
    const reselected = selectLoreEntries(ordered, {
      budgetTokens: Number(assembled?.breakdown?.lore_budget) || CHAT_LORE_MAX_TOKENS,
      counter: estimateTokenCount,
    });
    for (const d of reselected.details || []) {
      const score = scoreMap.get(d.text);
      if (score !== undefined) {
        d.reranked = true;
        d.rerankScore = score;
      }
    }
    const keptClassic = reselected.classic;
    const keptScenario = reselected.scenario;
    activated.classic = keptClassic;
    activated.scenario = keptScenario;
    activated.dropped = reselected.dropped || [];
    if (Array.isArray(activated.details)) {
      const keepSet = new Set([...keptClassic, ...keptScenario]);
      const rankOf = (text: string, bucket: string, idx: number): number => {
        const arr = bucket === 'scenario' ? keptScenario : keptClassic;
        const i = arr.indexOf(text);
        return i < 0 ? 1e9 : i * 10 + idx;
      };
      activated.details = (reselected.details || [])
        .filter((d: any) => keepSet.has(d?.text))
        .sort((a: any, b: any) => rankOf(a?.text, a?.bucket, 0) - rankOf(b?.text, b?.bucket, 0));
    }
    try {
      const loreBlock = keptClassic.length
        ? `[WORLD LORE & KNOWLEDGE]\n${keptClassic.map((e: string) => `- ${e}`).join('\n')}`
        : '';
      if (Array.isArray(assembled.systemBlocks)) {
        const lore = assembled.systemBlocks.find((b: any) => b?.key === 'lore');
        if (lore) {
          lore.content = loreBlock;
          try {
            const { estimateTokenCount } = await import('../utils/chat-parsers');
            lore.tokens = estimateTokenCount(loreBlock);
          } catch {}
        } else if (loreBlock) {
          assembled.systemBlocks.push({ key: 'lore', title: 'Lorebook', content: loreBlock, tokens: loreBlock.length >> 2 });
        }
        const parts: string[] = [];
        for (const b of assembled.systemBlocks) {
          if (b?.content?.trim()) parts.push(b.content);
        }
        const nonLoreMerged = parts.filter((p) => p !== undefined);
        assembled.mergedSystem = nonLoreMerged.join('\n\n');
      }
      if (Array.isArray(assembled.messages) && assembled.messages.length > 0 && assembled.messages[0]?.role === 'system') {
        assembled.messages[0].content = assembled.mergedSystem;
      }
      if (assembled.breakdown) {
        assembled.breakdown.lore_active_entries = keptClassic.length + keptScenario.length;
        assembled.breakdown.lore_dropped = Math.max(
          0,
          candidates.length - (reselected.details?.length || 0),
        );
        try {
          const { estimateTokenCount } = await import('../utils/chat-parsers');
          assembled.breakdown.lore_active = estimateTokenCount(loreBlock);
        } catch {}
      }
      const scenarioChanged =
        typeof assembled.finalUserText === 'string' &&
        (prevScenario.join('\n') !== keptScenario.join('\n'));
      if (scenarioChanged) {
        const evtRe = /\n\n\[SYSTEM DIRECTIVE \/ NARRATION\]\nThe following event occurs immediately right now:\n([\s\S]*?)\n\(You must react to this event in your response\)/;
        if (keptScenario.length === 0) {
          assembled.finalUserText = assembled.finalUserText.replace(evtRe, '').trim();
        } else {
          const replacement = `[SYSTEM DIRECTIVE / NARRATION]\nThe following event occurs immediately right now:\n${keptScenario.map((e: string) => `EVENT: ${e}`).join('\n')}\n(You must react to this event in your response)`;
          if (evtRe.test(assembled.finalUserText)) {
            assembled.finalUserText = assembled.finalUserText.replace(evtRe, `\n\n${replacement}`);
          }
        }
        const lastMsg = Array.isArray(assembled.messages) ? assembled.messages[assembled.messages.length - 1] : null;
        if (lastMsg && lastMsg.role === 'user' && typeof lastMsg.content === 'string') {
          lastMsg.content = assembled.finalUserText;
        }
      }
    } catch {}
  }


  private promptTokenCount(assembled: AssembledPrompt | null | undefined): number {
    const bd = assembled?.breakdown;
    if (!bd) return 0;
    const reserve = bd.reserve || 0;
    return Math.max(0, bd.content_fitted ?? (bd.total_fitted - reserve));
  }









  private async compactIfNeeded(assembled: AssembledPrompt): Promise<boolean> {
    const bd: any = assembled.breakdown;

    if (Number(bd?.history_dropped_budget || 0) <= 0) return false;
    const shard: any = charactersStore.activeShard;
    const chatId: string = shard?.current_chat || 'default';
    const session = shard?.chats?.[chatId];
    if (!session) return false;

    const lastCovered = Number(session.last_summarized_sequence) || 0;
    const uncovered = this.buildSortedSessionMessages(chatId).filter((m) => m.seq > lastCovered).length;
    if (uncovered === 0) return false;

    const isEnabled = (settingsStore as any)?.modules?.enableSummary ?? true;
    if (!isEnabled) return false;

    const before = session.summary_text || '';
    await this.maybeAutoSummarize(true);
    return (session.summary_text || '') !== before;
  }

  private async streamTurn(opts: {
    prompt: string;
    charMessage: ChatMessage;
    directorNote?: string;
    excludeId?: string;

    excludeUserId?: string;

    variantId?: string;

    persistAppend?: boolean;

    removeOnEmptyAbort?: boolean;

    turnEpoch?: number;

    stagedAttachments?: StagedAttachment[];

    storedAttachments?: ShardMessageAttachment[];
  }): Promise<boolean> {
    const { charMessage, directorNote } = opts;
    const epoch = opts.turnEpoch ?? this.turnEpoch;
    const originChar = this.activeCharacter?.name || '';
    const originChat: string = (charactersStore.activeShard as any)?.current_chat || 'default';
    const sameOrigin = (): boolean =>
      this.isCurrentTurn(epoch) &&
      (this.activeCharacter?.name || '') === originChar &&
      ((charactersStore.activeShard as any)?.current_chat || 'default') === originChat;
    const activeProvider = this.resolveChatProvider();
    const live = (): ChatMessage => {
      const idx = this.messages.findIndex((m) => m.id === charMessage.id);
      return idx >= 0 ? this.messages[idx] : charMessage;
    };
    let snapForPersist: Record<string, any> | undefined;
    let liveTts = false;
    try {
      const modules: any = (settingsStore as any).modules;
      const regenerate = opts.persistAppend === false;
      const enableMemory = Boolean(modules?.enableSoulMemory) && !regenerate;
      const activeChar = this.activeCharacter;
      const extraMemoryBlocks: string[] = [];

      if (enableMemory && activeChar?.name) {
        const cId = charactersStore.activeShard?.current_chat || 'default';
        await memoryStore.loadMemory(activeChar.name, cId);
        const recentContext = this.messages.slice(-CHAT_RAG_RECENT_TURNS).map((m) => (m.text || '').trim()).filter(Boolean).join('\n').slice(-CHAT_RAG_CONTEXT_CHARS);
        const promptPart = (opts.prompt || '').trim();
        const ragQuery = `${recentContext}\n${promptPart}`.trim().slice(-CHAT_RAG_QUERY_CHARS);
        try {
          const hits = await invokeSafe<any[]>('search_memory_episodes', {
            charName: activeChar.name,
            chatId: cId,
            query: ragQuery,
            limit: 3,
          }, []);
          if (hits && hits.length > 0) {
            const topicBlocks = hits.map((h) => {
              const degradedTag = h.degraded ? ' [lexical-fallback]' : '';
              if (h.id.toLowerCase().startsWith('diary_')) {
                return `--- [DIARY ENTRY: ${h.title}]${degradedTag} ---\n${h.content.trim()}`;
              }
              const body = h.content.length > CHAT_TOPIC_TRUNC_CHARS ? h.content.slice(0, CHAT_TOPIC_TRUNC_CHARS) + '\n…[TOPIC TRUNCATED]' : h.content;
              return `--- [DEEP MEMORY: ${h.title}]${degradedTag} ---\n${body.trim()}`;
            });
            extraMemoryBlocks.push(...topicBlocks);
          }
        } catch (err) {
          appLogger.warn('chat', `SoulMemory RAG search error: ${shortErr(err)}`);
        }
      }

      if (isTauri() && activeProvider === 'Open AI') {
        const history = this.buildPromptHistory(opts.excludeId ?? charMessage.id, opts.excludeUserId);
        await tokenStore.exactBatch(history.slice(-1500).map(m => m.content));
      }
      const built = this.assembleTurn(
        opts.prompt,
        directorNote || '',
        opts.excludeId ?? charMessage.id,
        extraMemoryBlocks,
        opts.excludeUserId,
        await this.resolveTurnAttachments(opts, activeProvider, activeChar?.name || ''),
        undefined,
        regenerate,
      );
      let { assembled, snapshot, sessionId, shard, chatId, session, char } = built;




      if (!regenerate && await this.compactIfNeeded(assembled)) {
        const rebuilt = this.assembleTurn(
          opts.prompt,
          directorNote || '',
          opts.excludeId ?? charMessage.id,
          extraMemoryBlocks,
          opts.excludeUserId,
          await this.resolveTurnAttachments(opts, activeProvider, activeChar?.name || ''),
        );
        assembled = rebuilt.assembled;
        snapshot = rebuilt.snapshot;
        sessionId = rebuilt.sessionId;
        shard = rebuilt.shard;
        chatId = rebuilt.chatId;
        session = rebuilt.session;
        char = rebuilt.char;
      }
      try {
        await Promise.race([
          this.rerankActivatedLore(assembled, opts.prompt || ''),
          new Promise((_, reject) => setTimeout(() => reject(new Error('rerank-timeout')), 15000)),
        ]);
      } catch (err) {
        appLogger.debug('chat', `lore rerank skipped: ${shortErr(err)}`);
      }
      if (this.activeChatId===chatId && this.activeCharacter?.name===char?.name) this.lastAssembledPrompt = assembled;
      if (char?.name && memoryStore.hasLoadedMemory(char.name, chatId)) {
        memoryStore.lastSentTopicsText = assembled.systemBlocks
          .filter((block) => /^--- \[(?:DEEP MEMORY|DIARY ENTRY):/.test(block.content))
          .map((block) => block.content).join('\n\n');
      }
      try {
        const macros = getLastMacroResolution();
        appLogger.info(
          'prompt',
          `macros resolved: now=${macros.currentDate} ${macros.currentTime} ${macros.timezone} (${macros.weekday}); ` +
            `last user=${macros.lastUserDate || '—'} (${macros.hoursSinceUser}h ago, ${macros.hoursBetweenUsers}h gap); ` +
            `last char=${macros.lastCharDate || '—'} (${macros.hoursSinceChar}h ago)`,
        );
      } catch {}

      if (char?.name && settingsStore.modules.enableSoulMemory && assembled.mergedSystem) {
        let macroHeader = '';
        try {
          const macros = getLastMacroResolution();
          macroHeader =
            '=== MACROS (resolved at generation) ===\n' +
            `now = ${macros.currentDate} ${macros.currentTime} ${macros.timezone} (${macros.weekday})\n` +
            `{{last_user_message_date}} = ${macros.lastUserDate || '—'}\n` +
            `{{last_char_message_date}} = ${macros.lastCharDate || '—'}\n` +
            `{{hours_since_user_message}} = ${macros.hoursSinceUser}\n` +
            `{{hours_since_char_message}} = ${macros.hoursSinceChar}\n` +
            `{{hours_between_user_messages}} = ${macros.hoursBetweenUsers}\n` +
            `{{hours_between_char_messages}} = ${macros.hoursBetweenChars}\n` +
            `{{days_since_user_message}} = ${macros.daysSinceUser}\n\n`;
        } catch {
          macroHeader = '';
        }
        void memoryStore.saveLastPrompt(
          `${macroHeader}=== MERGED SYSTEM PROMPT ===\n${assembled.mergedSystem}\n\n=== FINAL USER TEXT ===\n${assembled.finalUserText}`,
          char.name,
          chatId,
        );
      }

      if (activeProvider === 'Local LLM') {



        let healthy = modelsStore.serverStatus.status === 'running' || await modelsStore.isReachable();
        if (!healthy) {
          if (!modelsStore.isEngineInstalled) {
            live().text = '';
            this.failTurn(live(), new Error('ENGINE_NOT_INSTALLED'), activeProvider);
            return false;
          }
          live().text = i18n.t.chat.startingLocalServer;
          const ready = await modelsStore.ensureServerRunning();
          if (!ready) {
            live().text = '';
            this.failTurn(live(), new Error('LOCAL_SERVER_UNAVAILABLE'), activeProvider);
            return false;
          }
          live().text = '';
        }
      }
      liveTts = this.startLiveTts(live());
      const writeText = (full: string) => {
        const display = stripPartialStateTag(full);
        const target = live();
        target.text = display;
        if (opts.variantId !== undefined && Array.isArray(target.variants)) {
          const vi = (target.variants as any[]).findIndex(
            (v) => typeof v !== 'string' && v?.variant_id === opts.variantId,
          );
          if (vi >= 0) (target.variants[vi] as any).text = display;
        } else if (target.variants && target.variants[0]) {
          if (typeof target.variants[0] === 'string') {
            target.variants[0] = display;
          } else {
            target.variants[0].text = display;
          }
        }
      };


      const promptWaitText = i18n.t.chat.promptProcessing;
      let promptWaitTimer: ReturnType<typeof setTimeout> | null = setTimeout(() => {
        if (!(live().text || '').trim()) live().text = promptWaitText;
      }, 5000);
      const clearPromptWait = () => {
        if (promptWaitTimer) {
          clearTimeout(promptWaitTimer);
          promptWaitTimer = null;
        }
      };
      let result;
      try {
        result = await chatSendWithTools(
          assembled.messages as any,
          snapshot,
          {
            sessionId,
            signal: this.streamAbortController?.signal,
            onText: (delta, full) => {
              clearPromptWait();
              writeText(full);
              if (liveTts) ttsStore.pushLiveText(full);
              void broadcastWebBridgeEvent('chunk', {
                character: char.name,
                id: live().id,
                text: delta,
              });
            },
            onThought: (_delta, full) => {
              const target = live();
              target.thought = full;
              if (opts.variantId !== undefined && Array.isArray(target.variants)) {
                const vi = (target.variants as any[]).findIndex(
                  (v) => typeof v !== 'string' && v?.variant_id === opts.variantId,
                );
                if (vi >= 0) (target.variants[vi] as any).thought = full;
              } else if (target.variants && target.variants[0]) {
                const v0 = target.variants[0];
                if (typeof v0 !== 'string') {
                  v0.thought = full;
                }
              }
            },
          },
          {
            approveTool: async (call) => {
              const summary = describeToolCall(call.name, call.args as Record<string, unknown>);
              const ok = await dialogStore.confirm(
                summary,
                i18n.t.chat.toolApprovalTitle,
              );
              return ok;
            },


            onLongToolLoop: async ({ billedCalls }) => {
              const epoch = this.turnEpoch;
              let ok = false;
              try {
                ok = await dialogStore.confirm(
                  i18n.t.chat.toolLoopPauseTitle,
                  i18n.t.chat.toolLoopPauseText.replace('{n}', String(billedCalls)),
                  i18n.t.chat.toolLoopContinue,
                  i18n.t.chat.toolLoopStop,
                );
              } catch {
                return false;
              }


              return ok && epoch === this.turnEpoch && this.isStreaming;
            },


            overflowRecovery: {
              maxAttempts: 3,
              rebuild: (level: number) =>
                shrinkMessagesForContext(assembled.messages as any, level) as any,
            },


            promptTokens: this.promptTokenCount(assembled),
          },
        );
      } catch (err) {
        clearPromptWait();
        if ((live().text || '') === promptWaitText) live().text = '';
        throw err;
      }
      clearPromptWait();
      const speech: string = result.text;
      let thought: string = result.thought;
      const turnToolUses: ShardToolUse[] = (result.toolResults || []).map((r) => ({
        name: r.name,
        ok: !(r.result as any)?.error,
      }));
      if (!speech.trim() && !thought.trim()) {
        throw new Error('Empty response');
      }
      snapForPersist = { ...(session?.variables_state || {}) };
      live().variables_state_before = { ...snapForPersist };

      let clean = stripStateUpdateTags(speech);
      try {
        const reparsed = extractThinkingBlock(clean);
        if (reparsed.thought && !thought.includes(reparsed.thought)) {
          thought = thought ? `${thought}\n\n${reparsed.thought}` : reparsed.thought;
        }
        clean = reparsed.cleanText;
      } catch {}
      const charNameForVars: string =
        shard?.character_name || char.name || charactersStore.activeCharacter?.name || '';

      if (Array.isArray(shard?.sow_variables) && shard.sow_variables.length > 0) {
        try {
          const turnKey = `${charMessage.id}:${JSON.stringify(opts.prompt || '').length}:${clean.length}`;
          if (this.lastVariableTurnKey !== turnKey) {
            this.lastVariableTurnKey = turnKey;
            let recentHistory = '';
            try {
              const tail = this.messages.slice(-CHAT_VARIABLE_HISTORY_TURNS, -1);
              recentHistory = tail
                .map((m: any) => `${m.sender === 'user' ? this.activePersona?.name || 'User' : charNameForVars}: ${stripReasoningForPrompt(String(m.text || '')).slice(0, CHAT_VARIABLE_TURN_CHARS)}`)
                .filter((s: string) => s.trim().length > 2)
                .join('\n')
                .slice(-CHAT_VARIABLE_HISTORY_TOTAL_CHARS);
            } catch { recentHistory = ''; }
            const evalResult = await evaluateVariableTurn({
              characterName: charNameForVars,
              userName: this.activePersona?.name || 'User',
              sowVariables: shard.sow_variables,
              currentState: session?.variables_state || {},
              userMessage: opts.prompt,
              characterResponse: clean,
              recentHistory,
              activeProviderSnapshot: snapshot,
              signal: this.streamAbortController?.signal,
            });

            if (evalResult.updates && Object.keys(evalResult.updates).length > 0) {
              if (!sameOrigin()) {
                appLogger.debug('chat', 'variable updates dropped (stale turn)');
              } else {
                const applied = await mutateVariables(charNameForVars, chatId, evalResult.updates, 'set');
                if (session) {
                  const before = { ...(snapForPersist || {}) };
                  if (applied && typeof applied === 'object' && !Array.isArray(applied)) {
                    const isFull = (shard.sow_variables || []).every((v: any) => v.id in (applied as any));
                    session.variables_state = isFull ? { ...(applied as Record<string, any>) } : { ...evalResult.nextState };
                  } else {
                    session.variables_state = { ...evalResult.nextState };
                  }
                  this.pushVariableHistory(session, {
                    msg_id: charMessage.id,
                    before,
                    after: { ...(session.variables_state || {}) },
                    source: 'agent',
                  });
                }
                if (session && evalResult.itemMetadata) {
                  session.item_metadata = { ...(session.item_metadata || {}), ...evalResult.itemMetadata };
                  try {
                    clearCustomItemMetadata();
                    hydrateCustomItemMetadata(session.item_metadata);
                  } catch {}
                }
                if (evalResult.diffs.length > 0) {
                  this.notifyVariableChanges(evalResult.diffs);
                }
              }
            }
          }
          } catch (err) {
            appLogger.warn('chat', `Variable Agent turn evaluation error: ${shortErr(err)}`);
          }
        }

      live().variables_state_snapshot = { ...(session?.variables_state || {}) };
      live().error = null;
      const emoResolved = await this.resolveEmotion(clean);
      const finalText = emoResolved.clean;
      const emotionToSet = emoResolved.emotion;

      if (emotionToSet) {
        live().emotion = emotionToSet;
        void broadcastWebBridgeEvent('emotion_changed', {
          character: char.name,
          message_id: live().id,
          emotion: emotionToSet,
        });
      }
      writeText(finalText);
      const curLive = live();
      thought = mergeFinalThought(curLive.thought, thought);
      curLive.thought = thought;
      if (opts.variantId !== undefined && Array.isArray(curLive.variants)) {
        const vi = (curLive.variants as any[]).findIndex(
          (v) => typeof v !== 'string' && v?.variant_id === opts.variantId,
        );
        if (vi >= 0) (curLive.variants[vi] as any).thought = thought;
      } else if (curLive.variants && curLive.variants[0]) {
        const v0 = curLive.variants[0];
        if (typeof v0 !== 'string') {
          v0.thought = thought;
        }
      }
      curLive.current_variant_id = opts.variantId ?? 'default';
      this.normalizeVariants(curLive);
      if (turnToolUses.length > 0) live().toolUses = turnToolUses;
      try {
        const now = Date.now();
        if (!Number.isFinite(live().timestamp) || live().timestamp > now) {
          live().timestamp = now;
        } else if (live().timestamp <= now) {
          let maxPrev = 0;
          for (const m of this.messages) {
            if (m.id !== live().id && Number.isFinite(m.timestamp) && m.timestamp > maxPrev) {
              maxPrev = m.timestamp;
            }
          }
          live().timestamp = Math.max(now, maxPrev + 1);
        }
      } catch {}
      if (opts.persistAppend && sameOrigin()) {
        let persisted = false;
        try {
          await this.userAppendQueue.catch(() => {});
          persisted = await this.persistCharacterTurn(live(), snapForPersist, live().toolUses, { charName: originChar, chatId: originChat });
        } catch (e) {
          appLogger.warn('chat', `append character message failed: ${shortErr(e)}`);
          persisted = false;
        }
        if (!persisted && sameOrigin() && isTauri()) {
          live().error = i18n.t.chat.persistFailText;
          sow_toast(i18n.t.chat.persistFailText, i18n.t.chat.persistFailTitle, 'warning', 5000);
        }
      }
      if (emotionToSet && sameOrigin()) {
        try {
          const sh: any = charactersStore.activeShard;
          const ch = sh?.chats?.[sh.current_chat || 'default'];
          if (ch) {
            ch.current_emotion = emotionToSet;
            await charactersStore.saveActiveShard();
          }
        } catch (e) {
          appLogger.warn('chat', `current_emotion persist failed: ${shortErr(e)}`);
        }
      }
      live().isStreaming = false;
      if (liveTts) {
        void this.completeLiveTts(live());
      }
      if (this.isCurrentTurn(epoch)) {
        this.isStreaming = false;
        this.stoppingTurn = false;
      }
      void broadcastWebBridgeEvent('message_end', {
        character: char.name,
        id: live().id,
        text: finalText,
        emotion: live().emotion,
        variant_count: live().variants?.length || 1,
        variant_index: live().currentVariantIndex || 0,
      });
      return true;
    } catch (err: any) {
      const msg = String(err?.message || err);
      if (liveTts) {
        try { ttsStore.cancelLiveStream(); } catch {}
      }
      if (msg === 'ABORTED') {
        const cur = live();
        cur.isStreaming = false;


        cur.autoImageSkip = true;
        if (!this.isCurrentTurn(epoch)) return false;
        if (!sameOrigin()) {
          this.isStreaming = false;
          this.stoppingTurn = false;
          return false;
        }
        this.isStreaming = false;
        this.stoppingTurn = false;
        const text = (cur.text || '').trim();
        const thought = (cur.thought || '').trim();
        if (text || thought) {
          const emo = extractEmotionTag(text);
          if (emo.text !== text) cur.text = emo.text;
          if (emo.emotion && !cur.emotion) {
            cur.emotion = emo.emotion;
          }
          this.normalizeVariants(cur);
          if (opts.persistAppend) {
            try {
              await this.userAppendQueue.catch(() => {});
              await this.persistCharacterTurn(cur, snapForPersist, undefined, { charName: originChar, chatId: originChat });
            } catch (e) {
              appLogger.warn('chat', `append partial aborted character message failed: ${shortErr(e)}`);
            }
          } else if (opts.variantId) {
            try {
              await charactersStore.regenerateVariantInActiveShard(cur.id, cur.text || '', cur.emotion, cur.thought);
            } catch (e) {
              appLogger.warn('chat', `persist partial aborted variant failed: ${shortErr(e)}`);
            }
          }
          void broadcastWebBridgeEvent('message_end', {
            character: this.activeCharacter?.name || '',
            id: cur.id,
            text: cur.text || '',
            emotion: cur.emotion,
            variant_count: cur.variants?.length || 1,
            variant_index: cur.currentVariantIndex || 0,
          });
        } else if (opts.persistAppend && opts.removeOnEmptyAbort) {
          this.messages = this.messages.filter((m) => m.id !== cur.id);
        }
        return false;
      }
      this.failTurn(live(), err, activeProvider, epoch);
      return false;
    }
  }


  private async persistCharacterTurn(
    charMessage: ChatMessage,
    variablesStateBefore?: Record<string, any>,
    toolUses?: ShardToolUse[],
    origin?: { charName: string; chatId: string },
  ): Promise<boolean> {
    if (origin) {
      const curChar = this.activeCharacter?.name || '';
      const curChat = (charactersStore.activeShard as any)?.current_chat || 'default';
      if (curChar !== origin.charName || curChat !== origin.chatId) return false;
    }
    try {
      const created = await charactersStore.appendMessageToActiveShard({
        messageId: charMessage.id,
        authorName: charMessage.senderName,
        isUser: false,
        text: charMessage.text || '',
        thought: charMessage.thought || undefined,
        emotion: charMessage.emotion || undefined,
        timestamp: charMessage.timestamp,
        variablesStateBefore,
        variablesStateSnapshot: charMessage.variables_state_snapshot,
        toolUses: toolUses && toolUses.length > 0 ? toolUses : undefined,
        chatId: origin?.chatId,
      });
      if (!created) {
        appLogger.warn('chat', 'append character message returned null (storage failure)');
        return false;
      }
      const seq = Number((created as any)?.sequence_number);
      if (Number.isFinite(seq) && seq > 0) charMessage.sequence_number = seq;
      return true;
    } catch (err) {
      appLogger.warn('chat', `append character message failed: ${shortErr(err)}`);
      return false;
    }
  }

  private summarizeInFlight = false;
  private lastAutoSummaryFailToast = 0;


  private autoSpeakCharacter(charMessage: ChatMessage): void {
    try {
      if ((settingsStore.system as any).ttsAutoSpeak === false) return;
      const shard: any = charactersStore.activeShard;
      const engine: string = shard?.current_text_to_speech || (this.activeCharacter as any)?.current_text_to_speech || 'Nothing';
      if (!engine || engine === 'Nothing') return;
      const sessionForMacros = (shard as any)?.chats?.[(shard as any)?.current_chat || 'default'];
      const text = applyMacros(
        (charMessage.text || '').trim(),
        (this.activeCharacter as any)?.name || charMessage.senderName || '',
        this.activePersona?.name || 'User',
        this.activePersona?.description || '',
        {
          variablesState: sessionForMacros?.variables_state || {},
          sowVariables: (shard as any)?.sow_variables || [],
        },
      );
      if (!text) return;
      const sys: any = (settingsStore as any)?.system;
      const translatorOn = resolveTranslateEngine(sys?.translatorEngine) !== null;
      const targetLang = normalizeTranslateTarget(sys?.translatorTargetLang);
      const voiceOf = { ...(this.activeCharacter as any), ...(shard || {}) };
      void ttsStore.speakMessage(charMessage.senderName, charMessage.id, text, {
        voiceType: shard?.voice_type || (this.activeCharacter as any)?.voice_type,
        mode: sys?.ttsVoicingMode || 'Voice Everything',
        customRegex: sys?.ttsCustomRegex || '',
        langHint: translatorOn ? (targetLang === 'English' ? 'en-US' : 'ru-RU') : 'ru-RU',
        volume: shard?.tts_volume ?? (this.activeCharacter as any)?.tts_volume ?? 100,
        speak: buildSpeakParams(voiceOf),
      }).then(async (entry) => {
        if (entry) {
          charMessage.tts_audio = [entry];
          ttsStore.cacheText(charMessage.id, text);
          try {
            const { readFileBase64 } = await import('../ipc');
            const b64 = await readFileBase64(entry, 24 * 1024 * 1024);
            void broadcastWebBridgeEvent('audio', {
              data: b64,
              character: this.activeCharacter?.name || charMessage.senderName,
              message_id: charMessage.id,
            });
          } catch {}
        }
      });
    } catch (err) {
      appLogger.warn('chat', `auto-TTS failed: ${shortErr(err)}`);
    }
  }

  private ttsSpeakOptsFor(): {
    voiceType?: string;
    mode: string;
    customRegex: string;
    langHint: string;
    volume: number;
    speak: any;
  } {
    const shard: any = charactersStore.activeShard;
    const sys: any = (settingsStore as any).system;
    const translatorOn = resolveTranslateEngine(sys?.translatorEngine) !== null;
    const targetLang = normalizeTranslateTarget(sys?.translatorTargetLang);
    const voiceOf = { ...(this.activeCharacter as any), ...(shard || {}) };
    return {
      voiceType: shard?.voice_type || (this.activeCharacter as any)?.voice_type,
      mode: sys?.ttsVoicingMode || 'Voice Everything',
      customRegex: sys?.ttsCustomRegex || '',
      langHint: translatorOn ? (targetLang === 'English' ? 'en-US' : 'ru-RU') : 'ru-RU',
      volume: shard?.tts_volume ?? (this.activeCharacter as any)?.tts_volume ?? 100,
      speak: buildSpeakParams(voiceOf),
    };
  }

  private ttsExpandMacros(text: string): string {
    const shard: any = charactersStore.activeShard;
    const sessionForMacros = (shard as any)?.chats?.[(shard as any)?.current_chat || 'default'];
    return applyMacros(
      (text || '').trim(),
      (this.activeCharacter as any)?.name || '',
      this.activePersona?.name || 'User',
      this.activePersona?.description || '',
      {
        variablesState: sessionForMacros?.variables_state || {},
        sowVariables: (shard as any)?.sow_variables || [],
      },
    );
  }

  private startLiveTts(charMessage: ChatMessage): boolean {
    try {
      if ((settingsStore.system as any).ttsAutoSpeak === false) return false;
      const shard: any = charactersStore.activeShard;
      const engine: string = shard?.current_text_to_speech || (this.activeCharacter as any)?.current_text_to_speech || 'Nothing';
      if (!engine || engine === 'Nothing') return false;
      const opts = this.ttsSpeakOptsFor();
      const started = ttsStore.beginLiveStream(
        charMessage.senderName,
        charMessage.id,
        opts,
        (s: string) => this.ttsExpandMacros(s),
      );
      if (started) {
        appLogger.info('chat', `Live TTS armed for message ${charMessage.id}.`);
      }
      return started;
    } catch (err) {
      appLogger.warn('chat', `live TTS start failed: ${shortErr(err)}`);
      return false;
    }
  }

  private async completeLiveTts(charMessage: ChatMessage): Promise<void> {
    try {
      const merged = await ttsStore.finishLiveStream();
      if (merged) {
        charMessage.tts_audio = [merged];
        const charName = (charactersStore.activeShard as any)?.character_name || this.activeCharacter?.name || '';
        if (charName) {
          try {
            await setMessageExtra(charName, charMessage.id, 'tts_audio', [merged]);
          } catch {}
        }
        try {
          const { readFileBase64 } = await import('../ipc');
          const b64 = await readFileBase64(merged, 24 * 1024 * 1024);
          void broadcastWebBridgeEvent('audio', {
            data: b64,
            character: charName || charMessage.senderName,
            message_id: charMessage.id,
          });
        } catch {}
        return;
      }
      if (ttsStore.hasLiveAudio()) {
        const text = this.ttsExpandMacros(charMessage.text || '');
        if (text) ttsStore.cacheText(charMessage.id, text);
        return;
      }
      const text = this.ttsExpandMacros(charMessage.text || '');
      if (text) {
        ttsStore.cacheText(charMessage.id, text);
        this.autoSpeakCharacter(charMessage);
      }
    } catch (err) {
      appLogger.warn('chat', `live TTS finish failed: ${shortErr(err)}`);
    }
  }


  private buildSortedSessionMessages(chatId: string): Array<{ seq: number; isUser: boolean; text: string }> {
    const shard: any = charactersStore.activeShard;
    const session = shard?.chats?.[chatId];
    if (!session?.chat_content) return [];
    return (Object.values(session.chat_content as Record<string, any>) as any[])
      .sort(compareShardMessages)
      .map((m) => ({
        seq: Number(m?.sequence_number) || 0,
        isUser: Boolean(m?.is_user),
        text: String(
          m?.variants?.find((v: any) => v.variant_id === m.current_variant_id)?.text || '',
        ).trim(),
      }))
      .filter((m) => m.text.length > 0);
  }

  private summarySnapshot() {
    const api: any = (settingsStore as any).apiProviders;
    const llm: any = (settingsStore as any).localLlm;
    return {




      activeProvider: this.resolveChatProvider(),
      apiKeys: api?.apiKeys || {},
      baseUrls: api?.baseUrls || {},
      models: api?.models || {},
      useEndpointSamplers: llm?.useEndpointSamplers === true,
      localEndpoint: resolveLocalEndpoint(llm?.serverEndpoint),
      temperature: 0.3,
      topP: 0.9,
      maxTokens: llm?.maxTokens ?? CHAT_DEFAULT_MAX_TOKENS,
      frequencyPenalty: 0.8,
      presencePenalty: 0.3,
      reasoningEffort: 'none' as const,
      stopStrings: '',
      contextSize: this.contextMaxTokens,
    };
  }











  private summaryRequestBudget(summaryText: string): {
    chunkTokens: number;
    outputTokens: number;
    available: boolean;
    reason?: string;
  } {
    const counter = (s: string) => tokenStore.count(s);


    const outputTokens = Math.min(
      CHAT_SUMMARY_MAX_OUTPUT_TOKENS,
      Math.max(this.chatMaxOutputTokens || 0, CHAT_SUMMARY_MIN_OUTPUT_TOKENS),
    );

    const budget = computeSummaryChunkBudget({
      maxContext: this.contextMaxTokens,
      systemTokens: counter(DEFAULT_SUMMARY_SYSTEM_PROMPT) + 64,
      previousSummaryTokens: counter(summaryText || ''),
      outputTokens,
      maxChunkTokens: CHAT_SUMMARY_CHUNK_TOKENS,
      minChunkTokens: CHAT_SUMMARY_MIN_CHUNK_TOKENS,
    });

    return {
      chunkTokens: budget.chunkTokens,
      outputTokens,
      available: budget.available,
      reason: budget.reason,
    };
  }









  private async summarizeDeltaViaLlm(
    mode: 'delta' | 'full' = 'delta',
  ): Promise<{ text: string; coveredUntil: number } | null> {
    const shard: any = charactersStore.activeShard;
    const chatId: string = shard?.current_chat || 'default';
    const session = shard?.chats?.[chatId];
    if (!session) return null;

    const lastCovered = mode === 'full' ? 0 : (Number(session.last_summarized_sequence) || 0);
    const all = this.buildSortedSessionMessages(chatId);
    const delta = all.filter((m) => m.seq > lastCovered);
    if (delta.length === 0) return null;



    try {
      this.summaryAbortController?.abort();
    } catch {}
    const summaryCtrl = new AbortController();
    this.summaryAbortController = summaryCtrl;

    const charName = this.activeCharacter?.name || 'Character';
    const userName = this.activePersona?.name || 'User';
    const customPrompt = (settingsStore as any)?.userData?.prompt_summary;
    const snapshot = this.summarySnapshot();
    const counter = (s: string) => tokenStore.count(s);

    let summary = mode === 'full' ? '' : (session.summary_text || '').trim();
    let coveredUntil = lastCovered;
    let idx = 0;

    const flushPartial = () => {
      if (summary.trim() && coveredUntil > lastCovered) {
        return { text: summary.trim(), coveredUntil };
      }
      return null;
    };

    try {
    while (idx < delta.length) {
      const budget = this.summaryRequestBudget(summary);
      if (!budget.available) {


        const partial = flushPartial();
        if (partial) return partial;



        throw new Error(
          `Summarization needs a bigger context window (${budget.reason || 'unavailable'}). ` +
            `Raise Settings → LLM → context size or compact the chat manually.`,
        );
      }

      const chunk: typeof delta = [];
      let chunkTokens = 0;
      while (idx < delta.length && chunk.length < CHAT_SUMMARY_CHUNK_MESSAGES) {
        const m = delta[idx];
        const t = counter(m.text);
        if (chunk.length > 0 && chunkTokens + t > budget.chunkTokens) break;
        chunk.push(m);
        chunkTokens += t;
        idx++;
      }
      if (chunk.length === 0) break;




      if (counter(summary) > Math.floor(budget.outputTokens * 0.7)) {
        try {
          const target = Math.floor(budget.outputTokens * 0.6);
          const compressMsgs = [
            {
              role: 'system' as const,
              content:
                'You compress roleplay summaries. Keep all six [BRACKETED] sections in order, ' +
                'ultra-dense, no dialogue quotes, no new sections.',
            },
            {
              role: 'user' as const,
              content:
                `Compress the summary below to fit ${target} tokens. Drop filler first, never drop ` +
                `[ANCHORS: KEY FACTS]. Start directly with [ANCHORS: KEY FACTS].\n\n${summary}`,
            },
          ];
          const cc = await sendSummaryDetailed(compressMsgs as any, snapshot as any, summaryCtrl.signal, {
            maxTokens: budget.outputTokens,
            temperature: 0.3,
          });
          if (cc.ok && cc.text?.trim()) {
            const cand = (cc.text || '').replace(/^```[a-z]*\s*|\s*```$/gim, '').trim();
            if (validateSummaryText(cand).ok) {
              summary = trimSummaryToBudget(cand, target, counter);
            } else {
              summary = trimSummaryToBudget(summary, target, counter);
            }
          } else {
            summary = trimSummaryToBudget(summary, target, counter);
          }
        } catch {
          summary = trimSummaryToBudget(summary, Math.floor(budget.outputTokens * 0.7), counter);
        }
      }

      const fresh = chunk.map((m) => ({
        role: (m.isUser ? 'user' : 'assistant') as 'user' | 'assistant',
        content: m.text,
      }));
      const baseMsgs = buildSummaryPromptBlocks(summary, fresh, charName, userName, customPrompt);

      const cleanCandidate = (raw: string): string =>
        (raw || '').replace(/^```[a-z]*\s*|\s*```$/gim, '').trim();

      let call = await sendSummaryDetailed(baseMsgs as any, snapshot as any, summaryCtrl.signal, {
        maxTokens: budget.outputTokens,
        temperature: 0.3,
      });
      if (!call.ok) {


        if (summaryCtrl.signal.aborted) return null;





        if (call.reason === 'length' && (call.text || '').trim()) {
          const partialCandidate = cleanCandidate(call.text);
          const partialCheck = validateSummaryText(partialCandidate, chunk.map((m) => m.text));
          if (partialCheck.ok) {
            summary = trimSummaryToBudget(partialCandidate, budget.outputTokens, counter);
            coveredUntil = chunk[chunk.length - 1].seq;
            continue;
          }
        }
        throw new Error(call.error || `Summary request failed (${call.reason || 'unknown error'})`);
      }
      let candidate = cleanCandidate(call.text);
      let check = validateSummaryText(candidate, chunk.map((m) => m.text));
      if (!check.ok) {
        if (call.reason === 'context') {



          appLogger.warn('chat', 'summarization request hit the context limit — retrying message by message');
          const chunkStart = idx - chunk.length;
          const trimmed = chunk.slice(0, 1);
          const trimmedFresh = trimmed.map((m) => ({
            role: (m.isUser ? 'user' : 'assistant') as 'user' | 'assistant',
            content: m.text,
          }));
          const retryMsgs = buildSummaryPromptBlocks(summary, trimmedFresh, charName, userName, customPrompt);
          const retry = await sendSummaryDetailed(retryMsgs as any, snapshot as any, summaryCtrl.signal, {
            maxTokens: budget.outputTokens,
            temperature: 0.3,
          });
          if (!retry.ok) {
            if (summaryCtrl.signal.aborted) return null;
            throw new Error(retry.error || `Summary request failed (${retry.reason || 'unknown error'})`);
          }
          const retryCandidate = cleanCandidate(retry.text);
          const retryCheck = validateSummaryText(retryCandidate, trimmed.map((m) => m.text));
          if (retryCheck.ok) {
            summary = trimSummaryToBudget(retryCandidate, budget.outputTokens, counter);
            coveredUntil = trimmed[trimmed.length - 1].seq;

            idx = chunkStart + trimmed.length;
            continue;
          }


          throw new Error(
            `The model returned no usable summary (${retryCheck.reason || 'invalid'}). ` +
              `Try a larger context window or a different model.`,
          );
        }

        const retryMsgs = [
          ...baseMsgs,
          {
            role: 'user' as const,
            content:
              `Your previous answer was rejected (${check.reason}). ` +
              `Reply with ONLY the updated summary sections, starting with [ANCHORS: KEY FACTS].`,
          },
        ];
        call = await sendSummaryDetailed(retryMsgs as any, snapshot as any, summaryCtrl.signal, {
          maxTokens: budget.outputTokens,
          temperature: 0.3,
        });
        if (!call.ok) {
          if (summaryCtrl.signal.aborted) return null;
          throw new Error(call.error || `Summary request failed (${call.reason || 'unknown error'})`);
        }
        candidate = cleanCandidate(call.text);
        check = validateSummaryText(candidate, chunk.map((m) => m.text));
      }
      if (!check.ok) {


        throw new Error(
          `The model returned no usable summary (${check.reason || 'invalid'}). ` +
            `Try a different model or adjust the summary prompt.`,
        );
      }

      summary = trimSummaryToBudget(candidate, budget.outputTokens, counter);
      coveredUntil = chunk[chunk.length - 1].seq;
    }
    } catch (err) {

      try {
        if ((summaryCtrl as any)?.signal?.aborted) return null;
      } catch {}
      const partial = flushPartial();
      if (partial) {
        try {
          appLogger.warn('chat', `summarize partial save at seq ${partial.coveredUntil} after chunk error: ${shortErr(err)}`);
        } catch {}
        if (this.summaryAbortController === summaryCtrl) this.summaryAbortController = null;
        return partial;
      }
      throw err;
    }

    if (this.summaryAbortController === summaryCtrl) this.summaryAbortController = null;
    if (!summary.trim() || coveredUntil <= lastCovered) return null;
    return { text: summary.trim(), coveredUntil };
  }







  contextPressure = $derived.by(() => {
    if (this.isUnlimitedContext) return 0;
    const bd = this.currentAssembledPrompt?.breakdown;
    const ctx = this.contextMaxTokens || CHAT_CONTEXT_FALLBACK_TOKENS;
    if (!bd) return 0;
    const fixed =
      bd.system_prompt + bd.character_info + bd.persona + bd.summary +
      bd.author_global + bd.state + bd.memory + bd.lore_active + bd.images;
    return (fixed + bd.reserve) / ctx;
  });

  async maybeAutoSummarize(force = false): Promise<void> {
    if (this.summarizeInFlight) return;
    const isEnabled = (settingsStore as any)?.modules?.enableSummary ?? true;
    if (!force && !isEnabled) return;
    const shard: any = charactersStore.activeShard;
    if (!shard?.chats) return;
    const chatId: string = shard.current_chat || 'default';
    const session = shard.chats[chatId];
    if (!session?.chat_content) return;

    const all = this.buildSortedSessionMessages(chatId);
    const lastCovered = Number(session.last_summarized_sequence) || 0;
    const sinceLast = all.filter((m) => m.seq > lastCovered).length;
    if (sinceLast === 0) return;

    const interval = (settingsStore as any)?.modules?.summaryInterval ?? CHAT_SUMMARY_TURNS;
    const ratio = this.tokenRatio;
    const pressure = this.contextPressure;
    const bd: any = this.currentAssembledPrompt?.breakdown;



    const budgetTruncated = Number(bd?.history_dropped_budget || 0) > 0;


    const MIN_EMERGENCY_NEW = 3;
    const emergencyArmed = sinceLast >= MIN_EMERGENCY_NEW;
    const should =
      force ||
      (isEnabled &&
        (sinceLast >= interval ||
          (emergencyArmed &&
            (ratio >= CHAT_SUMMARY_SOFT_RATIO ||
              pressure >= CHAT_SUMMARY_SOFT_RATIO ||
              ratio >= CHAT_SUMMARY_PRESSURE_RATIO ||
              budgetTruncated))));
    if (!should) return;

    this.summarizeInFlight = true;
    try {
      sow_toast(i18n.t.chat.autoSummaryStartText, i18n.t.chat.autoSummaryStartTitle, 'info', 3000);
    } catch {}
    try {
      const result = await this.summarizeDeltaViaLlm('delta');
      if (result) {
        await charactersStore.summarizeActiveChat(result.text, chatId, result.coveredUntil);
        if (session) session.summary_text = result.text;
        try {
          const covered = Math.max(0, result.coveredUntil - lastCovered);
          sow_toast(
            i18n.t.chat.autoSummaryDoneText.replace('{count}', String(covered)),
            i18n.t.chat.autoSummaryDoneTitle,
            'success',
            3000,
          );
        } catch {}
      }
    } catch (err) {
      appLogger.warn('chat', `auto summarize failed: ${shortErr(err)}`);



      try {
        const now = Date.now();
        if (now - this.lastAutoSummaryFailToast > 5 * 60 * 1000) {
          this.lastAutoSummaryFailToast = now;
          const reason = String((err as Error)?.message || err || '').trim().slice(0, 220);
          sow_toast(
            i18n.t.chat.autoSummaryFailText.replace('{error}', reason || '—'),
            i18n.t.chat.autoSummaryFailTitle,
            'warning',
            6000,
          );
        }
      } catch {}
    } finally {
      this.summarizeInFlight = false;
    }
  }








  async regenerateSummaryViaLlm(mode: 'delta' | 'full' = 'delta'): Promise<string> {
    if (this.summarizeInFlight) return '';
    const shard: any = charactersStore.activeShard;
    const chatId: string = shard?.current_chat || 'default';
    const session = shard?.chats?.[chatId];
    this.summarizeInFlight = true;
    try {
      const result = await this.summarizeDeltaViaLlm(mode);
      if (!result || charactersStore.activeShard !== shard || this.activeChatId !== chatId) return '';
      await charactersStore.summarizeActiveChat(result.text, chatId, result.coveredUntil);
      if (session) session.summary_text = result.text;
      return result.text;
    } finally {
      this.summarizeInFlight = false;
    }
  }


  stopStreaming() {
    if (this.stoppingTurn) return;
    const active = this.isStreaming || this.messages.some((m) => m.isStreaming);
    if (!active && !this.streamAbortController && !this.summaryAbortController) return;
    this.userStopRequested = true;
    this.stoppingTurn = active;
    if (this.streamAbortController) {
      try {
        this.streamAbortController.abort();
      } catch {}
      this.streamAbortController = null;
    }
    if (this.summaryAbortController) {
      try {
        this.summaryAbortController.abort();
      } catch {}
      this.summaryAbortController = null;
    }
    this.isStreaming = false;
    const lastMsg = this.messages[this.messages.length - 1];
    if (lastMsg && lastMsg.isStreaming) {
      lastMsg.isStreaming = false;
    }
    try { ttsStore.cancelLiveStream(); } catch {}
  }


  async resolveEmotion(text: string): Promise<{ clean: string; emotion?: string }> {
    const emo = extractEmotionTag(text || '');
    if (emo.emotion) return { clean: emo.text, emotion: emo.emotion };
    try {
      const detected = await detectEmotion(emo.text);
      if (detected && detected !== 'neutral') return { clean: emo.text, emotion: detected };
    } catch (err) {
      appLogger.warn('chat', `Emotion detector error: ${shortErr(err)}`);
    }
    return { clean: emo.text };
  }

  normalizeVariants(msg: ChatMessage): void {
    if (!msg.variants || msg.variants.length === 0) {
      msg.variants = [{ variant_id: msg.current_variant_id || 'default', text: msg.text, thought: msg.thought }];
      msg.currentVariantIndex = 0;
      return;
    }
    let changed = false;
    msg.variants = msg.variants.map((v, i) => {
      if (typeof v === 'string') {
        changed = true;
        return { variant_id: i === 0 ? 'default' : `v${i}`, text: v, thought: i === 0 ? msg.thought : undefined };
      }
      if (i === 0 && !v.thought && msg.thought && (msg.currentVariantIndex === 0 || msg.current_variant_id === v.variant_id)) {
        v.thought = msg.thought;
      }
      return v;
    });
    if (changed && (msg.currentVariantIndex === undefined || msg.currentVariantIndex === null)) {
      const idx = (msg.variants as Array<{ variant_id: string }>).findIndex(
        (v) => v.variant_id === msg.current_variant_id,
      );
      msg.currentVariantIndex = idx >= 0 ? idx : 0;
    }
  }

  async cycleVariant(msgId: string, direction: 'prev' | 'next' | -1 | 1) {
    const msg = this.messages.find(m => m.id === msgId);
    if (!msg || !msg.variants || msg.variants.length <= 1) return;
    this.normalizeVariants(msg);

    const dirNum: -1 | 1 = typeof direction === 'number' ? direction : direction === 'prev' ? -1 : 1;
    const cur = msg.currentVariantIndex || 0;
    const total = msg.variants.length;
    const nextIdx = (cur + dirNum + total) % total;

    msg.currentVariantIndex = nextIdx;
    const targetVariant = msg.variants[nextIdx];
    if (typeof targetVariant === 'string') {
      msg.text = targetVariant;
      msg.current_variant_id = nextIdx === 0 ? 'default' : `v${nextIdx}`;
      msg.thought = undefined;
    } else {
      msg.text = targetVariant.text;
      msg.current_variant_id = targetVariant.variant_id;
      msg.thought = targetVariant.thought || undefined;
    }
    msg.tts_audio = [];
    if (this.activeCharacter?.name) {
      void ttsStore.invalidateMessageAudio(this.activeCharacter.name, msgId);
    }

    if (await charactersStore.switchVariantInActiveShard(msgId, dirNum) !== null) {
      void soulMemoryUpdateAfterResponse();
    }
    void broadcastWebBridgeEvent('message_variant_changed', {
      character: this.activeCharacter?.name || '',
      id: msgId,
      text: msg.text,
      total: msg.variants.length,
      current: nextIdx + 1,
    });

    delete this.translationView[msgId];
    msg.translation = undefined;
    try {
      const emoResolved = await this.resolveEmotion(msg.text);
      const emotionToSet = emoResolved.emotion;
      if (emotionToSet) {
        msg.emotion = emotionToSet;
        const char: any = this.activeCharacter;
        void broadcastWebBridgeEvent('emotion_changed', {
          character: char?.name || '',
          message_id: msgId,
          emotion: emotionToSet,
        });
        const sh: any = charactersStore.activeShard;
        const ch = sh?.chats?.[sh?.current_chat || 'default'];
        if (ch) {
          ch.current_emotion = emotionToSet;
          void charactersStore.saveActiveShard();
        }
      }
    } catch (err) {
      appLogger.warn('chat', `cycleVariant emotion update failed: ${shortErr(err)}`);
    }
  }

  async regenerateMessage(msgId: string, skipConfirm = false) {
    const targetIdx = this.messages.findIndex(m => m.id === msgId);
    if (targetIdx === -1) return;
    const msg = this.messages[targetIdx];
    if (msg.sender === 'user') return;
    if (this.isStreaming) {
      this.toastTurnBusy();
      return;
    }

    let prompt = '';
    let promptUserId: string | undefined;
    let directorNote = '';
    for (let i = targetIdx - 1; i >= 0; i--) {
      const m = this.messages[i];
      if (m.sender === 'user') {
        prompt = (m.text || '').trim();
        promptUserId = m.id;
        directorNote = readDirectorNote(m.directorNote) || '';
        break;
      }
    }
    if (promptUserId === undefined) {
      sow_toast(i18n.t.chat.runtime.noUserMessageRegen, i18n.t.chat.turnBusyTitle, 'warning');
      return;
    }

    const downstreamCount = this.messages.length - 1 - targetIdx;
    let stashedDownstream: ChatMessage[] = [];
    if (downstreamCount > 0) {
      if (!skipConfirm) {
        const confirmed = await dialogStore.confirm(
          i18n.t.chat.runtime.regenConfirmTitle,
          i18n.t.chat.runtime.regenConfirmText.replace('{count}', String(downstreamCount)),
          i18n.t.chat.runtime.regenConfirmAction,
          i18n.t.common.dialogCancel,
          true
        );
        if (!confirmed) return;
      }
      stashedDownstream = this.messages.slice(targetIdx + 1);
      this.messages = this.messages.slice(0, targetIdx + 1);
    }

    let varsBeforeRegen: Record<string, any> | null = null;
    if (charactersStore.activeShard?.chats) {
      const activeChatId = charactersStore.activeShard.current_chat || 'default';
      const chat = charactersStore.activeShard.chats[activeChatId];
      varsBeforeRegen = { ...(chat?.variables_state || {}) };
      const shardMsg = chat?.chat_content?.[msgId];
      const rollback = shardMsg?.variables_state_before || msg.variables_state_before;
      if (rollback && typeof rollback === 'object') {
        chat.variables_state = { ...rollback };
        const charName = charactersStore.activeShard?.character_name || this.activeCharacter?.name || '';
        if (charName) {
          void mutateVariables(charName, activeChatId, rollback, 'set').catch((err) =>
            appLogger.warn('chat', `regenerate variables rollback failed: ${shortErr(err)}`),
          );
        }
      }
    }

    if (!msg.variants) {
      msg.variants = [{ variant_id: msg.current_variant_id || 'default', text: msg.text, thought: msg.thought }];
      msg.currentVariantIndex = 0;
    } else {
      this.normalizeVariants(msg);
      const curV = msg.variants[msg.currentVariantIndex ?? 0];
      if (curV && typeof curV !== 'string' && !curV.thought && msg.thought) {
        curV.thought = msg.thought;
      }
    }

    const regenCount = msg.variants.filter(v => {
      if (typeof v === 'string') return false;
      return v.variant_id && v.variant_id.startsWith('regen_');
    }).length;
    const newVariantId = `regen_${regenCount}`;

    msg.variants.push({ variant_id: newVariantId, text: '', thought: '' });
    msg.currentVariantIndex = msg.variants.length - 1;
    msg.current_variant_id = newVariantId;
    const stashedText = msg.text;
    const stashedThought = msg.thought || '';
    const stashedEmotion = msg.emotion;
    msg.tts_audio = [];
    if (this.activeCharacter?.name) {
      void ttsStore.invalidateMessageAudio(this.activeCharacter.name, msgId);
    }
    msg.text = '';
    msg.thought = '';
    msg.emotion = undefined;
    delete this.translationView[msgId];
    msg.translation = undefined;
    msg.error = null;
    msg.autoImageSkip = false;
    msg.isStreaming = true;
    const regenEpoch = this.beginTurn();
    this.requestScrollToBottom();
    void broadcastWebBridgeEvent('message_start', {
      character: this.activeCharacter?.name || '',
      id: msgId,
      regenerate: true,
    });

    const regenUserFiles = ((this.messages.find((m) => m.id === promptUserId)?.attachments || []) as ShardMessageAttachment[]);
    const ok = await this.streamTurn({
      prompt,
      charMessage: msg,
      directorNote,
      excludeId: msg.id,
      excludeUserId: promptUserId,
      variantId: newVariantId,
      persistAppend: false,
      turnEpoch: regenEpoch,
      storedAttachments: regenUserFiles,
    });
    if (ok && (msg.text || '').trim()) {
      if (stashedDownstream.length > 0) {
        const deleteErrors: string[] = [];
        for (let i = stashedDownstream.length - 1; i >= 0; i--) {
          const toDeleteId = stashedDownstream[i].id;
          try {
            await charactersStore.deleteChatMessage(toDeleteId);
            void broadcastWebBridgeEvent('message_deleted', {
              character: this.activeCharacter?.name || '',
              id: toDeleteId,
            });
          } catch (err) {
            deleteErrors.push(shortErr(err));
          }
        }
        if (deleteErrors.length > 0) {
          appLogger.warn('chat', `regenerate downstream delete partial failure: ${deleteErrors[0]}`);
          sow_toast(i18n.t.chat.regenPartialFail, i18n.t.chat.turnBusyTitle, 'warning', 5000);
        }
      }
      try {
        await charactersStore.regenerateVariantInActiveShard(msgId, msg.text, msg.emotion, msg.thought);
      } catch (err) {
        appLogger.warn('chat', `regenerate variant persist failed: ${shortErr(err)}`);
        sow_toast(i18n.t.chat.persistFailText, i18n.t.chat.persistFailTitle, 'warning', 5000);
      }
      if (!ttsStore.isLiveStreamed(msgId)) this.autoSpeakCharacter(msg);
      void this.maybeAutoSummarize();
      void soulMemoryUpdateAfterResponse();
      void this.maybeAutoTranslateMessage(msgId);
    } else if (!ok && !(msg.text || '').trim()) {
      if (stashedDownstream.length > 0) {
        this.messages = [...this.messages.slice(0, targetIdx + 1), ...stashedDownstream];
      }
      msg.text = stashedText;
      msg.thought = stashedThought;
      msg.emotion = stashedEmotion;
      if (varsBeforeRegen && charactersStore.activeShard?.chats) {
        const activeChatId = charactersStore.activeShard.current_chat || 'default';
        const chat = charactersStore.activeShard.chats[activeChatId];
        if (chat) chat.variables_state = { ...varsBeforeRegen };
      }
      const vs = msg.variants as any[];
      const vi = vs.findIndex((v) => typeof v !== 'string' && v?.variant_id === newVariantId);
      if (vi >= 0) vs.splice(vi, 1);
      msg.currentVariantIndex = Math.max(0, msg.variants.length - 1);
      const cur = msg.variants[msg.currentVariantIndex] as any;
      msg.current_variant_id = typeof cur === 'string' ? 'default' : cur?.variant_id || 'default';
      msg.thought = typeof cur === 'string' ? undefined : (cur?.thought ?? stashedThought);
    }
  }

  async retryMessage(msgId: string) {
    const msg = this.messages.find(m => m.id === msgId);
    if (!msg || msg.sender === 'user') return;
    if (this.isStreaming) {
      this.toastTurnBusy();
      return;
    }
    let prompt = '';
    let promptUserId: string | undefined;
    let directorNote = '';
    const idx = this.messages.findIndex(m => m.id === msgId);
    for (let i = idx - 1; i >= 0; i--) {
      const m = this.messages[i];
      if (m.sender === 'user') {
        prompt = (m.text || '').trim();
        promptUserId = m.id;
        directorNote = readDirectorNote(m.directorNote) || '';
        break;
      }
    }
    if (promptUserId === undefined) {
      sow_toast(i18n.t.chat.runtime.noUserMessageRetry, i18n.t.chat.turnBusyTitle, 'warning');
      return;
    }
    const stashedText = msg.text;
    const stashedThought = msg.thought || '';
    const stashedEmotion = msg.emotion;
    msg.error = null;
    msg.text = '';
    msg.thought = '';
    msg.emotion = undefined;
    delete this.translationView[msgId];
    msg.translation = undefined;
    msg.isStreaming = true;
    const retryEpoch = this.beginTurn();
    this.requestScrollToBottom();
    const retryUserFiles = ((this.messages.find((m) => m.id === promptUserId)?.attachments || []) as ShardMessageAttachment[]);
    const ok = await this.streamTurn({
      prompt,
      charMessage: msg,
      directorNote,
      excludeId: msg.id,
      excludeUserId: promptUserId,
      persistAppend: true,
      turnEpoch: retryEpoch,
      storedAttachments: retryUserFiles,
    });
    if (ok) {
      if (!ttsStore.isLiveStreamed(msg.id)) this.autoSpeakCharacter(msg);
      void this.maybeAutoSummarize();
      void soulMemoryUpdateAfterResponse();
      void this.maybeAutoTranslateMessage(msg.id);
    } else if (!(msg.text || '').trim() && !(msg.thought || '').trim() && !msg.error) {
      msg.text = stashedText;
      msg.thought = stashedThought;
      msg.emotion = stashedEmotion;
    }
  }


  async impersonate(): Promise<string | null> {
    if (this.isStreaming) {
      this.toastTurnBusy();
      return null;
    }
    const char: any = this.activeCharacter;
    if (!char?.id) {
      sow_toast(i18n.t.chat.runtime.selectCharacterFirst, i18n.t.chat.turnBusyTitle, 'info');
      return null;
    }
    const activeProvider = this.resolveChatProvider();
    const userName = this.activePersona?.name || 'User';
    const built = this.assembleTurn(
      `[SYSTEM DIRECTIVE — IMPERSONATION]\nWrite the next message from ${userName}'s perspective: their dialogue and/or actions, staying in character and in the current scene context. Reply with ONLY ${userName}'s message text — no narration for other characters, no surrounding quotes, no <state_update> tag.`,
      '',
      '',
      [],
      undefined,
      undefined,
      true,
    );
    try {
      if (activeProvider === 'Local LLM') {
        let healthy = modelsStore.serverStatus.status === 'running' || await modelsStore.isReachable();
        if (!healthy) {
          if (!modelsStore.isEngineInstalled) {
            sow_toast(
              i18n.t.chat.providerErrors.engineNotInstalled.replace('{provider}', modelsStore.engineKey),
              i18n.t.chat.turnBusyTitle,
              'warning'
            );
            return null;
          }
          const ready = await modelsStore.ensureServerRunning();
          if (!ready) {
            sow_toast(i18n.t.chat.runtime.localServerNotRunning, i18n.t.chat.turnBusyTitle, 'warning');
            return null;
          }
        }
      }
      let collected = '';
      const result = await sendViaActiveProvider(
        built.assembled.messages as any,
        built.snapshot,
        {
          sessionId: `${built.sessionId}-impersonate`,


          signal: AbortSignal.timeout(activeProvider === 'Local LLM' ? 600_000 : 120_000),
          onText: (_delta, full) => {
            collected = stripPartialStateTag(full);
          },
          onThought: () => {},
        },
        {
          overflowRecovery: {
            maxAttempts: 3,
            rebuild: (level: number) =>
              shrinkMessagesForContext(built.assembled.messages as any, level) as any,
          },
          promptTokens: this.promptTokenCount(built.assembled),
        },
      );
      collected = result.text || collected;
      const clean = extractThinkingBlock(stripStateUpdateTags(collected)).cleanText;
      const draft = clean.trim();
      if (!draft) {
        sow_toast(i18n.t.chat.runtime.emptyImpersonationDraft, i18n.t.chat.runtime.impersonationTitle, 'warning');
        return null;
      }
      return draft;
    } catch (err: any) {
      const text = this.providerErrorText(err, activeProvider);
      if (text !== null) sow_toast(text, activeProvider, 'error', 5000);
      return null;
    }
  }

  async editMessage(msgId: string, newText: string) {
    const msg = this.messages.find(m => m.id === msgId);
    if (!msg) return;
    const trimmed = (newText || '').trim();
    if (!trimmed) {
      sow_toast(i18n.t.chat.emptyEditText, i18n.t.chat.emptyEditTitle, 'warning', 2500);
      return;
    }
    msg.text = trimmed;
    msg.tts_audio = [];
    if (this.activeCharacter?.name) {
      void ttsStore.invalidateMessageAudio(this.activeCharacter.name, msgId);
    }
    if (msg.variants && msg.currentVariantIndex !== undefined && msg.variants[msg.currentVariantIndex] !== undefined) {
      const v = msg.variants[msg.currentVariantIndex];
      if (typeof v === 'string') {
        msg.variants[msg.currentVariantIndex] = trimmed;
      } else {
        v.text = trimmed;
      }
    }
    delete this.translationView[msgId];
    msg.translation = undefined;
    if (msg.sender !== 'user') {
      const emoResolved = await this.resolveEmotion(trimmed);
      msg.emotion = emoResolved.emotion;
      if (emoResolved.clean !== trimmed) msg.text = emoResolved.clean;
    }
    try {
      if (await charactersStore.editMessageInActiveShard(msgId, msg.text)) {
        void soulMemoryUpdateAfterResponse();
      }
    } catch (err) {
      appLogger.warn('chat', `edit message persist failed: ${shortErr(err)}`);
      sow_toast(i18n.t.chat.persistFailText, i18n.t.chat.persistFailTitle, 'warning', 5000);
    }
    void broadcastWebBridgeEvent('message_edited', {
      character: this.activeCharacter?.name || '',
      id: msgId,
      text: msg.text,
      emotion: msg.emotion,
    });
  }


  async setMessageDirectorNote(msgId: string, note: string): Promise<boolean> {
    const msg = this.messages.find((m) => m.id === msgId);
    if (!msg || msg.sender !== 'user') return false;
    const clean = (note || '').trim();
    msg.directorNote = clean || undefined;
    try {
      await charactersStore.setMessageDirectorNote(msgId, clean);
      return true;
    } catch (err) {
      appLogger.warn('chat', `director note persist failed: ${shortErr(err)}`);
      sow_toast(i18n.t.chat.persistFailText, i18n.t.chat.persistFailTitle, 'warning', 5000);
      return false;
    }
  }

  async deleteMessage(msgId: string): Promise<number> {
    const targetIdx = this.messages.findIndex((m) => m.id === msgId);
    const targetMsg = targetIdx >= 0 ? this.messages[targetIdx] : null;
    if (!targetMsg) return 0;
    this.abortActiveTurn();

    const toDeleteIds: string[] = [msgId];
    if (targetMsg.sender === 'user') {
      for (let i = targetIdx + 1; i < this.messages.length; i++) {
        const m = this.messages[i];
        if (m.sender === 'user') break;
        toDeleteIds.push(m.id);
      }
    }

    const isTailDelete = targetIdx + toDeleteIds.length >= this.messages.length;
    let rollbackState: Record<string, any> | null = null;
    if (isTailDelete) {
      if (targetMsg?.variables_state_before && typeof targetMsg.variables_state_before === 'object') {
        rollbackState = targetMsg.variables_state_before;
      } else if (targetIdx > 0) {
        for (let i = targetIdx - 1; i >= 0; i--) {
          const prev = this.messages[i];
          if (prev.variables_state_snapshot) {
            rollbackState = prev.variables_state_snapshot;
            break;
          }
        }
      }
    }

    try {
      await charactersStore.deleteChatMessage(msgId);
    } catch (err) {
      appLogger.warn('chat', `delete message failed: ${shortErr(err)}`);
      sow_toast(i18n.t.chat.persistFailText, i18n.t.chat.persistFailTitle, 'warning', 5000);
      return 0;
    }
    for (const id of toDeleteIds.slice(1)) {
      try {
        await charactersStore.deleteChatMessage(id);
      } catch (err) {
        appLogger.warn('chat', `cascade delete failed: ${shortErr(err)}`);
      }
    }
    const gone = new Set(toDeleteIds);
    this.messages = this.messages.filter((m) => !gone.has(m.id));
    const charNameForBroadcast = this.activeCharacter?.name || '';
    for (const id of toDeleteIds) {
      void broadcastWebBridgeEvent('message_deleted', { character: charNameForBroadcast, id });
    }




    try {
      const shardAfter: any = charactersStore.activeShard;
      const chatIdAfter: string = shardAfter?.current_chat || 'default';
      const charAfter: string =
        shardAfter?.character_name || this.activeCharacter?.name || charNameForBroadcast;
      if (charAfter && settingsStore.modules.enableSoulMemory) {
        await memoryStore.loadMemory(charAfter, chatIdAfter);
        void soulMemoryUpdateAfterResponse(charAfter, chatIdAfter);
      }
    } catch (err) {
      appLogger.warn('chat', `memory tracker rewind failed: ${shortErr(err)}`);
    }

    if (rollbackState && charactersStore.activeShard?.chats) {
      const activeChatId = charactersStore.activeShard.current_chat || 'default';
      const chat = charactersStore.activeShard.chats[activeChatId];
      if (chat) {
        const beforeAll = { ...((chat as any).variables_state || {}) };
        chat.variables_state = { ...rollbackState };
        const charName = charactersStore.activeShard?.character_name || this.activeCharacter?.name || '';
        if (charName) {
          void mutateVariables(charName, activeChatId, rollbackState, 'set').catch((err) =>
            appLogger.warn('chat', `delete variables rollback failed: ${shortErr(err)}`),
          );
        }
        this.pushVariableHistory(chat, { msg_id: `delete-${Date.now()}`, before: beforeAll, after: { ...rollbackState }, source: 'manual' });
        void charactersStore.saveActiveShard().catch((err) =>
          appLogger.warn('chat', `delete shard save failed: ${shortErr(err)}`),
        );
      }
    }
    return toDeleteIds.length;
  }

  async branchFromMessage(msgId: string) {
    const idx = this.messages.findIndex(m => m.id === msgId);
    if (idx === -1) return;
    this.abortActiveTurn();
    const targetCharName =
      charactersStore.activeShard?.character_name ||
      charactersStore.activeCharacter?.name ||
      this.activeCharacter?.name;
    const currentChatId = charactersStore.activeShard?.current_chat || 'default';
    if (!targetCharName) return;

    const t = i18n.t.chatview;
    const oldSummary: string = (charactersStore.activeShard?.chats?.[currentChatId]?.summary_text || '').trim();

    const source = charactersStore.activeShard?.chats?.[currentChatId];
    const coverage = Number(source?.last_summarized_sequence) || 0;
    const needsRebuild = idx < this.messages.length - 1 &&
      (!coverage || coverage > Number(this.messages[idx].sequence_number) ||
       coverage >= Number(this.messages[idx + 1].sequence_number));
    let carrySummary = false;
    if (oldSummary) {
      carrySummary = await dialogStore.confirm(
        needsRebuild ? t.newBranchRebuildAction : t.newBranchSummaryTitle || t.newChatSummaryTitle,
        needsRebuild ? t.newBranchRebuild : t.newBranchSummaryText || t.newChatSummaryText,
        needsRebuild ? t.newBranchRebuildAction : t.newChatSummaryYes,
        t.newChatSummaryNo,
      );
    }

    const memChoice = await dialogStore.select(
      t.newBranchMemoryTitle || t.newChatMemoryTitle,
      t.newBranchMemoryText || t.newChatMemoryText,
      [
        { value: 'fresh', label: t.newChatMemoryFresh },
        { value: 'copy', label: t.newChatMemoryCopy },
      ],
      'fresh',
    );
    if (memChoice === null) return;

    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const branchName = `${t.branchNamePrefix || i18n.t.chat.runtime.branchNameDefault} ${timeStr}`;

    await charactersStore.flushWrites();
    if (this.activeChatId !== currentChatId || this.messages[idx]?.id !== msgId ||
        charactersStore.activeShard?.character_name !== targetCharName) return;
    let newChatId = '';
    if (isTauri()) {
      try {
        newChatId = await branchChat(targetCharName, currentChatId, msgId, branchName);
        await charactersStore.reloadActiveShard();

        const shard: any = charactersStore.activeShard;
        const session = shard?.chats?.[newChatId];
        if (!session || shard.current_chat !== newChatId) throw new Error('Branch reload failed');
        if (session) {
          if ((!carrySummary || needsRebuild) && (session.summary_text || session.last_summarized_sequence)) {
            session.summary_text = '';
            session.last_summarized_sequence = 0;
            await charactersStore.saveActiveShard();
          }

          if (session.chat_content) {
            const sorted = Object.values(session.chat_content as Record<string, any>).sort(
              compareShardMessages,
            );
            const rebuilt: ChatMessage[] = [];
            for (const m of sorted) {
              const currentVariant = m.variants?.find((v: any) => v.variant_id === m.current_variant_id) ?? m.variants?.[0];
              const text = currentVariant?.text ?? '';
              const variants = (m.variants || []).map((v: any, vi: number) => ({
                variant_id: v.variant_id,
                text: v.text,
                thought: v.thought ?? (vi === 0 ? m.thought : undefined),
                created_at: v.created_at,
              }));
              const idx = Math.max(0, variants.findIndex((v: any) => v.variant_id === m.current_variant_id));
              const activeThought = variants[idx]?.thought ?? (idx === 0 ? m.thought : undefined);
              rebuilt.push({
                id: m.message_id,
                sender: m.is_user ? 'user' : 'character',
                senderName: m.author_name,
                text,
                thought: activeThought || undefined,
                directorNote: readDirectorNote(m.extra?.director_note ?? m.director_note),
                emotion: m.emotion || undefined,
                translation: (m.extra?.translation ?? m.translation ?? undefined) as ChatMessage['translation'],
                tts_audio: (m.extra?.tts_audio ?? m.tts_audio ?? undefined) as string[] | undefined,
                timestamp: m.timestamp || Date.now(),
                sequence_number: Number(m.sequence_number) || 0,
                variants,
                currentVariantIndex: idx,
                current_variant_id: m.current_variant_id,
                attachments: ((m.extra?.attachments ?? m.attachments ?? []) as ShardMessageAttachment[]),
                toolUses: ((m.extra?.tool_uses ?? m.toolUses ?? []) as ShardToolUse[]),
                variables_state_before: m.variables_state_before,
                variables_state_snapshot: (m.extra?.variables_state_snapshot ?? m.variables_state_snapshot) as ChatMessage['variables_state_snapshot'],
              });
            }
            this.messages = rebuilt;
          }
        }
      } catch (err) {
        sow_toast(t.toasts.branchCreateFail.replace('{error}', shortErr(err)), t.toasts.chatTitle, 'error');
        return;
      }
    }

    if (!newChatId && charactersStore.activeShard && charactersStore.activeShard.chats) {
      const currentChat = charactersStore.activeShard.chats[currentChatId];
      if (currentChat) {
        newChatId = `branch-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const clonedContent: Record<string, any> = {};
        for (let i = 0; i <= idx; i++) {
          const m = this.messages[i];
          if (currentChat.chat_content?.[m.id]) {
            clonedContent[m.id] = JSON.parse(JSON.stringify(currentChat.chat_content[m.id]));
          }
        }
        const forkAnchor = this.messages[idx] as any;
        const forkVars = forkAnchor?.variables_state_snapshot || forkAnchor?.variables_state_before;
        const forkMaxSeq = Math.max(0, ...Object.values(clonedContent).map((m: any) => m.sequence_number || 0));
        const summaryStale = needsRebuild || (currentChat.last_summarized_sequence || 0) > forkMaxSeq;
        charactersStore.activeShard.chats[newChatId] = {
          name: branchName,
          created_at: new Date().toISOString(),
          current_emotion: this.messages.slice(0, idx + 1).reverse().find(m => m.emotion)?.emotion || 'neutral',
          summary_text: carrySummary && !summaryStale ? (currentChat.summary_text || '') : '',
          last_summarized_sequence: carrySummary && !summaryStale ? (currentChat.last_summarized_sequence || 0) : 0,
          chat_history: [],
          chat_content: clonedContent,
          variables_state: { ...(idx === this.messages.length - 1 ? currentChat.variables_state :
            forkAnchor.variables_state_snapshot ?? this.messages[idx + 1]?.variables_state_before ?? forkVars ?? {}) },
          author_notes: currentChat.author_notes,
          item_metadata: { ...((currentChat as any).item_metadata || {}) },
          variable_history: idx === this.messages.length - 1 && Array.isArray((currentChat as any).variable_history) ? [...(currentChat as any).variable_history] : [],
          is_branch: true,
          parent_chat_id: currentChatId,
          fork_message_id: msgId,
        };
        charactersStore.rebuildChatHistory(charactersStore.activeShard.chats[newChatId]);
        charactersStore.activeShard.current_chat = newChatId;
        await charactersStore.saveActiveShard();
        this.messages = this.messages.slice(0, idx + 1);
      }
    }

    if (!newChatId) {
      sow_toast(t.toasts.branchCreateFail.replace('{error}', 'Failed to create branch'), t.toasts.chatTitle, 'error');
      return;
    }

    this.resetLoreRuntimeForChat();
    this.translationView = {};
    this.translatingIds = {};

    if (memChoice === 'copy') {
      try {
        const copiedMem = await copySoulMemory(targetCharName, currentChatId, newChatId);
        if (copiedMem > 0) {
          sow_toast(
            (t.newBranchCarriedMemory || t.newChatCarriedMemory).replace('{count}', String(copiedMem)),
            t.toasts.chatTitle,
            'success',
          );
        } else {
          sow_toast(t.newChatMemoryEmpty, t.toasts.chatTitle, 'info');
        }
      } catch (err) {
        sow_toast(t.newChatMemoryCopyFail.replace('{error}', String(err)), t.toasts.chatTitle, 'warning');
      }
    } else {


      try {
        await resetSoulMemory(targetCharName, newChatId);
        sow_toast(
          (t.newBranchMemoryCleared || t.newChatMemoryCleared),
          t.toasts.chatTitle,
          'success',
        );
      } catch (err) {
        sow_toast(t.newChatMemoryClearFail.replace('{error}', String(err)), t.toasts.chatTitle, 'warning');
      }
    }

    if (this.activeChatId !== newChatId || charactersStore.activeShard?.character_name !== targetCharName) return;
    if (carrySummary && needsRebuild) {
      const rebuilt = await this.regenerateSummaryViaLlm('full').catch(() => '');
      if (!rebuilt) sow_toast(t.newBranchRebuildFailed, t.toasts.chatTitle, 'warning');
    } else if (carrySummary && charactersStore.activeShard?.chats?.[newChatId]?.summary_text) {
      sow_toast(t.newBranchCarriedSummary || t.newChatCarriedSummary, t.toasts.chatTitle, 'info');
    }

    if (this.activeChatId !== newChatId || charactersStore.activeShard?.character_name !== targetCharName) return;
    try {
      memoryStore.lastSentTopicsText = '';
      await memoryStore.loadMemory(targetCharName, newChatId);
    } catch {}

    sow_toast(t.toasts.branchCreated, t.toasts.chatTitle, 'success');
  }

  addDiceRoll(notation: string, dc?: number, label = 'Check') {
    const diceResult: DiceRollResult = evaluateDiceRoll({ notation, label, dc });

    const rollMsg: ChatMessage = {
      id: `dice-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      sender: 'gm',
      senderName: 'Game Master (Soul Stage)',
      text: diceResult.formatted_text || notation,
      dice: diceResult,
      timestamp: Date.now()
    };

    this.messages.push(rollMsg);
  }

  incrementClock(clockId: string) {
    const clock = this.dangerClocks.find(c => c.id === clockId);
    if (clock && clock.current < clock.max) {
      clock.current++;
    }
  }

  decrementClock(clockId: string) {
    const clock = this.dangerClocks.find(c => c.id === clockId);
    if (clock && clock.current > 0) {
      clock.current--;
    }
  }

  toggleQuest(questId: string) {
    const q = this.rpgQuests.find(item => item.id === questId);
    if (q) {
      q.completed = !q.completed;
    }
  }

  async clearHistory(keepFirst: boolean = true) {
    this.abortActiveTurn();
    const shard: any = charactersStore.activeShard;
    const chatId: string = shard?.current_chat || 'default';
    const session = shard?.chats?.[chatId];

    this.resetLoreRuntimeForChat();
    this.translationView = {};
    this.translatingIds = {};
    if (keepFirst && this.messages.length > 0) {
      const firstMsg = this.messages[0];
      this.messages = [firstMsg];

      if (session) {
        let firstEntry: any = null;
        if (session.chat_content && typeof session.chat_content === 'object') {
          if (session.chat_content[firstMsg.id]) {
            firstEntry = session.chat_content[firstMsg.id];
          } else {
            const sorted = (Object.values(session.chat_content) as any[]).sort(
              compareShardMessages
            );
            firstEntry = sorted[0];
          }
        }

        if (firstEntry && firstEntry.message_id) {
          session.chat_content = { [firstEntry.message_id]: firstEntry };
          const text =
            firstEntry.variants?.find((v: any) => v.variant_id === firstEntry.current_variant_id)?.text ??
            firstMsg.text ??
            '';
          const keptVariants = (firstEntry.variants || [{ variant_id: 'default', text, thought: firstEntry.thought }]).map((v: any, vi: number) => (
            typeof v === 'string'
              ? { variant_id: 'default', text: v, thought: vi === 0 ? firstEntry.thought : undefined }
              : { variant_id: v.variant_id, text: v.text, thought: v.thought ?? (vi === 0 ? firstEntry.thought : undefined), created_at: v.created_at }
          ));
          const keptIdx = Math.max(0, keptVariants.findIndex((v: any) => v.variant_id === firstEntry.current_variant_id));
          const keptThought = keptVariants[keptIdx]?.thought ?? (keptIdx === 0 ? firstEntry.thought : undefined);
          this.messages = [{
            ...firstMsg,
            id: firstEntry.message_id,
            text,
            thought: keptThought || undefined,
            variants: keptVariants,
            currentVariantIndex: keptIdx,
            current_variant_id: keptVariants[keptIdx]?.variant_id || 'default',
            emotion: firstEntry.emotion || undefined,
          }];
          session.chat_history = firstEntry.is_user
            ? [{ user: text, character: '' }]
            : [{ user: '', character: text }];
        } else {
          const entryId = firstMsg.id || `msg-0-${Date.now()}`;
          session.chat_content = {
            [entryId]: {
              message_id: entryId,
              is_user: firstMsg.sender === 'user',
              author_name: firstMsg.senderName || '',
              timestamp: firstMsg.timestamp || Date.now(),
              sequence_number: 1,
              current_variant_id: 'default',
              variants: [{ variant_id: 'default', text: firstMsg.text }],
            },
          };
          session.chat_history = firstMsg.sender === 'user'
            ? [{ user: firstMsg.text, character: '' }]
            : [{ user: '', character: firstMsg.text }];
        }
        session.summary_text = '';
        session.last_summarized_sequence = 0;
        session.current_emotion = 'neutral';
        await charactersStore.saveActiveShard();
      }
    } else {
      this.messages = [];
      if (session) {
        session.chat_content = {};
        session.chat_history = [];
        session.summary_text = '';
        session.last_summarized_sequence = 0;
        session.current_emotion = 'neutral';
        await charactersStore.saveActiveShard();
      }
    }



    try {
      const charName: string =
        (shard as any)?.character_name || this.activeCharacter?.name || '';
      if (charName) {
        if (isTauri()) {
          const { commitMemoryUpdate } = await import('../ipc');
          await commitMemoryUpdate(charName, chatId, 0);
        }
      }
    } catch (err) {
      appLogger.warn('chat', `memory tracker reset failed: ${shortErr(err)}`);
    }
  }

  async clearSoulMemoryAndSummary(): Promise<void> {
    const shard: any = charactersStore.activeShard;
    const charName: string = shard?.character_name || this.activeCharacter?.name || '';
    const chatId: string = shard?.current_chat || this.activeChatId || 'default';
    if (!charName) return;
    const session = shard?.chats?.[chatId];
    if (session) {
      session.summary_text = '';
      session.last_summarized_sequence = 0;
      session.current_emotion = 'neutral';
      try {
        await charactersStore.saveActiveShard();
      } catch (err) {
        appLogger.warn('chat', `summary reset save failed: ${shortErr(err)}`);
      }
    }
    memoryStore.lastSentTopicsText = '';
    if (!isTauri()) {
      memoryStore.memoryMd = '';
      memoryStore.userMd = '';
      memoryStore.topics = [];
      return;
    }
    await resetSoulMemory(charName, chatId);
    try {
      memoryStore.charName = charName;
      memoryStore.chatId = chatId;
      await memoryStore.loadMemory(charName, chatId);
    } catch (err) {
      appLogger.warn('chat', `memory reload after reset failed: ${shortErr(err)}`);
    }
  }

  private webBridgeListenerReady = false;

  private lastWebBridgeInput: { character: string; text: string; at: number } | null = null;

  async initWebBridgeListener() {
    if (!isTauri() || this.webBridgeListenerReady) return;
    this.webBridgeListenerReady = true;
    try {
      const { getCurrentWindow } = await import('@tauri-apps/api/window');
      if (getCurrentWindow().label !== 'main') return;
      const { listen } = await import('@tauri-apps/api/event');
      await listen<{ character: string; text: string; chat_id?: string }>('web_bridge:user_input', async (event) => {
        const { character, text, chat_id } = event.payload;
        if (!character || !text) return;
        if (this.isStreaming) {
          this.toastTurnBusy();
          return;
        }
        const now = Date.now();
        const last = this.lastWebBridgeInput;
        if (last && last.character === character && last.text === text && now - last.at < 1500) return;
        this.lastWebBridgeInput = { character, text, at: now };





        try {
          await charactersStore.selectCharacter(character);
        } catch (e) {
          appLogger.warn('chat', `web_bridge user_input shard load failed: ${shortErr(e)}`);
          return;
        }
        await this.openCharacterChat(character);
        if (chat_id) {
          try {
            const shard: any = charactersStore.activeShard;
            const targetCid = shard?.chats?.[chat_id] ? chat_id : shard?.current_chat;
            if (targetCid && this.activeChatId !== targetCid) {
              await this.switchChat(targetCid);
            }
          } catch (e) {
            appLogger.warn('chat', `web_bridge user_input chat switch failed: ${shortErr(e)}`);
          }
        }
        this.sendMessage(text);
      });
      await listen<{ character: string; message_id: string; chat_id?: string }>('web_bridge:regenerate', async (event) => {
        const { character, message_id, chat_id } = event.payload;
        if (!message_id) return;
        if (this.isStreaming) {
          this.toastTurnBusy();
          return;
        }
        if (character) {
          try {
            await charactersStore.selectCharacter(character);
          } catch (e) {
            appLogger.warn('chat', `web_bridge regenerate shard load failed: ${shortErr(e)}`);
            return;
          }
          await this.openCharacterChat(character);
        }
        if (chat_id) {
          try {
            const shard: any = charactersStore.activeShard;
            const targetCid = shard?.chats?.[chat_id] ? chat_id : shard?.current_chat;
            if (targetCid && this.activeChatId !== targetCid) {
              await this.switchChat(targetCid);
            }
          } catch (e) {
            appLogger.warn('chat', `web_bridge regenerate chat switch failed: ${shortErr(e)}`);
          }
        }
        await this.regenerateMessage(message_id, true);
      });
      await listen<{ character?: string; chat_id?: string }>('web_bridge:stop', (event) => {
        const character = event.payload?.character;
        if (character && this.activeCharacter.name !== character) return;
        this.stopStreaming();
      });
      const refreshMemoryAfterWebMutation = async (character: string) => {
        try {
          const shardAfter: any = charactersStore.activeShard;
          const chatIdAfter: string = shardAfter?.current_chat || this.activeChatId || 'default';
          const charAfter: string = shardAfter?.character_name || this.activeCharacter?.name || character;
          if (charAfter && settingsStore.modules.enableSoulMemory) {
            await memoryStore.loadMemory(charAfter, chatIdAfter);
            void soulMemoryUpdateAfterResponse(charAfter, chatIdAfter);
          }
        } catch (e) {
          appLogger.warn('chat', `memory refresh after web mutation failed: ${shortErr(e)}`);
        }
      };
      await listen<{ character: string; id: string }>('web_bridge:message_deleted', async (event) => {
        const { character, id } = event.payload;
        if (character && this.activeCharacter.name !== character) return;
        this.messages = this.messages.filter((m) => m.id !== id);
        try {
          await charactersStore.reloadActiveShard();
        } catch (e) {
          appLogger.warn('chat', `reload after web delete failed: ${shortErr(e)}`);
        }
        await refreshMemoryAfterWebMutation(character);
      });
      await listen<{ character: string; id: string; text: string }>('web_bridge:message_edited', async (event) => {
        const { character, id, text } = event.payload;
        if (character && this.activeCharacter.name !== character) return;
        const msg = this.messages.find((m) => m.id === id);
        if (msg) {
          msg.text = text;
          delete this.translationView[id];
          msg.translation = undefined;
        }
        try {
          await charactersStore.reloadActiveShard();
        } catch (e) {
          appLogger.warn('chat', `reload after web edit failed: ${shortErr(e)}`);
        }
        await refreshMemoryAfterWebMutation(character);
      });
      await listen<{ character: string; id: string; text: string; chat_id?: string; current?: number; total?: number }>(
        'web_bridge:message_variant_changed',
        async (event) => {
          const { character, id, text, current } = event.payload;
          if (character && this.activeCharacter.name !== character) return;
          const msg = this.messages.find((m) => m.id === id);
          if (msg) {
            msg.text = text;
            if (typeof current === 'number' && Array.isArray(msg.variants) && current >= 1 && current <= msg.variants.length) {
              msg.currentVariantIndex = current - 1;
              const variant = msg.variants[current - 1] as any;
              if (variant && typeof variant === 'object' && variant.variant_id) {
                msg.current_variant_id = variant.variant_id;
              }
            }
            delete this.translationView[id];
            msg.translation = undefined;
          }
          try {
            await charactersStore.reloadActiveShard();
          } catch (e) {
            appLogger.warn('chat', `reload after web variant change failed: ${shortErr(e)}`);
          }
          await refreshMemoryAfterWebMutation(character);
        },
      );
      await listen<{ character: string; persona_id: string }>('web_bridge:persona_switch', async (event) => {
        const { character, persona_id } = event.payload;
        if (!persona_id) return;
        if (character && this.activeCharacter.name !== character) {
          try {
            await charactersStore.selectCharacter(character);
          } catch (e) {
            appLogger.warn('chat', `web_bridge persona shard load failed: ${shortErr(e)}`);
            return;
          }
          await this.openCharacterChat(character);
        }
        await this.setPersona(persona_id);
      });
      await listen<{ character: string; chat_id: string; action: string }>('web_bridge:chat_changed', async (event) => {
        const { character } = event.payload;
        if (character && this.activeCharacter.name !== character) return;
        try {
          await charactersStore.reloadActiveShard();
          await this.openCharacterChat(this.activeCharacter.name);
        } catch (e) {
          appLogger.warn('chat', `reload after web chat change failed: ${shortErr(e)}`);
        }
      });
    } catch (e) {
      appLogger.warn('chat', `failed to setup web_bridge listeners: ${shortErr(e)}`);
    }
  }
}

export const chatStore = new ChatStore();
