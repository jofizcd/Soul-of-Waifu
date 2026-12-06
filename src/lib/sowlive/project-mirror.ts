import { isTauri, getAppRootDir, saveBinaryFile, saveTextFile, readTextFile, readFileBase64, listSowliveProjectFiles, deleteSowliveProjectFile } from '../ipc';
import { exportProjectBundle, loadProjectFromZipBlob } from './studio';
import {
  listStudioProjects,
  listStudioVersionRecords,
  loadStudioProject,
  saveStudioProject,
  saveStudioVersionRecord,
  projectNameExists,
  uniqueProjectName,
} from './db';

export const SOWLIVE_RESTORE_FLAG = 'sow_sowlive_restore_pending';
const MAX_PROJECT_BYTES = 256 * 1024 * 1024;

function safeFileId(id: string): string {
  return String(id || 'project').replace(/[^\w.-]+/g, '_').slice(0, 96) || 'project';
}

async function projectsDir(): Promise<string> {
  const root = await getAppRootDir();
  return `${root.replace(/[/\\]+$/, '')}/app/data/sowlive_projects`;
}

export interface MirrorResult {
  written: number;
  failed: number;
}

export async function materializeStudioProjects(): Promise<MirrorResult> {
  if (!isTauri()) return { written: 0, failed: 0 };
  const dir = await projectsDir();
  let written = 0;
  let failed = 0;
  const active = new Set<string>();
  const index: Array<{ id: string; name: string; updatedAt: number; file: string }> = [];
  const versionIndex: Array<{ id: string; projectName: string; label: string; updatedAt: number; file: string }> = [];
  const projects = await listStudioProjects();
  for (const summary of projects) {
    try {
      const project = await loadStudioProject(summary.id);
      if (!project) {
        failed++;
        continue;
      }
      const file = `${safeFileId(project.id)}.sowproj.zip`;
      const blob = await exportProjectBundle(project);
      await saveBinaryFile(`${dir}/${file}`, new Uint8Array(await blob.arrayBuffer()));
      active.add(file);
      index.push({ id: project.id, name: project.name, updatedAt: summary.updatedAt, file });
      written++;
    } catch {
      failed++;
    }
  }
  try {
    for (const version of await listStudioVersionRecords()) {
      try {
        const file = `version_${safeFileId(version.id)}.sowproj.zip`;
        const blob = await exportProjectBundle(version.project);
        await saveBinaryFile(`${dir}/${file}`, new Uint8Array(await blob.arrayBuffer()));
        active.add(file);
        versionIndex.push({
          id: version.id,
          projectName: version.projectName,
          label: version.label || '',
          updatedAt: version.updatedAt,
          file,
        });
        written++;
      } catch {
        failed++;
      }
    }
  } catch {}
  try {
    for (const name of await listSowliveProjectFiles()) {
      if (name.endsWith('.sowproj.zip') && !active.has(name)) {
        await deleteSowliveProjectFile(name);
      }
    }
  } catch {}
  try {
    await saveTextFile(
      `${dir}/index.json`,
      JSON.stringify(
        {
          format: 'sowpack-sowlive-projects',
          version: 1,
          created: new Date().toISOString(),
          projects: index,
          versions: versionIndex,
        },
        null,
        2,
      ),
    );
  } catch {}
  return { written, failed };
}

export function markStudioRestorePending(): void {
  try {
    localStorage.setItem(SOWLIVE_RESTORE_FLAG, '1');
  } catch {}
}

async function readMirrorProject(dir: string, name: string): Promise<Awaited<ReturnType<typeof loadProjectFromZipBlob>>> {
  const b64 = await readFileBase64(`${dir}/${name}`, MAX_PROJECT_BYTES);
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return await loadProjectFromZipBlob(new Blob([bytes as unknown as BlobPart]));
}

export async function importRestoredStudioProjects(): Promise<MirrorResult> {
  if (!isTauri()) return { written: 0, failed: 0 };
  let pending = false;
  try {
    pending = localStorage.getItem(SOWLIVE_RESTORE_FLAG) === '1';
  } catch {}
  if (!pending) return { written: 0, failed: 0 };
  const dir = await projectsDir();
  let written = 0;
  let failed = 0;
  try {
    const all = (await listSowliveProjectFiles()).filter((name) => name.endsWith('.sowproj.zip'));
    let projectFiles = all.filter((name) => !name.startsWith('version_'));
    let versionRecords: Array<{ id: string; projectName: string; label?: string; updatedAt?: number; file?: string }> = [];
    try {
      const index = JSON.parse(await readTextFile(`${dir}/index.json`)) as {
        format?: string;
        projects?: Array<{ file?: string }>;
        versions?: Array<{ id?: string; projectName?: string; label?: string; updatedAt?: number; file?: string }>;
      };
      if (index?.format === 'sowpack-sowlive-projects') {
        if (Array.isArray(index.projects)) {
          const declared = new Set(index.projects.map((p) => p.file).filter((f): f is string => typeof f === 'string'));
          projectFiles = projectFiles.filter((name) => declared.has(name));
        }
        if (Array.isArray(index.versions)) {
          versionRecords = index.versions
            .filter((v) => v && typeof v.id === 'string' && typeof v.projectName === 'string' && typeof v.file === 'string')
            .map((v) => ({
              id: v.id!,
              projectName: v.projectName!,
              label: v.label,
              updatedAt: v.updatedAt,
              file: v.file,
            }));
        }
      }
    } catch {}
    const nameMap = new Map<string, string>();
    for (const name of projectFiles) {
      try {
        const project = await readMirrorProject(dir, name);
        if (!project) {
          failed++;
          continue;
        }
        const originalName = project.name;
        const existing = await loadStudioProject(project.id);
        if (!existing && (await projectNameExists(project.name))) {
          project.name = await uniqueProjectName(project.name);
        }
        await saveStudioProject(project);
        nameMap.set(originalName, project.name);
        written++;
      } catch {
        failed++;
      }
    }
    for (const version of versionRecords) {
      try {
        if (!version.file) continue;
        const project = await readMirrorProject(dir, version.file);
        if (!project) {
          failed++;
          continue;
        }
        const projectName = nameMap.get(version.projectName) || version.projectName;
        project.name = projectName;
        await saveStudioVersionRecord({
          id: version.id,
          projectName,
          label: version.label || '',
          updatedAt: version.updatedAt || Date.now(),
          project,
        });
        written++;
      } catch {
        failed++;
      }
    }
    if (failed === 0) {
      try {
        localStorage.removeItem(SOWLIVE_RESTORE_FLAG);
      } catch {}
    }
  } catch {
    failed++;
  }
  return { written, failed };
}
