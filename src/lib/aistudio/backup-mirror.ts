import { getAppRootDir, isTauri, readTextFile, saveTextFile } from '../ipc';
import { listAllStudioVersions, listStudioDrafts, replaceStudioData } from './db';
import type { StudioDraft, StudioVersion } from './types';

const RESTORE_FLAG = 'sow_ai_studio_restore_pending';
const FILE_NAME = 'drafts.json';

interface StudioMirror {
  format: 'sowpack-ai-studio';
  version: 1;
  created: string;
  drafts: StudioDraft[];
  versions: StudioVersion[];
}

async function mirrorPath(): Promise<string> {
  const root = await getAppRootDir();
  return `${root.replace(/[/\\]+$/, '')}/app/data/ai_studio/${FILE_NAME}`;
}

export interface StudioMirrorResult {
  written: number;
  failed: number;
}

export async function materializeAiStudioDrafts(): Promise<StudioMirrorResult> {
  if (!isTauri()) return { written: 0, failed: 0 };
  try {
    const drafts = await listStudioDrafts();
    const versions = await listAllStudioVersions();
    const mirror: StudioMirror = {
      format: 'sowpack-ai-studio',
      version: 1,
      created: new Date().toISOString(),
      drafts,
      versions,
    };
    await saveTextFile(await mirrorPath(), JSON.stringify(mirror, null, 2));
    return { written: drafts.length + versions.length, failed: 0 };
  } catch {
    return { written: 0, failed: 1 };
  }
}

export function markAiStudioRestorePending(): void {
  try {
    localStorage.setItem(RESTORE_FLAG, '1');
  } catch {}
}

export async function importRestoredAiStudioDrafts(): Promise<StudioMirrorResult> {
  if (!isTauri()) return { written: 0, failed: 0 };
  let pending = false;
  try {
    pending = localStorage.getItem(RESTORE_FLAG) === '1';
  } catch {}
  if (!pending) return { written: 0, failed: 0 };

  try {
    const parsed = JSON.parse(await readTextFile(await mirrorPath())) as Partial<StudioMirror>;
    if (
      parsed?.format !== 'sowpack-ai-studio'
      || !Array.isArray(parsed.drafts)
      || !Array.isArray(parsed.versions)
    ) {
      return { written: 0, failed: 1 };
    }
    await replaceStudioData(parsed.drafts, parsed.versions);
    try {
      localStorage.removeItem(RESTORE_FLAG);
    } catch {}
    return { written: parsed.drafts.length + parsed.versions.length, failed: 0 };
  } catch {
    return { written: 0, failed: 1 };
  }
}
