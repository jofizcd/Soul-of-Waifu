#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs';
const version = process.argv[2];
if (!version || !/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(version)) {
  console.error('usage: node scripts/bump-version.mjs <semver>');
  console.error('example: node scripts/bump-version.mjs 3.0.0');
  console.error('note: tags are v<semver>, e.g. v3.0.0 — keep package.json, tauri.conf.json and Cargo.toml in sync.');
  process.exit(1);
}
const CURRENT = JSON.parse(readFileSync('package.json', 'utf8')).version;
if (!CURRENT) {
  console.error('package.json has no version; refusing to guess');
  process.exit(1);
}
if (CURRENT === version) {
  console.error(`already at ${version}; nothing to change`);
  process.exit(1);
}

const jsonEdits = [
  ['package.json', (raw) => {
    const j = JSON.parse(raw);
    j.version = version;
    return JSON.stringify(j, null, 2) + '\n';
  }],
  ['src-tauri/tauri.conf.json', (raw) => {
    const j = JSON.parse(raw);
    j.version = version;
    return JSON.stringify(j, null, 2) + '\n';
  }]
];

const textEdits = [
  ['src-tauri/Cargo.toml', [
    [`version = "${CURRENT}"`, `version = "${version}"`],
    [`description = "Soul of Waifu v${CURRENT} Core Runtime"`,
     `description = "Soul of Waifu v${version} Core Runtime"`]
  ]]
];

let changed = 0;

for (const [path, rewrite] of jsonEdits) {
  const raw = readFileSync(path, 'utf8');
  const next = rewrite(raw);
  if (next !== raw) {
    writeFileSync(path, next, 'utf8');
    console.log(`updated ${path}`);
    changed++;
  }
}

for (const [path, pairs] of textEdits) {
  let raw = readFileSync(path, 'utf8');
  for (const [find, replace] of pairs) {
    if (!raw.includes(find)) {
      console.error(`SKIP ${path}: not found -> ${find}`);
      continue;
    }
    raw = raw.split(find).join(replace);
  }
  writeFileSync(path, raw, 'utf8');
  console.log(`updated ${path}`);
  changed++;
}

if (changed === 0) {
  console.error('nothing to change');
  process.exit(1);
}

console.log(`\nversion set to ${version}`);
console.log('the rest of the codebase reads it from CARGO_PKG_VERSION at build time');
console.log('next: git commit, then tag v' + version + ' to trigger the release workflow');
