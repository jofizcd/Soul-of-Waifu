import type { ShardMessageAttachment } from './types/contracts';
import type { ImageAttachment } from './utils/prompt-engine';
export const MAX_ATTACHMENTS_PER_MESSAGE = 5;
export const MAX_ATTACHMENT_BYTES = 15 * 1024 * 1024;
export const MAX_IMAGE_DIMENSION = 1536;
export const ATTACH_TEXT_MAX_CHARS = 8000;
export const ATTACH_PDF_MAX_PAGES = 60;
export const INLINE_IMAGE_MAX_B64 = 350_000;
export type AttachmentKind = 'image' | 'file';
const IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'avif']);
const TEXT_EXTS = new Set([
  'txt', 'md', 'markdown', 'json', 'csv', 'log', 'yaml', 'yml', 'xml',
  'py', 'js', 'ts', 'html', 'css', 'ini', 'cfg',
]);
export function attachmentTextBlock(name: string, text: string): string {
  const body = (text || '').trim() || '[no extractable text]';
  return `[Attached file: ${name}]\n---\n${body}\n---`;
}


export function attachmentImageMarker(name: string): string {
  return `[Attached image: ${name}]`;
}


export function attachmentNoVisionNotice(name: string): string {
  return `[Attached image: ${name} — this provider does not support image understanding.]`;
}

export type StageRejectReason = 'too_large' | 'limit' | 'unsupported' | 'unreadable' | 'empty';

export interface StagedAttachment {
  id: string;
  name: string;
  size: number;
  kind: AttachmentKind;
  mime: string;
  ext: string;

  text?: string;
  truncated?: boolean;

  imageB64?: string;
  imageWidth?: number;
  imageHeight?: number;

  persistBytes?: Uint8Array;
}

export interface StageResult {
  staged: StagedAttachment[];
  rejected: Array<{ name: string; reason: StageRejectReason }>;
}

export function extOf(name: string): string {
  const base = String(name || '').split(/[\\/]/).pop() || '';
  const i = base.lastIndexOf('.');
  if (i <= 0) return '';
  return base.slice(i + 1).toLowerCase();
}

