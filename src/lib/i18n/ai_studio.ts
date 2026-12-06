export interface AiStudioTranslations {
  title: string;
  subtitle: string;
  cardTitle: string;
  cardDesc: string;
  modes: {
    character: string;
    characterHint: string;
    lorebook: string;
    lorebookHint: string;
    stage: string;
    stageHint: string;
  };
  toolbar: {
    back: string;
    backTooltip: string;
    saveToDb: string;
    saveToDbTooltip: string;
    openInEditor: string;
    openInEditorTooltip: string;
    export: string;
    exportTooltip: string;
    import: string;
    importTooltip: string;
    importedToast: string;
    importErrorToast: string;
    clearDraft: string;
    generating: string;
    generatingDesc: string;
    generate: string;
    cancel: string;
    tokensCount: string;
    exportedToast: string;
  };
  config: {
    title: string;
    provider: string;
    creativity: string;
    creativityLow: string;
    creativityHigh: string;
    concept: string;
    conceptCharPh: string;
    conceptLorePh: string;
    conceptStagePh: string;
    genres: string;
    customGenrePh: string;
    roles: string;
    customRolePh: string;
    worldSetting: string;
    worldSettingPh: string;
    motive: string;
    motivePh: string;
    ageSpecies: string;
    ageSpeciesPh: string;
    appearance: string;
    appearancePh: string;
    backstory: string;
    backstoryPh: string;
    relationship: string;
    relationshipPh: string;
    meeting: string;
    meetingPh: string;
    loreCategories: string;
    loreCategoriesPh: string;
    tone: string;
    detail: string;
    detailBrief: string;
    detailStandard: string;
    detailRich: string;
    greetingsCount: string;
    entriesCount: string;
    entriesCountOption: string;
    difficulty: string;
    difficultyEasy: string;
    difficultyStandard: string;
    difficultyHard: string;
    difficultyDeadly: string;
    soloMode: string;
    clocksToggle: string;
    questsToggle: string;
    linkContext: string;
    linkLorebook: string;
    linkLorebookNone: string;
    linkLorebookPrefix: string;
    linkCharacter: string;
    linkCharacterNone: string;
    linkCharacterPrefix: string;
    addCustom: string;
    maxTokens: string;
    maxTokensAuto: string;
  };
  streaming: {
    title: string;
    liveTokens: string;
    speed: string;
    elapsed: string;
    thoughtTitle: string;
    thoughtTokens: string;
    hideThought: string;
    showThought: string;
    terminalTitle: string;
    parsingFailedTitle: string;
    parsingFailedDesc: string;
    copyRaw: string;
    tryRepair: string;
    rawCopied: string;
    repairedSuccess: string;
    repairFailed: string;
    manualEdit: string;
    applyManualEdit: string;
    cancelManualEdit: string;
  };
  tones: {
    atmospheric: string;
    romantic: string;
    dark: string;
    epic: string;
    playful: string;
    mysterious: string;
  };
  tooltips: {
    provider: string;
    temperature: string;
    maxTokens: string;
    concept: string;
    genres: string;
    addGenre: string;
    roles: string;
    addRole: string;
    detailLevel: string;
    greetingsCount: string;
    linkLorebook: string;
    linkCharacter: string;
    loreEntriesCount: string;
    stageDifficulty: string;
    stageSoloMode: string;
    tone: string;
    generateBtn: string;
    cancelGen: string;
    fieldRewrite: string;
    addTag: string;
    removeTag: string;
    addAltGreeting: string;
    removeAltGreeting: string;
    addVariable: string;
    removeVariable: string;
    copyAvatarPrompt: string;
    addLoreEntry: string;
    removeLoreEntry: string;
    addStageChoice: string;
    removeStageChoice: string;
    addStageClock: string;
    removeStageClock: string;
    addStageQuest: string;
    removeStageQuest: string;
    addStageNpc: string;
    removeStageNpc: string;
    addStageFaction: string;
    removeStageFaction: string;
    addStageAbility: string;
    removeStageAbility: string;
    addStageLocation: string;
    removeStageLocation: string;
    excludeKeys: string;
  };
  draft: {
    emptyTitle: string;
    emptyDesc: string;
    characterTab: string;
    lorebookTab: string;
    stageTab: string;
    rewriteAction: string;
    rewritePromptPh: string;
    rewriteSubmit: string;
    rewriteCancel: string;
    rewriteQuickLonger: string;
    rewriteQuickTense: string;
    rewriteQuickMoreSensory: string;
    rewriteQuickFixGrammar: string;
    char: {
      name: string;
      tagline: string;
      description: string;
      personality: string;
      scenario: string;
      firstMessage: string;
      altGreetings: string;
      addAltGreeting: string;
      examples: string;
      creatorNotes: string;
      tags: string;
      systemPrompt: string;
      addTag: string;
      variables: string;
      addVariable: string;
      avatarPrompt: string;
      copyAvatarPrompt: string;
      avatarPromptCopied: string;
    };
    lore: {
      bookName: string;
      description: string;
      entriesList: string;
      addEntry: string;
      entryName: string;
      keyLabel: string;
      keyPh: string;
      content: string;
      probability: string;
      enabled: string;
      excludeKeyLabel: string;
      excludeKeyPh: string;
      categoryLabel: string;
      orderLabel: string;
      constantLabel: string;
    };
    stage: {
      title: string;
      description: string;
      startingLocation: string;
      worldContext: string;
      gmNarration: string;
      choicesList: string;
      addChoice: string;
      choiceText: string;
      choiceTextPh: string;
      choicePrompt: string;
      choicePromptPh: string;
      choiceDc: string;
      choiceSkill: string;
      clocksList: string;
      addClock: string;
      questsList: string;
      addQuest: string;
      npcsList: string;
      addNpc: string;
      factionsList: string;
      addFaction: string;
      abilitiesList: string;
      addAbility: string;
      locationsList: string;
      addLocation: string;
      rewardLabel: string;
    };
  };
  toasts: {
    fillConcept: string;
    genStarted: string;
    genSuccess: string;
    genError: string;
    genCancelled: string;
    savedChar: string;
    savedLore: string;
    savedStage: string;
    openedInEditor: string;
    rewriteStarted: string;
    rewriteSuccess: string;
    rewriteError: string;
    noDraftToSave: string;
    noDraftToExport: string;
    replaceDraftTitle: string;
    replaceDraftMessage: string;
    replaceDraftConfirm: string;
    replaceDraftCancel: string;
  };
}
export const ruAiStudio: AiStudioTranslations = {
  title: 'RP AI Studio',
  subtitle: 'Генерация персонажей, лорбуков и сцен для Soul Stage',
  cardTitle: 'RP AI Studio',
  cardDesc: 'Генератор персонажей, лорбуков и сцен для Soul Stage.',
  modes: {
    character: 'Персонаж',
    characterHint: 'Полная карточка персонажа',
    lorebook: 'Лорбук',
    lorebookHint: 'Генерация взаимосвязанных записей лорбука',
    stage: 'Сцена Soul Stage',
    stageHint: 'Генерация полностью заполненной сцены для Soul Stage',
  },
  toolbar: {
    back: 'Назад',
    backTooltip: 'Вернуться в меню Мастерской',
    saveToDb: 'Сохранить в базу',
    saveToDbTooltip: 'Сохранить созданный ассет напрямую в библиотеку Soul of Waifu',
    openInEditor: 'Открыть в Редакторе',
    openInEditorTooltip: 'Передать черновик в соответствующий редактор для ручной доводки',
    export: 'Экспорт',
    exportTooltip: 'Скачать ассет в виде JSON файла на диск',
    import: 'Импорт',
    importTooltip: 'Загрузить JSON файл ассета или сцены в студию',
    importedToast: 'Успешно импортирован ассет {file}',
    importErrorToast: 'Ошибка импорта JSON: {error}',
    clearDraft: 'Очистить черновик',
    generating: 'Генерация...',
    generatingDesc: 'Модель {provider} формирует структурированный черновик. Это займет несколько секунд...',
    generate: 'Сгенерировать',
    cancel: 'Остановить',
    tokensCount: 'Токены черновика',
    exportedToast: 'Экспортирован файл {file}',
  },
  config: {
    title: 'Конфигурация генерации',
    provider: 'LLM Провайдер',
    creativity: 'Креативность (Температура)',
    creativityLow: 'Точно',
    creativityHigh: 'Креативно',
    concept: 'Идея и концепт',
    conceptCharPh: 'Опишите персонажа: кто он, его роль, атмосфера, ключевые черты характера и цель...',
    conceptLorePh: 'Опишите вселенную: тему мира, магическую систему, конфликты фракций и законы...',
    conceptStagePh: 'Опишите приключение: локацию, непосредственную угрозу, цель миссии и атмосферу...',
    genres: 'Жанры и сеттинг',
    customGenrePh: 'Свой жанр...',
    roles: 'Архетип / Роль',
    customRolePh: 'Свой архетип...',
    worldSetting: 'Мир / Окружение',
    worldSettingPh: 'Название мира, эпоха или специфика окружения...',
    motive: 'Мотив / Цель',
    motivePh: 'Чего персонаж хочет и почему...',
    ageSpecies: 'Возраст и вид',
    ageSpeciesPh: 'Например: 24 года, человек / эльф / андроид...',
    appearance: 'Внешность',
    appearancePh: 'Одежда, причёска, особые приметы...',
    backstory: 'Предыстория',
    backstoryPh: 'Ключевые события до встречи с пользователем...',
    relationship: 'Отношения с пользователем',
    relationshipPh: 'Кем они друг другу являются, что их связывает...',
    meeting: 'Первая встреча',
    meetingPh: 'Как персонаж и пользователь познакомились...',
    loreCategories: 'Категории лора',
    loreCategoriesPh: 'Factions, Locations, Magic...',
    tone: 'Тональность повествования',
    detail: 'Детализация',
    detailBrief: 'Кратко',
    detailStandard: 'Стандарт',
    detailRich: 'Богато',
    greetingsCount: 'Приветствия',
    entriesCount: 'Записей лора',
    entriesCountOption: '{count} записей',
    difficulty: 'Сложность проверок DC',
    difficultyEasy: 'Лёгкая (DC 10-12)',
    difficultyStandard: 'Стандартная (DC 13-15)',
    difficultyHard: 'Высокая (DC 16-18)',
    difficultyDeadly: 'Смертельная (DC 19+)',
    soloMode: 'Режим соло-квеста',
    clocksToggle: 'Включить Danger Clocks',
    questsToggle: 'Сгенерировать квесты',
    linkContext: 'Сквозная привязка контекста',
    linkLorebook: 'Привязать лорбук мира',
    linkLorebookNone: 'Без привязки лорбука',
    linkLorebookPrefix: 'Лорбук: ',
    linkCharacter: 'Привязать персонажа',
    linkCharacterNone: 'Без привязки персонажа',
    linkCharacterPrefix: 'Персонаж: ',
    addCustom: 'Добавить',
    maxTokens: 'Лимит токенов',
    maxTokensAuto: 'Авто (из настроек)',
  },
  streaming: {
    title: 'Генерация в реальном времени',
    liveTokens: 'Сгенерировано токенов:',
    speed: 'Скорость:',
    elapsed: 'Время:',
    thoughtTitle: 'Ход рассуждений модели',
    thoughtTokens: 'токенов мысли',
    hideThought: 'Свернуть размышления',
    showThought: 'Показать размышления',
    terminalTitle: 'Поток JSON данных',
    parsingFailedTitle: 'Ошибка структуры JSON ответа',
    parsingFailedDesc: 'Модель выдала некорректный JSON. Вы можете скопировать сырой ответ, попробовать авто-восстановление или отредактировать вручную.',
    copyRaw: 'Скопировать сырой ответ',
    tryRepair: 'Повторить авто-исправление',
    rawCopied: 'Сырой ответ скопирован в буфер обмена',
    repairedSuccess: 'Структура успешно восстановлена!',
    repairFailed: 'Не удалось восстановить JSON. Проверьте сырой текст.',
    manualEdit: 'Ручная правка JSON',
    applyManualEdit: 'Применить JSON',
    cancelManualEdit: 'Отмена',
  },
  tones: {
    atmospheric: 'Атмосферный и глубокий',
    romantic: 'Тёплый и романтичный',
    dark: 'Мрачный и напряжённый',
    epic: 'Эпический и героический',
    playful: 'Игривый и лёгкий',
    mysterious: 'Таинственный и мистический',
  },
  tooltips: {
    provider: 'Выбор активной нейросети или локального движка для генерации ассета',
    temperature: 'Степень случайности и фантазии модели (низкая — строго по фактам, высокая — более творческая)',
    maxTokens: 'Максимальный объём ответа. Рекомендуется от 4000 для полных карточек и лорбуков.',
    concept: 'Главная творческая идея или фабула, на основе которой нейросеть выстроит весь контент',
    genres: 'Жанровые теги, задающие стилистику и правила мира',
    addGenre: 'Добавить собственный жанровый тег в список',
    roles: 'Характерные архетипы и амплуа персонажа',
    addRole: 'Добавить собственный архетип в список',
    detailLevel: 'Глубина проработки описания, психологии и деталей карточки',
    greetingsCount: 'Количество альтернативных приветствий для разных сценариев начала диалога',
    linkLorebook: 'Внедрить записи выбранного лорбука в контекст генерации персонажа',
    linkCharacter: 'Привязать создаваемый мир или сцену к конкретному персонажу',
    loreEntriesCount: 'Количество генерируемых связанных статей лорбука',
    stageDifficulty: 'Базовая сложность проверок навыков для бросков кубиков d20',
    stageSoloMode: 'Одиночное текстовое приключение без обязательного участия спутников',
    tone: 'Общая эмоциональная окраска и литературный тон повествования',
    generateBtn: 'Запустить генерацию структурированного ассета с помощью выбранной модели',
    cancelGen: 'Прервать текущий процесс генерации',
    fieldRewrite: 'Точечно переписать или улучшить это поле с помощью нейросети по вашей инструкции',
    addTag: 'Добавить новый тег к черновику карточки',
    removeTag: 'Удалить этот тег',
    addAltGreeting: 'Добавить ещё одно альтернативное приветствие',
    removeAltGreeting: 'Удалить это приветствие',
    addVariable: 'Добавить RPG-переменную состояния (число, текст, флаг) в карточку',
    removeVariable: 'Удалить эту переменную',
    copyAvatarPrompt: 'Скопировать промпт для генерации аватара в буфер обмена',
    addLoreEntry: 'Добавить новую статью в лорбук',
    removeLoreEntry: 'Удалить эту статью лорбука',
    addStageChoice: 'Добавить вариант действия для игрока в этой сцене',
    removeStageChoice: 'Удалить этот вариант действия',
    addStageClock: 'Добавить часы опасности для отслеживания нарастающей угрозы',
    removeStageClock: 'Удалить эти часы опасности',
    addStageQuest: 'Добавить сюжетную задачу или квест в сцену',
    removeStageQuest: 'Удалить этот квест',
    addStageNpc: 'Добавить NPC, присутствующего в сцене',
    removeStageNpc: 'Удалить этого NPC',
    addStageFaction: 'Добавить фракцию в сцену',
    removeStageFaction: 'Удалить эту фракцию',
    addStageAbility: 'Добавить стартовую способность',
    removeStageAbility: 'Удалить эту способность',
    addStageLocation: 'Добавить локацию на карту мира',
    removeStageLocation: 'Удалить эту локацию',
    excludeKeys: 'Слова и фразы, блокирующие активацию записи (отсечение ложных срабатываний)',
  },
  draft: {
    emptyTitle: 'Черновик пуст',
    emptyDesc: 'Заполните параметры в левой колонке и нажмите «Сгенерировать», чтобы создать ассет с нуля.',
    characterTab: 'Карточка персонажа',
    lorebookTab: 'Записи лорбука',
    stageTab: 'Сценарий Soul Stage',
    rewriteAction: 'ИИ Доработка',
    rewritePromptPh: 'Укажите инструкцию (например: "сделай диалог более язвительным")...',
    rewriteSubmit: 'Применить рерайт',
    rewriteCancel: 'Отмена',
    rewriteQuickLonger: 'Подробнее',
    rewriteQuickTense: 'Мрачнее и напряжённее',
    rewriteQuickMoreSensory: 'Больше чувств и деталей',
    rewriteQuickFixGrammar: 'Улучшить стиль',
    char: {
      name: 'Имя персонажа',
      tagline: 'Атмосферный титул / слоган',
      description: 'Внешность и описание',
      personality: 'Характер и психология',
      scenario: 'Сценарий и окружение',
      firstMessage: 'Первое сообщение',
      altGreetings: 'Альтернативные приветствия',
      addAltGreeting: '+ Приветствие',
      examples: 'Диалоги-примеры',
      creatorNotes: 'Заметки автора',
      tags: 'Теги',
      systemPrompt: 'Системный промпт',
      addTag: '+ Добавить тег',
      variables: 'RPG Переменные состояния SoW',
      addVariable: '+ Добавить переменную',
      avatarPrompt: 'Промпт для генерации аватара',
      copyAvatarPrompt: 'Скопировать промпт',
      avatarPromptCopied: 'Промпт скопирован в буфер обмена!',
    },
    lore: {
      bookName: 'Название лорбука',
      description: 'Описание лора',
      entriesList: 'Сгенерированные записи мира',
      addEntry: '+ Добавить запись',
      entryName: 'Название записи',
      keyLabel: 'Ключевые слова (через запятую)',
      keyPh: 'слова, которые запускают запись...',
      content: 'Содержимое',
      probability: 'Вероятность',
      enabled: 'Включена',
      excludeKeyLabel: 'Исключающие слова',
      excludeKeyPh: 'слова, отменяющие вызов...',
      categoryLabel: 'Категория',
      orderLabel: 'Приоритет вставки',
      constantLabel: 'Постоянно в контексте',
    },
    stage: {
      title: 'Название сцены',
      description: 'Сводка для Game Master',
      startingLocation: 'Стартовая локация',
      worldContext: 'Контекст и законы мира',
      gmNarration: 'Вводная речь GM',
      choicesList: 'Действия и выборы игрока',
      addChoice: '+ Добавить выбор',
      choiceText: 'Надпись кнопки',
      choiceTextPh: 'Краткое название действия...',
      choicePrompt: 'Текст отыгрыша в чат',
      choicePromptPh: 'Подробное действие/реплика от лица игрока, отправляемое в чат при нажатии...',
      choiceDc: 'Сложность DC',
      choiceSkill: 'Навык',
      clocksList: 'Часы опасности',
      addClock: '+ Добавить часы',
      questsList: 'Квесты и задачи',
      addQuest: '+ Добавить квест',
      npcsList: 'NPC в сцене',
      addNpc: '+ Добавить NPC',
      factionsList: 'Фракции мира',
      addFaction: '+ Добавить фракцию',
      abilitiesList: 'Способности героя',
      addAbility: '+ Добавить способность',
      locationsList: 'Карта локаций',
      addLocation: '+ Добавить локацию',
      rewardLabel: 'Награда:',
    },
  },
  toasts: {
    fillConcept: 'Опишите идею или концепт для генерации',
    genStarted: 'Генерация через {provider}...',
    genSuccess: 'Ассет успешно сгенерирован!',
    genError: 'Ошибка генерации: {error}',
    genCancelled: 'Генерация остановлена',
    savedChar: 'Персонаж «{name}» сохранён в библиотеку!',
    savedLore: 'Лорбук «{name}» сохранён в базу!',
    savedStage: 'Сцена «{name}» сохранена в Soul Stage!',
    openedInEditor: 'Черновик открыт в Редакторе для доводки',
    rewriteStarted: 'Доработка поля «{field}»...',
    rewriteSuccess: 'Поле «{field}» успешно обновлено!',
    rewriteError: 'Ошибка при доработке поля: {error}',
    noDraftToSave: 'Сначала сгенерируйте ассет для текущей вкладки',
    noDraftToExport: 'Нет сгенерированного черновика для экспорта',
    replaceDraftTitle: 'Заменить текущий черновик?',
    replaceDraftMessage: 'В текущем черновике есть несохранённые правки. Новая генерация заменит их полностью.',
    replaceDraftConfirm: 'Сгенерировать заново',
    replaceDraftCancel: 'Отмена',
  },
};
export const enAiStudio: AiStudioTranslations = {
  title: 'RP AI Studio',
  subtitle: 'Character, lorebook, and scene generation for Soul Stage',
  cardTitle: 'RP AI Studio',
  cardDesc: 'Character, lorebook, and scene generator for Soul Stage.',
  modes: {
    character: 'Character',
    characterHint: 'Full character card',
    lorebook: 'Lorebook',
    lorebookHint: 'Generate interconnected lorebook entries',
    stage: 'Soul Stage Scene',
    stageHint: 'Generate a fully populated scene for Soul Stage',
  },
  toolbar: {
    back: 'Back',
    backTooltip: 'Return to the Workshop menu',
    saveToDb: 'Save to Library',
    saveToDbTooltip: 'Save the generated asset directly to the Soul of Waifu library',
    openInEditor: 'Open in Editor',
    openInEditorTooltip: 'Send the draft to the corresponding editor for manual fine-tuning',
    export: 'Export',
    exportTooltip: 'Download the asset as a JSON file to disk',
    import: 'Import',
    importTooltip: 'Load an asset or scene JSON file into the studio',
    importedToast: 'Successfully imported asset {file}',
    importErrorToast: 'JSON import error: {error}',
    clearDraft: 'Clear Draft',
    generating: 'Generating...',
    generatingDesc: 'The {provider} model is composing a structured draft. This will take a few seconds...',
    generate: 'Generate',
    cancel: 'Stop',
    tokensCount: 'Draft Tokens',
    exportedToast: 'Exported file {file}',
  },
  config: {
    title: 'Generation Configuration',
    provider: 'LLM Provider',
    creativity: 'Creativity (Temperature)',
    creativityLow: 'Precise',
    creativityHigh: 'Creative',
    concept: 'Idea & Concept',
    conceptCharPh: 'Describe the character: who they are, their role, the atmosphere, key personality traits, and goals...',
    conceptLorePh: 'Describe the universe: the theme of the world, its magic system, faction conflicts, and laws...',
    conceptStagePh: 'Describe the adventure: the location, the immediate threat, the mission objective, and the atmosphere...',
    genres: 'Genres & Setting',
    customGenrePh: 'Custom genre...',
    roles: 'Archetype / Role',
    customRolePh: 'Custom archetype...',
    worldSetting: 'World / Environment',
    worldSettingPh: 'World name, era, or environment specifics...',
    motive: 'Motive / Goal',
    motivePh: 'What the character wants and why...',
    ageSpecies: 'Age & Species',
    ageSpeciesPh: 'e.g. 24, human / elf / android...',
    appearance: 'Appearance',
    appearancePh: 'Clothes, hair, distinctive features...',
    backstory: 'Backstory',
    backstoryPh: 'Key events before meeting the user...',
    relationship: 'Relationship with the user',
    relationshipPh: 'Who they are to each other, what binds them...',
    meeting: 'First Meeting',
    meetingPh: 'How the character and the user met...',
    loreCategories: 'Lore Categories',
    loreCategoriesPh: 'Factions, Locations, Magic...',
    tone: 'Narrative Tone',
    detail: 'Detail Level',
    detailBrief: 'Brief',
    detailStandard: 'Standard',
    detailRich: 'Rich',
    greetingsCount: 'Greetings',
    entriesCount: 'Lore Entries',
    entriesCountOption: '{count} entries',
    difficulty: 'DC Check Difficulty',
    difficultyEasy: 'Easy (DC 10-12)',
    difficultyStandard: 'Standard (DC 13-15)',
    difficultyHard: 'Hard (DC 16-18)',
    difficultyDeadly: 'Deadly (DC 19+)',
    soloMode: 'Solo Quest Mode',
    clocksToggle: 'Enable Danger Clocks',
    questsToggle: 'Generate Quests',
    linkContext: 'Cross-Asset Context Linking',
    linkLorebook: 'Link World Lorebook',
    linkLorebookNone: 'No lorebook linked',
    linkLorebookPrefix: 'Lorebook: ',
    linkCharacter: 'Link Character',
    linkCharacterNone: 'No character linked',
    linkCharacterPrefix: 'Character: ',
    addCustom: 'Add',
    maxTokens: 'Token Limit',
    maxTokensAuto: 'Auto (from settings)',
  },
  streaming: {
    title: 'Real-Time Generation',
    liveTokens: 'Tokens generated:',
    speed: 'Speed:',
    elapsed: 'Elapsed:',
    thoughtTitle: 'Model Reasoning',
    thoughtTokens: 'thought tokens',
    hideThought: 'Hide reasoning',
    showThought: 'Show reasoning',
    terminalTitle: 'JSON Data Stream',
    parsingFailedTitle: 'JSON Response Structure Error',
    parsingFailedDesc: 'The model returned invalid JSON. You can copy the raw response, try auto-repair, or edit it manually.',
    copyRaw: 'Copy Raw Response',
    tryRepair: 'Retry Auto-Repair',
    rawCopied: 'Raw response copied to clipboard',
    repairedSuccess: 'Structure successfully repaired!',
    repairFailed: 'Failed to repair the JSON. Check the raw text.',
    manualEdit: 'Manual JSON Edit',
    applyManualEdit: 'Apply JSON',
    cancelManualEdit: 'Cancel',
  },
  tones: {
    atmospheric: 'Atmospheric & Deep',
    romantic: 'Warm & Romantic',
    dark: 'Dark & Tense',
    epic: 'Epic & Heroic',
    playful: 'Playful & Light',
    mysterious: 'Mysterious & Mystic',
  },
  tooltips: {
    provider: 'Select the active AI model or local engine used for asset generation',
    temperature: 'The degree of randomness and imagination (low — strictly factual, high — more creative)',
    maxTokens: 'Maximum response length. 4000 or more is recommended for full cards and lorebooks.',
    concept: 'The core creative idea or premise on which the AI will build the entire content',
    genres: 'Genre tags that define the style and rules of the world',
    addGenre: 'Add a custom genre tag to the list',
    roles: 'Characteristic archetypes and personas for the character',
    addRole: 'Add a custom archetype to the list',
    detailLevel: 'How deeply the description, psychology, and card details are elaborated',
    greetingsCount: 'Number of alternative greetings for different dialogue opening scenarios',
    linkLorebook: 'Inject entries from the selected lorebook into the character generation context',
    linkCharacter: 'Link the world or scene being created to a specific character',
    loreEntriesCount: 'Number of interconnected lorebook entries to generate',
    stageDifficulty: 'Base difficulty of skill checks for d20 rolls',
    stageSoloMode: 'A solo text adventure with no required companion participation',
    tone: 'The overall emotional coloring and literary tone of the narrative',
    generateBtn: 'Start generating a structured asset with the selected model',
    cancelGen: 'Abort the current generation process',
    fieldRewrite: 'Selectively rewrite or improve this field with AI based on your instruction',
    addTag: 'Add a new tag to the card draft',
    removeTag: 'Remove this tag',
    addAltGreeting: 'Add another alternative greeting',
    removeAltGreeting: 'Remove this greeting',
    addVariable: 'Add an RPG state variable (number, text, flag) to the card',
    removeVariable: 'Remove this variable',
    copyAvatarPrompt: 'Copy the avatar generation prompt to the clipboard',
    addLoreEntry: 'Add a new entry to the lorebook',
    removeLoreEntry: 'Remove this lorebook entry',
    addStageChoice: 'Add an action option for the player in this scene',
    removeStageChoice: 'Remove this action option',
    addStageClock: 'Add a danger clock to track a growing threat',
    removeStageClock: 'Remove this danger clock',
    addStageQuest: 'Add a story objective or quest to the scene',
    removeStageQuest: 'Remove this quest',
    addStageNpc: 'Add an NPC present in the scene',
    removeStageNpc: 'Remove this NPC',
    addStageFaction: 'Add a faction to the scene',
    removeStageFaction: 'Remove this faction',
    addStageAbility: 'Add a starting ability',
    removeStageAbility: 'Remove this ability',
    addStageLocation: 'Add a location to the world map',
    removeStageLocation: 'Remove this location',
    excludeKeys: 'Words and phrases that block entry activation (filters out false triggers)',
  },
  draft: {
    emptyTitle: 'Draft Is Empty',
    emptyDesc: 'Fill in the settings in the left column and click "Generate" to create an asset from scratch.',
    characterTab: 'Character Card',
    lorebookTab: 'Lorebook Entries',
    stageTab: 'Soul Stage Scenario',
    rewriteAction: 'AI Refine',
    rewritePromptPh: 'Enter an instruction (e.g. "make the dialogue more sarcastic")...',
    rewriteSubmit: 'Apply Rewrite',
    rewriteCancel: 'Cancel',
    rewriteQuickLonger: 'More Detail',
    rewriteQuickTense: 'Darker & Tenser',
    rewriteQuickMoreSensory: 'More Sensory Detail',
    rewriteQuickFixGrammar: 'Improve Style',
    char: {
      name: 'Character Name',
      tagline: 'Atmospheric Title / Tagline',
      description: 'Appearance & Description',
      personality: 'Personality & Psychology',
      scenario: 'Scenario & Setting',
      firstMessage: 'First Message',
      altGreetings: 'Alternative Greetings',
      addAltGreeting: '+ Greeting',
      examples: 'Example Dialogues',
      creatorNotes: 'Creator Notes',
      tags: 'Tags',
      systemPrompt: 'System prompt',
      addTag: '+ Add Tag',
      variables: 'SoW RPG State Variables',
      addVariable: '+ Add Variable',
      avatarPrompt: 'Avatar Generation Prompt',
      copyAvatarPrompt: 'Copy Prompt',
      avatarPromptCopied: 'Prompt copied to clipboard!',
    },
    lore: {
      bookName: 'Lorebook Name',
      description: 'Lore Description',
      entriesList: 'Generated World Entries',
      addEntry: '+ Add Entry',
      entryName: 'Entry Name',
      keyLabel: 'Keywords (comma-separated)',
      keyPh: 'words that trigger the entry...',
      content: 'Content',
      probability: 'Probability',
      enabled: 'Enabled',
      excludeKeyLabel: 'Exclusion Keywords',
      excludeKeyPh: 'words that cancel the trigger...',
      categoryLabel: 'Category',
      orderLabel: 'Insertion Priority',
      constantLabel: 'Always in Context',
    },
    stage: {
      title: 'Scene Title',
      description: 'Game Master Summary',
      startingLocation: 'Starting Location',
      worldContext: 'World Context & Laws',
      gmNarration: 'GM Opening Narration',
      choicesList: 'Player Actions & Choices',
      addChoice: '+ Add Choice',
      choiceText: 'Button Label',
      choiceTextPh: 'Short action name...',
      choicePrompt: 'In-Chat Roleplay Text',
      choicePromptPh: 'A detailed action or line spoken as the player, sent to the chat when clicked...',
      choiceDc: 'DC Difficulty',
      choiceSkill: 'Skill',
      clocksList: 'Danger Clocks',
      addClock: '+ Add Clock',
      questsList: 'Quests & Objectives',
      addQuest: '+ Add Quest',
      npcsList: 'Scene NPCs',
      addNpc: '+ Add NPC',
      factionsList: 'World Factions',
      addFaction: '+ Add Faction',
      abilitiesList: 'Hero Abilities',
      addAbility: '+ Add Ability',
      locationsList: 'Location Map',
      addLocation: '+ Add Location',
      rewardLabel: 'Reward:',
    },
  },
  toasts: {
    fillConcept: 'Describe an idea or concept for generation',
    genStarted: 'Generating via {provider}...',
    genSuccess: 'Asset generated successfully!',
    genError: 'Generation error: {error}',
    genCancelled: 'Generation stopped',
    savedChar: 'Character "{name}" saved to the library!',
    savedLore: 'Lorebook "{name}" saved to the database!',
    savedStage: 'Scene "{name}" saved to Soul Stage!',
    openedInEditor: 'Draft opened in the Editor for fine-tuning',
    rewriteStarted: 'Refining the "{field}" field...',
    rewriteSuccess: 'The "{field}" field was updated successfully!',
    rewriteError: 'Field refinement error: {error}',
    noDraftToSave: 'Generate an asset for the current tab first',
    noDraftToExport: 'No generated draft to export',
    replaceDraftTitle: 'Replace the current draft?',
    replaceDraftMessage: 'The current draft has unsaved edits. Generating again will replace them completely.',
    replaceDraftConfirm: 'Generate again',
    replaceDraftCancel: 'Cancel',
  },
};
