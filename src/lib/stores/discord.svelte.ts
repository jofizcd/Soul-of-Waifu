import { listen } from '@tauri-apps/api/event';
import type {
  DiscordBotConfig,
  DiscordBotStatus,
  DiscordIncomingEvent,
  DiscordGuildInfo,
  DiscordChannelInfo,
  DiscordMemberInfo,
  DiscordMessageRecord,
} from '../types/contracts';
import {
  isTauri,
  startDiscordBotIpc,
  stopDiscordBotIpc,
  getDiscordBotStatusIpc,
  getDiscordBotConfigIpc,
  saveDiscordBotConfigIpc,
  sendDiscordReplyIpc,
  fetchDiscordGuildsIpc,
  fetchDiscordChannelsIpc,
  fetchDiscordMembersIpc,
  getDiscordChannelHistoryIpc,
  fetchDiscordChannelMessagesIpc,
  clearDiscordChannelHistoryIpc,
  triggerDiscordTypingIpc,
  sendDiscordManualMessageIpc,
} from '../ipc';
import { charactersStore } from './characters.svelte';
import { chatStore } from './chat.svelte';
import { sow_toast } from './toast.svelte';
import { appLogger } from '../utils/logger';
import { i18n } from '../i18n/translations.svelte';
class DiscordStore {
  status = $state<DiscordBotStatus>({
    state: 'stopped',
    guildCount: 0,
  });
  config = $state<DiscordBotConfig>({
    token: '',
    autoStart: false,
    allowedUserIds: [],
    allowedGuildIds: [],
    allowedChannelIds: [],
    cooldownSeconds: 5,
    defaultCharacter: '',
    channelBindings: {},
  });
  guilds = $state<DiscordGuildInfo[]>([]);
  channelsByGuild = $state<Record<string, DiscordChannelInfo[]>>({});
  membersByGuild = $state<Record<string, DiscordMemberInfo[]>>({});
  selectedGuildId = $state<string>('');
  activeChannelId = $state<string>('');
  activeChannelMessages = $state<DiscordMessageRecord[]>([]);
  isBusy = $state(false);
  isLoadingData = $state(false);
  initialized = false;
  private messageQueue: DiscordIncomingEvent[] = [];
  private isProcessingQueue = false;
  async init() {
    if (this.initialized || !isTauri()) return;
    this.initialized = true;
    try {
      this.config = await getDiscordBotConfigIpc();
      this.status = await getDiscordBotStatusIpc();
      await listen<DiscordBotStatus>('discord://status', async (ev) => {
        this.status = ev.payload;
        if (ev.payload.state === 'running' && ev.payload.botName) {
          appLogger.info('discord', `[DiscordBot] Online as ${ev.payload.botName}`);
          void this.refreshDiscordData();
        } else if (ev.payload.state === 'error' && ev.payload.error) {
          appLogger.error('discord', `[DiscordBot] Error: ${ev.payload.error}`);
          sow_toast(ev.payload.error, 'Discord Bot', 'error', 6000);
        }
      });

      await listen<DiscordIncomingEvent>('discord://message', async (ev) => {
        this.enqueueIncomingMessage(ev.payload);
        if (this.activeChannelId && this.activeChannelId === ev.payload.channelId) {
          await this.loadActiveChannelHistory();
        }
      });

      if (this.config.autoStart && this.config.token.trim().length > 0 && this.status.state === 'stopped') {
        await this.start();
      } else if (this.status.state === 'running') {
        void this.refreshDiscordData();
      }
    } catch (e) {
      console.warn('[DiscordStore] init failed:', e);
    }
  }

  async start(tokenOverride?: string): Promise<DiscordBotStatus> {
    const token = (tokenOverride || this.config.token || '').trim();
    if (!token) {
      sow_toast(i18n.t.editorDiscord.toastNeedToken, 'Discord Bot', 'warning', 4000);
      return this.status;
    }

    this.isBusy = true;
    try {
      this.status = await startDiscordBotIpc(token);
      if (this.status.state !== 'error') {
        sow_toast(i18n.t.editorDiscord.toastStarted, 'Discord Bot', 'success', 3000);
        await this.refreshDiscordData();
      }
    } catch (err: any) {
      this.status = {
        state: 'error',
        guildCount: 0,
        error: String(err?.message || err),
      };
      sow_toast(String(err?.message || err), 'Discord Bot', 'error', 6000);
    } finally {
      this.isBusy = false;
    }
    return this.status;
  }

