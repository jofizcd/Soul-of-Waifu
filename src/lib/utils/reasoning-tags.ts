export const REASONING_TAG_NAMES = [
  'think',
  'thinking',
  'thought',
  'thoughts',
  'reasoning',
  'reason',
  'reflect',
  'reflection',
  'scratchpad',
  'scratch_pad',
  'analysis',
  'monologue',
  'inner_monologue',
  'chain_of_thought',
  'cot',
  'longcat_think',
] as const;
const NAMES = REASONING_TAG_NAMES.join('|');
const NAME_RE = '(?:thoughts?|thinking|think|reasoning|reason|reflection|reflect|scratch[_\\-\\s]?pad|inner[_\\-\\s]?monologue|monologue|chain[_\\-\\s]?of[_\\-\\s]?thought|analysis|longcat_think|cot)';
const XML_OPEN = new RegExp(`<\\s*(?:${NAME_RE})\\b[^<>]*>`, 'gi');
const XML_CLOSE = new RegExp(`<\\s*/\\s*(?:${NAME_RE})\\s*>`, 'gi');
const XML_PAIR = new RegExp(`<\\s*(?:${NAME_RE})\\b[^<>]*>([\\s\\S]*?)<\\s*/\\s*(?:${NAME_RE})\\s*>`, 'gi');

const COHERE_OPEN = /<\|\s*START_THINKING\s*\|>/gi;
const COHERE_CLOSE = /<\|\s*END_THINKING\s*\|>/gi;
const COHERE_PAIR = /<\|\s*START_THINKING\s*\|>([\s\S]*?)(?:<\|\s*END_THINKING\s*\|>|$)/gi;
const COHERE_WRAP = /<\|\s*START_(?:RESPONSE|TEXT)\s*\|>([\s\S]*?)(?:<\|\s*END_(?:RESPONSE|TEXT)\s*\|>|$)/gi;

const MINISTRAL_PAIR = /\[THINK\]([\s\S]*?)(?:\[\/THINK\]|$)/gi;
const MINISTRAL_CLOSE = /\[\/THINK\]/gi;

const BEGIN_END_THOUGHT_PAIR = /\|begin_of_thought\|([\s\S]*?)(?:\|end_of_thought\||$)/gi;
const BEGIN_THOUGHT_OPEN = /\|begin_of_thought\|/gi;
const END_THOUGHT_CLOSE = /\|end_of_thought\|/gi;

const PIPE_PAIR = /<\|(?:think|thinking|thought|reasoning)\|>([\s\S]*?)(?:<\/\|(?:think|thinking|thought|reasoning)\|>|$)/gi;
const PIPE_OPEN = /<\|(?:think|thinking|thought|reasoning)\|>/gi;
const PIPE_CLOSE = /<\/\|(?:think|thinking|thought|reasoning)\|>/gi;

const KIMI_PAIR = /◁\s*think\s*▷([\s\S]*?)(?:◁\s*\/\s*think\s*▷|$)/gi;
const KIMI_OPEN = /◁\s*think\s*▷/gi;
const KIMI_CLOSE = /◁\s*\/\s*think\s*▷/gi;

const MD_PAIR = /^#{1,4}\s*thinking\s*$/gim;
const MD_END = /^#{1,4}\s*end\s*thinking\s*$/gim;

const BRACKET_PAIR = /\[Thinking:\s*([\s\S]*?)\]/i;

