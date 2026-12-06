import { readdirSync, readFileSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
const ROOTS = [join('src', 'lib', 'components'), join('src', 'lib', 'stores')];
const EXCLUDE_DIRS = ['i18n'];
const EXTS = ['.svelte', '.ts'];
const STRICT = process.argv.includes('--strict');
const BASELINE = process.argv.includes('--baseline');
const WRITE_BASELINE = process.argv.includes('--write-baseline');
const BASELINE_PATH = join('scripts', 'i18n-baseline.json');
const PATTERNS = [
  { name: 'cyrillic', re: /[\u0400-\u04FF]/ },
  { name: 'isRu-ternary', re: /\bisRu\s*\?/ },
  { name: 'currentLanguage-ternary', re: /currentLanguage\s*===\s*['"]ru['"]\s*\?/ },
];

function walk(dir, out = []) {
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    if (statSync(p).isDirectory()) {
      if (!EXCLUDE_DIRS.includes(e)) walk(p, out);
    } else if (EXTS.some((x) => p.endsWith(x))) {
      out.push(p);
    }
  }
  return out;
}

let totalHits = 0;
let dirtyFiles = 0;
const rows = [];
const current = {};
for (const root of ROOTS) {
  for (const file of walk(root)) {
    const lines = readFileSync(file, 'utf8').split('\n');
    const counts = { cyrillic: 0, 'isRu-ternary': 0, 'currentLanguage-ternary': 0 };
    lines.forEach((line, i) => {
      for (const p of PATTERNS) {
        if (p.re.test(line)) {
          counts[p.name]++;
          totalHits++;
          if (rows.length < 60) rows.push(`  ${relative('.', file)}:${i + 1} [${p.name}] ${line.trim().slice(0, 110)}`);
        }
      }
    });
    const n = counts.cyrillic + counts['isRu-ternary'] + counts['currentLanguage-ternary'];
    if (n > 0) {
      dirtyFiles++;
      const key = relative('.', file).replace(/\\/g, '/');
      current[key] = n;
      console.log(
        `${key}: cyrillic=${counts.cyrillic} isRu=${counts['isRu-ternary']} curLang=${counts['currentLanguage-ternary']}`
      );
    }
  }
}

console.log(`\n---\nFiles with hardcoded text: ${dirtyFiles}. Total hits: ${totalHits}.`);
if (rows.length > 0) {
  console.log(`First ${rows.length} hits:\n${rows.join('\n')}`);
}

if (WRITE_BASELINE) {
  writeFileSync(BASELINE_PATH, `${JSON.stringify(current, null, 2)}\n`, 'utf8');
  console.log(`Baseline written to ${BASELINE_PATH} (${Object.keys(current).length} files).`);
  process.exit(0);
}

if (BASELINE) {
  const base = existsSync(BASELINE_PATH)
    ? JSON.parse(readFileSync(BASELINE_PATH, 'utf8'))
    : null;
  if (!base) {
    console.error(
      `No baseline at ${BASELINE_PATH}. Create one with:\n  node scripts/i18n-check.mjs --write-baseline`
    );
    process.exit(1);
  }
  const regressions = [];
  for (const [file, n] of Object.entries(current)) {
    const was = base[file] ?? 0;
    if (n > was) regressions.push(`  ${file}: ${was} -> ${n}`);
  }
  if (regressions.length > 0) {
    console.error(`\ni18n regressions (${regressions.length}):\n${regressions.join('\n')}`);
    console.error(
      '\nMove the new strings into src/lib/i18n/*.ts, or re-record the baseline if the ' +
        'increase is intentional: node scripts/i18n-check.mjs --write-baseline'
    );
    process.exit(1);
  }
  console.log('\nNo i18n regressions against the baseline.');
  process.exit(0);
}

console.log(
  STRICT
    ? 'Strict mode: every user-visible string must use i18n.t (see src/lib/i18n/*.ts).'
    : 'Report mode. Use --baseline to fail on new hits, or --strict to require zero.'
);
if (STRICT && totalHits > 0) process.exit(1);