  async stop() {
    this.isBusy = true;
    try {
      await stopDiscordBotIpc();
      this.status = {
        state: 'stopped',
        guildCount: 0,
      };
      sow_toast(i18n.t.editorDiscord.toastStopped, 'Discord Bot', 'info', 2500);
    } catch (err: any) {
      sow_toast(String(err?.message || err), 'Discord Bot', 'error', 5000);
    } finally {
      this.isBusy = false;
    }
  }

  async saveConfig(partial: Partial<DiscordBotConfig>) {
    this.config = {
      ...this.config,
      ...partial,
    };
    await saveDiscordBotConfigIpc(this.config);
  }

  getCharacterForChannel(channelId: string): string {
    const bindings = this.config.channelBindings || {};
    return bindings[channelId] || this.config.defaultCharacter || charactersStore.activeCharacter?.name || '';
  }

  async setBinding(channelId: string, charName: string) {
    const trimmedId = channelId.trim();
    const trimmedChar = charName.trim();
    if (!trimmedId || !trimmedChar) return;

    this.config.channelBindings = {
      ...(this.config.channelBindings || {}),
      [trimmedId]: trimmedChar,
    };
    await this.saveConfig({ channelBindings: this.config.channelBindings });
  }

  async removeBinding(channelId: string) {
    const newBindings = { ...(this.config.channelBindings || {}) };
    delete newBindings[channelId];
    this.config.channelBindings = newBindings;
    await this.saveConfig({ channelBindings: newBindings });
  }


  async refreshDiscordData() {
    const token = this.config.token.trim();
    if (!token) return;

    this.isLoadingData = true;
    try {
      this.guilds = await fetchDiscordGuildsIpc(token);
      if (this.guilds.length > 0 && (!this.selectedGuildId || !this.guilds.some((g) => g.id === this.selectedGuildId))) {
        this.selectedGuildId = this.guilds[0].id;
      }
      if (this.selectedGuildId) {
        await this.loadGuildChannelsAndMembers(this.selectedGuildId);
      }
    } catch (e) {
      console.warn('[DiscordStore] refreshDiscordData failed:', e);
    } finally {
      this.isLoadingData = false;
    }
  }

  async loadGuildChannelsAndMembers(guildId: string) {
    const token = this.config.token.trim();
    if (!token || !guildId) return;

    try {
      const [channels, members] = await Promise.all([
        fetchDiscordChannelsIpc(guildId, token),
        fetchDiscordMembersIpc(guildId, token),
      ]);
      this.channelsByGuild[guildId] = channels;
      this.membersByGuild[guildId] = members;

      const textChannels = channels.filter((c) => c.kind === 0 || c.kind === 5);
      if (textChannels.length > 0 && (!this.activeChannelId || !channels.some((c) => c.id === this.activeChannelId))) {
        this.selectChannel(textChannels[0].id);
      }
    } catch (e) {
      console.warn('[DiscordStore] loadGuildChannelsAndMembers failed:', e);
    }
  }

  async selectGuild(guildId: string) {
    this.selectedGuildId = guildId;
    await this.loadGuildChannelsAndMembers(guildId);
  }

  selectChannel(channelId: string) {
    this.activeChannelId = channelId;
    void this.loadActiveChannelHistory();
  }

  async loadActiveChannelHistory() {
    if (!this.activeChannelId) return;
    try {
      this.activeChannelMessages = await fetchDiscordChannelMessagesIpc(this.activeChannelId, 50, this.config.token);
    } catch (e) {
      try {
        this.activeChannelMessages = await getDiscordChannelHistoryIpc(this.activeChannelId, 50);
      } catch {
        console.warn('[DiscordStore] loadActiveChannelHistory failed:', e);
      }
    }
  }

  async clearActiveChannelHistory() {
    if (!this.activeChannelId) return;
    try {
      await clearDiscordChannelHistoryIpc(this.activeChannelId);
      this.activeChannelMessages = [];
      sow_toast(i18n.t.editorDiscord.toastHistoryCleared, 'Discord Gateway', 'info', 2000);
    } catch (e) {
      console.warn('[DiscordStore] clearActiveChannelHistory failed:', e);
    }
  }

  async sendManualMessage(content: string) {
    const text = content.trim();
    if (!text || !this.activeChannelId) return;

    const charName = this.getCharacterForChannel(this.activeChannelId);
    try {
      await sendDiscordManualMessageIpc(this.activeChannelId, text, this.config.token, charName);
      await this.loadActiveChannelHistory();
    } catch (e) {
      sow_toast(String(e), 'Discord Gateway', 'error', 4000);
    }
  }


