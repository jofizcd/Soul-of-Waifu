import type { StageSessionState, Arc, Beat } from '../schema/contracts';
import { SPINE_WINDOW, BEAT_CHRONICLE_LIMIT } from '../schema/constants';
import { parseItemCondition, evaluateCondition } from './manual';
import { fuzzyFindName, type Diagnostic } from '../../utils/stage-tags';
export function spineBeats(session: StageSessionState): Beat[] {
  return (session.storyArcs || [])
    .flatMap((a: Arc) => a?.beats || [])
    .filter((b) => b.status === 'active');
}
export function currentBeat(session: StageSessionState): Beat | undefined {
  return spineBeats(session)[0];
}
export function beatChronicle(session: StageSessionState): Beat[] {
  return session.beatChronicle || [];
}
function detachBeat(session: StageSessionState, beat: Beat): void {
  const arcs: Arc[] = session.storyArcs || [];
  const next: Arc[] = [];
  for (const arc of arcs) {
    if (!arc) continue;
    const kept = (arc.beats || []).filter((b) => b !== beat);
    if (kept.length > 0) next.push({ ...arc, beats: kept });
  }
  session.storyArcs = next;
}
function archive(session: StageSessionState, beat: Beat): void {
  const entry: Beat = {
    id: beat.id,
    text: beat.text,
    kind: beat.kind,
    status: beat.status,
    auto: beat.auto,
    act: beat.act,
    reachedAt: beat.reachedAt,
  };
  const next = [...beatChronicle(session), entry].slice(-BEAT_CHRONICLE_LIMIT);
  session.beatChronicle = next;
}
function findBeat(session: StageSessionState, ref: string): Beat | null {
  const ref_ = (ref || '').trim();
  if (!ref_) return null;
  const live = spineBeats(session);
  const exact = live.find((b) => b.id === ref_);
  if (exact) return exact;
  const { name } = fuzzyFindName(ref_, live.map((b) => b.text));
  if (!name) return null;
  return live.find((b) => b.text === name) || null;
}
export function reachBeat(session: StageSessionState, ref?: string): Beat | null {
  const beat = ref ? findBeat(session, ref) : currentBeat(session);
  if (!beat) return null;
  beat.status = 'reached';
  beat.reachedAt = session.turnNumber ?? session.turnCounter;
  detachBeat(session, beat);
  archive(session, beat);
  return beat;
}
export function skipBeat(session: StageSessionState, ref?: string): Beat | null {
  const beat = ref ? findBeat(session, ref) : currentBeat(session);
  if (!beat) return null;
  beat.status = 'skipped';
  beat.reachedAt = session.turnNumber ?? session.turnCounter;
  detachBeat(session, beat);
  archive(session, beat);
  return beat;
}
export function evaluateSpineConditions(session: StageSessionState): number {
  const report = (code: string, message: string, raw: string) => {
    const already = (session.diagnostics || []).some((d) => d.code === code && d.message === message);
    if (already) return;
    session.diagnostics = ([
      ...(session.diagnostics || []),
      {
        id: `diag_spine_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        turn: session.turnNumber ?? session.turnCounter ?? 0,
        level: 'warn',
        code: code as any,
        message,
        raw,
        toast: false,
      },
    ] as Diagnostic[]).slice(-100);
  };

  for (const beat of spineBeats(session)) {
    if (!beat.condition) continue;
    const cond = parseItemCondition(beat.condition);
    if (!cond) {
      report(
        'SPINE_CONDITION_INVALID',
        `Milestone "${beat.text}" has an unreadable condition ("${beat.condition}") and is blocking the story. Correct it, or skip the beat.`,
        beat.condition,
      );
      return 0;
    }
    if (evaluateCondition(session, cond)) {
      reachBeat(session, beat.id);
      return 1;
    }
    report(
      'SPINE_BEAT_BLOCKED',
      `Milestone "${beat.text}" is waiting on "${beat.condition}", which nothing in this campaign can satisfy. The story cannot move past it until the condition holds, or the beat is skipped.`,
      beat.condition,
    );
    return 0;
  }
  return 0;
}


export function spineNeedsDraft(session: StageSessionState): boolean {
  return spineBeats(session).length < SPINE_WINDOW;
}


export function appendSpineBeat(
  session: StageSessionState,
  text: string,
  kind: Beat['kind'],
  stamp: number,
  index: number,
): Beat {
  const beat: Beat = {
    id: `auto_${stamp}_${index}`,
    text,
    kind: kind || 'discovery',
    status: 'active',
    auto: true,
  };
  const arcs: Arc[] = session.storyArcs || [];
  const host = arcs.find((a) => a && (a.beats || []).some((b) => b.status === 'active'));
  if (host) {
    host.beats = [...(host.beats || []), beat];
    session.storyArcs = arcs;
    return beat;
  }
  session.storyArcs = [...arcs, { id: 'arc_spine', title: '', description: '', beats: [beat] }];
  return beat;
}


export function appendDirectorArc(session: StageSessionState, arc: Arc): boolean {
  if (!arc || !Array.isArray(arc.beats) || arc.beats.length === 0) return false;
  const arcs = session.storyArcs || [];
  const activeArcs = arcs.filter((a) => a && (a.beats || []).some((b) => b.status === 'active'));
  session.storyArcs = [...activeArcs.slice(-3), arc];
  session.revision += 1;
  return true;
}
