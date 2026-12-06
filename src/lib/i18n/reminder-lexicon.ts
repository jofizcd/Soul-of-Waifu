export type ReminderRepeat = 'once' | 'daily';
export interface ParsedReminder {
  dueAt: number;
  cleanText: string;
  repeat: ReminderRepeat;
}

const RU_NUMBERS: Record<string, number> = {
  'одну': 1, 'одна': 1, 'один': 1, 'одно': 1,
  'две': 2, 'два': 2, 'три': 3, 'четыре': 4, 'пять': 5,
  'шесть': 6, 'семь': 7, 'восемь': 8, 'девять': 9, 'десять': 10,
  'пятнадцать': 15, 'двадцать': 20, 'тридцать': 30, 'полчаса': 30,
  'час': 1, 'пол': 0.5,
};
const EN_NUMBERS: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5,
  six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  fifteen: 15, twenty: 20, thirty: 30, half: 0.5,
};
const RU_MONTHS: Record<string, number> = {
  'января': 0, 'январь': 0, 'янв': 0,
  'февраля': 1, 'февраль': 1, 'фев': 1,
  'марта': 2, 'март': 2, 'мар': 2,
  'апреля': 3, 'апрель': 3, 'апр': 3,
  'мая': 4, 'май': 4, 'мае': 4,
  'июня': 5, 'июнь': 5, 'июн': 5,
  'июля': 6, 'июль': 6, 'июл': 6,
  'августа': 7, 'август': 7, 'авг': 7,
  'сентября': 8, 'сентябрь': 8, 'сент': 8, 'сен': 8,
  'октября': 9, 'октябрь': 9, 'окт': 9,
  'ноября': 10, 'ноябрь': 10, 'ноя': 10, 'нояб': 10,
  'декабря': 11, 'декабрь': 11, 'дек': 11, 'декаб': 11,
};
const EN_MONTHS: Record<string, number> = {
  'january': 0, 'jan': 0, 'february': 1, 'feb': 1, 'march': 2, 'mar': 2,
  'april': 3, 'apr': 3, 'may': 4, 'june': 5, 'jun': 5, 'july': 6, 'jul': 6,
  'august': 7, 'aug': 7, 'september': 8, 'sep': 8, 'sept': 8,
  'october': 9, 'oct': 9, 'november': 10, 'nov': 10, 'december': 11, 'dec': 11,
};
const RU_MONTH_ALT = Object.keys(RU_MONTHS).sort((a, b) => b.length - a.length).join('|');
const EN_MONTH_ALT = Object.keys(EN_MONTHS).sort((a, b) => b.length - a.length).join('|');
const DEFAULT_REMINDER_HH = 9;
const DEFAULT_REMINDER_MM = 0;

function parseRuQuantity(raw: string): number | null {
  const t = raw.trim().toLowerCase();
  if (/^\d+([.,]\d+)?$/.test(t)) return parseFloat(t.replace(',', '.'));
  if (t in RU_NUMBERS) return RU_NUMBERS[t];
  if (t in EN_NUMBERS) return EN_NUMBERS[t];
  return null;
}

export function unitToMs(unit: string): number {
  const u = String(unit || '').toLowerCase();
  if (/^(second|sec|s|секунд|сек)/.test(u)) return 1000;
  if (/^(minute|min|минут|мин)/.test(u)) return 60_000;
  if (/^(hour|hr|час|ч)/.test(u)) return 3_600_000;
  if (/^(day|дн|ден)/.test(u)) return 86_400_000;
  if (/^(week|недел)/.test(u)) return 7 * 86_400_000;
  return 0;
}

function extractClockTime(s: string): { hh: number; mm: number } | null {
  const m = String(s || '').match(/(?:в|at)\s+(\d{1,2})[:.](\d{2})/i);
  if (!m) return null;
  const hh = parseInt(m[1], 10);
  const mm = parseInt(m[2], 10);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return { hh, mm };
}

