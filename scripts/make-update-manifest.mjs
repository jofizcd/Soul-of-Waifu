#!/usr/bin/env node
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, basename } from 'node:path';
function arg(name) {
  const i = process.argv.indexOf(`--${name}`);
  if (i === -1 || i + 1 >= process.argv.length) {
    console.error(`missing --${name}`);
    process.exit(1);
  }
  return process.argv[i + 1];
}

const bundleDir = arg('bundle-dir');
const installer = arg('installer');
const version = arg('version');
const baseUrl = arg('base-url').replace(/\/$/, '');
const notes = arg('notes');
const out = arg('out');
const platformIdx = process.argv.indexOf('--platform');
const platform = platformIdx === -1 ? 'windows-x86_64' : process.argv[platformIdx + 1];
const mergeIdx = process.argv.indexOf('--merge');
const merge = mergeIdx !== -1;

if (!/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(version)) {
  console.error(`not semver: ${version}`);
  process.exit(1);
}

const installerPath = join(bundleDir, installer);
const sigPath = `${installerPath}.sig`;
if (!existsSync(installerPath)) {
  console.error(`installer not found: ${installerPath}`);
  process.exit(1);
}
if (!existsSync(sigPath)) {
  console.error(
    `signature not found: ${sigPath}\n` +
      `rebuild with TAURI_SIGNING_PRIVATE_KEY set in GitHub Actions`
  );
  process.exit(1);
}

const signature = readFileSync(sigPath, 'utf8').trim();
if (!/^[A-Za-z0-9+/=]+\s*$/.test(signature) || signature.length < 100) {
  console.error('the .sig does not look like a Tauri signature blob; refusing to ship it');
  process.exit(1);
}


const decoded = Buffer.from(signature, 'base64').toString('utf8');
if (!decoded.includes('signature from tauri secret key')) {
  console.error('the .sig decoded but is not a Tauri minisign signature; refusing to ship it');
  process.exit(1);
}

let manifest;
if (merge && existsSync(out)) {
  manifest = JSON.parse(readFileSync(out, 'utf8'));
  if (manifest.version !== version) {
    console.error(`version mismatch: existing ${manifest.version} vs ${version}; refusing to merge`);
    process.exit(1);
  }
  manifest.notes = notes;
  manifest.pub_date = new Date().toISOString();
  manifest.platforms = manifest.platforms || {};
} else {
  manifest = {
    version,
    notes,
    pub_date: new Date().toISOString(),
    platforms: {}
  };
}
manifest.platforms[platform] = {
  signature,
  url: `${baseUrl}/${encodeURI(basename(installer))}`
};

writeFileSync(out, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
console.log(`wrote ${out} (${version}, ${platform} -> ${manifest.platforms[platform].url})`);
