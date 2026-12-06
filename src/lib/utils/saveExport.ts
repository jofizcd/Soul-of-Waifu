import { isTauri, saveTextFile, saveBinaryFile } from '../ipc';
import { pickSavePath } from './fileDialog';
import { appLogger } from './logger';
export interface SaveExportOptions {
  title?: string;
  filterName?: string;
  extensions?: string[];
  mime?: string;
}
function dialogFilters(opts: SaveExportOptions): { name: string; extensions: string[] }[] | undefined {
  if (!opts.extensions || opts.extensions.length === 0) return undefined;
  return [{ name: opts.filterName || 'File', extensions: opts.extensions }];
}
function anchorDownload(fileName: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  try {
    document.body.removeChild(a);
  } catch {}
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
type PickerResult = 'saved' | 'cancelled' | 'unsupported';
async function writeViaPicker(
  fileName: string,
  content: string | Blob,
  mime: string,
): Promise<PickerResult> {
  try {
    if (typeof window === 'undefined' || !('showSaveFilePicker' in window)) return 'unsupported';
    const handle = await (window as any).showSaveFilePicker({
      suggestedName: fileName,
      types: [{ description: fileName, accept: { [mime]: [`.${fileName.split('.').pop() || 'bin'}`] } }],
    });
    const writable = await handle.createWritable();
    await writable.write(content);
    await writable.close();
    return 'saved';
  } catch (err: any) {
    if (err?.name === 'AbortError') return 'cancelled';
    appLogger.warn('export', `Save picker write failed: ${String(err?.message || err).slice(0, 200)}`);
    return 'unsupported';
  }
}


export async function saveExportedText(
  fileName: string,
  content: string,
  opts: SaveExportOptions = {},
): Promise<string | null> {
  if (isTauri()) {
    const path = await pickSavePath({
      title: opts.title,
      defaultPath: fileName,
      filters: dialogFilters(opts),
    });
    if (!path) return null;
    await saveTextFile(path, content);
    return path;
  }

  const res = await writeViaPicker(fileName, content, opts.mime || 'text/plain');
  if (res === 'saved') return fileName;
  if (res === 'cancelled') return null;
  anchorDownload(fileName, new Blob([content], { type: `${opts.mime || 'text/plain'};charset=utf-8` }));
  return fileName;
}


export async function saveExportedBlob(
  fileName: string,
  blob: Blob,
  opts: SaveExportOptions = {},
): Promise<string | null> {
  if (isTauri()) {
    const path = await pickSavePath({
      title: opts.title,
      defaultPath: fileName,
      filters: dialogFilters(opts),
    });
    if (!path) return null;
    const bytes = new Uint8Array(await blob.arrayBuffer());
    await saveBinaryFile(path, bytes);
    return path;
  }

  const res = await writeViaPicker(fileName, blob, opts.mime || 'application/octet-stream');
  if (res === 'saved') return fileName;
  if (res === 'cancelled') return null;
  anchorDownload(fileName, blob);
  return fileName;
}
