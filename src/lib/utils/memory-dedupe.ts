
const STOPWORDS = new Set([
  'и', 'в', 'во', 'на', 'с', 'со', 'к', 'ко', 'по', 'о', 'об', 'обо', 'за', 'из', 'от', 'до',
  'не', 'ни', 'но', 'а', 'или', 'что', 'это', 'как', 'у', 'же', 'бы', 'для', 'при', 'без',
  'над', 'под', 'про', 'через', 'между', 'она', 'он', 'они', 'его', 'ее', 'их', 'свой',
  'своя', 'свои', 'был', 'была', 'было', 'были', 'быть', 'есть', 'этот', 'эта', 'эти',
  'тот', 'та', 'те', 'мне', 'меня', 'мой', 'моя', 'мои', 'ты', 'тебя', 'твой', 'твоя',
  'твои', 'мы', 'нас', 'наш', 'наша', 'наши', 'вы', 'вас', 'ваш', 'ваша', 'ваши', 'себе',
  'себя', 'так', 'только', 'уже', 'еще', 'ещё', 'очень', 'все', 'всё', 'весь', 'вся',
  'после', 'перед', 'когда', 'где', 'кто', 'чем', 'чему', 'кого', 'кому', 'ним', 'ней',
  'нему', 'нее', 'неё', 'них', 'ними',
  'the', 'a', 'an', 'of', 'to', 'in', 'on', 'for', 'with', 'and', 'or', 'that', 'this',
  'these', 'those', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'it', 'its', 'as',
  'at', 'by', 'from', 'not', 'no', 'but', 'if', 'then', 'so', 'do', 'does', 'did', 'has',
  'have', 'had', 'will', 'would', 'can', 'could', 'should', 'may', 'might', 'must', 'i',
  'you', 'he', 'she', 'they', 'we', 'me', 'my', 'your', 'his', 'her', 'their', 'our', 'us',
  'them', 'about', 'into', 'over', 'under', 'after', 'before', 'between', 'when', 'where',
  'who', 'which', 'what', 'than', 'too', 'also', 'very', 'just', 'only', 'all', 'any',
  'some', 'more', 'most', 'other', 'another', 'same', 'own', 'self',
]);

function normalizeSpaces(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

export function memoryFactContent(text: string): string {
  return normalizeSpaces(
    String(text ?? '')
      .replace(/^\s*-\s*/, '')
      .replace(/^\*\*(?:debt|promise)\*\*\s*:\s*/i, '')
      .replace(/^\[(?:open|kept|broken)\]\s*/i, '')
      .replace(/^\[\d{4}-\d{2}-\d{2}\]\s*/, '')
      .replace(/\s*\[(?:ref|superseded by):[^\]]*\]\s*/gi, ' ')
      .replace(/\s*\(since\s+\d{4}-\d{2}-\d{2}\)\s*$/i, '')
      .replace(/\s*\(episode:\s*[^)]*\)\s*$/i, ''),
  )
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/^["'`«»<>!:;?.,]+|["'`«»<>!:;?.,]+$/g, '')
    .trim();
}

function canonicalStem(token: string): string {
  const t = token.toLowerCase().replace(/ё/g, 'е');
  if (/^(долж|обяз|задолж|долг)/.test(t)) return 'owe';
  if (/^(обещ|покля|кля)/.test(t)) return 'promise';
  if (/^(помо|помог)/.test(t)) return 'help';
  if (/^(верн|возвр)/.test(t)) return 'return';
  if (/^(запла|плат|оплат)/.test(t)) return 'pay';
  if (/^(куп|покуп)/.test(t)) return 'buy';
  if (/^(защит|оберег)/.test(t)) return 'protect';
  if (/^(спас|спасл)/.test(t)) return 'save';
  if (/^подар/.test(t)) return 'gift';
  if (/^(люб|обож|нрав|предпоч)/.test(t)) return 'love';
  if (/^ненавид/.test(t)) return 'hate';
  if (/^(боит|страх)/.test(t)) return 'fear';

  if (['owe', 'owed', 'debt', 'debts'].includes(t)) return 'owe';
  if (['promise', 'promised', 'swore', 'sworn', 'vow', 'vowed'].includes(t)) return 'promise';
  if (['help', 'helped'].includes(t)) return 'help';
  if (['return', 'returned'].includes(t)) return 'return';
  if (['pay', 'paid'].includes(t)) return 'pay';
  if (['buy', 'bought'].includes(t)) return 'buy';
  if (['protect', 'protected'].includes(t)) return 'protect';
  if (['save', 'saved', 'rescue', 'rescued'].includes(t)) return 'save';
  if (['gift', 'present'].includes(t)) return 'gift';

  return t.length > 4 ? t.slice(0, 4) : t;
}

function tokensFromContent(content: string): Set<string> {
  const out = new Set<string>();
  for (const token of content.split(/[^\p{L}\p{N}]+/u)) {
    if (token.length < 2 || STOPWORDS.has(token)) continue;
    out.add(canonicalStem(token));
  }
  return out;
}

export function areMemoryFactsNearDuplicate(a: string, b: string): boolean {
  const ca = memoryFactContent(a);
  const cb = memoryFactContent(b);
  if (!ca || !cb) return false;
  if (ca === cb) return true;

  const shorter = ca.length <= cb.length ? ca : cb;
  const longer = ca.length <= cb.length ? cb : ca;
  if (shorter.length >= 12 && longer.includes(shorter)) return true;

  const ta = tokensFromContent(ca);
  const tb = tokensFromContent(cb);
  if (ta.size < 2 || tb.size < 2) return false;

  let shared = 0;
  for (const token of ta) {
    if (tb.has(token)) shared += 1;
  }
  if (shared < 2) return false;

  const union = ta.size + tb.size - shared;
  const jaccard = shared / union;
  const containment = shared / Math.min(ta.size, tb.size);
  const lengthRatio = Math.min(ca.length, cb.length) / Math.max(ca.length, cb.length);

  if (jaccard >= 0.75) return true;
  if (containment >= 0.8 && lengthRatio >= 0.55) return true;
  return false;
}
