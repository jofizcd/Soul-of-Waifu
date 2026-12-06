export interface EditorCharacterTranslations {
  toolbar: {
    back: string;
    backTitle: string;
    title: string;
    subtitle: string;
    tokenCountTooltip: string;
    tokensLabel: string;
    quickWizard: string;
    quickWizardTooltip: string;
    previewPrompt: string;
    previewPromptTooltip: string;
    importLabel: string;
    importTooltip: string;
    reset: string;
    resetTooltip: string;
    save: string;
    saved: string;
  };
  sidebar: {
    characterHeader: string;
    selectPlaceholder: string;
    newCharacterOption: string;
    noTagline: string;
    switchCharacter: string;
    providerHeader: string;
    switchProvider: string;
    chooseCharacterTitle: string;
    chooseCharacterSubtitle: string;
    activeBadge: string;
    createCharacter: string;
  };
  sections: {
    generalLabel: string;
    generalHint: string;
    personalityLabel: string;
    personalityHint: string;
    dialoguesLabel: string;
    dialoguesHint: string;
    bindingsLabel: string;
    bindingsHint: string;
    variablesLabel: string;
    variablesHint: string;
    metadataLabel: string;
    metadataHint: string;
  };
  general: {
    sectionTitle: string;
    sectionSubtitle: string;
    providerTitle: string;
    avatarTitle: string;
    avatarAriaLabel: string;
    avatarPreviewAlt: string;
    changeFile: string;
    remove: string;
    dragPrompt: string;
    dragSubprompt: string;
    browse: string;
    directUrlPlaceholder: string;
    clearUrlTooltip: string;
    nameLabel: string;
    requiredBadge: string;
    namePlaceholder: string;
    taglineLabel: string;
    taglinePlaceholder: string;
    descriptionLabel: string;
    tokensCount: string;
    descriptionPlaceholder: string;
  };
  personality: {
    sectionTitle: string;
    sectionSubtitle: string;
    personalityLabel: string;
    personalityPlaceholder: string;
    scenarioLabel: string;
    scenarioPlaceholder: string;
    macrosHeader: string;
    macroCopiedBadge: string;
    macroClickToCopy: string;
    macroDescriptions: Record<string, string>;
  };
  dialogues: {
    sectionTitle: string;
    sectionSubtitle: string;
    firstMessageLabel: string;
    firstMessagePlaceholder: string;
    alternateGreetingsTitle: string;
    alternateGreetingsSubtitle: string;
    addGreeting: string;
    noGreetings: string;
    alternateGreetingPlaceholder: string;
    deleteGreetingTooltip: string;
    exampleDialoguesLabel: string;
    exampleFormatHint: string;
    insertTemplate: string;
    examplePlaceholder: string;
    exampleSample: string;
  };
  bindings: {
    sectionTitle: string;
    sectionSubtitle: string;
    userPersonaLabel: string;
    defaultPersonaOption: string;
    systemPromptLabel: string;
    visualModeLabel: string;
    visualModeNothing: string;
    visualModeExpressions: string;
    visualModeSowlive: string;
    visualModeVrm: string;
    sowliveLabel: string;
    sowliveNotSelected: string;
    sowliveEmptyHint: string;
    expressionsPackLabel: string;
    expressionsNotSelected: string;
    refreshPacksTooltip: string;
    expressionsEmptyHint: string;
    desktopOnlyHint: string;
    refreshModelsTooltip: string;
    vrmLabel: string;
    vrmNotSelected: string;
    vrmEmptyHint: string;
    ttsLabel: string;
    ttsNothing: string;
    ttsEdge: string;
    ttsSupertonic: string;
    ttsKokoro: string;
    ttsPiper: string;
    ttsCustom: string;
    ttsAllTalkServer: string;
    lorebooksLabel: string;
    selectedLorebooksCount: string;
    lorebooksEmpty: string;
    lorebookEntriesCount: string;
  };
  variables: {
    sectionTitle: string;
    sectionSubtitle: string;
    presetPlaceholder: string;
    addVariableButton: string;
    helpTextPrefix: string;
    helpTextHighlight: string;
    helpTextSuffix: string;
    emptyTitle: string;
    emptySubtitle: string;
    varNamePlaceholder: string;
    varValuePlaceholder: string;
    listValuePlaceholder: string;
    enumValuePlaceholder: string;
    enumOptionsPlaceholder: string;
    maxLenLabel: string;
    minAriaLabel: string;
    maxAriaLabel: string;
    minPlaceholder: string;
    maxPlaceholder: string;
    categoryPlaceholder: string;
    collapsePromptTooltip: string;
    expandPromptTooltip: string;
    deleteVarTooltip: string;
    promptLabelPresent: string;
    promptLabelMissing: string;
    promptTemplatePlaceholder: string;
    addPromptButton: string;
    hideFromPrompt: string;
    hideFromHud: string;
    savePresetButton: string;
    savePresetTitle: string;
    savePresetLabel: string;
    savePresetPlaceholder: string;
    presetSaved: string;
    presetSaveEmpty: string;
    deletePresetTooltip: string;
    deletePresetTitle: string;
    deletePresetLabel: string;
    deletePresetEmpty: string;
    deletePresetConfirmTitle: string;
    deletePresetConfirmText: string;
    presetAlreadyAdded: string;
    invalidVarName: string;
    boolTrueLabel: string;
    boolFalseLabel: string;
    clearAllButton: string;
    clearAllVarsTitle: string;
    clearAllVarsText: string;
    fieldNameLabel: string;
    fieldNameHint: string;
    fieldTypeLabel: string;
    fieldTypeHint: string;
    fieldValueLabel: string;
    fieldValueHint: string;
    fieldOwnerLabel: string;
    fieldOwnerHint: string;
    fieldBoundsLabel: string;
    fieldBoundsHint: string;
    fieldCategoryLabel: string;
    fieldCategoryHint: string;
    fieldIconLabel: string;
    fieldIconHint: string;
    fieldIconPlaceholder: string;
    fieldTemplateHint: string;
    fieldOptionsHint: string;
    fieldMaxLenHint: string;
    fieldHiddenPromptHint: string;
    fieldHiddenHudHint: string;
    types: {
      memo: string;
      int: string;
      float: string;
      counter: string;
      enum: string;
      list: string;
      bool: string;
      date: string;
    };
    typeHints: {
      memo: string;
      int: string;
      float: string;
      counter: string;
      enum: string;
      list: string;
      bool: string;
      date: string;
    };
    owners: {
      character: string;
      player: string;
      shared: string;
    };
    ownerHints: {
      character: string;
      player: string;
      shared: string;
    };
    presets: {
      everyday: { label: string };
      romance: { label: string };
      detective: { label: string };
      horror: { label: string };
      family: { label: string };
      school: { label: string };
      rpg: { label: string };
      postapoc: { label: string };
      cyberpunk: { label: string };
      tsundere: { label: string };
      kuudere: { label: string };
      yandere: { label: string };
      dandere: { label: string };
      deredere: { label: string };
    };
  };
  metadata: {
    sectionTitle: string;
    sectionSubtitle: string;
    tagsLabel: string;
    tagsPlaceholder: string;
    creatorLabel: string;
    creatorPlaceholder: string;
    versionLabel: string;
    versionPlaceholder: string;
    notesLabel: string;
    notesPlaceholder: string;
    cardExportTitle: string;
    cardExportSubtitle: string;
    importPngJson: string;
    exportJson: string;
    exportPng: string;
    exportPngTooltip: string;
  };
  preview: {
    modalTitle: string;
    modalSubtitle: string;
    totalTokens: string;
    copyButton: string;
    closeButton: string;
    unnamedCharacter: string;
    notSet: string;
    defaultSystemPromptFallback: string;
  };
  dialogs: {
    unsavedTitle: string;
    unsavedMessage: string;
    loadButton: string;
    leaveButton: string;
    cancelButton: string;
    newCharTitle: string;
    newCharMessage: string;
    clearButton: string;
    clearAllTitle: string;
    clearAllMessage: string;
    importFileDialogTitle: string;
    filterCharacterCards: string;
    filterPngCard: string;
    filterJsonCard: string;
    avatarFileDialogTitle: string;
    filterImages: string;
    chooseButton: string;
    duplicateTitle: string;
    duplicateMessage: string;
    duplicateSaveAs: string;
    duplicateOverwrite: string;
    duplicateOverwriteTitle: string;
    duplicateOverwriteMessage: string;
  };
  toasts: {
    failedLoadVisualFolders: string;
    failedLoadVisualFoldersTitle: string;
    newCharCleared: string;
    newCharClearedTitle: string;
    presetApplied: string;
    presetAppliedTitle: string;
    macroCopied: string;
    macroCopiedTitle: string;
    avatarSelectImage: string;
    avatarTitle: string;
    avatarUploaded: string;
    cardImportSuccess: string;
    cardImportTitle: string;
    cardImportError: string;
    errorTitle: string;
    charLoaded: string;
    charLoadedTitle: string;
    charLoadError: string;
    valNameRequired: string;
    valFirstMsgRequired: string;
    valErrorTitle: string;
    charSavedSuccess: string;
    charSavedTitle: string;
    charSaveFailed: string;
    charSaveFailedTitle: string;
    formCleared: string;
    jsonImportSuccess: string;
    jsonImportError: string;
    cardDownloaded: string;
    exportTitle: string;
    pngExportNeedPng: string;
    pngCardDownloaded: string;
    pngExportFailed: string;
    exampleTemplateAdded: string;
    dialoguesTitle: string;
    compiledPromptCopied: string;
    promptTitle: string;
    wizardDraftInserted: string;
    wizardTitle: string;
  };
}
export const ruEditorCharacter: EditorCharacterTranslations = {
  toolbar: {
    back: 'Назад',
    backTitle: 'Вернуться к списку редакторов',
    title: 'Редактор персонажей',
    subtitle: 'Характер, биография, диалоги и состояние',
    tokenCountTooltip: 'Примерное количество токенов описания, сценария, личности и приветствий',
    tokensLabel: 'токенов',
    quickWizard: 'Мастер',
    quickWizardTooltip: 'Мастер персонажа: 6 шагов',
    previewPrompt: 'Промпт',
    previewPromptTooltip: 'Предпросмотр собранного системного промпта',
    importLabel: 'Импорт',
    importTooltip: 'Импортировать карточку персонажа (.png, .json)',
    reset: 'Сброс',
    resetTooltip: 'Очистить все поля',
    save: 'Сохранить',
    saved: 'Сохранено!',
  },
  sidebar: {
    characterHeader: 'Персонаж',
    selectPlaceholder: 'Выберите персонажа…',
    newCharacterOption: 'Новый персонаж',
    noTagline: 'Без слогана',
    switchCharacter: 'Сменить персонажа',
    providerHeader: 'Провайдер',
    switchProvider: 'Сменить провайдера',
    chooseCharacterTitle: 'Выбор персонажа',
    chooseCharacterSubtitle: 'Выберите персонажа для редактирования или создайте нового',
    activeBadge: 'В редакторе',
    createCharacter: 'Новый персонаж',
  },
  sections: {
    generalLabel: 'Общая информация',
    generalHint: 'Имя, аватар и описание',
    personalityLabel: 'Личность и мир',
    personalityHint: 'Характер, сценарий',
    dialoguesLabel: 'Диалоги и фразы',
    dialoguesHint: 'Приветствия, примеры',
    bindingsLabel: 'Привязки и медиа',
    bindingsHint: 'Персона, лорбуки, TTS',
    variablesLabel: 'Переменные состояния',
    variablesHint: 'Состояние и промпты',
    metadataLabel: 'Метаданные и экспорт',
    metadataHint: 'Теги, файлы карты',
  },
  general: {
    sectionTitle: 'Общая информация',
    sectionSubtitle: 'Имя, аватар и описание',
    providerTitle: 'Провайдер диалогов',
    avatarTitle: 'Аватар',
    avatarAriaLabel: 'Загрузка аватара',
    avatarPreviewAlt: 'Превью аватара',
    changeFile: 'Сменить файл',
    remove: 'Удалить',
    dragPrompt: 'Выберите изображение',
    dragSubprompt: 'нажмите кнопку ниже',
    browse: 'Обзор…',
    directUrlPlaceholder: 'https://... или data:image',
    clearUrlTooltip: 'Очистить ссылку',
    nameLabel: 'Имя персонажа',
    requiredBadge: 'Обязательное поле',
    namePlaceholder: 'Например: Алиса, Эмилия, Рен, Каэль...',
    taglineLabel: 'Короткий титул / Слоган',
    taglinePlaceholder: 'Например: Архимаг королевской академии, Космический скиталец...',
    descriptionLabel: 'Описание и биография',
    tokensCount: '{count} токенов',
    descriptionPlaceholder: 'Внешность, возраст, происхождение, ключевые черты характера, манера речи и предыстория...',
  },
  personality: {
    sectionTitle: 'Характер и сценарий',
    sectionSubtitle: 'Поведение, качества и обстановка',
    personalityLabel: 'Личность / Характер',
    personalityPlaceholder: 'Черты характера и психология: Спокойная, рассудительная, но решительная в опасности. Ценит честность, скрывает уязвимость за вежливой сдержанностью...',
    scenarioLabel: 'Сценарий / Обстановка',
    scenarioPlaceholder: 'Контекст и текущая сцена: {{char}} и {{user}} встречаются в уютной таверне на окраине города во время ночной бури...',
    macrosHeader: 'Макросы',
    macroCopiedBadge: 'Скопировано!',
    macroClickToCopy: 'Нажмите, чтобы скопировать макрос',
    macroDescriptions: {
      '{{char}}': 'Имя персонажа (подставит имя этого персонажа в диалоге)',
      '{{user}}': 'Имя пользователя (подставит имя активной персоны игрока)',
      '{{persona}}': 'Имя персоны игрока (синоним {{user}})',
      '{{scenario}}': 'Текст сценария (подставит содержимое поля «Сценарий»)',
      '{{description}}': 'Описание персонажа (подставит поле «Описание / Внешность»)',
      '{{user_description}}': 'Описание персоны игрока (подставит описание из настроек профиля)',
      '{{current_date}}': 'Текущая дата на момент генерации (ГГГГ-ММ-ДД)',
      '{{current_time}}': 'Текущее время (ЧЧ:ММ, 24ч, местное, на момент генерации)',
      '{{current_weekday}}': 'День недели на момент генерации (на языке программы)',
      '{{current_timezone}}': 'Смещение местного времени от UTC, например UTC+03:00',
      '{{last_user_message_date}}': 'Когда пользователь написал в прошлый раз (ГГГГ-ММ-ДД ЧЧ:ММ). Пусто, если это первое сообщение',
      '{{last_char_message_date}}': 'Когда персонаж ответил в прошлый раз (ГГГГ-ММ-ДД ЧЧ:ММ). Пусто, если ответов ещё не было',
      '{{hours_since_user_message}}': 'Сколько часов прошло с прошлого сообщения пользователя (0 — первый ход или пауза меньше ~3 минут)',
      '{{hours_since_char_message}}': 'Сколько часов прошло с прошлого ответа персонажа',
      '{{hours_between_user_messages}}': 'Сколько часов прошло между двумя последними сообщениями пользователя — чистая длительность паузы',
      '{{hours_between_char_messages}}': 'Сколько часов прошло между двумя последними ответами персонажа',
      '{{days_since_user_message}}': 'То же, что hours_since_user_message, но в днях — удобно для долгих перерывов',
    },
  },
  dialogues: {
    sectionTitle: 'Диалоги и приветствия',
    sectionSubtitle: 'Стартовое сообщение и примеры реплик',
    firstMessageLabel: 'Первое сообщение',
    firstMessagePlaceholder: '*Окидывает вас внимательным взглядом и тепло улыбается.* Здравствуй, {{user}}. Давно не виделись. Что привело тебя сюда?',
    alternateGreetingsTitle: 'Альтернативные приветствия ({count})',
    alternateGreetingsSubtitle: 'Позволяют пользователю переключать стартовые сообщения в чате стрелками',
    addGreeting: 'Добавить приветствие',
    noGreetings: 'Нет альтернативных приветствий. Нажмите кнопку выше, чтобы добавить варианты первого сообщения.',
    alternateGreetingPlaceholder: 'Альтернативный вариант начального сообщения #{idx}...',
    deleteGreetingTooltip: 'Удалить приветствие',
    exampleDialoguesLabel: 'Примеры диалогов',
    exampleFormatHint: 'Формат: <START> / {{user}} / {{char}}',
    insertTemplate: 'Вставить шаблон',
    examplePlaceholder: '<START>\n{{user}}: Кто ты и чем занимаешься?\n{{char}}: *Слегка приподнимает бровь.* Я исследователь и путешественник. Помогаю тем, кто ищет ответы в этих краях.',
    exampleSample: '<START>\n{{user}}: Привет! Как твои дела?\n{{char}}: *Тепло улыбается.* Здравствуй! Всё спокойно, спасибо. Как проходит твой день?',
  },
  bindings: {
    sectionTitle: 'Привязки и медиа',
    sectionSubtitle: 'Персона, промпт, визуал и озвучка',
    userPersonaLabel: 'Персона пользователя',
    defaultPersonaOption: 'Default (Стандартная)',
    systemPromptLabel: 'Системный промпт',
    visualModeLabel: 'Визуальный режим',
    visualModeNothing: 'Текст (без визуала)',
    visualModeExpressions: 'Спрайты эмоций (PNG)',
    visualModeSowlive: 'SoW Live модель',
    visualModeVrm: '3D VRM аватар',
    sowliveLabel: 'SoW Live модель (.sowlive или папка)',
    sowliveNotSelected: 'Не выбрана',
    sowliveEmptyHint: 'Папка assets/emotions/sowlive пуста — положите туда .sowlive файлы или папки моделей.',
    expressionsPackLabel: 'Пак спрайтов эмоций',
    expressionsNotSelected: 'Не выбран',
    refreshPacksTooltip: 'Обновить список паков',
    expressionsEmptyHint: 'Папка assets/emotions/images пуста — положите туда папки со спрайтами.',
    desktopOnlyHint: 'Список папок доступен только в десктопном приложении.',
    refreshModelsTooltip: 'Обновить список моделей',
    vrmLabel: 'VRM модель',
    vrmNotSelected: 'Не выбран',
    vrmEmptyHint: 'Папка assets/emotions/vrm пуста — положите туда .vrm файлы.',
    ttsLabel: 'Озвучка',
    ttsNothing: 'Без звука',
    ttsEdge: 'Edge-TTS',
    ttsSupertonic: 'Supertonic',
    ttsKokoro: 'Kokoro',
    ttsPiper: 'Piper',
    ttsCustom: 'Свой API',
    ttsAllTalkServer: 'AllTalk-сервер',
    lorebooksLabel: 'Книги знаний',
    selectedLorebooksCount: '{count} выбрано',
    lorebooksEmpty: 'Пока нет лорбуков. Создайте их во вкладке «Лорбуки».',
    lorebookEntriesCount: '{count} записей',
  },
  variables: {
    sectionTitle: 'Переменные состояния',
    sectionSubtitle: 'Память чата, которую ИИ обновляет (только одиночный чат)',
    presetPlaceholder: 'Пресет…',
    addVariableButton: 'Переменная',
    helpTextPrefix: 'Каждая переменная влияет на ИИ только если заполнен',
    helpTextHighlight: 'системный промпт ({value})',
    helpTextSuffix: '. Без шаблона строка пропускается движком.',
    emptyTitle: 'Переменные не добавлены.',
    emptySubtitle: 'Выберите пресет выше или создайте свою переменную.',
    varNamePlaceholder: 'closeness',
    varValuePlaceholder: 'warm',
    listValuePlaceholder: 'Fact one, Fact two...',
    enumValuePlaceholder: 'open',
    enumOptionsPlaceholder: 'Options comma-separated: open, deadlock, solved',
    maxLenLabel: 'Max chars in prompt:',
    minAriaLabel: 'Минимум',
    maxAriaLabel: 'Максимум',
    minPlaceholder: '0',
    maxPlaceholder: '10',
    categoryPlaceholder: 'relationship',
    collapsePromptTooltip: 'Свернуть промпт',
    expandPromptTooltip: 'Системный промпт переменной',
    deleteVarTooltip: 'Удалить переменную',
    promptLabelPresent: 'Системный промпт EN (кому принадлежит видно по владельцу)',
    promptLabelMissing: 'Нужен системный промпт на английском — иначе ИИ её игнорирует',
    promptTemplatePlaceholder: 'e.g.: Closeness between {{char}} and {{user}}: {value}/10. Warmer when higher',
    addPromptButton: '+ Добавить системный промпт…',
    hideFromPrompt: 'Скрыть из промпта',
    hideFromHud: 'Скрыть из панели',
    savePresetButton: 'Сохранить набор',
    savePresetTitle: 'Сохранить набор переменных',
    savePresetLabel: 'Название набора',
    savePresetPlaceholder: 'Например: Моя романтика…',
    presetSaved: 'Набор «{name}» сохранён',
    presetSaveEmpty: 'Нечего сохранять — добавьте хотя бы одну переменную',
    deletePresetTooltip: 'Удалить свой набор',
    deletePresetTitle: 'Удалить набор переменных',
    deletePresetLabel: 'Какой набор удалить?',
    deletePresetEmpty: 'Своих наборов пока нет — сначала сохраните текущий',
    deletePresetConfirmTitle: 'Удалить набор?',
    deletePresetConfirmText: 'Набор «{name}» будет удалён. Продолжить?',
    presetAlreadyAdded: '{preset}: уже добавлено',
    invalidVarName: 'Недопустимое имя переменной «{name}». Запрещены: :: {{ }} < > /',
    boolTrueLabel: 'да (true)',
    boolFalseLabel: 'нет (false)',
    clearAllButton: 'Очистить всё',
    clearAllVarsTitle: 'Удалить все переменные?',
    clearAllVarsText: 'Все {count} переменных будут удалены из редактора. Продолжить?',
    fieldNameLabel: 'Имя',
    fieldNameHint: 'Название переменной латинскими буквами — например closeness или hp.\nИменно под этим именем ИИ пишет отчёты об изменениях, поэтому называйте так, чтобы через месяц было понятно, что здесь измеряется. Нельзя ставить пробелы по краям и символы :: {{ }} < > / — с ними ломаются макросы.',
    fieldTypeLabel: 'Тип',
    fieldTypeHint: 'Тип решает, каким способом ИИ будет менять значение.\nЧисла двигаются вверх-вниз, текст переписывается целиком, флажок щёлкает да/нет, а из списка выбирается один готовый вариант. Подробности про каждый тип — в самом списке ниже. Тип можно менять когда угодно, старые значения сохранятся.',
    fieldValueLabel: 'Начальное значение',
    fieldValueHint: 'Значение, с которого начинается история в новых чатах.\nДальше ИИ меняет его ход за ходом: растёт доверие за тёплые слова, тратятся патроны за выстрелы. Пишите стартовую точку, а не финал.',
    fieldOwnerLabel: 'Чьё это',
    fieldOwnerHint: 'Ответ на главный вопрос: чьё это состояние.\n«Персонаж» — тело, чувства и вещи героя, модель проживает их как свои. «Игрок» — Ваш герой: модель замечает его состояние, но никогда не приписывает его себе. «Общее» — фон сцены для обоих: отношения, факты, место. Перепутаете — модель начнёт путать, кто ранен, а кто устал.',
    fieldBoundsLabel: 'Границы',
    fieldBoundsHint: 'Нижняя и верхняя границы только для чисел.\nВсё, что вылетает за них, подрезается само: здоровье не уйдёт в минус, а симпатия не станет 120 из 100. Пустые поля — ограничений нет.',
    fieldCategoryLabel: 'Категория',
    fieldCategoryHint: 'Вольная пометка для порядка — state, scene, relationship, любая своя.\nОсобое значение только у slot: так помечают то, что герой держит в руках или носит на себе — меч, броню, — а не считает поштучно.',
    fieldIconLabel: 'Иконка',
    fieldIconHint: 'Картинка переменной в панели чата.\nНачните печатать название — например heart или sword — и список сам отфильтруется. Пустое поле — покажется обычная иконка типа.',
    fieldIconPlaceholder: 'Без иконки…',
    fieldTemplateHint: 'Главная строка переменной, пишется по-английски — на этом языке модель читает промпт.\nПоставьте {value} туда, где должно стоять значение — движок подставит текущее число или текст. Например: «Mood of {{char}}: {value}.» Именно этот текст модель видит перед каждым ответом. Пустое поле делает переменную невидимкой: значения копятся, но модель их не видит.',
    fieldOptionsHint: 'Варианты выбора через запятую — например: open, deadlock, solved.\nИИ возьмёт ровно один пункт из списка и ничего не придумает от себя. Первый пункт станет стартовым значением, так что порядок важен.',
    fieldMaxLenHint: 'Сколько символов значения уходит в промпт модели.\nДлинные заметки обрезаются с многоточием, а полный текст спокойно лежит в памяти чата.',
    fieldHiddenPromptHint: 'Режим секрета.\nЗначение обновляется каждый ход, но модель его вообще не видит. Так прячут то, о чём герой знать не должен, а сюжет помнит, — например истинного убийцу.',
    fieldHiddenHudHint: 'Скрытие из панели чата.\nСчёт при этом идёт как обычно. Удобно для служебных счётчиков, которые не хочется светить, — например счётчика ночей в хорроре.',
    types: {
      memo: 'Заметка (memo)',
      int: 'Целое число (int)',
      float: 'Шкала 0–10 (float)',
      counter: 'Счётчик (counter)',
      enum: 'Выбор (enum)',
      list: 'Коллекция (list)',
      bool: 'Флаг (bool)',
      date: 'Дата (date)',
    },
    typeHints: {
      memo: 'Короткая текстовая заметка: настроение, тема разговора, статус.\nПри каждом изменении ИИ переписывает её целиком одной строкой. Сколько символов уходит в промпт — задаёт поле «Максимум символов».',
      int: 'Целое число: здоровье, уровень, золото.\nИИ прибавляет и отнимает целыми шагами — например +5 за лечение или −10 за рану. За минимум и максимум не выйдет.',
      float: 'Дробная шкала, обычно от 0 до 10: доверие, тревога, симпатия.\nИИ двигает её мелкими шагами — например +0.5 за тёплые слова. Точность шага настраивается отдельно.',
      counter: 'Счётчик поштучно: дни вместе, патроны, улики.\nОбычно растёт или падает на единицу за ход. Ниже заданного минимума не опускается.',
      enum: 'Выбор строго из Вашего списка: статус дела, тон героя, фаза ночи.\nИИ возьмёт ровно один вариант из поля «Варианты» ниже. Придумывать свой запрещено.',
      list: 'Набор записей: факты дела, вещи в сумке, находки.\nИИ сам добавляет новые и убирает ненужные. Одинаковые записи склеиваются, количество пишется через xN — например «Зелье x2».',
      bool: 'Переключатель да/нет: согласие дано, свет горит, квест сдан.\nПонимает слова на английском, русском и японском. Даже короткое «да» в ответ на вопрос обязательно будет учтено.',
      date: 'Дата строго в виде ГГГГ-ММ-ДД: дедлайны, годовщины.\nВсё остальное игнорируется. Модель назовёт дату точно, а не «кажется, скоро».',
    },
    owners: {
      character: 'Персонаж',
      player: 'Игрок',
      shared: 'Общее',
    },
    ownerHints: {
      character: 'Тело, эмоции и вещи героя.\nМодель отражает их как свои собственные.',
      player: 'Ваш герой.\nМодель замечает его состояние и реагирует, но никогда не приписывает его себе.',
      shared: 'Общий фон для обоих.\nОтношения, факты дела, место — видят оба участника.',
    },
    presets: {
      everyday: { label: 'Повседневность и быт' },
      romance: { label: 'Отношения и доверие' },
      detective: { label: 'Детектив и факты' },
      horror: { label: 'Тревожная атмосфера' },
      family: { label: 'Семейная драма' },
      school: { label: 'Учёба и работа' },
      rpg: { label: 'RPG-приключение' },
      postapoc: { label: 'Постапокалипсис' },
      cyberpunk: { label: 'Киберпанк' },
      tsundere: { label: 'Цундэрэ' },
      kuudere: { label: 'Куудэрэ' },
      yandere: { label: 'Яндэрэ' },
      dandere: { label: 'Дандэрэ' },
      deredere: { label: 'Дэрэдэрэ' },
    },
  },
  metadata: {
    sectionTitle: 'Метаданные и экспорт',
    sectionSubtitle: 'Теги, автор, версия и файлы карты',
    tagsLabel: 'Теги (через запятую)',
    tagsPlaceholder: 'fantasy, magic, adventurer, companion',
    creatorLabel: 'Автор / Создатель',
    creatorPlaceholder: 'SoW Community / Аноним',
    versionLabel: 'Версия карты',
    versionPlaceholder: '1.0.0',
    notesLabel: 'Заметки создателя',
    notesPlaceholder: 'Инструкции для пользователей, особенности отыгрыша, лорные примечания...',
    cardExportTitle: 'Импорт и экспорт карты',
    cardExportSubtitle: 'PNG-карточки и JSON',
    importPngJson: 'Импорт PNG / JSON',
    exportJson: 'Экспорт JSON',
    exportPng: 'Экспорт PNG',
    exportPngTooltip: 'Встроить данные карты в PNG-аватар',
  },
  preview: {
    modalTitle: 'Предпросмотр системного промпта',
    modalSubtitle: 'Так выглядит сформированный контекст при передаче в нейросеть',
    totalTokens: 'Суммарно токенов: {count}',
    copyButton: 'Скопировать',
    closeButton: 'Закрыть',
    unnamedCharacter: 'Безымянный',
    notSet: '(не задано)',
    defaultSystemPromptFallback: 'Ты находишься в образе персонажа. Отвечай подробно и выразительно.',
  },
  dialogs: {
    unsavedTitle: 'Несохраненные изменения будут потеряны',
    unsavedMessage: 'В редакторе есть измененные поля. Загрузить другого персонажа и сбросить их?',
    loadButton: 'Загрузить',
    leaveButton: 'Выйти',
    cancelButton: 'Отмена',
    newCharTitle: 'Начать нового персонажа?',
    newCharMessage: 'Все введенные данные будут очищены. Продолжить?',
    clearButton: 'Очистить',
    clearAllTitle: 'Очистить форму редактора?',
    clearAllMessage: 'Все несохраненные данные будут сброшены. Вы уверены?',
    importFileDialogTitle: 'Выберите карточку персонажа (.png, .json)',
    filterCharacterCards: 'Character Cards',
    filterPngCard: 'PNG Card',
    filterJsonCard: 'JSON Card',
    avatarFileDialogTitle: 'Выберите изображение аватара',
    filterImages: 'Images',
    chooseButton: 'Выбрать',
    duplicateTitle: 'Имя уже занято',
    duplicateMessage: 'Персонаж с именем «{name}» уже существует. Тихая перезапись уничтожит его данные.',
    duplicateSaveAs: 'Сохранить как «{suggested}»',
    duplicateOverwrite: 'Перезаписать «{name}»',
    duplicateOverwriteTitle: 'Перезаписать персонажа?',
    duplicateOverwriteMessage: 'Карточка «{name}» будет заменена целиком: её описание, аватар и история чатов будут потеряны. Продолжить?',
  },
  toasts: {
    failedLoadVisualFolders: 'Не удалось прочитать папки моделей',
    failedLoadVisualFoldersTitle: 'Визуал',
    newCharCleared: 'Новый персонаж: форма очищена',
    newCharClearedTitle: 'Редактор',
    presetApplied: 'Переменные заменены пресетом «{preset}»',
    presetAppliedTitle: 'Переменные',
    macroCopied: 'Скопировано: {macro}',
    macroCopiedTitle: 'Макрос',
    avatarSelectImage: 'Пожалуйста, выберите файл изображения (PNG, JPG, WebP)',
    avatarTitle: 'Аватар',
    avatarUploaded: 'Аватар успешно загружен',
    cardImportSuccess: 'Карточка «{name}» загружена в редактор!',
    cardImportTitle: 'Импорт',
    cardImportError: 'Ошибка импорта карточки: {error}',
    errorTitle: 'Ошибка',
    charLoaded: 'Персонаж «{name}» загружен в редактор',
    charLoadedTitle: 'Редактор',
    charLoadError: 'Ошибка загрузки: {error}',
    valNameRequired: 'Укажите имя персонажа',
    valFirstMsgRequired: 'Укажите первое приветственное сообщение',
    valErrorTitle: 'Ошибка валидации',
    charSavedSuccess: 'Персонаж «{name}» успешно сохранен!',
    charSavedTitle: 'Успешно',
    charSaveFailed: 'Не удалось сохранить персонажа',
    charSaveFailedTitle: 'Ошибка сохранения',
    formCleared: 'Форма очищена',
    jsonImportSuccess: 'Карточка «{name}» успешно импортирована',
    jsonImportError: 'Ошибка чтения JSON: {error}',
    cardDownloaded: 'Карточка скачана',
    exportTitle: 'Экспорт',
    pngExportNeedPng: 'Для PNG-экспорта нужен PNG-аватар. Загрузите PNG-картинку или используйте экспорт JSON.',
    pngCardDownloaded: 'PNG-карточка скачана',
    pngExportFailed: 'PNG-экспорт не удался: {error}',
    exampleTemplateAdded: 'Шаблон примера добавлен в поле диалогов',
    dialoguesTitle: 'Диалоги',
    compiledPromptCopied: 'Скомпилированный промпт скопирован',
    promptTitle: 'Промпт',
    wizardDraftInserted: 'Черновик мастера вставлен в редактор',
    wizardTitle: 'Мастер',
  },
};
export const enEditorCharacter: EditorCharacterTranslations = {
  toolbar: {
    back: 'Back',
    backTitle: 'Back to editor list',
    title: 'Character Editor',
    subtitle: 'Personality, biography, dialogues and state',
    tokenCountTooltip: 'Approximate token count of description, scenario, personality, and greetings',
    tokensLabel: 'tokens',
    quickWizard: 'Wizard',
    quickWizardTooltip: 'Character wizard: 6 steps',
    previewPrompt: 'Prompt',
    previewPromptTooltip: 'Preview compiled system prompt',
    importLabel: 'Import',
    importTooltip: 'Import character card (.png, .json)',
    reset: 'Reset',
    resetTooltip: 'Clear all fields',
    save: 'Save',
    saved: 'Saved!',
  },
  sidebar: {
    characterHeader: 'Character',
    selectPlaceholder: 'Select character…',
    newCharacterOption: 'New Character',
    noTagline: 'No tagline',
    switchCharacter: 'Switch character',
    providerHeader: 'Provider',
    switchProvider: 'Switch provider',
    chooseCharacterTitle: 'Select Character',
    chooseCharacterSubtitle: 'Choose a character to edit or create a new one',
    activeBadge: 'In editor',
    createCharacter: 'New Character',
  },
  sections: {
    generalLabel: 'General Information',
    generalHint: 'Name, avatar and description',
    personalityLabel: 'Personality & World',
    personalityHint: 'Character, scenario',
    dialoguesLabel: 'Dialogues & Lines',
    dialoguesHint: 'Greetings, examples',
    bindingsLabel: 'Bindings & Media',
    bindingsHint: 'Persona, lorebooks, TTS',
    variablesLabel: 'State Variables',
    variablesHint: 'State and prompts',
    metadataLabel: 'Metadata & Export',
    metadataHint: 'Tags, card files',
  },
  general: {
    sectionTitle: 'General Information',
    sectionSubtitle: 'Name, avatar and description',
    providerTitle: 'Dialogue Provider',
    avatarTitle: 'Avatar',
    avatarAriaLabel: 'Upload avatar',
    avatarPreviewAlt: 'Avatar preview',
    changeFile: 'Change File',
    remove: 'Remove',
    dragPrompt: 'Choose an image',
    dragSubprompt: 'click the button below',
    browse: 'Browse…',
    directUrlPlaceholder: 'https://... or data:image',
    clearUrlTooltip: 'Clear link',
    nameLabel: 'Character Name',
    requiredBadge: 'Required field',
    namePlaceholder: 'E.g.: Alice, Emilia, Ren, Kael...',
    taglineLabel: 'Short Title / Tagline',
    taglinePlaceholder: 'E.g.: Academy Archmage, Wandering Mercenary...',
    descriptionLabel: 'Description & Biography',
    tokensCount: '{count} tokens',
    descriptionPlaceholder: 'Appearance, age, origin, key personality traits, speech manner and backstory...',
  },
  personality: {
    sectionTitle: 'Personality & Scenario',
    sectionSubtitle: 'Behavior, qualities and setting',
    personalityLabel: 'Personality / Character',
    personalityPlaceholder: 'Personality traits: Calm, observant, decisive in danger. Values honesty, masks vulnerability behind polite composure...',
    scenarioLabel: 'Scenario / Setting',
    scenarioPlaceholder: 'Context and current setting: {{char}} and {{user}} meet in a cozy roadside tavern seeking shelter from a night storm...',
    macrosHeader: 'Macros',
    macroCopiedBadge: 'Copied!',
    macroClickToCopy: 'Click to copy macro',
    macroDescriptions: {
      '{{char}}': "Character name (replaces with this character's name in dialogue)",
      '{{user}}': 'User name (replaces with active user persona name)',
      '{{persona}}': 'User persona name (synonym for {{user}})',
      '{{scenario}}': 'Scenario text (replaces with Scenario field content)',
      '{{description}}': 'Character description (replaces with Description / Appearance)',
      '{{user_description}}': 'User persona description (replaces with profile persona description)',
      '{{current_date}}': 'Current date at generation time (YYYY-MM-DD)',
      '{{current_time}}': 'Current time (HH:MM, 24h, local, at generation time)',
      '{{current_weekday}}': 'Weekday at generation time (in the program language)',
      '{{current_timezone}}': 'Local UTC offset, e.g. UTC+03:00',
      '{{last_user_message_date}}': 'When the user last wrote (YYYY-MM-DD HH:MM). Empty on the very first message',
      '{{last_char_message_date}}': 'When the character last replied (YYYY-MM-DD HH:MM). Empty before the first reply',
      '{{hours_since_user_message}}': 'Hours since the previous user message (0 on the first turn or for gaps under ~3 minutes)',
      '{{hours_since_char_message}}': 'Hours since the previous character reply',
      '{{hours_between_user_messages}}': 'Hours between the two latest user messages — the pure length of the pause',
      '{{hours_between_char_messages}}': 'Hours between the two latest character replies',
      '{{days_since_user_message}}': 'Same as hours_since_user_message but in days — handy for long breaks',
    },
  },
  dialogues: {
    sectionTitle: 'Dialogues & Greetings',
    sectionSubtitle: 'Initial message and dialogue examples',
    firstMessageLabel: 'First Message',
    firstMessagePlaceholder: '*Looks up and offers a warm, subtle smile.* Welcome back, {{user}}. It has been a while. What brings you here today?',
    alternateGreetingsTitle: 'Alternate Greetings ({count})',
    alternateGreetingsSubtitle: 'Allows user to cycle through opening messages with arrow buttons in chat',
    addGreeting: 'Add Greeting',
    noGreetings: 'No alternate greetings. Click the button above to add first message variations.',
    alternateGreetingPlaceholder: 'Alternate opening message #{idx}...',
    deleteGreetingTooltip: 'Delete greeting',
    exampleDialoguesLabel: 'Example Dialogues',
    exampleFormatHint: 'Format: <START> / {{user}} / {{char}}',
    insertTemplate: 'Insert Template',
    examplePlaceholder: '<START>\n{{user}}: Who are you and what do you do?\n{{char}}: *Raises an eyebrow with a slight smile.* I am a scholar and traveler, exploring these uncharted lands.',
    exampleSample: '<START>\n{{user}}: Hello! How are you doing?\n{{char}}: *Smiles warmly.* Hello! Everything is peaceful, thank you. How is your day going?',
  },
  bindings: {
    sectionTitle: 'Bindings & Media',
    sectionSubtitle: 'Persona, prompt, visuals and voice',
    userPersonaLabel: 'User Persona',
    defaultPersonaOption: 'Default (Standard)',
    systemPromptLabel: 'System Prompt',
    visualModeLabel: 'Visual Mode',
    visualModeNothing: 'Text',
    visualModeExpressions: 'Emotion Sprites',
    visualModeSowlive: 'SoW Live Model',
    visualModeVrm: '3D VRM Avatar',
    sowliveLabel: 'SoW Live model (.sowlive file or folder)',
    sowliveNotSelected: 'Not selected',
    sowliveEmptyHint: 'assets/emotions/sowlive is empty — place .sowlive files or model folders there.',
    expressionsPackLabel: 'Emotion Sprites Pack',
    expressionsNotSelected: 'Not selected',
    refreshPacksTooltip: 'Refresh packs list',
    expressionsEmptyHint: 'assets/emotions/images is empty — place sprite pack folders there.',
    desktopOnlyHint: 'Folder list is only available in desktop application.',
    refreshModelsTooltip: 'Refresh models list',
    vrmLabel: 'VRM Model',
    vrmNotSelected: 'Not selected',
    vrmEmptyHint: 'assets/emotions/vrm is empty — place .vrm files there.',
    ttsLabel: 'Voice Synthesis',
    ttsNothing: 'No Sound',
    ttsEdge: 'Edge-TTS',
    ttsSupertonic: 'Supertonic',
    ttsKokoro: 'Kokoro',
    ttsPiper: 'Piper',
    ttsCustom: 'Custom API',
    ttsAllTalkServer: 'AllTalk Server',
    lorebooksLabel: 'Lorebooks',
    selectedLorebooksCount: '{count} selected',
    lorebooksEmpty: 'No lorebooks yet. Create them in the Lorebooks tab.',
    lorebookEntriesCount: '{count} entries',
  },
  variables: {
    sectionTitle: 'State Variables',
    sectionSubtitle: 'Story memory updated by AI (single chat only)',
    presetPlaceholder: 'Preset…',
    addVariableButton: 'Variable',
    helpTextPrefix: 'Each variable affects the AI only if a',
    helpTextHighlight: 'system prompt ({value})',
    helpTextSuffix: ' is defined. Without a template, the line is omitted by the engine.',
    emptyTitle: 'No variables added.',
    emptySubtitle: 'Select a preset above or create your own variable.',
    varNamePlaceholder: 'closeness',
    varValuePlaceholder: 'warm',
    listValuePlaceholder: 'Fact one, Fact two...',
    enumValuePlaceholder: 'open',
    enumOptionsPlaceholder: 'Options comma-separated: open, deadlock, solved',
    maxLenLabel: 'Max chars in prompt:',
    minAriaLabel: 'Minimum',
    maxAriaLabel: 'Maximum',
    minPlaceholder: '0',
    maxPlaceholder: '10',
    categoryPlaceholder: 'relationship',
    collapsePromptTooltip: 'Collapse prompt',
    expandPromptTooltip: 'Variable system prompt',
    deleteVarTooltip: 'Delete variable',
    promptLabelPresent: 'System prompt EN (owner shows whose it is)',
    promptLabelMissing: 'English system prompt required — otherwise AI ignores it',
    promptTemplatePlaceholder: 'e.g.: Closeness between {{char}} and {{user}}: {value}/10. Warmer when higher',
    addPromptButton: '+ Add system prompt…',
    hideFromPrompt: 'Hide from prompt',
    hideFromHud: 'Hide from panel',
    savePresetButton: 'Save set',
    savePresetTitle: 'Save variable set',
    savePresetLabel: 'Set name',
    savePresetPlaceholder: 'E.g.: My romance…',
    presetSaved: 'Set "{name}" saved',
    presetSaveEmpty: 'Nothing to save — add at least one variable',
    deletePresetTooltip: 'Delete a custom set',
    deletePresetTitle: 'Delete variable set',
    deletePresetLabel: 'Which set to delete?',
    deletePresetEmpty: 'No custom sets yet — save the current one first',
    deletePresetConfirmTitle: 'Delete set?',
    deletePresetConfirmText: 'Set "{name}" will be deleted. Continue?',
    presetAlreadyAdded: '{preset}: already added',
    invalidVarName: 'Invalid variable name "{name}". Forbidden: :: {{ }} < > /',
    boolTrueLabel: 'yes (true)',
    boolFalseLabel: 'no (false)',
    clearAllButton: 'Clear all',
    clearAllVarsTitle: 'Delete all variables?',
    clearAllVarsText: 'All {count} variables will be removed from the editor. Continue?',
    fieldNameLabel: 'Name',
    fieldNameHint: 'The Latin-letter name of the variable — e.g. closeness or hp.\nThe AI uses exactly this name in change reports, so name it clearly enough to understand in a month. No edge spaces and none of :: {{ }} < > / — they break macros.',
    fieldTypeLabel: 'Type',
    fieldTypeHint: 'The type decides how the AI changes the value.\nNumbers move up and down, text gets rewritten whole, a flag flips yes/no, and from a list exactly one ready option is picked. Every type is explained in the list below. Types can be switched anytime — old values survive.',
    fieldValueLabel: 'Starting value',
    fieldValueHint: 'The value new chats start from.\nFrom there the AI changes it turn by turn: trust grows for warm words, ammo is spent on shots. Write the starting point, not the finale.',
    fieldOwnerLabel: 'Belongs to',
    fieldOwnerHint: 'The answer to the main question: whose state this is.\n“Character” — the hero’s body, feelings and belongings, lived by the model as its own. “Player” — your hero: the model notices his state but never claims it as its own. “Shared” — background for both: relationships, facts, places. Mix them up and the model will confuse who is wounded and who is tired.',
    fieldBoundsLabel: 'Bounds',
    fieldBoundsHint: 'Lower and upper limits for numbers only.\nAnything flying out is trimmed automatically: health never goes negative, affection never becomes 120 out of 100. Empty fields mean no limits.',
    fieldCategoryLabel: 'Category',
    fieldCategoryHint: 'A free tag to keep order — state, scene, relationship, anything.\nOnly slot is special: it marks what the hero holds in hands or wears — sword, armor — instead of counting piece by piece.',
    fieldIconLabel: 'Icon',
    fieldIconHint: 'The variable’s picture in the chat panel.\nStart typing a name — heart, sword — and the list filters itself. Empty field shows the plain type icon.',
    fieldIconPlaceholder: 'No icon…',
    fieldTemplateHint: 'The main line of the variable, written in English — the language the model reads.\nPut {value} where the value should stand — the engine substitutes the current number or text. Example: “Mood of {{char}}: {value}.” The model sees exactly this text before every reply. An empty field makes the variable invisible: values accumulate, but the model never sees them.',
    fieldOptionsHint: 'Choices separated by commas — e.g.: open, deadlock, solved.\nThe AI takes exactly one item from the list and invents nothing of its own. The first item becomes the starting value, so order matters.',
    fieldMaxLenHint: 'How many characters of the value reach the model prompt.\nLong notes are cut with an ellipsis, while the full text calmly stays in chat memory.',
    fieldHiddenPromptHint: 'Secret mode.\nThe value updates every turn, but the model never sees it at all. This is how you hide what the hero must not know while the plot remembers — the real killer, for example.',
    fieldHiddenHudHint: 'Hiding from the chat panel.\nCounting still works as usual. Handy for background counters you do not want on display — the night counter in horror, for instance.',
    types: {
      memo: 'Note (memo)',
      int: 'Integer (int)',
      float: 'Scale 0-10 (float)',
      counter: 'Counter',
      enum: 'Choice (enum)',
      list: 'Collection (list)',
      bool: 'Flag (bool)',
      date: 'Date',
    },
    typeHints: {
      memo: 'A short text note — mood, conversation topic, status.\nOn every change the AI rewrites it whole in one line. How many characters reach the prompt is set by the “Max chars” field.',
      int: 'A whole number — health, level, gold.\nThe AI adds and subtracts in whole steps — e.g. +5 for healing or −10 for a wound. It never leaves min/max.',
      float: 'A fractional scale, usually 0 to 10 — trust, anxiety, affection.\nThe AI moves it in small steps — e.g. +0.5 for warm words. Step precision is set separately.',
      counter: 'Counting piece by piece — days together, ammo, clues.\nUsually grows or drops by one per turn. Never falls below the set minimum.',
      enum: 'A strict pick from your list — case status, hero tone, night phase.\nThe AI takes exactly one option from the “Options” field below. Inventing its own is forbidden.',
      list: 'An entry set — case facts, bag belongings, findings.\nThe AI adds new entries itself and removes the unneeded ones. Identical entries merge, quantity is written as xN — e.g. “Potion x2”.',
      bool: 'A yes/no switch — consent given, light on, quest done.\nUnderstands English, Russian and Japanese words. Even a short “yes” answering a question is always counted.',
      date: 'A date strictly as YYYY-MM-DD — deadlines, anniversaries.\nEverything else is ignored. The model names the date exactly instead of “seems like soon”.',
    },
    owners: {
      character: 'Character',
      player: 'Player',
      shared: 'Shared',
    },
    ownerHints: {
      character: 'The hero’s body, emotions and belongings.\nThe model reflects them as its own.',
      player: 'Your hero.\nThe model notices his state and reacts, but never claims it as its own.',
      shared: 'Common background for both.\nRelationships, case facts, location — seen by both participants.',
    },
    presets: {
      everyday: { label: 'Everyday life' },
      romance: { label: 'Relationship & trust' },
      detective: { label: 'Detective & facts' },
      horror: { label: 'Uneasy atmosphere' },
      family: { label: 'Family drama' },
      school: { label: 'School & work' },
      rpg: { label: 'RPG adventure' },
      postapoc: { label: 'Post-apocalypse' },
      cyberpunk: { label: 'Cyberpunk' },
      tsundere: { label: 'Tsundere' },
      kuudere: { label: 'Kuudere' },
      yandere: { label: 'Yandere' },
      dandere: { label: 'Dandere' },
      deredere: { label: 'Deredere' },
    },
  },
  metadata: {
    sectionTitle: 'Metadata & Export',
    sectionSubtitle: 'Tags, author, version and card files',
    tagsLabel: 'Tags (comma separated)',
    tagsPlaceholder: 'fantasy, magic, adventurer, companion',
    creatorLabel: 'Author / Creator',
    creatorPlaceholder: 'SoW Community / Anon',
    versionLabel: 'Card Version',
    versionPlaceholder: '1.0.0',
    notesLabel: 'Creator Notes / Instructions',
    notesPlaceholder: 'Instructions for users, roleplay quirks, lore notes...',
    cardExportTitle: 'Card Import & Export',
    cardExportSubtitle: 'PNG cards and JSON (TavernAI V2)',
    importPngJson: 'Import PNG / JSON',
    exportJson: 'Export JSON',
    exportPng: 'Export PNG',
    exportPngTooltip: 'Embed card data into PNG avatar (Tavern card format)',
  },
  preview: {
    modalTitle: 'System Prompt Preview',
    modalSubtitle: 'This is the assembled context sent to the AI model',
    totalTokens: 'Total tokens: {count}',
    copyButton: 'Copy',
    closeButton: 'Close',
    unnamedCharacter: 'Unnamed',
    notSet: '(not set)',
    defaultSystemPromptFallback: 'You are roleplaying as the character. Respond in detail and expressively.',
  },
  dialogs: {
    unsavedTitle: 'Unsaved Changes Will Be Lost',
    unsavedMessage: 'The editor has modified fields. Load another character and discard them?',
    loadButton: 'Load',
    leaveButton: 'Leave',
    cancelButton: 'Cancel',
    newCharTitle: 'Start a New Character?',
    newCharMessage: 'All entered data will be cleared. Continue?',
    clearButton: 'Clear',
    clearAllTitle: 'Clear Editor Form?',
    clearAllMessage: 'All unsaved data will be reset. Are you sure?',
    importFileDialogTitle: 'Select character card (.png, .json)',
    filterCharacterCards: 'Character Cards',
    filterPngCard: 'PNG Card',
    filterJsonCard: 'JSON Card',
    avatarFileDialogTitle: 'Select avatar image',
    filterImages: 'Images',
    chooseButton: 'Choose',
    duplicateTitle: 'Name already taken',
    duplicateMessage: 'A character named "{name}" already exists. Silent overwrite would destroy their data.',
    duplicateSaveAs: 'Save as "{suggested}"',
    duplicateOverwrite: 'Overwrite "{name}"',
    duplicateOverwriteTitle: 'Overwrite character?',
    duplicateOverwriteMessage: 'The card "{name}" will be fully replaced: its description, avatar and chat history will be lost. Continue?',
  },
  toasts: {
    failedLoadVisualFolders: 'Failed to read model folders',
    failedLoadVisualFoldersTitle: 'Visuals',
    newCharCleared: 'New character: form cleared',
    newCharClearedTitle: 'Editor',
    presetApplied: 'Variables replaced with preset "{preset}"',
    presetAppliedTitle: 'Variables',
    macroCopied: 'Copied: {macro}',
    macroCopiedTitle: 'Macro',
    avatarSelectImage: 'Please select an image file (PNG, JPG, WebP)',
    avatarTitle: 'Avatar',
    avatarUploaded: 'Avatar uploaded successfully',
    cardImportSuccess: 'Card "{name}" loaded into editor!',
    cardImportTitle: 'Import',
    cardImportError: 'Card import error: {error}',
    errorTitle: 'Error',
    charLoaded: 'Character "{name}" loaded into editor',
    charLoadedTitle: 'Editor',
    charLoadError: 'Load error: {error}',
    valNameRequired: 'Please enter character name',
    valFirstMsgRequired: 'Please enter first greeting message',
    valErrorTitle: 'Validation Error',
    charSavedSuccess: 'Character "{name}" saved successfully!',
    charSavedTitle: 'Success',
    charSaveFailed: 'Failed to save character',
    charSaveFailedTitle: 'Save Error',
    formCleared: 'Form cleared',
    jsonImportSuccess: 'Card "{name}" imported successfully',
    jsonImportError: 'JSON reading error: {error}',
    cardDownloaded: 'Card downloaded',
    exportTitle: 'Export',
    pngExportNeedPng: 'PNG export requires a PNG avatar. Upload a PNG image or use JSON export.',
    pngCardDownloaded: 'PNG card downloaded',
    pngExportFailed: 'PNG export failed: {error}',
    exampleTemplateAdded: 'Example template added to dialogue field',
    dialoguesTitle: 'Dialogues',
    compiledPromptCopied: 'Compiled prompt copied',
    promptTitle: 'Prompt',
    wizardDraftInserted: 'Wizard draft inserted into editor',
    wizardTitle: 'Wizard',
  },
};
