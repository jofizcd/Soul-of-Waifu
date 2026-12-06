import {
  LOUNGE_SCHEMA_VERSION,
  defaultRoomSettings,
  type LoungeParticipant,
  type LoungeRelation,
  type LoungeRoomSettings,
  type SoulLoungeRoom,
} from './lounge-contracts';

export interface NormalizedLoungeRoom {
  room: SoulLoungeRoom;
  migrated: boolean;
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function finiteInt(value: unknown, fallback: number, min: number, max: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function normalizeParticipant(raw: any): LoungeParticipant | null {
  if (!raw || typeof raw !== 'object') return null;
  const characterId = asString(raw.characterId || raw.id).trim();
  const alias = asString(raw.alias || raw.snapshot?.name || characterId).trim();
  if (!characterId || !alias) return null;
  const snapshotName = asString(raw.snapshot?.name || alias).trim() || alias;
  return {
    ...raw,
    characterId,
    alias,
    joinedAt: Number.isFinite(Number(raw.joinedAt)) ? Number(raw.joinedAt) : Date.now(),
    publicBlurb: asString(raw.publicBlurb).slice(0, 240),
    aliases: Array.isArray(raw.aliases)
      ? raw.aliases.map((a: unknown) => asString(a).trim()).filter(Boolean).slice(0, 8)
      : undefined,
    muted: !!raw.muted,
    mutedSince: Number.isFinite(Number(raw.mutedSince)) ? Number(raw.mutedSince) : undefined,
    missedWindows: Array.isArray(raw.missedWindows)
      ? raw.missedWindows
          .filter((w: any) => Number.isFinite(Number(w?.from)) && Number.isFinite(Number(w?.to)))
          .map((w: any) => ({ from: Number(w.from), to: Number(w.to) }))
          .slice(-20)
      : undefined,
    providerOverride: asString(raw.providerOverride).trim() || undefined,
    providerAtInvite: asString(raw.providerAtInvite).trim() || undefined,
    voiceOverride: asString(raw.voiceOverride).trim() || undefined,
    snapshot: {
      name: snapshotName,
      avatarUrl: asString(raw.snapshot?.avatarUrl).trim() || undefined,
    },
  };
}

function normalizeRelation(raw: any): LoungeRelation | null {
  if (!raw || typeof raw !== 'object') return null;
  const fromAlias = asString(raw.fromAlias).trim();
  const toAlias = asString(raw.toAlias).trim();
  if (!fromAlias || !toAlias || fromAlias === toAlias) return null;
  const sentiment = ['warm', 'neutral', 'tense', 'rival', 'curious'].includes(raw.sentiment)
    ? raw.sentiment
    : 'neutral';
  return {
    fromAlias,
    toAlias,
    sentiment,
    note: asString(raw.note).trim().slice(0, 120),
    updatedAt: Number.isFinite(Number(raw.updatedAt)) ? Number(raw.updatedAt) : Date.now(),
  };
}

function normalizeSettings(raw: any): LoungeRoomSettings {
  const source = raw && typeof raw === 'object' ? raw : {};
  const base = defaultRoomSettings();
  const legacyMaxReplies = Number(source?.autoTurns?.maxChain);
  const maxSentences = Number(source?.replyStyle?.maxSentences);
  return {
    localOnly: !!source.localOnly,
    autoSeries: {
      maxReplies: finiteInt(
        source?.autoSeries?.maxReplies ?? legacyMaxReplies,
        base.autoSeries.maxReplies,
        1,
        50,
      ),
    },
    replyStyle: {
      maxSentences: finiteInt(maxSentences, base.replyStyle.maxSentences, 1, 6),
    },
    roomStyle: asString(source.roomStyle).trim() || undefined,
    rules: asString(source.rules).trim() || undefined,
    temperature: Number.isFinite(Number(source.temperature))
      ? Math.max(0, Math.min(2, Number(source.temperature)))
      : undefined,
  };
}

export class LoungeSchemaTooNewError extends Error {
  constructor(public readonly version: number) {
    super(`LOUNGE_SCHEMA_TOO_NEW:${version}`);
    this.name = 'LoungeSchemaTooNewError';
  }
}

export function normalizeLoungeRoom(raw: any): NormalizedLoungeRoom {
  if (!raw || typeof raw !== 'object') throw new Error('LOUNGE_ROOM_BAD_DATA');
  const version = Number(raw.schemaVersion ?? 1);
  if (Number.isFinite(version) && version > LOUNGE_SCHEMA_VERSION) {
    throw new LoungeSchemaTooNewError(version);
  }
  const participants = Array.isArray(raw.participants)
    ? raw.participants.map(normalizeParticipant).filter((p: LoungeParticipant | null): p is LoungeParticipant => !!p)
    : [];
  if (participants.length < 2) throw new Error('LOUNGE_ROOM_NO_PARTICIPANTS');
  const relations = Array.isArray(raw.relations)
    ? raw.relations.map(normalizeRelation).filter((r: LoungeRelation | null): r is LoungeRelation => !!r).slice(0, 32)
    : [];
  const now = Date.now();
  const room: SoulLoungeRoom = {
    ...raw,
    schemaVersion: LOUNGE_SCHEMA_VERSION,
    id: asString(raw.id).trim(),
    title: asString(raw.title).trim() || participants.map((p: LoungeParticipant) => p.alias).join(', ').slice(0, 80) || 'Soul Lounge',
    topic: asString(raw.topic).trim() || undefined,
    participants,
    relations,
    settings: normalizeSettings(raw.settings),
    createdAt: Number.isFinite(Number(raw.createdAt)) ? Number(raw.createdAt) : now,
    updatedAt: Number.isFinite(Number(raw.updatedAt)) ? Number(raw.updatedAt) : now,
    lastMessageSnippet: asString(raw.lastMessageSnippet).trim() || undefined,
    avatarUrl: asString(raw.avatarUrl).trim() || undefined,
    wallpaper: asString(raw.wallpaper).trim() || undefined,
    wallpaperOpacity: Number.isFinite(Number(raw.wallpaperOpacity))
      ? Math.max(10, Math.min(100, Number(raw.wallpaperOpacity)))
      : undefined,
  };
  if (!room.id) throw new Error('LOUNGE_ROOM_BAD_ID');
  return {
    room,
    migrated: version < LOUNGE_SCHEMA_VERSION
      || !raw.settings?.autoSeries
      || sourceHadLegacyTurnSettings(raw.settings),
  };
}

function sourceHadLegacyTurnSettings(settings: any): boolean {
  return !!settings && (
    Object.prototype.hasOwnProperty.call(settings, 'turnMode')
    || Object.prototype.hasOwnProperty.call(settings, 'defaultResponders')
    || Object.prototype.hasOwnProperty.call(settings, 'autoTurns')
  );
}
