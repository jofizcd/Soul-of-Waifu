export function lastChatEmotion(
  messages: readonly { sender: string; emotion?: string | null; error?: unknown }[],
  fallback?: string,
): string {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (m.sender !== 'user' && !m.error && m.emotion?.trim()) return m.emotion;
  }
  return fallback || 'neutral';
}
