<script lang="ts">
  import { onMount } from 'svelte';
  import Titlebar from './lib/components/layout/Titlebar.svelte';
  import Sidebar from './lib/components/layout/Sidebar.svelte';
  import { nav, syncDiscordRpcForTab } from './lib/stores/navigation.svelte';
  import { theme } from './lib/stores/theme.svelte';
  import { settingsStore } from './lib/stores/settings.svelte';
  import { charactersStore } from './lib/stores/characters.svelte';
  import type { ShardChatMessage } from './lib/types/contracts';
  import { chatStore } from './lib/stores/chat.svelte';
  import ToastContainer from './lib/components/common/ToastContainer.svelte';
  import StarfieldCanvas from './lib/components/common/StarfieldCanvas.svelte';
  import WeatherCanvas from './lib/components/common/WeatherCanvas.svelte';
  import AutoImageWatcher from './lib/components/chat/AutoImageWatcher.svelte';
  import SowConfirmDialog from './lib/components/common/SowConfirmDialog.svelte';
  import WizardOverlay from './lib/components/wizard/WizardOverlay.svelte';
  import { wizardStore } from './lib/stores/wizard.svelte';
  import { updater } from './lib/stores/updater.svelte';
  import { getConsentStatus, isTauri } from './lib/ipc';
  import { interfaceZoom } from './lib/stores/interface-zoom.svelte';
  import SowInputDialog from './lib/components/common/SowInputDialog.svelte';
  import SowSelectDialog from './lib/components/common/SowSelectDialog.svelte';
  import { isMainWindow, isOverlayWindow } from './lib/window-role';
  import { fieldFromEventTarget, openFieldMenu } from './lib/utils/field-menu';
  import { SETTINGS_REQUEST_EVENT, type SettingsRequest } from './lib/settings-bridge';
  import VoiceModal from './lib/components/modals/VoiceModal.svelte';
  import CallModeModal from './lib/components/modals/CallModeModal.svelte';
  import ExpressionsModal from './lib/components/modals/ExpressionsModal.svelte';
  import SoulMemoryModal from './lib/components/modals/SoulMemoryModal.svelte';
  import ContextModal from './lib/components/modals/ContextModal.svelte';
  import StageContextModal from './lib/components/modals/StageContextModal.svelte';
  import WallpaperModal from './lib/components/modals/WallpaperModal.svelte';
  import LoungeWallpaperModal from './lib/components/lounge/LoungeWallpaperModal.svelte';
  import GatewayDetailModal from './lib/components/modals/GatewayDetailModal.svelte';
  import AboutModal from './lib/components/modals/AboutModal.svelte';
  import AuthorNotesModal from './lib/components/modals/AuthorNotesModal.svelte';
  import SummaryModal from './lib/components/modals/SummaryModal.svelte';
  import CharacterDetailModal from './lib/components/modals/CharacterDetailModal.svelte';
  import CharacterPickerModal from './lib/components/modals/CharacterPickerModal.svelte';
  import PersonaPickerModal from './lib/components/modals/PersonaPickerModal.svelte';
  import ProviderPickerModal from './lib/components/modals/ProviderPickerModal.svelte';
  import ImportSourceModal from './lib/components/modals/ImportSourceModal.svelte';
  import InventoryModal from './lib/components/modals/InventoryModal.svelte';
  import CommandPalette from './lib/components/common/CommandPalette.svelte';
  import LogsModal from './lib/components/modals/LogsModal.svelte';
  import ChatView from './lib/components/views/ChatView.svelte';
  import LoungeView from './lib/components/views/LoungeView.svelte';
  import HubView from './lib/components/views/HubView.svelte';
  import StageView from './lib/components/views/StageView.svelte';
  import ModelsView from './lib/components/views/ModelsView.svelte';
  import GatewayView from './lib/components/views/GatewayView.svelte';
  import CreatorView from './lib/components/views/CreatorView.svelte';
  import LorebooksView from './lib/components/views/LorebooksView.svelte';
  import SettingsView from './lib/components/views/SettingsView.svelte';
  import CallingOverlay from './lib/components/calling/CallingOverlay.svelte';
  import CompanionOverlay from './lib/components/companion/CompanionOverlay.svelte';
  import CompanionMenuOverlay from './lib/components/companion/CompanionMenuOverlay.svelte';
  let currentHash = $state(typeof window !== 'undefined' ? window.location.hash : '');
  const isTransparentOverlay = $derived(isOverlayWindow());
  let consentGiven = $state(false);
  let consentChecked = $state(false);
  const showWizard = $derived(
    !isTransparentOverlay &&
      consentChecked &&
      (wizardStore.forceOpen || !consentGiven || !settingsStore.uiState.wizardDone)
  );
  const mainBlocked = $derived(!isTransparentOverlay && consentChecked && showWizard);
  async function bootAfterConsent() {
    try {
      await settingsStore.init();
      syncDiscordRpcForTab(nav.activeTab);
    } catch {}
    try {
      chatStore.applyUiStateFromDisk();
    } catch {}
    try {
      await chatStore.initWebBridgeListener();
    } catch {}
    if (isMainWindow()) void updater.backgroundTick();
  }
  function onConsentAccepted() {
    consentGiven = true;
    void bootAfterConsent();
  }
  function handleWizardDone() {
    try {
      settingsStore.setUiState({ wizardDone: true });
    } catch {}
    wizardStore.forceOpen = false;
    wizardStore.setFooterAction(null);
    try {
      nav.setTab('hub');
    } catch {}
  }
  onMount(() => {
    const zoomEnabled = isMainWindow() && isTauri();
    const onZoomShortcut = (event: KeyboardEvent) => interfaceZoom.handleShortcut(event);
    if (zoomEnabled) {
      void interfaceZoom.apply();
      window.addEventListener('keydown', onZoomShortcut, true);
    }
    if (!isTransparentOverlay) {
      theme.applyTheme();
    }
    const blockContextMenu = (e: MouseEvent) => {
      const field = fieldFromEventTarget(e.target);
      if (field) {
        e.preventDefault();
        e.stopPropagation();
        openFieldMenu(e.clientX, e.clientY, field);
        return;
      }
      e.preventDefault();
    };
    window.addEventListener('contextmenu', blockContextMenu, true);
    void (async () => {
      try {
        const consent = await getConsentStatus();
        consentGiven = Boolean(consent?.accepted);
      } catch {
        consentGiven = true;
      } finally {
        consentChecked = true;
      }
      if (consentGiven) {
        await bootAfterConsent();
      }
      if (isMainWindow()) {
        try {
          const { listen } = await import('@tauri-apps/api/event');
          await listen<{ charName: string; chatId: string; message: ShardChatMessage }>('companion-message-saved', ({ payload }) => {
            const { charName, chatId, message } = payload;
            const shard = charactersStore.activeShard;
            if (!shard || shard.character_name !== charName || !message?.message_id) return;
            const chat = shard.chats?.[chatId];
            if (!chat) return;
            chat.chat_content ??= {};
            if (!chat.chat_content[message.message_id]) {
              chat.chat_content[message.message_id] = message;
              charactersStore.rebuildChatHistory(chat);
            }
            if (chatStore.activeChatId !== chatId) return;
            const variant = message.variants?.find(v => v.variant_id === message.current_variant_id) ?? message.variants?.[0];
            if (!variant?.text) return;
            chatStore.appendExternalMessage({
              charName, chatId, messageId: message.message_id, text: variant.text,
              authorName: message.author_name, isUser: message.is_user,
              timestamp: message.timestamp ?? undefined, emotion: message.emotion ?? undefined,
            });
          });
          await listen(SETTINGS_REQUEST_EVENT, (event) => {
            const req = event.payload as SettingsRequest;
            if (req?.kind === 'tool-state' && req.toolId) {
              settingsStore.setToolState(req.toolId, req.enabled !== false);
            }
          });
        } catch {}
      }
    })();
    currentHash = window.location.hash;
    const updateHash = () => {
      currentHash = window.location.hash;
    };
    window.addEventListener('hashchange', updateHash);
    return () => {
      if (zoomEnabled) window.removeEventListener('keydown', onZoomShortcut, true);
      window.removeEventListener('hashchange', updateHash);
      window.removeEventListener('contextmenu', blockContextMenu, true);
    };
  });
