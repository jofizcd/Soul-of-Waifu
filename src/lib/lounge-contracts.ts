export const LOUNGE_SCHEMA_VERSION = 2;
export const LOUNGE_USER_ALIAS = 'Вы';
export type LoungeRelationSentiment = 'warm' | 'neutral' | 'tense' | 'rival' | 'curious';
export interface LoungeRelation {
  fromAlias: string;
  toAlias: string;
  sentiment: LoungeRelationSentiment;
  note: string;
  updatedAt: number;
}
export interface LoungeParticipant {
  characterId: string;
  alias: string;
  joinedAt: number;
  publicBlurb: string;
  aliases?: string[];
  muted?: boolean;
  mutedSince?: number;
  missedWindows?: { from: number; to: number }[];
  providerOverride?: string;
  providerAtInvite?: string;
  voiceOverride?: string;
  snapshot: { name: string; avatarUrl?: string };
}
export interface LoungeRoomSettings {
  localOnly: boolean;
  autoSeries: { maxReplies: number };
  replyStyle: { maxSentences: number };
  roomStyle?: string;
  rules?: string;
  temperature?: number;
}
export interface SoulLoungeRoom {
  schemaVersion: number;
  id: string;
  title: string;
  topic?: string;
  participants: LoungeParticipant[];
  relations?: LoungeRelation[];
  settings: LoungeRoomSettings;
  createdAt: number;
  updatedAt: number;
  lastMessageSnippet?: string;
  avatarUrl?: string;
  wallpaper?: string;
  wallpaperOpacity?: number;
}
export type LoungeSenderType = 'user' | 'character';
export type LoungeMessageKind = 'say' | 'system';
export type LoungeMessageStatus = 'thinking' | 'streaming' | 'done' | 'error' | 'cancelled';
export interface LoungeMessage {
  id: string;
  roomId: string;
  turnId: string;
  replyTo?: string;
  kind: LoungeMessageKind;
  senderId: 'user' | string;
  senderAlias: string;
  senderType: LoungeSenderType;
  senderSnapshot: { name: string; avatarUrl?: string };
  content: string;
  thought?: string;
  emotion?: string;
  spokenText?: string;
  interrupted?: boolean;
  visibleTo?: string[];
  stale?: boolean;
  status?: LoungeMessageStatus;
  error?: { code: string; message: string };
  timestamp: number;
  metadata?: { provider?: string; model?: string; tokens?: number; trace?: LoungeTrace };
}
export interface LoungeTrace {
  reason: 'mention' | 'reply-to' | 'natural' | 'auto' | 'cue' | 'continue' | 'error-skip'
    | 'round-robin' | 'banter';
  gated?: string[];
  passCount?: number;
  providerSource?: 'override' | 'card' | 'invite' | 'global';
  finish?: 'done' | 'timeout' | 'error' | 'cancelled' | 'pass';
  elapsedMs?: number;
  deadlineMs?: number;
}
export function normalizeLoungeStatus(m: {
  status?: LoungeMessageStatus;
  senderType?: string;
  kind?: string;
  error?: unknown;
  content?: string;
}): LoungeMessageStatus {
  if (m.status) return m.status;
  if (m.error) return 'error';
  return 'done';
}
export function loungeTtfbDeadlineMs(provider: string): number {
  if (provider === 'Local LLM' || provider === 'Player2') return 600_000;
  return 60_000;
}
export function defaultRoomSettings(): LoungeRoomSettings {
  return {
    localOnly: false,
    autoSeries: { maxReplies: 6 },
    replyStyle: { maxSentences: 3 },
    roomStyle: '',
    rules: '',
  };
}
export function makeRoomId(): string {
  const r = Math.random().toString(36).slice(2, 10);
  return `lounge_${Date.now().toString(36)}_${r}`;
}

export function makeMessageId(): string {
  const r = Math.random().toString(36).slice(2, 10);
  return `lm_${Date.now().toString(36)}_${r}`;
}

export function makeTurnId(): string {
  const r = Math.random().toString(36).slice(2, 8);
  return `turn_${Date.now().toString(36)}_${r}`;
}
