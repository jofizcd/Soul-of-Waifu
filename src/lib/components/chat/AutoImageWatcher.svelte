<script lang="ts">
  import { untrack } from 'svelte';
  import { settingsStore } from '../../stores/settings.svelte';
  import { chatStore } from '../../stores/chat.svelte';
  import { imageStore } from '../../stores/image.svelte';
  import { AutoImageTriggerTracker } from '../../utils/auto-image-trigger';
  import {
    activeImageChatKey,
    generateImageForMessage,
    markAutoImageQueued,
    unmarkAutoImageQueued,
  } from '../../utils/image-generation';
  import { appLogger } from '../../utils/logger';
  const tracker = new AutoImageTriggerTracker();
  const queuedAttempts = new Set<string>();
  let queue: Promise<void> = Promise.resolve();
  function enqueueAutoImage(messageId: string, attemptKey: string, chatKey: string) {
    if (queuedAttempts.has(attemptKey)) return;
    queuedAttempts.add(attemptKey);
    markAutoImageQueued(messageId);
    queue = queue
      .then(async () => {
        await imageStore.whenIdle();
        if (
          activeImageChatKey() !== chatKey ||
          !settingsStore.imageGen.enabled ||
          !settingsStore.imageGen.autoGenerateAfterReply
        ) return;
        await generateImageForMessage(messageId, { automatic: true, expectedChatKey: chatKey });
      })
      .catch((err) => {
        appLogger.warn('image', `queued automatic image generation failed: ${String(err).slice(0, 240)}`);
      })
      .finally(() => {
        queuedAttempts.delete(attemptKey);
        unmarkAutoImageQueued(messageId);
      });
  }

  $effect(() => {
    const chatKey = activeImageChatKey();
    const enabled = settingsStore.imageGen.enabled && settingsStore.imageGen.autoGenerateAfterReply;
    const snapshots = chatStore.messages.map((message) => ({
      id: message.id,
      sender: message.sender,

      isStreaming: Boolean(message.isStreaming),
      hasText: untrack(() => Boolean((message.text || '').trim())),
      hasError: Boolean(message.error),
      skipped: Boolean(message.autoImageSkip),
      variantKey: message.current_variant_id || String(message.currentVariantIndex ?? 0),
    }));
    for (const candidate of tracker.observe(chatKey, snapshots, enabled)) {
      enqueueAutoImage(candidate.messageId, candidate.attemptKey, chatKey);
    }
  });
</script>