const HARMONY_ANALYSIS = /(?:<\|start\|>[^<>]*?)?<\|channel\|>\s*analysis\b(?:\s+to\s*=\s*[^\s|<>]+)?\s*<\|message\|>([\s\S]*?)(?:<\|end\|>|<\|return\|>|<\|call\|>|$)/gi;
const HARMONY_COMMENTARY = /(?:<\|start\|>[^<>]*?)?<\|channel\|>\s*commentary\b[^\n<>|]*?(?:<\|constrain\|>[^<>]*?)?\s*<\|message\|>([\s\S]*?)(?:<\|end\|>|<\|return\|>|<\|call\|>|$)/gi;
const HARMONY_FINAL = /(?:<\|start\|>[^<>]*?)?<\|channel\|>\s*final\b[^\n<>|]*?<\|message\|>([\s\S]*?)(?:<\|end\|>|<\|return\|>|<\|call\|>|$)/gi;
const HARMONY_THOUGHT = /(?:<\|start\|>[^<>|]*?)?<\|\s*channel\s*\|?>\s*thought\b(?:\s+to\s*=\s*[^\s|<>]+)?\s*(?:<\|\s*message\s*\|?>)?([\s\S]*?)(?:<\|end\|>|<\|return\|>|<\|call\|>|<\s*channel\s*\|>|<\|\s*channel\s*\|>|$)/gi;
const HARMONY_THOUGHT_BARE = /<\|\s*channel\s*\|?>\s*thought\b([\s\S]*?)(?:<\|end\|>|<\|return\|>|<\|call\|>|<\s*channel\s*\|>|<\|\s*channel\s*\|>|$)/gi;
const HARMONY_THOUGHT_OPEN = /<\|\s*channel\s*\|?>\s*thought\b/i;
const HARMONY_CHANNEL_BROKEN = /<\|\s*channel\s*>|<\s*channel\s*\|>/gi;
const HARMONY_START_HEADER = /<\|start\|>[\s\S]*?<\|message\|>/gi;
const HARMONY_DEBRIS = /<\|(?:start|end|message|return|call|constrain|channel)\|>/gi;
const HARMONY_TO = /\bto\s*=\s*[^\s|<>]+/gi;

export interface StrippedReasoning {
  thought: string;
  clean: string;
}

function pushThought(box: string[], s: string | undefined | null): void {
  const t = (s || '').trim();
  if (t) box.push(t);
}

function collapseBlankLines(s: string): string {
  return s.replace(/[ \t]*\n[ \t]*/g, '\n').replace(/\n{3,}/g, '\n\n');
}


