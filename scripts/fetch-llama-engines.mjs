#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
const args = process.argv.slice(2);
const checkOnly = args.includes('--check-only');
const force = args.includes('--force');
const rootFlag = args.indexOf('--backend-root');
const backendRoot = path.resolve(
  rootFlag >= 0 && args[rootFlag + 1]
    ? args[rootFlag + 1]
    : path.join(process.cwd(), 'app', 'utils', 'ai_clients', 'backend'),
);
const IS_WIN = process.platform === 'win32';
const IS_MAC = process.platform === 'darwin';
const IS_LINUX = process.platform === 'linux';
const SERVER_BIN = IS_WIN ? 'llama-server.exe' : 'llama-server';
const BUNDLED = IS_MAC ? { cpu: 'cpu' } : { cpu: 'cpu', vulkan: 'vulkan' };
const GITHUB_RELEASES = 'https://api.github.com/repos/ggml-org/llama.cpp/releases?per_page=100';
const REQUIRED_FILES_WIN = [
  'llama-server.exe',
  'llama.dll',
  'llama-common.dll',
  'llama-server-impl.dll',
  'ggml.dll',
  'ggml-base.dll',
];
function checkServerArch(serverPath) {
  if (!IS_LINUX) return true;
  const target = { x64: { machine: 62, elfClass: 2 }, arm64: { machine: 183, elfClass: 2 } }[process.arch];
  if (!target) return false;
  try {
    const fd = fs.openSync(serverPath, 'r');
    const header = Buffer.alloc(20);
    try {
      if (fs.readSync(fd, header, 0, header.length, 0) !== header.length) return false;
    } finally {
      fs.closeSync(fd);
    }
    return header.readUInt32BE(0) === 0x7f454c46
      && header[4] === target.elfClass
      && header[5] === 1
      && header.readUInt16LE(18) === target.machine;
  } catch {
    return false;
  }
}
function missingEngineFiles(key, dir = path.join(backendRoot, key)) {
  if (IS_WIN) {
    const files = [...REQUIRED_FILES_WIN];
    if (key === 'vulkan') files.push('ggml-vulkan.dll');
    return files.filter((file) => !fs.existsSync(path.join(dir, file)));
  }
  const missing = [];
  const serverPath = path.join(dir, SERVER_BIN);
  if (!fs.existsSync(serverPath)) missing.push(SERVER_BIN);
  else if (!checkServerArch(serverPath)) missing.push(SERVER_BIN + ' (invalid ELF or wrong architecture)');
  let files = [];
  try {
    files = fs.readdirSync(dir, { withFileTypes: true })
      .filter((entry) => {
        if (entry.isFile()) return true;
        if (!entry.isSymbolicLink()) return false;
        if (fs.existsSync(path.join(dir, entry.name))) return true;
        missing.push(`${entry.name} (broken symbolic link)`);
        return false;
      })
      .map((entry) => entry.name);
  } catch {}
  const hasLib = (pre) => files.some((f) => f.startsWith(pre) && (f.endsWith('.so') || f.endsWith('.dylib') || f.includes('.so.')));
  if (!hasLib('libllama')) missing.push('libllama.{so,dylib}');
  if (!hasLib('libggml-base') && !hasLib('libggml')) missing.push('libggml*.{so,dylib}');
  if (key === 'vulkan' && !hasLib('libggml-vulkan')) missing.push('libggml-vulkan.{so,dylib}');
  return missing;
}
function isInstalled(key) {
  return missingEngineFiles(key).length === 0;
}
function backendRootFor(key) {
  return path.join(backendRoot, key);
}
function copyTree(src, dst) {
  fs.cpSync(src, dst, { recursive: true, force: true, verbatimSymlinks: !IS_WIN });
}
function extractArchive(zipPath, destDir) {
  fs.mkdirSync(destDir, { recursive: true });
  if (/\.(?:tar\.gz|tgz)$/i.test(zipPath)) {
    execFileSync('tar', ['-xf', zipPath, '-C', destDir], { stdio: 'inherit' });
    return;
  }
  if (IS_WIN) {
    execFileSync(
      'powershell',
      ['-NoProfile', '-Command', `Expand-Archive -LiteralPath '${zipPath.replace(/'/g, "''")}' -DestinationPath '${destDir.replace(/'/g, "''")}' -Force`],
      { stdio: 'inherit' },
    );
    return;
  }
  try {
    execFileSync('unzip', ['-q', '-o', zipPath, '-d', destDir], { stdio: 'inherit' });
    return;
  } catch {
    console.log('[engines] `unzip` not found, falling back to `tar -xf` …');
  }
  execFileSync('tar', ['-xf', zipPath, '-C', destDir], { stdio: 'inherit' });
}

