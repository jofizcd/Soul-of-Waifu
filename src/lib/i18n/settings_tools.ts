export interface ToolInfo {
  title: string;
  desc: string;
}
export interface SettingsToolsTranslations {
  heroTitle: string;
  heroDescEnabled: string;
  heroDescDisabled: string;
  statusLabel: string;
  statusActive: string;
  statusOffline: string;
  enabledLabel: string;
  defaultsBtn: string;
  defaultsTip: string;
  allBtn: string;
  allTip: string;
  noneBtn: string;
  noneTip: string;
  permTitle: string;
  masterTitle: string;
  masterDesc: string;
  scopeNote: string;
  searchPh: string;
  filterAll: string;
  filterSafe: string;
  filterWeb: string;
  filterOs: string;
  filterSystem: string;
  emptyResult: string;
  enabledOn: string;
  enabledOff: string;
  appsSection: {
    title: string;
    subtitle: string;
    refresh: string;
    refreshing: string;
    search: string;
    empty: string;
    emptyHint: string;
    loading: string;
    summary: string;
    gamesCount: string;
    pinned: string;
    pinnedHint: string;
    block: string;
    blockHint: string;
    aliasTitle: string;
    aliasPlaceholder: string;
    aliasSelectPlaceholder: string;
    aliasAdd: string;
    aliasSave: string;
    aliasSaved: string;
    aliasRemove: string;
    aliasEmpty: string;
    aliasHint: string;
    aliasHintEn: string;
    ambiguous: string;
    kindApp: string;
    kindGame: string;
    kindProtocol: string;
    kindUwp: string;
    kindManual: string;
    manualTitle: string;
    manualDesc: string;
    pickPath: string;
    pickPathHint: string;
    manualIsGame: string;
    manualRemove: string;
    manualEmpty: string;
    manualAdded: string;
    manualAddFailed: string;
  };
  tools: Record<string, ToolInfo>;
  mcpTitle: string;
  mcpDesc: string;
  mcpEnableTitle: string;
  mcpEnableDesc: string;
  mcpActive: string;
  mcpStandby: string;
  mcpUrlLabel: string;
  mcpUrlTip: string;
  mcpUrlPh: string;
  testPing: string;
  presetsLabel: string;
  presetsTip: string;
  presetLocal: string;
  presetSearxng: string;
  presetGithub: string;
  mcpOnline: string;
  mcpOffline: string;
  toastNoUrl: string;
  toastNoUrlTitle: string;
  toastOk: string;
  toastOkTitle: string;
  toastFail: string;
  toastFailTitle: string;
  toastPreset: string;
  toastPresetTitle: string;
  actTitle: string;
  actDesc: string;
  actColTool: string;
  actColLevel: string;
  levelAuto: string;
  levelAsk: string;
  levelDeny: string;
  levelAutoTip: string;
  levelAskTip: string;
  levelDenyTip: string;
  actActionsLabel: string;
  actConfirm: string;
  actAuto: string;
  actFileApplyLabel: string;
  actFileApplyDesc: string;
  actTerminateLabel: string;
  actTerminateDesc: string;
  actLaunchLabel: string;
  actLaunchDesc: string;
  searxTitle: string;
  searxDesc: string;
  searxUrlLabel: string;
  searxUrlTip: string;
  searxUrlPh: string;
  searxPublicTitle: string;
  searxPublicDesc: string;
  searxPresetLocal: string;
  searxTestBtn: string;
  searxOnline: string;
  searxOffline: string;
  searxNoUrl: string;
  searxNoUrlTitle: string;
  searxOk: string;
  searxOkTitle: string;
  searxFail: string;
  searxFailTitle: string;
}
export const ruSettingsTools: SettingsToolsTranslations = {
  heroTitle: 'Инструменты и MCP',
  heroDescEnabled: 'Разрешено инструментов: {enabled} из {total}',
  heroDescDisabled: 'Вызов функций ИИ полностью заблокирован',
  statusLabel: 'Статус',
  statusActive: 'АКТИВНО',
  statusOffline: 'ОТКЛЮЧЕНО',
  enabledLabel: 'Включено',
  defaultsBtn: 'Рекомендуемые',
  defaultsTip: 'Включить только 5 безопасных базовых инструментов (поиск, файлы, медиа, ссылки, время).',
  allBtn: 'Все',
  allTip: 'Включить все 13 инструментов (включая экспериментальные).',
  noneBtn: 'Снять все',
  noneTip: 'Отключить все инструменты.',
  permTitle: 'РАЗРЕШЕНИЯ ВЫЗОВА ИНСТРУМЕНТОВ',
  masterTitle: 'Включить нативный вызов инструментов',
  masterDesc: 'Позволяет персонажу обращаться к системным функциям ОС и веб-сервисам при генерации',
  scopeNote: 'Инструменты работают полноценно только в одиночном текстовом чате и Soul Companion.',
  searchPh: 'Поиск инструментов...',
  filterAll: 'Все ({n})',
  filterSafe: 'Безопасные ({n})',
  filterWeb: 'Сеть и Web',
  filterOs: 'Управление ОС',
  filterSystem: 'Система и железо',
  emptyResult: 'Инструменты по вашему запросу не найдены',
  enabledOn: 'ВКЛЮЧЕНО',
  enabledOff: 'ВЫКЛЮЧЕНО',
  appsSection: {
    title: 'ПРИЛОЖЕНИЯ И ИГРЫ',
    subtitle: 'Программа сама находит, что установлено. Отметьте нужное — персонаж узнает об этих приложениях и сможет запускать их по имени.',
    refresh: 'Пересканировать',
    refreshing: 'Сканирование...',
    search: 'Поиск по названию...',
    empty: 'Ничего не найдено',
    emptyHint: 'Ничего не найдено. Проверьте ярлык в меню приложений или укажите программу вручную кнопкой ниже.',
    loading: 'Сканирование установленных программ...',
    summary: 'Найдено: {total}, из них игр: {games}',
    gamesCount: 'игр: {games}',
    pinned: 'Разрешить',
    pinnedHint: 'Приложение попадёт в системный промпт по имени: персонаж будет знать, что оно есть, и сможет запустить его. Без этого персонаж может не узнать выбор.',
    block: 'Запретить',
    blockHint: 'Персонаж не сможет запустить это приложение, даже если его об этом попросят. Действует и при прямом запросе по имени.',
    aliasTitle: 'Свои названия',
    aliasPlaceholder: 'Например: стим или киберпанк',
    aliasSelectPlaceholder: 'Выберите приложение...',
    aliasAdd: 'Добавить название',
    aliasSave: 'Сохранить',
    aliasSaved: 'Персонаж будет понимать это название',
    aliasRemove: 'Убрать',
    aliasEmpty: 'Своих названий пока нет. Назначьте приложению привычное имя — так персонаж поймёт «открой стим» или «запусти киберпанк».',
    aliasHint: 'Можно писать по-русски: персонаж поймёт фразу и запустит нужное приложение.',
    aliasHintEn: 'Give an app the name you actually use, so the character understands "open steam" or "launch cyberpunk".',
    ambiguous: 'Неоднозначные названия:',
    kindApp: 'программа',
    kindGame: 'игра',
    kindProtocol: 'через обработчик ссылок',
    kindUwp: 'приложение Store',
    kindManual: 'вручную указан',
    manualTitle: 'Указать путь вручную',
    manualDesc: 'Если поиск не видит игру или программу, выберите её программу или ярлык вручную. Такой запуск имеет высший приоритет и переживает пересканирование.',
    pickPath: 'Выбрать путь...',
    pickPathHint: 'Выберите программу или ярлык. Скрипты запрещены.',
    manualIsGame: 'Это игра',
    manualRemove: 'Убрать ручной путь',
    manualEmpty: 'Ручных путей пока нет.',
    manualAdded: 'Путь добавлен: персонаж теперь знает это приложение.',
    manualAddFailed: 'Не удалось добавить путь: {detail}'
  },
  tools: {
    point_at_screen: { title: 'Указать на экране', desc: 'Показать место на экране без нажатия мышью.' },
    avatar_action: { title: 'Занятия персонажа', desc: 'Выбрать жест или занятие с предметом.' },
    document_reader: { title: 'Чтение документов', desc: 'Читать локальные PDF, DOCX и текстовые файлы.' },
    notes_manager: { title: 'Заметки', desc: 'Создавать, читать и изменять локальные заметки.' },
    web_search: {
      title: 'WebSearchTool',
      desc: 'Поиск в сети с каскадом источников: DuckDuckGo (HTML и lite), мгновенный ответ, затем ваш SearXNG и публичные инстансы. Возвращает до 10 ссылок с заголовками и описаниями.',
    },
    browse_web: {
      title: 'BrowserAgentTool [HTTP]',
      desc: 'Многошаговый веб-серфинг через HTTP-агент: cookie-сессия переживает шаги, поэтому открытие страницы, переход по ссылке и отправка формы — это отдельные вызовы. Сессии именованные (session_id): не больше 8 одновременно, 40 шагов каждая, жизнь 15 минут, старые вытесняются. Читает чистый текст страниц и скачивает файлы в песочницу app/downloads/browse. Без Chromium и JavaScript.',
    },
    gui_action: {
      title: 'GUIActionTool [Computer Use]',
      desc: 'Прямое управление интерфейсом ОС: перемещение курсора, клики мыши, ввод текста, скроллинг окон и нажатие горячих клавиш (Ctrl+S, Enter и др.). Координаты x и y задаются в абсолютных пикселях экрана, начало отсчёта в левом верхнем углу основного монитора.',
    },
    file_organizer: {
      title: 'FileOrganizerTool [Workspace Manager]',
      desc: 'Просмотр содержимого рабочего стола и папок (ярлыки, папки, файлы), поиск файлов и сортировка разрозненных файлов по категориям. Режим organize по умолчанию только строит план и ничего не меняет; с "apply": true он действительно ПЕРЕМЕЩАЕТ и ПЕРЕИМЕНОВЫВАЕТ файлы на диске, и это разрушающий режим, требующий подтверждения.',
    },
    app_control: {
      title: 'AppControlTool',
      desc: 'Управление приложениями и ярлыками: запуск программ, открытие системных папок/Корзины, фокус окон или завершение процессов.',
    },
    get_environment_snapshot: {
      title: 'SystemVitalsMonitorTool [Срез показателей]',
      desc: 'Разовый срез текущих показателей по обращению: загрузка CPU (%), память (занято/всего), каждый дисковый том (занято/всего), уровень заряда батареи (%) и признак зарядки, а также датчики температуры, если ОС их отдаёт. Фонового наблюдения и предупреждений нет.',
    },
    get_hardware_specs: {
      title: 'GetHardwareSpecsTool',
      desc: 'Получение подробных характеристик ПК (CPU, RAM, GPU, накопители) для оценки совместимости с играми и локальными нейросетями.',
    },
    read_clipboard: {
      title: 'ClipboardReaderTool',
      desc: 'Чтение текущего текстового содержимого системного буфера обмена для анализа и ответов на вопросы.',
    },
    open_url: {
      title: 'OpenURLTool',
      desc: 'Открытие ссылок и веб-сайтов (например, YouTube или GitHub) в браузере по умолчанию по вашей просьбе.',
    },
    get_system_info: {
      title: 'GetSystemInfoTool',
      desc: 'Получение точного системного времени, даты и дня недели для ориентации спутника в текущем расписании.',
    },
    media_control: {
      title: 'MediaControlTool',
      desc: 'Управление системным воспроизведением медиа на ПК (пауза, плей, переключение треков в Spotify, YouTube или плеере).',
    },
    take_screenshot: {
      title: 'TakeScreenshotTool [Зрение]',
      desc: 'Снимает один монитор (по умолчанию основной). Кадр прикрепляется к следующему запросу к модели, то есть изображение вашего экрана уходит на настроенного AI-провайдера; по умолчанию для этого требуется подтверждение, но режим можно изменить в разрешениях инструментов. Если модель не умеет видеть, компаньон честно скажет, что не сможет посмотреть на экран. Локально это работает только с мультимодальным GGUF, запущенным с проектором (llama-server -hf <модель> или -m <модель> --mmproj <файл>): у обычной текстовой модели сервер вернёт 400, и приложение запомнит это и перестанет предлагать картинку. Очень ресурсоёмко!',
    },
    capture_screen_region: {
      title: 'CaptureScreenRegionTool [Зрение]',
      desc: 'Снимает прямоугольную область экрана (x, y, w, h в абсолютных пикселях) вместо всего монитора — удобно, когда нужно одно окно или элемент. Кадр уходит на настроенного AI-провайдера вместе со следующим запросом; по умолчанию требуется подтверждение, но режим можно изменить в разрешениях инструментов.',
    }
  },
  mcpTitle: 'ВНЕШНИЕ СЕРВЕРЫ MCP',
  mcpDesc: 'Подключение внешних серверов MCP (таких как SearXNG, GitHub, PostgreSQL и др.) без написания нативных плагинов на Python. Soul of Waifu выступает шлюзом между моделью и протоколом Model Context Protocol.',
  mcpEnableTitle: 'Включить прокси-интеграцию MCP',
  mcpEnableDesc: 'Активирует клиент Model Context Protocol по протоколу JSON-RPC (SSE / HTTP)',
  mcpActive: 'MCP PROXY ACTIVE',
  mcpStandby: 'MCP ОЖИДАНИЕ',
  mcpUrlLabel: 'URL сервера MCP',
  mcpUrlTip: 'URL локального или удаленного сервера MCP, поддерживающего спецификацию Anthropic Model Context Protocol.',
  mcpUrlPh: 'например, http://127.0.0.1:8000',
  testPing: 'Проверить связь',
  presetsLabel: 'Быстрые шаблоны:',
  presetsTip: 'Быстрые шаблоны адресов для популярных локальных сервисов MCP.',
  presetLocal: 'Local Proxy :8000',
  presetSearxng: 'SearXNG :8888',
  presetGithub: 'GitHub MCP :3000',
  mcpOnline: 'Шлюз MCP отвечает корректно (задержка: {ms} мс)',
  mcpOffline: 'Сервер MCP недоступен по указанному адресу. Проверьте запущен ли сервис.',
  toastNoUrl: 'Укажите URL сервера MCP',
  toastNoUrlTitle: 'MCP',
  toastOk: 'MCP handshake OK: инструментов найдено: {count} ({ms} мс)',
  toastOkTitle: 'Model Context Protocol',
  toastFail: 'MCP handshake не удался: {detail}',
  toastFailTitle: 'Model Context Protocol',
  toastPreset: 'Установлен адрес: {url}',
  toastPresetTitle: 'MCP',
  actTitle: 'РАЗРЕШЕНИЯ НА ДЕЙСТВИЯ',
  actDesc: 'Единая таблица доступа для всех инструментов: «Авто» — выполняется без вопросов, «Спрашивать» — всегда подтверждение, «Запретить» — инструмент недоступен даже при включённом флаге выше.',
  actColTool: 'Инструмент',
  actColLevel: 'Уровень доступа',
  levelAuto: 'Авто',
  levelAsk: 'Спрашивать',
  levelDeny: 'Запретить',
  levelAutoTip: 'Выполняется сразу, без подтверждения.',
  levelAskTip: 'Перед выполнением запрашивает подтверждение.',
  levelDenyTip: 'Инструмент выключен: модель его не видит и не может вызвать.',
  actActionsLabel: 'Опасные поддействия',
  actConfirm: 'Подтверждать',
  actAuto: 'Без подтверждения',
  actFileApplyLabel: 'Реальное перемещение файлов (apply)',
  actFileApplyDesc: 'План сортировки всегда строится без вопросов, но применение плана переносит файлы и требует подтверждения.',
  actTerminateLabel: 'Завершение процессов (terminate)',
  actTerminateDesc: 'Убийство процессов через AppControlTool требует подтверждения, даже если сам инструмент разрешён.',
  actLaunchLabel: 'Запуск программ и игр (launch)',
  actLaunchDesc: 'Запуск сторонних программ и игр через AppControlTool требует подтверждения — защита от тихого старта неподписанных exe (SmartScreen/UAC).',
  searxTitle: 'ПОИСКОВЫЙ ДВИЖОК SEARXNG',
  searxDesc: 'Собственный метапоисковик, к которому обращается инструмент WebSearchTool, когда публичные источники недоступны. Запустите свой инстанс и укажите его адрес — поиск станет независимым и безлимитным.',
  searxUrlLabel: 'URL вашего SearXNG',
  searxUrlTip: 'Адрес инстанса SearXNG, например http://127.0.0.1:8888. Оставьте пустым, чтобы использовать только публичные инстансы.',
  searxUrlPh: 'например, http://127.0.0.1:8888',
  searxPublicTitle: 'Публичные инстансы SearXNG',
  searxPublicDesc: 'Разрешить fallback на общедоступные инстансы, если собственный адрес не задан или не отвечает.',
  searxPresetLocal: 'Локальный :8888',
  searxTestBtn: 'Проверить',
  searxOnline: 'SearXNG отвечает (задержка: {ms} мс, результатов: {count})',
  searxOffline: 'SearXNG недоступен: {detail}',
  searxNoUrl: 'Укажите URL SearXNG',
  searxNoUrlTitle: 'SearXNG',
  searxOk: 'SearXNG отвечает: {count} результатов ({ms} мс)',
  searxOkTitle: 'SearXNG',
  searxFail: 'SearXNG недоступен: {detail}',
  searxFailTitle: 'SearXNG'
};
export const enSettingsTools: SettingsToolsTranslations = {
  heroTitle: 'Tool Calling & MCP',
  heroDescEnabled: '{enabled} of {total} capabilities enabled',
  heroDescDisabled: 'Tool execution is globally turned off',
  statusLabel: 'Status',
  statusActive: 'ACTIVE',
  statusOffline: 'OFFLINE',
  enabledLabel: 'Enabled',
  defaultsBtn: 'Defaults',
  defaultsTip: 'Enable the 5 safe curated defaults (web search, files, media, links, sysinfo).',
  allBtn: 'All',
  allTip: 'Enable all 13 tools (including experimental).',
  noneBtn: 'None',
  noneTip: 'Disable all tools.',
  permTitle: 'TOOL CALLING PERMISSIONS',
  masterTitle: 'Enable Native Tool Calling',
  masterDesc: 'Allows the character to access system OS functions and web services during response generation',
  scopeNote: 'Tools work fully only in single text chat and Soul Companion.',
  searchPh: 'Search tools...',
  filterAll: 'All ({n})',
  filterSafe: 'Safe ({n})',
  filterWeb: 'Web & Net',
  filterOs: 'OS Control',
  filterSystem: 'System & Hardware',
  emptyResult: 'No tools found matching your search',
  enabledOn: 'ENABLED',
  enabledOff: 'DISABLED',
  appsSection: {
    title: 'APPS & GAMES',
    subtitle: 'The app discovers what you have installed. Tick what matters and the character will learn about it and be able to start it by name.',
    refresh: 'Rescan',
    refreshing: 'Scanning...',
    search: 'Search by name...',
    empty: 'Nothing found',
    emptyHint: 'Nothing found. Check the app menu shortcut or pick the program path manually below.',
    loading: 'Scanning installed programs...',
    summary: 'Found {total}, games: {games}',
    gamesCount: 'games: {games}',
    pinned: 'Allow',
    pinnedHint: 'This app is added to the system prompt by name, so the character knows it exists and can start it.',
    block: 'Forbid',
    blockHint: 'The character will not be able to start this app, even if asked to directly.',
    aliasTitle: 'Custom names',
    aliasPlaceholder: 'e.g. steam or cyberpunk',
    aliasSelectPlaceholder: 'Pick an app...',
    aliasAdd: 'Add name',
    aliasSave: 'Save',
    aliasSaved: 'The character will understand this name',
    aliasRemove: 'Remove',
    aliasEmpty: 'No custom names yet. Give an app the name you actually use and the character will understand "open steam" or "launch cyberpunk".',
    aliasHint: 'Give an app the name you actually use, so the character understands "open steam" or "launch cyberpunk".',
    aliasHintEn: 'Give an app the name you actually use, so the character understands "open steam" or "launch cyberpunk".',
    ambiguous: 'Ambiguous names:',
    kindApp: 'program',
    kindGame: 'game',
    kindProtocol: 'via link handler',
    kindUwp: 'Store app',
    kindManual: 'manual path',
    manualTitle: 'Add a path manually',
    manualDesc: 'If search misses a game or program, pick its program or shortcut by hand. A manual entry wins over auto-scan and survives rescans.',
    pickPath: 'Choose path...',
    pickPathHint: 'Pick a program or shortcut. Scripts are refused.',
    manualIsGame: 'This is a game',
    manualRemove: 'Remove manual path',
    manualEmpty: 'No manual paths yet.',
    manualAdded: 'Path added: the character now knows this app.',
    manualAddFailed: 'Could not add path: {detail}'
  },
  tools: {
    point_at_screen: { title: 'Point at screen', desc: 'Highlight a screen position without clicking.' },
    avatar_action: { title: 'Avatar activity', desc: 'Choose a gesture or an activity with a prop.' },
    document_reader: { title: 'Read document', desc: 'Read local PDF, DOCX and text files.' },
    notes_manager: { title: 'Notes', desc: 'List, read, create and edit local notes.' },
    web_search: {
      title: 'WebSearchTool',
      desc: 'Web search with a source cascade: DuckDuckGo (HTML and lite), its instant answer, then your SearXNG and public instances. Returns up to 10 links with titles and snippets.',
    },
    browse_web: {
      title: 'BrowserAgentTool [HTTP]',
      desc: 'Multi-step browsing through an HTTP agent: the cookie session survives between steps, so opening a page, following a link and submitting a form are separate calls. Sessions are named (session_id): at most 8 at a time, 40 steps each, 15 minutes of life, least-recently-used evicted. Reads clean page text and downloads files into the app/downloads/browse sandbox. No Chromium, no JavaScript.',
    },
    gui_action: {
      title: 'GUIActionTool [Computer Use]',
      desc: 'Direct OS interaction: mouse clicks, cursor movement, scrolling, typing text, and pressing hotkeys (e.g. Ctrl+S, Enter). x and y coordinates are absolute desktop pixels, measured from the top-left of the primary monitor.',
    },
    file_organizer: {
      title: 'FileOrganizerTool',
      desc: 'Inspect desktop and folder contents (shortcuts, folders, files), search files by name, and sort loose files into categories. organize only builds the plan and changes nothing by default; with "apply": true it really MOVES and RENAMES files on disk, and that is the destructive mode, which asks for confirmation.',
    },
    app_control: {
      title: 'AppControlTool',
      desc: 'Manage system applications and shortcuts: launch programs, open folders/Recycle Bin, focus windows, or terminate processes.',
    },
    get_environment_snapshot: {
      title: 'SystemVitalsMonitorTool [Metrics Snapshot]',
      desc: 'A single reading taken when you call it: CPU load (%), RAM used/total, used/total per disk volume, battery level (%) with a charging flag, and temperature sensors if the OS exposes them. No background watch and no alerts.',
    },
    get_hardware_specs: {
      title: 'GetHardwareSpecsTool',
      desc: 'Retrieve detailed PC hardware specifications (CPU, RAM, GPU, and Storage) to evaluate compatibility for games and local AI models.',
    },
    read_clipboard: {
      title: 'ClipboardReaderTool',
      desc: "Read the current text content copied in the user's clipboard for analysis or questions.",
    },
    open_url: {
      title: 'OpenURLTool',
      desc: 'Open links or websites (like YouTube or GitHub) in your default web browser on demand.',
    },
    get_system_info: {
      title: 'GetSystemInfoTool',
      desc: 'Retrieve the exact system time and date from your PC to help the AI keep track of the current schedule.',
    },
    media_control: {
      title: 'MediaControlTool',
      desc: 'Control media playback on your PC (pause, play, next/prev tracks in Spotify, YouTube, or browser players).',
    },
    take_screenshot: {
      title: 'TakeScreenshotTool [Vision]',
      desc: 'Captures a single monitor (the primary one by default). The frame is attached to the next model call, so the image of your screen goes to the configured AI provider; approval is required by default and can be changed in the tool permissions. If the model cannot see images, the companion says so instead of guessing. Locally this only works with a multimodal GGUF started with a projector (llama-server -hf <model> or -m <model> --mmproj <file>): a plain text model answers 400, and the app remembers that and stops offering the picture. Extremely performance-heavy!',
    },
    capture_screen_region: {
      title: 'CaptureScreenRegionTool [Vision]',
      desc: 'Captures a desktop-space rectangle (x, y, w, h in absolute desktop pixels) instead of a full monitor — handy when you only need one window or control. The frame goes to the configured AI provider with the next model call; approval is required by default and can be changed in the tool permissions.',
    }
  },
  mcpTitle: 'EXTERNAL MCP SERVERS',
  mcpDesc: 'Connect external MCP servers (like SearXNG, GitHub, etc.) without writing native Python plugins. This acts as a proxy between Soul of Waifu and the AI.',
  mcpEnableTitle: 'Enable MCP Proxy Integration',
  mcpEnableDesc: 'Activates Model Context Protocol client over JSON-RPC (SSE / HTTP transport)',
  mcpActive: 'MCP PROXY ACTIVE',
  mcpStandby: 'MCP STANDBY',
  mcpUrlLabel: 'MCP Server URL',
  mcpUrlTip: 'URL of local or remote MCP server implementing the Anthropic Model Context Protocol specification.',
  mcpUrlPh: 'e.g., http://127.0.0.1:8000',
  testPing: 'Test Ping',
  presetsLabel: 'Quick Presets:',
  presetsTip: 'Quick presets for common local MCP server endpoints.',
  presetLocal: 'Local Proxy :8000',
  presetSearxng: 'SearXNG :8888',
  presetGithub: 'GitHub MCP :3000',
  mcpOnline: 'MCP endpoint is reachable (latency: {ms} ms)',
  mcpOffline: 'MCP server could not be reached. Ensure the daemon is running.',
  toastNoUrl: 'Please specify an MCP Server URL',
  toastNoUrlTitle: 'MCP',
  toastOk: 'MCP handshake OK: {count} tools found ({ms} ms)',
  toastOkTitle: 'Model Context Protocol',
  toastFail: 'MCP handshake failed: {detail}',
  toastFailTitle: 'Model Context Protocol',
  toastPreset: 'Endpoint set to: {url}',
  toastPresetTitle: 'MCP',
  actTitle: 'ACTION PERMISSIONS',
  actDesc: 'One access table for every tool: Auto runs unasked, Ask always confirms, Deny makes the tool invisible to the model even when its switch above is on.',
  actColTool: 'Tool',
  actColLevel: 'Access level',
  levelAuto: 'Auto',
  levelAsk: 'Ask',
  levelDeny: 'Deny',
  levelAutoTip: 'Runs immediately, no confirmation.',
  levelAskTip: 'Asks for confirmation before running.',
  levelDenyTip: 'Tool is off: the model cannot see or call it.',
  actActionsLabel: 'Destructive sub-actions',
  actConfirm: 'Confirm',
  actAuto: 'No confirmation',
  actFileApplyLabel: 'Actually move files (apply)',
  actFileApplyDesc: 'The sorting plan is always built unasked, but applying it relocates files and needs confirmation.',
  actTerminateLabel: 'Terminate processes (terminate)',
  actTerminateDesc: 'Killing processes through AppControlTool needs confirmation even when the tool itself is allowed.',
  actLaunchLabel: 'Launch programs and games (launch)',
  actLaunchDesc: 'Starting third-party programs and games through AppControlTool needs confirmation — protection against silently starting unsigned exes (SmartScreen/UAC).',
  searxTitle: 'SEARXNG SEARCH ENGINE',
  searxDesc: 'Your own metasearch instance used by WebSearchTool when public sources fail. Run one locally and search becomes independent and unlimited.',
  searxUrlLabel: 'Your SearXNG URL',
  searxUrlTip: 'Address of your SearXNG instance, e.g. http://127.0.0.1:8888. Leave empty to rely on public instances only.',
  searxUrlPh: 'e.g., http://127.0.0.1:8888',
  searxPublicTitle: 'Public SearXNG instances',
  searxPublicDesc: 'Allow falling back to public instances when your own URL is unset or unreachable.',
  searxPresetLocal: 'Local :8888',
  searxTestBtn: 'Test',
  searxOnline: 'SearXNG responded (latency: {ms} ms, results: {count})',
  searxOffline: 'SearXNG unreachable: {detail}',
  searxNoUrl: 'Please specify the SearXNG URL',
  searxNoUrlTitle: 'SearXNG',
  searxOk: 'SearXNG responded: {count} results ({ms} ms)',
  searxOkTitle: 'SearXNG',
  searxFail: 'SearXNG unreachable: {detail}',
  searxFailTitle: 'SearXNG'
};
