import type { SowLoadedModel } from './types';
import { loadSowModelFromFiles, loadSowModelFromUrl, loadSowModelFromZipBlob } from './loader';
import type { SoWLiveRenderer } from './renderer';
export interface SowSourceScope {
  kind: 'url' | 'zip' | 'files';
  url?: string;
  blob?: Blob;
  files?: Map<string, Blob>;
}
export function buildSowLoadScope(
  source: string | File | Blob | Map<string, Blob>,
  deps: {
    convertFileSrc: (p: string) => string;
    isTauri: boolean;
    expBaseUrl: string;
    resolveSource: (src: string | File | Blob | Map<string, Blob>) => Promise<SowSourceScope>;
  },
): Promise<SowSourceScope> {
  return deps.resolveSource(source);
}
export async function loadIntoRenderer(
  renderer: SoWLiveRenderer,
  scope: SowSourceScope,
  key: string,
  transformScope: string,
  expBaseUrl: string,
  motionBaseUrl?: string,
): Promise<void> {
  let loaded: SowLoadedModel;
  if (scope.kind === 'url' && scope.url) {
    loaded = await loadSowModelFromUrl(scope.url);
  } else if (scope.kind === 'zip' && scope.blob) {
    loaded = await loadSowModelFromZipBlob(scope.blob);
  } else if (scope.kind === 'files' && scope.files) {
    loaded = await loadSowModelFromFiles(scope.files);
  } else {
    throw new Error('empty model source');
  }
  renderer.setExpressionSource(expBaseUrl, loaded.expressions);
  const base = expBaseUrl.replace(/expressions\/?$/, '');
  renderer.setMotionSource(
    motionBaseUrl ?? `${base.replace(/\/+$/, '')}/motions`,
    (loaded.model.motions || []).map((m) => ({ id: m.id, groups: m.groups || ['tap'] })),
    loaded.motions,
  );
  await renderer.load(loaded, key, transformScope);
}