function findServerBinary(dir, depth) {
  if (depth < 0) return null;
  if (fs.existsSync(path.join(dir, SERVER_BIN))) return dir;
  let entries = [];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return null;
  }
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    if (entry.name === '__MACOSX') continue;
    const found = findServerBinary(path.join(dir, entry.name), depth - 1);
    if (found) return found;
  }
  return null;
}
function locateBinariesRoot(staging) {
  return findServerBinary(staging, 3);
}

function buildNumber(tag) {
  const match = /^b(\d+)$/.exec(String(tag || '').trim());
  return match ? Number(match[1]) : null;
}

async function listReleases() {
  const headers = { 'User-Agent': 'Soul-of-Waifu-CI' };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const out = [];
  for (const page of [1, 2, 3]) {
    const res = await fetch(`${GITHUB_RELEASES}&page=${page}`, { headers });
    if (!res.ok) throw new Error(`GitHub API returned HTTP ${res.status}`);
    const list = await res.json();
    if (!Array.isArray(list) || list.length === 0) break;
    out.push(...list);
    if (list.length < 100) break;
  }
  return out;
}

async function latestNightlyTag() {
  const list = await listReleases();
  let best = null;
  for (const release of list) {
    const n = buildNumber(release.tag_name);
    if (n !== null && (best === null || n > best.n)) best = { n, tag: release.tag_name };
  }
  if (best) return best.tag;
  const stable = list.find((r) => !r.prerelease && !r.draft && /^v\d+\.\d+\.\d+$/.test(String(r.tag_name || '').trim()));
  if (stable) {
    console.log(`[engines] no bXXXX nightly in reach, falling back to stable ${stable.tag_name}`);
    return stable.tag_name;
  }
  throw new Error('No bXXXX nightly or stable release found');
}

function assetPatterns(key) {
  const arch = process.arch === 'arm64' ? 'arm64' : 'x64';
  if (IS_WIN) {
    if (key === 'cuda') return [`llama-.*-bin-win-cuda-[\\w.]+-${arch}\\.zip`, `llama-.*-bin-win-cuda.*${arch}\\.zip`];
    if (key === 'vulkan') return [`llama-.*-bin-win-vulkan-.*${arch}\\.zip`];
    if (key === 'hip') return [`llama-.*-bin-win-(rocm|hip).*${arch}\\.zip`];
    if (key === 'sycl') return [`llama-.*-bin-win-sycl.*${arch}\\.zip`];
    return [`llama-.*-bin-win-cpu-.*${arch}\\.zip`];
  }
  if (IS_MAC) {
    return [`llama-.*-bin-macos-${arch}\\.(zip|tar\\.gz)`];
  }
  const extension = '(?:zip|tar\\.gz|tgz)';
  const platform = 'llama-.*-bin-(?:ubuntu|linux)';
  const backend = { cuda: 'cuda', vulkan: 'vulkan', hip: '(?:rocm|hip)', cpu: 'cpu' }[key];
  const patterns = [platform + '-' + backend + '[\\w.-]*-' + arch + '\\.' + extension];
  if (key === 'cpu') patterns.push(platform + '-' + arch + '\\.' + extension);
  return patterns;
}

