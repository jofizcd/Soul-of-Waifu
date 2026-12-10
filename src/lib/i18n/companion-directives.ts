import { COMPANION_INTENT_WORDS } from './lexicon';

export const NEGATIVE_REFUSAL_PHRASE = "I can't see / I can't do that";

export function detectOrderedToolDirective(input: string): string | null {
  const t = String(input || '').toLowerCase();
  if (!t) return null;
  if (/^(?:я|i)\s+(?:уже\s+|только что\s+|just\s+)/iu.test(t)) return null;
  if (/^(?:я|i)\s+(?:переключ|открыл|открыла|запустил|запустила|закрыл|закрыла|проверил|проверила|сделал|сделала|исправил|исправила|switched|opened|launched|closed|checked|fixed)/iu.test(t)) {
    return null;
  }
  const has = (...words: readonly string[]) => words.some((w) => t.includes(w));
  const hasWord = (...words: readonly string[]) => words.some((w) => {
    const esc = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    try {
      return new RegExp(`(^|[^\\p{L}\\p{N}])${esc}([^\\p{L}\\p{N}]|$)`, 'iu').test(t);
    } catch {
      return t.includes(w);
    }
  });
  let tool = '';
  const w = COMPANION_INTENT_WORDS;
  if (has(...w.clipboard)) tool = 'read_clipboard';
  else if (has(...w.screenshot) || (has('экран') && has(...w.screenLook))) tool = 'take_screenshot';
  else if (hasWord(...w.time)) tool = 'get_system_info';
  else if (has(...w.environment)) tool = 'get_environment_snapshot';
  else if (has(...w.openUrl)) tool = 'open_url';
  else if (has(...w.media)) tool = 'media_control';
  else if (has(...w.appControl)) tool = 'app_control';
  else if (has(...w.search)) tool = 'web_search';
  else if (has(...w.screen)) tool = 'take_screenshot';
  if (!tool) return null;
  return [
    'ORDERED TOOL REQUEST: the user explicitly asked for an action. This is an ORDER, not a suggestion.',
    `You MUST invoke the real tool (${tool}) via a tool call this turn. Replying with text alone is a failure.`,
    `Rules: 1) never answer "${NEGATIVE_REFUSAL_PHRASE}" when the tool is listed as available — call it; `,
    '2) if args are missing, call list/inspect first, then act; 3) report only after the tool result arrives; ',
    '4) on denial show the exact reason (off in Settings / waiting approval / invalid args) and how to fix it.',
  ].join(' ');
}
