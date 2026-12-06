import type { SoulStageScene, StageSessionState } from '../schema/contracts';
import { isTauri, exportSoulStage, importSoulStage } from '../../ipc';
import { pickSavePath } from '../../utils/fileDialog';
import { saveExportedText } from '../../utils/saveExport';
import { migrateSceneV1toV2, migrateSessionV3toV5 } from '../schema/migrations';
import { readWorldFacts } from '../schema/world-facts';
import { fillDiagTemplate } from '../../i18n/stage_diag';
import { gearMechanics } from '../prompt/sections';
import { i18n } from '../../i18n/translations.svelte';
import { appLogger } from '../../utils/logger';
export const STAGE_PACKAGE_FORMAT = 'soul-stage-package';
export const STAGE_PACKAGE_VERSION = 1;
export interface StagePackage {
  scene: SoulStageScene;
  session?: StageSessionState;
}
function isPlainObject(raw: unknown): raw is Record<string, unknown> {
  return !!raw && typeof raw === 'object' && !Array.isArray(raw);
}
function requireScene(raw: unknown): SoulStageScene {
  if (!isPlainObject(raw)) throw new Error(i18n.t.stage.badFile);
  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  if (!id || !title) throw new Error(i18n.t.stage.badFile);
  return migrateSceneV1toV2(raw);
}
function requireSession(raw: unknown, scene: SoulStageScene): StageSessionState | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (!isPlainObject(raw)) throw new Error(i18n.t.stage.badFile);
  const session = migrateSessionV3toV5(raw, scene);
  session.sceneId = scene.id;
  return session;
}
function unwrapPackage(raw: unknown): { scene: unknown; session?: unknown } {
  if (isPlainObject(raw) && (raw.format === STAGE_PACKAGE_FORMAT || isPlainObject(raw.scene))) {
    if (raw.version !== undefined && raw.version !== STAGE_PACKAGE_VERSION) {
      throw new Error(
        fillDiagTemplate(i18n.t.stage.packageVersionMismatch, {
          expected: String(STAGE_PACKAGE_VERSION),
          found: String(raw.version),
        }),
      );
    }    return { scene: raw.scene, session: raw.session };
  }
  return { scene: raw };
}
function safeFileStem(title: string): string {
  const stem = title.replace(/[^a-zA-Z0-9_\-\u0400-\u04FF]/g, '_').slice(0, 80);
  return stem || 'soul_stage';
}
export async function exportScenePackage(
  scene: SoulStageScene,
  session?: StageSessionState | null,
  targetPath?: string
): Promise<string | null> {
  const realScene = requireScene(scene);
  const realSession = session ? requireSession(session, realScene) : undefined;
  const suggested = `${safeFileStem(realScene.title)}.soul_stage`;

  if (isTauri()) {
    let path = targetPath;
    if (!path) {
      const picked = await pickSavePath({
        title: i18n.t.stage.exportPackage,
        defaultPath: suggested,
        filters: [{ name: 'Soul Stage (.soul_stage)', extensions: ['soul_stage'] }],
      });
      if (!picked) return null;
      path = picked;
    }
    return await exportSoulStage(
      JSON.stringify(realScene),
      realSession ? JSON.stringify(realSession) : null,
      path
    );
  }

  const bundle = {
    format: STAGE_PACKAGE_FORMAT,
    version: STAGE_PACKAGE_VERSION,
    exported_at: new Date().toISOString(),
    scene: realScene,
    session: realSession ?? null,
  };
  const fileName = `${safeFileStem(realScene.title)}.soul_stage.json`;
  return await saveExportedText(fileName, JSON.stringify(bundle, null, 2), {
    title: i18n.t.stage.exportPackage,
    filterName: 'Soul Stage JSON',
    extensions: ['json'],
    mime: 'application/json',
  });
}


export async function importScenePackage(fileSource: string | File): Promise<StagePackage> {
  if (typeof fileSource === 'string') {
    const trimmed = fileSource.trimStart();
    const looksLikeJson = trimmed.startsWith('{') || trimmed.startsWith('[');
    if (!looksLikeJson && isTauri()) {
      const pkg = await importSoulStage(fileSource);
      const scene = requireScene(pkg?.scene);
      return { scene, session: requireSession(pkg?.session, scene) };
    }
  }

  let parsed: unknown;
  if (fileSource instanceof File) {
    if (/\.soul_stage$/i.test(fileSource.name) && !/\.json$/i.test(fileSource.name)) {
      throw new Error(i18n.t.stage.zipNeedsDesktop);
    }
    try {
      parsed = JSON.parse(await fileSource.text());
    } catch {
      throw new Error(i18n.t.stage.badJson);
    }
  } else {
    try {
      parsed = JSON.parse(fileSource);
    } catch {
      throw new Error(i18n.t.stage.badJson);
    }
  }

  const { scene: rawScene, session: rawSession } = unwrapPackage(parsed);
  const scene = requireScene(rawScene);
  return { scene, session: requireSession(rawSession, scene) };
}


