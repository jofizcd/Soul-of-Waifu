#!/usr/bin/env node
import { createHash } from 'node:crypto';
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const OUT_DIR = join(ROOT, 'release-content-pack');
const STAGE = join(OUT_DIR, 'stage');
const ZIP = join(OUT_DIR, 'sow-models-v1.zip');
const SHA = `${ZIP}.sha256`;

const DIRS = [
  ['app/utils/multilingual-e5-base-ONNX', 3],
  ['app/utils/bge-reranker-base-ONNX', 3],
  ['app/utils/ai_clients/detector', 5],
];
const REQUIRED = [
  'app/utils/multilingual-e5-base-ONNX/model_uint8.onnx',
  'app/utils/multilingual-e5-base-ONNX/tokenizer.json',
  'app/utils/bge-reranker-base-ONNX/model_uint8.onnx',
  'app/utils/bge-reranker-base-ONNX/tokenizer.json',
  'app/utils/ai_clients/detector/model_uint8.onnx',
  'app/utils/ai_clients/detector/tokenizer.json',
  'app/utils/ai_clients/detector/special_tokens_map.json',
  'app/utils/ai_clients/detector/tokenizer_config.json',
];

function fail(message) {
  console.error(`\nERROR: ${message}\n`);
  process.exit(1);
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { stdio: 'inherit', ...options });
  return result.status === 0;
}

function hasCommand(command, args = ['--version']) {
  const result = spawnSync(command, args, { stdio: 'ignore' });
  return result.status === 0;
}

function countFiles(dir) {
  let n = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) n += countFiles(join(dir, entry.name));
    else n++;
  }
  return n;
}

function main() {
  const missing = REQUIRED.filter((rel) => !existsSync(join(ROOT, rel)));
  if (missing.length) {
    fail(
      `model files are not present:\n  ${missing.join('\n  ')}\n` +
      'These files are gitignored on purpose. Run this script on the machine ' +
      'where the models are installed (or restore them from a backup).'
    );
  }

  rmSync(OUT_DIR, { recursive: true, force: true });
  mkdirSync(STAGE, { recursive: true });

  for (const [rel, expectedCount] of DIRS) {
    const src = join(ROOT, rel);
    const dst = join(STAGE, rel);
    mkdirSync(dirname(dst), { recursive: true });
    cpSync(src, dst, { recursive: true });
    const count = countFiles(dst);
    if (count < expectedCount) {
      fail(`${rel}: expected at least ${expectedCount} files, found ${count}`);
    }
  }

  let zipped = false;
  if (process.platform !== 'win32' && hasCommand('zip', ['-v'])) {
    zipped = run('zip', ['-r', '-9', ZIP, 'app'], { cwd: STAGE });
  } else if (process.platform === 'win32') {
    const ps = [
      '-NoProfile',
      '-Command',
      `Compress-Archive -LiteralPath '${join(STAGE, 'app')}' -DestinationPath '${ZIP}' -Force`,
    ];
    zipped = run('powershell.exe', ps);
  }
  if (!zipped && hasCommand('7z', ['i'])) {
    zipped = run('7z', ['a', '-tzip', '-mx=9', ZIP, 'app'], { cwd: STAGE });
  }
  if (!zipped || !existsSync(ZIP)) {
    fail(
      'could not create the zip. Install `zip` (Linux/macOS) or 7-Zip, or ' +
      `create it manually from ${STAGE} and write the .sha256 next to it.`
    );
  }

  const hash = createHash('sha256').update(readFileSync(ZIP)).digest('hex');
  writeFileSync(SHA, `${hash}  ${basename(ZIP)}\n`, 'utf8');

  const mb = (statSync(ZIP).size / 1024 / 1024).toFixed(1);
  console.log(`\nbuilt: ${ZIP} (${mb} MB)`);
  console.log(`sha256: ${hash}`);
  console.log('\nNext (one time):');
  console.log(`  gh release create content-pack-v1 --prerelease --title "Content pack v1 (models)" --notes "Fixed ONNX model pack for Soul of Waifu." "${ZIP}" "${SHA}"`);
  console.log('  # if the release already exists, use:');
  console.log(`  gh release upload content-pack-v1 "${ZIP}" "${SHA}" --clobber`);
  console.log('\nDirect URLs:');
  console.log(`  https://github.com/jofizcd/Soul-of-Waifu/releases/download/content-pack-v1/${basename(ZIP)}`);
  console.log(`  https://github.com/jofizcd/Soul-of-Waifu/releases/download/content-pack-v1/${basename(SHA)}`);
}

main();
