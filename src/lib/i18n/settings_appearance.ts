export interface SettingsAppearanceTranslations {
  interfaceZoom: {
    label: string;
    hint: string;
    reset: string;
    error: string;
  };
  hero: {
    title: string;
    description: string;
    metricRadius: string;
    metricOpacity: string;
    metricFont: string;
  };
  tabs: {
    windows: string;
    chat: string;
    ui: string;
  };
  actions: {
    reset: string;
    resetTooltip: string;
    save: string;
    saveTooltip: string;
  };
  preview: {
    title: string;
    description: string;
    charBody: string;
    charAction: string;
    charQuote: string;
    userBody: string;
    userQuote: string;
    youLabel: string;
  };
  windows: {
    title: string;
    categories: {
      all: string;
      neutral: string;
      cool: string;
      purple: string;
      nature: string;
      special: string;
    };
  };
  chat: {
    presetsTitle: string;
    presetsCount: string;
    bubblesTitle: string;
    charBubble: string;
    userBubble: string;
    typographyTitle: string;
    mainTextLabel: string;
    mainTextTooltip: string;
    quotesLabel: string;
    quotesTooltip: string;
    cursiveLabel: string;
    cursiveTooltip: string;
    geometryTitle: string;
    radiusLabel: string;
    radiusTooltip: string;
    opacityLabel: string;
    opacityTooltip: string;
    maxWidthLabel: string;
    maxWidthTooltip: string;
    fontSizeLabel: string;
    fontSizeTooltip: string;
  };
  ui: {
    title: string;
    accentLabel: string;
    hoverLabel: string;
    textLabel: string;
    surfaceTitle: string;
    surfaceHint: string;
    blur: string;
    glass: string;
    radius: string;
    shadow: string;
    glow: string;
    border: string;
    font: string;
    background: string;
    reset: string;
  };
  toasts: {
    presetApplied: string;
    presetTitle: string;
    themeApplied: string;
    themeTitle: string;
    resetMessage: string;
    resetTitle: string;
    savedMessage: string;
    savedTitle: string;
  };
};
export const ruSettingsAppearance: SettingsAppearanceTranslations = {
  interfaceZoom: {
    label: 'Масштаб интерфейса',
    hint: 'Масштаб главного окна. Ctrl или ⌘ с + и − меняют масштаб, с 0 возвращают 100%.',
    reset: 'Вернуть 100%',
    error: 'Не удалось изменить масштаб окна.',
  },
  hero: {
    title: 'Внешний вид',
    description: 'Оформление окон, бабблов сообщений, палитры текста и акцентов',
    metricRadius: 'Скругление',
    metricOpacity: 'Непрозрачность',
    metricFont: 'Шрифт'
  },
  tabs: {
    windows: 'Оконные темы',
    chat: 'Стиль чата',
    ui: 'Акценты меню'
  },
  actions: {
    reset: 'Сбросить',
    resetTooltip: 'Сбросить параметры чата к значениям по умолчанию',
    save: 'Сохранить',
    saveTooltip: 'Сохранить текущие настройки внешнего вида'
  },
  preview: {
    title: 'Примеры сообщений',
    description: 'Живой интерактивный предпросмотр пузырей диалога с учетом выбранных цветов, шрифта, прозрачности, скруглений, цитат и курсива.',
    charBody: 'Она устраивается поудобнее и смотрит на вас с лёгкой улыбкой.',
    charAction: '*Задумчиво смотрит в окно, затем с теплотой улыбается собеседнику*',
    charQuote: '«Рада тебя видеть! Как твои дела сегодня? Все системы настроены и работают гармонично.»',
    userBody: 'Настраиваю внешний вид интерфейса и проверяю, как выглядят разные части текста.',
    userQuote: '«Теперь на любом экране всё выглядит аккуратно и красиво!»',
    youLabel: 'Вы'
  },
  windows: {
    title: 'Коллекция оформлений ({n} тем)',
    categories: {
      all: 'Все',
      neutral: 'Тёмные',
      cool: 'Холодные',
      purple: 'Пурпур',
      nature: 'Природа',
      special: 'Особые'
    }
  },
  chat: {
    presetsTitle: 'Готовые палитры чата',
    presetsCount: '{n} стилей',
    bubblesTitle: 'Цвета бабблов сообщений',
    charBubble: 'Баббл персонажа',
    userBubble: 'Баббл пользователя',
    typographyTitle: 'Палитра текста сообщений',
    mainTextLabel: 'Основной текст сообщений:',
    mainTextTooltip: 'Цвет основного текста реплик персонажа и пользователя.',
    quotesLabel: 'Цитаты и прямая речь (« »):',
    quotesTooltip: 'Цвет выделения текста прямой речи и цитат в кавычках (« »).',
    cursiveLabel: 'Курсив и действия (* *):',
    cursiveTooltip: 'Цвет выделения описательных действий, мыслей и ремарок в звездочках (* *).',
    geometryTitle: 'Геометрия и пропорции чата',
    radiusLabel: 'Скругление углов:',
    radiusTooltip: 'Радиус скругления краев пузырей диалоговых сообщений (0-24px).',
    opacityLabel: 'Непрозрачность бабблов:',
    opacityTooltip: 'Степень непрозрачности фона пузырей диалога (10-100%).',
    maxWidthLabel: 'Макс. ширина сообщений:',
    maxWidthTooltip: 'Максимальная допустимая ширина текстовых блоков реплик чата (300-840px).',
    fontSizeLabel: 'Размер шрифта:',
    fontSizeTooltip: 'Базовый кегль шрифта текста в диалоговом окне (11-22px).'
  },
  ui: {
    title: 'Тонкая настройка интерфейса (Сайдбар и кнопки)',
    accentLabel: 'Акцентный цвет активного пункта меню',
    hoverLabel: 'Фон подсветки кнопок сайдбара (Hover)',
    textLabel: 'Цвет текста навигации',
    surfaceTitle: 'Поверхность интерфейса',
    surfaceHint: 'Стекло, радиусы и типографика применяются ко всем окнам сразу.',
    blur: 'Размытие стекла',
    glass: 'Плотность стекла',
    radius: 'Радиус элементов',
    shadow: 'Тень',
    glow: 'Свечение акцента',
    border: 'Толщина границ',
    font: 'Шрифт интерфейса',
    background: 'Фоновый паттерн',
    reset: 'Сбросить поверхность'
  },
  toasts: {
    presetApplied: 'Стиль чата «{name}» применен',
    presetTitle: 'Внешний вид',
    themeApplied: 'Оконная тема «{name}» активна',
    themeTitle: 'Тема',
    resetMessage: 'Параметры чата сброшены к стандартным',
    resetTitle: 'Сброс',
    savedMessage: 'Настройки внешнего вида успешно сохранены',
    savedTitle: 'Сохранено'
  }
};
export const enSettingsAppearance: SettingsAppearanceTranslations = {
  interfaceZoom: {
    label: 'Interface zoom',
    hint: 'Zoom for the main window. Use Ctrl or ⌘ with + or − to adjust, or with 0 to reset to 100%.',
    reset: 'Reset to 100%',
    error: 'Could not change the window zoom.',
  },
  hero: {
    title: 'Interface Appearance',
    description: 'Window frames, chat dialogue typography and interface coloring',
    metricRadius: 'Radius',
    metricOpacity: 'Opacity',
    metricFont: 'Font'
  },
  tabs: {
    windows: 'Window Themes',
    chat: 'Chat & Bubbles',
    ui: 'UI Accents'
  },
  actions: {
    reset: 'Reset',
    resetTooltip: 'Reset chat settings to defaults',
    save: 'Save',
    saveTooltip: 'Save current appearance settings'
  },
  preview: {
    title: 'Live Message Examples',
    description: 'Live interactive preview of dialogue bubbles with active colors, font size, opacity, radius, quotes and italics.',
    charBody: 'She settles in and looks at you with a faint smile.',
    charAction: '*Glances outside thoughtfully, then warmly smiles at you*',
    charQuote: '“Glad to see you! How is your day going? All systems are running smoothly.”',
    userBody: 'Adjusting the interface appearance and checking how each part of the text looks.',
    userQuote: '“Everything looks neat and gorgeous on every display now!”',
    youLabel: 'You'
  },
  windows: {
    title: 'Theme Collection ({n} themes)',
    categories: {
      all: 'All',
      neutral: 'Dark',
      cool: 'Cool',
      purple: 'Purple',
      nature: 'Nature',
      special: 'Special'
    }
  },
  chat: {
    presetsTitle: 'Curated Chat Styles',
    presetsCount: '{n} styles',
    bubblesTitle: 'Message Bubble Colors',
    charBubble: 'Character Bubble',
    userBubble: 'User Bubble',
    typographyTitle: 'Text Typography Palette',
    mainTextLabel: 'Main Message Text:',
    mainTextTooltip: 'Color of normal message text for character and user.',
    quotesLabel: 'Quotes & Spoken Speech:',
    quotesTooltip: 'Color highlighting spoken speech and quoted lines (« »).',
    cursiveLabel: 'Cursive & Actions (* *):',
    cursiveTooltip: 'Color highlighting actions, thoughts and narrative italics in asterisks (* *).',
    geometryTitle: 'Chat Geometry & Dimensions',
    radiusLabel: 'Corner Radius:',
    radiusTooltip: 'Corner rounding radius for message bubbles (0-24px).',
    opacityLabel: 'Bubble Opacity:',
    opacityTooltip: 'Opacity percentage of message bubble backgrounds (10-100%).',
    maxWidthLabel: 'Max Width:',
    maxWidthTooltip: 'Maximum allowed width for dialogue message blocks (300-840px).',
    fontSizeLabel: 'Font Size:',
    fontSizeTooltip: 'Base text font size in dialogue messages (11-22px).'
  },
  ui: {
    title: 'Sidebar & Navigation Accents',
    accentLabel: 'Active menu item accent',
    hoverLabel: 'Sidebar button hover background',
    textLabel: 'Sidebar text color',
    surfaceTitle: 'Interface surface',
    surfaceHint: 'Glass, radii and typography apply to every window at once.',
    blur: 'Glass blur',
    glass: 'Glass density',
    radius: 'Element radius',
    shadow: 'Shadow',
    glow: 'Accent glow',
    border: 'Border width',
    font: 'UI font',
    background: 'Background pattern',
    reset: 'Reset surface'
  },
  toasts: {
    presetApplied: 'Chat style «{name}» applied',
    presetTitle: 'Appearance',
    themeApplied: 'Window theme «{name}» active',
    themeTitle: 'Theme',
    resetMessage: 'Chat settings reset to defaults',
    resetTitle: 'Reset',
    savedMessage: 'Appearance settings saved successfully',
    savedTitle: 'Saved'
  }
};
