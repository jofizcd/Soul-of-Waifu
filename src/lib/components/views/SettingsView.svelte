<script lang="ts">
  import { untrack } from 'svelte';
  import { commandPalette } from '../../stores/command-palette.svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import SystemTab from '../settings/SystemTab.svelte';
  import ApiProvidersTab from '../settings/ApiProvidersTab.svelte';
  import LocalLlmTab from '../settings/LocalLlmTab.svelte';
  import ToolCallingTab from '../settings/ToolCallingTab.svelte';
  import ModulesTab from '../settings/ModulesTab.svelte';
  import AppearanceTab from '../settings/AppearanceTab.svelte';
  import BackupMigrationTab from '../settings/BackupMigrationTab.svelte';
  import UpdatesSupportTab from '../settings/UpdatesSupportTab.svelte';
  import EditorNavItem from '../ui/EditorNavItem.svelte';
  import { nav } from '../../stores/navigation.svelte';
  import {
    Settings,
    Palette,
    Boxes,
    Sliders,
    Cpu,
    Cloud,
    Wrench,
    FolderArchive,
    LifeBuoy
  } from 'lucide-svelte';
  type SettingsTab = 'system' | 'api' | 'llm' | 'tools' | 'modules' | 'appearance' | 'backup' | 'support';
  let activeTab = $state<SettingsTab>('system');
  $effect(() => {
    const id = 'settings.' + activeTab;
    untrack(() => commandPalette.visit(id));
  });
  $effect(() => {
    const pending = nav.pendingSettingsTab;
    if (
      pending === 'system' || pending === 'api' || pending === 'llm' ||
      pending === 'tools' || pending === 'modules' || pending === 'appearance' ||
      pending === 'backup' || pending === 'support'
    ) {
      activeTab = pending;
      nav.pendingSettingsTab = null;
    }
  });
</script>
<div class="flex-1 h-full overflow-hidden flex flex-col select-none text-[var(--text-primary)]">
  <div class="p-5 border-b border-[var(--glass-border)] bg-black/15 flex items-center justify-between shrink-0 backdrop-blur-md">
    <div>
      <h1 class="text-xl font-black tracking-tight text-white flex items-center gap-2">
        <Settings class="w-5 h-5 text-[var(--accent)]" />
        {i18n.t.settings.title}
      </h1>
      <p class="text-xs text-[var(--text-secondary)] mt-0.5">
        {i18n.t.settings.subtitle}
      </p>
    </div>
  </div>
  <div class="flex-1 flex min-h-0 min-w-0 overflow-hidden">
    <aside class="w-60 xl:w-64 p-3 border-r border-[var(--glass-border)] bg-black/20 flex flex-col gap-1 shrink-0 select-none overflow-y-auto overflow-x-hidden no-scrollbar scrollbar-none">
      <EditorNavItem title={i18n.t.settings.systemUi} subtitle={i18n.t.settings.rail.system} icon={Sliders} iconClass="text-emerald-400" active={activeTab === 'system'} onclick={() => activeTab = 'system'} />
      <EditorNavItem title={i18n.t.settings.apiProviders} subtitle={i18n.t.settings.rail.api} icon={Cloud} iconClass="text-amber-400" active={activeTab === 'api'} onclick={() => activeTab = 'api'} />
      <EditorNavItem title={i18n.t.settings.localLlm} subtitle={i18n.t.settings.rail.llm} icon={Cpu} iconClass="text-sky-400" active={activeTab === 'llm'} onclick={() => activeTab = 'llm'} />
      <EditorNavItem title={i18n.t.settings.toolCalling} subtitle={i18n.t.settings.rail.tools} icon={Wrench} iconClass="text-orange-400" active={activeTab === 'tools'} onclick={() => activeTab = 'tools'} />
      <EditorNavItem title={i18n.t.settings.sowModules} subtitle={i18n.t.settings.rail.modules} icon={Boxes} iconClass="text-purple-400" active={activeTab === 'modules'} onclick={() => activeTab = 'modules'} />
      <EditorNavItem title={i18n.t.settings.appearanceTitle} subtitle={i18n.t.settings.rail.appearance} icon={Palette} iconClass="text-pink-400" active={activeTab === 'appearance'} onclick={() => activeTab = 'appearance'} />
      <EditorNavItem title={i18n.t.settings.backupTitle} subtitle={i18n.t.settings.rail.backup} icon={FolderArchive} iconClass="text-cyan-400" active={activeTab === 'backup'} onclick={() => activeTab = 'backup'} />
      <EditorNavItem title={i18n.t.settings.supportTitle} subtitle={i18n.t.settings.rail.support} icon={LifeBuoy} iconClass="text-emerald-400" active={activeTab === 'support'} onclick={() => activeTab = 'support'} />
    </aside>
    <main class="flex-1 h-full overflow-y-auto overflow-x-auto min-w-0 [scrollbar-gutter:stable] sow-scroll">
      <div class="w-full max-w-5xl xl:max-w-6xl 2xl:max-w-7xl mx-auto px-4 py-6 md:px-6 xl:px-10 min-w-0">
        {#if activeTab === 'appearance'}
          <div class="sow-tab-pane">
            <AppearanceTab />
          </div>
        {/if}
        {#if activeTab === 'system'}
          <div class="sow-tab-pane">
            <SystemTab />
          </div>
        {/if}
        {#if activeTab === 'api'}
          <div class="sow-tab-pane">
            <ApiProvidersTab />
          </div>
        {/if}
        {#if activeTab === 'llm'}
          <div class="sow-tab-pane">
            <LocalLlmTab />
          </div>
        {/if}
        {#if activeTab === 'tools'}
          <div class="sow-tab-pane">
            <ToolCallingTab />
          </div>
        {/if}
        {#if activeTab === 'modules'}
          <div class="sow-tab-pane">
            <ModulesTab />
          </div>
        {/if}
        {#if activeTab === 'backup'}
          <div class="sow-tab-pane">
            <BackupMigrationTab />
          </div>
        {/if}
        {#if activeTab === 'support'}
          <div class="sow-tab-pane">
            <UpdatesSupportTab />
          </div>
        {/if}
      </div>
    </main>
  </div>
</div>
