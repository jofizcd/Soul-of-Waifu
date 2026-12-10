<script lang="ts">
  import { stageStore, type StageChoice } from '../../stores/stage.svelte';
  import { canUseAbility } from '../../stage/engine/abilities';
  import { i18n } from '../../i18n/translations.svelte';
  import { tooltip } from '../../utils/tooltip';
  import { Swords, Compass, MessageCircle, Zap, Heart, Circle, Moon, X, ChevronUp, ChevronDown, Flag } from 'lucide-svelte';
  const ICONS: Record<StageChoice['type'], any> = {
    encounter: Swords,
    discovery: Compass,
    visitor: MessageCircle,
    twist: Zap,
    romance: Heart,
    rest: Moon,
    none: Circle,
  };
  const themeLabel = $derived((t: StageChoice['type']) => {
    const s = i18n.t.stage;
    return t === 'encounter' ? s.chEncounter
      : t === 'discovery' ? s.chDiscovery
      : t === 'visitor' ? s.chVisitor
      : t === 'twist' ? s.chTwist
      : t === 'romance' ? s.chRomance
      : t === 'rest' ? s.chRest
      : s.chAction;
  });
  let inputMirror = $state('');
  let hiddenFor = $state<string>('');
  let isCollapsed = $state(false);
  const choices = $derived(stageStore.session?.pendingChoices || []);
  const choicesKey = $derived(choices.map((c) => c.id).join('|'));
  $effect(() => {
    void choicesKey;
    hiddenFor = '';
    isCollapsed = false;
  });
  const visible = $derived(
    choices.length > 0 && hiddenFor !== choicesKey && !inputMirror.trim() && !stageStore.gmThinking
  );
  function choose(choice: StageChoice) {
    stageStore.chooseVariant(choice);
  }
  function checkLabel(c: StageChoice): string {
    if (!c.check) return '';
    const s = i18n.t.stage;
    const word =
      c.check.dcWord === 'easy'
        ? s.dcEasy
        : c.check.dcWord === 'hard'
          ? s.dcHard
          : c.check.dcWord === 'normal'
            ? s.dcNormal
            : '';
    const dc = c.check.dc ? ` DC ${c.check.dc}` : word ? ` (${word})` : '';
    return `${c.check.stat}${dc}`;
  }
  export function setTyping(text: string) {
    inputMirror = text;
  }
  export function pickByIndex(index: number): boolean {
    if (!visible) return false;
    const choice = choices[index];
    if (!choice) return false;
    if (choice.ability && stageStore.session) {
      const check = canUseAbility(stageStore.session, choice.ability.abilityId);
      if (!check.canUse) return false;
    }
    choose(choice);
    return true;
  }