function matchExplicitDate(lower: string, now: number): { day: number; month: number; year?: number } | null {
  if (/(^|[^а-яёa-z])послезавтра(?![а-яёa-z])/i.test(lower) || /(^|[^a-z])day after tomorrow(?![a-z])/i.test(lower)) {
    const d = new Date(now + 2 * 86_400_000);
    return { day: d.getDate(), month: d.getMonth() };
  }
  if (/(^|[^а-яёa-z])завтра(?![а-яёa-z])/i.test(lower) || /(^|[^a-z])tomorrow(?![a-z])/i.test(lower)) {
    const d = new Date(now + 86_400_000);
    return { day: d.getDate(), month: d.getMonth() };
  }
  const ruM = lower.match(new RegExp(`(\\d{1,2})(?:-?(?:го|е|ое))?\\s*(?:${RU_MONTH_ALT})(?![а-яё])`, 'i'));
  if (ruM) {
    const day = parseInt(ruM[1], 10);
    const name = ruM[0].replace(/^\d{1,2}(?:-?(?:го|е|ое))?\s*/i, '').toLowerCase();
    const month = RU_MONTHS[name];
    if (day >= 1 && day <= 31 && month !== undefined) return { day, month };
  }

  const enDayFirst = lower.match(new RegExp(`(\\d{1,2})(?:st|nd|rd|th)?\\s*(?:${EN_MONTH_ALT})\\b`, 'i'));
  if (enDayFirst) {
    const day = parseInt(enDayFirst[1], 10);
    const name = enDayFirst[0].replace(/^\d{1,2}(?:st|nd|rd|th)?\s*/i, '').toLowerCase();
    const month = EN_MONTHS[name];
    if (day >= 1 && day <= 31 && month !== undefined) return { day, month };
  }
  const enMonthFirst = lower.match(new RegExp(`(?:${EN_MONTH_ALT})\\s*(\\d{1,2})(?:st|nd|rd|th)?\\b`, 'i'));
  if (enMonthFirst) {
    const month = EN_MONTHS[enMonthFirst[0].replace(/\s*\d{1,2}(?:st|nd|rd|th)?$/i, '').toLowerCase()];
    const day = parseInt(enMonthFirst[1], 10);
    if (day >= 1 && day <= 31 && month !== undefined) return { day, month };
  }

  const numM = lower.match(/(^|[\s,])(\d{1,2})[./-](\d{2})(?:[./-](\d{2,4}))?(?![\d./-])/);
  if (numM) {
    const day = parseInt(numM[2], 10);
    const month = parseInt(numM[3], 10) - 1;
    if (day >= 1 && day <= 31 && month >= 0 && month <= 11) {
      if (numM[4] !== undefined) {
        let year = parseInt(numM[4], 10);
        if (numM[4].length <= 2) year += 2000;
        if (year >= 2000 && year <= 2100) return { day, month, year };
      } else {
        return { day, month };
      }
    }
  }
  return null;
}

