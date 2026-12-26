<script lang="ts">
  import { settingsStore } from '../../stores/settings.svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { sow_toast } from '../../stores/toast.svelte';
  import { tokenStore } from '../../stores/tokens.svelte';
  import { dialogStore } from '../../stores/dialog.svelte';
  import { tooltip } from '../../utils/tooltip';
  import SowSearch from '../ui/SowSearch.svelte';
  import { resolveAvatarUrl } from '../../utils/avatar';
  import { pickFile } from '../../utils/fileDialog';
  import { readFileDataUrlFromPath, MAX_IMAGE_FILE_BYTES } from '../../utils/file-content';
  import { isTauri } from '../../ipc';
  import type { UserPersona } from '../../types/contracts';
  import {
    Users,
    User,
    Plus,
    Trash2,
    Save,
    Check,
    ArrowLeft,
    Image as ImageIcon,
    Star,
    Search,
    X,
    Copy,
    Info,
  } from 'lucide-svelte';
  interface Props {
    onBack?: () => void;
  }
  let { onBack }: Props = $props();
  let searchQuery = $state('');
  let selectedPersonaKey = $state<string>('');
  let personaName = $state('');
  let personaDescription = $state('');
  let personaAvatar = $state('');
  let isSaving = $state(false);
  let copiedMacro = $state<string | null>(null);
  let personaAvatarInput: HTMLInputElement | null = $state(null);
  const MACROS = $derived([
    { label: '{{user}}', desc: i18n.t.editorPersonas.macroUserDesc },
    { label: '{{char}}', desc: i18n.t.editorPersonas.macroCharDesc },
    { label: '{{persona}}', desc: i18n.t.editorPersonas.macroPersonaDesc },
  ]);
  function copyMacro(token: string) {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(token);
      copiedMacro = token;
      sow_toast(i18n.t.editorPersonas.toastCopied.replace('{token}', token), i18n.t.editorPersonas.toastMacroTitle, 'info', 1400);
      setTimeout(() => {
        if (copiedMacro === token) copiedMacro = null;
      }, 1500);
    }
  }
  function insertMacro(token: string) {
    personaDescription = personaDescription ? `${personaDescription} ${token}` : token;
  }
  const personasMap = $derived(settingsStore.userData?.personas || {});
  const defaultPersonaKey = $derived(settingsStore.userData?.default_persona || 'default');
  const filteredPersonaKeys = $derived.by(() => {
    const keys = Object.keys(personasMap);
    const q = searchQuery.trim().toLowerCase();
    if (!q) return keys;
    return keys.filter((key) => {
      const p = personasMap[key];
      const name = (p?.name || key).toLowerCase();
      const desc = (p?.description || '').toLowerCase();
      return name.includes(q) || desc.includes(q) || key.toLowerCase().includes(q);
    });
  });
  $effect(() => {
    const keys = Object.keys(personasMap);
    if (!selectedPersonaKey && keys.length > 0) {
      const target = personasMap[defaultPersonaKey] ? defaultPersonaKey : keys[0];
      selectPersona(target);
    }
  });
  function selectPersona(key: string) {
    selectedPersonaKey = key;
    const p = personasMap[key];
    if (p) {
      personaName = p.name || p.user_name || key;
      personaDescription = p.description || p.user_description || '';
      personaAvatar = p.avatar || p.user_avatar || '';
    } else {
      personaName = key;
      personaDescription = '';
      personaAvatar = '';
    }
  }
  function createNewPersona() {
    const newKey = `persona_${Date.now()}`;
    selectedPersonaKey = newKey;
    personaName = i18n.t.editorPersonas.newPersonaName;
    personaDescription = '';
    personaAvatar = '';
    sow_toast(i18n.t.editorPersonas.toastCreated, i18n.t.editorPersonas.toastSection, 'info', 1800);
  }
  function handleSavePersona() {
    if (!personaName.trim()) {
      sow_toast(i18n.t.editorPersonas.toastNeedName, i18n.t.editorPersonas.toastSaveError, 'warning', 2000);
      return;
    }
    const key = selectedPersonaKey || `persona_${Date.now()}`;
    const personaData: UserPersona = {
      id: key,
      name: personaName.trim(),
      user_name: personaName.trim(),
      description: personaDescription.trim(),
      user_description: personaDescription.trim(),
      avatar: personaAvatar.trim() || undefined,
      user_avatar: personaAvatar.trim() || undefined,
      created_at: new Date().toISOString(),
    };
    settingsStore.savePersona(key, personaData);
    isSaving = true;
    sow_toast(i18n.t.editorPersonas.toastSaved.replace('{name}', personaName.trim()), i18n.t.editorPersonas.toastSection, 'success', 2000);
    setTimeout(() => {
      isSaving = false;
    }, 1800);
  }
  async function handleDeletePersona(key: string) {
    const allKeys = Object.keys(personasMap);
    if (allKeys.length <= 1) {
      sow_toast(i18n.t.editorPersonas.toastDeleteLast, i18n.t.editorPersonas.toastSection, 'warning', 2500);
      return;
    }
    const targetName = personasMap[key]?.name || key;
    const confirmed = await dialogStore.confirm(
      i18n.t.editorPersonas.deleteConfirmTitle,
      i18n.t.editorPersonas.deleteConfirmText.replace('{name}', targetName)
    );
    if (!confirmed) return;
    settingsStore.deletePersona(key);
    sow_toast(i18n.t.editorPersonas.toastDeleted.replace('{name}', targetName), i18n.t.editorPersonas.toastSection, 'info', 2000);
    const remaining = Object.keys(settingsStore.userData?.personas || {});
    if (remaining.length > 0) {
      selectPersona(remaining[0]);
    } else {
      createNewPersona();
    }
  }
  function handleSetDefaultPersona(key: string) {
    settingsStore.setDefaultPersona(key);
    sow_toast(i18n.t.editorPersonas.toastDefaultUpdated, i18n.t.editorPersonas.toastSection, 'success', 2000);
  }
  function handleAvatarFile(e: Event) {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      personaAvatar = String(reader.result || '');
      sow_toast(i18n.t.editorPersonas.toastAvatarLoaded, i18n.t.editorPersonas.toastSection, 'info', 1800);
    };
    reader.readAsDataURL(file);
    input.value = '';
  }


  async function browseAvatarFile() {
    if (isTauri()) {
      try {
        const selected = await pickFile({
          title: i18n.t.editorPersonas.chooseFile,
          filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'avif', 'svg'] }],
        });
        if (!selected) return;
        personaAvatar = await readFileDataUrlFromPath(selected, MAX_IMAGE_FILE_BYTES);
        sow_toast(i18n.t.editorPersonas.toastAvatarLoaded, i18n.t.editorPersonas.toastSection, 'info', 1800);
      } catch (err) {
        console.warn('Persona avatar pick failed:', err);
      }
      return;
    }
    personaAvatarInput?.click();
  }
  const tokenText = (text: string | null | undefined) =>
    `${tokenStore.approximate(text) ? '≈' : ''}${tokenStore.count(text)}`;
  const tokenHint = (text: string | null | undefined) =>
    tokenStore.approximate(text) ? i18n.t.common.approxHint : undefined;
