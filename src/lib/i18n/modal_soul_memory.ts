export interface ModalSoulMemoryTranslations {
  modalTitle: string;
  modalTitleFallback: string;
  characterLabel: string;
  reflectNow: {
    btn: string;
    busy: string;
    tooltip: string;
  };
  forgetFacts: {
    btn: string;
    tooltip: string;
  };
  openFolder: {
    btn: string;
    tooltip: string;
  };
  reloadTooltip: string;
  metrics: {
    trust: string;
    emotionDecay: string;
    coolingLabel: string;
    coolingTooltip: string;
    factsKnowledge: string;
    factsCount: string;
    identPill: string;
    habitsPill: string;
    topicsDiary: string;
    topicsCount: string;
    diaryCount: string;
    ragChronicles: string;
  };
  tabs: {
    database: string;
    user: string;
    topics: string;
    diary: string;
    logs: string;
  };
  sections: {
    state: string;
    bonds: string;
    history: string;
    files: string;
  };
  sectionsLabel: string;
  intensityLabel: string;
  trustSteps: string[];
  historyTab: {
    searchPlaceholder: string;
    filterAll: string;
    filterEpisodes: string;
    filterDiary: string;
    emptyList: string;
    emptySelect: string;
  };
  filesTab: {
    subtitle: string;
    memoryFile: string;
    userFile: string;
    charsCounter: string;
    unsavedBadge: string;
    savedBadge: string;
    saveBtn: string;
    cancelBtn: string;
    reloadBtn: string;
    savedPathLabel: string;
    unparsedTitle: string;
    openCoreBtn: string;
    openCoreTip: string;
    openChatBtn: string;
    openChatTip: string;
    showLogs: string;
    hideLogs: string;
    eyesTitle: string;
    eyesHint: string;
    eyesMemoryLabel: string;
    eyesUserLabel: string;
  };
  moodPanel: {
    title: string;
    warmth: string;
    energy: string;
    cold: string;
    warm: string;
    flat: string;
    alert: string;
    latestRealization: string;
    noRealization: string;
    want: string;
    noWant: string;
    fear: string;
    noFear: string;
    habitForming: string;
    noHabit: string;
    wantHint: string;
    fearHint: string;
    habitHint: string;
    agendaHint: string;
    focusHint: string;
  };
  becomingPanel: {
    title: string;
    empty: string;
    episodeLabel: string;
  };
  debtsPanel: {
    title: string;
    addBtn: string;
    closeBtn: string;
    newPlaceholder: string;
    addAction: string;
    empty: string;
    deleteTooltip: string;
  };
  attitudePanel: {
    title: string;
    trustScore: string;
    intimacyScore: string;
    daysKnown: string;
    daysSuffix: string;
    lastSeen: string;
    neverSeen: string;
  };
  promisesPanel: {
    title: string;
    addBtn: string;
    closeBtn: string;
    newPlaceholder: string;
    addAction: string;
    empty: string;
    markKept: string;
    markBroken: string;
    markReopen: string;
    statusOpen: string;
    statusKept: string;
    statusBroken: string;
    deleteTooltip: string;
  };
  viewModes: {
    visual: string;
    editMemoryMd: string;
    editUserMd: string;
  };
  batchProgress: {
    accumulatedLabel: string;
    readyBadge: string;
    progressText: string;
    autoDisabled: string;
    autoRunLabel: string;
    stOk: string;
    stNoChange: string;
    stAccumulating: string;
    stSkipped: string;
    stError: string;
    stParseFailed: string;
  };
  editFact: {
    editTooltip: string;
    editPlaceholder: string;
    saveFactBtn: string;
    cancelFactBtn: string;
  };
  databaseTab: {
    rawHeader: string;
    cancel: string;
    saveMemoryMd: string;
    psychologicalTension: string;
    noTension: string;
    decayCounter: string;
    decayTicks: string;
    cognitiveDrives: string;
    agendaLabel: string;
    focusLabel: string;
    defaultAgenda: string;
    defaultFocus: string;
    cognitiveDissonance: string;
    coreIdentityTitle: string;
    addFactBtn: string;
    closeBtn: string;
    newFactPlaceholder: string;
    addBtn: string;
    emptyIdentity: string;
    deleteFactTooltip: string;
    healingLogTitle: string;
  };
  userTab: {
    rawHeader: string;
    cancel: string;
    saveUserMd: string;
    storyIdentity: string;
    roleLabel: string;
    knownAttributesLabel: string;
    notRecorded: string;
    dynamicTension: string;
    defaultDynamic: string;
    unspokenLabel: string;
    preferencesTitle: string;
    addPreferenceBtn: string;
    closeBtn: string;
    newPreferencePlaceholder: string;
    addBtn: string;
    emptyPreferences: string;
    deletePreferenceTooltip: string;
    milestonesTitle: string;
    addMilestoneBtn: string;
    newMilestonePlaceholder: string;
    emptyMilestones: string;
    deleteMilestoneTooltip: string;
  };
  topicsTab: {
    searchPlaceholder: string;
    newTopicBtn: string;
    emptyList: string;
    charsCount: string;
    emptySelect: string;
    viewBtn: string;
    editBtn: string;
    saveBtn: string;
    deleteConfirm: string;
    yes: string;
    no: string;
    deleteTooltip: string;
  };
  diaryTab: {
    subtitle: string;
    generateBtn: string;
    generating: string;
    emptyList: string;
    emptySelect: string;
    entryFrom: string;
    readBtn: string;
    editBtn: string;
    saveBtn: string;
    deleteConfirm: string;
    yes: string;
    no: string;
    deleteTooltip: string;
  };
  logsTab: {
    subtitle: string;
    clearBtn: string;
    openFolderTooltip: string;
    emptyLogs: string;
  };
  forgetOverlay: {
    title: string;
    searchPlaceholder: string;
    selectAll: string;
    deselectAll: string;
    emptySearch: string;
    selectedCount: string;
    cancel: string;
    forgetForever: string;
  };
  categories: {
    identity: string;
    preferences: string;
    milestones: string;
    promises: string;
    debts: string;
  };
  createTopicOverlay: {
    title: string;
    nameLabel: string;
    namePlaceholder: string;
    contentLabel: string;
    contentPlaceholder: string;
    cancel: string;
    createBtn: string;
  };
  bottom: {
    close: string;
  };
  toasts: {
    factsForgotten: string;
    fillTopicFields: string;
    memTooShort: string;
    memSaved: string;
    memSavedTruncated: string;
    memUnparsed: string;
    memSaveError: string;
    userTooShort: string;
    userSaved: string;
    userSavedTruncated: string;
    userUnparsed: string;
    userSaveError: string;
    topicSaved: string;
    topicSaveError: string;
    factForgotten: string;
    factForgetError: string;
    diaryCreated: string;
    diaryError: string;
    topicNeedTitle: string;
    topicNeedContent: string;
    topicCreated: string;
    topicCreateError: string;
    topicDeleted: string;
    topicDeleteError: string;
    diaryDeleted: string;
    diaryDeleteError: string;
    logsCleared: string;
    logsClearError: string;
    factAdded: string;
    prefAdded: string;
    milestoneAdded: string;
    reflectNoChange: string;
    reflectDone: string;
    reflectError: string;
  };
}
export const ruModalSoulMemory: ModalSoulMemoryTranslations = {
  modalTitle: 'Soul Memory • Долговременная память [{name}]',
  modalTitleFallback: 'Soul Memory • Долговременная память',
  characterLabel: 'Персонаж:',
  reflectNow: {
    btn: 'Осмыслить сейчас',
    busy: 'Осмысление…',
    tooltip: 'Запустить консолидацию памяти прямо сейчас (Router / Archivist / Diary)',
  },
  forgetFacts: {
    btn: 'Забыть факты...',
    tooltip: 'Выборочное удаление фактов из долговременной памяти',
  },
  openFolder: {
    btn: 'Папка',
    tooltip: 'Открыть директорию памяти в файловом менеджере',
  },
  reloadTooltip: 'Перезагрузить память с диска',
  metrics: {
    trust: 'Доверие',
    emotionDecay: 'Эмоция / Затухание',
    coolingLabel: 'Остывание:',
    coolingTooltip: '{count}/3 тиков до снижения интенсивности',
    factsKnowledge: 'Факты и знания',
    factsCount: '{count} шт.',
    identPill: 'Идент: {count}',
    habitsPill: 'Привычки: {count}',
    topicsDiary: 'Топики и Дневник',
    topicsCount: '{count} топиков',
    diaryCount: '+ {count} дн.',
    ragChronicles: 'RAG эпизоды и дневниковые хроники',
  },
  tabs: {
    database: 'Личность и состояние (MEMORY)',
    user: 'Профиль пользователя (USER)',
    topics: 'Топики и эпизоды ({count})',
    diary: 'Личный дневник ({count})',
    logs: 'Логи агента',
  },
  sections: {
    state: 'Внутренний мир',
    bonds: 'Узы',
    history: 'Летопись',
    files: 'Файлы',
  },
  sectionsLabel: 'Разделы Soul Memory',
  intensityLabel: 'Интенсивность {intensity} из 5',
  trustSteps: ['Недоверие', 'Настороженность', 'Нейтрально', 'Растущее доверие', 'Глубокая связь', 'Нестабильно'],
  historyTab: {
    searchPlaceholder: 'Поиск по записям…',
    filterAll: 'Всё',
    filterEpisodes: 'Эпизоды',
    filterDiary: 'Дневник',
    emptyList: 'Записей пока нет',
    emptySelect: 'Выберите запись слева',
  },
  filesTab: {
    subtitle: 'Прямое редактирование файлов памяти. Сохранение сразу пишет на диск.',
    memoryFile: 'MEMORY.md',
    userFile: 'USER.md',
    charsCounter: '{count} / минимум {min}',
    unsavedBadge: 'Есть несохранённые изменения',
    savedBadge: 'Сохранено',
    saveBtn: 'Сохранить',
    cancelBtn: 'Отменить',
    reloadBtn: 'Перечитать с диска',
    savedPathLabel: 'Файл:',
    unparsedTitle: 'Не распознано парсером — видно только здесь:',
    openCoreBtn: 'Папка ядра',
    openCoreTip: 'Открыть папку с MEMORY.md и USER.md',
    openChatBtn: 'Папка топиков',
    openChatTip: 'Открыть папку топиков и логов чата',
    showLogs: 'Показать журнал агента',
    hideLogs: 'Скрыть журнал агента',
    eyesTitle: 'Глазами персонажа',
    eyesHint: 'Начало файлов — так их читает модель (целиком — до 6000/3000 символов).',
    eyesMemoryLabel: 'MEMORY.md, начало:',
    eyesUserLabel: 'USER.md, начало:',
  },
  moodPanel: {
    title: 'Настроение',
    warmth: 'Тепло',
    energy: 'Энергия',
    cold: 'холод',
    warm: 'тепло',
    flat: 'вяло',
    alert: 'бодро',
    latestRealization: 'Последнее осознание',
    noRealization: 'Пока нет осознаний — появятся после осмысления.',
    want: 'Хочет',
    noWant: 'Желание не оформлено.',
    fear: 'Боится',
    noFear: 'Страх не оформлен.',
    habitForming: 'Формируется привычка',
    noHabit: 'Привычки в становлении нет.',
    wantHint: 'то, к чему она стремится прямо сейчас',
    fearHint: 'чего она избегает и боится',
    habitHint: 'повторяющееся поведение — признак роста',
    agendaHint: 'подспудная цель в этом разговоре',
    focusHint: 'что занимает её мысли сейчас',
  },
  becomingPanel: {
    title: 'Становление',
    empty: 'Изменений пока не зафиксировано — они появятся, когда персонаж будет меняться.',
    episodeLabel: 'эпизод',
  },
  debtsPanel: {
    title: 'Долги',
    addBtn: 'Добавить долг',
    closeBtn: 'Закрыть',
    newPlaceholder: 'Что должна героиня…',
    addAction: 'Добавить',
    empty: 'Долгов нет.',
    deleteTooltip: 'Удалить долг',
  },
  attitudePanel: {
    title: 'Отношение',
    trustScore: 'Доверие',
    intimacyScore: 'Близость',
    daysKnown: 'Знакомы, дней:',
    daysSuffix: '',
    lastSeen: 'Последний контакт:',
    neverSeen: 'ещё не было',
  },
  promisesPanel: {
    title: 'Обещания',
    addBtn: 'Добавить обещание',
    closeBtn: 'Закрыть',
    newPlaceholder: 'Новое обещание…',
    addAction: 'Добавить',
    empty: 'Открытых обещаний нет.',
    markKept: 'Отметить сдержанным',
    markBroken: 'Отметить нарушенным',
    markReopen: 'Вернуть в открытые',
    statusOpen: 'открыто',
    statusKept: 'сдержано',
    statusBroken: 'нарушено',
    deleteTooltip: 'Удалить обещание',
  },
  viewModes: {
    visual: 'Визуальный вид',
    editMemoryMd: 'Редактировать MEMORY.md',
    editUserMd: 'Редактировать USER.md',
  },
  batchProgress: {
    accumulatedLabel: 'Накоплено сообщений:',
    readyBadge: 'Готово к консолидации',
    progressText: '{accumulated} из {batchSize}',
    autoDisabled: 'Авто-консолидация отключена (ручной режим)',
    autoRunLabel: 'Последний автозапуск:',
    stOk: 'обновлено',
    stNoChange: 'без изменений',
    stAccumulating: 'копит сообщения',
    stSkipped: 'пропущен',
    stError: 'ошибка',
    stParseFailed: 'не разобран',
  },
  editFact: {
    editTooltip: 'Редактировать факт',
    editPlaceholder: 'Отредактируйте текст факта...',
    saveFactBtn: 'Сохранить',
    cancelFactBtn: 'Отмена',
  },
  databaseTab: {
    rawHeader: 'Прямое редактирование <code>MEMORY.md</code> (защита целостности: минимум 100 символов)',
    cancel: 'Отмена',
    saveMemoryMd: 'Сохранить MEMORY.md',
    psychologicalTension: 'Психологическое напряжение',
    noTension: 'Напряжение отсутствует (спокойное состояние).',
    decayCounter: 'Счетчик затухания эмоции:',
    decayTicks: '{count} / 3 тиков',
    cognitiveDrives: 'Когнитивные ориентиры',
    agendaLabel: 'Повестка:',
    focusLabel: 'Фокус:',
    defaultAgenda: 'Наблюдение за диалогом.',
    defaultFocus: 'Текущая беседа.',
    cognitiveDissonance: 'Когнитивный диссонанс',
    coreIdentityTitle: 'Ключевая идентичность и факты о себе ({count})',
    addFactBtn: 'Добавить факт',
    closeBtn: 'Закрыть',
    newFactPlaceholder: 'Введите новый факт идентичности персонажа...',
    addBtn: 'Добавить',
    emptyIdentity: 'Факты идентичности еще не сформированы. Они запишутся автоматически в ходе диалога или могут быть добавлены вручную.',
    deleteFactTooltip: 'Удалить этот факт из памяти',
    healingLogTitle: 'Разрешенные противоречия (Healing Log)',
  },
  userTab: {
    rawHeader: 'Прямое редактирование <code>USER.md</code> (защита целостности: минимум 50 символов)',
    cancel: 'Отмена',
    saveUserMd: 'Сохранить USER.md',
    storyIdentity: 'Идентичность в истории',
    roleLabel: 'Роль:',
    knownAttributesLabel: 'Известные черты:',
    notRecorded: 'Не зафиксированы',
    dynamicTension: 'Динамика и Напряжение',
    defaultDynamic: 'Взаимодействие строится на нейтральном интересе.',
    unspokenLabel: 'Невысказанное:',
    preferencesTitle: 'Привычки и предпочтения пользователя ({count})',
    addPreferenceBtn: 'Добавить привычку',
    closeBtn: 'Закрыть',
    newPreferencePlaceholder: 'Введите предпочтение или привычку (например: любит крепкий кофе без сахара)...',
    addBtn: 'Добавить',
    emptyPreferences: 'Привычки и предпочтения еще не зафиксированы.',
    deletePreferenceTooltip: 'Удалить этот факт',
    milestonesTitle: 'Общие вехи и данные обещания ({count})',
    addMilestoneBtn: 'Добавить веху',
    newMilestonePlaceholder: 'Введите обещание или памятную веху (например: пообещал вернуться до заката)...',
    emptyMilestones: 'Обещания и памятные события пока не зафиксированы.',
    deleteMilestoneTooltip: 'Удалить это обещание',
  },
  topicsTab: {
    searchPlaceholder: 'Поиск по топикам и эпизодам...',
    newTopicBtn: 'Новый топик',
    emptyList: 'Топики не найдены',
    charsCount: '{count} симв.',
    emptySelect: 'Выберите топик в списке слева или создайте новый',
    viewBtn: 'Просмотр',
    editBtn: 'Редактировать',
    saveBtn: 'Сохранить',
    deleteConfirm: 'Удалить?',
    yes: 'Да',
    no: 'Нет',
    deleteTooltip: 'Удалить этот топик',
  },
  diaryTab: {
    subtitle: 'Записи персонажа от первого лица по дням диалога:',
    generateBtn: 'Написать запись дневника',
    generating: 'Генерация дневника…',
    emptyList: 'Записей дневника нет',
    emptySelect: 'Выберите дату слева',
    entryFrom: 'Запись от {date}',
    readBtn: 'Чтение',
    editBtn: 'Редактировать',
    saveBtn: 'Сохранить',
    deleteConfirm: 'Удалить?',
    yes: 'Да',
    no: 'Нет',
    deleteTooltip: 'Удалить запись дневника',
  },
  logsTab: {
    subtitle: 'Журнал событий фонового агента памяти (Router, Archivist, Diary):',
    clearBtn: 'Очистить журнал',
    openFolderTooltip: 'Открыть папку памяти',
    emptyLogs: 'Журнал логов пуст. События будут регистрироваться по мере ведения диалога.',
  },
  forgetOverlay: {
    title: 'Выборочное удаление фактов из памяти',
    searchPlaceholder: 'Фильтр по тексту фактов...',
    selectAll: 'Выбрать все',
    deselectAll: 'Снять выбор',
    emptySearch: 'Факты не найдены.',
    selectedCount: 'Выбрано для удаления:',
    cancel: 'Отмена',
    forgetForever: 'Забыть навсегда ({count})',
  },
  categories: {
    identity: 'Идентичность',
    preferences: 'Привычки пользователя',
    milestones: 'Вехи и обещания',
    promises: 'Обещания',
    debts: 'Долги',
  },
  createTopicOverlay: {
    title: 'Создание нового топика памяти',
    nameLabel: 'Название топика (без .md):',
    namePlaceholder: 'например: favorite_tea, secret_hideout...',
    contentLabel: 'Содержимое топика (эпизод / знания):',
    contentPlaceholder: 'Опишите информацию или событие...',
    cancel: 'Отмена',
    createBtn: 'Создать топик',
  },
  bottom: {
    close: 'Закрыть',
  },
  toasts: {
    factsForgotten: 'Забыто фактов: {count}',
    fillTopicFields: 'Заполните заголовок и содержимое топика',
    memTooShort: 'Файл MEMORY.md должен содержать не менее 100 символов!',
    memSaved: 'Файл MEMORY.md успешно обновлен и синхронизирован!',
    memSavedTruncated: 'MEMORY.md сохранён, но хвост ({lines} строк) урезан в {file} — файл превышает лимит.',
    memUnparsed: 'Разделы {sections} сохранены в файл, но не распознаны и видны только в режиме файла.',
    memSaveError: 'Ошибка сохранения MEMORY.md',
    userTooShort: 'Файл USER.md должен содержать не менее 50 символов!',
    userSaved: 'Файл USER.md успешно сохранен!',
    userSavedTruncated: 'USER.md сохранён, но хвост ({lines} строк) урезан в {file} — файл превышает лимит.',
    userUnparsed: 'Разделы {sections} сохранены в файл, но не распознаны и видны только в режиме файла.',
    userSaveError: 'Ошибка сохранения USER.md',
    topicSaved: 'Топик {name} сохранен!',
    topicSaveError: 'Ошибка сохранения топика',
    factForgotten: 'Факт забыт: "{text}"',
    factForgetError: 'Ошибка удаления факта',
    diaryCreated: 'Запись в дневнике успешно создана!',
    diaryError: 'Ошибка генерации дневника',
    topicNeedTitle: 'Введите название топика!',
    topicNeedContent: 'Содержимое топика не может быть пустым!',
    topicCreated: 'Топик «{title}» создан!',
    topicCreateError: 'Ошибка создания топика',
    topicDeleted: 'Топик «{name}» удален',
    topicDeleteError: 'Ошибка удаления топика',
    diaryDeleted: 'Запись дневника «{name}» удалена',
    diaryDeleteError: 'Ошибка удаления записи дневника',
    logsCleared: 'Журнал событий Soul Memory очищен',
    logsClearError: 'Ошибка очистки логов',
    factAdded: 'Факт идентичности добавлен',
    prefAdded: 'Предпочтение пользователя сохранено',
    milestoneAdded: 'Веха отношений добавлена',
    reflectNoChange: 'Нет новых значимых событий для фиксации',
    reflectDone: 'Осмысление завершено',
    reflectError: 'Ошибка при осмыслении памяти',
  },
};
export const enModalSoulMemory: ModalSoulMemoryTranslations = {
  modalTitle: 'Soul Memory • Long-term Memory [{name}]',
  modalTitleFallback: 'Soul Memory • Long-term Memory',
  characterLabel: 'Character:',
  reflectNow: {
    btn: 'Reflect Now',
    busy: 'Reflecting…',
    tooltip: 'Run memory consolidation pipeline now (Router / Archivist / Diary)',
  },
  forgetFacts: {
    btn: 'Forget Facts...',
    tooltip: 'Selectively remove facts from long-term memory',
  },
  openFolder: {
    btn: 'Folder',
    tooltip: 'Open memory directory in the file manager',
  },
  reloadTooltip: 'Reload memory from disk',
  metrics: {
    trust: 'Trust',
    emotionDecay: 'Emotion / Decay',
    coolingLabel: 'Cooling:',
    coolingTooltip: '{count}/3 ticks before intensity decay',
    factsKnowledge: 'Facts & Knowledge',
    factsCount: '{count} items',
    identPill: 'Ident: {count}',
    habitsPill: 'Habits: {count}',
    topicsDiary: 'Topics & Diary',
    topicsCount: '{count} topics',
    diaryCount: '+ {count} days',
    ragChronicles: 'RAG episodes and diary chronicles',
  },
  tabs: {
    database: 'Personality & State (MEMORY)',
    user: 'User Profile (USER)',
    topics: 'Topics & Episodes ({count})',
    diary: 'Personal Diary ({count})',
    logs: 'Agent Logs',
  },
  sections: {
    state: 'Inner World',
    bonds: 'Bonds',
    history: 'Chronicle',
    files: 'Files',
  },
  sectionsLabel: 'Soul Memory sections',
  intensityLabel: 'Intensity {intensity} of 5',
  trustSteps: ['Distrustful', 'Wary', 'Neutral', 'Developing Trust', 'Deeply Bound', 'Unstable'],
  historyTab: {
    searchPlaceholder: 'Search entries…',
    filterAll: 'All',
    filterEpisodes: 'Episodes',
    filterDiary: 'Diary',
    emptyList: 'No entries yet',
    emptySelect: 'Select an entry on the left',
  },
  filesTab: {
    subtitle: 'Direct memory file editing. Saving writes to disk immediately.',
    memoryFile: 'MEMORY.md',
    userFile: 'USER.md',
    charsCounter: '{count} / minimum {min}',
    unsavedBadge: 'Unsaved changes',
    savedBadge: 'Saved',
    saveBtn: 'Save',
    cancelBtn: 'Discard',
    reloadBtn: 'Reload from disk',
    savedPathLabel: 'File:',
    unparsedTitle: 'Not parsed — visible here only:',
    openCoreBtn: 'Core folder',
    openCoreTip: 'Open the folder with MEMORY.md and USER.md',
    openChatBtn: 'Topics folder',
    openChatTip: 'Open the chat topics and logs folder',
    showLogs: 'Show agent log',
    hideLogs: 'Hide agent log',
    eyesTitle: 'Through her eyes',
    eyesHint: 'File heads — how the model reads them (full files up to 6000/3000 chars).',
    eyesMemoryLabel: 'MEMORY.md, head:',
    eyesUserLabel: 'USER.md, head:',
  },
  moodPanel: {
    title: 'Mood',
    warmth: 'Warmth',
    energy: 'Energy',
    cold: 'cold',
    warm: 'warm',
    flat: 'flat',
    alert: 'alert',
    latestRealization: 'Latest realization',
    noRealization: 'No realizations yet — they appear after consolidation.',
    want: 'Wants',
    noWant: 'No current desire.',
    fear: 'Fears',
    noFear: 'No current fear.',
    habitForming: 'Forming habit',
    noHabit: 'No forming habit.',
    wantHint: 'what she is reaching for right now',
    fearHint: 'what she avoids and fears',
    habitHint: 'repeated behavior — a sign of growth',
    agendaHint: 'subtextual goal in this conversation',
    focusHint: 'what occupies her mind now',
  },
  becomingPanel: {
    title: 'Becoming',
    empty: 'No changes recorded yet — they appear as she evolves.',
    episodeLabel: 'episode',
  },
  debtsPanel: {
    title: 'Debts',
    addBtn: 'Add debt',
    closeBtn: 'Close',
    newPlaceholder: 'What does she owe…',
    addAction: 'Add',
    empty: 'No debts.',
    deleteTooltip: 'Delete debt',
  },
  attitudePanel: {
    title: 'Attitude',
    trustScore: 'Trust',
    intimacyScore: 'Intimacy',
    daysKnown: 'Days known:',
    daysSuffix: '',
    lastSeen: 'Last seen:',
    neverSeen: 'not yet',
  },
  promisesPanel: {
    title: 'Promises',
    addBtn: 'Add promise',
    closeBtn: 'Close',
    newPlaceholder: 'New promise…',
    addAction: 'Add',
    empty: 'No open promises.',
    markKept: 'Mark kept',
    markBroken: 'Mark broken',
    markReopen: 'Reopen',
    statusOpen: 'open',
    statusKept: 'kept',
    statusBroken: 'broken',
    deleteTooltip: 'Delete promise',
  },
  viewModes: {
    visual: 'Visual View',
    editMemoryMd: 'Edit MEMORY.md',
    editUserMd: 'Edit USER.md',
  },
  batchProgress: {
    accumulatedLabel: 'Accumulated messages:',
    readyBadge: 'Ready to consolidate',
    progressText: '{accumulated} of {batchSize}',
    autoDisabled: 'Auto-consolidation disabled (manual mode)',
    autoRunLabel: 'Last auto-run:',
    stOk: 'updated',
    stNoChange: 'no changes',
    stAccumulating: 'accumulating',
    stSkipped: 'skipped',
    stError: 'error',
    stParseFailed: 'unparsed',
  },
  editFact: {
    editTooltip: 'Edit fact',
    editPlaceholder: 'Edit fact text...',
    saveFactBtn: 'Save',
    cancelFactBtn: 'Cancel',
  },
  databaseTab: {
    rawHeader: 'Direct editing of <code>MEMORY.md</code> (integrity check: min 100 chars)',
    cancel: 'Cancel',
    saveMemoryMd: 'Save MEMORY.md',
    psychologicalTension: 'Psychological Tension',
    noTension: 'No tension (calm state).',
    decayCounter: 'Emotional decay counter:',
    decayTicks: '{count} / 3 ticks',
    cognitiveDrives: 'Cognitive Drives',
    agendaLabel: 'Agenda:',
    focusLabel: 'Focus:',
    defaultAgenda: 'Observing conversation.',
    defaultFocus: 'Current dialogue.',
    cognitiveDissonance: 'Cognitive Dissonance',
    coreIdentityTitle: 'Core Identity & Self Facts ({count})',
    addFactBtn: 'Add Fact',
    closeBtn: 'Close',
    newFactPlaceholder: 'Enter new identity fact for character...',
    addBtn: 'Add',
    emptyIdentity: 'Identity facts not formed yet. They will be generated during conversation or can be added manually.',
    deleteFactTooltip: 'Delete this fact from memory',
    healingLogTitle: 'Resolved Contradictions (Healing Log)',
  },
  userTab: {
    rawHeader: 'Direct editing of <code>USER.md</code> (integrity check: min 50 chars)',
    cancel: 'Cancel',
    saveUserMd: 'Save USER.md',
    storyIdentity: 'Story Identity',
    roleLabel: 'Role:',
    knownAttributesLabel: 'Known Traits:',
    notRecorded: 'Not recorded',
    dynamicTension: 'Dynamics & Tension',
    defaultDynamic: 'Interaction is built on neutral interest.',
    unspokenLabel: 'Unspoken:',
    preferencesTitle: 'User Preferences & Habits ({count})',
    addPreferenceBtn: 'Add Habit',
    closeBtn: 'Close',
    newPreferencePlaceholder: 'Enter preference or habit (e.g. likes strong coffee without sugar)...',
    addBtn: 'Add',
    emptyPreferences: 'Habits and preferences not recorded yet.',
    deletePreferenceTooltip: 'Delete this fact',
    milestonesTitle: 'Shared Milestones & Promises ({count})',
    addMilestoneBtn: 'Add Milestone',
    newMilestonePlaceholder: 'Enter promise or milestone (e.g. promised to return before sunset)...',
    emptyMilestones: 'Promises and milestones not recorded yet.',
    deleteMilestoneTooltip: 'Delete this promise',
  },
  topicsTab: {
    searchPlaceholder: 'Search topics and episodes...',
    newTopicBtn: 'New Topic',
    emptyList: 'No topics found',
    charsCount: '{count} chars',
    emptySelect: 'Select a topic from the left list or create a new one',
    viewBtn: 'View',
    editBtn: 'Edit',
    saveBtn: 'Save',
    deleteConfirm: 'Delete?',
    yes: 'Yes',
    no: 'No',
    deleteTooltip: 'Delete this topic',
  },
  diaryTab: {
    subtitle: 'First-person character diary entries by conversation days:',
    generateBtn: 'Write Diary Entry',
    generating: 'Generating diary…',
    emptyList: 'No diary entries',
    emptySelect: 'Select a date on the left',
    entryFrom: 'Entry from {date}',
    readBtn: 'Read',
    editBtn: 'Edit',
    saveBtn: 'Save',
    deleteConfirm: 'Delete?',
    yes: 'Yes',
    no: 'No',
    deleteTooltip: 'Delete diary entry',
  },
  logsTab: {
    subtitle: 'Memory background agent event log (Router, Archivist, Diary):',
    clearBtn: 'Clear Log',
    openFolderTooltip: 'Open memory folder',
    emptyLogs: 'Log is empty. Events will be registered as conversations progress.',
  },
  forgetOverlay: {
    title: 'Selectively Remove Facts from Memory',
    searchPlaceholder: 'Filter facts text...',
    selectAll: 'Select All',
    deselectAll: 'Deselect All',
    emptySearch: 'No facts found.',
    selectedCount: 'Selected for removal:',
    cancel: 'Cancel',
    forgetForever: 'Forget Forever ({count})',
  },
  categories: {
    identity: 'Identity',
    preferences: 'User Habits',
    milestones: 'Milestones & Promises',
    promises: 'Promises',
    debts: 'Debts',
  },
  createTopicOverlay: {
    title: 'Create New Memory Topic',
    nameLabel: 'Topic Name (without .md):',
    namePlaceholder: 'e.g. favorite_tea, secret_hideout...',
    contentLabel: 'Topic Content (episode / knowledge):',
    contentPlaceholder: 'Describe the info or event...',
    cancel: 'Cancel',
    createBtn: 'Create Topic',
  },
  bottom: {
    close: 'Close',
  },
  toasts: {
    factsForgotten: 'Forgotten facts: {count}',
    fillTopicFields: 'Please fill topic title and content',
    memTooShort: 'MEMORY.md must contain at least 100 characters!',
    memSaved: 'MEMORY.md successfully updated and synced!',
    memSavedTruncated: 'MEMORY.md saved, but the tail ({lines} lines) was trimmed into {file} — file exceeds the limit.',
    memUnparsed: 'Sections {sections} were saved to the file but not recognized, visible in file mode only.',
    memSaveError: 'Failed to save MEMORY.md',
    userTooShort: 'USER.md must contain at least 50 characters!',
    userSaved: 'USER.md successfully saved!',
    userSavedTruncated: 'USER.md saved, but the tail ({lines} lines) was trimmed into {file} — file exceeds the limit.',
    userUnparsed: 'Sections {sections} were saved to the file but not recognized, visible in file mode only.',
    userSaveError: 'Failed to save USER.md',
    topicSaved: 'Topic {name} saved!',
    topicSaveError: 'Failed to save topic',
    factForgotten: 'Fact forgotten: "{text}"',
    factForgetError: 'Failed to delete fact',
    diaryCreated: 'Diary entry successfully created!',
    diaryError: 'Failed to generate diary entry',
    topicNeedTitle: 'Enter a topic title!',
    topicNeedContent: 'Topic content cannot be empty!',
    topicCreated: 'Topic “{title}” created!',
    topicCreateError: 'Failed to create topic',
    topicDeleted: 'Topic “{name}” deleted',
    topicDeleteError: 'Failed to delete topic',
    diaryDeleted: 'Diary entry “{name}” deleted',
    diaryDeleteError: 'Failed to delete diary entry',
    logsCleared: 'Soul Memory event log cleared',
    logsClearError: 'Failed to clear logs',
    factAdded: 'Identity fact added',
    prefAdded: 'User preference saved',
    milestoneAdded: 'Relationship milestone added',
    reflectNoChange: 'No significant new events to record',
    reflectDone: 'Reflection complete',
    reflectError: 'Failed to reflect on memory',
  },
};
