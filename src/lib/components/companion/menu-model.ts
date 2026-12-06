export type MenuItem =
  | { kind: 'action'; id: string; label: string; icon: string; disabled?: boolean; reason?: string }
  | { kind: 'toggle'; id: string; label: string; icon: string; on: boolean; disabled?: boolean; reason?: string }
  | { kind: 'separator'; id: string }
  | { kind: 'group'; id: string; label: string; items: MenuItem[] };
export const SCENARIO_MENU_LIMIT = 8;
export interface CompanionMenuState {
  thinking: boolean;
  voiceOn: boolean;
  textChat: boolean;
  eyeTracking: boolean;
  clickThrough: boolean;
  alwaysOnTop: boolean;
  screenToolAvailable: boolean;
  clipboardToolAvailable: boolean;
  motionGroups: string[];
  petSize: 'small' | 'medium' | 'large';
  isSleeping: boolean;
  speakGapMin: number;
  visionOn: boolean;
  visionIntervalSec: number;
  visionThreshold: number;
  telemetryOn: boolean;
  focusActive: boolean;
  scenarios?: Array<{ id: string; name: string; trigger: string; enabled: boolean }>;
}
export interface CompanionMenuLabels {
  saySomething: string;
  micOn: string;
  micOff: string;
  textChatOn: string;
  textChatOff: string;
  quickActions: string;
  quickScreen: string;
  quickClipboard: string;
  quickMind: string;
  dayReview: string;
  toolOffReason: string;
  animations: string;
  petting: string;
  hud: string;
  eyeTrackingOn: string;
  eyeTrackingOff: string;
  clickThroughOn: string;
  clickThroughOff: string;
  pinOn: string;
  pinOff: string;
  proactivity: string;
  sleep: string;
  wake: string;
  speakGap: string;
  visionOn: string;
  visionOff: string;
  visionEvery: string;
  visionThreshold: string;
  telemetryOn: string;
  telemetryOff: string;
  focusStart: string;
  focusStop: string;
  sizeLabel: string;
  sizeSmall: string;
  sizeMedium: string;
  sizeLarge: string;
  scenariosLabel?: string;
  close: string;
}
const SIZE_ORDER: Record<CompanionMenuState['petSize'], { w: number; h: number }> = {
  small: { w: 320, h: 480 },
  medium: { w: 440, h: 660 },
  large: { w: 600, h: 900 },
};
export function petSizeFor(preset: CompanionMenuState['petSize']): { w: number; h: number } {
  return SIZE_ORDER[preset];
}
export function sizePresetForWidth(width: number): CompanionMenuState['petSize'] {
  const w = Number(width) || SIZE_ORDER.medium.w;
  if (w <= (SIZE_ORDER.small.w + SIZE_ORDER.medium.w) / 2) return 'small';
  if (w >= (SIZE_ORDER.medium.w + SIZE_ORDER.large.w) / 2) return 'large';
  return 'medium';
}
const sep = (id: string): MenuItem => ({ kind: 'separator', id });
export function buildCompanionMenu(state: CompanionMenuState, labels: CompanionMenuLabels): MenuItem[] {
  const off = labels.toolOffReason;
  const quick: MenuItem[] = [
    {
      kind: 'action',
      id: 'quick.screen',
      label: labels.quickScreen,
      icon: 'camera',
      disabled: !state.screenToolAvailable,
      reason: off,
    },
    {
      kind: 'action',
      id: 'quick.clipboard',
      label: labels.quickClipboard,
      icon: 'clipboard',
      disabled: !state.clipboardToolAvailable,
      reason: off,
    },
    { kind: 'action', id: 'quick.mind', label: labels.quickMind, icon: 'brain' },
    { kind: 'action', id: 'day.review', label: labels.dayReview, icon: 'book' },
  ];
  const items: MenuItem[] = [
    {
      kind: 'action',
      id: 'say',
      label: labels.saySomething,
      icon: 'message',
      disabled: state.thinking,
    },
    {
      kind: 'toggle',
      id: 'mic',
      label: state.voiceOn ? labels.micOff : labels.micOn,
      icon: state.voiceOn ? 'mic' : 'micOff',
      on: state.voiceOn,
    },
    {
      kind: 'toggle',
      id: 'textChat',
      label: state.textChat ? labels.textChatOff : labels.textChatOn,
      icon: 'keyboard',
      on: state.textChat,
    },
    { kind: 'action', id: 'pet', label: labels.petting, icon: 'hand' },
    sep('s1'),
    { kind: 'group', id: 'quick', label: labels.quickActions, items: quick },
  ];
  if (state.motionGroups.length > 0) {
    items.push({
      kind: 'group',
      id: 'motions',
      label: labels.animations,
      items: state.motionGroups.map((group) => ({
        kind: 'action' as const,
        id: `motion:${group}`,
        label: group,
        icon: 'play',
      })),
    });
  }

  items.push(
    {
      kind: 'group',
      id: 'proactivity',
      label: labels.proactivity,
      items: [
        {
          kind: 'action',
          id: 'sleep',
          label: state.isSleeping ? labels.wake : labels.sleep,
          icon: 'moon',
        },
        {
          kind: 'action',
          id: 'speakgap.cycle',
          label: labels.speakGap.replace('{n}', String(state.speakGapMin)),
          icon: 'message',
        },
        {
          kind: 'toggle',
          id: 'vision.toggle',
          label: state.visionOn ? labels.visionOff : labels.visionOn,
          icon: 'eye',
          on: state.visionOn,
        },
        {
          kind: 'action',
          id: 'vision.interval',
          label: labels.visionEvery.replace('{n}', String(state.visionIntervalSec)),
          icon: 'clock',
        },
        {
          kind: 'action',
          id: 'vision.threshold',
          label: labels.visionThreshold.replace('{n}', String(state.visionThreshold)),
          icon: 'clock',
        },
        {
          kind: 'toggle',
          id: 'telemetry.toggle',
          label: state.telemetryOn ? labels.telemetryOff : labels.telemetryOn,
          icon: 'activity',
          on: state.telemetryOn,
        },
        {
          kind: 'action',
          id: state.focusActive ? 'focus.stop' : 'focus.start',
          label: state.focusActive ? labels.focusStop : labels.focusStart,
          icon: 'timer',
        },
      ],
    },
    { kind: 'action', id: 'hud.state', label: labels.hud, icon: 'activity', },
    { kind: 'group', id: 'scenarios', label: labels.scenariosLabel || 'Scenarios', items: (state.scenarios || []).slice(0, SCENARIO_MENU_LIMIT).map((s) => ({ kind: 'action' as const, id: `scenario:run:${s.id}`, label: `${s.name} «${s.trigger}»`, icon: 'zap', disabled: !s.enabled })) },
    {
      kind: 'toggle',
      id: 'eyeTracking',
      label: state.eyeTracking ? labels.eyeTrackingOff : labels.eyeTrackingOn,
      icon: 'eye',
      on: state.eyeTracking,
    },
    {
      kind: 'toggle',
      id: 'clickThrough',
      label: state.clickThrough ? labels.clickThroughOff : labels.clickThroughOn,
      icon: state.clickThrough ? 'cursor' : 'eye',
      on: state.clickThrough,
    },
    {
      kind: 'toggle',
      id: 'alwaysOnTop',
      label: state.alwaysOnTop ? labels.pinOff : labels.pinOn,
      icon: state.alwaysOnTop ? 'pin' : 'pinOff',
      on: state.alwaysOnTop,
    },
    sep('s2'),
    {
      kind: 'group',
      id: 'size',
      label: labels.sizeLabel,
      items: (['small', 'medium', 'large'] as const).map((preset) => ({
        kind: 'toggle' as const,
        id: `size:${preset}`,
        label:
          preset === 'small' ? labels.sizeSmall : preset === 'medium' ? labels.sizeMedium : labels.sizeLarge,
        icon: 'size',
        on: state.petSize === preset,
      })),
    },
    sep('s3'),
    { kind: 'action', id: 'close', label: labels.close, icon: 'close' },
  );

  return items;
}


export function flattenMenu(items: MenuItem[]): MenuItem[] {
  return items.flatMap((item) => (item.kind === 'group' ? [item, ...flattenMenu(item.items)] : [item]));
}


export function menuActionIds(items: MenuItem[]): string[] {
  return flattenMenu(items)
    .filter((i) => i.kind === 'action' || i.kind === 'toggle')
    .map((i) => (i as { id: string }).id);
}