export function stripReasoningBlocks(raw: string): StrippedReasoning {
  if (!raw) return { thought: '', clean: '' };
  const thoughts: string[] = [];
  let text = String(raw).replace(/\[(\/?)THINKING\]/gi, '[$1THINK]');
  const sawOpen = (): boolean =>
    XML_OPEN.test(text) ||
    COHERE_OPEN.test(text) ||
    MINISTRAL_PAIR.test(text) ||
    BEGIN_THOUGHT_OPEN.test(text) ||
    PIPE_OPEN.test(text) ||
    KIMI_OPEN.test(text) ||
    HARMONY_THOUGHT_OPEN.test(text);
  const sawAnyOpen = ((): boolean => {
    const r = sawOpen();
    XML_OPEN.lastIndex = 0;
    COHERE_OPEN.lastIndex = 0;
    MINISTRAL_PAIR.lastIndex = 0;
    BEGIN_THOUGHT_OPEN.lastIndex = 0;
    PIPE_OPEN.lastIndex = 0;
    KIMI_OPEN.lastIndex = 0;
    return r;
  })();
  const hadOpenTag = sawAnyOpen;

  text = text.replace(HARMONY_ANALYSIS, (_m, body: string) => {
    pushThought(thoughts, body);
    return '';
  });
  text = text.replace(HARMONY_COMMENTARY, (_m, body: string) => {
    pushThought(thoughts, body);
    return '';
  });
  text = text.replace(HARMONY_THOUGHT, (_m, body: string) => {
    pushThought(thoughts, body);
    return '';
  });
  text = text.replace(HARMONY_THOUGHT_BARE, (_m, body: string) => {
    pushThought(thoughts, String(body).replace(/^\s*<\|\s*message\s*\|?>/i, ''));
    return '';
  });
  text = text.replace(HARMONY_FINAL, (_m, body: string) => `\n${body}\n`);
  text = text.replace(HARMONY_START_HEADER, '\n');
  text = text.replace(HARMONY_DEBRIS, '');
  text = text.replace(HARMONY_TO, '');

  text = text.replace(COHERE_WRAP, (_m, body: string) => `\n${body}\n`);
  text = text.replace(COHERE_PAIR, (_m, body: string) => {
    pushThought(thoughts, body);
    return '';
  });

  text = text.replace(MINISTRAL_PAIR, (_m, body: string) => {
    pushThought(thoughts, body);
    return '';
  });
  text = text.replace(BEGIN_END_THOUGHT_PAIR, (_m, body: string) => {
    pushThought(thoughts, body);
    return '';
  });
  text = text.replace(PIPE_PAIR, (_m, body: string) => {
    pushThought(thoughts, body);
    return '';
  });
  text = text.replace(KIMI_PAIR, (_m, body: string) => {
    pushThought(thoughts, body);
    return '';
  });

  text = text.replace(XML_PAIR, (_m, body: string) => {
    pushThought(thoughts, body);
    return '';
  });

  text = text.replace(MD_PAIR, '\n@@SOW_THINK_OPEN@@\n');
  text = text.replace(MD_END, '\n@@SOW_THINK_CLOSE@@\n');
  const mdRe = /@@SOW_THINK_OPEN@@([\s\S]*?)(?:@@SOW_THINK_CLOSE@@|$)/g;
  text = text.replace(mdRe, (_m, body: string) => {
    pushThought(thoughts, body);
    return '';
  });
  const br = text.match(BRACKET_PAIR);
  if (br) {
    pushThought(thoughts, br[1]);
    text = text.replace(br[0], '');
  }

  if (!hadOpenTag) {
    const loneClose = new RegExp(
      `([\\s\\S]*?)(?:<\\s*/\\s*(?:${NAME_RE})\\s*>|<\\|\\s*END_THINKING\\s*\\|>|\\[/THINK\\]|\\|end_of_thought\\||<\\/\\|(?:think|thinking|thought|reasoning)\\|>|◁\\s*/\\s*think\\s*▷)`,
      'i',
    );
    const m = loneClose.exec(text);
    if (m && m[1].trim()) {
      pushThought(thoughts, m[1]);
      text = text.slice(m[0].length);
    }
  }
  const unclosedOpen = new RegExp(
    `(?:<\\s*(?:${NAME_RE})\\b[^<>]*>|<\\|\\s*START_THINKING\\s*\\|>|\\[THINK\\]|\\|begin_of_thought\\||<\\|(?:think|thinking|thought|reasoning)\\|>|◁\\s*think\\s*▷|<\\|\\s*channel\\s*\\|?>\\s*thought\\b(?:\\s*<\\|\\s*message\\s*\\|?>)?)[\\s\\S]*$`,
    'i',
  );
  const um = unclosedOpen.exec(text);
  if (um) {
    const idx = um.index;
    const openOnly = new RegExp(
      `^(?:<\\s*(?:${NAME_RE})\\b[^<>]*>|<\\|\\s*START_THINKING\\s*\\||\\[THINK\\]|\\|begin_of_thought\\||<\\|(?:think|thinking|thought|reasoning)\\|>|◁\\s*think\\s*▷|<\\|\\s*channel\\s*\\|?>\\s*thought\\b(?:\\s*<\\|\\s*message\\s*\\|?>)?)`,
      'i',
    );
    pushThought(thoughts, um[0].replace(openOnly, ''));
    text = text.slice(0, idx);
  }

  XML_CLOSE.lastIndex = 0;
  text = text.replace(XML_CLOSE, '');
  XML_OPEN.lastIndex = 0;
  text = text.replace(XML_OPEN, '');
  COHERE_OPEN.lastIndex = 0;
  COHERE_CLOSE.lastIndex = 0;
  text = text.replace(COHERE_OPEN, '').replace(COHERE_CLOSE, '');
  MINISTRAL_CLOSE.lastIndex = 0;
  text = text.replace(MINISTRAL_CLOSE, '').replace(/\[THINK\]/gi, '');
  END_THOUGHT_CLOSE.lastIndex = 0;
  BEGIN_THOUGHT_OPEN.lastIndex = 0;
  text = text.replace(END_THOUGHT_CLOSE, '').replace(BEGIN_THOUGHT_OPEN, '');
  PIPE_OPEN.lastIndex = 0;
  PIPE_CLOSE.lastIndex = 0;
  text = text.replace(PIPE_OPEN, '').replace(PIPE_CLOSE, '');
  KIMI_OPEN.lastIndex = 0;
  KIMI_CLOSE.lastIndex = 0;
  text = text.replace(KIMI_OPEN, '').replace(KIMI_CLOSE, '');
  HARMONY_START_HEADER.lastIndex = 0;
  HARMONY_DEBRIS.lastIndex = 0;
  HARMONY_TO.lastIndex = 0;
  HARMONY_CHANNEL_BROKEN.lastIndex = 0;
  text = text.replace(HARMONY_START_HEADER, '').replace(HARMONY_DEBRIS, '').replace(HARMONY_TO, '').replace(HARMONY_CHANNEL_BROKEN, '');
  text = text.replace(/<\s*\/?\s*[a-z_|]*$/i, '');

  const clean = collapseBlankLines(text).trim();
  return { thought: thoughts.join('\n\n'), clean };
}


