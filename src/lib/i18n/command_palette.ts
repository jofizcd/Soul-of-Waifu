export interface CommandPaletteTranslations {
  title: string;
  subtitle: string;
  placeholder: string;
  noResults: string;
  noResultsHint: string;
  quickTitle: string;
  recentTitle: string;
  pinnedTitle: string;
  pin: string;
  unpin: string;
  resultsTitle: string;
  openHint: string;
  navigateHint: string;
  closeHint: string;
  openAria: string;
  groups: {
    nav: string;
    workshop: string;
    sowlive: string;
    settings: string;
  };
}

export const ruCommandPalette: CommandPaletteTranslations = {
  title: 'Поиск по программе',
  subtitle: 'Разделы, настройки и инструменты — начните вводить название',
  placeholder: 'Название раздела или настройки',
  noResults: 'Ничего не нашлось',
  noResultsHint: 'Попробуйте другое слово или проверьте раскладку — поиск понимает и латиницу, и кириллицу.',
  quickTitle: 'Быстрый переход',
  recentTitle: 'Недавно посещённые',
  pinnedTitle: 'Закреплённые',
  pin: 'Закрепить',
  unpin: 'Открепить',
  resultsTitle: 'Найдено',
  openHint: 'открыть',
  navigateHint: 'выбор',
  closeHint: 'закрыть',
  openAria: 'Поиск по программе',
  groups: {
    nav: 'Разделы',
    workshop: 'Мастерская',
    sowlive: 'SoW Live',
    settings: 'Настройки',
  },
};

export const enCommandPalette: CommandPaletteTranslations = {
  title: 'Search the app',
  subtitle: 'Sections, settings and tools — start typing a name',
  placeholder: 'Section or setting name',
  noResults: 'Nothing found',
  noResultsHint: 'Try another word or check the keyboard layout — search understands both Latin and Cyrillic.',
  quickTitle: 'Jump to',
  recentTitle: 'Recently visited',
  pinnedTitle: 'Pinned',
  pin: 'Pin',
  unpin: 'Unpin',
  resultsTitle: 'Results',
  openHint: 'open',
  navigateHint: 'select',
  closeHint: 'close',
  openAria: 'Search across the app',
  groups: {
    nav: 'Sections',
    workshop: 'Workshop',
    sowlive: 'SoW Live',
    settings: 'Settings',
  },
};
