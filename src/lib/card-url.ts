export type CardUrlKind = 'direct-png' | 'risu' | 'janny' | 'chub' | 'chub-fallback' | 'botbooru';
export interface ParsedCardUrl {
  kind: CardUrlKind;
  downloadUrl: string;
  fullPath?: string;
}
function ensureScheme(raw: string): string {
  const t = (raw || '').trim();
  if (!t) return t;
  if (/^https?:\/\//i.test(t)) return t;
  return `https://${t}`;
}


export function parseCardUrl(input: string): ParsedCardUrl | null {
  const normalized = ensureScheme(input);
  if (!normalized) return null;

  let url: URL;
  try {
    url = new URL(normalized);
  } catch {
    return null;
  }

  const host = url.hostname.toLowerCase();
  const pathLower = url.pathname.toLowerCase();

  if (pathLower.split('?')[0].endsWith('.png')) {
    return { kind: 'direct-png', downloadUrl: normalized };
  }

  const parts = url.pathname.split('/').filter(Boolean);

  if (host.includes('botbooru')) {
    const postIdx = parts.findIndex((p) => p.toLowerCase() === 'post');
    const dlIdx = parts.findIndex((p) => p.toLowerCase() === 'png');
    let cardId: string | null = null;
    if (postIdx >= 0 && parts[postIdx + 1]) {
      cardId = parts[postIdx + 1].split('?')[0];
    } else if (dlIdx >= 0 && parts[dlIdx + 1]) {
      cardId = parts[dlIdx + 1].split('?')[0];
    } else if (parts[0] && /^\d+$/.test(parts[0])) {
      cardId = parts[0];
    }
    if (cardId) {
      return {
        kind: 'botbooru',
        downloadUrl: `https://botbooru.com/download/png/${encodeURIComponent(cardId)}`,
      };
    }
  }

  if (host === 'realm.risuai.net') {
    const id = parts[0] === 'character' && parts.length === 2 ? parts[1] : '';
    return /^(?:[a-f0-9]{64}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/i.test(id)
      ? { kind: 'risu', downloadUrl: `https://realm.risuai.net/api/v1/download/png-v3/${id}` }
      : null;
  }

  if (['jannyai.com', 'www.jannyai.com', 'janitorai.com', 'www.janitorai.com'].includes(host)) {
    const character = /^(?:character|characters)$/i.test(parts[0] ?? '') ? parts[1] : '';
    const id = character?.match(/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}(?=$|[_-])/i)?.[0];
    return id ? { kind: 'janny', downloadUrl: normalized } : null;
  }

  if (host.includes('chub')) {
    const idx = parts.findIndex((p) => p.toLowerCase() === 'characters');
    let fullPath: string | null = null;
    if (idx >= 0 && parts.length >= idx + 3) {
      fullPath = `${parts[idx + 1]}/${parts[idx + 2]}`.split('?')[0];
    } else if (parts.length >= 2) {
      fullPath = `${parts[0]}/${parts[1]}`.split('?')[0];
    }
    if (!fullPath) return null;
    const [a, b] = fullPath.split('/');
    const enc = `${encodeURIComponent(a)}/${encodeURIComponent(b)}`;
    return {
      kind: 'chub',
      fullPath: decodeURIComponent(fullPath),
      downloadUrl: `https://api.chub.ai/api/characters/download?format=chara_card&fullPath=${enc}`,
    };
  }

  if (parts.length >= 2) {
    const a = parts[parts.length - 2].split('?')[0];
    const b = parts[parts.length - 1].split('?')[0];
    if (!a || !b) return null;
    const enc = `${encodeURIComponent(a)}/${encodeURIComponent(b)}`;
    return {
      kind: 'chub-fallback',
      fullPath: `${a}/${b}`,
      downloadUrl: `https://api.chub.ai/api/characters/download?format=chara_card&fullPath=${enc}`,
    };
  }

  return null;
}


export function extractChubFullPath(input: string): string | null {
  const normalized = ensureScheme(input);
  if (!normalized) return null;
  let url: URL;
  try {
    url = new URL(normalized);
  } catch {
    return null;
  }
  const parts = url.pathname.split('/').filter(Boolean);
  const idx = parts.findIndex((p) => p.toLowerCase() === 'characters');
  try {
    if (idx >= 0 && parts.length >= idx + 3) {
      return decodeURIComponent(`${parts[idx + 1]}/${parts[idx + 2]}`.split('?')[0]);
    }
    if (url.hostname.toLowerCase().includes('chub') && parts.length >= 2) {
      return decodeURIComponent(`${parts[0]}/${parts[1]}`.split('?')[0]);
    }
    if (parts.length >= 2) {
      return decodeURIComponent(`${parts[parts.length - 2]}/${parts[parts.length - 1]}`.split('?')[0]);
    }
  } catch {
    return null;
  }
  return null;
}
