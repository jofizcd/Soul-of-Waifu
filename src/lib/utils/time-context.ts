import { normalizeEpochMs } from './time-format';






export interface MacroTimeContext {
  nowMs: number;
  
  lastUserTs: number | null;
  
  lastCharTs: number | null;
  
  betweenUserPair: [number, number] | null;
  
  betweenCharPair: [number, number] | null;
}

export interface TimedTurn {
  role: 'user' | 'assistant';
  ts?: number | null;
}

export interface TimedChatMessage {
  id?: string;
  sender?: string;
  timestamp?: number | null;
  error?: string | null;
  isStreaming?: boolean;
  text?: string;
}

export function emptyTimeContext(nowMs = Date.now()): MacroTimeContext {
  return {
    nowMs,
    lastUserTs: null,
    lastCharTs: null,
    betweenUserPair: null,
    betweenCharPair: null,
  };
}

function sortedStamps(turns: TimedTurn[], role: 'user' | 'assistant'): number[] {
  const out: number[] = [];
  for (const turn of turns) {
    if (turn.role !== role) continue;
    const ts = normalizeEpochMs(turn.ts);
    if (ts !== null) out.push(ts);
  }
  out.sort((a, b) => a - b);
  return out;
}






export function contextFromTurns(
  turns: TimedTurn[],
  nowMs = Date.now(),
  turnUserTs?: number | null,
): MacroTimeContext {
  const users = sortedStamps(turns, 'user');
  const chars = sortedStamps(turns, 'assistant');
  const lastUserTs = users.length ? users[users.length - 1] : null;
  const lastCharTs = chars.length ? chars[chars.length - 1] : null;

  const turnTs = normalizeEpochMs(turnUserTs);
  let betweenUserPair: [number, number] | null = null;
  if (turnTs !== null && lastUserTs !== null && turnTs >= lastUserTs) {
    betweenUserPair = [lastUserTs, turnTs];
  } else if (users.length >= 2) {
    betweenUserPair = [users[users.length - 2], users[users.length - 1]];
  }

  const betweenCharPair: [number, number] | null =
    chars.length >= 2 ? [chars[chars.length - 2], chars[chars.length - 1]] : null;

  return { nowMs, lastUserTs, lastCharTs, betweenUserPair, betweenCharPair };
}

export interface ChatTimeContextOptions {
  
  excludeId?: string | null;
  
  excludeUserId?: string | null;
  nowMs?: number;
}






export function contextFromChatMessages(
  messages: TimedChatMessage[],
  opts: ChatTimeContextOptions = {},
): MacroTimeContext {
  const nowMs = opts.nowMs ?? Date.now();
  const excludeId = opts.excludeId ?? null;
  const excludeUserId = opts.excludeUserId ?? null;
  const turns: TimedTurn[] = [];
  let turnUserTs: number | null = null;

  for (const m of messages) {
    if (m.error) continue;
    if (m.isStreaming) continue;
    const isUser = m.sender === 'user';
    const id = m.id ?? '';
    if (excludeId && id === excludeId) continue;
    if (excludeUserId && id === excludeUserId) {
      turnUserTs = normalizeEpochMs(m.timestamp);
      continue;
    }
    if (!isUser && !String(m.text ?? '').trim()) continue;
    turns.push({ role: isUser ? 'user' : 'assistant', ts: m.timestamp ?? null });
  }

  return contextFromTurns(turns, nowMs, turnUserTs);
}
