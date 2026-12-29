
export function normalizeRussian(text: string): string {
  return String(text || '').toLowerCase().replace(/ё/g, 'е');
}

export const PRIVACY_KEYWORDS: readonly string[] = [
  'password', 'passwort', 'пароль', 'contraseña',
  'bank', 'banking', 'wallet', 'кошелёк',
  'private', 'incognito', 'secret', 'приват',
  'login', 'signin', 'auth', 'вход', 'авторизация',
];

export const VISION_PRIVACY_WORDS: readonly string[] = [
  ...PRIVACY_KEYWORDS,
  'credit card', 'ssn', 'passport',
];

export const COMPANION_INTENT_WORDS = {
  clipboard: ['буфер', 'clipboard', 'скопирован'],
  screenshot: ['скрин', 'screenshot'],
  screenLook: ['экран', 'посмотри', 'покажи', 'что'],
  time: ['время', 'времени', 'временем', 'который час', 'сколько времени', 'what time', 'clock', 'time now', 'дата', 'дату', 'число', 'день недели', 'какой сегодня день', 'день какой'],
  environment: ['нагрузка', 'нагрузк', 'процессор', 'память', 'памяти', 'батаре', 'battery', 'температур', 'как поживает система', 'cpu'],
  openUrl: ['открой ссылку', 'open url', 'http', 'сайт'],
  media: ['музык', 'пауза', 'паузу', 'трек', 'стоп', 'продолж', 'следующ', 'предыдущ', 'переключи', 'play', 'pause', 'next', 'prev', 'resume', 'stop', 'toggle'],
  appControl: ['открой', 'запусти', 'включи', 'выключи', 'закрой', 'open', 'launch', 'start', 'close', 'покажи', 'проверь', 'сделай', 'отправь', 'поставь', 'напомни'],
  search: ['найди', 'загугли', 'поищи', 'search', 'find', 'погугли'],
  screen: ['скрин', 'screenshot', 'screen', 'посмотри'],
} as const;

export const TRUTHY_WORDS: readonly string[] = ['true', '1', 'yes', 'y', 'on', 'да', 'ага', 'есть', 'вкл'];

export const STAGE_PLAYER_ALIASES = 'Player|Игрок';

export const STAGE_SPEECH_VERBS =
  '(?:said|says|say|told|tells|whispered|whispers|shouted|shouts|asked|asks|answered|answers|replied|replies|murmured|murmurs|сказал[аи]?|говорит|говорят|сказала?|спросил[аи]?|спрашивает|ответил[аи]?|отвечает|прошептал[аи]?|шепчет|крикнул[аи]?|кричит)';

export const STAGE_SPEECH_TAIL = '(?:that\\b|,?\\s*что\\b)';

export const NARRATOR_ACTION_VERBS =
  /(подход|подош|подъезж|клад|протяг|улыб|смотр|бер[её]т|беру|сад|вста[её]т|оборач|кива|каса|обним|целу|шепч|говор|сказа|спраш|отвеч|дума|чувств|реша|хочет|намерева|поднима|опуска|брос|удар|стреля|ид[её]т|стоит|жд[её]т|молч|вздых|сме[её]т|плач|сжима|отпуска|открыва|закрыва|поворач|наклон|проход|выход|вход|look|looks|walk|walks|step|steps|stand|stands|reach|reaches|smile|smiles|glance|glances|touch|touches|take|takes|hold|holds|turn|turns|nod|nods|say|says|speak|speaks|ask|asks|answer|answers|whisper|whispers|approach|approaches)/i;

export const NARRATOR_DESCRIPTORS =
  /(девушка|незнакомка|женщина|юноша|старик|стражник|трактирщик|слуга|официант|солдат|охранник|директор|инженер|girl|woman|stranger|guard|waitress|director|engineer)/i;

export function narratorNamePattern(name: string): RegExp | null {
  const n = String(name || '').trim();
  if (n.length < 2) return null;
  const escaped = n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const body = /[ая]$/i.test(n) && n.length >= 3
    ? `${escaped.slice(0, -1)}[аяеиую]`
    : escaped;
  return new RegExp(`(^|[^\\p{L}])${body}(?=$|[^\\p{L}])`, 'iu');
}

export function stripNarratorCharacterSentences(
  text: string,
  names: string[],
): { text: string; removed: number } {
  if (!text) return { text, removed: 0 };
  const patterns = names.map(narratorNamePattern).filter((p): p is RegExp => !!p);
  const sentences = text.split(/(?<=[.!?…])["»”]?\s+/);
  let removed = 0;
  const kept = sentences.filter((sentence) => {
    const hasName = patterns.some((re) => re.test(sentence));
    const hasDescriptor = NARRATOR_DESCRIPTORS.test(sentence);
    const hasSpeech = new RegExp(STAGE_SPEECH_VERBS, 'i').test(sentence);
    const hasAction = NARRATOR_ACTION_VERBS.test(sentence);
    const hasQuote = /[«"“][^»"”]+[»"”]/.test(sentence);
    const characterBeat = (hasName || hasDescriptor) && (hasSpeech || hasAction || hasQuote);
    const quotedSpeech = hasQuote && (hasSpeech || hasName);
    if (characterBeat || quotedSpeech) {
      removed += 1;
      return false;
    }
    return true;
  });
  if (removed === 0) return { text, removed: 0 };
  return { text: kept.join(' ').replace(/\s{2,}/g, ' ').trim(), removed };
}

export const spokenLetters: Record<string,string> = {
  a:'а',b:'б',c:'к',d:'д',e:'е',f:'ф',g:'г',h:'х',i:'и',j:'дж',k:'к',l:'л',m:'м',
  n:'н',o:'о',p:'п',q:'к',r:'р',s:'с',t:'т',u:'у',v:'в',w:'в',x:'кс',y:'и',z:'з'
};

export const speechGesturePatterns = {
  sorry: /извини|простите|прошу прощения|sorry|apologi/,
  no: /^(нет(?:$|[,.! ])|не соглас|никак|no\b|never\b)|не могу|cannot|can't/,
  yes: /^(да(?:$|[,.! ])|конечно|верно|хорошо|готово|yes\b|sure\b|done\b|exactly)/,
  count: /во-первых|во-вторых|сначала|затем|first\b|second\b|next\b|^\d+[.)]/,
  maybe: /возможно|наверное|кажется|maybe|perhaps|not sure/,
  compare: /с другой стороны|однако|по сравнению|whereas|compared|on the other/,
} as const;
