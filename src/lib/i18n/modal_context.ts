export interface ModalContextTranslations {
  title: string;
  activeContext: string;
  approxHint: string;
  reserveShort: string;
  reserveHint: string;
  unlimited: string;
  percentFilled: string;
  freeTokens: string;
  contextSourceUser: string;
  contextSourceModel: string;
  contextSourceFallback: string;
  contextSourceUnlimited: string;
  contextSourceHint: string;
  truncationAlert: {
    prefix: string;
    body: string;
  };
  tooltips: {
    system: string;
    persona: string;
    lore: string;
    summary: string;
    memory: string;
    tools: string;
    author: string;
    state: string;
    history: string;
  };
  pills: {
    system: string;
    persona: string;
    lore: string;
    articlesCount: string;
    summary: string;
    memory: string;
    tools: string;
    author: string;
    state: string;
    history: string;
    reserve: string;
  };
  tabs: {
    overview: string;
    messages: string;
    modules: string;
    raw: string;
    lastRequest: string;
  };
  overviewCards: {
    systemTitle: string;
    systemDesc: string;
    presetLabel: string;
    personaTitle: string;
    personaDesc: string;
    personaNoDesc: string;
    personaLabel: string;
    loreTitle: string;
    loreDesc: string;
    loreActiveCount: string;
    loreBudget: string;
    summaryTitle: string;
    summaryDesc: string;
    summaryActive: string;
    summaryInactive: string;
    summaryCoverage: string;
    summaryCoverageNone: string;
    summaryNotCovered: string;
    droppedBySummary: string;
    droppedByBudget: string;
    memoryTitle: string;
    memoryDesc: string;
    memoryActive: string;
    memoryInactive: string;
    authorTitle: string;
    authorDepthDesc: string;
    authorGlobalDesc: string;
    authorNone: string;
    authorDepthLabel: string;
    authorUnused: string;
    historyTitle: string;
    historyDesc: string;
    slidingWindowActive: string;
    allHistoryFits: string;
  };
  messagesTab: {
    header: string;
    inWindow: string;
    searchPlaceholder: string;
    boundaryAlert: string;
    inContextBadge: string;
    truncatedBadge: string;
    inSummaryBadge: string;
    notCoveredBadge: string;
    emptyMessages: string;
    tokLabel: string;
  };
  modulesTab: {
    loreTitle: string;
    loreSystemPlacement: string;
    loreScenarioPlacement: string;
    loreNone: string;
    entryUntitled: string;
    triggerWords: string;
    secondaryWords: string;
    loreDropped: string;
    loreDropBudget: string;
    loreDropCap: string;
    loreDropEmpty: string;
    stickyNote: string;
    memoryTitle: string;
    memoryPsychology: string;
    memoryUserProfile: string;
    memoryNone: string;
    topicsTitle: string;
    topicsEmpty: string;
    diaryTitle: string;
    diaryEmpty: string;
  };
  rawTab: {
    searchPlaceholder: string;
    clearSearch: string;
    promptNotReady: string;
    viewStructured: string;
    viewChatMl: string;
    viewJson: string;
    viewRaw: string;
    simToggle: string;
    simActive: string;
    simInputPlaceholder: string;
    simDirectorPlaceholder: string;
    simReset: string;
    systemMessageTitle: string;
    systemMessageDesc: string;
    historyTurnsTitle: string;
    historyTurnsDesc: string;
    finalTurnTitle: string;
    finalTurnDesc: string;
    copyBlock: string;
    copyJson: string;
    copyChatMl: string;
    copyAll: string;
    copyRaw: string;
    copied: string;
    expandAll: string;
    collapseAll: string;
    filterAll: string;
    filterSystem: string;
    filterHistory: string;
    filterFinal: string;
    messagesCount: string;
    tokensCount: string;
    injectedAtDepth: string;
    scenarioEventBadge: string;
    directorDirectiveBadge: string;
    noMatches: string;
    wireFormatNote: string;
    totalMessages: string;
    systemTokens: string;
    historyTokens: string;
    finalTokens: string;
    totalTokens: string;
    inContextTurns: string;
  };
  promptTab: {
    blockTokens: string;
    turnLabel: string;
    roleSystem: string;
    roleUser: string;
    roleAssistant: string;
    blocksTitle: string;
    turnsTitle: string;
    emptyBlocks: string;
    copyPrompt: string;
    assemblyFailed: string;
    noCharacter: string;
    blockTitles: {
      system: string;
      character: string;
      lore: string;
      summary: string;
      persona: string;
      author: string;
      state: string;
      memory: string;
      tools: string;
      examples?: string;
      scenario?: string;
    };
    blockDescriptions: {
      system: string;
      character: string;
      lore: string;
      summary: string;
      persona: string;
      author: string;
      state: string;
      memory: string;
      tools: string;
      examples?: string;
      scenario?: string;
    };
  };
  footer: {
    infoNote: string;
    close: string;
    toastCopied: string;
  };
}
export const ruModalContext: ModalContextTranslations = {
  title: 'Инспектор контекста и сборки промпта',
  activeContext: 'Активный контекст:',
  approxHint: 'Приблизительная оценка: блоки токенизируются отдельно и сумма может отличаться от размера полного запроса после применения шаблона чата.',
  unlimited: '∞ (Безлимит)',
  percentFilled: '{percent}% заполнено',
  freeTokens: 'Свободно: {count}',
  reserveShort: 'резерв',
  reserveHint: 'Зарезервировано под ответ модели: {count} токенов. Это свободное место, а не потраченный контекст.',
  contextSourceUser: 'лимит: из настроек',
  contextSourceModel: 'лимит: из модели',
  contextSourceFallback: 'лимит: по умолчанию',
  contextSourceUnlimited: 'без лимита',
  contextSourceHint: 'Источник лимита контекста: {source}',
  truncationAlert: {
    prefix: 'История диалога динамически усечена:',
    body: 'В контекст вошли последние {kept} из {total} сообщений ({fitted} из {totalTokens} tok). Старые реплики отсечены для непревышения лимита модели.',
  },
  tooltips: {
    system: 'Системный промпт и карта ({tokens} tok)',
    persona: 'Персона пользователя ({tokens} tok)',
    lore: 'Активный лорбук ({tokens} tok)',
    summary: 'Саммари чата ({tokens} tok)',
    memory: 'Soul Memory & RAG ({tokens} tok)',
    tools: 'Инструменты ({tokens} tok)',
    author: "Author's Note ({tokens} tok)",
    state: 'Состояние и переменные ({tokens} tok)',
    history: 'История в контексте ({tokens} tok)',
  },
  pills: {
    system: 'Системный:',
    persona: 'Персона:',
    lore: 'Лорбук:',
    articlesCount: '({count} ст.)',
    summary: 'Саммари:',
    memory: 'Soul Memory:',
    tools: 'Инструменты:',
    author: "Author's Note:",
    state: 'Состояние:',
    history: 'История:',
    reserve: 'Резерв ответа:',
  },
  tabs: {
    overview: 'Сводка и бюджет',
    messages: 'Сообщения',
    modules: 'Триггеры и память',
    raw: 'Итоговый промпт',
    lastRequest: 'Последний запрос',
  },
  overviewCards: {
    systemTitle: 'Системный промпт',
    systemDesc: 'Карточка {name}, инструкции поведения, стиль и правила ролевой игры.',
    presetLabel: 'Пресет: {preset}',
    personaTitle: 'Персона игрока',
    personaDesc: 'Профиль пользователя: {name}. {desc}',
    personaNoDesc: 'Описание отсутствует.',
    personaLabel: 'Персона: {name}',
    loreTitle: 'Сработавший лор',
    loreDesc: 'В текущий контекст внедрено {count} записей лорбука по различным условиям активации.',
    loreActiveCount: 'Записей активно: {count}',
    loreBudget: 'Бюджет: {used}/{budget} токенов · отсечено: {dropped}',
    summaryTitle: 'Саммари чата',
    summaryDesc: 'Сжатая предыстория диалога: «{content}...»',
    summaryActive: 'Саммари в контексте',
    summaryInactive: 'Саммари отсутствует',
    summaryCoverage: 'Покрывает до сообщения #{seq} из {total}',
    summaryCoverageNone: 'Покрытие: саммари пока пустое',
    summaryNotCovered: 'Не покрыто саммари: {count}',
    droppedBySummary: 'Убрано из промпта (покрыто саммари): {count}',
    droppedByBudget: 'Убрано из промпта (не влезает в контекст): {count}',
    memoryTitle: 'Soul Memory & RAG',
    memoryDesc: 'Когнитивный кэш психологии, дневники и найденные нейросетевые эпизоды глубокой памяти.',
    memoryActive: 'Память активна',
    memoryInactive: 'Память не задействована',
    authorTitle: 'Заметка автора',
    authorDepthDesc: 'Вставка на глубине depth: {depth}: «{content}...»',
    authorGlobalDesc: 'Глобальная заметка: «{content}...»',
    authorNone: 'Заметка автора не задана.',
    authorDepthLabel: 'Глубина: {depth}',
    authorUnused: 'Не используется',
    historyTitle: 'История в контексте',
    historyDesc: 'Помещается {kept} из {total} сообщений диалога.',
    slidingWindowActive: '⚠️ Скользящее окно активно',
    allHistoryFits: 'Вся история поместилась',
  },
  messagesTab: {
    header: 'Показаны все сообщения текущего чата ({count}). Сообщения с меткой 🟢 передаются в модель.',
    inWindow: 'В окне: {count} сообщ.',
    searchPlaceholder: 'Поиск по сообщениям…',
    boundaryAlert: '--- ГРАНИЦА КОНТЕКСТА: ВСЕ СООБЩЕНИЯ НИЖЕ ПЕРЕДАЮТСЯ В НЕЙРОСЕТЬ ---',
    inContextBadge: 'В контексте',
    truncatedBadge: 'Отсечено',
    inSummaryBadge: 'В саммари',
    notCoveredBadge: 'Не покрыто',
    emptyMessages: 'Сообщений в этом чате пока нет.',
    tokLabel: 'tok',
  },
  modulesTab: {
    loreTitle: 'Сработавшие записи лорбука ({count})',
    loreSystemPlacement: 'Лорбук (System Placement)',
    loreScenarioPlacement: 'Лорбук (Scenario / User Placement)',
    loreNone: 'Для текущего контекста и реплик ключевые слова лорбука не сработали.',
    entryUntitled: 'Без названия',
    triggerWords: 'Триггер: {words}',
    secondaryWords: 'Вторичные: {words}',
    loreDropped: 'Не поместилось в память: {n}',
    loreDropBudget: 'не хватило бюджета',
    loreDropCap: 'лимит записей',
    loreDropEmpty: 'пустой текст',
    stickyNote: 'повтор по sticky',
    memoryTitle: 'Soul Memory: Кэш психологии и RAG',
    memoryPsychology: 'Психология и когнитивный кэш',
    memoryUserProfile: 'Профиль и история отношений',
    memoryNone: 'Блоки долгосрочной памяти Soul Memory для этого персонажа пока пусты.',
    topicsTitle: 'Эпизоды памяти ({count})',
    topicsEmpty: 'Эпизодов пока нет — они появятся после осмысления.',
    diaryTitle: 'Дневник ({count})',
    diaryEmpty: 'Записей дневника пока нет.',
  },
  rawTab: {
    searchPlaceholder: 'Поиск по итоговой сборке промпта...',
    clearSearch: 'Очистить',
    promptNotReady: 'Отправленный запрос пока недоступен',
    viewStructured: 'Структура блоков',
    viewChatMl: 'ChatML разметка',
    viewJson: 'JSON Payload',
    viewRaw: 'Сплошной текст',
    simToggle: 'Тестовый ввод сообщения',
    simActive: 'Симуляция активна',
    simInputPlaceholder: 'Введите тестовый текст реплики для проверки макросов и финальной сборки...',
    simDirectorPlaceholder: 'Директива режиссёра [DIRECTOR]...',
    simReset: 'Сбросить',
    systemMessageTitle: 'Системный промпт (role: system)',
    systemMessageDesc: 'Объединённый системный блок из инструкций пресета, карточки персонажа, лорбука и памяти',
    historyTurnsTitle: 'История сообщений (в контексте)',
    historyTurnsDesc: 'Реплики диалога, отобранные алгоритмом скользящего окна под лимит токенов',
    finalTurnTitle: 'Финальный запрос пользователя (role: user)',
    finalTurnDesc: 'Пользовательский ввод с подставленными макросами, директивой режиссёра и триггерами сценария',
    copyBlock: 'Скопировать блок',
    copyJson: 'Скопировать JSON',
    copyChatMl: 'Скопировать ChatML',
    copyAll: 'Скопировать всё',
    copyRaw: 'Скопировать текст',
    copied: 'Скопировано!',
    expandAll: 'Развернуть все',
    collapseAll: 'Свернуть все',
    filterAll: 'Все части',
    filterSystem: 'Системные блоки',
    filterHistory: 'История диалога',
    filterFinal: 'Финальный запрос',
    messagesCount: '{count} сообщ.',
    tokensCount: '{count} tok',
    injectedAtDepth: 'Заметка автора на глубине depth={depth}',
    scenarioEventBadge: 'Событие сценария',
    directorDirectiveBadge: 'Директива режиссёра',
    noMatches: 'Ничего не найдено по вашему поисковому запросу.',
    wireFormatNote: 'Точный массив сообщений, отправляемый на вход языковой модели при запросе генерации.',
    totalMessages: 'Всего сообщений:',
    systemTokens: 'Системный блок:',
    historyTokens: 'История:',
    finalTokens: 'Финальный ввод:',
    totalTokens: 'Итоговый промпт:',
    inContextTurns: 'Реплик в контексте:',
  },
  promptTab: {
    blockTokens: '~{count} tok',
    turnLabel: 'Реплика {n}',
    roleSystem: 'system',
    roleUser: 'user',
    roleAssistant: 'assistant',
    blocksTitle: 'Системные блоки (по порядку сборки)',
    turnsTitle: 'История и финальный запрос',
    emptyBlocks: 'Блоков пока нет — промпт ещё не собран.',
    copyPrompt: 'Скопировать точный ChatML',
    assemblyFailed: 'Сборка промпта не удалась:',
    noCharacter: 'Нет активного персонажа — откройте чат персонажа.',
    blockTitles: {
      system: 'Системный пресет',
      character: 'Карточка персонажа',
      lore: 'Лорбук',
      summary: 'Саммари истории',
      persona: 'Персона игрока',
      author: 'Заметки автора',
      state: 'Состояние и переменные',
      memory: 'Soul Memory & RAG',
      tools: 'Инструменты',
      examples: 'Примеры диалогов',
      scenario: 'Сценарий и обстановка',
    },
    blockDescriptions: {
      system: 'Базовые правила повествования и шаблон генерации',
      character: 'Личность, описание, сценарий и атрибуты персонажа',
      lore: 'Активированные записи лорбука',
      summary: 'Сжатая память о прошедших ключевых событиях',
      persona: 'Описание и профиль пользователя',
      author: 'Глобальные и контекстные авторские указания',
      state: 'Инструкции отслеживания переменных и JSON схема',
      memory: 'Психологический срез и воспоминания глубокой памяти',
      tools: 'Доступные функции (function calling) и их описания',
      examples: 'Примеры реплик и манеры общения персонажа',
      scenario: 'Текущая ситуация, окружение и контекст сцены',
    },
  },
  footer: {
    infoNote: 'Все показатели рассчитываются 1:1 в точном соответствии с модулем сборки итогового промпта.',
    close: 'Закрыть инспектор',
    toastCopied: 'Сборка промпта скопирована в буфер',
  },
};
export const enModalContext: ModalContextTranslations = {
  title: 'Context & Prompt Assembly Inspector',
  activeContext: 'Active Context:',
  approxHint: 'Approximate estimate: blocks are tokenized separately and the sum may differ from the full formatted request size.',
  unlimited: '∞ (Unlimited)',
  percentFilled: '{percent}% filled',
  freeTokens: 'Free: {count}',
  reserveShort: 'reserve',
  reserveHint: 'Reserved for the model answer: {count} tokens. This is free space, not a spent context.',
  contextSourceUser: 'limit: from settings',
  contextSourceModel: 'limit: from the model',
  contextSourceFallback: 'limit: default',
  contextSourceUnlimited: 'no limit',
  contextSourceHint: 'Context limit source: {source}',
  truncationAlert: {
    prefix: 'Chat history dynamically truncated:',
    body: 'Included the most recent {kept} of {total} messages ({fitted} of {totalTokens} tok). Older turns trimmed to stay within model context limit.',
  },
  tooltips: {
    system: 'System prompt and card ({tokens} tok)',
    persona: 'User persona ({tokens} tok)',
    lore: 'Active lorebook ({tokens} tok)',
    summary: 'Chat summary ({tokens} tok)',
    memory: 'Soul Memory & RAG ({tokens} tok)',
    tools: 'Tools ({tokens} tok)',
    author: "Author's Note ({tokens} tok)",
    state: 'State and variables ({tokens} tok)',
    history: 'History in context ({tokens} tok)',
  },
  pills: {
    system: 'System:',
    persona: 'Persona:',
    lore: 'Lorebook:',
    articlesCount: '({count} entries)',
    summary: 'Summary:',
    memory: 'Soul Memory:',
    tools: 'Tools:',
    author: "Author's Note:",
    state: 'State:',
    history: 'History:',
    reserve: 'Reply reserve:',
  },
  tabs: {
    overview: 'Summary & Budget',
    messages: 'Messages',
    modules: 'Triggers & Memory',
    raw: 'Final Prompt',
    lastRequest: 'Last Request',
  },
  overviewCards: {
    systemTitle: 'System Prompt',
    systemDesc: 'Character card for {name}, behavioral instructions, style and roleplay rules.',
    presetLabel: 'Preset: {preset}',
    personaTitle: 'User Persona',
    personaDesc: 'User profile: {name}. {desc}',
    personaNoDesc: 'No description provided.',
    personaLabel: 'Persona: {name}',
    loreTitle: 'Active Lore',
    loreDesc: 'Embedded {count} world lore entries into context.',
    loreActiveCount: 'Active entries: {count}',
    loreBudget: 'Budget: {used}/{budget} tokens · dropped: {dropped}',
    summaryTitle: 'Chat Summary',
    summaryDesc: 'Compressed dialogue backstory: "{content}..."',
    summaryActive: 'Summary in context',
    summaryInactive: 'No summary',
    summaryCoverage: 'Covers up to message #{seq} of {total}',
    summaryCoverageNone: 'Coverage: summary is still empty',
    summaryNotCovered: 'Not covered by summary: {count}',
    droppedBySummary: 'Removed from the prompt (covered by the summary): {count}',
    droppedByBudget: 'Removed from the prompt (does not fit the context): {count}',
    memoryTitle: 'Soul Memory & RAG',
    memoryDesc: 'Cognitive psychology cache, diaries, and deep neural retrieved memories.',
    memoryActive: 'Memory active',
    memoryInactive: 'Memory not used',
    authorTitle: "Author's Note",
    authorDepthDesc: 'Inserted at depth: {depth}: "{content}..."',
    authorGlobalDesc: 'Global note: "{content}..."',
    authorNone: "Author's note is not set.",
    authorDepthLabel: 'Depth: {depth}',
    authorUnused: 'Not used',
    historyTitle: 'History in Context',
    historyDesc: 'Fitting {kept} of {total} conversation messages.',
    slidingWindowActive: '⚠️ Sliding window active',
    allHistoryFits: 'All history fits in context',
  },
  messagesTab: {
    header: 'Showing all messages of current chat ({count}). Messages with 🟢 are passed to model.',
    inWindow: 'In window: {count} msgs',
    searchPlaceholder: 'Search messages…',
    boundaryAlert: '--- CONTEXT BOUNDARY: ALL MESSAGES BELOW ARE FED TO LLM ---',
    inContextBadge: 'In Context',
    truncatedBadge: 'Truncated',
    inSummaryBadge: 'In Summary',
    notCoveredBadge: 'Not Covered',
    emptyMessages: 'No messages in this chat yet.',
    tokLabel: 'tok',
  },
  modulesTab: {
    loreTitle: 'Active Lorebook Entries ({count})',
    loreSystemPlacement: 'Lorebook (System Placement)',
    loreScenarioPlacement: 'Lorebook (Scenario / User Placement)',
    loreNone: 'No lorebook entries were triggered by keywords.',
    entryUntitled: 'Untitled',
    triggerWords: 'Triggered by: {words}',
    secondaryWords: 'Secondary: {words}',
    loreDropped: 'Did not fit into memory: {n}',
    loreDropBudget: 'over budget',
    loreDropCap: 'entry cap',
    loreDropEmpty: 'empty text',
    stickyNote: 'sticky repeat',
    memoryTitle: 'Soul Memory: Psychology Cache & RAG',
    memoryPsychology: 'Psychology & Cognitive Cache',
    memoryUserProfile: 'Profile & Relationship History',
    memoryNone: 'Soul Memory long-term memory blocks are currently empty for this character.',
    topicsTitle: 'Memory Episodes ({count})',
    topicsEmpty: 'No episodes yet — they appear after consolidation.',
    diaryTitle: 'Diary ({count})',
    diaryEmpty: 'No diary entries yet.',
  },
  rawTab: {
    searchPlaceholder: 'Search in final assembled prompt...',
    clearSearch: 'Clear',
    promptNotReady: 'No outgoing request is available yet',
    viewStructured: 'Structured Blocks',
    viewChatMl: 'ChatML Markup',
    viewJson: 'JSON Payload',
    viewRaw: 'Plain Text',
    simToggle: 'Test message simulation',
    simActive: 'Simulation active',
    simInputPlaceholder: 'Type a test message to preview macro resolution and prompt assembly...',
    simDirectorPlaceholder: 'Director directive [DIRECTOR]...',
    simReset: 'Reset',
    systemMessageTitle: 'System Prompt (role: system)',
    systemMessageDesc: 'Merged system message compiled from preset instructions, character card, lorebook, and memory',
    historyTurnsTitle: 'Conversation History (In Context)',
    historyTurnsDesc: 'Dialogue turns retained by sliding window token budgeting algorithm',
    finalTurnTitle: 'Final User Request (role: user)',
    finalTurnDesc: 'Composed user payload with resolved macros, director directive, and scenario triggers',
    copyBlock: 'Copy block',
    copyJson: 'Copy JSON',
    copyChatMl: 'Copy ChatML',
    copyAll: 'Copy All',
    copyRaw: 'Copy Text',
    copied: 'Copied!',
    expandAll: 'Expand all',
    collapseAll: 'Collapse all',
    filterAll: 'All parts',
    filterSystem: 'System blocks',
    filterHistory: 'History turns',
    filterFinal: 'Final turn',
    messagesCount: '{count} msgs',
    tokensCount: '{count} tok',
    injectedAtDepth: "Author's note at depth={depth}",
    scenarioEventBadge: 'Scenario Event',
    directorDirectiveBadge: 'Director Directive',
    noMatches: 'No content matching your search query was found.',
    wireFormatNote: 'The exact message array transmitted directly to the LLM upon generation.',
    totalMessages: 'Total Messages:',
    systemTokens: 'System Block:',
    historyTokens: 'History:',
    finalTokens: 'Final Input:',
    totalTokens: 'Total Prompt:',
    inContextTurns: 'Turns in context:',
  },
  promptTab: {
    blockTokens: '~{count} tok',
    turnLabel: 'Turn {n}',
    roleSystem: 'system',
    roleUser: 'user',
    roleAssistant: 'assistant',
    blocksTitle: 'System blocks (assembly order)',
    turnsTitle: 'History & final request',
    emptyBlocks: 'No blocks yet — prompt is not assembled.',
    copyPrompt: 'Copy exact ChatML',
    assemblyFailed: 'Prompt assembly failed:',
    noCharacter: 'No active character — open a character chat.',
    blockTitles: {
      system: 'System Preset',
      character: 'Character Card',
      lore: 'Lorebook',
      summary: 'Story Summary',
      persona: 'User Persona',
      author: 'Author Notes',
      state: 'State & Variables',
      memory: 'Soul Memory & RAG',
      tools: 'Tools',
      examples: 'Example Dialogue',
      scenario: 'Scenario & Setting',
    },
    blockDescriptions: {
      system: 'Core storytelling rules and generation template',
      character: 'Personality, bio, scenario, and character attributes',
      lore: 'Activated world encyclopedia entries',
      summary: 'Compressed memory of key historical events',
      persona: 'User profile and identity description',
      author: 'Global and session author instructions',
      state: 'State variable tracking instructions and JSON schema',
      memory: 'Psychological profile and deep memory recall episodes',
      tools: 'Available functions (function calling) and their descriptions',
      examples: 'Dialogue examples and speech style guidance',
      scenario: 'Current situation, surroundings, and scene context',
    },
  },
  footer: {
    infoNote: 'All metrics are calculated 1:1 according to the prompt-engine assembly.',
    close: 'Close Inspector',
    toastCopied: 'Assembled prompt copied to clipboard',
  },
};
