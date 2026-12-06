








export interface ExtractedScenarioProposal {
  raw: unknown;
  cleanText: string;
}

function asProposal(value: unknown): unknown | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const obj = value as Record<string, unknown>;
  const wrapped = obj.scenario_proposal ?? obj.scenarioProposal;
  if (wrapped && typeof wrapped === 'object' && !Array.isArray(wrapped)) return wrapped;
  const marker = String(obj.type ?? obj.kind ?? '').trim();
  if (marker === 'scenario_proposal' || marker === 'scenario-proposal' || marker === 'scenarioProposal') {
    return obj;
  }
  
  if (Array.isArray(obj.steps) && (typeof obj.trigger === 'string' || typeof obj.name === 'string')) {
    return obj;
  }
  return null;
}

function tryParseJson(text: string): unknown | null {
  const raw = text.trim();
  if (!raw || (raw[0] !== '{' && raw[0] !== '[')) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}


function findJsonObjects(text: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let start = -1;
  let inString = false;
  let escaped = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
      continue;
    }
    if (ch === '{') {
      if (depth === 0) start = i;
      depth++;
      continue;
    }
    if (ch === '}' && depth > 0) {
      depth--;
      if (depth === 0 && start >= 0) {
        out.push(text.slice(start, i + 1));
        start = -1;
      }
    }
  }
  return out;
}

function tidy(text: string): string {
  return text
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

export function extractScenarioProposal(text: string): ExtractedScenarioProposal | null {
  const source = String(text || '');
  if (!source.trim()) return null;

  
  const fenceRe = /```[a-zA-Z0-9_-]*[ \t]*\r?\n?([\s\S]*?)```/g;
  for (const match of source.matchAll(fenceRe)) {
    const body = match[1] ?? '';
    const parsed = tryParseJson(body);
    const raw = asProposal(parsed);
    if (raw) {
      const cleanText = tidy(source.slice(0, match.index) + source.slice(match.index! + match[0].length));
      return { raw, cleanText };
    }
  }

  
  for (const chunk of findJsonObjects(source)) {
    const raw = asProposal(tryParseJson(chunk));
    if (!raw) continue;
    const at = source.indexOf(chunk);
    if (at < 0) continue;
    const cleanText = tidy(source.slice(0, at) + source.slice(at + chunk.length));
    return { raw, cleanText };
  }

  return null;
}
