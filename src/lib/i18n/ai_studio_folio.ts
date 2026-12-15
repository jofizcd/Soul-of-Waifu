export interface AiStudioFolioTranslations {
  desk: {
    makeKicker: string;
    makeTitle: string;
    makeHint: string;
    flowLibrary: string;
    continueTitle: string;
    clearDrafts: string;
    removeDraft: string;
    deleteOne: string;
    deleteAll: string;
    deleteFailed: string;
    importMany: string;
    dropHere: string;
    continueHint: string;
    emptyDrafts: string;
    progress: string;
    blueprintsTitle: string;
    blueprintsHint: string;
    start: string;
    open: string;
    untitled: string;
    importTitle: string;
    importHint: string;
    importDrop: string;
    libraryCopy: string;
    importAction: string;
    importError: string;
    imported: string;
  };
  workspace: {
    backToDesk: string;
    brief: string;
    draft: string;
    draftLocked: string;
    saved: string;
    saving: string;
    saveError: string;
    contents: string;
    margin: string;
    context: string;
    assist: string;
    settings: string;
    sectionConcept: string;
    sectionFacets: string;
    sectionDetails: string;
    sectionContext: string;
    sectionIdentity: string;
    sectionVoice: string;
    sectionOpening: string;
    sectionExamples: string;
    sectionOutput: string;
    sectionBook: string;
    sectionCoverage: string;
    sectionEntries: string;
    contextLorebook: string;
    contextCharacter: string;
    none: string;
    generation: string;
    provider: string;
    temperature: string;
    maxTokens: string;
    assistProgress: string;
    assistNoIssues: string;
    assistIssues: string;
    briefHint: string;
    draftHint: string;
    untitled: string;
    generatedVersion: string;
    manualVersion: string;
    generatedSectionVersion: string;
    generatedRemainingVersion: string;
    generateSection: string;
    generatingSection: string;
    generateRemaining: string;
    generateRemainingHint: string;
    nothingToGenerate: string;
    reviewHint: string;
    noConcept: string;
    history: string;
    historyEmpty: string;
    historyCreate: string;
    historyRestore: string;
    historyRestored: string;
  };
  activity: {
    title: string;
    progress: string;
    thought: string;
    raw: string;
    close: string;
    empty: string;
  };
  status: {
    activity: string;
    tokens: string;
  };
  command: {
    title: string;
    placeholder: string;
    empty: string;
    generate: string;
    stop: string;
    save: string;
    export: string;
    history: string;
    openEditor: string;
    brief: string;
    draft: string;
    contents: string;
    margin: string;
    hintGenerate: string;
    hintSave: string;
    hintCommand: string;
  };
  issues: {
    missingConcept: string;
    missingName: string;
    missingDescription: string;
    missingFirstMessage: string;
    missingTags: string;
    greetingsShortfall: string;
    missingBookName: string;
    emptyEntries: string;
    entryEmptyContent: string;
    entryNoKeys: string;
    duplicateEntryKey: string;
    missingStageTitle: string;
    missingStageDescription: string;
    missingStageLocation: string;
    missingStageNarration: string;
    emptyStageCast: string;
    clockEmptyName: string;
    clockZeroSegments: string;
    questEmptyName: string;
    npcEmptyName: string;
    choiceEmptyText: string;
  };
  ribbon: {
    concept: string;
    genres: string;
    roles: string;
    tone: string;
    context: string;
    output: string;
    empty: string;
    solo: string;
    party: string;
  };
  blueprint: {
    slowBurnTitle: string;
    slowBurnDescription: string;
    grimdarkTitle: string;
    grimdarkDescription: string;
    intrigueTitle: string;
    intrigueDescription: string;
  };
}

