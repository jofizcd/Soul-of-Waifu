import { migrateVariablesState } from '../utils/variable-utils';
import {
  getCharactersIndex,
  getCharacterShard,
  saveCharacterShard,
  renameCharacter as ipcRenameCharacter,
  deleteCharacter as ipcDeleteCharacter,
  deleteChatMessage as ipcDeleteChatMessage,
  appendChatMessage as ipcAppendChatMessage,
  summarizeChat as ipcSummarizeChat,
  branchChat as ipcBranchChat,
  importCardFile,
  importCardFromUrl as ipcImportCardFromUrl,
  exportPngCard,
  isTauri,
  broadcastWebBridgeEvent,
} from '../ipc';
import { FOLDER_ALL } from '../i18n/chat-folders';
import { convertCardV2ToShard } from '../cards';
import { extractCharacterBooks, importCharacterBooksWithConfirm } from '../card-lorebook';
import { settingsStore } from './settings.svelte';
import { tokenStore } from './tokens.svelte';
import type { CharacterItem } from './chat.svelte';
export type { CharacterItem };
import type { CharacterShard, CharactersIndex, ShardChatSession } from '../types/contracts';
const SHARDS_MIRROR_KEY = 'sow_shards_v3';
interface ShardsMirror {
  index: CharactersIndex;
  shards: Record<string, CharacterShard>;
}
function readMirror(): ShardsMirror {
  const empty: ShardsMirror = { index: { version: 2, character_list: {} }, shards: {} };
  if (typeof localStorage === 'undefined') return empty;
  try {
    const raw = localStorage.getItem(SHARDS_MIRROR_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return empty;
    return {
      index: parsed.index || empty.index,
      shards: parsed.shards || {},
    };
  } catch {
    return empty;
  }
}
function writeMirror(mirror: ShardsMirror): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(SHARDS_MIRROR_KEY, JSON.stringify(mirror));
  } catch (err) {
    console.warn('[CharactersStore] Failed to persist browser mirror:', err);
  }
}
export function getMirrorShard(name: string): CharacterShard | null {
  try {
    if (typeof localStorage === 'undefined' || !name) return null;
    return readMirror().shards[name] || null;
  } catch {
    return null;
  }
}
export function isUsableShardName(name: unknown): name is string {
  if (typeof name !== 'string') return false;
  const t = name.trim();
  if (!t) return false;
  return t.toLowerCase() !== 'no character';
}
export interface CharacterListMeta {
  messages: number;
  tokens: number;
  created_at: string;
  last_opened: string;
}
export class CharacterNameTakenError extends Error {
  suggestedName: string;
  constructor(name: string, suggestedName: string) {
    super(`Character name "${name}" is already taken.`);
    this.name = 'CharacterNameTakenError';
    this.suggestedName = suggestedName;
  }
}


export function compareShardMessages(a: any, b: any): number {
  const seq = (a?.sequence_number || 0) - (b?.sequence_number || 0);
  if (seq !== 0) return seq;
  const ts = (a?.timestamp || 0) - (b?.timestamp || 0);
  if (ts !== 0) return ts;
  return String(a?.message_id || '').localeCompare(String(b?.message_id || ''));
}

function collectMeta(name: string, shard: CharacterShard): CharacterListMeta {
  const content = Object.values((shard.chats?.[shard.current_chat || 'default'] as any)?.chat_content || {});
  let tokens = 0;
  for (const m of content as any[]) {
    const text = m.variants?.find((v: any) => v.variant_id === m.current_variant_id)?.text || '';
    tokens += tokenStore.heuristic(`${m.thought || ''}\n${text}`);
  }
  tokens += tokenStore.heuristic(`${shard.character_description || ''}\n${shard.character_personality || ''}\n${shard.scenario || ''}`);
  const chats = shard.chats || {};
  const firstChat: any = Object.values(chats)[0];
  return {
    messages: content.length,
    tokens,
    created_at: (shard as any).created_at || firstChat?.created_at || '',
    last_opened: (shard as any).last_opened || '',
  };
}


export function splitTaglineAndSnippet(shard: {
  character_title?: string | null;
  character_description?: string | null;
} | null | undefined): { tagline: string; descriptionSnippet: string } {
  const desc = typeof shard?.character_description === 'string' ? shard.character_description : '';
  return {
    tagline: typeof shard?.character_title === 'string' ? shard.character_title : '',
    descriptionSnippet: desc ? desc.slice(0, 100) + '...' : '',
  };
}

class CharactersStore {
  characters = $state<CharacterItem[]>([]);
  activeCharacterId = $state<string>('');
  activeShard = $state<CharacterShard | null>(null);
  isLoading = $state<boolean>(false);
  initialized = $state<boolean>(false);
  loadError = $state<string | null>(null);

  charMeta = $state<Record<string, CharacterListMeta>>({});


  private writeQueue: Promise<void> = Promise.resolve();

  async flushWrites(): Promise<void> {
    await this.writeQueue;
  }

