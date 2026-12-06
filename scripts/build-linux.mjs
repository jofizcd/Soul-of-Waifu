import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

function build() {
  if (process.platform !== 'linux') {
    throw new Error('tauri:build:linux requires Linux');
  }

  const find = spawnSync('sh', ['-c', 'command -v find'], { encoding: 'utf8' });
  const realFind = find.stdout?.trim();
  if (find.status !== 0 || !path.isAbsolute(realFind || '')) {
    throw new Error('Could not locate find on PATH');
  }

  const shimDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sow-linux-build-'));
  try {
    fs.writeFileSync(path.join(shimDir, 'find'), "#!/bin/sh\ncase \"$1\" in\n  /usr/lib|/usr/lib/|/usr/lib64|/usr/lib64/)\n    if grep -Fzq 'linuxdeploy-plugin-gtk.sh' \"/proc/$PPID/cmdline\"; then\n      root=$1\n      shift\n      exec \"$SOW_REAL_FIND\" \"$root\" -maxdepth 1 \"$@\"\n    fi\n    ;;\nesac\nexec \"$SOW_REAL_FIND\" \"$@\"\n", { mode: 0o755 });
    const args = ['exec', 'tauri', 'build', ...process.argv.slice(2)];
    if (!process.env.TAURI_SIGNING_PRIVATE_KEY?.trim()) {
      args.push('--config', 'src-tauri/tauri.ci.conf.json');
    }

    const result = spawnSync('pnpm', args, {
      stdio: 'inherit',
      env: {
        ...process.env,
        NO_STRIP: process.env.NO_STRIP ?? 'true',
        PATH: [shimDir, process.env.PATH].join(path.delimiter),
        SOW_REAL_FIND: realFind,
      },
    });
    if (result.error) throw result.error;
    if (result.signal) throw new Error('Tauri build interrupted by ' + result.signal);
    process.exitCode = result.status ?? 1;
  } finally {
    fs.rmSync(shimDir, { recursive: true, force: true });
  }
}

try {
  build();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