</script>
{#if currentHash.includes('calling')}
  <main class="w-screen h-screen overflow-hidden bg-transparent font-sans antialiased">
    <CallingOverlay />
    <ToastContainer />
  </main>
{:else if currentHash.includes('companion-menu')}
  <main class="w-screen h-screen overflow-hidden bg-transparent font-sans antialiased">
    <CompanionMenuOverlay />
  </main>
{:else if currentHash.includes('companion')}
  <main class="w-screen h-screen overflow-hidden bg-transparent font-sans antialiased">
    <CompanionOverlay />
    <ToastContainer />
  </main>
{:else}
<main class="w-screen h-screen flex flex-col overflow-hidden bg-[var(--bg-gradient)] text-[var(--text-primary)] font-sans antialiased relative isolate">
  {#if !mainBlocked}
  {#if theme.currentThemeId === 'noel' && theme.currentWindowTheme.surface.bg !== 'flat'}
    <div class="noel-fairy-lights" aria-hidden="true"></div>
  {/if}
  <StarfieldCanvas />
  <WeatherCanvas />
  <Titlebar />
  <div class="flex-1 flex min-h-0 overflow-hidden relative">
    <Sidebar />
    <section class="flex-1 h-full min-w-0 flex flex-col overflow-hidden relative">
      {#if nav.activeTab === 'chat'}
        <ChatView />
      {:else if nav.activeTab === 'lounge'}
        <LoungeView />
      {:else if nav.activeTab === 'hub'}
        <HubView />
      {:else if nav.activeTab === 'stage'}
        <StageView />
      {:else if nav.activeTab === 'models'}
        <ModelsView />
      {:else if nav.activeTab === 'gateway'}
        <GatewayView />
      {:else if nav.activeTab === 'create'}
        <CreatorView />
      {:else if nav.activeTab === 'lorebooks'}
        <LorebooksView />
      {:else if nav.activeTab === 'settings'}
        <SettingsView />
      {/if}
    </section>
  </div>
  <VoiceModal />
  <CallModeModal />
  <ExpressionsModal />
  <SoulMemoryModal />
  <ContextModal />
  <StageContextModal />
  <WallpaperModal />
  <LoungeWallpaperModal />
  <GatewayDetailModal />
  <AboutModal />
  <AuthorNotesModal />
  <SummaryModal />
  <CharacterDetailModal />
  <CharacterPickerModal />
  <PersonaPickerModal />
  <ProviderPickerModal />
  <ImportSourceModal />
  <InventoryModal />
  <LogsModal />
  <SowConfirmDialog />
  <SowInputDialog />
  <SowSelectDialog />
  <AutoImageWatcher />
  <CommandPalette />
  <ToastContainer />
  {/if}
  {#if showWizard}
    <WizardOverlay onLicenseAccepted={onConsentAccepted} onDone={handleWizardDone} />
  {/if}
</main>
{/if}
