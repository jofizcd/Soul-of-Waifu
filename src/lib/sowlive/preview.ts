import { convertFileSrc } from '@tauri-apps/api/core';
import { EMOTION_SPECS } from '../i18n/emotion-specs';
import type { SowSourceScope } from './renderer-host';

let queue = Promise.resolve();
function enqueue<T>(job: () => Promise<T>) {
  const result = queue.then(job);
  queue = result.then(() => {}, () => {});
  return result;
}

export function modelCover(scope: SowSourceScope, size = 384) {
  return enqueue(async () => {
    const { SoWLiveRenderer } = await import('./renderer');
    const { loadIntoRenderer } = await import('./renderer-host');
    const canvas = document.createElement('canvas');
    const renderer = await SoWLiveRenderer.create(canvas);
    try {
      let ready = false;
      renderer.onStatus = status => { ready = status === 'ready'; };
      await loadIntoRenderer(renderer, scope, 'library-preview', 'thumbnail', '');
      renderer.pause();
      if (!ready) return null;
      renderer.doResize(size, size);
      renderer.setFraming('full');
      const data = renderer.snapshotDataUrl(size, 'image/webp');
      return data ? await (await fetch(data)).blob() : null;
    } finally {
      renderer.destroy();
      canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext();
    }
  });
}

async function vrmPreview(url: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(String(res.status));
  const bytes = await res.arrayBuffer();
  const view = new DataView(bytes);
  const length = view.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 20, length)));
  const old = json.extensions?.VRM?.meta?.texture;
  const index = json.extensions?.VRMC_vrm?.meta?.thumbnailImage ?? json.textures?.[old]?.source;
  const image = json.images?.[index];
  const buffer = json.bufferViews?.[image?.bufferView];
  if (buffer?.buffer === 0 && buffer.byteLength > 0) {
    const start = 28 + length + (buffer.byteOffset || 0);
    if (start + buffer.byteLength <= bytes.byteLength) {
      return new Blob([bytes.slice(start, start + buffer.byteLength)], { type: image.mimeType });
    }
  }
  const THREE = await import('three');
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const { VRMLoaderPlugin, VRMUtils } = await import('@pixiv/three-vrm');
  const loader = new GLTFLoader();
  loader.register(parser => new VRMLoaderPlugin(parser));
  const gltf = await loader.parseAsync(bytes, url.slice(0, url.lastIndexOf('/') + 1));
  const scene = gltf.scene;
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  try {
    renderer.setSize(300, 375);
    if (gltf.userData.vrm?.meta?.metaVersion === '0') scene.rotation.y = Math.PI;
    const box = new THREE.Box3().setFromObject(scene);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const half = Math.max(size.y, size.x / 0.8, 0.1) * 0.54;
    const camera = new THREE.OrthographicCamera(-half * 0.8, half * 0.8, half, -half, 0.01, half * 20);
    camera.position.copy(center);
    camera.position.z += half * 6;
    scene.add(new THREE.AmbientLight(0xffffff, 1.6));
    const key = new THREE.DirectionalLight(0xffffff, 2);
    key.position.set(1, 2, 4);
    scene.add(key);
    renderer.render(scene, camera);
    return await new Promise<Blob | null>(resolve => renderer.domElement.toBlob(resolve));
  } finally {
    VRMUtils.deepDispose(scene);
    renderer.dispose();
    renderer.forceContextLoss();
  }
}

export async function avatarPreview(path: string, kind: 'images' | 'sowlive' | 'vrm', signal: AbortSignal) {
  const root = path.replace(/[\\/]+$/, '');
  const url = convertFileSrc(root);
  if (kind === 'images') {
    for (const file of EMOTION_SPECS.flatMap(({ id }) => [id + '.png', id + '.gif', id + '.webp'])) {
      const res = await fetch(convertFileSrc(root + '/' + file), { signal }).catch(() => null);
      if (res?.ok) return res.blob();
      if (signal.aborted) return null;
    }
    return null;
  }
  if (kind === 'vrm') return enqueue(() => signal.aborted ? Promise.resolve(null) : vrmPreview(url));
  if (/\.(sowlive|zip)$/i.test(root)) {
    const res = await fetch(url, { signal });
    if (!res.ok) return null;
    const blob = await res.blob();
    const cover = await modelCover({ kind: 'zip', blob }).catch(() => null);
    if (cover || signal.aborted) return cover;
    const { parseZipEntries, inflateEntry } = await import('./loader');
    const entry = parseZipEntries(await blob.arrayBuffer()).find(e => /(^|\/)cover\.(webp|png)$/i.test(e.name));
    return entry ? new Blob([await inflateEntry(entry) as BlobPart]) : null;
  }
  return modelCover({ kind: 'url', url: convertFileSrc(root + '/model.json') });
}
