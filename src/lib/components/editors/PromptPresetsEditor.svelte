<script lang="ts">
  import { promptText } from "../../i18n/prompt-system";
  import { settingsStore } from '../../stores/settings.svelte';
  import { sow_toast } from '../../stores/toast.svelte';
  import { tokenStore } from '../../stores/tokens.svelte';
  import { dialogStore } from '../../stores/dialog.svelte';
  import { tooltip } from '../../utils/tooltip';
  import { i18n } from '../../i18n/translations.svelte';
  import SowSelect from '../ui/SowSelect.svelte';
  import type { SystemPromptPreset } from '../../types/contracts';
  import { blockDescriptions, DEFAULT_BLOCK_DESCRIPTIONS, DEFAULT_ORDER, normalizePromptOrder, STANDARD_RP_EN_TEMPLATE, STANDARD_RP_RU_TEMPLATE } from '../../utils/prompt-engine';
  import {
    Plus,
    Trash2,
    Save,
    Check,
    ArrowLeft,
    RotateCcw,
    Copy,
    GripVertical,
    HelpCircle,
    Info,
    Layers,
    FileCode,
    Star,
  } from 'lucide-svelte';
  interface Props {
    onBack?: () => void;
  }
  let { onBack }: Props = $props();
  const COMPONENT_DETAILS = $derived<Record<string, { label: string; desc: string }>>({
    "System prompt": {
      label: i18n.t.editorPrompts.compSystemLabel,
      desc: i18n.t.editorPrompts.compSystemDesc,
    },
    "Character's information": {
      label: i18n.t.editorPrompts.compCharLabel,
      desc: i18n.t.editorPrompts.compCharDesc,
    },
    "Scenario & Setting": {
      label: i18n.t.editorPrompts.compScenarioLabel,
      desc: i18n.t.editorPrompts.compScenarioDesc,
    },
    "Example dialogue": {
      label: i18n.t.editorPrompts.compExamplesLabel,
      desc: i18n.t.editorPrompts.compExamplesDesc,
    },
    "Persona information": {
      label: i18n.t.editorPrompts.compPersonaLabel,
      desc: i18n.t.editorPrompts.compPersonaDesc,
    },
    "Lorebook": {
      label: i18n.t.editorPrompts.compLoreLabel,
      desc: i18n.t.editorPrompts.compLoreDesc,
    },
    "Story Summary": {
      label: i18n.t.editorPrompts.compSummaryLabel,
      desc: i18n.t.editorPrompts.compSummaryDesc,
    },
    "Author's notes": {
      label: i18n.t.editorPrompts.compNotesLabel,
      desc: i18n.t.editorPrompts.compNotesDesc,
    },
  });
  const MACROS = $derived([
    { label: '{{char}}', desc: i18n.t.editorPrompts.macroCharDesc },
    { label: '{{user}}', desc: i18n.t.editorPrompts.macroUserDesc },
    { label: '{{persona}}', desc: i18n.t.editorPrompts.macroPersonaDesc },
    { label: '{{current_date}}', desc: i18n.t.editorPrompts.macroDateDesc },
    { label: '{{current_time}}', desc: i18n.t.editorPrompts.macroTimeDesc },
    { label: '{{current_weekday}}', desc: i18n.t.editorPrompts.macroWeekdayDesc },
    { label: '{{current_timezone}}', desc: i18n.t.editorPrompts.macroTimezoneDesc },
    { label: '{{last_user_message_date}}', desc: i18n.t.editorPrompts.macroLastUserDateDesc },
    { label: '{{last_char_message_date}}', desc: i18n.t.editorPrompts.macroLastCharDateDesc },
    { label: '{{hours_since_user_message}}', desc: i18n.t.editorPrompts.macroHoursSinceUserDesc },
    { label: '{{hours_since_char_message}}', desc: i18n.t.editorPrompts.macroHoursSinceCharDesc },
    { label: '{{hours_between_user_messages}}', desc: i18n.t.editorPrompts.macroHoursBetweenUsersDesc },
    { label: '{{hours_between_char_messages}}', desc: i18n.t.editorPrompts.macroHoursBetweenCharsDesc },
    { label: '{{days_since_user_message}}', desc: i18n.t.editorPrompts.macroDaysSinceUserDesc },
  ]);
  let selectedPresetKey = $state<string>('Standard RP');
  let styleSource = $state<SystemPromptPreset['styleSource']>('examples');
  let styleSample = $state('');
  let presetPromptText = $state('');
  let presetOrder = $state<string[]>([...DEFAULT_ORDER]);
  let instructions = $state(blockDescriptions());
  const orderedKeys = $derived(normalizePromptOrder(presetOrder).keys);
  function resetPrompt() {
    presetPromptText = isNativePreset(selectedPresetKey)
      ? selectedPresetKey.endsWith(' RU') ? STANDARD_RP_RU_TEMPLATE : STANDARD_RP_EN_TEMPLATE
      : i18n.t.editorPrompts.newPresetPrompt;
  }
  let isSaving = $state(false);
  let copiedMacro = $state<string | null>(null);
  const presetsMap = $derived(settingsStore.userData?.presets || {});
  const defaultPresetKey = $derived(settingsStore.userData?.default_preset || '');
  const isCurrentDefault = $derived(selectedPresetKey !== '' && selectedPresetKey === defaultPresetKey);
  const presetOptions = $derived([
    { value: 'Standard RP', label: `Standard RP${defaultPresetKey === 'Standard RP' ? ' ★' : ''}` },
    { value: 'Standard RP RU', label: `Standard RP RU${defaultPresetKey === 'Standard RP RU' ? ' ★' : ''}` },
    ...Object.keys(presetsMap)
      .filter((key) => !isNativePreset(key))
      .map((key) => ({ value: key, label: `${key}${defaultPresetKey === key ? ' ★' : ''}` }))
  ]);
  function toggleDefaultPreset() {
    if (!selectedPresetKey.trim()) return;
    if (isCurrentDefault) {
      settingsStore.setDefaultPreset('');
      sow_toast(i18n.t.editorPrompts.toastDefaultCleared, i18n.t.editorPrompts.toastSection, 'info', 2000);
    } else {
      settingsStore.setDefaultPreset(selectedPresetKey);
      sow_toast(i18n.t.editorPrompts.toastDefaultSet.replace('{name}', selectedPresetKey), i18n.t.editorPrompts.toastSection, 'success', 2000);
    }
  }
  function isNativePreset(key: string): boolean {
    return (
      key === 'Standart RP' ||
      key === 'Standart RP RU' ||
      key === 'Standard RP' ||
      key === 'Standard RP RU' ||
      key === 'Default' ||
      key === 'preset_rp' ||
      key === 'By default'
    );
  }
  $effect(() => {
    const currentKey = selectedPresetKey;
    const p = presetsMap[currentKey] || (
      currentKey === 'Standard RP' ? (presetsMap['Standart RP'] || presetsMap['preset_rp']) :
      currentKey === 'Standard RP RU' ? presetsMap['Standart RP RU'] :
      currentKey === 'Standart RP' ? (presetsMap['Standard RP'] || presetsMap['preset_rp']) :
      currentKey === 'Standart RP RU' ? presetsMap['Standard RP RU'] : undefined
    );

    instructions = blockDescriptions(p?.blockDescriptions);
    presetOrder = normalizePromptOrder(Array.isArray(p?.order) ? p.order : []).titles;
    styleSource = p?.styleSource ?? (/^(Standar[dt] RP( RU)?|preset_rp)$/.test(currentKey) ? 'auto' : 'examples');
    styleSample = p?.styleSample || '';
    if (currentKey === 'Standart RP RU' || currentKey === 'Standard RP RU') {
      presetPromptText = p?.prompt || p?.content || STANDARD_RP_RU_TEMPLATE;
    } else if (
      currentKey === 'Standart RP' ||
      currentKey === 'Standard RP' ||
      currentKey === 'By default' ||
      currentKey === 'Default' ||
      currentKey === 'preset_rp'
    ) {
      presetPromptText = p?.prompt || p?.content || STANDARD_RP_EN_TEMPLATE;
    } else if (p) {
      presetPromptText = p.prompt || p.content || '';
    }
  });
  let dragIdx: number | null = $state(null);
  function onOrderPointerDown(index: number, e: PointerEvent) {
    if (e.button !== undefined && e.button !== 0) return;
    e.preventDefault();
    dragIdx = index;
    const move = (ev: PointerEvent) => {
      if (dragIdx === null) return;
      const el = document
        .elementFromPoint(ev.clientX, ev.clientY)
        ?.closest?.('[data-order-idx]') as HTMLElement | null;
      if (!el || el.dataset.orderIdx === undefined) return;
      const target = Number(el.dataset.orderIdx);
      if (!Number.isFinite(target) || target === dragIdx) return;
      const arr = [...presetOrder];
      const [moved] = arr.splice(dragIdx, 1);
      arr.splice(target, 0, moved);
      presetOrder = arr;
      dragIdx = target;
    };
    const up = () => {
      dragIdx = null;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  }
  function onOrderKeyMove(index: number, e: KeyboardEvent) {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    const target = e.key === 'ArrowUp' ? index - 1 : index + 1;
    if (target < 0 || target >= presetOrder.length) return;
    const arr = [...presetOrder];
    const [moved] = arr.splice(index, 1);
    arr.splice(target, 0, moved);
    presetOrder = arr;
  }
  function resetOrder() {
    presetOrder = [...DEFAULT_ORDER];
    sow_toast(i18n.t.editorPrompts.toastOrderReset, i18n.t.editorPrompts.toastSection, 'info', 1800);
  }
  function handleSavePreset() {
    if (!selectedPresetKey.trim()) return;
    const presetData: SystemPromptPreset = {
      ...presetsMap[selectedPresetKey], styleSource, styleSample,
      ...(isNativePreset(selectedPresetKey) ? { templateVersion: 3 } : {}),
      id: selectedPresetKey,
      name: selectedPresetKey,
      prompt: presetPromptText,
      content: presetPromptText,
      blockDescriptions: Object.fromEntries(orderedKeys.filter(key => instructions[key] !== DEFAULT_BLOCK_DESCRIPTIONS[key]).map(key => [key, instructions[key]])),
      order: normalizePromptOrder(presetOrder).titles,
    };
    settingsStore.savePreset(presetData);
    isSaving = true;
    sow_toast(i18n.t.editorPrompts.toastPresetSaved.replace('{name}', selectedPresetKey), i18n.t.editorPrompts.toastSection, 'success', 2000);
    setTimeout(() => {
      isSaving = false;
    }, 1800);
  }
  async function createNewPreset() {
    const name = await dialogStore.prompt(
      i18n.t.editorPrompts.dlgNewTitle,
      i18n.t.editorPrompts.dlgNewMessage,
      '',
      i18n.t.editorPrompts.dlgNewPh
    );
    if (name && name.trim()) {
      const key = name.trim();
      selectedPresetKey = key;
      styleSource = 'examples';
      styleSample = '';
      instructions = blockDescriptions();
      presetPromptText = i18n.t.editorPrompts.newPresetPrompt;
      presetOrder = [...DEFAULT_ORDER];
      handleSavePreset();
    }
  }
  async function duplicatePreset() {
    const defaultName = i18n.t.editorPrompts.dlgDupDefault.replace('{name}', selectedPresetKey);
    const name = await dialogStore.prompt(
      i18n.t.editorPrompts.dlgDupTitle,
      i18n.t.editorPrompts.dlgDupMessage,
      defaultName,
      i18n.t.editorPrompts.dlgDupPh
    );
    if (name && name.trim()) {
      const key = name.trim();
      selectedPresetKey = key;
      handleSavePreset();
    }
  }
  async function handleDeletePreset() {
    if (isNativePreset(selectedPresetKey)) {
      sow_toast(i18n.t.editorPrompts.toastDeleteProtected, i18n.t.editorPrompts.toastSection, 'warning', 2500);
      return;
    }
    const confirmed = await dialogStore.confirm(
      i18n.t.editorPrompts.dlgDeleteTitle,
      i18n.t.editorPrompts.dlgDeleteText.replace('{name}', selectedPresetKey)
    );
    if (confirmed) {
      const deletedKey = selectedPresetKey;
      settingsStore.deletePromptPreset(deletedKey);
      selectedPresetKey = settingsStore.resolveDefaultSystemPreset();
      sow_toast(i18n.t.editorPrompts.toastDeleted.replace('{name}', deletedKey), i18n.t.editorPrompts.toastSection, 'info', 2000);
    }
  }
  function insertMacro(token: string) {
    presetPromptText = presetPromptText ? `${presetPromptText} ${token}` : token;
  }
  function copyMacro(token: string) {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(token);
      copiedMacro = token;
      sow_toast(i18n.t.editorPrompts.toastCopied.replace('{token}', token), i18n.t.editorPrompts.toastMacroTitle, 'info', 1400);
      setTimeout(() => {
        if (copiedMacro === token) copiedMacro = null;
      }, 1500);
    }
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
        use:tooltip={{ text: i18n.t.editorPrompts.backTitle, position: 'bottom' }}
      >
        <ArrowLeft class="w-4 h-4 text-[var(--accent)]" />
        <span class="hidden sm:inline">{i18n.t.editorPrompts.back}</span>
      </button>
      <div class="h-5 w-px bg-white/10 hidden sm:block shrink-0"></div>
      <div class="min-w-0">
        <h1 class="text-sm font-bold tracking-wide text-white/95 truncate">
          {i18n.t.editorPrompts.title}
        </h1>
        <p class="text-[11px] text-white/45 truncate hidden sm:block">
          {i18n.t.editorPrompts.subtitle}
        </p>
      </div>
    </div>
    <div class="hidden md:flex items-center gap-2 min-w-0 shrink-0 overflow-x-auto">
      <div class="w-48 shrink-0">
        <SowSelect
          bind:value={selectedPresetKey}
          options={presetOptions}
          searchable
        />
      </div>
      <button
        type="button"
        onclick={createNewPreset}
        class="h-9 px-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 hover:border-white/25 text-xs font-semibold text-white/80 hover:text-white flex items-center gap-1.5 transition-all cursor-pointer shrink-0"
        use:tooltip={{ text: i18n.t.editorPrompts.presetNewTitle, position: 'top' }}
      >
        <Plus class="w-3.5 h-3.5 text-[var(--accent)]" />
        <span>{i18n.t.editorPrompts.presetNew}</span>
      </button>
      <button
        type="button"
        onclick={duplicatePreset}
        class="h-9 px-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 hover:border-white/25 text-xs font-semibold text-white/80 hover:text-white flex items-center gap-1.5 transition-all cursor-pointer shrink-0"
        use:tooltip={{ text: i18n.t.editorPrompts.presetCopyTitle, position: 'top' }}
      >
        <Copy class="w-3.5 h-3.5 text-white/50" />
        <span>{i18n.t.editorPrompts.presetCopy}</span>
      </button>
      <button
        type="button"
        onclick={toggleDefaultPreset}
        class="h-9 px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer shrink-0 {isCurrentDefault ? 'bg-[var(--accent-soft)] border-[var(--accent-glow)] text-[var(--accent-bright)]' : 'bg-white/[0.04] hover:bg-white/[0.08] border-white/10 hover:border-white/25 text-white/80 hover:text-white'}"
        use:tooltip={{ text: isCurrentDefault ? i18n.t.editorPrompts.presetDefaultClearTitle : i18n.t.editorPrompts.presetDefaultTitle, position: 'top' }}
      >
        <Star class="w-3.5 h-3.5 {isCurrentDefault ? 'fill-[var(--accent)] text-[var(--accent)]' : 'text-white/50'}" />
        <span>{isCurrentDefault ? i18n.t.editorPrompts.presetDefaultOn : i18n.t.editorPrompts.presetDefault}</span>
      </button>
      <div class="w-px h-6 bg-white/10 shrink-0"></div>
      {#if !isNativePreset(selectedPresetKey)}
        <button
          type="button"
          onclick={handleDeletePreset}
          class="h-9 px-3 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 text-xs font-semibold text-rose-300 hover:text-rose-200 flex items-center gap-1.5 transition-all cursor-pointer"
          use:tooltip={{ text: i18n.t.editorPrompts.presetDeleteTitle, position: 'top' }}
        >
          <Trash2 class="w-3.5 h-3.5" />
          <span class="hidden sm:inline">{i18n.t.editorPrompts.presetDelete}</span>
        </button>
      {/if}
      <button
        type="button"
        onclick={handleSavePreset}
        class="h-9 px-4 rounded-xl bg-[var(--accent)] hover:brightness-110 text-[var(--accent-foreground)] text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer"
      >
        {#if isSaving}
          <Check class="w-4 h-4 animate-scale" />
          <span>{i18n.t.editorPrompts.presetSaved}</span>
        {:else}
          <Save class="w-4 h-4" />
          <span>{i18n.t.editorPrompts.presetSave}</span>
        {/if}
      </button>
    </div>
  </header>
  <main class="flex-1 overflow-y-auto p-6 sow-scroll">
    <div class="max-w-6xl mx-auto space-y-6">
      <div class="md:hidden flex items-center gap-2 p-3.5 rounded-xl bg-[var(--surface-glass-card)] border border-[var(--glass-border)]">
        <div class="flex-1 min-w-0">
          <SowSelect
            bind:value={selectedPresetKey}
            options={presetOptions}
          />
        </div>
        <button
          type="button"
          onclick={toggleDefaultPreset}
          class="p-1.5 rounded-lg bg-white/5 border border-white/10 text-white text-xs"
          use:tooltip={{ text: isCurrentDefault ? i18n.t.editorPrompts.presetDefaultClearTitle : i18n.t.editorPrompts.presetDefaultTitle, position: 'top' }}
        >
          <Star class="w-3.5 h-3.5 {isCurrentDefault ? 'fill-[var(--accent)] text-[var(--accent)]' : ''}" />
        </button>
        <button
          type="button"
          onclick={createNewPreset}
          class="p-1.5 rounded-lg bg-white/5 border border-white/10 text-white text-xs"
        >
          <Plus class="w-3.5 h-3.5" />
        </button>
      </div>
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div class="lg:col-span-5 space-y-4">
          <div
            class="rounded-2xl bg-[var(--surface-glass-card)] border border-[var(--glass-border)] p-5 backdrop-blur-xl shadow-lg space-y-4"
          >
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-2">
                <Layers class="w-4 h-4 text-[var(--accent)]" />
                <h2 class="text-xs font-bold uppercase tracking-[1px] text-white/80">
                  {i18n.t.editorPrompts.orderTitle}
                </h2>
              </div>
              <button
                type="button"
                onclick={resetOrder}
                class="text-[11px] text-white/45 hover:text-white flex items-center gap-1 transition-colors cursor-pointer"
                use:tooltip={{ text: i18n.t.editorPrompts.orderResetTitle, position: 'top' }}
              >
                <RotateCcw class="w-3 h-3" />
                <span>{i18n.t.editorPrompts.orderReset}</span>
              </button>
            </div>
            <p class="text-[11px] text-white/45 leading-relaxed">
              {i18n.t.editorPrompts.orderHint}
            </p>
            <div class="space-y-2.5" role="group" aria-label={i18n.t.editorPrompts.orderTitle}>
              {#each presetOrder as comp, idx (comp)}
                {@const key = orderedKeys[idx]}
                {@const details = COMPONENT_DETAILS[comp] || {
                  label: comp,
                  desc: i18n.t.editorPrompts.compCustomDesc
                }}
                <div data-order-idx={idx} class="rounded-xl border border-white/10 bg-white/[0.025]">
                  <div
                    role="button"
                    tabindex="0"
                    onpointerdown={(e) => onOrderPointerDown(idx, e)}
                    onkeydown={(e) => onOrderKeyMove(idx, e)}
                    class="p-3 rounded-xl bg-white/[0.025] hover:bg-white/[0.05] border border-white/5 hover:border-white/15 transition-all flex items-center justify-between gap-3 group cursor-grab active:cursor-grabbing touch-none select-none focus-visible:outline-none focus-visible:border-[var(--accent-glow)] {dragIdx === idx ? 'opacity-40 border-dashed' : ''}"
                  >
                    <div class="flex items-center gap-3 min-w-0">
                      <GripVertical class="w-4 h-4 text-white/25 group-hover:text-white/60 shrink-0 transition-colors" />
                      <div
                        class="w-6 h-6 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center font-mono text-[11px] font-bold text-white/60 shrink-0 group-hover:border-[var(--accent-glow)] group-hover:text-[var(--accent-bright)] transition-colors"
                      >
                        {idx + 1}
                      </div>
                      <div class="min-w-0">
                        <span class="block text-xs font-bold text-white/90">
                          {details.label}
                        </span>
                        <span class="block text-[10px] text-white/40 leading-snug break-words">
                          {details.desc}
                        </span>
                      </div>
                    </div>
                  </div>
                  <details class="mx-3 mb-2 text-[11px]">
                    <summary class="cursor-pointer text-[var(--accent-bright)] py-1">
                      {i18n.t.editorPrompts.guideTitle}
                      {#if instructions[key] !== DEFAULT_BLOCK_DESCRIPTIONS[key]}
                        <span class="ml-1 text-white/60">· {i18n.t.editorPrompts.modified}</span>
                      {/if}
                    </summary>
                    <p class="mb-1.5 leading-relaxed text-white/60">{i18n.t.editorPrompts.guideHint}</p>
                    <textarea rows="3" bind:value={instructions[key]}
                      aria-label={details.label + ' · ' + i18n.t.editorPrompts.guideTitle}
                      class="w-full rounded-lg bg-black/15 border border-white/10 p-2 text-xs leading-relaxed text-white/90 focus:border-[var(--accent)] outline-none resize-y"></textarea>
                    <div class="flex justify-between items-center py-1 gap-2 text-white/60">
                      <span title={tokenHint(instructions[key])}>{tokenText(instructions[key])} {i18n.t.editorPrompts.tokens}</span>
                      <button type="button" class="flex gap-1 items-center hover:text-white cursor-pointer disabled:opacity-40"
                        disabled={instructions[key] === DEFAULT_BLOCK_DESCRIPTIONS[key]}
                        onclick={() => instructions[key] = DEFAULT_BLOCK_DESCRIPTIONS[key]}>
                        <RotateCcw class="w-3 h-3" />{i18n.t.editorPrompts.resetGuide}
                      </button>
                    </div>
                  </details>
                </div>
              {/each}
            </div>
            <button type="button" class="flex items-center gap-1.5 text-xs text-white/70 hover:text-white cursor-pointer"
              onclick={() => instructions = blockDescriptions()}>
              <RotateCcw class="w-3 h-3" />{i18n.t.editorPrompts.resetGuides}
            </button>
            <div
              class="p-3.5 rounded-xl bg-white/[0.02] border border-white/5 flex items-start gap-2.5 text-[11px] text-white/45 leading-relaxed"
            >
              <Info class="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
              <div>
                {i18n.t.editorPrompts.orderNote}
              </div>
            </div>
          </div>
        </div>
        <div class="lg:col-span-7 space-y-4">
          <div
            class="rounded-2xl bg-[var(--surface-glass-card)] border border-[var(--glass-border)] p-5 backdrop-blur-xl shadow-lg space-y-4"
          >
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 class="text-xs font-bold uppercase tracking-[1px] text-white/80 flex items-center gap-2 flex-wrap">
                  <FileCode class="w-4 h-4 text-[var(--accent)] shrink-0" />
                  <span>{i18n.t.editorPrompts.promptTitle}</span>
                  {#if isNativePreset(selectedPresetKey)}
                    <span class="text-[11px] font-bold text-amber-300/90 flex items-center gap-1.5 normal-case tracking-normal">
                      <span class="w-2 h-2 rounded-full bg-amber-400 shrink-0"></span>
                      {i18n.t.editorPrompts.presetBuiltin}
                    </span>
                  {/if}
                </h2>
                <p class="text-[11px] text-white/45 mt-0.5">
                  {i18n.t.editorPrompts.promptHint}
                </p>
              </div>
              <span
                class="px-2.5 py-1 rounded-lg bg-[var(--accent-soft)] text-[var(--accent-bright)] border border-[var(--accent-glow)] text-[11px] font-mono font-semibold self-start sm:self-auto"
                title={tokenHint(presetPromptText)}
              >
                {tokenText(presetPromptText)} {i18n.t.editorPrompts.tokens}
              </span>
            </div>
            <div class="flex flex-wrap items-center gap-1.5 py-1 border-t border-b border-white/5">
              <span class="text-[11px] text-white/40 mr-1 flex items-center gap-1">
                {i18n.t.editorPrompts.macrosLabel}
                <span
                  class="text-white/30 hover:text-white/80 transition-colors cursor-help inline-flex items-center"
                  use:tooltip={{
                    text: MACROS.map((m) => `${m.label} — ${m.desc}`).join('\n'),
                    position: 'top'
                  }}
                >
                  <HelpCircle class="w-3 h-3" />
                </span>
              </span>
              {#each MACROS as m}
                <button
                  type="button"
                  onclick={() => insertMacro(m.label)}
                  class="px-2.5 py-1 rounded-lg bg-white/[0.03] hover:bg-[var(--accent-soft)] border border-white/10 hover:border-[var(--accent-glow)] text-[11px] font-mono text-white/80 hover:text-[var(--accent-bright)] transition-all cursor-pointer flex items-center gap-1.5"
                  use:tooltip={{ text: i18n.t.editorPrompts.macroInsertTitle.replace('{desc}', m.desc), position: 'top' }}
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
            <div class="flex items-center justify-between gap-2 text-xs">
              <span>{promptText[i18n.localeCode].style}</span>
              <div class="w-56">
                <SowSelect bind:value={styleSource} options={[
                  {value:'auto', label:promptText[i18n.localeCode].autoStyle},
                  {value:'examples', label:promptText[i18n.localeCode].examples},
                  {value:'greeting', label:promptText[i18n.localeCode].greeting},
                  {value:'custom', label:promptText[i18n.localeCode].custom},
                  {value:'off', label:promptText[i18n.localeCode].off}
                ]} />
              </div>
            </div>
            {#if styleSource === 'custom'}
              <textarea aria-label="Style" rows="3" class="w-full bg-black/20 text-xs p-2" bind:value={styleSample}></textarea>
            {/if}
            <button type="button" class="flex items-center gap-1.5 text-xs text-white/70 hover:text-white cursor-pointer" onclick={resetPrompt}>
              <RotateCcw class="w-3 h-3" />{i18n.t.editorPrompts.resetPrompt}
            </button>
            {#if presetsMap[selectedPresetKey]?.previousPrompt}
              <button type="button" class="text-xs underline" onclick={() => presetPromptText = presetsMap[selectedPresetKey].previousPrompt || ''}>{promptText[i18n.localeCode].previous}</button>
            {/if}
            <textarea
              rows="16"
              bind:value={presetPromptText}
              placeholder={i18n.t.editorPrompts.promptPh}
              class="w-full px-4 py-3 rounded-xl bg-white/[0.03] border border-white/10 focus:border-[var(--accent)] focus:bg-white/[0.06] text-xs font-mono text-white leading-relaxed placeholder:text-white/20 outline-none transition-all resize-y"
            ></textarea>
          </div>
        </div>
      </div>
    </div>
  </main>
</div>
