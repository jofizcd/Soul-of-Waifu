import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  closeSync,
  createWriteStream,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const SRC_TAURI = join(ROOT, 'src-tauri');
const VENDOR_ROOT = join(ROOT, 'app', 'utils');
const CARGO_CFG = join(SRC_TAURI, '.cargo', 'config.toml');
const SHERPA_VERSION = '1.13.8';
const RELEASE_BASE = `https://github.com/k2-fsa/sherpa-onnx/releases/download/v${SHERPA_VERSION}`;
const systemTar = process.platform === 'win32' && process.env.SystemRoot
  ? join(process.env.SystemRoot, 'System32', 'tar.exe')
  : null;
const tarCommand = systemTar && existsSync(systemTar) ? systemTar : 'tar';


function archiveStem(platform, arch) {
  const p = platform === 'win32' ? 'win' : platform === 'darwin' ? 'osx' : 'linux';
  const a = { x64: 'x64', arm64: 'arm64', ia32: 'x86' }[arch] || arch;
  const cpu = p === 'linux' && a === 'arm64' ? '-cpu' : '';
  const mt = p === 'win' ? '-MT-Release' : '';
  return `sherpa-onnx-v${SHERPA_VERSION}-${p}-${a}-shared${cpu}${mt}-lib`;
}


function requiredLibFiles(platform) {
  return platform === 'win32'
    ? ['sherpa-onnx-c-api.lib', 'sherpa-onnx-cxx-api.lib']
    : ['libsherpa-onnx-c-api.so', 'libsherpa-onnx-c-api.dylib'];
}

function vendorDirName(platform, arch) {
  const a = { x64: 'x64', arm64: 'arm64', ia32: 'x86' }[arch] || arch;
  const p = platform === 'win32' ? 'win' : platform === 'darwin' ? 'osx' : 'linux';
  return `sherpa-onnx-${p}-${a}-shared`;
}

function listDir(dir) {
  try {
    return readdirSync(dir, { withFileTypes: true }).map((e) => e.name);
  } catch {
    return [];
  }
}


function findLibDir(start, platform) {
  const wanted = requiredLibFiles(platform);
  const stack = [start];
  const seen = new Set();
  while (stack.length) {
    const dir = stack.pop();
    if (seen.has(dir)) continue;
    seen.add(dir);
    const names = listDir(dir);
    if (wanted.some((w) => names.includes(w))) return dir;
    for (const name of names) {
      const child = join(dir, name);
      try {
        if (statSync(child).isDirectory()) stack.push(child);
      } catch {}
    }
  }
  return null;
}

function tarAvailable() {
  try {
    execFileSync(tarCommand, ['--version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

async function download(url, dest) {
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok || !res.body) {
    throw new Error(`HTTP ${res.status} for ${url}`);
  }
  mkdirSync(dirname(dest), { recursive: true });
  await pipeline(Readable.fromWeb(res.body), createWriteStream(dest));
}

function writeCargoConfig(dirName) {


  const value = `../app/utils/${dirName}`;
  let text = existsSync(CARGO_CFG) ? readFileSync(CARGO_CFG, 'utf8') : '';
  const line = `SHERPA_ONNX_LIB_DIR = { value = "${value}", relative = true }`;
  if (/^SHERPA_ONNX_LIB_DIR\s*=.*$/m.test(text)) {
    text = text.replace(/^SHERPA_ONNX_LIB_DIR\s*=.*$/m, line);
  } else {
    if (text && !text.endsWith('\n')) text += '\n';
    text += `[env]\n${line}\n`;
  }
  mkdirSync(dirname(CARGO_CFG), { recursive: true });
  writeFileSync(CARGO_CFG, text, 'utf8');
  return value;
}

const args = new Set(process.argv.slice(2));
const force = args.has('--force');
const checkOnly = args.has('--check');

const platform = process.platform;
const arch = process.arch;
const stem = archiveStem(platform, arch);
const dirName = vendorDirName(platform, arch);
const target = join(VENDOR_ROOT, dirName);

console.log(`host        : ${platform}/${arch}`);
console.log(`vendor dir  : ${target}`);

const existing = findLibDir(target, platform);
if (existing) {
  console.log(`\nalready vendored: ${existing}`);
  const cfg = writeCargoConfig(dirName);
  console.log(`.cargo/config.toml -> SHERPA_ONNX_LIB_DIR = ${cfg}`);
  if (!checkOnly) {
    console.log('\nnothing to do (use --force to re-fetch).');
  }
  process.exit(0);
}

if (checkOnly) {
  console.error(`\nMISSING: no sherpa-onnx runtime for ${platform}/${arch}.`);
  process.exit(1);
}

if (!tarAvailable()) {
  console.error(
    '\nERROR: `tar` with bzip2 support is required to unpack the archive.\n' +
      '  Windows 10+, macOS and most Linux images ship bsdtar/GNU tar with bzip2.'
  );
  process.exit(1);
}

const url = `${RELEASE_BASE}/${stem}.tar.bz2`;
const cache = join(homedir(), '.cache', 'soul-of-waifu', 'sherpa');
const archive = join(cache, `${stem}.tar.bz2`);

console.log(`\narchive     : ${url}`);
if (force || !existsSync(archive)) {
  console.log('downloading …');
  try {
    await download(url, archive);
  } catch (err) {
    console.error(`\ndownload failed: ${err.message}`);
    console.error(`Check the name manually: ${url}`);
    process.exit(1);
  }
} else {
  console.log(`using cached archive: ${archive}`);
}

const stage = join(cache, `stage-${dirName}`);
rmSync(stage, { recursive: true, force: true });
mkdirSync(stage, { recursive: true });
console.log('extracting …');
try {
  const archiveFd = openSync(archive, 'r');
  try {
    execFileSync(tarCommand, ['-xjf', '-', '-C', stage], { stdio: [archiveFd, 'inherit', 'inherit'] });
  } finally {
    closeSync(archiveFd);
  }
} catch {
  console.error('extraction failed');
  process.exit(1);
}

const libDir = findLibDir(stage, platform);
if (!libDir) {
  console.error(
    `\nERROR: the archive unpacked, but no ${requiredLibFiles(platform).join(' / ')} was found in it.`
  );
  process.exit(1);
}

rmSync(target, { recursive: true, force: true });
mkdirSync(target, { recursive: true });
cpRecursive(libDir, target);

const finalDir = findLibDir(target, platform);
if (!finalDir) {
  console.error('ERROR: copy did not produce a usable vendor directory.');
  process.exit(1);
}

const cfg = writeCargoConfig(dirName);
console.log(`\nvendored    : ${finalDir}`);
console.log(`.cargo/config.toml -> SHERPA_ONNX_LIB_DIR = ${cfg}`);
console.log('\nNow run: cargo build');

function cpRecursive(from, to) {
  for (const name of listDir(from)) {
    const src = join(from, name);
    const dst = join(to, name);
    if (statSync(src).isDirectory()) {
      mkdirSync(dst, { recursive: true });
      cpRecursive(src, dst);
    } else {
      copyFileSync(src, dst);
    }
  }
}
