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
  quickMenu: {
    title: string;
    subtitle: string;
    running: string;
    starting: string;
    stopped: string;
    error: string;
    noModel: string;
    stop: string;
    switchModel: string;
    start: string;
    startingAction: string;
    restart: string;
    restartRequired: string;
    defaultBadge: string;
    searchPh: string;
    modelsInFolder: string;
    noModels: string;
    openHub: string;
    openSettings: string;
    engineMissing: string;
    engineMissingHint: string;
    refresh: string;
    startingToast: string;
    portLabel: string;
    contextLabel: string;
    layersLabel: string;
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
    tapToStart: 'Нажмите, чтобы выбрать модель',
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
  },
  quickMenu: {
    title: 'Локальные модели',
    subtitle: 'Быстрый запуск и выгрузка',
    running: 'Запущена',
    starting: 'Запускается…',
    stopped: 'Остановлена',
    error: 'Ошибка запуска',
    noModel: 'Сейчас ни одна локальная модель не запущена',
    stop: 'Остановить',
    switchModel: 'Переключить',
    start: 'Запустить',
    startingAction: 'Запуск…',
    restart: 'Перезапустить',
    restartRequired: 'Настройки запуска изменились — требуется перезапуск',
    defaultBadge: 'По умолчанию',
    searchPh: 'Поиск по файлу или кванту…',
    modelsInFolder: 'Модели в папке · {n}',
    noModels: 'В папке моделей пока нет GGUF-файлов',
    openHub: 'Хаб моделей',
    openSettings: 'Настройки LLM',
    engineMissing: 'Движок llama.cpp «{key}» не установлен',
    engineMissingHint: 'Установите его в настройках LLM, чтобы запускать локальные модели.',
    refresh: 'Обновить список и статус',
    startingToast: 'Запуск модели «{name}»…',
    portLabel: 'Порт {port}',
    contextLabel: 'Контекст {n}',
    layersLabel: 'Слои {off}/{total}'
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
    tapToStart: 'Click to choose a model',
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
  },
  quickMenu: {
    title: 'Local models',
    subtitle: 'Quick load and unload',
    running: 'Running',
    starting: 'Starting…',
    stopped: 'Stopped',
    error: 'Launch error',
    noModel: 'No local model is running right now',
    stop: 'Stop',
    switchModel: 'Switch',
    start: 'Load',
    startingAction: 'Starting…',
    restart: 'Restart',
    restartRequired: 'Launch settings changed — restart required',
    defaultBadge: 'Default',
    searchPh: 'Search by file or quant…',
    modelsInFolder: 'Models in folder · {n}',
    noModels: 'No GGUF files in the models folder yet',
    openHub: 'Models Hub',
    openSettings: 'LLM settings',
    engineMissing: 'llama.cpp engine "{key}" is not installed',
    engineMissingHint: 'Install it in LLM settings to launch local models.',
    refresh: 'Refresh list and status',
    startingToast: 'Starting model "{name}"…',
    portLabel: 'Port {port}',
    contextLabel: 'Context {n}',
    layersLabel: 'Layers {off}/{total}'
  }
};
