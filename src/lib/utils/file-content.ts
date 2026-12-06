import { readFileBase64, readTextFile } from '../ipc';
const MIME_BY_EXT: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  bmp: 'image/bmp',
  avif: 'image/avif',
  svg: 'image/svg+xml',
  json: 'application/json',
  txt: 'text/plain',
  md: 'text/markdown',
  markdown: 'text/markdown',
  csv: 'text/csv',
  log: 'text/plain',
  yaml: 'text/yaml',
  yml: 'text/yaml',
  xml: 'application/xml',
  html: 'text/html',
  css: 'text/css',
  js: 'text/javascript',
  ts: 'text/plain',
  py: 'text/x-python',
  ini: 'text/plain',
  cfg: 'text/plain',
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};
export function fileNameFromPath(path: string): string {
  const parts = String(path || '').split(/[\\/]/);
  return parts.pop() || '';
}
export function fileExtension(path: string): string {
  const name = fileNameFromPath(path);
  const idx = name.lastIndexOf('.');
  if (idx <= 0) return '';
  return name.slice(idx + 1).toLowerCase();
}
export function guessMimeType(pathOrName: string): string {
  return MIME_BY_EXT[fileExtension(pathOrName)] || 'application/octet-stream';
}
export const CARD_FILE_EXTENSIONS = ['png', 'json'];
export const MAX_IMAGE_FILE_BYTES = 32 * 1024 * 1024;
export function isCardFilePath(path: string): boolean {
  return CARD_FILE_EXTENSIONS.includes(fileExtension(path));
}
export function filterCardFilePaths(paths: string[]): string[] {
  return (paths || []).filter((p) => isCardFilePath(p));
}
export function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(String(b64 || '').trim());
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
export async function readFileBytesFromPath(path: string, maxBytes?: number): Promise<Uint8Array> {
  return base64ToBytes(await readFileBase64(path, maxBytes));
}
export async function readFileDataUrlFromPath(path: string, maxBytes?: number): Promise<string> {
  const b64 = await readFileBase64(path, maxBytes);
  return `data:${guessMimeType(path)};base64,${b64}`;
}


export async function readFileTextFromPath(path: string): Promise<string> {
  return await readTextFile(path);
}



export async function readFileAsFileObject(path: string, maxBytes?: number): Promise<File> {
  const bytes = await readFileBytesFromPath(path, maxBytes);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new File([copy.buffer], fileNameFromPath(path), { type: guessMimeType(path) });
}