export function stripReasoningForPrompt(raw: string): string {
  if (!raw) return raw;
  try {
    return stripReasoningBlocks(raw).clean;
  } catch {
    return raw;
  }
}


export function mergeFinalThought(streamedThought: string | undefined | null, finalThought: string | undefined | null): string {
  const final = finalThought || '';
  if (final.trim()) return final;
  return streamedThought || '';
}


export interface ThinkStreamState {
  thought: string;
  speech: string;

  pending?: string;

  sawOpen?: boolean;
}

export interface ThinkStreamCallbacks {
  onText?: (delta: string, full: string) => void;
  onThought?: (delta: string, full: string) => void;
}

function emitText(state: ThinkStreamState, cb: ThinkStreamCallbacks, chunk: string): void {
  if (!chunk) return;
  state.speech += chunk;
  cb.onText?.(chunk, state.speech);
}

function emitThought(state: ThinkStreamState, cb: ThinkStreamCallbacks, chunk: string): void {
  if (!chunk) return;
  state.thought += chunk;
  cb.onThought?.(chunk, state.thought);
}

type MarkerKind =
  | 'xml_open' | 'xml_close'
  | 'cohere_open' | 'cohere_close' | 'cohere_wrap'
  | 'ministral_open' | 'ministral_close'
  | 'begin_open' | 'begin_close'
  | 'pipe_open' | 'pipe_close'
  | 'kimi_open' | 'kimi_close'
  | 'h_analysis' | 'h_thought' | 'h_commentary' | 'h_final'
  | 'h_message' | 'h_end' | 'h_return' | 'h_call' | 'h_constrain' | 'h_start' | 'h_channel' | 'h_channel_end';

const MARKER_RES: Array<{ kind: MarkerKind; re: RegExp }> = [
  { kind: 'h_start', re: /<\|start\|>/i },
  { kind: 'h_analysis', re: /<\|\s*channel\s*\|?>\s*analysis\b/i },
  { kind: 'h_thought', re: /<\|\s*channel\s*\|?>\s*thought\b/i },
  { kind: 'h_commentary', re: /<\|\s*channel\s*\|?>\s*commentary\b/i },
  { kind: 'h_final', re: /<\|\s*channel\s*\|?>\s*final\b/i },
  { kind: 'h_channel', re: /<\|\s*channel\s*\|?>/i },
  { kind: 'h_channel_end', re: /<\s*channel\s*\|>/i },
  { kind: 'h_message', re: /<\|message\|>/i },
  { kind: 'h_constrain', re: /<\|constrain\|>/i },
  { kind: 'h_end', re: /<\|end\|>/i },
  { kind: 'h_return', re: /<\|return\|>/i },
  { kind: 'h_call', re: /<\|call\|>/i },
  { kind: 'cohere_open', re: /<\|\s*START_THINKING\s*\|>/i },
  { kind: 'cohere_close', re: /<\|\s*END_THINKING\s*\|>/i },
  { kind: 'cohere_wrap', re: /<\|\s*START_(?:RESPONSE|TEXT)\s*\|>/i },
  { kind: 'xml_open', re: new RegExp(`<\\s*(?:${NAME_RE})\\b[^<>]*>`, 'i') },
  { kind: 'xml_close', re: new RegExp(`<\\s*/\\s*(?:${NAME_RE})\\s*>`, 'i') },
  { kind: 'ministral_open', re: /\[THINK(?:ING)?\]/i },
  { kind: 'ministral_close', re: /\[\/THINK(?:ING)?\]/i },
  { kind: 'begin_open', re: /\|begin_of_thought\|/i },
  { kind: 'begin_close', re: /\|end_of_thought\|/i },
  { kind: 'pipe_open', re: /<\|(?:think|thinking|thought|reasoning)\|>/i },
  { kind: 'pipe_close', re: /<\/\|(?:think|thinking|thought|reasoning)\|>/i },
  { kind: 'kimi_open', re: /◁\s*think\s*▷/i },
  { kind: 'kimi_close', re: /◁\s*\/\s*think\s*▷/i },
];

