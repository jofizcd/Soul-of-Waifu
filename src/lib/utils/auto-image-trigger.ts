export interface AutoImageMessageSnapshot {
  id: string;
  sender: string;
  isStreaming: boolean;
  hasText: boolean;
  hasError: boolean;
  skipped?: boolean;
  variantKey: string;
}
export interface AutoImageCandidate {
  messageId: string;
  attemptKey: string;
}
export class AutoImageTriggerTracker {
  private activeChatKey = '';
  private readonly streamingByMessage = new Map<string, boolean>();
  private readonly triggeredAttempts = new Set<string>();
  observe(
    chatKey: string,
    messages: AutoImageMessageSnapshot[],
    enabled: boolean,
  ): AutoImageCandidate[] {
    if (chatKey !== this.activeChatKey) {
      this.activeChatKey = chatKey;
      this.streamingByMessage.clear();
      this.triggeredAttempts.clear();
      for (const message of messages) {
        this.streamingByMessage.set(message.id, message.isStreaming);
      }
      return [];
    }
    const candidates: AutoImageCandidate[] = [];
    const activeIds = new Set(messages.map((message) => message.id));
    for (const message of messages) {
      const wasStreaming = this.streamingByMessage.get(message.id);
      if (
        enabled &&
        wasStreaming === true &&
        !message.isStreaming &&
        message.sender === 'character' &&
        message.hasText &&
        !message.hasError &&
        !message.skipped
      ) {
        const attemptKey = `${message.id}:${message.variantKey || 'default'}`;
        if (!this.triggeredAttempts.has(attemptKey)) {
          this.triggeredAttempts.add(attemptKey);
          candidates.push({ messageId: message.id, attemptKey });
        }
      }
      this.streamingByMessage.set(message.id, message.isStreaming);
    }

    for (const id of this.streamingByMessage.keys()) {
      if (!activeIds.has(id)) this.streamingByMessage.delete(id);
    }
    return candidates;
  }
}