export function parseReminderFromText(input: string, now = Date.now()): ParsedReminder | null {
  const original = String(input || '').trim();
  if (!original) return null;
  const lower = original.toLowerCase();

  const triggerRe = /(напомни|напоминание|напомнить|remind me|reminder|remind)/i;
  if (!triggerRe.test(original)) return null;

  const repeat: ReminderRepeat = /каждый день|ежедневно|every day|daily/i.test(original) ? 'daily' : 'once';

  const relRe = /(?:через|in)\s+([а-яёa-z0-9.,]+)\s*(seconds?|secs?|sec|minutes?|mins?|min|hours?|hrs?|hr|days?|weeks?|недел[июяь]?|секунд[ауы]?|сек|минут[ауы]?|час[аов]*|дн[еяй]*|ч)(?![а-яёa-z])/i;
  const relM = lower.match(relRe);
  if (relM) {
    const qty = parseRuQuantity(relM[1]) ?? parseFloat(relM[1].replace(',', '.'));
    const unitMs = unitToMs(relM[2]);
    if (Number.isFinite(qty) && qty > 0 && qty <= 72 && unitMs > 0) {
      const ms = qty * unitMs;
      if (ms >= 10_000) {
        const clean = stripTrigger(original);
        return { dueAt: now + Math.round(ms), cleanText: clean || original.slice(0, 120), repeat };
      }
    }
  }

  if (/через\s+полчаса|in\s+half\s+an?\s+hour/i.test(lower)) {
    return { dueAt: now + 30 * 60_000, cleanText: stripTrigger(original), repeat };
  }

  const explicit = matchExplicitDate(lower, now);
  if (explicit) {
    const clock = extractClockTime(original);
    const hh = clock ? clock.hh : DEFAULT_REMINDER_HH;
    const mm = clock ? clock.mm : DEFAULT_REMINDER_MM;
    const curYear = new Date(now).getFullYear();
    const targetYear = explicit.year ?? curYear;
    const build = (year: number): number | null => {
      const d = new Date(now);
      d.setFullYear(year, explicit.month, explicit.day);
      if (d.getMonth() !== explicit.month || d.getDate() !== explicit.day) return null;
      d.setHours(hh, mm, 0, 0);
      return d.getTime();
    };
    let due = build(targetYear);
    if (due != null) {
      if (explicit.year != null) {
        if (due <= now + 60_000) due = null;
      } else if (due <= now + 60_000) {
        const dNow = new Date(now);
        const dDue = new Date(due);
        const sameDay =
          dNow.getFullYear() === dDue.getFullYear() &&
          dNow.getMonth() === dDue.getMonth() &&
          dNow.getDate() === dDue.getDate();
        due = sameDay ? due + 86_400_000 : build(targetYear + 1);
      }
    }
    if (due != null && due > now) {
      return { dueAt: due, cleanText: stripTrigger(original), repeat };
    }
  }

  const absRe = /(?:в|at)\s+(\d{1,2})[:.](\d{2})/i;
  const absM = original.match(absRe);
  if (absM) {
    const hh = parseInt(absM[1], 10);
    const mm = parseInt(absM[2], 10);
    if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
      const d = new Date(now);
      d.setHours(hh, mm, 0, 0);
      let due = d.getTime();
      const wantsTomorrow = /завтра|tomorrow/i.test(original);
      if (wantsTomorrow) {
        const d2 = new Date(now);
        d2.setDate(d2.getDate() + 1);
        d2.setHours(hh, mm, 0, 0);
        due = d2.getTime();
      } else if (due <= now + 60_000) {
        due += 86_400_000;
      }
      return { dueAt: due, cleanText: stripTrigger(original), repeat };
    }
  }

  return null;
}

export function stripTrigger(original: string): string {
  let s = String(original || '').trim();
  s = s.replace(/^(пожалуйста,?\s+)?(напомни( мне)?|напомнить|напоминание|remind me to|remind me|reminder|remind)\s*/i, '');
  s = s.replace(
    /(?:через|in)\s+[а-яёa-z0-9.,]+\s*(seconds?|secs?|sec|minutes?|mins?|min|hours?|hrs?|hr|days?|weeks?|недел[июяь]?|секунд[ауы]?|сек|минут[ауы]?|час[аов]*|дн[еяй]*|ч)(?![а-яёa-z])/i,
    '',
  );
  s = s.replace(/(?:через\s+полчаса|in\s+half\s+an?\s+hour)/i, '');
  s = s.replace(/(^|[^а-яёa-z])послезавтра(?![а-яёa-z])/gi, '$1');
  s = s.replace(/(^|[^a-z])day after tomorrow(?![a-z])/gi, '$1');
  s = s.replace(/(^|[^а-яёa-z])завтра(?![а-яёa-z])/gi, '$1');
  s = s.replace(/(^|[^a-z])tomorrow(?![a-z])/gi, '$1');
  s = s.replace(new RegExp(`\\d{1,2}(?:-?(?:го|е|ое))?\\s*(?:${RU_MONTH_ALT})(?![а-яё])`, 'gi'), '');
  s = s.replace(new RegExp(`(?:${EN_MONTH_ALT})\\s*\\d{1,2}(?:st|nd|rd|th)?\\b|\\d{1,2}(?:st|nd|rd|th)?\\s*(?:${EN_MONTH_ALT})\\b`, 'gi'), '');
  s = s.replace(/(^|[\s,])\d{1,2}[./-]\d{2}(?:[./-]\d{2,4})?(?![\d./-])/g, '$1');
  s = s.replace(/(в|at)\s+\d{1,2}[:.]\d{2}(\s*(завтра|tomorrow))?/i, '');
  s = s.replace(/(каждый день|ежедневно|every day|daily)/gi, '');
  s = s.replace(/^[\s,.:;—-]+/, '').trim();
  const m = s.match(/^(что|чтобы|to)\s+(.+)/i);
  if (m) s = m[2];
  return s.slice(0, 160).trim();
}