function findMarker(buf: string): { kind: MarkerKind; index: number; length: number } | null {
  let best: { kind: MarkerKind; index: number; length: number } | null = null;
  for (const { kind, re } of MARKER_RES) {
    re.lastIndex = 0;
    const m = re.exec(buf);
    if (!m) continue;
    if (!best || m.index < best.index) {
      best = { kind, index: m.index, length: m[0].length };
    }
  }
  return best;
}

function holdbackLen(buf: string): number {
  if (!buf) return 0;
  const tail = buf.slice(-64);
  const angle = /<[^<>]*$/.exec(tail);
  if (angle && angle[0].length > 0) {
    if (angle[0].length < tail.length) return angle[0].length;
    if (buf.length <= 64) return buf.length;
  }
  const cands: RegExp[] = [
    /◁[^▷]*$/, /\[[A-Za-z/]{0,9}$/, /\|[A-Za-z_ ]{0,20}$/,
    /[A-Za-z]{1,12}\s*\|>?$/,
  ];
  for (const re of cands) {
    const m = re.exec(tail);
    if (m && m[0].length > 0 && m[0].length < tail.length) return m[0].length;
  }
  if (/^(?:<|\[|\||◁)[^<>▷\]]{0,40}$/.test(buf) && buf.length <= 64) return buf.length;
  return 0;
}


export function splitThinkStream(
  token: string,
  inThink: boolean,
  cb: ThinkStreamCallbacks,
  state: ThinkStreamState,
): boolean {
  if (!token) return inThink;
  let buf = (state.pending || '') + token;
  state.pending = '';
  let comment = (state as { __comment?: boolean }).__comment === true;

  const emit = (chunk: string): void => {
    if (!chunk) return;
    if (comment) return;
    if (inThink) emitThought(state, cb, chunk);
    else emitText(state, cb, chunk);
  };
  const closeThink = (): void => {
    if (!inThink && !state.sawOpen && state.speech.trim()) {
      state.thought += (state.thought ? '' : '') + state.speech;
      cb.onThought?.(state.speech, state.thought);
      state.speech = '';
      cb.onText?.('', '');
    }
    inThink = false;
    comment = false;
  };

  for (;;) {
    const hit = findMarker(buf);
    if (!hit) break;
    emit(buf.slice(0, hit.index));
    const after = buf.slice(hit.index + hit.length);
    switch (hit.kind) {
      case 'xml_open':
      case 'cohere_open':
      case 'ministral_open':
      case 'begin_open':
      case 'pipe_open':
      case 'kimi_open':
        inThink = true;
        state.sawOpen = true;
        buf = after;
        break;
      case 'xml_close':
      case 'cohere_close':
      case 'ministral_close':
      case 'begin_close':
      case 'pipe_close':
      case 'kimi_close':
        closeThink();
        buf = after;
        break;
      case 'cohere_wrap':
        inThink = false;
        buf = after;
        break;
      case 'h_analysis':
      case 'h_thought':
        inThink = true;
        state.sawOpen = true;
        comment = false;
        buf = after.replace(/^\s*(?:to\s*=\s*[^\s|<>]+)?\s*(?:<\|\s*message\s*\|?>)?/i, '');
        break;
      case 'h_commentary':
        comment = true;
        inThink = false;
        buf = after.replace(/^\s*(?:to\s*=\s*[^\s|<>]+)?\s*(?:<\|constrain\|>[^<>]*)?\s*(?:<\|\s*message\s*\|?>)?/i, '');
        break;
      case 'h_final':
        closeThink();
        buf = after.replace(/^\s*(?:to\s*=\s*[^\s|<>]+)?\s*(?:<\|\s*message\s*\|?>)?/i, '');
        break;
      case 'h_start': {
        const mi = /<\|\s*message\s*\|?>/i.exec(after);
        if (mi) {
          const header = buf.slice(hit.index, hit.index + hit.length + mi.index + mi[0].length);
          if (/<\|\s*channel\s*\|?>\s*commentary/i.test(header)) {
            comment = true;
            inThink = false;
          } else if (/<\|\s*channel\s*\|?>\s*final/i.test(header)) {
            closeThink();
          } else if (/<\|\s*channel\s*\|?>\s*analysis/i.test(header)) {
            inThink = true;
            state.sawOpen = true;
            comment = false;
          } else if (/<\|\s*channel\s*\|?>\s*thought/i.test(header)) {
            inThink = true;
            state.sawOpen = true;
            comment = false;
          }
          buf = after.slice(mi.index + mi[0].length);
        } else {
          emit('');
          state.pending = buf.slice(hit.index);
          buf = '';
        }
        break;
      }
      case 'h_channel':
        state.pending = buf.slice(hit.index);
        buf = '';
        break;
      case 'h_channel_end':
        inThink = false;
        comment = false;
        buf = after;
        break;
      case 'h_message':
      case 'h_end':
      case 'h_return':
      case 'h_constrain':
        buf = after;
        break;
      case 'h_call':
        inThink = false;
        comment = false;
        buf = after;
        break;
    }
    if (buf === '' && state.pending) break;
  }
  const hold = holdbackLen(buf);
  if (hold > 0) {
    state.pending = buf.slice(buf.length - hold);
    emit(buf.slice(0, buf.length - hold));
  } else {
    emit(buf);
  }
  (state as { __comment?: boolean }).__comment = comment;
  return inThink;
}


export function flushThinkStream(
  inThink: boolean,
  cb: ThinkStreamCallbacks,
  state: ThinkStreamState,
): void {
  const comment = (state as { __comment?: boolean }).__comment === true;
  const tail = state.pending || '';
  state.pending = '';
  if (!tail || comment) return;
  if (/^<\s*\/?\s*[a-z_|]*$/i.test(tail) || /^<\|[a-z|]*$/i.test(tail)) return;
  if (inThink) emitThought(state, cb, tail);
  else emitText(state, cb, tail);
}


export function extractDeltaReasoning(delta: unknown): string {
  if (!delta || typeof delta !== 'object') return '';
  const d = delta as Record<string, unknown>;
  const primary = d.reasoning_content ?? d.reasoning ?? d.thinking;
  if (typeof primary === 'string' && primary) return primary;
  if (Array.isArray(primary) && primary.length) return primary.join('');
  const parts: string[] = [];
  const push = (v: unknown): void => {
    if (typeof v === 'string') {
      if (v) parts.push(v);
    } else if (Array.isArray(v)) {
      for (const x of v) push(x);
    }
  };
  const det = d.reasoning_details;
  if (Array.isArray(det)) {
    for (const item of det) {
      if (!item || typeof item !== 'object') continue;
      const o = item as Record<string, unknown>;
      push(o.text);
      const summary = o.summary;
      if (Array.isArray(summary)) {
        for (const s of summary) {
          if (s && typeof s === 'object') push((s as Record<string, unknown>).text);
          else push(s);
        }
      } else {
        push(summary);
      }
    }
  }
  return parts.join('');
}