</script>
<div class="h-full flex flex-col bg-[var(--bg-primary)] text-[var(--text-primary)] overflow-hidden font-sans">
  <header
    class="h-14 border-b border-[var(--glass-border)] bg-[var(--surface-glass)] backdrop-blur-xl px-4 flex items-center justify-between shrink-0 z-20 shadow-md gap-3"
  >
    <div class="flex items-center gap-3 min-w-0">
      <button
        type="button"
        onclick={() => onBack?.()}
        class="h-9 px-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 hover:border-white/25 text-xs font-semibold text-white/80 hover:text-white flex items-center gap-2 transition-all cursor-pointer shrink-0"
        use:tooltip={{ text: i18n.t.editorPersonas.backTitle, position: 'bottom' }}
      >
        <ArrowLeft class="w-4 h-4 text-[var(--accent)]" />
        <span class="hidden sm:inline">{i18n.t.editorPersonas.back}</span>
      </button>
      <div class="h-5 w-px bg-white/10 hidden sm:block shrink-0"></div>
      <div class="min-w-0">
        <h1 class="text-sm font-bold tracking-wide text-white/95 truncate">
          {i18n.t.editorPersonas.title}
        </h1>
        <p class="text-[11px] text-white/45 truncate hidden sm:block">
          {i18n.t.editorPersonas.subtitle}
        </p>
      </div>
    </div>
    <div class="flex items-center gap-2.5 shrink-0">
      <button
        type="button"
        onclick={createNewPersona}
        class="h-9 px-3.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 hover:border-white/25 text-xs font-semibold text-white/85 hover:text-white flex items-center gap-2 transition-all cursor-pointer"
      >
        <Plus class="w-4 h-4 text-[var(--accent)]" />
        <span class="hidden sm:inline">{i18n.t.editorPersonas.newPersona}</span>
      </button>
      <button
        type="button"
        onclick={handleSavePersona}
        class="h-9 px-4 rounded-xl bg-[var(--accent)] hover:brightness-110 text-[var(--accent-foreground)] text-xs font-bold flex items-center gap-2 transition-all cursor-pointer"
      >
        {#if isSaving}
          <Check class="w-4 h-4 animate-scale" />
          <span>{i18n.t.editorPersonas.saved}</span>
        {:else}
          <Save class="w-4 h-4" />
          <span>{i18n.t.editorPersonas.save}</span>
        {/if}
      </button>
    </div>
  </header>
  <main class="flex-1 overflow-hidden grid grid-cols-1 md:grid-cols-12 min-h-0">
    <aside
      class="md:col-span-4 lg:col-span-4 border-r border-[var(--glass-border)] bg-[var(--bg-secondary)]/40 backdrop-blur-md flex flex-col min-h-0 overflow-hidden"
    >
      <div class="p-4 border-b border-white/5 flex flex-col gap-2.5 shrink-0 bg-white/[0.01]">
        <div class="flex items-center justify-between">
          <span class="text-[11px] font-bold uppercase tracking-[1px] text-white/50 flex items-center gap-1.5">
            <Users class="w-3.5 h-3.5 text-[var(--accent)]" />
            {i18n.t.editorPersonas.library}
          </span>
          <span class="text-[10px] font-mono px-2 py-0.5 rounded-md bg-white/5 text-white/50 border border-white/5">
            {i18n.t.editorPersonas.totalCount.replace('{n}', String(Object.keys(personasMap).length))}
          </span>
        </div>
        <SowSearch bind:value={searchQuery} placeholder={i18n.t.editorPersonas.searchPh} class="w-full" />
      </div>
      <div class="flex-1 overflow-y-auto p-3 space-y-2 select-none sow-scroll">
        {#each filteredPersonaKeys as key}
          {@const p = personasMap[key]}
          {@const isDefault = defaultPersonaKey === key}
          {@const isSelected = selectedPersonaKey === key}
          <div
            role="button"
            tabindex="0"
            onclick={() => selectPersona(key)}
            onkeydown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') selectPersona(key);
            }}
            class="group w-full p-3 rounded-xl border text-left transition-all flex items-center gap-3.5 cursor-pointer relative overflow-hidden {isSelected
              ? 'bg-[var(--accent-soft)] border-[var(--accent)] shadow-sm shadow-[0_0_15px_var(--accent-soft)]'
              : 'bg-white/[0.02] border-white/5 hover:border-white/15 hover:bg-white/[0.05]'}"
          >
            <div
              class="w-11 h-11 rounded-xl bg-white/[0.04] border border-white/10 overflow-hidden shrink-0 flex items-center justify-center relative shadow-inner"
            >
              <User class="w-5 h-5 text-white/30 absolute" />
              {#if p?.avatar || p?.user_avatar}
                <img
                  src={resolveAvatarUrl(p.avatar || p.user_avatar)}
                  alt={p.name || p.user_name || key}
                  class="w-full h-full object-cover absolute inset-0"
                  onerror={(e) => {
                    (e.currentTarget as HTMLImageElement).style.display = 'none';
                  }}
                />
              {/if}
            </div>
            <div class="flex-1 min-w-0">
              <div class="flex items-center gap-2">
                <span
                  class="text-xs font-bold truncate transition-colors {isSelected
                    ? 'text-white'
                    : 'text-white/85 group-hover:text-white'}"
                >
                  {p?.name || key}
                </span>
                {#if isDefault}
                  <span
                    class="text-[9px] font-extrabold uppercase tracking-wider text-[var(--accent-bright)] flex items-center gap-1 shrink-0"
                  >
                    <span class="w-1.5 h-1.5 rounded-full bg-[var(--accent-bright)] shrink-0"></span>
                    {i18n.t.editorPersonas.defaultBadge}
                  </span>
                {/if}
              </div>
              <p class="text-[11px] text-white/45 truncate mt-0.5">
                {p?.description || i18n.t.editorPersonas.noDescription}
              </p>
            </div>
          </div>
        {/each}
        {#if filteredPersonaKeys.length === 0}
          <div class="py-12 px-4 text-center">
            <Users class="w-8 h-8 text-white/20 mx-auto mb-2" />
            <p class="text-xs text-white/40">{i18n.t.editorPersonas.empty}</p>
          </div>
        {/if}
      </div>
      <div class="p-3 border-t border-white/5 bg-white/[0.01] shrink-0">
        <button
          type="button"
          onclick={createNewPersona}
          class="w-full py-2.5 px-3 rounded-xl border border-dashed border-white/15 hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] text-xs font-semibold text-white/70 hover:text-white flex items-center justify-center gap-2 transition-all cursor-pointer"
        >
          <Plus class="w-4 h-4 text-[var(--accent)]" />
          <span>{i18n.t.editorPersonas.createNew}</span>
        </button>
      </div>
    </aside>
    <section class="md:col-span-8 lg:col-span-8 flex flex-col min-h-0 overflow-y-auto p-6 space-y-6 sow-scroll">
      <div
        class="rounded-2xl bg-[var(--surface-glass-card)] border border-[var(--glass-border)] p-5 backdrop-blur-xl shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      >
        <div class="flex items-center gap-3.5">
          <div
            class="w-12 h-12 rounded-2xl bg-[var(--accent-soft)] border border-[var(--accent-glow)] flex items-center justify-center text-[var(--accent)] shrink-0 shadow-inner"
          >
            {#if personaAvatar}
              <img
                src={resolveAvatarUrl(personaAvatar)}
                alt={personaName}
                class="w-full h-full object-cover rounded-2xl"
                onerror={(e) => {
                  (e.currentTarget as HTMLImageElement).style.display = 'none';
                }}
              />
            {:else}
              <User class="w-6 h-6" />
            {/if}
          </div>
          <div>
            <div class="flex items-center gap-2">
              <h2 class="text-base font-bold text-white tracking-wide">
                {personaName || i18n.t.editorPersonas.untitled}
              </h2>
              {#if defaultPersonaKey === selectedPersonaKey}
                <span
                  class="text-[10px] font-bold uppercase tracking-wider text-[var(--accent-bright)] flex items-center gap-1.5"
                >
                  <span class="w-2 h-2 rounded-full bg-[var(--accent-bright)] shrink-0"></span>
                  {i18n.t.editorPersonas.defaultLabel}
                </span>
              {/if}
            </div>
            <p class="text-xs text-white/45 mt-0.5">
              ID: <span class="font-mono text-white/60">{selectedPersonaKey}</span>
            </p>
          </div>
        </div>
        <div class="flex items-center gap-2">
          {#if defaultPersonaKey !== selectedPersonaKey}
            <button
              type="button"
              onclick={() => handleSetDefaultPersona(selectedPersonaKey)}
              class="px-3 py-1.5 rounded-xl bg-white/[0.04] hover:bg-[var(--accent-soft)] border border-white/10 hover:border-[var(--accent-glow)] text-xs font-semibold text-white/80 hover:text-[var(--accent-bright)] flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Star class="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>{i18n.t.editorPersonas.setDefault}</span>
            </button>
          {/if}
          <button
            type="button"
            onclick={() => handleDeletePersona(selectedPersonaKey)}
            disabled={Object.keys(personasMap).length <= 1}
            class="px-3 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 text-xs font-semibold text-rose-300 hover:text-rose-200 flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
            use:tooltip={{ text: i18n.t.editorPersonas.deleteTitle, position: 'top' }}
          >
            <Trash2 class="w-3.5 h-3.5" />
            <span>{i18n.t.editorPersonas.delete}</span>
          </button>
        </div>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div
          class="rounded-2xl bg-[var(--surface-glass-card)] border border-[var(--glass-border)] p-5 backdrop-blur-xl shadow-lg flex flex-col items-center text-center gap-3"
        >
          <span class="text-[11px] font-bold uppercase tracking-[1px] text-white/50 self-start">
            {i18n.t.editorPersonas.avatarProfile}
          </span>
          <div
            class="w-24 h-24 rounded-2xl bg-white/[0.03] border-2 border-dashed border-white/15 overflow-hidden flex items-center justify-center relative group shadow-inner"
          >
            <User class="w-10 h-10 text-white/20" />
            {#if personaAvatar}
              <img
                src={resolveAvatarUrl(personaAvatar)}
                alt={i18n.t.editorPersonas.avatarAlt}
                class="w-full h-full object-cover absolute inset-0 transition-transform duration-300 group-hover:scale-105"
                onerror={(e) => {
                  (e.currentTarget as HTMLImageElement).style.display = 'none';
                }}
              />
              <button
                type="button"
                onclick={() => (personaAvatar = '')}
                class="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 flex flex-col items-center justify-center text-white/90 text-[10px] font-bold transition-opacity cursor-pointer gap-1"
              >
                <X class="w-4 h-4 text-rose-400" />
                <span>{i18n.t.editorPersonas.removeAvatar}</span>
              </button>
            {/if}
          </div>
          <div class="w-full flex flex-col gap-2">
            <button
              type="button"
              onclick={() => void browseAvatarFile()}
              class="w-full py-1.5 px-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 hover:border-white/25 text-xs font-semibold text-white/85 flex items-center justify-center gap-1.5 transition-all cursor-pointer"
            >
              <ImageIcon class="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>{i18n.t.editorPersonas.chooseFile}</span>
            </button>
            <input
              type="file"
              bind:this={personaAvatarInput}
              onchange={handleAvatarFile}
              accept="image/*"
              class="hidden"
            />
            <span class="text-[10px] text-white/40">
              {i18n.t.editorPersonas.avatarHint}
            </span>
          </div>
        </div>
        <div
          class="md:col-span-2 rounded-2xl bg-[var(--surface-glass-card)] border border-[var(--glass-border)] p-5 backdrop-blur-xl shadow-lg flex flex-col justify-start gap-4"
        >
          <div>
            <label for="persona-name-input" class="block text-[11px] font-bold uppercase tracking-[1px] text-white/50 mb-2">
              {i18n.t.editorPersonas.nameLabel}
            </label>
            <input
              id="persona-name-input"
              type="text"
              bind:value={personaName}
              placeholder={i18n.t.editorPersonas.namePh}
              class="w-full px-4 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 focus:border-[var(--accent)] focus:bg-white/[0.07] text-sm text-white font-medium placeholder:text-white/25 outline-none transition-all"
            />
            <p class="text-[11px] text-white/40 mt-1.5">
              {i18n.t.editorPersonas.nameHintPre}<code class="text-[var(--accent-bright)] font-mono">{'{{user}}'}</code>{i18n.t.editorPersonas.nameHintPost}
            </p>
          </div>
        </div>
      </div>
      <div
        class="rounded-2xl bg-[var(--surface-glass-card)] border border-[var(--glass-border)] p-5 backdrop-blur-xl shadow-lg space-y-4"
      >
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <span class="block text-[11px] font-bold uppercase tracking-[1px] text-white/50">
              {i18n.t.editorPersonas.descLabel}
            </span>
            <p class="text-[11px] text-white/40 mt-0.5">
              {i18n.t.editorPersonas.descHint}
            </p>
          </div>
          <div class="flex items-center gap-2 self-start sm:self-auto">
            <span
              class="px-2.5 py-1 rounded-lg bg-[var(--accent-soft)] text-[var(--accent-bright)] border border-[var(--accent-glow)] text-[11px] font-mono font-semibold"
              title={tokenHint(personaDescription)}
            >
              {tokenText(personaDescription)} {i18n.t.editorPersonas.tokens}
            </span>
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-2 py-1">
            <span class="text-[11px] text-white/40 mr-1">
              {i18n.t.editorPersonas.quickMacros}
            </span>
          {#each MACROS as m}
            <button
              type="button"
              onclick={() => insertMacro(m.label)}
              class="px-2.5 py-1 rounded-lg bg-white/[0.04] hover:bg-[var(--accent-soft)] border border-white/10 hover:border-[var(--accent-glow)] text-[11px] font-mono text-white/80 hover:text-[var(--accent-bright)] transition-all cursor-pointer flex items-center gap-1.5"
                use:tooltip={{ text: i18n.t.editorPersonas.macroInsertTitle.replace('{desc}', m.desc), position: 'top' }}
            >
              <span>{m.label}</span>
              {#if copiedMacro === m.label}
                <Check class="w-2.5 h-2.5 text-emerald-400" />
              {:else}
                <Copy class="w-2.5 h-2.5 text-white/30" />
              {/if}
            </button>
          {/each}
        </div>
        <textarea
          rows="10"
          bind:value={personaDescription}
          placeholder={i18n.t.editorPersonas.descPh}
          class="w-full px-4 py-3 rounded-xl bg-white/[0.03] border border-white/10 focus:border-[var(--accent)] focus:bg-white/[0.06] text-sm text-white font-mono leading-relaxed placeholder:text-white/20 outline-none transition-all resize-y"
        ></textarea>
        <div
          class="p-3.5 rounded-xl bg-white/[0.02] border border-white/5 flex items-start gap-3 text-xs text-white/50 leading-relaxed"
        >
          <Info class="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
          <div>
            {i18n.t.editorPersonas.infoNotePre}<code class="text-[var(--accent-bright)] font-mono">Persona information</code>{i18n.t.editorPersonas.infoNotePost}
          </div>
        </div>
      </div>
    </section>
  </main>
</div>
