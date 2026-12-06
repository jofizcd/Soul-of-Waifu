import { settingsStore } from '../../stores/settings.svelte';
import { countTokensHeuristic } from './budget';
import { MAX_LORE_TOKENS_BUDGET } from '../schema/constants';
import { type StagePromptStrings } from '../../i18n/stage_prompt';
import { fillDiagTemplate } from '../../i18n/stage_diag';
function stemWord(word: string): string {
  const w = word.toLowerCase().trim();
  if (w.length <= 3) return w;
  const ruStem = w.replace(/(ами|ями|ому|ему|ого|его|ыми|ими|ах|ях|ов|ев|ей|ом|ем|ам|ям|ой|ей|ий|ый|ая|яя|ое|ее|ые|ие|и|ы|а|я|у|ю|е|о)$/i, '');
  if (ruStem.length >= 3) return ruStem;
  const enStem = w.replace(/(ing|tion|ment|ness|ies|es|ed|s)$/i, '');
  return enStem.length >= 3 ? enStem : w;
}
export function extractProbeStems(text: string): Set<string> {
  const tokens = (text || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 3);
  const stems = new Set<string>();
  for (const t of tokens) {
    stems.add(t);
    stems.add(stemWord(t));
  }
  return stems;
}
export function buildStageLoreTriggered(
  selectedIds: string[] | undefined,
  probeText: string,
  P: StagePromptStrings,
  tokenBudget = MAX_LORE_TOKENS_BUDGET,
): string {
  if (!selectedIds || selectedIds.length === 0) return '';
  const probeStems = extractProbeStems(probeText);
  const lorebooks = settingsStore.userData?.lorebooks || {};
  const triggeredEntries: Array<{ name: string; content: string }> = [];
  let budgetUsed = 0;
  for (const id of selectedIds) {
    const book = lorebooks[id];
    if (!book || !Array.isArray(book.entries)) continue;
    for (const entry of book.entries) {
      if (entry.enabled === false || !entry.content) continue;
      const isAlways =
        entry.constant === true ||
        entry.always_active === true ||
        entry.trigger_type === 'always_on';
      const keys: string[] = Array.isArray(entry.keys)
        ? entry.keys
        : Array.isArray(entry.key)
          ? entry.key
          : [];
      let matched = isAlways;
      if (!matched && keys.length > 0) {
        for (const rawKey of keys) {
          const keyNorm = (rawKey || '').trim().toLowerCase();
          if (!keyNorm) continue;
          if (probeStems.has(keyNorm) || probeStems.has(stemWord(keyNorm))) {
            matched = true;
            break;
          }
        }
      }
      if (matched) {
        const cost = countTokensHeuristic(entry.content);
        if (budgetUsed + cost <= tokenBudget) {
          triggeredEntries.push({
            name: entry.name || entry.comment || 'Lore',
            content: entry.content.trim(),
          });
          budgetUsed += cost;
        }
      }
    }
  }
  if (triggeredEntries.length === 0) return '';
  const formatted = triggeredEntries
    .map((e) => `### ${e.name}\n${e.content}`)
    .join('\n\n');

  return `${P.loreHeader || 'World lore:'}\n${formatted}`;
}