export const ruAiStudioFolio: AiStudioFolioTranslations = {
  desk: {
    makeKicker: 'Новый документ',
    makeTitle: 'Что будем создавать?',
    makeHint: 'Выбери тип, заполни бриф и переходи к черновику. Всё сохраняется автоматически.',
    flowLibrary: 'Библиотека',
    continueTitle: 'Продолжить',
    clearDrafts: 'Очистить список',
    removeDraft: 'Удалить черновик',
    deleteOne: 'Удалить черновик «{name}» и все его версии? Материалы в библиотеке сохранятся.',
    deleteAll: 'Удалить все черновики ({count}) и их версии? Материалы в библиотеке сохранятся.',
    deleteFailed: 'Не удалось удалить черновики',
    importMany: 'Импортировано черновиков — {count}. Откройте их в разделе «Продолжить».',
    dropHere: 'Отпустите файлы для импорта',
    continueHint: 'Черновики сохраняются автоматически.',
    emptyDrafts: 'Пока нет черновиков. Начни с одного из трёх типов выше.',
    progress: '{percent}% готово',
    blueprintsTitle: 'Быстрый старт',
    blueprintsHint: 'Готовые отправные точки для брифа.',
    start: 'Начать',
    open: 'Открыть',
    untitled: 'Без названия',
    importTitle: 'Импорт',
    importHint: 'Загрузи карточку персонажа в JSON или PNG, лорбук или сцену Soul Stage.',
    importDrop: 'Или перетащи JSON, PNG-карточку или .soul_stage сюда',
    libraryCopy: 'Открыть копию из библиотеки',
    importAction: 'Импортировать файл',
    importError: 'Не удалось распознать файл: {error}',
    imported: 'Импортировано: {name}',
  },
  workspace: {
    backToDesk: 'К столу',
    brief: 'Бриф',
    draft: 'Черновик',
    draftLocked: 'Черновик появится после генерации.',
    saved: 'Сохранено',
    saving: 'Сохранение…',
    saveError: 'Ошибка сохранения',
    contents: 'Содержание',
    margin: 'Поля',
    context: 'Контекст',
    assist: 'Проверка',
    settings: 'Настройки',
    sectionConcept: 'Концепт',
    sectionFacets: 'Жанр и роль',
    sectionDetails: 'Детали',
    sectionContext: 'Контекст и вывод',
    sectionIdentity: 'Личность',
    sectionVoice: 'Голос',
    sectionOpening: 'Начало',
    sectionExamples: 'Примеры',
    sectionOutput: 'Вывод',
    sectionBook: 'Книга',
    sectionCoverage: 'Покрытие',
    sectionEntries: 'Записи',
    contextLorebook: 'Лорбук',
    contextCharacter: 'Персонаж',
    none: 'Не выбран',
    generation: 'Генерация',
    provider: 'Провайдер',
    temperature: 'Температура',
    maxTokens: 'Лимит токенов',
    assistProgress: 'Заполнено: {percent}%',
    assistNoIssues: 'Пока без замечаний.',
    assistIssues: 'Замечаний: {count}',
    briefHint: 'Собери бриф, затем переходи к генерации.',
    draftHint: 'Черновик и правки появятся на следующем этапе.',
    untitled: 'Без названия',
    generatedVersion: 'Сгенерировано',
    manualVersion: 'Ручная правка',
    generatedSectionVersion: 'Сгенерированный раздел',
    generatedRemainingVersion: 'Догенерировано',
    generateSection: 'Сгенерировать раздел',
    generatingSection: 'Генерация…',
    generateRemaining: 'Догенерировать пустое',
    generateRemainingHint: 'Заполнит только пустые разделы, не трогая готовые.',
    nothingToGenerate: 'Все разделы уже заполнены.',
    reviewHint: 'Нажми на замечание, чтобы перейти к разделу.',
    noConcept: 'Сначала заполни концепт.',
    history: 'История',
    historyEmpty: 'Версий пока нет.',
    historyCreate: 'Сохранить версию',
    historyRestore: 'Восстановить',
    historyRestored: 'Версия восстановлена.',
  },
  activity: {
    title: 'Генерация',
    progress: 'Прогресс',
    thought: 'Размышления',
    raw: 'Ответ',
    close: 'Закрыть',
    empty: 'Пока пусто.',
  },
  status: {
    activity: 'Активность',
    tokens: 'токенов',
  },
  command: {
    title: 'Команды',
    placeholder: 'Найти действие…',
    empty: 'Ничего не найдено.',
    generate: 'Сгенерировать черновик',
    stop: 'Остановить генерацию',
    save: 'Сохранить в библиотеку',
    export: 'Экспортировать JSON',
    history: 'История версий',
    openEditor: 'Открыть в редакторе',
    brief: 'Перейти к брифу',
    draft: 'Перейти к черновику',
    contents: 'Содержание',
    margin: 'Поля',
    hintGenerate: 'Ctrl/⌘ + Enter',
    hintSave: 'Ctrl/⌘ + S',
    hintCommand: 'Ctrl/⌘ + K',
  },
  issues: {
    missingConcept: 'Не заполнен концепт',
    missingName: 'Нет имени персонажа',
    missingDescription: 'Нет описания',
    missingFirstMessage: 'Нет первого сообщения',
    missingTags: 'Нет тегов',
    greetingsShortfall: 'Приветствий меньше, чем в брифе',
    missingBookName: 'Нет названия лорбука',
    emptyEntries: 'В лорбуке нет записей',
    entryEmptyContent: 'Пустая запись: {name}',
    entryNoKeys: 'У записи нет ключей: {name}',
    duplicateEntryKey: 'Общий ключ: {key}',
    missingStageTitle: 'Нет названия сцены',
    missingStageDescription: 'Нет описания сцены',
    missingStageLocation: 'Не указана стартовая локация',
    missingStageNarration: 'Нет вступительной сцены',
    emptyStageCast: 'Нет персонажей, часов или квестов',
    clockEmptyName: 'У часов нет названия',
    clockZeroSegments: 'У часов нет сегментов',
    questEmptyName: 'У квеста нет названия',
    npcEmptyName: 'У персонажа нет имени',
    choiceEmptyText: 'Пустой выбор',
  },
  ribbon: {
    concept: 'Концепт',
    genres: 'Жанры',
    roles: 'Роли',
    tone: 'Тон',
    context: 'Контекст',
    output: 'Вывод',
    empty: 'Не задано',
    solo: 'Соло',
    party: 'С группой',
  },
  blueprint: {
    slowBurnTitle: 'Slow burn companion',
    slowBurnDescription: 'Тихий роман, секреты и медленное сближение.',
    grimdarkTitle: 'Grimdark faction',
    grimdarkDescription: 'Жёсткая фракция с ценой за лояльность.',
    intrigueTitle: 'Political intrigue',
    intrigueDescription: 'Сцена с властью, clocks и опасными выборами.',
  },
};

