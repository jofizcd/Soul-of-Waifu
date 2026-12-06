<script lang="ts">
  import { i18n } from '../../../i18n/translations.svelte';
  import { wizardStore } from '../../../stores/wizard.svelte';
  import { openInBrowser } from '../../../ipc';
  import { ExternalLink, Check, X, Loader2 } from 'lucide-svelte';
  const t = $derived(i18n.t.wizard);
  const PLAYER2_URL = 'https://player2.game';
  const PLAYER2_KEY = '019fa00a-5a28-72c5-b7c1-eff39c20f8f';
  type PingState = 'idle' | 'checking' | 'ok' | 'fail';
  let ping = $state<PingState>('idle');
  $effect(() => {
    wizardStore.setFooterAction({ label: t.continue, run: () => wizardStore.next() });
  });
  async function checkConnection() {
    if (ping === 'checking') return;
    ping = 'checking';
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 6000);
      const res = await fetch('http://127.0.0.1:4315/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'player2-game-key': PLAYER2_KEY,
        },
        body: JSON.stringify({
          model: 'default',
          messages: [{ role: 'user', content: 'ping' }],
          max_tokens: 1,
        }),
        signal: ctrl.signal,
      });
      clearTimeout(timer);
      ping = res.ok ? 'ok' : 'fail';
    } catch {
      ping = 'fail';
    }
  }
</script>
<div class="flex flex-col items-center text-center gap-6 max-w-2xl mx-auto w-full">
  <div class="flex items-center gap-4">
    <img src="/icons/player2.png" alt="" draggable="false" class="w-16 h-16 rounded-2xl object-contain bg-[var(--surface-glass-card)] border border-[var(--glass-border)] p-1.5 shadow-lg" />
    <h2 class="text-2xl md:text-3xl font-black tracking-tight text-[var(--text-primary)] text-left">{t.player2Title}</h2>
  </div>
  <p class="text-sm md:text-[15px] text-[var(--text-secondary)] leading-relaxed max-w-xl">{t.player2Body}</p>
  <div class="flex flex-wrap items-center justify-center gap-2.5">
    <button
      type="button"
      onclick={() => void openInBrowser(PLAYER2_URL)}
      class="h-12 px-7 rounded-2xl glass-button-primary text-sm font-bold tracking-wide cursor-pointer inline-flex items-center gap-2"
    >
      {t.player2Download} <ExternalLink class="w-4 h-4" />
    </button>
    <button
      type="button"
      onclick={() => void checkConnection()}
      disabled={ping === 'checking'}
      class="h-12 px-6 rounded-2xl bg-white/[0.03] hover:bg-[var(--surface-glass-hover)] border border-[var(--glass-border)] hover:border-[var(--glass-border-strong)] text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-all cursor-pointer disabled:opacity-50"
    >
      {#if ping === 'checking'}
        <span class="inline-flex items-center gap-2"><Loader2 class="w-4 h-4 animate-spin" />{t.player2Checking}</span>
      {:else}
        {t.player2Check}
      {/if}
    </button>
  </div>
  {#if ping === 'ok'}
    <p class="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
      <Check class="w-4 h-4" />{t.player2Ok}
    </p>
  {:else if ping === 'fail'}
    <p class="inline-flex items-center gap-1.5 text-xs text-[var(--text-secondary)] leading-relaxed max-w-md">
      <X class="w-4 h-4 shrink-0 text-[var(--text-muted)]" />{t.player2Fail}
    </p>
  {/if}
</div>