</script>
{#if visible}

  <div class="mb-2 rounded-[var(--ui-radius)] border border-[var(--glass-border)] bg-[var(--surface-glass-card)] px-3 py-2.5 shadow-md backdrop-blur-md animate-fade-in">
    <div class="flex items-center justify-between gap-2 mb-2 px-0.5">
      <div class="flex items-center gap-1.5 min-w-0">
        <span class="text-[11px] font-bold text-[var(--accent)] truncate">
          {i18n.t.stage.actionChoicesTitle}
        </span>
        <span class="text-[11px] text-[var(--text-muted)] font-mono">
          ({choices.length})
        </span>
      </div>
      <div class="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          class="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-glass-hover)] transition-colors cursor-pointer"
          aria-label={isCollapsed ? i18n.t.stage.expand : i18n.t.stage.collapse}
          use:tooltip={{ text: isCollapsed ? i18n.t.stage.expand : i18n.t.stage.collapse, position: 'top' }}
          onclick={() => (isCollapsed = !isCollapsed)}
        >
          {#if isCollapsed}
            <ChevronDown class="w-3.5 h-3.5" />
          {:else}
            <ChevronUp class="w-3.5 h-3.5" />
          {/if}
        </button>
        <button
          type="button"
          class="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-glass-hover)] transition-colors cursor-pointer"
          aria-label={i18n.t.stage.hide}
          use:tooltip={{ text: i18n.t.stage.hide, position: 'top' }}
          onclick={() => (hiddenFor = choicesKey)}
        >
          <X class="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
    {#if !isCollapsed}
      <div class="grid grid-cols-1 md:grid-cols-2 gap-2">
        {#each choices as choice, idx}
          {@const IconComp = ICONS[choice.type] || ICONS.none}
          {@const abilityStatus = choice.ability && stageStore.session ? canUseAbility(stageStore.session, choice.ability.abilityId) : { canUse: true }}
          {@const isChoiceDisabled = !abilityStatus.canUse}
          <button
            type="button"
            disabled={isChoiceDisabled}
            class="p-2.5 rounded-[var(--ui-radius-sm,6px)] border border-[var(--glass-border)] bg-[var(--surface-glass)] text-left transition-all flex items-start gap-2.5 group shadow-sm min-h-[42px] {isChoiceDisabled ? 'opacity-50 cursor-not-allowed' : 'hover:border-[var(--accent)]/50 hover:bg-[var(--surface-glass-hover)] active:scale-[0.99] cursor-pointer'}"
            onclick={() => !isChoiceDisabled && choose(choice)}
          >
            <span
              class="w-5 h-5 rounded flex items-center justify-center shrink-0 border border-[var(--glass-border)] bg-[var(--surface-glass-card)] text-[var(--text-muted)] font-mono text-[11px] font-bold mt-0.5"
              aria-hidden="true"
            >
              {idx + 1}
            </span>
            <div class="min-w-0 flex-1 flex flex-col gap-1">
              <span
                class="text-xs text-[var(--text-primary)] font-medium leading-snug"
                use:tooltip={{ text: choice.prompt && choice.prompt !== choice.text ? choice.prompt : choice.text, position: 'top' }}
              >
                {choice.text}
              </span>
            {#if choice.recipient || choice.companion || choice.check || choice.faction || choice.ability || choice.type !== 'none'}
              <div class="flex items-center gap-2 flex-wrap pt-0.5">
                {#if choice.faction}
                  <span class="inline-flex items-center gap-1 text-[11px] font-semibold text-cyan-400 bg-cyan-500/10 px-1.5 py-0.5 rounded-[var(--ui-radius-sm,4px)] border border-cyan-500/20">
                    <Flag class="w-3 h-3 text-cyan-400 inline" />
                    <span>{choice.faction.label || choice.faction.factionId}</span>
                  </span>
                {/if}
                {#if choice.ability}
                  {#if !abilityStatus.canUse}
                    <span
                      class="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-400 bg-rose-500/10 px-1.5 py-0.5 rounded-[var(--ui-radius-sm,4px)] border border-rose-500/20"
                      use:tooltip={{ text: abilityStatus.reason || '', position: 'top' }}
                    >
                      <Zap class="w-3 h-3 text-rose-400 inline" />
                      <span>{choice.ability.label || choice.ability.abilityId}</span>
                      {#if abilityStatus.reason}
                        <span class="text-[10px] text-rose-300 font-normal">({abilityStatus.reason})</span>
                      {/if}
                    </span>
                  {:else}
                    <span class="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-400 bg-amber-500/10 px-1.5 py-0.5 rounded-[var(--ui-radius-sm,4px)] border border-amber-500/20">
                      <Zap class="w-3 h-3 text-amber-400 inline" />
                      <span>{choice.ability.label || choice.ability.abilityId}</span>
                    </span>
                  {/if}
                {/if}
                {#if choice.recipient || choice.companion}
                  <span class="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--accent)] bg-[var(--accent)]/10 px-1.5 py-0.5 rounded-[var(--ui-radius-sm,4px)]">
                    <span aria-hidden="true">💬</span>
                    <span>{choice.recipient || choice.companion}</span>
                  </span>
                {/if}
                {#if choice.check}
                  <span class="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--accent)]">
                    <span aria-hidden="true">🎲</span>
                    {checkLabel(choice)}
                  </span>
                {/if}
                {#if choice.type !== 'none'}
                  <span class="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                    <IconComp class="w-3 h-3 text-[var(--accent)] inline" />
                    <span>{themeLabel(choice.type)}</span>
                  </span>
                {/if}
              </div>
            {/if}
            </div>
          </button>
        {/each}
      </div>
    {/if}
  </div>
{/if}
