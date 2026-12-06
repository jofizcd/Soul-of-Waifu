import type { CompanionEvent } from '../stores/companion-events.svelte';
import type { CompanionMood } from '../stores/companion.svelte';
export interface ReactiveSnapshot {
  now: number;
  idleMinutes: number;
  quietMinutes: number;
  energy: number;
  valence?: number;
  arousal?: number;
  lonely?: boolean;
  isSleeping: boolean;
  isDrowsy: boolean;
  busy: boolean;
  seenFirstOsEvent: boolean;
  inToolChain: boolean;
}
export type ReactiveEffect =
  | { kind: 'mood'; mood: CompanionMood }
  | { kind: 'motion'; group: 'idle' | 'happy' | 'sad' | 'surprise' | 'neutral' }
  | { kind: 'speak'; line: string }
  | { kind: 'affect'; delta: Partial<Record<'valence' | 'arousal', number>> }
  | { kind: 'note'; detail: string };
export interface ReactiveRule {
  id: string;
  order: number;
  cooldownMs: number;
  when(event: CompanionEvent, s: ReactiveSnapshot): boolean;
  effects(event: CompanionEvent, s: ReactiveSnapshot): ReactiveEffect[];
}
const minute = 60_000;
const welcomeBack: ReactiveRule = {
  id: 'welcome-back',
  order: 10,
  cooldownMs: 10 * minute,
  when: (e, s) => e.type === 'idle.return' && !s.busy && !s.isSleeping,
  effects: (_e, s) => {
    const v = s.valence ?? 0;
    const mood = v > 0.15 ? 'warm' : v < -0.15 ? 'curious' : s.lonely ? 'curious' : 'warm';
    return [
      { kind: 'mood', mood },
      { kind: 'motion', group: 'happy' },
      { kind: 'affect', delta: { valence: 0.10, arousal: 0.08 } },
      { kind: 'note', detail: 'reactive: you came back' },
    ] as const;
  },
};
const noticedNewApp: ReactiveRule = {
  id: 'noticed-new-app',
  order: 20,
  cooldownMs: 5 * minute,
  when: (e, s) => e.type === 'os.window' && !s.busy && !s.isSleeping && s.idleMinutes >= 1,
  effects: (_e, s) => [
    { kind: 'mood', mood: 'curious' },
    { kind: 'motion', group: 'surprise' },
    { kind: 'affect', delta: { arousal: 0.08 } },
    ...(s.quietMinutes >= 10 && s.energy > 0.4
      ? [{ kind: 'speak' as const, line: 'reactive.sawNewApp' }]
      : []),
  ],
};
const firstLook: ReactiveRule = {
  id: 'first-look',
  order: 5,
  cooldownMs: 60 * minute,
  when: (e, s) => e.type === 'os.window' && !s.seenFirstOsEvent && !s.busy,
  effects: () => [
    { kind: 'mood', mood: 'curious' },
    { kind: 'motion', group: 'idle' },
    { kind: 'note', detail: 'reactive: first look around' },
  ],
};
const stoodDown: ReactiveRule = {
  id: 'stood-down',
  order: 1,
  cooldownMs: 30_000,
  when: (e) => e.type === 'user.interrupted',
  effects: () => [
    { kind: 'mood', mood: 'neutral' },
    { kind: 'motion', group: 'neutral' },
    { kind: 'note', detail: 'reactive: stood down' },
  ],
};
const petted: ReactiveRule = {
  id: 'petted',
  order: 8,
  cooldownMs: 20_000,
  when: (e, s) => e.type === 'user.clicked' && !s.isSleeping,
  effects: () => [
    { kind: 'motion', group: 'happy' },
    { kind: 'affect', delta: { valence: 0.10, arousal: 0.05 } },
  ],
};
const lateNightDrowse: ReactiveRule = {
  id: 'late-night-drowse',
  order: 30,
  cooldownMs: 30 * minute,
  when: (e, s) => {
    if (e.type !== 'heartbeat' || s.busy || s.isSleeping || s.isDrowsy) return false;
    if (s.idleMinutes < 20) return false;
    const hour = new Date(s.now).getHours();
    const isNight = hour >= 23 || hour < 5;
    return isNight;
  },
  effects: () => [
    { kind: 'mood', mood: 'relaxed' },
    { kind: 'motion', group: 'idle' },
    { kind: 'note', detail: 'reactive: late, getting drowsy' },
  ],
};
const stressCheckIn: ReactiveRule = {
  id: 'stress-check-in',
  order: 25,
  cooldownMs: 45 * minute,
  when: (e, s) =>
    e.type === 'heartbeat' &&
    !s.busy &&
    !s.isSleeping &&
    (s.valence ?? 0) < -0.35 &&
    s.idleMinutes >= 10,
  effects: () => [
    { kind: 'mood', mood: 'concerned' },
    { kind: 'speak', line: 'reactive.longSilence' },
    { kind: 'note', detail: 'reactive: offered a check-in' },
  ],
};
const toolChainFocused: ReactiveRule = {
  id: 'tool-chain-focused',
  order: 15,
  cooldownMs: 10_000,
  when: (e, s) => e.type === 'chain.step' && s.inToolChain,
  effects: () => [{ kind: 'motion', group: 'neutral' }],
};
export const REACTIVE_RULES: readonly ReactiveRule[] = [
  stoodDown,
  firstLook,
  welcomeBack,
  petted,
  toolChainFocused,
  noticedNewApp,
  stressCheckIn,
  lateNightDrowse,
];
export interface ReactiveOutcome {
  effects: ReactiveEffect[];
  fired: string[];
  cooled: string[];
}
const lastFired = new Map<string, number>();
export function resetReactiveCooldowns(): void {
  lastFired.clear();
}
export function selectReactiveRules(
  event: CompanionEvent,
  snapshot: ReactiveSnapshot,
): ReactiveRule[] {
  return REACTIVE_RULES.filter((r) => r.when(event, snapshot)).sort((a, b) => a.order - b.order);
}
export function planReactiveEffects(
  event: CompanionEvent,
  snapshot: ReactiveSnapshot,
  now = snapshot.now,
): ReactiveOutcome {
  const fired: string[] = [];
  const cooled: string[] = [];
  const effects: ReactiveEffect[] = [];
  for (const rule of selectReactiveRules(event, snapshot)) {
    const last = lastFired.get(rule.id);
    if (last !== undefined && now - last < rule.cooldownMs) {
      cooled.push(rule.id);
      continue;
    }
    lastFired.set(rule.id, now);
    fired.push(rule.id);
    effects.push(...rule.effects(event, snapshot));
  }
  return { effects, fired, cooled };
}
