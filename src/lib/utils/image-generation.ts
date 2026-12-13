import { dialogStore } from '../stores/dialog.svelte';
import { convertFileSrc } from '@tauri-apps/api/core';
import { sendSummary } from '../api/chat-client';
import { i18n } from '../i18n/translations.svelte';
import { isTauri } from '../ipc';
import { charactersStore } from '../stores/characters.svelte';
import { chatStore } from '../stores/chat.svelte';
import { imageStore } from '../stores/image.svelte';
import { settingsStore } from '../stores/settings.svelte';
import { sow_toast } from '../stores/toast.svelte';
import { buildImagePromptMessages, cleanImagePromptResult } from './image-prompt';
import { appLogger } from './logger';
import { resolveMacrosForDisplay } from './prompt-engine';
export interface GenerateMessageImageOptions {
  automatic?: boolean;
  expectedChatKey?: string;
}
const autoQueuedByMessage = new Map<string, number>();
export function isAutoImageQueued(messageId: string): boolean {
  return (autoQueuedByMessage.get(messageId) || 0) > 0;
}
export function markAutoImageQueued(messageId: string): void {
  autoQueuedByMessage.set(messageId, (autoQueuedByMessage.get(messageId) || 0) + 1);
}
export function unmarkAutoImageQueued(messageId: string): void {
  const left = (autoQueuedByMessage.get(messageId) || 1) - 1;
  if (left > 0) autoQueuedByMessage.set(messageId, left);
  else autoQueuedByMessage.delete(messageId);
}
export function activeImageChatKey(): string {
  const shard: any = charactersStore.activeShard;
  const character: any = chatStore.activeCharacter;
  return `${chatStore.activeCharacterId || ''}:${shard?.current_chat || character?.current_chat || ''}`;
}






export async function generateImageForMessage(
  messageId: string,
  options: GenerateMessageImageOptions = {},
): Promise<void> {
  options = {...options, expectedChatKey:options.expectedChatKey ?? activeImageChatKey()};
  const automatic = options.automatic === true;
  if (options.expectedChatKey && activeImageChatKey() !== options.expectedChatKey) return;
  if (!settingsStore.imageGen.enabled) return;

  const msg = chatStore.messages.find((m) => m.id === messageId);
  if (!msg) return;
  if (msg.isStreaming || msg.imageStatus === 'generating') return;
  if (automatic && (msg.error || msg.imageStatus === 'ready' || msg.imageUrl)) return;
  if (!automatic && isAutoImageQueued(messageId)) return;

  const scene = resolveMacrosForDisplay(
    (msg.text || '').trim(),
    chatStore.activeCharacter?.name || msg.senderName || '',
    chatStore.activePersona?.name || '',
    chatStore.activePersona?.description || '',
    {
      variablesState: chatStore.activeVariablesState,
      sowVariables: chatStore.activeVariables,
    },
  );
  if (!scene) {
    if (!automatic) {
      sow_toast(i18n.t.chatwidgets.list.emptyImagePrompt, i18n.t.chatwidgets.list.imageTitle, 'info', 2500);
    }
    return;
  }

  msg.imageStatus = 'generating';
  msg.imageError = undefined;
  imageStore.clearError();
  try {
    const shard: any = charactersStore.activeShard;
    const character: any = chatStore.activeCharacter;
    const characterName = shard?.character_name || character?.name || msg.senderName || 'Character';
    const rawDescription = String(
      shard?.character_description || character?.description || character?.data?.description || '',
    ).trim();
    const characterDescription = rawDescription
      ? resolveMacrosForDisplay(
          rawDescription,
          characterName,
          chatStore.activePersona?.name || '',
          chatStore.activePersona?.description || '',
          {
            variablesState: chatStore.activeVariablesState,
            sowVariables: chatStore.activeVariables,
          },
        )
      : '';
    const pos = chatStore.messages.findIndex(m=>m.id===messageId);
    const history=chatStore.messages.slice(Math.max(0,pos-8),pos).filter(m=>!m.error && !m.isStreaming)
      .map(m=>({speaker:m.senderName, text:String(m.text||'').slice(-650)}));
    const promptRequest = buildImagePromptMessages({
      history,
      characterName,
      characterDescription,
      scene,
    });



    const res = await imageStore.runExclusive(async () => {
      if (
        (options.expectedChatKey && activeImageChatKey() !== options.expectedChatKey) ||
        !settingsStore.imageGen.enabled
      ) return null;
      imageStore.setPromptRequest(promptRequest.system, promptRequest.user);
      const rawPrompt = await sendSummary(
        [
          { role: 'system', content: promptRequest.system },
          { role: 'user', content: promptRequest.user },
        ],
        chatStore.buildChatSnapshot(chatStore.resolveChatProvider()),
        undefined,


        { maxTokens: 512, temperature: 0.2, topP: 0.8 },
      );
      let prompt = cleanImagePromptResult(rawPrompt);
      if (!prompt) {
        throw new Error(
          'IMAGE_PROMPT_LLM_EMPTY: the image prompt model returned no usable prompt. ' +
            'Check the active LLM provider and its API key.',
        );
      }
      if (options.expectedChatKey && activeImageChatKey() !== options.expectedChatKey) return null;
      if(settingsStore.imageGen.reviewPrompt){
        const ru=i18n.localeCode==='ru';
        const approved=await dialogStore.prompt(ru?'Промпт изображения':'Image prompt',characterName,prompt,'',ru?'Создать':'Generate',undefined,true);
        if(!approved || activeImageChatKey()!==options.expectedChatKey || !chatStore.messages.includes(msg)) return null;
        prompt=approved;
      }
      return await imageStore.generate(prompt, characterName, { messageId, fromPipeline: true });
    });
    if (!res) {
      msg.imageStatus = undefined;
      return;
    }
    if (options.expectedChatKey && activeImageChatKey() !== options.expectedChatKey) {
      msg.imageStatus = undefined;
      return;
    }
    msg.imageUrl = isTauri() ? convertFileSrc(res.full_path) : res.full_path;
    msg.imageStatus = 'ready';
    await charactersStore.attachGeneratedImage(messageId, res.relative_path, res.prompt_sent);
  } catch (err: any) {
    if (options.expectedChatKey && activeImageChatKey() !== options.expectedChatKey) {
      msg.imageStatus = undefined;
      return;
    }
    msg.imageStatus = 'failed';
    msg.imageError = imageStore.error || String(err?.message || err);
    appLogger.warn('chat', `generate image failed: ${msg.imageError.slice(0, 300)}`);
    await charactersStore
      .attachImageError(messageId, msg.imageError)
      .catch((e) =>
        appLogger.warn('chat', `attach image error failed: ${String((e as Error)?.message || e).slice(0, 200)}`),
      );
    if (!automatic) {
      sow_toast(msg.imageError, i18n.t.chatwidgets.list.imageTitle, 'error', 6000);
    }
  }
}