async function resolveAsset(tag, key) {
  const headers = { 'User-Agent': 'Soul-of-Waifu-CI' };
  const tries = [tag];
  if (buildNumber(tag) === null) tries.unshift(tag);
  const list = await listReleases();
  const ordered = [];
  const exact = list.find((r) => r.tag_name === tag);
  if (exact) ordered.push(exact);
  for (const r of list) {
    if (r.tag_name === tag) continue;
    const n = buildNumber(r.tag_name);
    if (n !== null) ordered.push(r);
    if (ordered.length > 12) break;
  }
  for (const release of ordered) {
    let assets = release.assets || [];
    if (assets.length === 0) {
      try {
        const res = await fetch(`https://api.github.com/repos/ggml-org/llama.cpp/releases/tags/${release.tag_name}`, { headers });
        if (res.ok) assets = (await res.json()).assets || [];
      } catch {}
    }
    for (const pattern of assetPatterns(key)) {
      const re = new RegExp(`^${pattern}$`);
      const hit = assets.find((a) => re.test(a.name || ''));
      if (hit) {
        if (hit.tag_name && hit.tag_name !== tag) console.log(`[engines] ${key}: ${tag} has no match, using ${hit.tag_name} asset ${hit.name}`);
        return { name: hit.name, url: hit.browser_download_url, tag: release.tag_name };
      }
    }
  }
  return null;
}

async function download(url, dest) {
  const headers = { 'User-Agent': 'Soul-of-Waifu-CI' };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(`Download failed: HTTP ${res.status} for ${url}`);
  const buffer = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(dest, buffer);
  return buffer.length;
}

function writeVersionMap(entries) {
  const versionFile = path.join(backendRoot, 'version.json');
  let json = {};
  try {
    json = JSON.parse(fs.readFileSync(versionFile, 'utf8'));
  } catch {}
  for (const [key, value] of Object.entries(entries)) json[key] = value;
  for (const key of Object.keys(json)) {
    if (!fs.existsSync(path.join(backendRoot, key, SERVER_BIN))) delete json[key];
  }
  fs.mkdirSync(path.dirname(versionFile), { recursive: true });
  fs.writeFileSync(versionFile, `${JSON.stringify(json, null, 2)}\n`);
}

async function main() {
  const keys = Object.keys(BUNDLED);
  const missing = keys.filter((key) => !isInstalled(key));
  if (checkOnly) {
    if (missing.length > 0) {
      for (const key of missing) {
        console.error(`[engines] ${key}: missing ${missingEngineFiles(key).join(', ')}`);
      }
      console.error('[engines] run: node scripts/fetch-llama-engines.mjs');
      process.exit(1);
    }
    console.log(`[engines] ${keys.join(' and ')} backend(s) are present.`);
    return;
  }
  if (missing.length === 0 && !force) {
    console.log(`[engines] ${keys.join(' and ')} backend(s) already present; nothing to do.`);
    return;
  }

  const tag = await latestNightlyTag();
  const targets = force ? keys : missing;
  console.log(`[engines] staging llama.cpp ${tag} for: ${targets.join(', ')}`);

  const written = [];
  const usedTags = {};
  for (const key of targets) {
    const found = await resolveAsset(tag, key);
    if (!found) throw new Error(`No upstream asset for backend "${key}" on ${process.platform}/${process.arch} (tried ${tag} and recent nightlies)`);
    const { name: asset, url } = found;
    usedTags[key] = found.tag;
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sow-engine-'));
    const extension = asset.match(/\.(?:tar\.gz|tgz|zip)$/i)[0];
    const archive = path.join(tmpDir, 'engine' + extension);
    const staging = path.join(tmpDir, 'stage');
    try {
      console.log('[engines] downloading ' + asset + ' …');
      const bytes = await download(url, archive);
      console.log('[engines] extracting ' + asset + ' (' + (bytes / 1024 / 1024).toFixed(1) + ' MB) …');
      extractArchive(archive, staging);
      const sourceDir = locateBinariesRoot(staging);
      if (!sourceDir) throw new Error(asset + ' has no ' + SERVER_BIN + ' in staging tree');
      const invalid = missingEngineFiles(key, sourceDir);
      if (invalid.length) throw new Error(asset + ': missing or invalid files: ' + invalid.join(', '));
      fs.rmSync(backendRootFor(key), { recursive: true, force: true });
      copyTree(sourceDir, backendRootFor(key));
      if (!isInstalled(key)) throw new Error('after staging ' + key + ', still missing: ' + missingEngineFiles(key).join(', '));
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
    written.push(key);
    console.log(`[engines] ${key} staged.`);
  }
  const versionTags = {};
  for (const key of written) versionTags[key] = usedTags[key] || tag;
  writeVersionMap(versionTags);
  console.log('[engines] done.');
}

main().catch((err) => {
  console.error(`[engines] ${err?.message || err}`);
  process.exit(1);
});