export const enAiStudioFolio: AiStudioFolioTranslations = {
  desk: {
    makeKicker: 'New document',
    makeTitle: 'What are we making?',
    makeHint: 'Pick a type, fill in the brief, and move to the draft. Everything saves automatically.',
    flowLibrary: 'Library',
    continueTitle: 'Continue',
    clearDrafts: 'Clear list',
    removeDraft: 'Delete draft',
    deleteOne: 'Delete “{name}” and its draft versions? Library items will be kept.',
    deleteAll: 'Delete all drafts ({count}) and their versions? Library items will be kept.',
    deleteFailed: 'Could not delete drafts',
    importMany: 'Imported {count} drafts. Open them under Continue.',
    dropHere: 'Drop files to import',
    continueHint: 'Drafts are saved automatically.',
    emptyDrafts: 'No drafts yet. Start with one of the three types above.',
    progress: '{percent}% complete',
    blueprintsTitle: 'Quick start',
    blueprintsHint: 'Ready-made starting points for the brief.',
    start: 'Start',
    open: 'Open',
    untitled: 'Untitled',
    importTitle: 'Import',
    importHint: 'Load a character card (JSON or PNG), a lorebook, or a Soul Stage scene.',
    importDrop: 'Or drop a JSON, PNG card, or .soul_stage file here',
    libraryCopy: 'Open a copy from library',
    importAction: 'Import file',
    importError: 'Could not recognise the file: {error}',
    imported: 'Imported: {name}',
  },
  workspace: {
    backToDesk: 'Back to desk',
    brief: 'Brief',
    draft: 'Draft',
    draftLocked: 'The draft appears after generation.',
    saved: 'Saved',
    saving: 'Saving…',
    saveError: 'Save failed',
    contents: 'Contents',
    margin: 'Margin',
    context: 'Context',
    assist: 'Review',
    settings: 'Settings',
    sectionConcept: 'Concept',
    sectionFacets: 'Genre and role',
    sectionDetails: 'Details',
    sectionContext: 'Context and output',
    sectionIdentity: 'Identity',
    sectionVoice: 'Voice',
    sectionOpening: 'Opening',
    sectionExamples: 'Examples',
    sectionOutput: 'Output',
    sectionBook: 'Book',
    sectionCoverage: 'Coverage',
    sectionEntries: 'Entries',
    contextLorebook: 'Lorebook',
    contextCharacter: 'Character',
    none: 'None',
    generation: 'Generation',
    provider: 'Provider',
    temperature: 'Temperature',
    maxTokens: 'Token limit',
    assistProgress: 'Filled: {percent}%',
    assistNoIssues: 'No issues yet.',
    assistIssues: 'Issues: {count}',
    briefHint: 'Build the brief, then move on to generation.',
    draftHint: 'The draft and editing will arrive in the next stage.',
    untitled: 'Untitled',
    generatedVersion: 'Generated',
    manualVersion: 'Manual edit',
    generatedSectionVersion: 'Generated section',
    generatedRemainingVersion: 'Generated remaining',
    generateSection: 'Generate section',
    generatingSection: 'Generating…',
    generateRemaining: 'Generate remaining',
    generateRemainingHint: 'Fills empty sections only and keeps finished work.',
    nothingToGenerate: 'All sections are already filled.',
    reviewHint: 'Click an issue to jump to its section.',
    noConcept: 'Fill in the concept first.',
    history: 'History',
    historyEmpty: 'No versions yet.',
    historyCreate: 'Save version',
    historyRestore: 'Restore',
    historyRestored: 'Version restored.',
  },
  activity: {
    title: 'Generation',
    progress: 'Progress',
    thought: 'Thought',
    raw: 'Response',
    close: 'Close',
    empty: 'Nothing yet.',
  },
  status: {
    activity: 'Activity',
    tokens: 'tokens',
  },
  command: {
    title: 'Commands',
    placeholder: 'Find an action…',
    empty: 'Nothing found.',
    generate: 'Generate draft',
    stop: 'Stop generation',
    save: 'Save to library',
    export: 'Export JSON',
    history: 'Version history',
    openEditor: 'Open in editor',
    brief: 'Go to brief',
    draft: 'Go to draft',
    contents: 'Contents',
    margin: 'Margin',
    hintGenerate: 'Ctrl/⌘ + Enter',
    hintSave: 'Ctrl/⌘ + S',
    hintCommand: 'Ctrl/⌘ + K',
  },
  issues: {
    missingConcept: 'Concept is empty',
    missingName: 'Character name is missing',
    missingDescription: 'Description is missing',
    missingFirstMessage: 'First message is missing',
    missingTags: 'Tags are missing',
    greetingsShortfall: 'Fewer greetings than requested in the brief',
    missingBookName: 'Lorebook name is missing',
    emptyEntries: 'The lorebook has no entries',
    entryEmptyContent: 'Empty entry: {name}',
    entryNoKeys: 'Entry has no keys: {name}',
    duplicateEntryKey: 'Shared key: {key}',
    missingStageTitle: 'Scene title is missing',
    missingStageDescription: 'Scene description is missing',
    missingStageLocation: 'Starting location is missing',
    missingStageNarration: 'Opening narration is missing',
    emptyStageCast: 'No characters, clocks, or quests',
    clockEmptyName: 'Clock has no name',
    clockZeroSegments: 'Clock has no segments',
    questEmptyName: 'Quest has no name',
    npcEmptyName: 'Character has no name',
    choiceEmptyText: 'Empty choice',
  },
  ribbon: {
    concept: 'Concept',
    genres: 'Genres',
    roles: 'Roles',
    tone: 'Tone',
    context: 'Context',
    output: 'Output',
    empty: 'Not set',
    solo: 'Solo',
    party: 'With party',
  },
  blueprint: {
    slowBurnTitle: 'Slow burn companion',
    slowBurnDescription: 'A quiet romance, secrets, and a slow approach.',
    grimdarkTitle: 'Grimdark faction',
    grimdarkDescription: 'A hard faction with a price for loyalty.',
    intrigueTitle: 'Political intrigue',
    intrigueDescription: 'A scene of power, clocks, and dangerous choices.',
  },
};
