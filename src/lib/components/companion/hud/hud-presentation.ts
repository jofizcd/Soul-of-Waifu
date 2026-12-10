import { analyzeCompanionUserText, type CompanionSenseDiagnostics } from '../../../agents/soul-sense';
import type { CompanionHudCopy } from '../../../i18n/companion-hud';
import type { CompanionEvent } from '../../../stores/companion-events.svelte';
import type { CompanionDecisionTrace } from '../../../stores/companion.svelte';
import type { ThoughtEntry } from '../../../stores/companion-scratchpad.svelte';

function label<T extends Record<string, string>>(labels: T, key: string | undefined, fallback: string): string {
  return key && Object.hasOwn(labels, key) ? labels[key as keyof T] : fallback;
}

export function topicLabel(copy: CompanionHudCopy, topic: string): string {
  return topic.startsWith('app:')
    ? label(copy.apps, topic.slice(4), copy.apps.unknown)
    : label(copy.topics, topic, copy.topics.other);
}

export function focusExplanation(copy: CompanionHudCopy, focus: CompanionSenseDiagnostics['focus']) {
  if (!focus) return { title: copy.noFocus, detail: copy.noFocusDetail };
  if (focus.status === 'expired') return { title: copy.noFocus, detail: copy.contextExpired };
  if (focus.status === 'cleared' || focus.status === 'superseded') return { title: copy.noFocus, detail: copy.contextCleared };
  if (focus.kind === 'observed_activity') return { title: copy.noFocus, detail: copy.foregroundOnly, app: copy.apps[focus.foreground ?? 'unknown'] };
  if (focus.kind === 'unknown') return { title: copy.noFocus, detail: copy.unclear };
  const title = topicLabel(copy, focus.topic);
  return {
    title,
    detail: focus.progress === 'plan_cancelled' ? copy.planCancelled
      : focus.outcome === 'success' ? copy.outcomeOK
      : focus.outcome === 'failure' ? copy.outcomeFail
        : focus.progress === 'attempt_reported' ? copy.attemptReported
        : focus.kind === 'declared_goal' ? copy.declared : copy.pendingResult,
  };
}

export function decisionExplanation(copy: CompanionHudCopy, trace: CompanionDecisionTrace) {
  const reason = trace.suppressed || trace.gate;
  const title = trace.spoke ? copy.spoke
    : reason === 'initiative-silent' && trace.action === 'micro_react' ? copy.reaction
      : reason === 'initiative-silent' && trace.action === 'inner_thought' ? copy.thought : copy.silent;
  const trigger = trace.initiativeReason ?? trace.trigger.split(' [', 1)[0];
  return {
    title,
    reason: label(copy.reason, reason, ''),
    trigger: label(copy.candidate, trigger, ''),
    topic: trace.topic ? topicLabel(copy, trace.topic) : undefined,
  };
}

function toolLabel(copy: CompanionHudCopy, id?: string): string {
  return label(copy.tools, id, copy.unknownTool);
}

export function noteText(copy: CompanionHudCopy, note: ThoughtEntry): string {
  if (note.origin !== 'tool') return note.text;
  const match = /^(\w+) (→|failed:)(.*)$/s.exec(note.text);
  if (!match) return copy.noteTool;
  const [, id, marker, value] = match;
  const result = marker === 'failed:' ? copy.toolFailed
    : value.trim() === 'needs better arguments' ? copy.toolInvalid : copy.toolDone;
  return result + ' · ' + toolLabel(copy, id);
}

interface ActivityEntry {
  key: string;
  ts: number;
  tone: 'context' | 'action' | 'schedule' | 'conversation';
  title: string;
  detail?: string;
  count: number;
}

