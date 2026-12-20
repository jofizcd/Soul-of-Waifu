import { lastChatEmotion } from '../utils/chat-emotion';
import { resolveSowEmotion } from '../avatar/emotion';

export interface DirectorInput {
  emotion: string;
  intensity: number;
  messageChars: number;
  isQuestion: boolean;
  silenceMs: number;
  talkedRecently: boolean;
  now: number;
  lastPokeAt: number;
}
export interface DirectorDecision {
  expression: string;
  tilt: number;
  poke: boolean;
  motion?: string | null;
}
const POKE_COOLDOWN_MS = 30000;
export interface DirectorMessage {
  sender: string;
  emotion?: string;
  text?: string;
  timestamp?: number;
}
export function buildDirectorInput(
  messages: DirectorMessage[],
  now: number,
  lastPokeAt: number,
): DirectorInput | null {
  let lastChar: DirectorMessage | null = null;
  let lastUser: DirectorMessage | null = null;
  for (const m of messages) {
    if (m.sender === 'user') lastUser = m;
    else lastChar = m;
  }
  if (!lastChar) return null;
  const emo = lastChatEmotion(messages).toLowerCase();
  const text = String(lastChar.text || '');
  const userText = String(lastUser?.text || '');
  return {
    emotion: emo,
    intensity: lastChar.emotion ? 0.7 : 0.3,
    messageChars: text.length,
    isQuestion: /[?？]/.test(userText),
    silenceMs: typeof lastChar.timestamp === 'number' ? Math.max(0, now - lastChar.timestamp) : 0,
    talkedRecently: messages.length > 0,
    now,
    lastPokeAt,
  };
}
export function directScene(input: DirectorInput): DirectorDecision {
  const emo = (input.emotion || 'neutral').toLowerCase();
  const intensity = Math.max(0, Math.min(1, Number(input.intensity) || 0));
  let tilt = 0;
  if (input.isQuestion) tilt = -8;
  else if (input.messageChars > 400) tilt = 5;
  if (emo === 'sadness' || emo === 'grief') tilt += -3;
  if (emo === 'joy' || emo === 'excitement') tilt += 3;
  tilt = Math.max(-15, Math.min(15, tilt));
  const pokeEligible =
    (emo === 'joy' && intensity >= 0.8) ||
    (emo === 'love' && intensity >= 0.9) ||
    (input.talkedRecently && input.silenceMs > 20000 && (emo === 'neutral' || emo === 'caring'));
  const poke = pokeEligible && input.now - input.lastPokeAt > POKE_COOLDOWN_MS;
  return { expression: emo, tilt, poke };
}
export type DirectorState = 'idle' | 'listen' | 'think' | 'speak' | 'react' | 'sleep';
export interface DirectorRuntime {
  state: DirectorState;
  since: number;
  lastPlan: number;
  lastMotionAt?: number;
}
export interface DirectorPlan extends DirectorDecision {
  state: DirectorState;
  params: Record<string, number>;
  gazeX: number;
  gazeY: number;
  holdMs: number;
}
export function createDirectorRuntime(now = Date.now()): DirectorRuntime {
  return { state: 'idle', since: now, lastPlan: 0 };
}
export function planScene(input: DirectorInput, runtime: DirectorRuntime): { plan: DirectorPlan; runtime: DirectorRuntime } {
  const now = input.now;
  const emo = (input.emotion || 'neutral').toLowerCase();
  const intensity = Math.max(0, Math.min(1, Number(input.intensity) || 0));
  let state: DirectorState = 'idle';
  if (input.silenceMs > 120000) state = 'sleep';
  else if (input.silenceMs > 30000 && emo === 'neutral') state = 'idle';
  else if (emo === 'joy' && intensity >= 0.8) state = 'react';
  else if (input.isQuestion) state = 'think';
  else if (input.messageChars > 0 && input.silenceMs < 4000) state = 'speak';
  else if (input.messageChars === 0 && input.silenceMs < 30000) state = 'listen';
  const base = directScene(input);
  const params: Record<string, number> = { ...resolveSowEmotion(emo, intensity).params };
  if (state === 'think') {
    params.SowAngleX = (params.SowAngleX || 0) + 3;
    params.SowBrowLY = (params.SowBrowLY || 0) + 0.2;
  } else if (state === 'listen') {
    params.SowAngleX = (params.SowAngleX || 0) - 2;
  } else if (state === 'sleep') {
    params.SowEyeLOpen = -0.92;
    params.SowEyeROpen = -0.92;
    params.SowAngleY = (params.SowAngleY || 0) + 4;
  } else if (state === 'react') {
    params.SowCheek = Math.max(params.SowCheek || 0, 0.5);
  }
  const nextMotionReady = now - (runtime.lastMotionAt || 0) > 12000;
  let motion: string | null = null;
  if (nextMotionReady) {
    if (state === 'react') motion = 'wave';
    else if (state === 'think') motion = 'curious_tilt';
    else if (state === 'speak' && input.messageChars > 0 && input.messageChars < 160) motion = 'nod';
  }
  const next: DirectorRuntime = {
    state,
    since: state === runtime.state ? runtime.since : now,
    lastPlan: now,
    lastMotionAt: motion ? now : (runtime.lastMotionAt || 0),
  };
  return {
    plan: {
      ...base,
      motion,
      state,
      params,
      gazeX: state === 'think' ? 0.35 : state === 'sleep' ? 0 : input.isQuestion ? 0.15 : 0,
      gazeY: state === 'think' ? -0.25 : state === 'sleep' ? 0.6 : 0,
      holdMs: state === 'react' ? 2200 : state === 'sleep' ? 60000 : 1600,
    },
    runtime: next,
  };
}
