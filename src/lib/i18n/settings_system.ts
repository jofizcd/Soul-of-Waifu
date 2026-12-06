export interface SettingsSystemTranslations {
  hero: {
    title: string;
    description: string;
    translatorLabel: string;
  };
  translation: {
    card: string;
    section: string;
    engineLabel: string;
    engineTooltip: string;
    engineNone: string;
    engineGoogle: string;
    engineAi: string;
    targetLabel: string;
    targetTooltip: string;
    targetRussian: string;
    targetEnglish: string;
    autoLabel: string;
    autoTooltip: string;
  };
  audio: {
    card: string;
    section: string;
    micLabel: string;
    micTooltip: string;
    micEmpty: string;
    speakerLabel: string;
    speakerTooltip: string;
    speakerEmpty: string;
    refresh: string;
    refreshedMessage: string;
    refreshedTitle: string;
    defaultMic: string;
    defaultSpeaker: string;
    unnamedMic: string;
    unnamedSpeaker: string;
  };
  tts: {
    card: string;
    section: string;
    modeLabel: string;
    modeTooltip: string;
    autoSpeakLabel: string;
    autoSpeakTooltip: string;
    customLabel: string;
    customTooltip: string;
    customPlaceholder: string;
    modes: {
      voiceEverything: string;
      voiceOnlyQuotes: string;
      voiceDialogueLines: string;
      ignoreAsterisks: string;
      voiceOutsideQuotes: string;
      customRegex: string;
      customRegexKeep: string;
    };
  };
  stt: {
    card: string;
    section: string;
    engineLabel: string;
    engineTooltip: string;
    engines: {
      'zipformer-ru': string;
      'whisper-base': string;
    };
    enginesDesc: {
      'zipformer-ru': string;
      'whisper-base': string;
    };
    modelsHeader: string;
    installed: string;
    notInstalled: string;
    download: string;
    downloading: string;
    cancelDownload: string;
    remove: string;
    removeConfirm: string;
    noModels: string;
    refresh: string;
    vadHeader: string;
    vadHint: string;
    vadDownload: string;
    vadInstalled: string;
  };
  hardware: {
    card: string;
    section: string;
    ram: string;
    gpu: string;
  };
  logs: {
    card: string;
    description: string;
    openFolder: string;
    show: string;
    hide: string;
    copy: string;
    copiedMessage: string;
    copyFailMessage: string;
    clear: string;
    empty: string;
    title: string;
    clearedMessage: string;
    unavailableMessage: string;
  };
}
export const ruSettingsSystem: SettingsSystemTranslations = {
  hero: {
    title: 'Система и аудио',
    description: 'Перевод сообщений, аудиоустройства ввода и вывода, правила озвучки текста и диагностика оборудования',
    translatorLabel: 'Перевод'
  },
  translation: {
    card: 'Перевод сообщений',
    section: 'ПЕРЕВОД ТЕКСТА',
    engineLabel: 'Движок перевода',
    engineTooltip: 'Сервис для перевода сообщений: Google Translate или текущая подключенная языковая модель.',
    engineNone: 'Отключен (None)',
    engineGoogle: 'Google Translate',
    engineAi: 'AI Переводчик (Текущая модель)',
    targetLabel: 'Язык перевода',
    targetTooltip: 'Целевой язык, на который будут автоматически или вручную переводиться сообщения.',
    targetRussian: 'Русский (Russian)',
    targetEnglish: 'Английский (English)',
    autoLabel: 'Автоматически переводить новые сообщения',
    autoTooltip: 'Когда включено, каждое новое сообщение персонажа переводится автоматически.\nОтдельное сообщение можно перевести вручную через «••• → Перевести» (повторный клик показывает оригинал).'
  },
  audio: {
    card: 'Аудиоустройства',
    section: 'АУДИО I/O КАНАЛЫ',
    micLabel: 'Микрофон (Ввод)',
    micTooltip: 'Физический или виртуальный микрофон для голосового общения и распознавания речи (STT).',
    micEmpty: 'Устройства ввода не обнаружены',
    speakerLabel: 'Динамики (Вывод)',
    speakerTooltip: 'Аудиоустройство для воспроизведения синтеза голоса персонажа и фонового эмбиента.',
    speakerEmpty: 'Устройства вывода не обнаружены',
    refresh: 'Обновить список устройств',
    refreshedMessage: 'Список аудиоустройств обновлен',
    refreshedTitle: 'Аудио',
    defaultMic: 'Микрофон по умолчанию',
    defaultSpeaker: 'Динамики по умолчанию',
    unnamedMic: 'Микрофон {n}',
    unnamedSpeaker: 'Аудиовыход {n}'
  },
  tts: {
    card: 'Правила озвучки',
    section: 'РЕЖИМ ОЗВУЧИВАНИЯ ТЕКСТА',
    modeLabel: 'Режим озвучки',
    modeTooltip: 'Персонаж обычно пишет и действия (*улыбается*), и речь («Привет!»). Этот режим выбирает, КАКУЮ ЧАСТЬ озвучить:\n• Всё — весь текст целиком.\n• Только прямая речь — лишь цитаты в кавычках. Если кавычек нет — будет тишина.\n• Реплики с тире — цитаты плюс строки с тире (— Привет!).\n• Игнорировать действия — вырезает *действия*, остальное озвучивает.\n• Вне кавычек — наоборот: цитаты вырезаются.\n• Custom Regex — вырезает куски по вашему паттерну ниже.\n• Custom Regex (Keep) — озвучивает ТОЛЬКО куски по паттерну.\nПример: ответ «*улыбается* "Привет!"» в режиме «Только прямая речь» озвучит лишь «Привет!».',
    autoSpeakLabel: 'Автоматически озвучивать ответы в чате',
    autoSpeakTooltip: 'Выключите, чтобы сохранить голос персонажа, но не запускать озвучку каждого ответа. Ручное воспроизведение кнопкой у сообщения продолжит работать. Звонок и Companion управляются своими кнопками микрофона/динамика.',
    customLabel: 'Пользовательский Regex',
    customTooltip: 'Паттерн (JavaScript-регулярка) для двух нижних режимов. «Custom Regex» УДАЛЯЕТ совпадения из текста (напр., \\[.*?\\] вырежет пометки вроде [шёпотом]), а «Keep» наоборот ОСТАВЛЯЕТ только их. Если паттерн с ошибкой — он просто игнорируется и озвучится весь текст.',
    customPlaceholder: 'напр., \\[.*?\\] — вырезать/оставить текст в скобках',
    modes: {
      voiceEverything: 'Озвучивать всё (Voice Everything)',
      voiceOnlyQuotes: 'Только прямая речь (Voice Only Quotes)',
      voiceDialogueLines: 'Реплики: кавычки + тире (Dialogue Lines)',
      ignoreAsterisks: 'Игнорировать действия (Ignore Asterisks)',
      voiceOutsideQuotes: 'Вне кавычек (Voice Outside Quotes)',
      customRegex: 'Regex: вырезать совпадения (Custom Regex)',
      customRegexKeep: 'Regex: оставить совпадения (Keep)'
    }
  },
  stt: {
    card: 'Распознавание речи',
    section: 'МОДЕЛИ РАСПОЗНАВАНИЯ',
    engineLabel: 'Распознавание речи',
    engineTooltip: 'Web Speech API работает без ключа, но зависит от системы и шлёт звук её разработчику. Локальные модели работают офлайн и не отправляют ничего — их нужно скачать.',
    engines: {
      'zipformer-ru': 'Zipformer RU (локальная, только русский)',
      'whisper-base': 'Whisper Base (локальная, все языки)'
    },
    enginesDesc: {
      'zipformer-ru': 'Только русский, быстрый и лёгкий (~57 МБ). Для русского — первый выбор.',
      'whisper-base': 'Все языки, точнее на длинных фразах, но тяжелее: ~198 МБ и медленнее на CPU.'
    },
    modelsHeader: 'Установленные модели',
    installed: 'Установлена',
    notInstalled: 'Не установлена',
    download: 'Скачать',
    downloading: 'Скачивание…',
    cancelDownload: 'Отменить',
    remove: 'Удалить',
    removeConfirm: 'Удалить скачанную модель распознавания?',
    noModels: 'Модели распознавания недоступны в этой сборке.',
    refresh: 'Обновить',
    vadHeader: 'Silero VAD',
    vadHint: 'Нейросетевой детектор речи. После установки используется автоматически: ставит точные границы фразы и отсекает шум. Без него работает грубый RMS-порог в браузере. Скачать — 629 КБ.',
    vadDownload: 'Скачать VAD',
    vadInstalled: 'Установлена'
  },
  hardware: {
    card: 'Характеристики оборудования',
    section: 'ХАРАКТЕРИСТИКИ СИСТЕМЫ',
    ram: 'Оперативная память',
    gpu: 'Графический ускоритель'
  },
  logs: {
    card: 'Журнал приложения (логи)',
    description: 'Ошибки, действия программы и работа локальных моделей пишутся в файл logs/sow_*.log рядом с программой.',
    openFolder: 'Открыть папку логов',
    show: 'Показать последние 300 строк',
    hide: 'Скрыть',
    copy: 'Копировать',
    copiedMessage: 'Логи скопированы в буфер обмена',
    copyFailMessage: 'Не удалось скопировать логи',
    clear: 'Очистить',
    empty: 'Лог пуст (в браузере доступен только буфер текущей сессии).',
    title: 'Логи',
    clearedMessage: 'Логи очищены, начат новый файл',
    unavailableMessage: 'Папка логов недоступна в браузере'
  }
};
export const enSettingsSystem: SettingsSystemTranslations = {
  hero: {
    title: 'System & Audio',
    description: 'Message translation, audio input/output devices, text voicing rules and hardware diagnostics',
    translatorLabel: 'Translator'
  },
  translation: {
    card: 'Message Translation',
    section: 'MESSAGE TRANSLATION',
    engineLabel: 'Translator Engine',
    engineTooltip: 'Service used for translating messages: Google Translate or the current connected language model.',
    engineNone: 'None',
    engineGoogle: 'Google Translate',
    engineAi: 'AI Translator (Current Model)',
    targetLabel: 'Target Language',
    targetTooltip: 'Target language to which messages will be automatically or manually translated.',
    targetRussian: 'Russian',
    targetEnglish: 'English',
    autoLabel: 'Automatically translate new messages',
    autoTooltip: 'When enabled, every new character message is translated automatically.\nAny single message can be translated via “••• → Translate” (click again for the original).'
  },
  audio: {
    card: 'Audio Devices',
    section: 'AUDIO I/O CHANNELS',
    micLabel: 'Microphone Input',
    micTooltip: 'Physical or virtual microphone for voice conversation and speech recognition (STT).',
    micEmpty: 'No input devices detected',
    speakerLabel: 'Speaker Output',
    speakerTooltip: 'Audio output device for playing character voice synthesis and ambient music.',
    speakerEmpty: 'No output devices detected',
    refresh: 'Refresh devices',
    refreshedMessage: 'Audio devices refreshed',
    refreshedTitle: 'Audio',
    defaultMic: 'Default microphone',
    defaultSpeaker: 'Default speakers',
    unnamedMic: 'Microphone {n}',
    unnamedSpeaker: 'Audio output {n}'
  },
  tts: {
    card: 'Text-to-Speech Rules',
    section: 'VOICING MODE SELECTION',
    modeLabel: 'Voicing Mode',
    modeTooltip: 'Characters usually mix actions (*smiles*) and speech ("Hello!"). This mode picks WHICH PART gets voiced:\n• Everything - the whole text.\n• Only Quotes - quoted speech only. No quotes = silence.\n• Dialogue Lines - quotes plus dash-led lines (- Hello!).\n• Ignore Asterisks - cuts *actions*, voices the rest.\n• Outside Quotes - the opposite: quotes are cut out.\n• Custom Regex - cuts text matching your pattern below.\n• Custom Regex (Keep) - voices ONLY pattern matches.\nExample: a reply like "*smiles* "Hi!"" in "Only Quotes" voices just "Hi!".',
    autoSpeakLabel: 'Automatically voice chat replies',
    autoSpeakTooltip: 'Turn off to keep the character voice but stop voicing every reply automatically. Manual replay from the message button still works. Call and Companion are controlled by their own mic/speaker buttons.',
    customLabel: 'Custom Regex',
    customTooltip: 'Pattern (JavaScript regex) for the two bottom modes. "Custom Regex" REMOVES matches from the text (e.g. \\[.*?\\] cuts notes like [whispering]), while "Keep" KEEPS only them. A broken pattern is simply ignored and the full text is voiced.',
    customPlaceholder: 'e.g., \\[.*?\\] — cut/keep bracketed text',
    modes: {
      voiceEverything: 'Voice Everything',
      voiceOnlyQuotes: 'Voice Only Quotes',
      voiceDialogueLines: 'Dialogue Lines (quotes + dashes)',
      ignoreAsterisks: 'Ignore Asterisks',
      voiceOutsideQuotes: 'Voice Outside Quotes',
      customRegex: 'Custom Regex (cut matches)',
      customRegexKeep: 'Custom Regex (keep matches)'
    }
  },
  stt: {
    card: 'Speech recognition',
    section: 'RECOGNITION MODELS',
    engineLabel: 'Speech recognition',
    engineTooltip: 'The Web Speech API needs no key, but depends on the operating system and sends your audio to its vendor. Local models run offline and send nothing — they have to be downloaded first.',
    engines: {
      'zipformer-ru': 'Zipformer RU (local, Russian only)',
      'whisper-base': 'Whisper Base (local, all languages)'
    },
    enginesDesc: {
      'zipformer-ru': 'Russian only, fast and light (~57 MB). First choice for Russian.',
      'whisper-base': 'All languages, more accurate on long phrases, but heavier: ~198 MB and slower on CPU.'
    },
    modelsHeader: 'Installed models',
    installed: 'Installed',
    notInstalled: 'Not installed',
    download: 'Download',
    downloading: 'Downloading…',
    cancelDownload: 'Cancel',
    remove: 'Remove',
    removeConfirm: 'Remove the downloaded recognition model?',
    noModels: 'No recognition models are available in this build.',
    refresh: 'Refresh',
    vadHeader: 'Silero VAD',
    vadHint: 'Neural voice activity detection. Once installed it is used automatically: it places accurate phrase boundaries and cuts noise. Without it the app falls back to a crude browser RMS threshold. 629 KB to download.',
    vadDownload: 'Download VAD',
    vadInstalled: 'Installed'
  },
  hardware: {
    card: 'Hardware Specifications',
    section: 'SYSTEM RESOURCES',
    ram: 'RAM Memory',
    gpu: 'Graphics Card (GPU)'
  },
  logs: {
    card: 'Application Logs',
    description: 'Errors, app actions and local-model activity are written to logs/sow_*.log next to the program.',
    openFolder: 'Open logs folder',
    show: 'Show last 300 lines',
    hide: 'Hide',
    copy: 'Copy',
    copiedMessage: 'Logs copied to clipboard',
    copyFailMessage: 'Could not copy logs',
    clear: 'Clear',
    empty: 'Log is empty (browser preview keeps only the session buffer).',
    title: 'Logs',
    clearedMessage: 'Logs cleared, fresh file started',
    unavailableMessage: 'Logs folder unavailable in browser'
  }
};
