<script lang="ts">
  import { i18n } from '../../i18n/translations.svelte';
  import { stageStore } from '../../stores/stage.svelte';
  import SowModal from '../common/SowModal.svelte';
  import {
    MessageCircle, Swords, Brain, Clapperboard, Eye, Dices,
    Clock, Shield, ScrollText, History, Sparkles, Package,
    Map as MapIcon, BookOpen, Zap, Users, Compass, Flag
  } from 'lucide-svelte';
  interface Props {
    onclose?: () => void;
  }
  let { onclose }: Props = $props();
  const diceGuideText = $derived.by(() => {
    const t = i18n.t.stage;
    switch (stageStore.activeScene?.ruleset) {
      case 'pbta':
        return t.guideDicePbta;
      case 'd100':
        return t.guideDiceD100;
      case 'narrative':
        return t.guideDiceNarrative;
      default:
        return t.guideDiceDesc;
    }
  });
</script>
<SowModal title={i18n.t.stage.guideTitle} maxWidth="max-w-3xl" {onclose}>
  <div class="space-y-4 text-xs text-[var(--text-secondary)] max-h-[75vh] overflow-y-auto pr-1 sow-scroll">
    <p class="text-sm text-[var(--text-primary)] leading-relaxed font-medium">
      {i18n.t.stage.guideSub}
    </p>
    <div class="p-4 rounded-[var(--ui-radius)] bg-[var(--surface-glass)] border border-[var(--glass-border)] space-y-2 shadow-sm">
      <h3 class="text-xs font-bold uppercase tracking-wider text-[var(--accent)] flex items-center gap-2">
        <Sparkles class="w-4 h-4 text-[var(--accent)]" />
        {i18n.t.stage.guideDualAgent}
      </h3>
      <p class="text-[var(--text-secondary)] leading-relaxed">
        {i18n.t.stage.guideDualAgentDesc}
      </p>
    </div>
    <div class="p-4 rounded-[var(--ui-radius)] bg-[var(--surface-glass)] border border-[var(--glass-border)] space-y-2 shadow-sm">
      <h3 class="text-xs font-bold uppercase tracking-wider text-[var(--accent)] flex items-center gap-2">
        <Flag class="w-4 h-4 text-[var(--accent)]" />
        {i18n.t.stage.guideFactions}
      </h3>
      <p class="text-[var(--text-secondary)] leading-relaxed">
        {i18n.t.stage.guideFactionsDesc}
      </p>
    </div>
    <div class="p-4 rounded-[var(--ui-radius)] bg-[var(--surface-glass)] border border-[var(--glass-border)] space-y-2 shadow-sm">
      <h3 class="text-xs font-bold uppercase tracking-wider text-[var(--accent)] flex items-center gap-2">
        <Zap class="w-4 h-4 text-[var(--accent)]" />
        {i18n.t.stage.guideAbilities}
      </h3>
      <p class="text-[var(--text-secondary)] leading-relaxed">
        {i18n.t.stage.guideAbilitiesDesc}
      </p>
    </div>
    <div class="p-4 rounded-[var(--ui-radius)] bg-[var(--surface-glass)] border border-[var(--glass-border)] space-y-2 shadow-sm">
      <h3 class="text-xs font-bold uppercase tracking-wider text-[var(--accent)] flex items-center gap-2">
        <Clapperboard class="w-4 h-4 text-[var(--accent)]" />
        {i18n.t.stage.guideSpineDirector}
      </h3>
      <p class="text-[var(--text-secondary)] leading-relaxed">
        {i18n.t.stage.guideSpineDirectorDesc}
      </p>
    </div>
    <div class="p-4 rounded-[var(--ui-radius)] bg-[var(--surface-glass)] border border-[var(--glass-border)] space-y-2 shadow-sm">
      <h3 class="text-xs font-bold uppercase tracking-wider text-[var(--accent)] flex items-center gap-2">
        <MapIcon class="w-4 h-4 text-[var(--accent)]" />
        {i18n.t.stage.guideWorldMap}
      </h3>
      <p class="text-[var(--text-secondary)] leading-relaxed">
        {i18n.t.stage.guideWorldMapDesc}
      </p>
    </div>
    <div class="p-4 rounded-[var(--ui-radius)] bg-[var(--surface-glass)] border border-[var(--glass-border)] space-y-3 shadow-sm">
      <h3 class="text-xs font-bold uppercase tracking-wider text-[var(--accent)]">
        {i18n.t.stage.guideModes}
      </h3>
      <p class="text-[var(--text-secondary)] leading-relaxed">
        {i18n.t.stage.guideModesDesc}
      </p>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
        <div class="p-2.5 rounded-[var(--ui-radius-sm,8px)] bg-[var(--surface-glass-card)] border border-[var(--glass-border)] flex items-start gap-2">
          <MessageCircle class="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
          <div>
            <span class="font-bold text-[var(--text-primary)] block">{i18n.t.stage.say}</span>
            <span class="text-[11px] text-[var(--text-muted)]">{i18n.t.stage.guideModeSay}</span>
          </div>
        </div>
        <div class="p-2.5 rounded-[var(--ui-radius-sm,8px)] bg-[var(--surface-glass-card)] border border-[var(--glass-border)] flex items-start gap-2">
          <Swords class="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
          <div>
            <span class="font-bold text-[var(--text-primary)] block">{i18n.t.stage.do}</span>
            <span class="text-[11px] text-[var(--text-muted)]">{i18n.t.stage.guideModeDo}</span>
          </div>
        </div>
        <div class="p-2.5 rounded-[var(--ui-radius-sm,8px)] bg-[var(--surface-glass-card)] border border-[var(--glass-border)] flex items-start gap-2">
          <Brain class="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
          <div>
            <span class="font-bold text-[var(--text-primary)] block">{i18n.t.stage.think}</span>
            <span class="text-[11px] text-[var(--text-muted)]">{i18n.t.stage.guideModeThink}</span>
          </div>
        </div>
        <div class="p-2.5 rounded-[var(--ui-radius-sm,8px)] bg-[var(--surface-glass-card)] border border-[var(--glass-border)] flex items-start gap-2">
          <Clapperboard class="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
          <div>
            <span class="font-bold text-[var(--text-primary)] block">{i18n.t.stage.director}</span>
            <span class="text-[11px] text-[var(--text-muted)]">{i18n.t.stage.guideModeDirector}</span>
          </div>
        </div>
      </div>
    </div>
    <div class="p-4 rounded-[var(--ui-radius)] bg-[var(--surface-glass)] border border-[var(--glass-border)] space-y-2 shadow-sm">
      <h3 class="text-xs font-bold uppercase tracking-wider text-[var(--accent)] flex items-center gap-2">
        <Eye class="w-4 h-4 text-[var(--accent)]" />
        {i18n.t.stage.guideWhisper}
      </h3>
      <p class="text-[var(--text-secondary)] leading-relaxed">
        {i18n.t.stage.guideWhisperDesc}
      </p>
    </div>
    <div class="p-4 rounded-[var(--ui-radius)] bg-[var(--surface-glass)] border border-[var(--glass-border)] space-y-2 shadow-sm">
      <h3 class="text-xs font-bold uppercase tracking-wider text-[var(--accent)] flex items-center gap-2">
        <BookOpen class="w-4 h-4 text-[var(--accent)]" />
        {i18n.t.stage.guideDiaries}
      </h3>
      <p class="text-[var(--text-secondary)] leading-relaxed">
        {i18n.t.stage.guideDiariesDesc}
      </p>
    </div>
    <div class="p-4 rounded-[var(--ui-radius)] bg-[var(--surface-glass)] border border-[var(--glass-border)] space-y-2 shadow-sm">
      <h3 class="text-xs font-bold uppercase tracking-wider text-[var(--accent)] flex items-center gap-2">
        <Users class="w-4 h-4 text-[var(--accent)]" />
        {i18n.t.stage.guideCompanionAid}
      </h3>
      <p class="text-[var(--text-secondary)] leading-relaxed">
        {i18n.t.stage.guideCompanionAidDesc}
      </p>
    </div>
    <div class="p-4 rounded-[var(--ui-radius)] bg-[var(--surface-glass)] border border-[var(--glass-border)] space-y-2 shadow-sm">
      <h3 class="text-xs font-bold uppercase tracking-wider text-[var(--accent)] flex items-center gap-2">
        <Shield class="w-4 h-4 text-[var(--accent)]" />
        {i18n.t.stage.guideEquipment}
      </h3>
      <p class="text-[var(--text-secondary)] leading-relaxed">
        {i18n.t.stage.guideEquipmentDesc}
      </p>
    </div>
    <div class="p-4 rounded-[var(--ui-radius)] bg-[var(--surface-glass)] border border-[var(--glass-border)] space-y-2 shadow-sm">
      <h3 class="text-xs font-bold uppercase tracking-wider text-[var(--accent)] flex items-center gap-2">
        <Zap class="w-4 h-4 text-[var(--accent)]" />
        {i18n.t.stage.guideItemEffects}
      </h3>
      <p class="text-[var(--text-secondary)] leading-relaxed">
        {i18n.t.stage.guideItemEffectsDesc}
      </p>
    </div>
    <div class="p-4 rounded-[var(--ui-radius)] bg-[var(--surface-glass)] border border-[var(--glass-border)] space-y-2 shadow-sm">
      <h3 class="text-xs font-bold uppercase tracking-wider text-[var(--accent)] flex items-center gap-2">
        <Dices class="w-4 h-4 text-[var(--accent)]" />
        {i18n.t.stage.guideDice}
      </h3>
      <p class="text-[var(--text-secondary)] leading-relaxed">
        {diceGuideText}
      </p>
    </div>
    <div class="p-4 rounded-[var(--ui-radius)] bg-[var(--surface-glass)] border border-[var(--glass-border)] space-y-2 shadow-sm">
      <h3 class="text-xs font-bold uppercase tracking-wider text-[var(--accent)] flex items-center gap-2">
        <Clock class="w-4 h-4 text-[var(--accent)]" />
        {i18n.t.stage.guideClocks}
      </h3>
      <p class="text-[var(--text-secondary)] leading-relaxed">
        {i18n.t.stage.guideClocksDesc}
      </p>
    </div>
    <div class="p-4 rounded-[var(--ui-radius)] bg-[var(--surface-glass)] border border-[var(--glass-border)] space-y-2 shadow-sm">
      <h3 class="text-xs font-bold uppercase tracking-wider text-[var(--accent)] flex items-center gap-2">
        <ScrollText class="w-4 h-4 text-[var(--accent)]" />
        {i18n.t.stage.guideQuests}
      </h3>
      <p class="text-[var(--text-secondary)] leading-relaxed">
        {i18n.t.stage.guideQuestsDesc}
      </p>
    </div>
    <div class="p-4 rounded-[var(--ui-radius)] bg-[var(--surface-glass)] border border-[var(--glass-border)] space-y-2 shadow-sm">
      <h3 class="text-xs font-bold uppercase tracking-wider text-[var(--accent)] flex items-center gap-2">
        <History class="w-4 h-4 text-[var(--accent)]" />
        {i18n.t.stage.guideMemory}
      </h3>
      <p class="text-[var(--text-secondary)] leading-relaxed">
        {i18n.t.stage.guideMemoryDesc}
      </p>
    </div>
  </div>
</SowModal>
