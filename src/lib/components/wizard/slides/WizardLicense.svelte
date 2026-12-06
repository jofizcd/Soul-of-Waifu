<script lang="ts">
  import { i18n } from '../../../i18n/translations.svelte';
  import { wizardStore } from '../../../stores/wizard.svelte';
  import {
    getConsentStatus,
    acceptLicenseTerms,
    type ConsentStatus,
    type ConsentDocument,
  } from '../../../ipc';
  import { FileText, X, Check } from 'lucide-svelte';
  import { renderChatMarkdown } from '../../../utils/markdown';
  interface Props {
    onAccepted: () => void;
  }
  let { onAccepted }: Props = $props();
  const t = $derived(i18n.t.wizard);
  let status = $state<ConsentStatus | null>(null);
  let loaded = $state(false);
  let activeDoc = $state<ConsentDocument | null>(null);
  let ageConfirmed = $state(false);
  let termsRead = $state(false);
  let submitting = $state(false);
  let errorMessage = $state('');
  let openedAll = $state<Set<string>>(new Set());
  const requiredDocs = $derived((status?.documents ?? []).filter((d) => d.required !== false));
  const requiredCount = $derived(requiredDocs.length);
  const allOpened = $derived(openedAll.size >= requiredCount && requiredCount > 0);
  const canAccept = $derived(ageConfirmed && termsRead && allOpened && !submitting);
  void (async () => {
    status = await getConsentStatus().catch(() => null);
    loaded = true;
  })();
  function openDoc(doc: ConsentDocument) {
    activeDoc = doc;
    termsRead = true;
    if (doc.available && doc.required !== false) {
      const next = new Set(openedAll);
      next.add(doc.id);
      openedAll = next;
    }
  }
  async function accept() {
    if (!canAccept) return;
    submitting = true;
    errorMessage = '';
    try {
      const next = await acceptLicenseTerms({ age_confirmed: ageConfirmed, terms_read: termsRead });
      if (next.accepted) {
        onAccepted();
        wizardStore.acceptLicense();
      }
    } catch (e) {
      errorMessage = e instanceof Error ? e.message : String(e);
    } finally {
      submitting = false;
    }
  }
  $effect(() => {
    const disabled = !canAccept;
    wizardStore.setFooterAction({ label: t.licenseAccept, disabled, run: () => void accept() });
  });
</script>
{#if !loaded}
  <div class="flex flex-col items-center text-center gap-4 max-w-xl mx-auto py-12">
    <div class="w-8 h-8 rounded-full border-2 border-[var(--glass-border)] border-t-[var(--accent)] animate-spin"></div>
  </div>
{:else if activeDoc}
  <div class="flex flex-col gap-5 max-w-3xl mx-auto w-full">
    <div class="flex items-center justify-between gap-4">
      <div class="flex items-center gap-2.5 min-w-0">
        <FileText class="w-4 h-4 text-emerald-400 shrink-0" />
        <span class="text-sm font-bold text-[var(--text-primary)] truncate">{activeDoc.title}</span>
      </div>
      <button
        type="button"
        onclick={() => (activeDoc = null)}
        class="w-9 h-9 rounded-full bg-[var(--surface-glass-card)] hover:bg-[var(--surface-glass-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center transition-colors cursor-pointer shrink-0"
        aria-label={t.back}
      >
        <X class="w-4 h-4" />
      </button>
    </div>
    <div
      class="max-h-[50vh] overflow-y-auto sow-scroll text-sm leading-relaxed bg-black/30 border border-[var(--glass-border)] rounded-2xl p-5 md:p-7 text-left [scrollbar-gutter:stable]"
    >{@html renderChatMarkdown(activeDoc.body)}</div>
  </div>
{:else}
  <div class="flex flex-col items-center text-center gap-6 max-w-2xl mx-auto w-full">
    <div>
      <h2 class="text-2xl md:text-3xl font-black tracking-tight text-[var(--text-primary)]">{t.licenseTitle}</h2>
      <p class="mt-3 text-sm md:text-[15px] text-[var(--text-secondary)] leading-relaxed">{t.licenseSubtitle}</p>
    </div>
    <div class="w-full flex flex-col gap-2.5">
      {#each requiredDocs as doc}
        {@const seen = openedAll.has(doc.id)}
        <button
          type="button"
          onclick={() => openDoc(doc)}
          disabled={!doc.available}
          class="w-full flex items-center gap-3 px-4 py-3.5 rounded-2xl bg-white/[0.02] hover:bg-[var(--surface-glass-hover)] border transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed text-left {seen
            ? 'border-emerald-500/40'
            : 'border-[var(--glass-border)]'}"
        >
          <span
            class="w-6 h-6 rounded-full flex items-center justify-center shrink-0 {seen
              ? 'bg-emerald-500 text-white'
              : 'bg-[var(--text-muted)]/25 text-[var(--text-muted)]'}"
          >
            {#if seen}<Check class="w-3.5 h-3.5" />{/if}
          </span>
          <FileText class="w-4 h-4 text-[var(--text-muted)] shrink-0" />
          <span class="text-sm font-semibold text-[var(--text-primary)] truncate flex-1">{doc.title}</span>
        </button>
      {/each}
    </div>
    <label class="flex items-center gap-2.5 text-sm text-[var(--text-secondary)] cursor-pointer select-none">
      <input type="checkbox" checked={ageConfirmed} onchange={(e) => (ageConfirmed = e.currentTarget.checked)} />
      <span>{t.licenseAge}</span>
    </label>
    {#if !canAccept && !submitting}
      <p class="text-xs text-[var(--text-muted)]">{t.licenseOpenFirst}</p>
    {/if}
    {#if errorMessage}
      <p class="text-xs text-rose-300">{errorMessage}</p>
    {/if}
  </div>
{/if}