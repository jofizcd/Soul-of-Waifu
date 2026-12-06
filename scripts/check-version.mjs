#!/usr/bin/env node
import { readFileSync } from 'node:fs';
const problems = [];
function read(path) {
  try {
    return readFileSync(path, 'utf8');
  } catch {
    return null;
  }
}
const pkg = JSON.parse(read('package.json') ?? '{}');
const tauri = JSON.parse(read('src-tauri/tauri.conf.json') ?? '{}');
const cargo = read('src-tauri/Cargo.toml') ?? '';
const cargoVersion = cargo.match(/^version\s*=\s*"([^"]+)"/m)?.[1];

const declared = {
  'package.json': pkg.version,
  'src-tauri/tauri.conf.json': tauri.version,
  'src-tauri/Cargo.toml': cargoVersion
};

const unique = new Set(Object.values(declared).filter(Boolean));
if (unique.size !== 1) {
  problems.push(
    `version mismatch:\n` +
      Object.entries(declared)
        .map(([k, v]) => `  ${k}: ${v ?? '(missing)'}`)
        .join('\n') +
      `\n  fix: node scripts/bump-version.mjs <semver>`
  );
}


const versionLiteral = /["'`]v?\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?["'`]/g;
const guarded = [
  'src-tauri/src/lib.rs',
  'src-tauri/src/services/app_logger.rs',
  'src-tauri/src/services/backup.rs',
  'src-tauri/src/services/support.rs',
  'src-tauri/src/services/migration.rs'
];

for (const path of guarded) {
  const text = read(path);
  if (!text) continue;
  text.split(/\r?\n/).forEach((line, i) => {
    if (line.includes('//') || line.includes('///')) return;
    const hits = line.match(versionLiteral);
    if (!hits) return;
    problems.push(
      `${path}:${i + 1} hardcodes a version literal (${hits.join(', ')}); ` +
        `use env!("CARGO_PKG_VERSION") instead`
    );
  });
}

if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}

console.log(`version consistent: ${[...unique][0]}`);
