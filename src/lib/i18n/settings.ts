import type { SettingsSystemTranslations } from './settings_system';
import type { SettingsAppearanceTranslations } from './settings_appearance';
import type { SettingsApiTranslations } from './settings_api';
import type { SettingsLlmTranslations } from './settings_llm';
import type { SettingsToolsTranslations } from './settings_tools';
import type { SettingsModulesTranslations } from './settings_modules';
import type { SettingsBackupTranslations } from './settings_backup';
import type { SettingsSupportTranslations } from './settings_support';
import type { SettingsSectionsTranslations } from './settings_sections';
import { ruSettingsSupport, enSettingsSupport } from './settings_support';
import { ruSettingsSections, enSettingsSections } from './settings_sections';
import { ruSettingsSystem, enSettingsSystem } from './settings_system';
import { ruSettingsAppearance, enSettingsAppearance } from './settings_appearance';
import { ruSettingsApi, enSettingsApi } from './settings_api';
import { ruSettingsLlm, enSettingsLlm } from './settings_llm';
import { ruSettingsTools, enSettingsTools } from './settings_tools';
import { ruSettingsModules, enSettingsModules } from './settings_modules';
import { ruSettingsBackup, enSettingsBackup } from './settings_backup';
export interface SettingsTranslations {
  title: string;
  subtitle: string;
  systemUi: string;
  theme: string;
  language: string;
  audioDevices: string;
  apiProviders: string;
  localLlm: string;
  toolCalling: string;
  sowModules: string;
  appearanceTitle: string;
  backupTitle: string;
  supportTitle: string;
  rail: {
    system: string;
    api: string;
    llm: string;
    tools: string;
    modules: string;
    appearance: string;
    backup: string;
    support: string;
  };
  languageControl: {
    title: string;
    description: string;
    label: string;
    english: string;
    russian: string;
    hint: string;
  };
  sections: SettingsSectionsTranslations;
  system: SettingsSystemTranslations;
  appearance: SettingsAppearanceTranslations;
  api: SettingsApiTranslations;
  llm: SettingsLlmTranslations;
  tools: SettingsToolsTranslations;
  modules: SettingsModulesTranslations;
  backup: SettingsBackupTranslations;
  support: SettingsSupportTranslations;
};
export const ruSettings: SettingsTranslations = {
  title: 'Настройки программы',
  subtitle: 'Место, где программа настраивается под вас',
  systemUi: 'Система и аудио',
  theme: 'Оформление и темы',
  language: 'Язык интерфейса',
  audioDevices: 'Аудиоустройства',
  apiProviders: 'API и провайдеры',
  localLlm: 'Настройки LLM',
  toolCalling: 'Инструменты и MCP',
  sowModules: 'Модули SoW',
  appearanceTitle: 'Внешний вид',
  backupTitle: 'Бэкап и перенос',
  supportTitle: 'Обновления и поддержка',
  rail: {
    system: 'Базовые настройки системы',
    api: 'Назначение API ключей',
    llm: 'Сэмплинг и конфигурация',
    tools: 'MCP и вызовы инструментов',
    modules: 'Управление модулями SoW',
    appearance: 'Темы интерфейса и чата',
    backup: 'Перенос данных',
    support: 'Обновления и отчёты'
  },
  languageControl: {
    title: 'Язык интерфейса',
    description: 'Основной язык программы: меню, кнопки, подсказки и уведомления. Применяется мгновенно.',
    label: 'Язык интерфейса',
    english: 'Английский',
    russian: 'Русский',
    hint: 'Смена языка интерфейса программы.'
  },
  sections: ruSettingsSections,
  system: ruSettingsSystem,
  appearance: ruSettingsAppearance,
  api: ruSettingsApi,
  llm: ruSettingsLlm,
  tools: ruSettingsTools,
  modules: ruSettingsModules,
  backup: ruSettingsBackup,
  support: ruSettingsSupport
};
export const enSettings: SettingsTranslations = {
  title: 'Application Settings',
  subtitle: 'A place where the app adapts to you',
  systemUi: 'System & Audio',
  theme: 'UI & Themes',
  language: 'Interface Language',
  audioDevices: 'Audio Devices (I/O)',
  apiProviders: 'API & Providers',
  localLlm: 'LLM Settings',
  toolCalling: 'Tool Calling & MCP',
  sowModules: 'SoW Modules',
  appearanceTitle: 'Interface Appearance',
  backupTitle: 'Backup & Migration',
  supportTitle: 'Updates & Support',
  rail: {
    system: 'Basic system settings',
    api: 'API key assignment',
    llm: 'Sampling and configuration',
    tools: 'MCP and tool calls',
    modules: 'SoW modules management',
    appearance: 'Interface and chat themes',
    backup: 'Data transfer',
    support: 'Updates and problem reports'
  },
  languageControl: {
    title: 'Interface language',
    description: 'Primary app language: menus, buttons, hints and notifications. Applies instantly.',
    label: 'Interface language',
    english: 'English',
    russian: 'Русский (Russian)',
    hint: 'Changing the program interface language.'
  },
  sections: enSettingsSections,
  system: enSettingsSystem,
  appearance: enSettingsAppearance,
  api: enSettingsApi,
  llm: enSettingsLlm,
  tools: enSettingsTools,
  modules: enSettingsModules,
  backup: enSettingsBackup,
  support: enSettingsSupport
};
