import type { ShardMessageAttachment, ShardToolUse } from './contracts';
export type MessageSender = 'user' | 'character' | 'narrator' | 'gm' | 'npc';
export type InputMode = 'say' | 'do' | 'think' | 'director' | 'story';
export interface DiceRollResult {
  notation: string;
  label: string;
  rolls: number[];
  modifier: number;
  total: number;
  dc?: number;
  success?: boolean;
  is_critical_success?: boolean;
  is_critical_failure?: boolean;
  formatted_text?: string;
  error?: string;
}
export interface ChatMessageVariant {
  variant_id: string;
  text: string;
  thought?: string;
  created_at?: string;
}
export interface ChatMessage {
  id: string;
  sender: MessageSender;
  senderName: string;
  avatarUrl?: string;
  text: string;
  thought?: string;
  directorNote?: string;
  emotion?: string;
  timestamp: number;
  isStreaming?: boolean;
  processingPrompt?: boolean;
  sequence_number?: number;
  error?: string | null;
  inputMode?: InputMode;
  dice?: DiceRollResult;
  variants?: (string | ChatMessageVariant)[];
  currentVariantIndex?: number;
  current_variant_id?: string;
  tts_audio?: string[];
  imageUrl?: string;
  imageStatus?: 'generating' | 'failed' | 'ready';
  imageError?: string;
  autoImageSkip?: boolean;
  translation?: {
    text: string;
    lang: string;
    engine: string;
  } | null;
  attachments?: ShardMessageAttachment[];
  toolUses?: ShardToolUse[];
  variables_state_snapshot?: Record<string, any>;
  variables_state_before?: Record<string, any>;
}
