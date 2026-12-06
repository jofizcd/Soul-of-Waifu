import { getAvatarUrlAsync, resolveAvatarUrl } from './avatar';

export interface AvatarSource {
  readonly src: string;
  readonly failed: boolean;
  markFailed(): void;
  reload(): void;
}

export function createAvatarSource(
  getRaw: () => string | null | undefined,
): AvatarSource {
  let src = $state(resolveAvatarUrl(getRaw()));
  let failed = $state(false);
  let attempt = $state(0);
  $effect(() => {
    const version = attempt;
    const raw = String(getRaw() ?? '').trim();
    failed = false;
    src = raw ? resolveAvatarUrl(raw) : '';
    if (!raw) return;
    let cancelled = false;
    void getAvatarUrlAsync(raw)
      .then((resolved) => {
        if (cancelled || version !== attempt) return;
        if (resolved && resolved !== src) {
          src = resolved;
          failed = false;
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  });
  return {
    get src() {
      return src;
    },
    get failed() {
      return failed;
    },
    markFailed() {
      failed = true;
    },
    reload() {
      attempt += 1;
    },
  };
}
