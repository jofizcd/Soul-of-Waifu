export interface SidebarTranslations {
  hints: {
    hub: string;
    chat: string;
    lounge: string;
    stage: string;
    create: string;
    gateway: string;
    models: string;
    companion: string;
    settings: string;
  };
  engine: {
    title: string;
    ready: string;
    loading: string;
    loadingStage: string;
    error: string;
    offline: string;
    generating: string;
    imageGen: string;
    diary: string;
    noKey: string;
    via: string;
    tapToStart: string;
    openTooltip: string;
    statusAria: string;
    usageHint: string;
    genSpeedHint: string;
    tpsUnit: string;
  };
  social: {
    github: string;
    discord: string;
    reddit: string;
    about: string;
    aboutAria: string;
  };
};
export const ruSidebar: SidebarTranslations = {
  hints: {
    hub: 'Главная — Ваша коллекция персонажей и быстрый доступ к ним',
    chat: 'Чат — Текстовый одиночный чат с персонажем',
    lounge: 'Лаундж — Групповые посиделки нескольких персонажей',
    stage: 'Soul Stage — Место, где истории оживают и длятся бесконечно',
    create: 'Мастерская — Персоны, промпты, лорбуки и персонажи',
    gateway: 'Soul Hub — Поиск и загрузка контента от сообщества',
    models: 'Хаб Моделей — Центр управления локальными языковыми моделями',
    companion: 'Компаньон — персонаж на рабочем столе: сценарии, напоминания, голос',
    settings: 'Настройки — Изменение параметров программы под свои нужды'
  },
  engine: {
    title: 'Локальный движок',
    ready: 'МОДЕЛЬ ГОТОВА',
    loading: 'ЗАГРУЗКА...',
    loadingStage: 'ЗАГРУЗКА: {stage}',
    error: 'ОШИБКА',
    offline: 'МОДЕЛЬ ОФЛАЙН',
    generating: 'ГЕНЕРАЦИЯ…',
    imageGen: 'ИЗОБРАЖЕНИЕ…',
    diary: 'ДНЕВНИК…',
    noKey: 'НЕТ КЛЮЧА',
    via: 'via {p}',
    tapToStart: 'Нажмите для запуска',
    openTooltip: 'Статус локального ИИ-движка llama.cpp — клик для перехода',
    statusAria: 'Статус локального движка',
    usageHint: 'Последний запрос. Токены от API, скорость по времени получения ответа',
    genSpeedHint: 'Скорость генерации токенов в реальном времени (приблизительно)',
    tpsUnit: 'ток/с'
  },
  social: {
    github: 'GitHub — Исходный код проекта',
    discord: 'Discord — Сообщество Soul of Waifu',
    reddit: 'Reddit — r/SoulOfWaifuAI, новости и обсуждения',
    about: 'О программе Soul of Waifu',
    aboutAria: 'О программе'
  }
};
export const enSidebar: SidebarTranslations = {
  hints: {
    hub: 'Main Hub — Your character collection and quick access',
    chat: 'Chat — Text single chat with a character',
    lounge: 'Lounge — Group hangout with several characters',
    stage: 'Soul Stage — A place where stories come to life and last forever',
    create: 'Workshop — Personas, Prompts, Lorebooks & Characters',
    gateway: 'Soul Hub — Search and download content from the community',
    models: 'Models Hub — Local LLM management',
    companion: 'Companion — desktop character: scenarios, reminders, voice',
    settings: 'Settings — Change program parameters to suit your needs'
  },
  engine: {
    title: 'Local Engine',
    ready: 'MODEL READY',
    loading: 'LOADING...',
    loadingStage: 'LOADING: {stage}',
    error: 'ERROR',
    offline: 'MODEL OFFLINE',
    generating: 'GENERATING…',
    imageGen: 'GENERATING IMAGE…',
    diary: 'WRITING DIARY…',
    noKey: 'NO API KEY',
    via: 'via {p}',
    tapToStart: 'Click to launch',
    openTooltip: 'Local llama.cpp engine status — click to open',
    statusAria: 'Local engine status',
    usageHint: 'Last request. API token counts, speed measured on the client',
    genSpeedHint: 'Real-time token generation speed (approximate)',
    tpsUnit: 'tok/s'
  },
  social: {
    github: 'GitHub — Project source code',
    discord: 'Discord — Soul of Waifu community',
    reddit: 'Reddit — r/SoulOfWaifuAI, news and discussion',
    about: 'About Soul of Waifu',
    aboutAria: 'About'
  }
};
