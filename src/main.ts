import { isTauri } from '@tauri-apps/api/core';
import { mount } from 'svelte';
import './app.css';
import { appLogger } from './lib/utils/logger';
import { hydrateNativeStore, installNativeLocalStorage } from './lib/native-store';

function installGlobalAutofillSuppression(): void {
  const disable = (el: Element | null) => {
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
      if (!el.hasAttribute('autocomplete')) {
        el.setAttribute('autocomplete', 'off');
      }
      if (!el.hasAttribute('autocorrect')) {
        el.setAttribute('autocorrect', 'off');
      }
      if (!el.hasAttribute('autocapitalize')) {
        el.setAttribute('autocapitalize', 'off');
      }
      if (el.form && !el.form.hasAttribute('autocomplete')) {
        el.form.setAttribute('autocomplete', 'off');
      }
    }
  };

  document.addEventListener(
    'focusin',
    (e) => {
      if (e.target instanceof Element) disable(e.target);
    },
    true,
  );

  if (typeof MutationObserver !== 'undefined' && typeof document !== 'undefined') {
    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        for (const node of m.addedNodes) {
          if (node instanceof Element) {
            disable(node);
            node.querySelectorAll('input, textarea').forEach(disable);
          }
        }
      }
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }
}

if (isTauri() && /Linux/i.test(navigator.userAgent) && !/Android/i.test(navigator.userAgent)) {
  document.documentElement.dataset.platform = 'linux';
}

appLogger.installGlobalHooks();
appLogger.mirrorConsole();
installGlobalAutofillSuppression();
async function bootstrap(): Promise<void> {
  await hydrateNativeStore();
  installNativeLocalStorage();
  const { default: App } = await import('./App.svelte');
  const { installCloseFlush } = await import('./lib/persist-flush');
  await installCloseFlush();
  mount(App, {
    target: document.getElementById('app')!,
  });
}
void bootstrap().catch((err) => {
  appLogger.error('boot', `startup failed: ${String((err as Error)?.message || err)}`);
  console.error('[sow] startup failed', err);
});
