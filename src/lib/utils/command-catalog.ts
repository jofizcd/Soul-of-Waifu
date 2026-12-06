import type { CommandEntry } from './command-search';

export interface CommandCatalogTitles {
  nav: {
    hub: string;
    chat: string;
    lounge: string;
    stage: string;
    create: string;
    gateway: string;
    models: string;
    settings: string;
  };
  workshop: {
    character: string;
    studio: string;
    personas: string;
    prompts: string;
    lorebooks: string;
    imagegen: string;
    discord: string;
    companion: string;
    sowlive: string;
  };
  sowlive: {
    editor: string;
    preview: string;
    models: string;
  };
  settings: {
    system: string;
    api: string;
    llm: string;
    tools: string;
    modules: string;
    appearance: string;
    backup: string;
    support: string;
  };
  settingsDeep: {
    webServer: string;
    ambient: string;
    cognitive: string;
    theme: string;
    chatStyle: string;
  };
}






export function buildCommandCatalog(t: CommandCatalogTitles): CommandEntry[] {
  return [
    
    {
      id: 'nav.hub',
      group: 'nav',
      icon: 'home',
      title: t.nav.hub,
      keywords: ['главная', 'хаб', 'персонажи', 'коллекция', 'home', 'hub', 'characters', 'cards', 'collection'],
      target: { type: 'tab', tab: 'hub' },
    },
    {
      id: 'nav.chat',
      group: 'nav',
      icon: 'message-circle',
      title: t.nav.chat,
      keywords: ['чат', 'диалог', 'переписка', 'chat', 'messages', 'roleplay', 'dialog'],
      target: { type: 'tab', tab: 'chat' },
    },
    {
      id: 'nav.lounge',
      group: 'nav',
      icon: 'users',
      title: t.nav.lounge,
      keywords: ['лаундж', 'групповой чат', 'компания', 'lounge', 'group chat', 'room', 'комната'],
      target: { type: 'tab', tab: 'lounge' },
    },
    {
      id: 'nav.stage',
      group: 'nav',
      icon: 'clapperboard',
      title: t.nav.stage,
      keywords: ['сцена', 'история', 'ролевая', 'stage', 'story', 'ttrpg', 'narration'],
      target: { type: 'tab', tab: 'stage' },
    },
    {
      id: 'nav.create',
      group: 'nav',
      icon: 'hammer',
      title: t.nav.create,
      keywords: ['мастерская', 'создание', 'редактор', 'workshop', 'creator', 'editor', 'create'],
      target: { type: 'tab', tab: 'create' },
    },
    {
      id: 'nav.gateway',
      group: 'nav',
      icon: 'globe',
      title: t.nav.gateway,
      keywords: ['каталог', 'сообщество', 'скачать', 'карточки', 'gateway', 'community', 'download', 'catalog'],
      target: { type: 'tab', tab: 'gateway' },
    },
    {
      id: 'nav.models',
      group: 'nav',
      icon: 'cpu',
      title: t.nav.models,
      keywords: ['модели', 'локальные модели', 'модель', 'models', 'local model', 'gguf', 'llm hub'],
      target: { type: 'tab', tab: 'models' },
    },
    {
      id: 'nav.settings',
      group: 'nav',
      icon: 'settings',
      title: t.nav.settings,
      keywords: ['настройки', 'конфигурация', 'параметры', 'settings', 'config', 'preferences'],
      target: { type: 'tab', tab: 'settings' },
    },

    
    {
      id: 'workshop.character',
      group: 'workshop',
      icon: 'user-plus',
      title: t.workshop.character,
      keywords: ['персонаж', 'карточка', 'профиль', 'character', 'editor', 'card', 'profile', 'avatar'],
      target: { type: 'workshop', view: 'character' },
    },
    {
      id: 'workshop.studio',
      group: 'workshop',
      icon: 'brain-circuit',
      title: t.workshop.studio,
      keywords: ['ии студия', 'студия', 'генерация персонажа', 'ai studio', 'synthesis', 'character generation'],
      target: { type: 'workshop', view: 'aistudio' },
    },
    {
      id: 'workshop.personas',
      group: 'workshop',
      icon: 'user-round',
      title: t.workshop.personas,
      keywords: ['персоны', 'персона', 'профиль пользователя', 'persona', 'personas', 'user profile'],
      target: { type: 'workshop', view: 'personas' },
    },
    {
      id: 'workshop.prompts',
      group: 'workshop',
      icon: 'scroll-text',
      title: t.workshop.prompts,
      keywords: ['промпты', 'системный промпт', 'пресеты', 'prompts', 'system prompt', 'presets'],
      target: { type: 'workshop', view: 'prompts' },
    },
    {
      id: 'workshop.lorebooks',
      group: 'workshop',
      icon: 'book-open',
      title: t.workshop.lorebooks,
      keywords: ['лорбуки', 'лорбук', 'мир', 'сеттинг', 'lorebook', 'lorebooks', 'world', 'codex'],
      target: { type: 'workshop', view: 'lorebooks' },
    },
    {
      id: 'workshop.imagegen',
      group: 'workshop',
      icon: 'image',
      title: t.workshop.imagegen,
      keywords: ['изображения', 'картинки', 'генерация', 'image generation', 'images', 'imagegen', 'diffusion'],
      target: { type: 'workshop', view: 'imagegen' },
    },
    {
      id: 'workshop.discord',
      group: 'workshop',
      icon: 'bot',
      title: t.workshop.discord,
      keywords: ['дискорд', 'бот', 'discord', 'bot', 'gateway'],
      target: { type: 'workshop', view: 'discord' },
    },
    {
      id: 'workshop.companion',
      group: 'workshop',
      icon: 'monitor-smartphone',
      title: t.workshop.companion,
      keywords: ['компаньон', 'рабочий стол', 'сценарии', 'companion', 'desktop', 'scenarios', 'overlay'],
      target: { type: 'workshop', view: 'companion' },
    },
    {
      id: 'workshop.sowlive',
      group: 'workshop',
      icon: 'scan-face',
      title: t.workshop.sowlive,
      keywords: ['аватар', 'портрет', 'анимация', 'avatar', 'portrait', 'animation', '2.5d', 'sowlive'],
      target: { type: 'workshop', view: 'sowlive' },
    },

    
    {
      id: 'sowlive.editor',
      group: 'sowlive',
      icon: 'layers',
      title: t.sowlive.editor,
      keywords: ['редактор', 'студия', 'риг', 'спрайты', 'editor', 'studio', 'rig', 'sprites', 'sowlive'],
      target: { type: 'sowlive', tab: 'studio' },
    },
    {
      id: 'sowlive.player',
      group: 'sowlive',
      icon: 'play',
      title: t.sowlive.preview,
      keywords: ['проверка', 'плеер', 'тест', 'просмотр', 'preview', 'player', 'test', 'sowlive'],
      target: { type: 'sowlive', tab: 'player' },
    },
    {
      id: 'sowlive.models',
      group: 'sowlive',
      icon: 'layout-grid',
      title: t.sowlive.models,
      keywords: ['модели', 'витрина', 'библиотека', 'models', 'gallery', 'library', 'sowlive'],
      target: { type: 'sowlive', tab: 'gallery' },
    },

    
    {
      id: 'settings.system',
      group: 'settings',
      icon: 'sliders-horizontal',
      title: t.settings.system,
      keywords: ['система', 'аудио', 'звук', 'голос', 'озвучка', 'system', 'audio', 'sound', 'tts', 'voice'],
      target: { type: 'settings', tab: 'system' },
    },
    {
      id: 'settings.api',
      group: 'settings',
      icon: 'cloud',
      title: t.settings.api,
      keywords: ['провайдеры', 'ключи', 'api', 'providers', 'keys', 'tokens', 'openai', 'anthropic'],
      target: { type: 'settings', tab: 'api' },
    },
    {
      id: 'settings.llm',
      group: 'settings',
      icon: 'cpu',
      title: t.settings.llm,
      keywords: ['локальная модель', 'инференс', 'llm', 'local model', 'gguf', 'gpu', 'vram', 'context'],
      target: { type: 'settings', tab: 'llm' },
    },
    {
      id: 'settings.tools',
      group: 'settings',
      icon: 'wrench',
      title: t.settings.tools,
      keywords: ['инструменты', 'mcp', 'функции', 'tools', 'tool calling', 'functions', 'servers'],
      target: { type: 'settings', tab: 'tools' },
    },
    {
      id: 'settings.modules',
      group: 'settings',
      icon: 'boxes',
      title: t.settings.modules,
      keywords: ['модули', 'modules', 'web server', 'веб сервер', 'ambient', 'эмбиент', 'memory'],
      target: { type: 'settings', tab: 'modules' },
    },
    {
      id: 'settings.modules.webServer',
      group: 'settings',
      icon: 'wifi',
      title: t.settingsDeep.webServer,
      keywords: ['веб сервер', 'телефон', 'qr', 'ссылка', 'web server', 'phone', 'mobile', 'bridge', 'link', 'port'],
      target: { type: 'settings', tab: 'modules', anchor: 'web-server' },
    },
    {
      id: 'settings.modules.ambient',
      group: 'settings',
      icon: 'music',
      title: t.settingsDeep.ambient,
      keywords: ['эмбиент', 'музыка', 'фон', 'треки', 'ambient', 'music', 'background', 'tracks', 'volume'],
      target: { type: 'settings', tab: 'modules', anchor: 'ambient' },
    },
    {
      id: 'settings.modules.cognitive',
      group: 'settings',
      icon: 'brain-circuit',
      title: t.settingsDeep.cognitive,
      keywords: ['память', 'soul memory', 'дневник', 'топики', 'memory', 'diary', 'topics', 'reflection'],
      target: { type: 'settings', tab: 'modules', anchor: 'cognitive' },
    },
    {
      id: 'settings.appearance',
      group: 'settings',
      icon: 'palette',
      title: t.settings.appearance,
      keywords: ['внешний вид', 'интерфейс', 'оформление', 'appearance', 'interface', 'look', 'style'],
      target: { type: 'settings', tab: 'appearance' },
    },
    {
      id: 'settings.appearance.theme',
      group: 'settings',
      icon: 'palette',
      title: t.settingsDeep.theme,
      keywords: ['тема', 'темы', 'оконная тема', 'обои', 'theme', 'themes', 'wallpaper', 'color', 'colors'],
      target: { type: 'settings', tab: 'appearance', anchor: 'appearance-theme', subtab: 'windows' },
    },
    {
      id: 'settings.appearance.chatStyle',
      group: 'settings',
      icon: 'message-square',
      title: t.settingsDeep.chatStyle,
      keywords: ['бабблы', 'чат', 'стиль чата', 'шрифт', 'bubbles', 'chat style', 'font', 'bubble colors'],
      target: { type: 'settings', tab: 'appearance', anchor: 'appearance-chat', subtab: 'chat' },
    },
    {
      id: 'settings.backup',
      group: 'settings',
      icon: 'folder-archive',
      title: t.settings.backup,
      keywords: ['бэкап', 'резервная копия', 'перенос', 'экспорт', 'импорт', 'backup', 'migration', 'export', 'import'],
      target: { type: 'settings', tab: 'backup' },
    },
    {
      id: 'settings.support',
      group: 'settings',
      icon: 'life-buoy',
      title: t.settings.support,
      keywords: ['поддержка', 'обновления', 'логи', 'о программе', 'support', 'updates', 'updater', 'logs', 'about'],
      target: { type: 'settings', tab: 'support' },
    },
  ];
}