export function activityEntries(history: CompanionEvent[], copy: CompanionHudCopy): ActivityEntry[] {
  const rows: ActivityEntry[] = [];
  for (const [index, event] of history.entries()) {
    const signal = event.observation?.signal;
    const push = (tone: ActivityEntry['tone'], title: string, detail?: string, group?: string) => {
      const key = group ?? title;
      const previous = rows.at(-1);
      if (group && previous?.key === group && event.ts >= previous.ts && event.ts - previous.ts < 30_000) {
        rows[rows.length - 1] = { key, ts: event.ts, tone, title, detail, count: previous.count + 1 };
      } else {
        rows.push({ key, ts: event.ts, tone, title, detail, count: 1 });
      }
    };
    switch (signal?.kind) {
      case 'foreground':
        push('context', copy.windowChanges, copy.latestWindow + ' · ' + copy.apps[signal.category ?? 'unknown'], 'window');
        continue;
      case 'user-message': {
        const analysis = analyzeCompanionUserText(signal.text ?? '');
        const topic = analysis.completion ?? analysis.failure ?? analysis.attempt ?? analysis.goal;
        const title = analysis.correction ? (analysis.correction.kind === 'preference' ? copy.eventPreference : copy.eventCorrection)
          : analysis.cancellation ? copy.eventCancellation
            : analysis.completion ? copy.eventSuccess
              : analysis.failure ? copy.eventFailure
                : analysis.attempt ? copy.eventAttempt
                  : analysis.goal ? copy.eventGoal
                    : signal.fromVoice ? copy.voice : copy.text;
        push('conversation', title, topic ? topicLabel(copy, topic.topic) : undefined);
        continue;
      }
      case 'result':
        if (typeof signal.succeeded !== 'boolean') continue;
        push('action', signal.succeeded ? copy.toolDone : copy.toolFailed, toolLabel(copy, signal.tool));
        continue;
      case 'tool-attempt':
        // A result is sufficient when the attempt has already ended.
        if (!history.slice(index + 1).some((next) => next.turn === event.turn &&
          next.observation?.signal.kind === 'result' && next.observation.signal.tool === signal.tool)) {
          push('action', copy.toolStarted, toolLabel(copy, signal.tool), 'attempt:' + signal.tool);
        }
        continue;
      case 'vision-change':
        push('context', copy.screenChanged, copy.screenChangeDetail, 'image');
        continue;
      case 'vision-observation':
        push('context', copy.screenReviewed);
        continue;
      case 'speech':
        push('conversation', copy.reply);
        continue;
      case 'schedule':
        if (signal.subject === 'focus') push('schedule', copy.focusTimer);
        else if (!history.slice(index + 1).some((next) => next.type === 'reminder.fired' && next.ts - event.ts < 1000)) {
          push('schedule', copy.reminder);
        }
        continue;
    }
    switch (event.type) {
      case 'user.spoke':
        if (!history.slice(index + 1).some((next) => next.ts - event.ts < 5000 &&
          next.observation?.signal.kind === 'user-message' && next.observation.signal.fromVoice)) push('conversation', copy.voice);
        break;
      case 'user.clicked': push('conversation', copy.clicked, undefined, 'clicked'); break;
      case 'user.interrupted': push('conversation', copy.interrupted); break;
      case 'idle.away': push('context', copy.away); break;
      case 'idle.return': push('context', copy.returned); break;
      case 'reminder.fired': push('schedule', copy.reminder, event.detail); break;
      case 'dream.dreamt': push('conversation', copy.dream); break;
      case 'dream.told': push('conversation', copy.dreamTold); break;
      case 'tool.result': {
        const match = /^(?:ran (\w+) |(\w+) (failed\b|declined\b|refused\b|denied\b))/.exec(event.detail);
        if (!match) {
          if (/: \d+\/\d+$/.test(event.detail)) push('schedule', copy.scenario, event.detail.slice(0, event.detail.lastIndexOf(':')));
          break;
        }
        const id = match[1] || match[2];
        const denied = !!match[3] && match[3] !== 'failed';
        const hasObservation = history.some((next) => next.turn === event.turn && Math.abs(next.ts - event.ts) < 1000 &&
          next.observation?.signal.kind === 'result' && next.observation.signal.tool === id);
        if (denied || !hasObservation) {
          push('action', denied ? copy.toolDenied : match[1] ? copy.toolDone : copy.toolFailed, toolLabel(copy, id));
        }
        break;
      }
    }
  }
  return rows.reverse().slice(0, 40);
}

