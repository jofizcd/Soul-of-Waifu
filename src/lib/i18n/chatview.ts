export interface ChatViewTranslations {
  characterPickerTip: string;
  characterPicker: {
    title: string;
    subtitle: string;
    searchPh: string;
    all: string;
    empty: string;
    emptyHint: string;
    active: string;
    select: string;
    total: string;
    openHub: string;
    reset: string;
  };
  taglineFallback: string;
  providerActive: string;
  ambientOn: string;
  ambientOff: string;
  ambientMuted: string;
  ambientDefault: string;
  wallpaperTip: string;
  authorNotesTip: string;
  summaryTip: string;
  soulMemoryTip: string;
  soulMemoryActive: string;
  statusHudTip: string;
  statusHudTitle: string;
  statusHudEmpty: string;
  statusHudEmptyHint: string;
  openInventoryWindow: string;
  inventoryTitle: string;
  inventoryEmpty: string;
  addItemPh: string;
  resetVarsBtn: string;
  resetVarsConfirm: string;
  ownerCharacter: string;
  ownerPlayer: string;
  ownerShared: string;
  sectionCharacterDesc: string;
  sectionPlayerDesc: string;
  sectionSharedDesc: string;
  choicesEmpty: string;
  historyHint: string;
  hiddenFromPromptHint: string;
  noTemplateHint: string;
  flagOn: string;
  flagOff: string;
  moreEntries: string;
  decreaseTitle: string;
  increaseTitle: string;
  expandTitle: string;
  inventoryModal: {
    title: string;
    subtitle: string;
    searchPlaceholder: string;
    emptyTitle: string;
    emptyCollection: string;
    addEntryPh: string;
    useEntry: string;
    slotsTitle: string;
    removeTitle: string;
    addTitle: string;
    clearTitle: string;
  };
  moreTip: string;
  menu: {
    about: string;
    newChat: string;
    myChats: string;
    voice: string;
    expressions: string;
    editCharacter: string;
    switchPreset: string;
    exportSow: string;
    importSow: string;
    clearHistory: string;
  };
  clearTitle: string;
  clearText: string;
  clearConfirm: string;
  clearWithMemory: string;
  newChatSummaryTitle: string;
  newChatSummaryText: string;
  newChatSummaryYes: string;
  newChatSummaryNo: string;
  newChatMemoryTitle: string;
  newChatMemoryText: string;
  newChatMemoryFresh: string;
  newChatMemoryCopy: string;
  newChatCarriedSummary: string;
  newChatCarriedMemory: string;
  newChatMemoryEmpty: string;
  newChatMemoryCopyFail: string;
  newChatMemoryCleared: string;
  newChatMemoryClearFail: string;
  newBranchSummaryTitle: string;
  newBranchRebuildAction: string;
  newBranchRebuild: string;
  newBranchRebuildFailed: string;
  newBranchSummaryText: string;
  newBranchMemoryTitle: string;
  newBranchMemoryText: string;
  newBranchCarriedSummary: string;
  newBranchCarriedMemory: string;
  newBranchMemoryCleared: string;
  branchNamePrefix: string;
  defaultChatName: string;
  renameChatTitle: string;
  chatNameLabel: string;
  chatNamePlaceholder: string;
  chatRenamed: string;
  renameChatError: string;
  deleteChatTitle: string;
  deleteChatText: string;
  chatDeleted: string;
  deleteChatError: string;
  rename: string;
  delete: string;
  importPickerTitle: string;
  importFilterName: string;
  exportSowTitle: string;
  exportSowFilter1: string;
  exportSowFilter2: string;
  locale: string;
  toasts: {
    historyCleared: string;
    historyAndMemoryCleared: string;
    chatTitle: string;
    chatCreated: string;
    chatCreateFail: string;
    branchCreated: string;
    branchCreateFail: string;
    chatSwitchFail: string;
    noChatToExport: string;
    exportTitle: string;
    dialogImported: string;
    importTitle: string;
    importFail: string;
    dialogSaved: string;
    backupSaved: string;
    backupSavedPath: string;
    presetSwitched: string;
    presetSwitchFail: string;
  };
};
export const ruChatview: ChatViewTranslations = {
  characterPickerTip: 'Сменить активного персонажа',
  characterPicker: {
    title: 'Выбор персонажа',
    subtitle: 'Выберите собеседника для переключения диалога',
    searchPh: 'Поиск по имени или описанию...',
    all: 'Все',
    empty: 'Персонажи не найдены',
    emptyHint: 'Попробуйте изменить поисковый запрос',
    active: 'Текущий',
    select: 'Выбрать',
    total: 'Всего персонажей: {count}',
    openHub: 'Открыть Хаб',
    reset: 'Сбросить фильтры',
  },
  taglineFallback: 'Персональный AI-компаньон • Онлайн',
  providerActive: '{label} — активный метод общения этого персонажа',
  ambientOn: 'Эмбиент играет: {label}. Нажмите для панели',
  ambientOff: 'Эмбиент выключен. Нажмите для панели',
  ambientMuted: 'Выключен',
  ambientDefault: 'Эмбиент',
  wallpaperTip: 'Сменить фон чата',
  authorNotesTip: 'Заметки автора',
  summaryTip: 'Редактировать саммари диалога',
  soulMemoryTip: 'Дневник и память Soul Memory',
  soulMemoryActive: 'Soul Memory: {emotion} • {trust}',
  statusHudTip: 'Характеристики и Инвентарь',
  statusHudTitle: 'Панель Состояния',
  statusHudEmpty: 'У персонажа нет переменных состояния',
  statusHudEmptyHint: 'Добавьте их кнопкой «Переменная» в редакторе персонажа',
  openInventoryWindow: 'Открыть коллекции',
  inventoryTitle: 'Коллекции',
  inventoryEmpty: 'Записей пока нет',
  addItemPh: 'Добавить запись...',
  resetVarsBtn: 'Сбросить к исходным',
  resetVarsConfirm: 'Сбросить все переменные к начальным значениям персонажа?',
  ownerCharacter: 'Персонаж',
  ownerPlayer: 'Игрок',
  ownerShared: 'Общее',
  sectionCharacterDesc: 'Самочувствие, настроение и состояние персонажа',
  sectionPlayerDesc: 'Твоё состояние как игрока',
  sectionSharedDesc: 'Общий фон сцены для вас обоих',
  choicesEmpty: 'Нет вариантов — задайте опции в схеме персонажа.',
  historyHint: 'Хранится до 20 последних изменений для отката при удалении / регенерации.',
  hiddenFromPromptHint: 'Скрыта из промпта — модель её не видит, но изменения отслеживаются',
  noTemplateHint: 'Без системного промпта — модель игнорирует эту запись',
  flagOn: 'вкл',
  flagOff: 'выкл',
  moreEntries: '+ ещё {count}',
  decreaseTitle: 'Уменьшить',
  increaseTitle: 'Увеличить',
  expandTitle: 'Показать варианты',
  inventoryModal: {
    title: 'Коллекции и заметки',
    subtitle: 'Списки фактов, вещей и находок (одиночный чат)',
    searchPlaceholder: 'Поиск записей...',
    emptyTitle: 'Нет коллекций',
    emptyCollection: 'Пока пусто',
    addEntryPh: 'Новая запись...',
    useEntry: 'Использовать (убрать 1)',
    slotsTitle: 'Слоты',
    removeTitle: 'Убрать',
    addTitle: 'Добавить',
    clearTitle: 'Очистить',
  },
  moreTip: 'Дополнительные опции диалога',
  menu: {
    about: 'О персонаже',
    newChat: 'Новый чат',
    myChats: 'Мои чаты',
    voice: 'Настройки голоса и TTS',
    expressions: 'Визуализация персонажа',
    editCharacter: 'Редактор персонажа',
    switchPreset: 'Сменить системный промпт',
    exportSow: 'Экспорт бэкапа (.sowchat)',
    importSow: 'Импорт бэкапа (.sowchat)',
    clearHistory: 'Очистить историю'
  },
  clearTitle: 'Очистить историю диалога',
  clearText: 'Вы уверены, что хотите очистить историю диалога? Все сообщения, кроме первого, будут удалены. Кнопка ниже удалит ещё и Soul Memory с саммари.',
  clearConfirm: 'Очистить',
  clearWithMemory: 'Очистить вместе с Soul Memory и Саммари',
  newChatSummaryTitle: 'Перенести саммари?',
  newChatSummaryText: 'В текущем чате есть саммари. Перенести его в новый чат как отправную точку истории?',
  newChatSummaryYes: 'Перенести',
  newChatSummaryNo: 'Не надо',
  newChatMemoryTitle: 'Память нового чата',
  newChatMemoryText: 'Начать с чистой Soul Memory, включая «Узы», или перенести её из текущего чата? Сводка переносится отдельно и может содержать события из старого чата.',
  newChatMemoryFresh: 'Начать с чистой',
  newChatMemoryCopy: 'Перенести из текущего',
  newChatCarriedSummary: 'Саммари перенесено в новый чат',
  newChatCarriedMemory: 'Память перенесена в новый чат (файлов: {count})',
  newChatMemoryEmpty: 'В текущем чате память пуста — новый чат начат с чистой памятью',
  newChatMemoryCopyFail: 'Не удалось перенести память: {error}',
  newChatMemoryCleared: 'Новый чат начат с чистой памятью, включая «Узы»',
  newChatMemoryClearFail: 'Не удалось очистить память: {error}',
  newBranchSummaryTitle: 'Перенести саммари в ветку?',
  newBranchRebuildAction: 'Создать саммари',
  newBranchRebuild: 'Старое саммари может включать события после развилки. Создать новое по сообщениям ветки через выбранную модель?',
  newBranchRebuildFailed: 'Ветка сохранена без саммари. Сжатие можно повторить в инспекторе контекста.',
  newBranchSummaryText: 'В исходном чате есть саммари. Перенести его в новую ветку как отправную точку истории?',
  newBranchMemoryTitle: 'Память новой ветки',
  newBranchMemoryText: 'Начать ветку с чистой Soul Memory или перенести память до точки ветвления? Сводка переносится отдельно.',
  newBranchCarriedSummary: 'Саммари перенесено в новую ветку',
  newBranchCarriedMemory: 'Память перенесена в новую ветку (файлов: {count})',
  newBranchMemoryCleared: 'Память этой ветки очищена — общая память персонажа сохранена',
  branchNamePrefix: 'Ветка от',
  defaultChatName: 'Основной',
  renameChatTitle: 'Переименовать чат',
  chatNameLabel: 'Название чата',
  chatNamePlaceholder: 'Например: Новая ветка',
  chatRenamed: 'Чат переименован',
  renameChatError: 'Ошибка переименования: {error}',
  deleteChatTitle: 'Удалить чат?',
  deleteChatText: 'Вы действительно хотите удалить ветку «{name}»? Сообщения этой ветки будут удалены.',
  chatDeleted: 'Чат удалён',
  deleteChatError: 'Ошибка удаления: {error}',
  rename: 'Переименовать',
  delete: 'Удалить',
  importPickerTitle: 'Выберите файл диалога (.sowchat или .json)',
  importFilterName: 'Soul of Waifu Chat (*.sowchat, *.json)',
  exportSowTitle: 'Сохранить бэкап диалога (.sowchat)',
  exportSowFilter1: 'Soul of Waifu Chat (*.sowchat)',
  exportSowFilter2: 'JSON (*.json)',
  locale: 'ru-RU',
  toasts: {
    historyCleared: 'История диалога очищена (первое сообщение сохранено)',
    historyAndMemoryCleared: 'Чат, Soul Memory и саммари очищены',
    chatTitle: 'Чат',
    chatCreated: 'Новый чат создан',
    chatCreateFail: 'Не удалось создать чат: {error}',
    branchCreated: 'Новая ветка диалога создана',
    branchCreateFail: 'Не удалось создать ветку: {error}',
    chatSwitchFail: 'Не удалось переключить чат: {error}',
    noChatToExport: 'Нет активного чата для экспорта',
    exportTitle: 'Экспорт',
    dialogImported: 'Диалог «{name}» успешно импортирован!',
    importTitle: 'Импорт',
    importFail: 'Ошибка импорта чата: {error}',
    dialogSaved: 'Диалог сохранён: {path}',
    backupSaved: 'Бэкап диалога сохранён в формате .sowchat',
    backupSavedPath: 'Бэкап сохранён: {path}',
    presetSwitched: 'Системный промпт сменён на {name}',
    presetSwitchFail: 'Не удалось сменить промпт: {error}'
  }
};
export const enChatview: ChatViewTranslations = {
  characterPickerTip: 'Switch active character',
  characterPicker: {
    title: 'Select Character',
    subtitle: 'Choose a character to switch your dialogue to',
    searchPh: 'Search by name or description...',
    all: 'All',
    empty: 'No characters found',
    emptyHint: 'Try changing your search query',
    active: 'Active',
    select: 'Select',
    total: 'Total characters: {count}',
    openHub: 'Open Hub',
    reset: 'Reset filters',
  },
  taglineFallback: 'Personal AI companion • Online',
  providerActive: '{label} — this character\u2019s active chat method',
  ambientOn: 'Ambience playing: {label}. Click for panel',
  ambientOff: 'Ambience off. Click for panel',
  ambientMuted: 'Muted',
  ambientDefault: 'Ambience',
  wallpaperTip: 'Change chat background',
  authorNotesTip: 'Author Notes',
  summaryTip: 'Edit dialogue summary',
  soulMemoryTip: 'Soul Memory diary',
  soulMemoryActive: 'Soul Memory: {emotion} • {trust}',
  statusHudTip: 'Status & Inventory HUD',
  statusHudTitle: 'Status & Inventory Panel',
  statusHudEmpty: 'No state variables configured for this character',
  statusHudEmptyHint: 'Add them with the "Variable" button in the character editor',
  openInventoryWindow: 'Open collections',
  inventoryTitle: 'Collections',
  inventoryEmpty: 'No entries yet',
  addItemPh: 'Add entry...',
  resetVarsBtn: 'Reset to initial',
  resetVarsConfirm: 'Reset all variables to character initial values?',
  ownerCharacter: 'Character',
  ownerPlayer: 'Player',
  ownerShared: 'Shared',
  sectionCharacterDesc: 'The character’s condition, mood and state',
  sectionPlayerDesc: 'Your state as the player',
  sectionSharedDesc: 'Shared scene background for both of you',
  choicesEmpty: 'No options defined — edit the character schema.',
  historyHint: 'Up to 20 recent changes kept for rollback on delete / regenerate.',
  hiddenFromPromptHint: 'Hidden from prompt — the model does not see it, but changes are tracked',
  noTemplateHint: 'No system prompt — the model ignores this entry',
  flagOn: 'on',
  flagOff: 'off',
  moreEntries: '+ {count} more',
  decreaseTitle: 'Decrease',
  increaseTitle: 'Increase',
  expandTitle: 'Show options',
  inventoryModal: {
    title: 'Collections & notes',
    subtitle: 'Fact, belonging and finding lists (single chat)',
    searchPlaceholder: 'Search entries...',
    emptyTitle: 'No collections',
    emptyCollection: 'Empty for now',
    addEntryPh: 'New entry...',
    useEntry: 'Use (remove 1)',
    slotsTitle: 'Slots',
    removeTitle: 'Remove',
    addTitle: 'Add',
    clearTitle: 'Clear',
  },
  moreTip: 'More dialogue options',
  menu: {
    about: 'About character',
    newChat: 'New chat',
    myChats: 'My chats',
    voice: 'Voice & TTS settings',
    expressions: 'Character visualization',
    editCharacter: 'Edit character',
    switchPreset: 'Switch system prompt',
    exportSow: 'Export backup (.sowchat)',
    importSow: 'Import backup (.sowchat)',
    clearHistory: 'Clear history'
  },
  clearTitle: 'Clear dialogue history',
  clearText: 'Are you sure you want to clear the dialogue history? All messages except the first will be deleted. The button below also wipes Soul Memory and the summary.',
  clearConfirm: 'Clear',
  clearWithMemory: 'Clear with Soul Memory and Summary',
  newChatSummaryTitle: 'Carry over the summary?',
  newChatSummaryText: 'The current chat has a summary. Carry it into the new chat as the story starting point?',
  newChatSummaryYes: 'Carry over',
  newChatSummaryNo: 'Skip',
  newChatMemoryTitle: 'New chat Soul Memory',
  newChatMemoryText: 'Start with fresh Soul Memory, including Bonds, or carry it over from this chat? The summary is a separate choice and may contain past events.',
  newChatMemoryFresh: 'Start clean',
  newChatMemoryCopy: 'Copy from current',
  newChatCarriedSummary: 'Summary carried into the new chat',
  newChatCarriedMemory: 'Memory carried into the new chat ({count} files)',
  newChatMemoryEmpty: 'Current chat memory is empty — new chat started clean',
  newChatMemoryCopyFail: 'Failed to carry memory: {error}',
  newChatMemoryCleared: 'New chat started with clean memory, including Bonds',
  newChatMemoryClearFail: 'Failed to clear memory: {error}',
  newBranchSummaryTitle: 'Carry over summary to branch?',
  newBranchRebuildAction: 'Generate summary',
  newBranchRebuild: 'The old summary may include later events. Generate a new one from the branch history using the selected model?',
  newBranchRebuildFailed: 'Branch saved without a summary. Retry compression in the context inspector.',
  newBranchSummaryText: 'The source chat has a summary. Carry it over into the new branch as the story starting point?',
  newBranchMemoryTitle: 'New branch Soul Memory',
  newBranchMemoryText: 'Start the branch with fresh Soul Memory or carry over memory up to the branching point? The summary is a separate choice.',
  newBranchCarriedSummary: 'Summary carried into the new branch',
  newBranchCarriedMemory: 'Memory carried into the new branch ({count} files)',
  newBranchMemoryCleared: 'Branch memory cleared - character-wide memory kept',
  branchNamePrefix: 'Branch from',
  defaultChatName: 'Main',
  renameChatTitle: 'Rename chat',
  chatNameLabel: 'Chat name',
  chatNamePlaceholder: 'For example: New branch',
  chatRenamed: 'Chat renamed',
  renameChatError: 'Rename failed: {error}',
  deleteChatTitle: 'Delete chat?',
  deleteChatText: 'Are you sure you want to delete the branch "{name}"? Its messages will be removed.',
  chatDeleted: 'Chat deleted',
  deleteChatError: 'Delete failed: {error}',
  rename: 'Rename',
  delete: 'Delete',
  importPickerTitle: 'Select a dialogue file (.sowchat or .json)',
  importFilterName: 'Soul of Waifu Chat (*.sowchat, *.json)',
  exportSowTitle: 'Save dialogue backup (.sowchat)',
  exportSowFilter1: 'Soul of Waifu Chat (*.sowchat)',
  exportSowFilter2: 'JSON (*.json)',
  locale: 'en-US',
  toasts: {
    historyCleared: 'Dialogue history cleared (first message kept)',
    historyAndMemoryCleared: 'Chat, Soul Memory and summary cleared',
    chatTitle: 'Chat',
    chatCreated: 'New chat created',
    chatCreateFail: 'Failed to create chat: {error}',
    branchCreated: 'New dialogue branch created',
    branchCreateFail: 'Failed to create branch: {error}',
    chatSwitchFail: 'Failed to switch chat: {error}',
    noChatToExport: 'No active chat to export',
    exportTitle: 'Export',
    dialogImported: 'Dialogue \u201C{name}\u201D imported successfully!',
    importTitle: 'Import',
    importFail: 'Chat import error: {error}',
    dialogSaved: 'Dialogue saved: {path}',
    backupSaved: 'Dialogue backup saved as .sowchat',
    backupSavedPath: 'Backup saved: {path}',
    presetSwitched: 'System prompt switched to {name}',
    presetSwitchFail: 'Failed to switch prompt: {error}'
  }
};