  private enqueueWrite<T>(op: () => Promise<T>): Promise<T> {
    const run = this.writeQueue.then(op);
    this.writeQueue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  activeCharacter = $derived<CharacterItem | undefined>(
    this.characters.find((c) => c.id === this.activeCharacterId) || this.characters[0]
  );

  constructor() {
    if (typeof window !== 'undefined') {
      this.init();
    }
  }

  private shardToItem(name: string, entry: { character_avatar?: string }, shard: CharacterShard | null): CharacterItem {
    return {
      id: name,
      name: name,
      ...splitTaglineAndSnippet(shard),
      avatar: shard?.character_avatar || entry?.character_avatar || '',
      personality: shard?.character_personality || '',
      scenario: shard?.scenario || '',
      firstMessage: shard?.first_message || '',
      folder: FOLDER_ALL,
      provider: shard?.conversation_method || 'Local LLM',
      voice: shard?.current_text_to_speech || 'Nothing',
      tags: ['Desktop', 'Shard'],
      current_text_to_speech: shard?.current_text_to_speech,
      voice_type: shard?.voice_type,
      custom_base_url: shard?.custom_base_url,
      custom_api_key: shard?.custom_api_key,
      custom_model: shard?.custom_model,
      custom_voice: shard?.custom_voice,
      custom_response_format: (shard as any)?.custom_response_format,
      custom_speed: (shard as any)?.custom_speed,
      custom_instructions: (shard as any)?.custom_instructions,
      alltalk_server_url: shard?.alltalk_server_url,
      alltalk_voice: shard?.alltalk_voice,
      alltalk_lang: (shard as any)?.alltalk_lang,
      supertonic_lang: shard?.supertonic_lang,
      supertonic_sid: shard?.supertonic_sid,
      supertonic_speed: shard?.supertonic_speed,
      fish_model: shard?.fish_model, fish_speed: shard?.fish_speed,
      tts_volume: (shard as any)?.tts_volume,
      rvc_enabled: shard?.rvc_enabled,
      rvc_file: shard?.rvc_file,
      rvc_strict: (shard as any)?.rvc_strict,
      rvc_f0up_key: shard?.rvc_f0up_key,
      rvc_index_rate: shard?.rvc_index_rate,
      rvc_protect: shard?.rvc_protect,
      current_sow_system_mode: shard?.current_sow_system_mode,
      expression_images_folder: shard?.expression_images_folder,
      sowlive_model: shard?.sowlive_model,
      vrm_model_file: shard?.vrm_model_file,
      vrm_motion_style: shard?.vrm_motion_style,
    };
  }

  private refreshMeta(name: string, shard: CharacterShard | null): void {
    if (shard) this.charMeta[name] = collectMeta(name, shard);
    else delete this.charMeta[name];
  }


  async touchLastOpened(name: string): Promise<void> {
    const clean = (name || '').trim();
    if (!clean) return;
    const now = new Date().toISOString();
    const cur = this.charMeta[clean];
    if (cur) {
      this.charMeta[clean] = { ...cur, last_opened: now };
    } else {
      this.charMeta[clean] = { messages: 0, tokens: 0, created_at: '', last_opened: now };
    }
    if (this.activeShard && (((this.activeShard as any).character_name || this.activeCharacter?.name) === clean)) {
      (this.activeShard as any).last_opened = now;
      try {
        await this.saveActiveShard();
      } catch {}
      return;
    }
    try {
      if (isTauri()) {
        await this.enqueueWrite(async () => {
          const shard = await getCharacterShard(clean);
          if (shard) {
            (shard as any).last_opened = now;
            await saveCharacterShard(clean, shard);
            this.refreshMeta(clean, shard);
            if (this.activeShard && ((this.activeShard as any).character_name === clean)) {
              (this.activeShard as any).last_opened = now;
            }
          }
        });
      } else {
        const mirror = readMirror();
        const shard = mirror.shards[clean];
        if (shard) {
          (shard as any).last_opened = now;
          mirror.shards[clean] = shard;
          writeMirror(mirror);
          this.refreshMeta(clean, shard);
        }
      }
    } catch {}
  }

  async init(): Promise<void> {
    this.isLoading = true;
    this.initialized = false;
    this.loadError = null;
    try {
      const index = isTauri() ? await getCharactersIndex() : readMirror().index;
      if (index && index.character_list && Object.keys(index.character_list).length > 0) {
        const entries = Object.entries(index.character_list);
        const results = await Promise.all(
          entries.map(async ([name, entry]) => {
            try {
              const shard = isTauri() ? await getCharacterShard(name) : readMirror().shards[name] || null;
              if (shard) {
                this.refreshMeta(name, shard);
                return this.shardToItem(name, entry, shard);
              }
            } catch (err) {
              console.warn(`[CharactersStore] Failed to load shard for ${name}:`, err);
            }
            return null;
          })
        );
        const loaded = results.filter((item): item is CharacterItem => item !== null);

        if (loaded.length > 0) {
          this.characters = loaded;
          if (!this.characters.some((c) => c.id === this.activeCharacterId)) {
            this.activeCharacterId = this.characters[0].id;
          }
          await this.selectCharacter(this.activeCharacterId);
        }
      }
    } catch (err) {
      this.loadError = String((err as any)?.message || err).slice(0, 240);
      console.warn('[CharactersStore] Failed to load characters index from disk:', err);
    } finally {
      this.isLoading = false;
      this.initialized = !this.loadError;
    }
  }

  private selectionEpoch = 0;
  async selectCharacter(idOrName: string): Promise<void> {
    const epoch = ++this.selectionEpoch;
    this.activeCharacterId = idOrName;
    if (isTauri()) {
      try {
        await this.flushWrites();
        const selected = await getCharacterShard(idOrName);
        if (epoch !== this.selectionEpoch || this.activeCharacterId !== idOrName) return;
        this.activeShard = selected;
        this.refreshMeta(idOrName, this.activeShard);
      } catch (err) {
        if (epoch !== this.selectionEpoch || this.activeCharacterId !== idOrName) return;
        console.warn(`[CharactersStore] Could not load shard for ${idOrName}:`, err);
        this.activeShard = null;
      }
    } else {
      const mirror = readMirror();
      this.activeShard = mirror.shards[idOrName] || null;
      if (this.activeShard) this.refreshMeta(idOrName, this.activeShard);
    }
  }


  async characterExists(name: string): Promise<boolean> {
    const clean = (name || '').trim();
    if (!clean) return false;
    const lower = clean.toLowerCase();
    if (this.characters.some((c) => c.name.toLowerCase() === lower || c.id.toLowerCase() === lower)) {
      return true;
    }
    if (isTauri()) {
      try {
        return (await getCharacterShard(clean)) != null;
      } catch {
        return false;
      }
    }
    return readMirror().shards[clean] != null;
  }


  async findFreeName(base: string): Promise<string> {
    const clean = (base || '').trim() || 'New Character';
    if (!(await this.characterExists(clean))) return clean;
    let i = 2;
    for (;;) {
      const candidate = `${clean} ${i++}`;
      if (!(await this.characterExists(candidate))) return candidate;
      if (i > 10000) return `${clean} ${Date.now()}`;
    }
  }

  async saveCharacter(
    shard: CharacterShard,
    charName?: string,
    opts?: { originalName?: string | null; allowOverwrite?: boolean },
  ): Promise<void> {
    const name = charName || (shard as any).character_name || this.activeCharacter?.name || 'New Character';
    const original = (opts?.originalName ?? null)?.trim() || null;
    const hadActiveCharacter =
      isUsableShardName(this.activeCharacterId) ||
      isUsableShardName((this.activeShard as any)?.character_name);


    if (!opts?.allowOverwrite && !(original != null && original === name)) {
      if (await this.characterExists(name)) {
        throw new CharacterNameTakenError(name, await this.findFreeName(name));
      }
    }
    if (isTauri()) {
      await this.enqueueWrite(async () => {
        const active = this.activeCharacterId === name && this.activeShard?.character_name === name
          ? this.activeShard : null;
        const migrate = (chat: any) => migrateVariablesState(shard.sow_variables || [], chat.variables_state || {}).state;
        if (active) {
          shard.current_chat = active.current_chat;
          shard.chats = Object.fromEntries(Object.entries(active.chats || {}).map(([id, chat]) =>
            [id, { ...chat, variables_state: migrate(chat) }]));
        }
        await saveCharacterShard(name, shard);
        if (active) {
          for (const chat of Object.values(active.chats || {})) chat.variables_state = migrate(chat);
          Object.assign(active, shard, { chats: active.chats, current_chat: active.current_chat });
        }
      });
    } else {
      const mirror = readMirror();
      const withName = { ...shard, character_name: name };
      mirror.shards[name] = withName;
      if (this.activeCharacterId === name) this.activeShard = withName;
      mirror.index.character_list[name] = {
        __shard__: `mirror:${name}`,
        character_avatar: (withName as any).character_avatar,
      };
      writeMirror(mirror);
      this.refreshMeta(name, withName);
    }
    this.refreshMeta(name, shard);
    const existingIdx = this.characters.findIndex((c) => c.id === name || c.name === name);
    const newItem = this.shardToItem(
      name,
      { character_avatar: (shard as any).character_avatar },
      shard,
    );
    if (existingIdx >= 0) {
      this.characters[existingIdx] = newItem;
    } else {
      this.characters.push(newItem);
    }
    this.characters = [...this.characters];

    if (!hadActiveCharacter) await this.selectCharacter(name);
    void broadcastWebBridgeEvent('avatar_config_changed', { character: name });
  }








  async renameCharacter(
    oldName: string,
    newName: string,
    shard: CharacterShard,
    opts?: { allowOverwrite?: boolean },
  ): Promise<string> {
    const oldClean = (oldName || '').trim();
    const newClean = (newName || '').trim();
    if (!oldClean || !newClean) throw new Error('Character rename needs both names.');
    if (oldClean === newClean) {
      await this.saveCharacter(shard, newClean, { originalName: oldClean, allowOverwrite: true });
      return newClean;
    }
    if (!opts?.allowOverwrite && (await this.characterExists(newClean))) {
      throw new CharacterNameTakenError(newClean, await this.findFreeName(newClean));
    }
    await this.saveCharacter({ ...shard, character_name: oldClean }, oldClean, { originalName: oldClean });
    const withName = { ...shard, character_name: newClean };
    const wasActive =
      this.activeCharacterId === oldClean ||
      ((this.activeShard as any)?.character_name === oldClean);

    if (isTauri()) {
      await this.enqueueWrite(async () => {
        await ipcRenameCharacter(oldClean, newClean);
        if (this.activeShard?.character_name === oldClean) {
          this.activeShard.character_name = newClean;
          this.activeCharacterId = newClean;
        }
      });
      const reloaded = await getCharacterShard(newClean);
      if (reloaded) {
        Object.assign(withName, reloaded);
      }
    } else {
      const mirror = readMirror();
      const existing = mirror.shards[oldClean] || withName;
      delete mirror.shards[oldClean];
      delete mirror.index.character_list[oldClean];
      mirror.shards[newClean] = { ...existing, character_name: newClean };
      mirror.index.character_list[newClean] = {
        __shard__: `mirror:${newClean}`,
        character_avatar: (withName as any).character_avatar,
      };
      writeMirror(mirror);
    }

    try {
      const { chatStore } = await import('./chat.svelte');
      chatStore.renameCharacter(oldClean, newClean);
    } catch {}

    try {
      const { stageStore } = await import('./stage.svelte');
      await stageStore.renameCharacterEverywhere(oldClean, newClean);
    } catch {}

    this.refreshMeta(oldClean, null);
    this.refreshMeta(newClean, withName);

    const oldIdx = this.characters.findIndex((c) => c.id === oldClean || c.name === oldClean);
    const newItem = this.shardToItem(
      newClean,
      { character_avatar: (withName as any).character_avatar },
      withName,
    );
    if (oldIdx >= 0) {
      this.characters[oldIdx] = newItem;
    } else {
      this.characters.push(newItem);
    }
    this.characters = [...this.characters];

    if (wasActive) await this.selectCharacter(newClean);
    return newClean;
  }

  async deleteCharacter(charName: string): Promise<void> {
    if (isTauri()) {
      await ipcDeleteCharacter(charName);
    } else {
      const mirror = readMirror();
      delete mirror.shards[charName];
      delete mirror.index.character_list[charName];
      writeMirror(mirror);
      this.refreshMeta(charName, null);
    }
    this.characters = this.characters.filter((c) => c.id !== charName && c.name !== charName);
    if (this.activeCharacterId === charName) {
      if (this.characters.length > 0) {
        await this.selectCharacter(this.characters[0].id);
      } else {
        this.activeCharacterId = '';
        this.activeShard = null;
        try { const { chatStore } = await import('./chat.svelte'); chatStore.clearActiveChat(); } catch {}
      }
    }

    try {
      const { companionStore } = await import('./companion.svelte');
      void companionStore.handleCharacterDeleted(charName);
    } catch {}
    try {
      const { callingStore } = await import('./calling.svelte');
      callingStore.handleCharacterDeleted(charName);
    } catch {}

    try {
      const { stageStore } = await import('./stage.svelte');
      stageStore.pruneDeletedCharacterEverywhere(charName);
    } catch {}
  }


  async duplicateCharacter(charName: string): Promise<string | null> {
    const base = (charName || '').trim();
    if (!base) return null;
    const loadShard = async (n: string): Promise<CharacterShard | null> => {
      if (isTauri()) {
        try {
          return await getCharacterShard(n);
        } catch {
          return null;
        }
      }
      return readMirror().shards[n] || null;
    };
    const shard = await loadShard(base);
    if (!shard) return null;
    let copyName = `${base} (Copy)`;
    let i = 2;
    while (await loadShard(copyName)) copyName = `${base} (Copy ${i++})`;
    const clone = JSON.parse(JSON.stringify(shard)) as CharacterShard;
    (clone as any).character_name = copyName;
    await this.saveCharacter(clone, copyName, { originalName: copyName });
    return copyName;
  }


  async setConversationMethod(charName: string, method: string): Promise<void> {
    const clean = (method || '').trim() || 'Local LLM';
    if (isTauri()) {
      const shard = await getCharacterShard(charName);
      if (!shard) throw new Error(`Character "${charName}" not found.`);
      (shard as any).conversation_method = clean;
      await saveCharacterShard(charName, shard);
      this.refreshMeta(charName, shard);
      if (this.activeShard && (this.activeShard as any).character_name === charName) {
        (this.activeShard as any).conversation_method = clean;
      }
    } else {
      const mirror = readMirror();
      const shard = mirror.shards[charName];
      if (!shard) throw new Error(`Character "${charName}" not found.`);
      (shard as any).conversation_method = clean;
      writeMirror(mirror);
      this.refreshMeta(charName, shard);
    }
    const item = this.characters.find((c) => c.id === charName || c.name === charName);
    if (item) item.provider = clean;
  }

  async deleteMessage(messageId: string, chatId?: string, charName?: string): Promise<boolean> {
    return this.deleteChatMessage(messageId, chatId, charName);
  }


  private resolveShardName(explicit?: string | null): string | null {
    try {
      const cand =
        explicit ||
        this.activeShard?.character_name ||
        this.activeCharacter?.name ||
        this.activeCharacterId;
      return isUsableShardName(cand) ? cand.trim() : null;
    } catch {
      return null;
    }
  }

  async appendMessageToActiveShard(opts: {
    messageId: string;
    authorName: string;
    isUser: boolean;
    text: string;
    thought?: string;
    emotion?: string;
    timestamp?: number;
    variablesStateBefore?: Record<string, any>;
    variablesStateSnapshot?: Record<string, any>;
    attachments?: import('../types/contracts').ShardMessageAttachment[];
    toolUses?: import('../types/contracts').ShardToolUse[];
    extra?: Record<string, any>;
    variants?: any[];
    chatId?: string;
    charName?: string;
  }): Promise<import('../types/contracts').ShardChatMessage | null> {
    return this.enqueueWrite(async () => {
      const targetCharName = this.resolveShardName(opts.charName);


      if (!targetCharName) return null;
      const activeShardName = (this.activeShard as any)?.character_name || this.activeCharacter?.name || '';
      const activeShardMatches = !activeShardName || activeShardName === targetCharName;
      const activeChatId =
        opts.chatId || (activeShardMatches ? this.activeShard?.current_chat : null) || 'default';

      if (!isTauri() || !targetCharName) {
        if (activeShardMatches && this.activeShard?.chats?.[activeChatId]) {
          const chat: any = this.activeShard.chats[activeChatId];
          const maxSeq = Math.max(
            0,
            ...Object.values(chat.chat_content || {}).map((m: any) => m.sequence_number || 0),
          );
          const created: any = {
            message_id: opts.messageId,
            sequence_number: maxSeq + 1,
            author_name: opts.authorName,
            is_user: opts.isUser,
            current_variant_id: 'default',
            variants: opts.variants && opts.variants.length > 0 ? opts.variants : [{ variant_id: 'default', text: opts.text, thought: opts.thought }],
            thought: opts.thought,
            emotion: opts.emotion,
            timestamp: opts.timestamp ?? Date.now(),
            variables_state_before: opts.variablesStateBefore,
            variables_state_snapshot: opts.variablesStateSnapshot,
            attachments: opts.attachments && opts.attachments.length > 0 ? opts.attachments : undefined,
            toolUses: opts.toolUses && opts.toolUses.length > 0 ? opts.toolUses : undefined,
            extra: {
              ...(opts.attachments && opts.attachments.length > 0 ? { attachments: opts.attachments } : {}),
              ...(opts.toolUses && opts.toolUses.length > 0 ? { tool_uses: opts.toolUses } : {}),
              ...(opts.extra || {}),
            },
          };
          chat.chat_content[opts.messageId] = created;
          this.rebuildChatHistory(chat);
          if (!isTauri() && targetCharName && this.activeShard) {
            const mirror = readMirror();
            mirror.shards[targetCharName] = this.activeShard;
            writeMirror(mirror);
            this.refreshMeta(targetCharName, this.activeShard);
          }
          return created;
        }
        return null;
      }

      try {
        const created = await ipcAppendChatMessage({
          charName: targetCharName,
          chatId: activeChatId,
          authorName: opts.authorName,
          isUser: opts.isUser,
          text: opts.text,
          messageId: opts.messageId,
          thought: opts.thought,
          emotion: opts.emotion,
          timestamp: opts.timestamp ?? Date.now(),
          variablesStateBefore: opts.variablesStateBefore,
          extra: {
            ...(opts.variablesStateSnapshot ? { variables_state_snapshot: opts.variablesStateSnapshot } : {}),
            ...(opts.attachments && opts.attachments.length > 0 ? { attachments: opts.attachments } : {}),
            ...(opts.toolUses && opts.toolUses.length > 0 ? { tool_uses: opts.toolUses } : {}),
            ...(opts.extra || {}),
          },
        });
        if (created && activeShardMatches && this.activeShard?.chats?.[activeChatId]) {
          const chat: any = this.activeShard.chats[activeChatId];
          if (opts.attachments && opts.attachments.length > 0) {
            (created as any).attachments = opts.attachments;
          }
          if (opts.toolUses && opts.toolUses.length > 0) {
            (created as any).toolUses = opts.toolUses;
          }
          if (opts.variants && opts.variants.length > 0) {
            created.variants = opts.variants;
          } else if (opts.variants && opts.variants.length > 0) {
            created.variants = opts.variants;
          } else if (!created.variants || created.variants.length === 0) {
            created.variants = [{ variant_id: 'default', text: opts.text, thought: opts.thought }];
          } else if (created.variants[0] && !created.variants[0].thought && opts.thought) {
            created.variants[0].thought = opts.thought;
          }
          chat.chat_content[created.message_id] = created as any;
          this.rebuildChatHistory(chat);
        }
        if (created && opts.extra?.source === 'companion') {
          try {
            const { emitTo } = await import('@tauri-apps/api/event');
            await emitTo('main', 'companion-message-saved', { charName: targetCharName, chatId: activeChatId, message: created });
          } catch (error) {
            console.warn('[CharactersStore] Companion chat sync failed', error);
          }
        }
        return created;
      } catch (err) {
        console.warn('[CharactersStore] Failed to append chat message via IPC:', err);
        return null;
      }
    });
  }

  async deleteChatMessage(messageId: string, chatId?: string, charName?: string): Promise<boolean> {
    const targetCharName = this.resolveShardName(charName);

    let rolledBack = false;

    if (this.activeShard && this.activeShard.chats) {
      const activeChatId = chatId || this.activeShard.current_chat || 'default';
      const chat = this.activeShard.chats[activeChatId];
      if (chat && chat.chat_content && chat.chat_content[messageId]) {
        const removed = chat.chat_content[messageId];
        const isTail = !Object.values(chat.chat_content).some(
          (m: any) => (m?.sequence_number || 0) > (removed?.sequence_number || 0)
        );
        if (
          isTail &&
          removed.variables_state_before &&
          typeof removed.variables_state_before === 'object' &&
          Object.keys(removed.variables_state_before).length > 0
        ) {
          chat.variables_state = { ...removed.variables_state_before };
          rolledBack = true;
        }
        delete chat.chat_content[messageId];
        this.invalidateSummaryForMessage(chat, removed.sequence_number);

        this.rebuildChatHistory(chat);
        this.rewindSummaryCoverage(chat);
      }
    }

    if (isTauri() && targetCharName) {
      try {
        const backendRolledBack = await ipcDeleteChatMessage(targetCharName, messageId, chatId);
        if (backendRolledBack) {
          rolledBack = true;
        }
      } catch (err) {
        console.warn(`[CharactersStore] Failed to delete chat message via IPC:`, err);
      }
    } else if (targetCharName && this.activeShard) {
      const mirror = readMirror();
      mirror.shards[targetCharName] = this.activeShard;
      writeMirror(mirror);
      this.refreshMeta(targetCharName, this.activeShard);
    }

    return rolledBack;
  }

  async importCard(filePath: string): Promise<string> {

    const parsedPkg = await importCardFile(filePath);
    const charName = parsedPkg.data?.name || parsedPkg.name || 'Imported Character';
    const avatar =
      parsedPkg.avatar_data_url ||
      parsedPkg.character_avatar ||
      parsedPkg.data?.character_avatar ||
      '';
    return await this.importParsedCard(parsedPkg, avatar, charName);
  }


  async importParsedCard(parsedPkg: any, avatar: string, explicitName?: string): Promise<string> {
    const data = parsedPkg?.data || parsedPkg || {};

    const charName = await this.findFreeName(explicitName || data.name || 'Imported Character');
    const shard = convertCardV2ToShard(parsedPkg, avatar);
    if (!String(data.system_prompt || '').trim()) {
      shard.selected_system_prompt_preset = 'By default';
    }
    (shard as any).character_name = charName;
    const books = extractCharacterBooks(parsedPkg, charName);
    if (books.length > 0) {
      const imported = await importCharacterBooksWithConfirm(books);
      if (imported.length > 0) {
        const current = Array.isArray((shard as any).selected_lorebooks)
          ? (shard as any).selected_lorebooks
          : [];
        (shard as any).selected_lorebooks = [...new Set([...current, ...imported])];
      }
    }
    await this.saveCharacter(shard, charName);
    return charName;
  }


  async importCardFromUrl(url: string): Promise<string> {
    const parsedPkg = await ipcImportCardFromUrl(url);
    const charName = parsedPkg.data?.name || parsedPkg.name || 'Imported Character';
    const avatar =
      parsedPkg.avatar_data_url ||
      parsedPkg.character_avatar ||
      parsedPkg.data?.character_avatar ||
      parsedPkg.data?.avatar ||
      '';
    return await this.importParsedCard(parsedPkg, avatar, charName);
  }

  async exportCard(charName: string, targetPath: string): Promise<string> {
    return await exportPngCard(charName, targetPath);
  }

  async saveActiveShard(options?: { throwOnError?: boolean }): Promise<void> {
    const active = this.activeShard;
    if (!active) return;
    const targetCharName = this.resolveShardName();
    return this.enqueueWrite(async () => {
      if (isTauri() && targetCharName) {
        try {
          if (active.character_name && active.character_name !== targetCharName) return;
          await saveCharacterShard(targetCharName, active);
          this.refreshMeta(targetCharName, active);
        } catch (err) {
          if (options?.throwOnError) throw err;
          console.warn(`[CharactersStore] Failed to save active shard:`, err);
        }
      } else if (targetCharName && active) {
        const mirror = readMirror();
        mirror.shards[targetCharName] = active;
        if (!mirror.index.character_list[targetCharName]) {
          mirror.index.character_list[targetCharName] = { __shard__: `mirror:${targetCharName}` };
        }
        writeMirror(mirror);
        this.refreshMeta(targetCharName, active);
      }
    });
  }

  async reloadActiveShard(targetName?: string): Promise<CharacterShard | null> {
    try {
      await this.writeQueue;
    } catch {}
    const targetCharName = this.resolveShardName(targetName);
    if (!targetCharName) return null;
    if (targetName && isUsableShardName(targetName) && targetName !== this.activeCharacterId) {
      this.activeCharacterId = targetName;
    }
    if (isTauri()) {
      try {
        this.activeShard = await getCharacterShard(targetCharName);
        this.refreshMeta(targetCharName, this.activeShard);
      } catch (err) {
        console.warn('[CharactersStore] Failed to reload active shard:', err);
      }
    } else {
      const mirror = readMirror();
      this.activeShard = mirror.shards[targetCharName] || null;
      if (this.activeShard) this.refreshMeta(targetCharName, this.activeShard);
    }
    return this.activeShard;
  }

  async summarizeActiveChat(overwrite?: string, chatId?: string, coveredUntil?: number): Promise<string> {
    const targetCharName = this.resolveShardName();
    const activeChatId = chatId || this.activeShard?.current_chat || 'default';

    const maxSeqOf = (chat: any): number =>
      chat?.chat_content
        ? Math.max(0, ...Object.values(chat.chat_content).map((m: any) => m.sequence_number || 0))
        : 0;


    const applyLocally = (): string => {
      const chat: any = this.activeShard?.chats?.[activeChatId];
      if (!chat || overwrite === undefined) return chat?.summary_text || '';
      const trimmed = overwrite.trim();
      if (!trimmed) {
        chat.summary_text = '';
        chat.last_summarized_sequence = 0;
      } else {
        chat.summary_text = trimmed;
        const maxSeq = maxSeqOf(chat);
        chat.last_summarized_sequence = Math.min(coveredUntil ?? maxSeq, maxSeq);
      }
      return chat.summary_text || '';
    };

    if (!isTauri() || !targetCharName) {
      const result = applyLocally();
      if (targetCharName && this.activeShard) {
        const mirror = readMirror();
        mirror.shards[targetCharName] = this.activeShard;
        writeMirror(mirror);
      }
      return result;
    }

    const target = this.activeShard?.chats?.[activeChatId];
    return this.enqueueWrite(async () => {
      if (!target || this.activeShard?.chats?.[activeChatId] !== target) throw new Error('Chat changed');
      const summary = await ipcSummarizeChat(targetCharName, activeChatId, overwrite, coveredUntil);
      if (!summary?.trim() && overwrite?.trim() !== '') throw new Error('Empty summary');
      if (this.activeShard?.chats?.[activeChatId] === target) {
        applyLocally();
        target.summary_text = summary;
        this.refreshMeta(targetCharName, this.activeShard);
      }
      return summary;
    });
  }

  async switchVariantInActiveShard(messageId: string, direction: -1 | 1): Promise<string | null> {
    if (!this.activeShard || !this.activeShard.chats) return null;
    const activeChatId = this.activeShard.current_chat || 'default';
    const chat = this.activeShard.chats[activeChatId];
    if (!chat || !chat.chat_content) return null;

    const targetMsg = chat.chat_content[messageId];
    if (!targetMsg || !targetMsg.variants || targetMsg.variants.length <= 1) return null;

    if (targetMsg.variants.length > 0 && !targetMsg.variants[0].thought && targetMsg.thought) {
      targetMsg.variants[0].thought = targetMsg.thought;
    }

    const curIdx = targetMsg.variants.findIndex((v) => v.variant_id === targetMsg.current_variant_id);
    const validCurIdx = curIdx >= 0 ? curIdx : 0;
    const total = targetMsg.variants.length;
    const newIdx = (validCurIdx + direction + total) % total;

    targetMsg.current_variant_id = targetMsg.variants[newIdx].variant_id;
    targetMsg.thought = targetMsg.variants[newIdx].thought;
    this.invalidateSummaryForMessage(chat, targetMsg.sequence_number);

    this.rebuildChatHistory(chat);
    await this.saveActiveShard();

    return targetMsg.variants[newIdx].text;
  }

  async editMessageInActiveShard(messageId: string, newText: string, newEmotion?: string): Promise<boolean> {
    if (!this.activeShard || !this.activeShard.chats) return false;
    const activeChatId = this.activeShard.current_chat || 'default';
    const chat = this.activeShard.chats[activeChatId];
    if (!chat || !chat.chat_content) return false;

    const targetMsg = chat.chat_content[messageId];
    if (!targetMsg) return false;

    if (!targetMsg.variants || targetMsg.variants.length === 0) {
      targetMsg.variants = [{ variant_id: targetMsg.current_variant_id || 'default', text: newText, thought: targetMsg.thought }];
      targetMsg.current_variant_id = targetMsg.variants[0].variant_id;
    } else {
      let activeVariant = targetMsg.variants.find((v) => v.variant_id === targetMsg.current_variant_id);
      if (!activeVariant) {
        activeVariant = targetMsg.variants[0];
        targetMsg.current_variant_id = activeVariant.variant_id;
      }
      activeVariant.text = newText;
    }
    if (newEmotion) {
      targetMsg.emotion = newEmotion;
      chat.current_emotion = newEmotion;
    }

    this.invalidateSummaryForMessage(chat, targetMsg.sequence_number);
    this.rebuildChatHistory(chat);
    await this.saveActiveShard();
    return true;
  }


  async setMessageDirectorNote(messageId: string, note: string): Promise<boolean> {
    if (!this.activeShard?.chats) return false;
    const activeChatId = this.activeShard.current_chat || 'default';
    const chat = this.activeShard.chats[activeChatId];
    const targetMsg: any = chat?.chat_content?.[messageId];
    if (!targetMsg) return false;

    const clean = (note || '').trim();
    const extra = { ...(targetMsg.extra || {}) };
    if (clean) {
      extra.director_note = clean;
    } else {
      delete extra.director_note;
    }
    if (Object.keys(extra).length > 0) {
      targetMsg.extra = extra;
    } else {
      delete targetMsg.extra;
    }
    await this.saveActiveShard();
    return true;
  }

  async attachGeneratedImage(
    messageId: string,
    relativePath: string,
    promptSent?: string,
  ): Promise<boolean> {
    if (!this.activeShard?.chats) return false;
    const activeChatId = this.activeShard.current_chat || 'default';
    const chat = this.activeShard.chats[activeChatId];
    const targetMsg = chat?.chat_content?.[messageId];
    if (!targetMsg) return false;

    targetMsg.image = relativePath;
    if (promptSent) targetMsg.image_prompt = promptSent;
    delete targetMsg.image_status;
    delete targetMsg.image_error;

    this.rebuildChatHistory(chat);
    await this.saveActiveShard();
    return true;
  }


  async attachImageError(messageId: string, reason: string): Promise<boolean> {
    if (!this.activeShard?.chats) return false;
    const activeChatId = this.activeShard.current_chat || 'default';
    const chat = this.activeShard.chats[activeChatId];
    const targetMsg = chat?.chat_content?.[messageId];
    if (!targetMsg) return false;

    targetMsg.image_status = 'failed';
    targetMsg.image_error = reason;
    this.rebuildChatHistory(chat);
    await this.saveActiveShard();
    return true;
  }


  async setMessageAttachments(
    messageId: string,
    list: import('../types/contracts').ShardMessageAttachment[],
  ): Promise<boolean> {
    if (!this.activeShard?.chats) return false;
    const activeChatId = this.activeShard.current_chat || 'default';
    const chat = this.activeShard.chats[activeChatId];
    const targetMsg = chat?.chat_content?.[messageId] as any;
    if (!targetMsg) return false;
    targetMsg.attachments = list;
    targetMsg.extra = { ...(targetMsg.extra || {}), attachments: list };
    this.rebuildChatHistory(chat);
    await this.saveActiveShard();
    return true;
  }

  async regenerateVariantInActiveShard(
    messageId: string,
    newText: string,
    newEmotion?: string,
    newThought?: string,
  ): Promise<string | null> {
    if (!this.activeShard || !this.activeShard.chats) return null;
    const activeChatId = this.activeShard.current_chat || 'default';
    const chat = this.activeShard.chats[activeChatId];
    if (!chat || !chat.chat_content) return null;

    const targetMsg = chat.chat_content[messageId];
    if (!targetMsg) return null;

    if (!targetMsg.variants) {
      targetMsg.variants = [];
    }

    if (targetMsg.variants.length > 0 && !targetMsg.variants[0].thought && targetMsg.thought) {
      targetMsg.variants[0].thought = targetMsg.thought;
    }

    const regenCount = targetMsg.variants.filter((v) => v.variant_id && v.variant_id.startsWith('regen_')).length;
    const newVariantId = `regen_${regenCount}`;

    targetMsg.variants.push({
      variant_id: newVariantId,
      text: newText,
      thought: newThought,
      created_at: new Date().toISOString(),
    });
    targetMsg.current_variant_id = newVariantId;
    targetMsg.thought = newThought;
    this.invalidateSummaryForMessage(chat, targetMsg.sequence_number);
    if (newEmotion) {
      targetMsg.emotion = newEmotion;
      chat.current_emotion = newEmotion;
    }

    this.rebuildChatHistory(chat);
    await this.saveActiveShard();
    return newVariantId;
  }

  private invalidateSummaryForMessage(chat: ShardChatSession, sequence: number): void {
    if (chat.last_summarized_sequence > 0 && sequence <= chat.last_summarized_sequence) {
      chat.summary_text = '';
      chat.last_summarized_sequence = 0;
    }
  }

  rebuildChatHistory(chat: any): void {
    if (!chat || !chat.chat_content) return;
    const sorted = Object.values(chat.chat_content).sort(compareShardMessages);
    const newHistory: { user: string; character: string }[] = [];
    let curUser = '';
    for (const m of sorted as any[]) {
      const text =
        m.variants?.find((v: any) => v.variant_id === m.current_variant_id)?.text ?? m.variants?.[0]?.text ?? '';
      if (m.is_user) {
        curUser = curUser ? `${curUser}\n\n${text}` : text;
      } else {
        newHistory.push({ user: curUser, character: text });
        curUser = '';
      }
    }
    if (curUser) {
      newHistory.push({ user: curUser, character: '' });
    }
    chat.chat_history = newHistory;
  }







  rewindSummaryCoverage(chat: any): void {
    if (!chat || !chat.chat_content) return;
    const remaining = Object.keys(chat.chat_content).length;
    if (remaining === 0) {
      chat.summary_text = '';
      chat.last_summarized_sequence = 0;
      return;
    }
    const maxSeq = Math.max(
      0,
      ...Object.values(chat.chat_content).map((m: any) => m?.sequence_number || 0),
    );
    if (Number(chat.last_summarized_sequence) > maxSeq) {
      chat.last_summarized_sequence = maxSeq;
    }
  }
}

export const charactersStore = new CharactersStore();