export function exportSessionToMarkdown(scene: SoulStageScene, session: StageSessionState): string {
  const lines: string[] = [
    `# Soul Stage Chronicle: ${scene.title}`,
    `*Generated on ${new Date().toLocaleString()}*`,
    '',
    `**Location:** ${session.worldState.location} | **Time:** ${session.worldState.timeOfDay} | **Weather:** ${session.worldState.weather}`,
    '',
  ];

  if (session.summary?.text) {
    lines.push('## Story Summary', session.summary.text, '');
  }

  if (readWorldFacts(session).length > 0) {
    lines.push('## World Facts');
    for (const f of readWorldFacts(session)) {
      lines.push(`- **${f.key}:** ${f.value}`);
    }
    lines.push('');
  }

  const liveClocks = (session.activeClocks || []).filter((c) => c.is_active !== false);
  const closedClocks = (session.activeClocks || []).length - liveClocks.length;
  if (liveClocks.length > 0 || closedClocks > 0) {
    lines.push('## Danger Clocks');
    for (const c of liveClocks) lines.push(`- **${c.name}:** ${c.filled}/${c.segments}${c.finisher ? ` — ${c.finisher}` : ''}`);
    if (closedClocks > 0) lines.push(`- (${closedClocks} earlier threats resolved)`);
    lines.push('');
  }

  if ((session.activeQuests || []).length > 0) {
    lines.push('## Quests');
    for (const q of session.activeQuests) {
      const gate = q.requiresItem ? ` — *requires "${q.requiresItem}"*` : '';
      lines.push(`- **${q.title}** [${q.status}]${gate}${q.description ? `: ${q.description}` : ''}`);
      for (const o of q.objectives || []) lines.push(`  - [${o.completed ? 'x' : ' '}] ${o.text}`);
    }
    lines.push('');
  }

  const passed = (session.beatChronicle || []).filter((b) => b.status === 'reached');
  if (passed.length > 0) {
    lines.push('## Milestones');
    for (const b of passed) lines.push(`- ${b.text}`);
    lines.push('');
  }

  if ((session.playerInventory || []).length > 0) {
    lines.push('## Inventory');
    for (const i of session.playerInventory) {
      const bits = [`x${i.quantity}`, i.category];
      if (i.slot) bits.push(`slot: ${i.slot}`);
      if (i.equipped) bits.push('equipped');
      if (typeof i.charges === 'number') bits.push(`charges: ${i.charges}`);
      if (typeof i.rechargeTurns === 'number') bits.push(`recharge: ${i.rechargeTurns} turn(s)`);
      if (typeof i.rechargeIn === 'number' && i.rechargeIn > 0) bits.push(`recharging in ${i.rechargeIn}`);
      if (i.useEffect) bits.push(`use: ${i.useEffect}`);
      if (i.requiresItem) bits.push(`requires: ${i.requiresItem}`);
      const mech = gearMechanics(i as any);
      if (mech) bits.push(`mechanics:${mech}`);
      if (i.tags?.length) bits.push(`tags: ${i.tags.join(', ')}`);
      lines.push(`- **${i.name}** (${bits.join(', ')})${i.description ? ` — ${i.description}` : ''}`);
    }
    lines.push('');
  }

  const npcs = (session.npcs || []).filter((n) => n.active !== false);
  if (npcs.length > 0) {
    lines.push('## Cast');
    for (const n of npcs) {
      const bits = [n.archetype, n.position].filter(Boolean).join(', ');
      const notes = (n.notes || []).filter(Boolean);
      lines.push(`- **${n.name}**${bits ? ` (${bits})` : ''}${notes.length > 0 ? `\n  - ${notes.join(' ')}` : ''}`);
    }
    lines.push('');
  }

  const actors = Object.values(session.actors || {});
  if (actors.length > 0) {
    lines.push('## Party');
    for (const a of actors) {
      const held = a.inventory || [];
      lines.push(
        `- **${a.displayName}** — ${a.hp}/${a.maxHp} HP` +
        `${a.down ? ' (DOWN)' : a.left ? ' (left the party)' : ''}` +
        `${a.statuses?.length ? `; statuses: ${a.statuses.map((s) => s.name).join(', ')}` : ''}` +
        `${held.length > 0 ? `\n  - carries: ${held.map((i) => `${i.name}${i.equipped ? ' (in hand)' : ''}`).join(', ')}` : ''}` +
        `${a.stageMemory ? `\n  - remembers: ${String(a.stageMemory).slice(0, 300)}` : ''}`,
      );
    }
    lines.push('');
  }

  const skillEntries = Object.entries(session.playerSkills || {});
  if (skillEntries.length > 0) {
    lines.push('## Hero Skills');
    lines.push(skillEntries.map(([k, v]) => `- ${k}: ${v}`).join('\n'), '');
  }

  if ((session.playerStatuses || []).length > 0) {
    lines.push('## Statuses');
    lines.push(session.playerStatuses.map((s) => `- ${s.name}${s.turns !== null ? ` (${s.turns})` : ''}`).join('\n'), '');
  }

  const trackers = session.customResources || [];
  if (trackers.length > 0) {
    lines.push('## Trackers');
    lines.push(trackers.map((r) => `- ${r.name}: ${r.value}${r.max != null ? `/${r.max}` : ''}`).join('\n'), '');
  }

  if ((session.factions || []).length > 0) {
    lines.push('## Factions & Reputation');
    for (const f of session.factions!) {
      lines.push(`- **${f.name}** [${f.standing || 'neutral'}] (Reputation: ${f.reputation >= 0 ? '+' : ''}${f.reputation})${f.description ? `: ${f.description}` : ''}`);
    }
    lines.push('');
  }

  if ((session.abilities || []).length > 0) {
    lines.push('## Abilities & Perks');
    for (const a of session.abilities!) {
      const cd = a.cooldownTurns > 0 ? ` [Cooldown: ${a.currentCooldown ?? 0}/${a.cooldownTurns} turns]` : ' [Passive/At-will]';
      lines.push(`- **${a.name}** (${a.category})${cd}${a.description ? `: ${a.description}` : ''}`);
    }
    lines.push('');
  }

  if ((session.relations || []).length > 0) {
    lines.push('## Bonds');
    lines.push(session.relations.map((r) => `- ${r.from} → ${r.to}: ${r.value >= 0 ? `+${r.value}` : r.value}`).join('\n'), '');
  }

  const party = Object.values(session.actors || {});
  if (party.length > 0) {
    lines.push('## Party');
    for (const a of party) {
      const statuses = (a.statuses || []).map((s) => s.name).join(', ');
      lines.push(`- **${a.displayName}:** HP ${a.hp}/${a.maxHp}${statuses ? ` (${statuses})` : ''}`);
    }
    lines.push('');
  }

  if ((session.ledger || []).length > 0) {
    lines.push('## Chronicle');
    for (const e of session.ledger) lines.push(`- *T${e.turn}* [${e.kind}] ${e.text}`);
    lines.push('');
  }

  lines.push('## Dialogue & Narrative', '');
  for (const msg of session.chatLog || []) {
    if (msg.author === 'SYSTEM') continue;
    const author = msg.is_user ? 'Hero' : msg.author;
    const diceInfo = msg.dice_roll ? ` *[Roll: ${msg.dice_roll.notation} = ${msg.dice_roll.total}]*` : '';
    lines.push(`### ${author}${diceInfo}`);
    lines.push(msg.text, '');
  }

  return lines.join('\n');
}


export function logStagePackageFailure(action: 'export' | 'import', err: unknown): void {
  appLogger.error('Soul Stage', `Failed to ${action} stage package: ${String((err as Error)?.message || err).slice(0, 300)}`);
}


export async function saveSessionMarkdown(scene: SoulStageScene, session: StageSessionState): Promise<string | null> {
  const markdown = exportSessionToMarkdown(scene, session);
  const suggested = `${safeFileStem(scene.title)}.md`;

  return await saveExportedText(suggested, markdown, {
    title: i18n.t.stage.exportMdTitle,
    filterName: 'Markdown',
    extensions: ['md'],
    mime: 'text/markdown',
  });
}