  async handleIncomingEvent(ev: DiscordIncomingEvent) {
    const content = ev.content?.trim() || '';
    if (content === '/status') {
      const boundChar = this.getCharacterForChannel(ev.channelId);
      const reply = `🤖 **Soul of Waifu Discord Gateway**\n• Status: ${this.status.state}\n• Bot: ${this.status.botName || 'Active'}\n• Bound Character: ${boundChar || 'Default'}`;
      await sendDiscordReplyIpc(this.config.token, ev.channelId, reply, ev.messageId, ev.isInteraction, ev.interactionToken);
      return;
    }
    if (content === '/reset') {
      await clearDiscordChannelHistoryIpc(ev.channelId);
      const reply = `🔄 Conversation history in this channel has been reset.`;
      await sendDiscordReplyIpc(this.config.token, ev.channelId, reply, ev.messageId, ev.isInteraction, ev.interactionToken);
      return;
    }
    this.enqueueIncomingMessage(ev);
  }

  private enqueueIncomingMessage(ev: DiscordIncomingEvent) {
    this.messageQueue.push(ev);
    if (!this.isProcessingQueue) {
      this.processQueue();
    }
  }

  private async processQueue() {
    if (this.isProcessingQueue) return;
    this.isProcessingQueue = true;

    while (this.messageQueue.length > 0) {
      const job = this.messageQueue.shift();
      if (job) {
        try {
          await this.generateAndReply(job);
        } catch (err) {
          appLogger.error('discord', `[DiscordBot] Error generating reply: ${err}`);
        }
      }
    }

    this.isProcessingQueue = false;
  }

  private async buildDiscordTurnText(job: DiscordIncomingEvent, promptText: string): Promise<string> {
    let context = '';
    try {
      const history = await getDiscordChannelHistoryIpc(job.channelId, 14);
      const lines = (Array.isArray(history) ? history : [])
        .filter((m: any) => m && m.id !== job.messageId && String(m.content || '').trim())
        .slice(-10)
        .map((m: any) => `${m.author_name || (m.is_bot ? 'Bot' : 'User')}: ${String(m.content).trim().slice(0, 300)}`);
      if (lines.length > 0) context = `[Discord channel context]\n${lines.join('\n')}\n\n`;
    } catch {}
    return `${context}[${job.authorName}]: ${promptText}`;
  }

  private async generateAndReply(job: DiscordIncomingEvent) {
    const charName = job.characterName || this.config.defaultCharacter || charactersStore.activeCharacter?.name || '';
    const found = charName ? charactersStore.characters.find((c) => c.name === charName) : undefined;
    const char = found || (charactersStore.activeCharacter?.name === charName ? charactersStore.activeCharacter : null);

    const typingInterval = setInterval(() => {
      void triggerDiscordTypingIpc(this.config.token, job.channelId);
    }, 6500);
    void triggerDiscordTypingIpc(this.config.token, job.channelId);

    try {
      let promptText = job.content.trim();
      if (job.attachments && job.attachments.length > 0) {
        promptText += `\n[Attached files: ${job.attachments.join(', ')}]`;
      }

      if (!promptText) {
        promptText = '[Sent an attachment]';
      }

      if (!char) {
        await sendDiscordReplyIpc(this.config.token, job.channelId, '*No character is configured for this channel.*', job.messageId, job.isInteraction, job.interactionToken, charName);
        return;
      }

      if (chatStore.isStreaming) {
        await sendDiscordReplyIpc(this.config.token, job.channelId, `*I'm in the middle of something, try again in a moment.*`, job.messageId, job.isInteraction, job.interactionToken, char?.name);
        return;
      }

      try {
        if (chatStore.activeCharacter?.name !== char.name || chatStore.messages.length === 0) {
          await chatStore.openCharacterChat(char.name);
        }
      } catch (e) {
        appLogger.warn('discord', `Discord turn open chat failed: ${String((e as Error)?.message || e)}`);
      }

      if (chatStore.activeCharacter?.name !== char.name) {
        await sendDiscordReplyIpc(this.config.token, job.channelId, `*Sorry, I encountered an error while processing that request.*`, job.messageId, job.isInteraction, job.interactionToken, char?.name);
        return;
      }

      let generatedText = await chatStore.submitExternalTurn(
        await this.buildDiscordTurnText(job, promptText),
        { senderName: job.authorName },
      );

      if (!generatedText) {
        generatedText = `*Sorry, I encountered an error while processing that request.*`;
      }

      await sendDiscordReplyIpc(
        this.config.token,
        job.channelId,
        generatedText,
        job.messageId,
        job.isInteraction,
        job.interactionToken,
        char?.name
      );

      if (this.activeChannelId === job.channelId) {
        await this.loadActiveChannelHistory();
      }
    } finally {
      clearInterval(typingInterval);
    }
  }
}

export const discordStore = new DiscordStore();
