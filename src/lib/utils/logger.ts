export type LogLevel = 'debug' | 'info' | 'warn' | 'error';
export interface LogEntry {
  ts: string;
  level: LogLevel;
  target: string;
  message: string;
}
const BUFFER_CAP = 300;
const MESSAGE_CAP = 2000;
const buffer: LogEntry[] = [];

const nativeConsole = typeof console !== 'undefined'
  ? {
      debug: console.debug.bind(console),
      log: console.log.bind(console),
      warn: console.warn.bind(console),
      error: console.error.bind(console),
    }
  : null;
let consoleMirrorActive = false;
function now(): string {
  try {
    return new Date().toISOString();
  } catch {
    return '';
  }
}
export function sanitizeLogMessage(raw: unknown): string {
  let s = String(raw ?? '');
  s = s.replace(/sk-[A-Za-z0-9_-]{8,}/g, 'sk-***');
  s = s.replace(/xi-api-key\s*[:=]\s*\S+/gi, 'xi-api-key: ***');
  s = s.replace(/Bearer\s+[A-Za-z0-9\-._~+/=]+/g, 'Bearer ***');
  s = s.replace(/([?&](?:api[_-]?key|token|secret)=)[^&\s"'}]+/gi, '$1***');
  s = s.replace(
    /["']?\b(api[_-]?key|api[_-]?token|access[_-]?token|token|secret|password)\b["']?\s*[:=]\s*["']?[^\s&"',}*][^\s&"',}]*/gi,
    '$1: ***'
  );
  if (s.length > MESSAGE_CAP) s = `${s.slice(0, MESSAGE_CAP)}…[truncated]`;
  return s;
}

function consolePassthrough(level: LogLevel, target: string, message: string): void {
  try {
    if (!nativeConsole) return;
    const line = `[${target}] ${message}`;
    if (level === 'error') nativeConsole.error(line);
    else if (level === 'warn') nativeConsole.warn(line);
    else if (level === 'debug') nativeConsole.debug(line);
    else nativeConsole.log(line);
  } catch {}
}

const NOISY_PATTERNS = [
  /\[vite\]/i,
  /downloadable font/i,
  /WebGL/i,
  /THREE\./i,
  /requestAnimationFrame/i,
  /pointermove/i,
  /vrm.*lookat/i,
  /vrm.*spring/i,
  /sowlive.*motion/i,
  /canvas.*render/i,
  /audio-visualizer/i,
];

function isNoisy(target: string, message: string): boolean {
  if (target === 'console' && message.length < 5) return true;
  for (const p of NOISY_PATTERNS) {
    if (p.test(message) || p.test(target)) return true;
  }
  return false;
}

function mirrorToFile(level: LogLevel, target: string, message: string): void {
  try {
    if (level === 'debug') return;
    if (isNoisy(target, message)) return;
    if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window) {
      void import('@tauri-apps/api/core').then(({ invoke }) =>
        invoke('append_frontend_log', { level, target, message }).catch(() => {}),
      ).catch(() => {});
    }
  } catch {}
}

function push(level: LogLevel, target: string, message: string): LogEntry {
  const entry: LogEntry = { ts: now(), level, target, message: sanitizeLogMessage(message) };
  buffer.push(entry);
  if (buffer.length > BUFFER_CAP) buffer.splice(0, buffer.length - BUFFER_CAP);
  if (!consoleMirrorActive) consolePassthrough(level, target, entry.message);
  mirrorToFile(level, target, entry.message);
  return entry;
}

export const appLogger = {
  debug(target: string, message: string): void {
    push('debug', target, message);
  },
  info(target: string, message: string): void {
    push('info', target, message);
  },
  warn(target: string, message: string): void {
    push('warn', target, message);
  },
  error(target: string, message: string): void {
    push('error', target, message);
  },

  getBuffer(): LogEntry[] {
    return [...buffer];
  },

  async getFileLogs(lines = 300): Promise<string[]> {
    try {
      if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window) {
        const { invoke } = await import('@tauri-apps/api/core');
        return await invoke<string[]>('get_app_logs', { lines });
      }
    } catch {}
    return buffer.map((e) => `${e.ts} [${e.level.toUpperCase()}] - ${e.target}: ${e.message}`);
  },
  async openLogsDir(): Promise<string | null> {
    try {
      if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window) {
        const { invoke } = await import('@tauri-apps/api/core');
        return await invoke<string>('open_logs_dir');
      }
    } catch {}
    return null;
  },
  async clearLogs(): Promise<void> {
    try {
      if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window) {
        const { invoke } = await import('@tauri-apps/api/core');
        await invoke('clear_app_logs');
      }
    } catch {}
    buffer.length = 0;
  },

  installGlobalHooks(): void {
    try {
      if (typeof window === 'undefined') return;
      const w = window as any;
      if (w.__sow_log_hooks_installed) return;
      w.__sow_log_hooks_installed = true;
      window.addEventListener('error', (ev: ErrorEvent) => {
        try {
          const msg = ev?.message || 'Unknown window.error';
          const src = ev?.filename ? ` @ ${ev.filename}:${ev.lineno ?? '?'}:${ev.colno ?? '?'}` : '';
          push('error', 'window', `${msg}${src}`);
        } catch {}
      });
      window.addEventListener('unhandledrejection', (ev: PromiseRejectionEvent) => {
        try {
          const reason = (ev as any)?.reason;
          const msg =
            reason instanceof Error
              ? `${reason.message}\n${reason.stack || ''}`.slice(0, 2000)
              : String(reason ?? 'Unknown rejection').slice(0, 2000);
          push('error', 'promise', `Unhandled rejection: ${msg}`);
        } catch {}
      });
      push('info', 'app', 'Frontend logger started (console + file mirror).');
    } catch {}
  },


  mirrorConsole(): void {
    try {
      if (typeof window === 'undefined' || typeof console === 'undefined') return;
      const w = window as any;
      if (w.__sow_console_mirror_installed) return;
      w.__sow_console_mirror_installed = true;
      const orig = nativeConsole ?? {
        debug: console.debug.bind(console),
        log: console.log.bind(console),
        warn: console.warn.bind(console),
        error: console.error.bind(console),
      };
      const fmt = (args: unknown[]): { target: string; message: string } => {
        const parts = args.map((a) => {


          if (a instanceof Error) {
            const stack = typeof a.stack === 'string' ? a.stack : '';
            const body = stack && !stack.includes(a.message) ? `${a.message}\n${stack}` : stack || a.message;
            return `${a.name}: ${body}`.slice(0, 2000);
          }
          if (typeof a === 'string') return a;
          try {
            return JSON.stringify(a) ?? String(a);
          } catch {
            return String(a);
          }
        });
        const first = parts[0] || '';
        const m = /^\[([^\]\n]{1,48})\]\s?([\s\S]*)$/.exec(first);
        if (m) return { target: m[1], message: [m[2], ...parts.slice(1)].join(' ').trim() };
        return { target: 'console', message: parts.join(' ') };
      };
      const wrap =
        (level: LogLevel, fn: (...args: unknown[]) => void) =>
        (...args: unknown[]): void => {
          try {
            fn(...args);
          } catch {}
          if (consoleMirrorActive) return;
          try {
            consoleMirrorActive = true;
            const { target, message } = fmt(args);
            push(level, target, message);
          } catch {} finally {
            consoleMirrorActive = false;
          }
        };
      console.debug = wrap('debug', orig.debug) as typeof console.debug;
      console.log = wrap('info', orig.log) as typeof console.log;
      console.warn = wrap('warn', orig.warn) as typeof console.warn;
      console.error = wrap('error', orig.error) as typeof console.error;
    } catch {}
  },
};