function stagedId(): string {
  return `att-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}


export function classifyAttachment(
  name: string,
  size: number,
): { kind: AttachmentKind; ext: string } | { error: StageRejectReason } {
  if (!Number.isFinite(size) || size <= 0 || size > MAX_ATTACHMENT_BYTES) {
    return { error: 'too_large' };
  }
  const ext = extOf(name);
  if (IMAGE_EXTS.has(ext)) return { kind: 'image', ext };
  if (TEXT_EXTS.has(ext) || ext === 'pdf' || ext === 'docx') return { kind: 'file', ext };
  return { error: 'unsupported' };
}


export function bytesToB64(bytes: Uint8Array): string {
  let out = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    out += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + CHUNK)) as number[]);
  }
  // eslint-disable-next-line no-undef
  return btoa(out);
}

export function b64ToBytes(b64: string): Uint8Array {
  // eslint-disable-next-line no-undef
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function capText(text: string): { text: string; truncated: boolean } {
  const clean = String(text || '').replace(/\r\n?/g, '\n');
  if (clean.length <= ATTACH_TEXT_MAX_CHARS) return { text: clean, truncated: false };
  return { text: `${clean.slice(0, ATTACH_TEXT_MAX_CHARS)}\n... [truncated]`, truncated: true };
}


export async function downscaleImage(
  bytes: Uint8Array,
  mimeHint: string,
): Promise<{ b64: string; bytes: Uint8Array; width: number; height: number }> {
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: mimeHint || 'image/png' });
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(blob);
  } catch {
    throw new Error('IMAGE_UNDECODABLE');
  }
  try {
    const scale = Math.min(1, MAX_IMAGE_DIMENSION / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('IMAGE_CANVAS_UNAVAILABLE');
    ctx.drawImage(bitmap, 0, 0, width, height);
    const outBlob: Blob | null = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!outBlob) throw new Error('IMAGE_ENCODE_FAILED');
    const buf = new Uint8Array(await outBlob.arrayBuffer());
    return { b64: bytesToB64(buf), bytes: buf, width, height };
  } finally {
    try {
      bitmap.close();
    } catch {}
  }
}

let pdfWorkerReady = false;


export async function extractPdfText(bytes: Uint8Array): Promise<string> {
  const pdfjs: any = await import('pdfjs-dist/build/pdf.mjs');
  if (!pdfWorkerReady) {
    const workerMod: any = await import('pdfjs-dist/build/pdf.worker.mjs?url');
    const workerUrl = workerMod?.default || workerMod;
    if (pdfjs?.GlobalWorkerOptions && typeof workerUrl === 'string') {
      pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
    }
    pdfWorkerReady = true;
  }
  const doc = await pdfjs.getDocument({ data: bytes }).promise;
  try {
    const pages = Math.min(doc.numPages || 0, ATTACH_PDF_MAX_PAGES);
    const parts: string[] = [];
    for (let p = 1; p <= pages; p++) {
      const page = await doc.getPage(p);
      const content = await page.getTextContent();
      const line = (content?.items || [])
        .map((it: any) => (typeof it?.str === 'string' ? it.str : ''))
        .join(' ');
      if (line.trim()) parts.push(line);
      try {
        page.cleanup();
      } catch {}
      if (parts.join('\n').length > ATTACH_TEXT_MAX_CHARS + 1024) break;
    }
    if (pages < (doc.numPages || 0)) parts.push(`... [${doc.numPages - pages} more page(s) skipped]`);
    return parts.join('\n');
  } finally {
    try {
      await doc.destroy();
    } catch {}
  }
}


export async function extractDocxText(bytes: Uint8Array): Promise<string> {
  const mod: any = await import('mammoth/mammoth.browser.js');
  const extractRawText =
    mod?.extractRawText || mod?.default?.extractRawText || mod?.default?.default?.extractRawText;
  if (typeof extractRawText !== 'function') throw new Error('DOCX_ENGINE_MISSING');
  const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const res = await extractRawText({ arrayBuffer: buf });
  return String(res?.value || '');
}


export async function stageFiles(files: File[], alreadyStaged = 0): Promise<StageResult> {
  const staged: StagedAttachment[] = [];
  const rejected: StageResult['rejected'] = [];
  for (const file of files) {
    if (alreadyStaged + staged.length >= MAX_ATTACHMENTS_PER_MESSAGE) {
      rejected.push({ name: file.name || 'file', reason: 'limit' });
      continue;
    }
    const verdict = classifyAttachment(file.name || 'file', file.size);
    if ('error' in verdict) {
      rejected.push({ name: file.name || 'file', reason: verdict.error });
      continue;
    }
    try {
      const buf = new Uint8Array(await file.arrayBuffer());
      if (buf.length === 0 || buf.length > MAX_ATTACHMENT_BYTES) {
        rejected.push({ name: file.name, reason: buf.length === 0 ? 'empty' : 'too_large' });
        continue;
      }
      if (verdict.kind === 'image') {
        const mime = file.type.startsWith('image/') ? file.type : 'image/png';
        const img = await downscaleImage(buf, mime);
        staged.push({
          id: stagedId(),
          name: file.name,
          size: file.size,
          kind: 'image',
          mime: 'image/png',
          ext: verdict.ext,
          imageB64: img.b64,
          imageWidth: img.width,
          imageHeight: img.height,
          persistBytes: img.bytes,
        });
      } else {
        let raw = '';
        if (verdict.ext === 'pdf') raw = await extractPdfText(buf);
        else if (verdict.ext === 'docx') raw = await extractDocxText(buf);
        else raw = await file.text();
        if (!raw.trim()) {
          rejected.push({ name: file.name, reason: 'empty' });
          continue;
        }
        const capped = capText(raw);
        staged.push({
          id: stagedId(),
          name: file.name,
          size: file.size,
          kind: 'file',
          mime: file.type || 'text/plain',
          ext: verdict.ext,
          text: capped.text,
          truncated: capped.truncated,
          persistBytes: buf,
        });
      }
    } catch {
      rejected.push({ name: file.name || 'file', reason: 'unreadable' });
    }
  }
  return { staged, rejected };
}


const OPENAI_STYLE_VISION = new Set([
  'Open AI',
  'OpenRouter',
  'Local LLM',
  'Mistral AI',
  'DeepSeek',
  'Grok',
  'Qwen',
  'Z.AI',
  'Google Gemini',
  'Player2',
]);


export function visionStyleFor(method: string): 'openai' | 'anthropic' | null {
  if (method === 'Anthropic') return 'anthropic';
  if (OPENAI_STYLE_VISION.has(method)) return 'openai';
  return null;
}


export function providerStyleFor(method: string): 'openai' | 'anthropic' {
  return method === 'Anthropic' ? 'anthropic' : 'openai';
}


export function toImageParts(
  images: Array<{ b64: string; mime?: string }>,
): ImageAttachment[] {
  return images
    .filter((im) => !!im?.b64)
    .map((im) => ({ mime: im.mime || 'image/png', b64: im.b64 }));
}


export function stagedToStored(s: StagedAttachment): ShardMessageAttachment {
  const rec: ShardMessageAttachment = {
    name: s.name,
    kind: s.kind,
    mime: s.mime,
    ext: s.ext,
    size: s.size,
  };
  if (s.kind === 'file') {
    rec.text = s.text || '';
    rec.truncated = s.truncated;
  } else if (s.imageB64) {
    rec.width = s.imageWidth;
    rec.height = s.imageHeight;
    rec.dataUrl = `data:image/png;base64,${s.imageB64}`;
  }
  return rec;
}


export async function persistStaged(
  saveFile: (fileName: string, bytes: Uint8Array) => Promise<string>,
  staged: StagedAttachment[],
): Promise<ShardMessageAttachment[]> {
  const out: ShardMessageAttachment[] = [];
  for (const s of staged) {
    const rec = stagedToStored(s);
    try {
      if (s.persistBytes && s.persistBytes.length > 0) {
        const ref = await saveFile(s.name, s.persistBytes);
        rec.imageRef = ref;
        if (s.kind === 'image') {
          if (rec.dataUrl && rec.dataUrl.length > INLINE_IMAGE_MAX_B64 + 22) {
            delete rec.dataUrl;
          }
        }
      }
    } catch {}
    if (!rec.imageRef && s.kind === 'image' && rec.dataUrl && rec.dataUrl.length > INLINE_IMAGE_MAX_B64 + 22) {
      delete rec.dataUrl;
    }
    out.push(rec);
  }
  return out;
}


export async function imageDisplaySrc(
  att: ShardMessageAttachment,
  resolveRef: (ref: string) => Promise<string | null>,
): Promise<string | null> {
  if (att.kind !== 'image') return null;
  if (att.dataUrl) return att.dataUrl;
  if (att.imageRef) return resolveRef(att.imageRef);
  return null;
}


export async function imageB64(
  att: ShardMessageAttachment,
  readRef: (ref: string) => Promise<Uint8Array | null>,
): Promise<string | null> {
  if (att.kind !== 'image') return null;
  if (att.dataUrl) {
    const i = att.dataUrl.indexOf('base64,');
    return i >= 0 ? att.dataUrl.slice(i + 7) : null;
  }
  if (att.imageRef) {
    try {
      const bytes = await readRef(att.imageRef);
      if (bytes && bytes.length > 0) return bytesToB64(bytes);
    } catch {}
  }
  return null;
}
