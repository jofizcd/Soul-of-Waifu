<script lang="ts">
  import { onMount } from 'svelte';
  import { settingsStore } from '../../stores/settings.svelte';
  import { charactersStore } from '../../stores/characters.svelte';
  import { discordStore } from '../../stores/discord.svelte';
  import { sow_toast } from '../../stores/toast.svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { ruEditorDiscord, enEditorDiscord } from '../../i18n/editor_discord';
  import { nav, syncDiscordRpcForTab } from '../../stores/navigation.svelte';
  import { clearDiscordRpc } from '../../ipc';
  import { tooltip } from '../../utils/tooltip';
  import SowSelect from '../ui/SowSelect.svelte';
  import SowSpinBox from '../ui/SowSpinBox.svelte';
  import SowSwitch from '../ui/SowSwitch.svelte';
  import {
    Check,
    ArrowLeft,
    Save,
    Trash2,
    Info,
    ExternalLink,
    Key,
    Play,
    Square,
    Loader2,
    Plus,
    Users,
    Server,
    MessageSquare,
    Clock,
    Lock,
    Eye,
    EyeOff,
    RefreshCw,
    Hash,
  } from 'lucide-svelte';
  const t = $derived(i18n.pick(ruEditorDiscord, enEditorDiscord));
  interface Props {
    onBack?: () => void;
  }
  let { onBack }: Props = $props();
  let token = $state('');
  let showToken = $state(false);
  let autoStart = $state(false);
  let defaultChar = $state('');
  let userIdsText = $state('');
  let guildIdsText = $state('');
  let channelIdsText = $state('');
  let cooldownSecs = $state(5);
  let bindGuildId = $state('');
  let bindChannelId = $state('');
  let bindCharName = $state('');
  let manualBindingMode = $state(false);
  let manualChannelId = $state('');
  let selectedWhitelistGuild = $state('');
  let selectedWhitelistChannel = $state('');
  let selectedWhitelistMember = $state('');
  let quickPickGuild = $state('');
  let loaded = $state(false);
  let saved = $state(false);
  onMount(async () => {
    await discordStore.init();
    token = discordStore.config.token || settingsStore.apiProviders.apiKeys['DISCORD_BOT_TOKEN'] || '';
    autoStart = !!discordStore.config.autoStart;
    defaultChar = discordStore.config.defaultCharacter || '';
    userIdsText = (discordStore.config.allowedUserIds || []).join(', ');
    guildIdsText = (discordStore.config.allowedGuildIds || []).join(', ');
    channelIdsText = (discordStore.config.allowedChannelIds || []).join(', ');
    cooldownSecs = discordStore.config.cooldownSeconds ?? 5;
    loaded = true;
    if (discordStore.status.state === 'running') {
      void discordStore.refreshDiscordData();
    }
  });
  const isRunning = $derived(discordStore.status.state === 'running');
  const isStarting = $derived(discordStore.status.state === 'starting');
  const isError = $derived(discordStore.status.state === 'error');
  const activeCharName = $derived(
    charactersStore.activeCharacter?.name || charactersStore.activeCharacterId || 'Seraphina'
  );
  const characterOptions = $derived([
    { value: '', label: t.activeCharOption },
    ...charactersStore.characters.map((c) => ({ value: c.name, label: c.name })),
  ]);
  const availableGuildOptions = $derived([
    { value: '', label: t.selectGuild },
    ...discordStore.guilds.map((g) => ({ value: g.id, label: g.name })),
  ]);
  const activeBindGuildChannels = $derived(
    bindGuildId ? (discordStore.channelsByGuild[bindGuildId] || []).filter((c) => c.kind === 0 || c.kind === 5) : []
  );
  const availableBindChannelOptions = $derived([
    { value: '', label: t.selectChannel },
    ...activeBindGuildChannels.map((c) => ({ value: c.id, label: `#${c.name}` })),
  ]);
  const whitelistGuildChannels = $derived(
    selectedWhitelistGuild
      ? (discordStore.channelsByGuild[selectedWhitelistGuild] || []).filter((c) => c.kind === 0 || c.kind === 5)
      : []
  );
  const availableWhitelistChannelOptions = $derived([
    { value: '', label: t.selectChannel },
    ...whitelistGuildChannels.map((c) => ({ value: c.id, label: `#${c.name}` })),
  ]);
  const whitelistGuildMembers = $derived(
    selectedWhitelistGuild ? discordStore.membersByGuild[selectedWhitelistGuild] || [] : []
  );
  const availableWhitelistMemberOptions = $derived([
    { value: '', label: t.selectMember },
    ...whitelistGuildMembers.map((m) => ({
      value: m.id,
      label: `${m.globalName || m.nickname || m.username} (${m.id})`,
    })),
  ]);
  $effect(() => {
    if (discordStore.guilds.length > 0) {
      if (!bindGuildId || !discordStore.guilds.some((g) => g.id === bindGuildId)) {
        bindGuildId = discordStore.guilds[0].id;
      }
      if (!selectedWhitelistGuild || !discordStore.guilds.some((g) => g.id === selectedWhitelistGuild)) {
        selectedWhitelistGuild = discordStore.guilds[0].id;
      }
    }
  });
  $effect(() => {
    if (bindGuildId && !discordStore.channelsByGuild[bindGuildId]) {
      void discordStore.loadGuildChannelsAndMembers(bindGuildId);
    }
  });
  $effect(() => {
    if (selectedWhitelistGuild && !discordStore.channelsByGuild[selectedWhitelistGuild]) {
      void discordStore.loadGuildChannelsAndMembers(selectedWhitelistGuild);
    }
  });
  function parseIds(text: string): string[] {
    return text
      .split(/[,;\s]+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0 && /^\d+$/.test(s));
  }
  async function handleSave() {
    const trimmedToken = token.trim();
    settingsStore.setApiKey('DISCORD_BOT_TOKEN', trimmedToken);

    settingsStore.saveSystem();
    await discordStore.saveConfig({
      token: trimmedToken,
      autoStart,
      defaultCharacter: defaultChar,
      allowedUserIds: parseIds(userIdsText),
      allowedGuildIds: parseIds(guildIdsText),
      allowedChannelIds: parseIds(channelIdsText),
      cooldownSeconds: Math.max(0, Math.min(300, cooldownSecs)),
    });
    saved = true;
    syncDiscordRpcForTab(nav.activeTab);
    sow_toast(t.toastTokenSaved, t.toastSection, 'success', 2000);
    setTimeout(() => (saved = false), 2000);
  }
  async function handleToggleBot() {
    if (isRunning) {
      await discordStore.stop();
    } else {
      if (!token.trim()) {
        sow_toast(t.toastNeedToken, t.toastSection, 'warning');
        return;
      }
      await handleSave();
      await discordStore.start(token.trim());
    }
  }
  async function handleAddBinding() {
    const cid = manualBindingMode ? manualChannelId.trim() : bindChannelId.trim();
    const cname = bindCharName.trim() || activeCharName;
    if (!cid) return;
    await discordStore.setBinding(cid, cname);
    manualChannelId = '';
    bindChannelId = '';
    bindCharName = '';
    sow_toast(t.saved, t.toastSection, 'success', 1500);
  }
  async function handleRemoveBinding(channelId: string) {
    await discordStore.removeBinding(channelId);
  }
  function handleAddWhitelistGuild(gid: string) {
    if (!gid) return;
    const current = parseIds(guildIdsText);
    if (!current.includes(gid)) {
      current.push(gid);
      guildIdsText = current.join(', ');
      sow_toast(t.saved, t.toastSection, 'success', 1500);
    }
  }
  function handleAddWhitelistChannel(cid: string) {
    if (!cid) return;
    const current = parseIds(channelIdsText);
    if (!current.includes(cid)) {
      current.push(cid);
      channelIdsText = current.join(', ');
      sow_toast(t.saved, t.toastSection, 'success', 1500);
    }
  }
  function handleAddWhitelistMember(uid: string) {
    if (!uid) return;
    const current = parseIds(userIdsText);
    if (!current.includes(uid)) {
      current.push(uid);
      userIdsText = current.join(', ');
      sow_toast(t.saved, t.toastSection, 'success', 1500);
    }
  }
  function handleClear() {
    token = '';
    settingsStore.setApiKey('DISCORD_BOT_TOKEN', '');
    discordStore.saveConfig({ token: '' });
    sow_toast(t.toastTokenCleared, t.toastSection, 'info', 2000);
  }
  function handleRpcChange(enabled: boolean) {
    settingsStore.system.discordRpcEnabled = enabled;
    settingsStore.saveSystem();
    if (enabled) {
      syncDiscordRpcForTab(nav.activeTab, 'discord');
    } else {
      void clearDiscordRpc();
    }
  }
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
        use:tooltip={{ text: t.backTitle, position: 'bottom' }}
      >
        <ArrowLeft class="w-4 h-4 text-[var(--accent)]" />
        <span class="hidden sm:inline">{t.back}</span>
      </button>
      <div class="h-5 w-px bg-white/10 hidden sm:block shrink-0"></div>
      <div class="min-w-0">
        <h1 class="text-sm font-bold tracking-wide text-white/95 truncate">
          {t.title}
        </h1>
        <p class="text-[11px] text-white/45 truncate hidden sm:block">
          {t.subtitle}
        </p>
      </div>
    </div>
    <div class="flex items-center gap-2.5 shrink-0">
      <button
        type="button"
        onclick={handleClear}
        disabled={!token}
        class="h-9 px-3.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 text-xs font-semibold text-rose-300 hover:text-rose-200 flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-30 disabled:pointer-events-none"
        use:tooltip={{ text: t.clearTitle, position: 'top' }}
      >
        <Trash2 class="w-3.5 h-3.5" />
        <span class="hidden sm:inline">{t.clear}</span>
      </button>
      <button
        type="button"
        onclick={handleSave}
        class="h-9 px-4 rounded-xl bg-[var(--accent)] hover:brightness-110 text-[var(--accent-foreground)] text-xs font-bold flex items-center gap-2 transition-all cursor-pointer"
      >
        {#if saved}
          <Check class="w-4 h-4 animate-scale" />
          <span>{t.saved}</span>
        {:else}
          <Save class="w-4 h-4" />
          <span>{t.saveToken}</span>
        {/if}
      </button>
    </div>
  </header>
  <main class="flex-1 overflow-y-auto p-6 md:p-8 pb-32 md:pb-40 flex justify-center sow-scroll">
    <div class="w-full max-w-4xl space-y-6 pb-20">
      <div class="rounded-2xl bg-[var(--surface-glass-card)] border border-[var(--glass-border)] p-6 backdrop-blur-xl shadow-xl space-y-5">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div class="flex items-center">
            <div>
              <div class="flex items-center gap-2.5">
                <h2 class="text-base font-bold text-white tracking-wide">
                  {discordStore.status.botName ? discordStore.status.botName : t.defaultBotName}
                </h2>
                {#if isRunning}
                  <span class="text-[11px] font-bold text-emerald-400 flex items-center gap-1.5">
                    <span class="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0"></span>
                    {t.statusRunning}
                  </span>
                {:else if isStarting}
                  <span class="text-[11px] font-bold text-amber-400 flex items-center gap-1.5">
                    <Loader2 class="w-3 h-3 animate-spin shrink-0" />
                    {t.statusStarting}
                  </span>
                {:else if isError}
                  <span class="text-[11px] font-bold text-rose-400 flex items-center gap-1.5">
                    <span class="w-2 h-2 rounded-full bg-rose-400 shrink-0"></span>
                    {t.statusError}
                  </span>
                {:else}
                  <span class="text-[11px] font-bold text-white/50 flex items-center gap-1.5">
                    <span class="w-2 h-2 rounded-full bg-white/25 shrink-0"></span>
                    {t.statusStopped}
                  </span>
                {/if}
              </div>
              <p class="text-xs text-white/50 mt-1">
                {#if isRunning}
                  {t.guildsCount.replace('{count}', String(discordStore.status.guildCount || 0))}
                {:else}
                  {t.activeCharHint}
                {/if}
              </p>
            </div>
          </div>
          <div class="flex items-center gap-3">
            {#if isRunning}
              <button
                type="button"
                onclick={() => discordStore.refreshDiscordData()}
                disabled={discordStore.isLoadingData}
                class="h-10 px-3.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-xs font-semibold text-white/70 hover:text-white flex items-center gap-1.5 transition-all cursor-pointer"
                use:tooltip={{ text: t.refreshData, position: 'bottom' }}
              >
                <RefreshCw class="w-4 h-4 {discordStore.isLoadingData ? 'animate-spin text-[var(--accent)]' : ''}" />
              </button>
            {/if}
            <button
              type="button"
              onclick={handleToggleBot}
              disabled={discordStore.isBusy}
              class="h-10 px-5 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer shadow-md {isRunning ? 'bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/30' : 'bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/30'}"
            >
              {#if discordStore.isBusy}
                <Loader2 class="w-4 h-4 animate-spin" />
                <span>{t.starting}</span>
              {:else if isRunning}
                <Square class="w-4 h-4 fill-current" />
                <span>{t.stopBot}</span>
              {:else}
                <Play class="w-4 h-4 fill-current" />
                <span>{t.startBot}</span>
              {/if}
            </button>
          </div>
        </div>
        <div class="pt-3 border-t border-white/5 flex items-center justify-between">
          <div>
            <label for="autostart-toggle" class="text-xs font-semibold text-white/80 cursor-pointer">{t.autoStart}</label>
            <p class="text-[11px] text-white/40">{t.autoStartHint}</p>
          </div>
          <input
            id="autostart-toggle"
            type="checkbox"
            bind:checked={autoStart}
            class="w-4 h-4 rounded accent-[var(--accent)] cursor-pointer"
          />
        </div>
      </div>
      <div class="rounded-2xl bg-[var(--surface-glass-card)] border border-[var(--glass-border)] p-6 backdrop-blur-xl shadow-xl space-y-4">
        <div class="flex items-center justify-between">
          <label for="discord-token-input" class="text-xs font-bold uppercase tracking-wider text-white/70 flex items-center gap-2">
            <Key class="w-4 h-4 text-[var(--accent)]" />
            <span>{t.tokenLabel}</span>
          </label>
          <button
            type="button"
            onclick={() => (showToken = !showToken)}
            class="text-[11px] text-white/40 hover:text-white/80 flex items-center gap-1 transition-colors"
          >
            {#if showToken}
              <EyeOff class="w-3.5 h-3.5" />
              <span>{t.hideToken}</span>
            {:else}
              <Eye class="w-3.5 h-3.5" />
              <span>{t.showToken}</span>
            {/if}
          </button>
        </div>
        <div class="relative">
          <input
            id="discord-token-input"
            type={showToken ? 'text' : 'password'}
            bind:value={token}
            placeholder={t.tokenPh}
            class="w-full px-4 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 focus:border-[var(--accent)] text-xs font-mono text-white placeholder:text-white/25 outline-none transition-all"
          />
        </div>
        <p class="text-[11px] text-white/40 leading-relaxed">
          {t.hintPre}<a href="https://discord.com/developers/applications" target="_blank" rel="noreferrer" class="text-[var(--accent)] hover:underline inline-flex items-center gap-0.5">{t.portalName} <ExternalLink class="w-2.5 h-2.5" /></a>{t.hintPost}
        </p>
        <div class="p-3.5 rounded-xl bg-white/[0.02] border border-white/5 flex items-start gap-3 text-xs text-white/50 leading-relaxed">
          <Info class="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
          <div>{t.infoNote}</div>
        </div>
      </div>
      <div class="rounded-2xl bg-[var(--surface-glass-card)] border border-[var(--glass-border)] p-6 backdrop-blur-xl shadow-xl space-y-5">
        <div>
          <h2 class="text-xs font-bold uppercase tracking-wider text-white/80 flex items-center gap-2">
            <MessageSquare class="w-4 h-4 text-[var(--accent)]" />
            <span>{t.bindingsTitle}</span>
          </h2>
          <p class="text-[11px] text-white/45 mt-0.5">{t.bindingsHint}</p>
        </div>
        <div class="space-y-1.5 p-3.5 rounded-xl bg-white/[0.02] border border-white/5">
          <span class="block text-[11px] font-semibold text-white/70">{t.defaultCharLabel}</span>
          <div class="max-w-md">
            <SowSelect
              bind:value={defaultChar}
              options={characterOptions}
            />
          </div>
          <p class="text-[10px] text-white/40">{t.defaultCharHint}</p>
        </div>
        <div class="space-y-2.5">
          {#if Object.keys(discordStore.config.channelBindings || {}).length === 0}
            <div class="p-4 rounded-xl bg-white/[0.01] border border-dashed border-white/10 text-center text-xs text-white/40">
              {t.noBindings}
            </div>
          {:else}
            <div class="space-y-2">
              {#each Object.entries(discordStore.config.channelBindings) as [channelId, charName]}
                <div class="flex items-center justify-between gap-3 p-3 rounded-xl bg-white/[0.03] border border-white/10">
                  <div class="flex items-center gap-3 min-w-0">
                    <span class="font-mono text-xs text-[var(--accent-bright)] bg-[var(--accent-soft)] px-2.5 py-1 rounded-lg border border-[var(--accent-glow)] flex items-center gap-1.5">
                      <Hash class="w-3.5 h-3.5" />
                      {channelId}
                    </span>
                    <span class="text-xs text-white/90 truncate font-semibold">
                      → {charName}
                    </span>
                  </div>
                  <button
                    type="button"
                    onclick={() => handleRemoveBinding(channelId)}
                    class="p-1.5 rounded-lg hover:bg-rose-500/20 text-rose-400/70 hover:text-rose-300 transition-colors cursor-pointer"
                    use:tooltip={{ text: t.removeBinding, position: 'top' }}
                  >
                    <Trash2 class="w-3.5 h-3.5" />
                  </button>
                </div>
              {/each}
            </div>
          {/if}
        </div>
        <div class="p-4 rounded-xl bg-white/[0.02] border border-white/5 space-y-3">
          <div class="flex items-center justify-between">
            <span class="text-xs font-semibold text-white/80">{t.addBinding}</span>
            <button
              type="button"
              onclick={() => (manualBindingMode = !manualBindingMode)}
              class="text-[11px] text-[var(--accent)] hover:underline cursor-pointer"
            >
              {manualBindingMode ? t.selectChannel : t.manualInputToggle}
            </button>
          </div>
          {#if !manualBindingMode && discordStore.guilds.length > 0}
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <SowSelect
                  bind:value={bindGuildId}
                  options={availableGuildOptions}
                />
              </div>
              <div>
                <SowSelect
                  bind:value={bindChannelId}
                  options={availableBindChannelOptions}
                />
              </div>
              <div>
                <SowSelect
                  bind:value={bindCharName}
                  options={characterOptions.filter(o => o.value !== '')}
                />
              </div>
            </div>
          {:else}
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                bind:value={manualChannelId}
                placeholder={t.channelIdPh}
                class="w-full px-3.5 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-xs font-mono text-white placeholder:text-white/25 outline-none focus:border-[var(--accent)]"
              />
              <SowSelect
                bind:value={bindCharName}
                options={characterOptions.filter(o => o.value !== '')}
              />
            </div>
          {/if}
          <div class="flex justify-end pt-1">
            <button
              type="button"
              onclick={handleAddBinding}
              disabled={manualBindingMode ? !manualChannelId.trim() : !bindChannelId.trim()}
              class="h-9 px-4 rounded-xl bg-[var(--accent-soft)] hover:bg-[var(--accent)] text-[var(--accent-bright)] hover:text-white border border-[var(--accent-glow)] text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-30 disabled:pointer-events-none"
            >
              <Plus class="w-3.5 h-3.5" />
              <span>{t.addBinding}</span>
            </button>
          </div>
        </div>
      </div>
      <div class="rounded-2xl bg-[var(--surface-glass-card)] border border-[var(--glass-border)] p-6 backdrop-blur-xl shadow-xl space-y-5">
        <div>
          <h2 class="text-xs font-bold uppercase tracking-wider text-white/80 flex items-center gap-2">
            <Lock class="w-4 h-4 text-[var(--accent)]" />
            <span>{t.whitelistsTitle}</span>
          </h2>
          <p class="text-[11px] text-white/45 mt-0.5">{t.whitelistsHint}</p>
        </div>
        {#if discordStore.guilds.length > 0}
          <div class="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-1.5">
            <div class="flex items-center gap-2 text-xs font-semibold text-white/80">
              <Server class="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>{t.whitelistServerSelect}</span>
            </div>
            <div class="max-w-md">
              <SowSelect
                bind:value={selectedWhitelistGuild}
                options={availableGuildOptions}
              />
            </div>
          </div>
        {/if}
        <div class="space-y-4 pt-1">
          <div class="space-y-2 p-3.5 rounded-xl bg-white/[0.02] border border-white/5">
            <label for="users-whitelist-input" class="block text-[11px] font-semibold text-white/80 flex items-center gap-1.5">
              <Users class="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>{t.allowedUsersLabel}</span>
            </label>
            {#if whitelistGuildMembers.length > 0}
              <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <div class="flex-1">
                  <SowSelect
                    bind:value={selectedWhitelistMember}
                    options={availableWhitelistMemberOptions}
                  />
                </div>
                <button
                  type="button"
                  onclick={() => { handleAddWhitelistMember(selectedWhitelistMember); selectedWhitelistMember = ''; }}
                  disabled={!selectedWhitelistMember}
                  class="h-9 px-3.5 rounded-xl bg-white/[0.05] hover:bg-[var(--accent)] text-xs font-semibold text-white/80 hover:text-white border border-white/10 transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-30 disabled:pointer-events-none shrink-0"
                >
                  <Plus class="w-3.5 h-3.5" />
                  <span>{t.addMemberBtn}</span>
                </button>
              </div>
            {/if}
            <input
              id="users-whitelist-input"
              type="text"
              bind:value={userIdsText}
              placeholder={t.allowedUsersPh}
              class="w-full px-3.5 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-xs font-mono text-white placeholder:text-white/25 outline-none focus:border-[var(--accent)]"
            />
          </div>
          <div class="space-y-2 p-3.5 rounded-xl bg-white/[0.02] border border-white/5">
            <label for="guilds-whitelist-input" class="block text-[11px] font-semibold text-white/80 flex items-center gap-1.5">
              <Server class="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>{t.allowedGuildsLabel}</span>
            </label>
            {#if discordStore.guilds.length > 0}
              <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <div class="flex-1">
                  <SowSelect
                    bind:value={quickPickGuild}
                    options={availableGuildOptions}
                  />
                </div>
                <button
                  type="button"
                  onclick={() => { handleAddWhitelistGuild(quickPickGuild); quickPickGuild = ''; }}
                  disabled={!quickPickGuild}
                  class="h-9 px-3.5 rounded-xl bg-white/[0.05] hover:bg-[var(--accent)] text-xs font-semibold text-white/80 hover:text-white border border-white/10 transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-30 disabled:pointer-events-none shrink-0"
                >
                  <Plus class="w-3.5 h-3.5" />
                  <span>{t.addGuildBtn}</span>
                </button>
              </div>
            {/if}
            <input
              id="guilds-whitelist-input"
              type="text"
              bind:value={guildIdsText}
              placeholder={t.allowedGuildsPh}
              class="w-full px-3.5 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-xs font-mono text-white placeholder:text-white/25 outline-none focus:border-[var(--accent)]"
            />
          </div>
          <div class="space-y-2 p-3.5 rounded-xl bg-white/[0.02] border border-white/5">
            <label for="channels-whitelist-input" class="block text-[11px] font-semibold text-white/80 flex items-center gap-1.5">
              <Hash class="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>{t.allowedChannelsLabel}</span>
            </label>
            {#if whitelistGuildChannels.length > 0}
              <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <div class="flex-1">
                  <SowSelect
                    bind:value={selectedWhitelistChannel}
                    options={availableWhitelistChannelOptions}
                  />
                </div>
                <button
                  type="button"
                  onclick={() => { handleAddWhitelistChannel(selectedWhitelistChannel); selectedWhitelistChannel = ''; }}
                  disabled={!selectedWhitelistChannel}
                  class="h-9 px-3.5 rounded-xl bg-white/[0.05] hover:bg-[var(--accent)] text-xs font-semibold text-white/80 hover:text-white border border-white/10 transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-30 disabled:pointer-events-none shrink-0"
                >
                  <Plus class="w-3.5 h-3.5" />
                  <span>{t.addChannelBtn}</span>
                </button>
              </div>
            {/if}
            <input
              id="channels-whitelist-input"
              type="text"
              bind:value={channelIdsText}
              placeholder={t.allowedChannelsPh}
              class="w-full px-3.5 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-xs font-mono text-white placeholder:text-white/25 outline-none focus:border-[var(--accent)]"
            />
          </div>
          <div class="pt-2 flex items-center justify-between border-t border-white/5">
            <label class="text-xs font-semibold text-white/80 flex items-center gap-2">
              <Clock class="w-4 h-4 text-[var(--accent)]" />
              <span>{t.cooldownLabel}</span>
            </label>
            <div class="w-28">
              <SowSpinBox
                bind:value={cooldownSecs}
                min={0}
                max={300}
                step={1}
              />
            </div>
          </div>
        </div>
      </div>
      <div class="rounded-2xl bg-[var(--surface-glass-card)] border border-[var(--glass-border)] p-6 backdrop-blur-xl shadow-xl flex items-center justify-between gap-4">
        <div>
          <h2 class="text-xs font-semibold text-white/80">{t.rpcTitle}</h2>
          <p class="text-[11px] text-white/45 mt-0.5">{t.rpcDesc}</p>
        </div>
        <SowSwitch
          checked={settingsStore.system.discordRpcEnabled}
          ariaLabel={t.rpcTitle}
          onchange={handleRpcChange}
        />
      </div>
      <div class="h-16 w-full shrink-0" aria-hidden="true"></div>
    </div>
  </main>
</div>
