import { CHAT_TOPIC_TRUNC_CHARS } from '../chat-constants';

export function formatMemoryHit(hit: {id:string; title:string; content:string; degraded?:boolean}): string {
  const diary = /^diary_/i.test(hit.id);
  const title = hit.title.replace(/[\r\n]+/g, ' ');
  const fallback = hit.degraded ? ' [lexical-fallback]' : '';
  const body = !diary && hit.content.length > CHAT_TOPIC_TRUNC_CHARS
    ? hit.content.slice(0, CHAT_TOPIC_TRUNC_CHARS) + '\n…[TOPIC TRUNCATED]' : hit.content;
  return `--- [${diary ? 'DIARY ENTRY' : 'DEEP MEMORY'}: ${title}]${fallback} ---\n${body.trim()}`;
}
