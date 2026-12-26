import { version as appVersion } from '../../../package.json';
export interface TitlebarTranslations {
  title: string;
  version: string;
  tagline: string;
  updateAvailable: string;
  logs: string;
  theme: string;
  themePanelTitle: string;
  themePanelCurrent: string;
  themePanelSettings: string;
  language: string;
  minimize: string;
  maximize: string;
  restore: string;
  close: string;
  sidebar: {
    toggleSidebar: string;
  };
};
export const ruTitlebar: TitlebarTranslations = {
  title: 'SOUL OF WAIFU',
  version: `v${appVersion}`,
  tagline: 'Soul Solstice',
  updateAvailable: 'Доступно обновление',
  logs: 'Журнал',
  theme: 'Тема',
  themePanelTitle: 'Тема интерфейса',
  themePanelCurrent: 'Сейчас: {name}',
  themePanelSettings: 'Настройки темы',
  language: 'Язык',
  minimize: 'Свернуть',
  maximize: 'Развернуть',
  restore: 'Восстановить',
  close: 'Закрыть',
  sidebar: {
    toggleSidebar: 'Переключить сайдбар'
  }
};
export const enTitlebar: TitlebarTranslations = {
  title: 'SOUL OF WAIFU',
  version: `v${appVersion}`,
  tagline: 'Soul Solstice',
  updateAvailable: 'Update available',
  logs: 'Logs',
  theme: 'Theme',
  themePanelTitle: 'Interface theme',
  themePanelCurrent: 'Current: {name}',
  themePanelSettings: 'Theme settings',
  language: 'Language',
  minimize: 'Minimize',
  maximize: 'Maximize',
  restore: 'Restore',
  close: 'Close',
  sidebar: {
    toggleSidebar: 'Toggle sidebar'
  }
};
