import type { NavTranslations } from './nav';
import type { TitlebarTranslations } from './titlebar';
import type { ChatTranslations } from './chat';
import type { ChatViewTranslations } from './chatview';
import type { ChatWidgetsTranslations } from './chatwidgets';
import type { HubTranslations } from './hub';
import type { SettingsTranslations } from './settings';
import type { SidebarTranslations } from './sidebar';
import type { StageTranslations } from './stage';
import type { GatewayTranslations } from './gateway';
import type { CommonTranslations } from './common';
import type { EmotionTranslations } from './emotions';
import type { CallingTranslations } from './calling';
import type { CompanionTranslations } from './companion';
import type { CreatorTranslations } from './creator';
import type { EditorCharacterTranslations } from './editor_character';
import type { EditorDiscordTranslations } from './editor_discord';
import type { EditorImagegenTranslations } from './editor_imagegen';
import type { EditorLorebooksTranslations } from './editor_lorebooks';
import type { EditorPersonasTranslations } from './editor_personas';
import type { EditorPromptsTranslations } from './editor_prompts';
import type { ModalAboutTranslations } from './modal_about';
import type { ModalAuthorNotesTranslations } from './modal_author_notes';
import type { ModalBenchmarkTranslations } from './modal_benchmark';
import type { ModalCharacterDetailTranslations } from './modal_character_detail';
import type { ModalCallModeTranslations } from './modal_call_mode';
import type { ModalContextTranslations } from './modal_context';
import type { ModalExpressionsTranslations } from './modal_expressions';
import type { ModalGatewayDetailTranslations } from './modal_gateway_detail';
import type { ModalImportSourceTranslations } from './modal_import_source';
import type { ModalLogsTranslations } from './modal_logs';
import type { ModalProviderPickerTranslations } from './modal_provider_picker';
import type { ModalSoulMemoryTranslations } from './modal_soul_memory';
import type { ModalSummaryTranslations } from './modal_summary';
import type { ModalVoiceTranslations } from './modal_voice';
import type { ModalWallpaperTranslations } from './modal_wallpaper';
import type { ModelsTranslations } from './models';
import type { SettingsApiTranslations } from './settings_api';
import type { SettingsAppearanceTranslations } from './settings_appearance';
import type { SettingsBackupTranslations } from './settings_backup';
import { ruNeuralRig, enNeuralRig } from './neural-rig';
import { ruVoiceTools, enVoiceTools } from './voice_tools';
import type { SettingsLlmTranslations } from './settings_llm';
import type { SettingsModulesTranslations } from './settings_modules';
import type { SettingsSystemTranslations } from './settings_system';
import type { SettingsToolsTranslations } from './settings_tools';
import type { VisualizationTranslations } from './visualization';
import type { WizardTranslations } from './wizard';
import type { LoungeTranslations } from './lounge';
import type { CommandPaletteTranslations } from './command_palette';
import { ruNav, enNav } from './nav';
import { ruTitlebar, enTitlebar } from './titlebar';
import { ruChat, enChat } from './chat';
import { ruChatview, enChatview } from './chatview';
import { ruChatwidgets, enChatwidgets } from './chatwidgets';
import { ruHub, enHub } from './hub';
import { ruSettings, enSettings } from './settings';
import { ruSidebar, enSidebar } from './sidebar';
import { ruStage, enStage } from './stage';
import { ruGateway, enGateway } from './gateway';
import { ruCommon, enCommon } from './common';
import { ruEmotions, enEmotions } from './emotions';
import { ruCalling, enCalling } from './calling';
import { ruCompanion, enCompanion } from './companion';
import { ruCreator, enCreator } from './creator';
import { ruEditorCharacter, enEditorCharacter } from './editor_character';
import { ruEditorDiscord, enEditorDiscord } from './editor_discord';
import { ruEditorImagegen, enEditorImagegen } from './editor_imagegen';
import { ruEditorLorebooks, enEditorLorebooks } from './editor_lorebooks';
import { ruEditorPersonas, enEditorPersonas } from './editor_personas';
import { ruEditorPrompts, enEditorPrompts } from './editor_prompts';
import { ruModalAbout, enModalAbout } from './modal_about';
import { ruModalAuthorNotes, enModalAuthorNotes } from './modal_author_notes';
import { ruModalBenchmark, enModalBenchmark } from './modal_benchmark';
import { ruModalCharacterDetail, enModalCharacterDetail } from './modal_character_detail';
import { ruModalCallMode, enModalCallMode } from './modal_call_mode';
import { ruModalContext, enModalContext } from './modal_context';
import { ruModalExpressions, enModalExpressions } from './modal_expressions';
import { ruModalGatewayDetail, enModalGatewayDetail } from './modal_gateway_detail';
import { ruModalImportSource, enModalImportSource } from './modal_import_source';
import { ruModalLogs, enModalLogs } from './modal_logs';
import { ruModalProviderPicker, enModalProviderPicker } from './modal_provider_picker';
import { ruModalSoulMemory, enModalSoulMemory } from './modal_soul_memory';
import { ruModalSummary, enModalSummary } from './modal_summary';
import { ruModalVoice, enModalVoice } from './modal_voice';
import { ruModalWallpaper, enModalWallpaper } from './modal_wallpaper';
import { ruModels, enModels } from './models';
import { ruSettingsApi, enSettingsApi } from './settings_api';
import { ruSettingsAppearance, enSettingsAppearance } from './settings_appearance';
import { ruSettingsBackup, enSettingsBackup } from './settings_backup';
import { ruSettingsLlm, enSettingsLlm } from './settings_llm';
import { ruSettingsModules, enSettingsModules } from './settings_modules';
import { ruSettingsSystem, enSettingsSystem } from './settings_system';
import { ruSettingsTools, enSettingsTools } from './settings_tools';
import { ruVisualization, enVisualization } from './visualization';
import { ruWizard, enWizard } from './wizard';
import { ruLounge, enLounge } from './lounge';
import { ruCommandPalette, enCommandPalette } from './command_palette';
export type Language = 'ru' | 'en';
export interface Translations {
  nav: NavTranslations;
  titlebar: TitlebarTranslations;
  chat: ChatTranslations;
  chatview: ChatViewTranslations;
  chatwidgets: ChatWidgetsTranslations;
  hub: HubTranslations;
  settings: SettingsTranslations;
  sidebar: SidebarTranslations;
  stage: StageTranslations;
  gateway: GatewayTranslations;
  common: CommonTranslations;
  emotions: EmotionTranslations;
  calling: CallingTranslations;
  companion: CompanionTranslations;
  creator: CreatorTranslations;
  editorCharacter: EditorCharacterTranslations;
  editorDiscord: EditorDiscordTranslations;
  editorImagegen: EditorImagegenTranslations;
  editorLorebooks: EditorLorebooksTranslations;
  editorPersonas: EditorPersonasTranslations;
  editorPrompts: EditorPromptsTranslations;
  modalAbout: ModalAboutTranslations;
  modalAuthorNotes: ModalAuthorNotesTranslations;
  modalBenchmark: ModalBenchmarkTranslations;
  modalCharacterDetail: ModalCharacterDetailTranslations;
  modalCallMode: ModalCallModeTranslations;
  modalContext: ModalContextTranslations;
  modalExpressions: ModalExpressionsTranslations;
  modalGatewayDetail: ModalGatewayDetailTranslations;
  modalImportSource: ModalImportSourceTranslations;
  modalLogs: ModalLogsTranslations;
  modalProviderPicker: ModalProviderPickerTranslations;
  modalSoulMemory: ModalSoulMemoryTranslations;
  modalSummary: ModalSummaryTranslations;
  modalVoice: ModalVoiceTranslations;
  modalWallpaper: ModalWallpaperTranslations;
  models: ModelsTranslations;
  settingsApi: SettingsApiTranslations;
  settingsAppearance: SettingsAppearanceTranslations;
  settingsBackup: SettingsBackupTranslations;
  neuralRig: typeof enNeuralRig;
  voiceTools: typeof enVoiceTools;
  settingsLlm: SettingsLlmTranslations;
  settingsModules: SettingsModulesTranslations;
  settingsSystem: SettingsSystemTranslations;
  settingsTools: SettingsToolsTranslations;
  visualization: VisualizationTranslations;
  wizard: WizardTranslations;
  lounge: LoungeTranslations;
  commandPalette: CommandPaletteTranslations;
}const ruTranslations: Translations = {
  nav: ruNav,
  titlebar: ruTitlebar,
  chat: ruChat,
  chatview: ruChatview,
  chatwidgets: ruChatwidgets,
  hub: ruHub,
  settings: ruSettings,
  sidebar: ruSidebar,
  stage: ruStage,
  gateway: ruGateway,
  common: ruCommon,
  emotions: ruEmotions,
  calling: ruCalling,
  companion: ruCompanion,
  creator: ruCreator,
  editorCharacter: ruEditorCharacter,
  editorDiscord: ruEditorDiscord,
  editorImagegen: ruEditorImagegen,
  editorLorebooks: ruEditorLorebooks,
  editorPersonas: ruEditorPersonas,
  editorPrompts: ruEditorPrompts,
  modalAbout: ruModalAbout,
  modalAuthorNotes: ruModalAuthorNotes,
  modalBenchmark: ruModalBenchmark,
  modalCharacterDetail: ruModalCharacterDetail,
  modalCallMode: ruModalCallMode,
  modalContext: ruModalContext,
  modalExpressions: ruModalExpressions,
  modalGatewayDetail: ruModalGatewayDetail,
  modalImportSource: ruModalImportSource,
  modalLogs: ruModalLogs,
  modalProviderPicker: ruModalProviderPicker,
  modalSoulMemory: ruModalSoulMemory,
  modalSummary: ruModalSummary,
  modalVoice: ruModalVoice,
  modalWallpaper: ruModalWallpaper,
  models: ruModels,
  settingsApi: ruSettingsApi,
  settingsAppearance: ruSettingsAppearance,
  settingsBackup: ruSettingsBackup,
  neuralRig: ruNeuralRig,
  voiceTools: ruVoiceTools,
  settingsLlm: ruSettingsLlm,
  settingsModules: ruSettingsModules,
  settingsSystem: ruSettingsSystem,
  settingsTools: ruSettingsTools,
  visualization: ruVisualization,
  wizard: ruWizard,
  lounge: ruLounge,
  commandPalette: ruCommandPalette,
};
const enTranslations: Translations = {
  nav: enNav,
  titlebar: enTitlebar,
  chat: enChat,
  chatview: enChatview,
  chatwidgets: enChatwidgets,
  hub: enHub,
  settings: enSettings,
  sidebar: enSidebar,
  stage: enStage,
  gateway: enGateway,
  common: enCommon,
  emotions: enEmotions,
  calling: enCalling,
  companion: enCompanion,
  creator: enCreator,
  editorCharacter: enEditorCharacter,
  editorDiscord: enEditorDiscord,
  editorImagegen: enEditorImagegen,
  editorLorebooks: enEditorLorebooks,
  editorPersonas: enEditorPersonas,
  editorPrompts: enEditorPrompts,
  modalAbout: enModalAbout,
  modalAuthorNotes: enModalAuthorNotes,
  modalBenchmark: enModalBenchmark,
  modalCharacterDetail: enModalCharacterDetail,
  modalCallMode: enModalCallMode,
  modalContext: enModalContext,
  modalExpressions: enModalExpressions,
  modalGatewayDetail: enModalGatewayDetail,
  modalImportSource: enModalImportSource,
  modalLogs: enModalLogs,
  modalProviderPicker: enModalProviderPicker,
  modalSoulMemory: enModalSoulMemory,
  modalSummary: enModalSummary,
  modalVoice: enModalVoice,
  modalWallpaper: enModalWallpaper,
  models: enModels,
  settingsApi: enSettingsApi,
  settingsAppearance: enSettingsAppearance,
  settingsBackup: enSettingsBackup,
  neuralRig: enNeuralRig,
  voiceTools: enVoiceTools,
  settingsLlm: enSettingsLlm,
  settingsModules: enSettingsModules,
  settingsSystem: enSettingsSystem,
  settingsTools: enSettingsTools,
  visualization: enVisualization,
  wizard: enWizard,
  lounge: enLounge,
  commandPalette: enCommandPalette,
};
class I18nManager {
  currentLanguage = $state<Language>(
    (typeof localStorage !== 'undefined' && localStorage.getItem('sow_lang') as Language) || 'en'
  );
  t = $derived<Translations>(this.currentLanguage === 'ru' ? ruTranslations : enTranslations);
  setLanguage(lang: Language) {
    this.currentLanguage = lang;
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('sow_lang', lang);
    }
  }
  pick<R, E>(ru: R, en: E): R | E {
    return (this.currentLanguage === 'ru' ? ru : en) as R | E;
  }
  get localeTag(): 'ru-RU' | 'en-US' {
    return this.currentLanguage === 'ru' ? 'ru-RU' : 'en-US';
  }
  get localeCode(): 'ru' | 'en' {
    return this.currentLanguage === 'ru' ? 'ru' : 'en';
  }
  toggle() {
    this.setLanguage(this.currentLanguage === 'ru' ? 'en' : 'ru');
  }
}
export const i18n = new I18nManager();
