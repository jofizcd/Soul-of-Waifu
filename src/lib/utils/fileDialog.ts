import { open, save } from '@tauri-apps/plugin-dialog';
import { isTauri } from '../ipc';
export interface PickDirectoryOptions {
  title?: string;
  defaultPath?: string;
}
export interface PickFileOptions {
  title?: string;
  defaultPath?: string;
  filters?: { name: string; extensions: string[] }[];
}
export async function pickDirectory(options?: PickDirectoryOptions): Promise<string | null> {
  try {
    const rawPath = options?.defaultPath ? options.defaultPath.trim() : '';
    const defaultPath = rawPath && /^[a-zA-Z]:[\\/]|^\\\\|^\//.test(rawPath) ? rawPath : undefined;
    const selected = await open({
      directory: true,
      multiple: false,
      title: options?.title || 'Выберите папку / Select Folder',
      defaultPath
    });
    if (selected && typeof selected === 'string') {
      return selected;
    }
    if (Array.isArray(selected) && selected.length > 0 && typeof selected[0] === 'string') {
      return selected[0];
    }
    if (Array.isArray(selected) && selected.length > 0 && typeof selected[0] === 'string') {
      return selected[0];
    }
    if (Array.isArray(selected) && selected.length > 0 && typeof selected[0] === 'string') {
      return selected[0];
    }
  } catch (err) {
    console.warn('[FileDialog] pickDirectory error:', err);
  }
  if (isTauri()) return null;
  try {
    if (typeof window !== 'undefined' && 'showDirectoryPicker' in window) {
      const handle = await (window as any).showDirectoryPicker({
        id: 'sow-dir-picker',
        mode: 'read'
      });
      if (handle && handle.name) {
        if (options?.defaultPath && options.defaultPath.includes('/')) {
          const parent = options.defaultPath.substring(0, options.defaultPath.lastIndexOf('/'));
          return `${parent}/${handle.name}`;
        }
        return handle.name;
      }
    }
  } catch (e: any) {
    if (e.name === 'AbortError') return null;
  }

  return null;
}


export async function pickSavePath(options?: PickFileOptions): Promise<string | null> {
  try {
    const selected = await save({
      title: options?.title || 'Сохранить как... / Save As...',
      defaultPath: options?.defaultPath,
      filters: options?.filters
    });

    if (selected && typeof selected === 'string') {
      return selected;
    }
  } catch {}
  if (isTauri()) return null;

  try {
    if (typeof window !== 'undefined' && 'showSaveFilePicker' in window) {
      const handle = await (window as any).showSaveFilePicker({
        suggestedName: options?.defaultPath ? options.defaultPath.split(/[/\\]/).pop() : undefined
      });
      if (handle && handle.name) {
        return handle.name;
      }
    }
  } catch (e: any) {
    if (e.name === 'AbortError') return null;
  }

  return null;
}


export async function pickFile(options?: PickFileOptions): Promise<string | null> {
  try {
    const selected = await open({
      multiple: false,
      directory: false,
      title: options?.title || 'Выберите файл / Select File',
      defaultPath: options?.defaultPath,
      filters: options?.filters
    });

    if (selected && typeof selected === 'string') {
      return selected;
    }
  } catch (err) {
    console.warn('[FileDialog] pickFile error:', err);
  }
  if (isTauri()) return null;

  try {
    if (typeof window !== 'undefined' && 'showOpenFilePicker' in window) {
      const types = options?.filters?.map(f => ({
        description: f.name,
        accept: { 'application/octet-stream': f.extensions.map(ext => `.${ext}`) }
      }));

      const handles = await (window as any).showOpenFilePicker({
        multiple: false,
        types: types && types.length > 0 ? types : undefined
      });

      if (handles && handles.length > 0 && handles[0].name) {
        return handles[0].name;
      }
    }
  } catch (e: any) {
    if (e.name === 'AbortError') return null;
  }

  return null;
}





export async function pickFiles(options?: PickFileOptions): Promise<string[]> {
  try {
    const selected = await open({
      multiple: true,
      directory: false,
      title: options?.title || 'Выберите файлы / Select Files',
      defaultPath: options?.defaultPath,
      filters: options?.filters
    });

    if (typeof selected === 'string') return selected ? [selected] : [];
    if (Array.isArray(selected)) {
      return selected.filter((p): p is string => typeof p === 'string' && !!p);
    }
  } catch (err) {
    console.warn('[FileDialog] pickFiles error:', err);
  }
  return [];
}
