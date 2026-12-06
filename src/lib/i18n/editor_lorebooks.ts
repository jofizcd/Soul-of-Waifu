export interface EditorLorebooksTranslations {
  editor: {
    backTitle: string;
    back: string;
    title: string;
    subtitle: string;
    bookPlaceholder: string;
    createBookTitle: string;
    renameTitle: string;
    importTitle: string;
    exportTitle: string;
    deleteTitle: string;
    save: string;
    saved: string;
    scanLabel: string;
    scanRecursion: string;
    tokensShort: string;
    entriesCountLabel: string;
    depthLabel: string;
    depthAria: string;
    recursion: string;
    recursionHint: string;
    passesLabel: string;
    passesAria: string;
    filterPlaceholder: string;
    filterAll: string;
    typeCount: string;
    untitled: string;
    deleteEntryTitle: string;
    noKeys: string;
    entriesEmpty: string;
    addArticle: string;
    entryNameLabel: string;
    entryNamePh: string;
    active: string;
    disabled: string;
    tokensLong: string;
    injectionLabel: string;
    injectionPassive: string;
    injectionActive: string;
    injectionPassiveHint: string;
    injectionActiveHint: string;
    depthOverrideLabel: string;
    depthOverrideHint: string;
    depthOverrideAria: string;
    depthOverridePh: string;
    triggerTitle: string;
    triggerTypeLabel: string;
    trigKeywordHint: string;
    trigAlwaysHint: string;
    trigRandomHint: string;
    trigChainHint: string;
    trigRangeHint: string;
    includeLabel: string;
    includePh: string;
    includeHint: string;
    excludeLabel: string;
    excludePh: string;
    excludeHint: string;
    secondaryLabel: string;
    secondaryPh: string;
    secondaryHint: string;
    selectiveLabel: string;
    logicLabel: string;
    logicAny: string;
    logicNotAll: string;
    logicNone: string;
    logicAll: string;
    matchWhole: string;
    caseSensitive: string;
    useRegex: string;
    matchHint: string;
    regexHint: string;
    regexPh: string;
    shortKeyWarning: string;
    priority: string;
    priorityHint: string;
    priorityAria: string;
    reorderAria: string;
    reorderHint: string;
    importWarnings: string;
    alwaysOn: string;
    probLabel: string;
    probHint: string;
    chainParent: string;
    chainParentHint: string;
    chainNone: string;
    chainDelay: string;
    chainDelayAria: string;
    chainRepeat: string;
    chainRepeatHint: string;
    rangeMin: string;
    rangeMinAria: string;
    rangeMax: string;
    rangeMaxAria: string;
    rangeHint: string;
    sticky: string;
    stickyHint: string;
    stickyAria: string;
    cooldown: string;
    cooldownHint: string;
    cooldownAria: string;
    delay: string;
    delayHint: string;
    delayAria: string;
    chance: string;
    chanceHint: string;
    chanceAria: string;
    contentLabel: string;
    contentHint: string;
    contentPh: string;
    noEntryTitle: string;
    noEntryText: string;
    createFirst: string;
    emptyBooksTitle: string;
    emptyBooksText: string;
    createBook: string;
    importJson: string;
    trigKeywordLabel: string;
    trigKeywordBadge: string;
    trigAlwaysLabel: string;
    trigAlwaysBadge: string;
    trigRandomLabel: string;
    trigRandomBadge: string;
    trigChainLabel: string;
    trigChainBadge: string;
    trigRangeLabel: string;
    trigRangeBadge: string;
    newEntryName: string;
    importEntryName: string;
    toastEntryAdded: string;
    toastLorebook: string;
    toastLorebooks: string;
    toastEntryRemoved: string;
    toastBookSaved: string;
    newBookDlgTitle: string;
    newBookDlgText: string;
    newBookDlgPh: string;
    renameDlgTitle: string;
    renameDlgText: string;
    toastRenamed: string;
    deleteDlgTitle: string;
    deleteDlgText: string;
    toastDeleted: string;
    toastExported: string;
    toastExportTitle: string;
    importSummary: string;
    toastImportTitle: string;
    toastParseError: string;
    cardEmbedTitle: string;
    cardEmbedText: string;
    cardEmbedImport: string;
    cardEmbedSkip: string;
    cardEmbedSuccess: string;
    cardEmbedSuccessTitle: string;
  };
  view: {
    title: string;
    subtitle: string;
    addEntry: string;
    searchPh: string;
    activeBadge: string;
    empty: string;
    entryFallback: string;
    demoTitle1: string;
    demoKeys1: string;
    demoContent1: string;
    demoTitle2: string;
    demoKeys2: string;
    demoContent2: string;
    demoTitle3: string;
    demoKeys3: string;
    demoContent3: string;
  };
}
export const ruEditorLorebooks: EditorLorebooksTranslations = {
  editor: {
    backTitle: 'Вернуться к списку редакторов',
    back: 'Назад',
    title: 'Лорбуки',
    subtitle: 'Базы знаний мира и триггеры',
    bookPlaceholder: 'Книга…',
    createBookTitle: 'Создать новую книгу',
    renameTitle: 'Переименовать текущую книгу',
    importTitle: 'Импортировать лорбук из JSON',
    exportTitle: 'Экспортировать текущую книгу в JSON',
    deleteTitle: 'Удалить текущий лорбук',
    save: 'Сохранить',
    saved: 'Сохранено!',
    scanLabel: 'Сканирование: глубина {depth}',
    scanRecursion: ' + рекурсия {depth}',
    tokensShort: '{n} токенов',
    entriesCountLabel: 'Записей:',
    depthLabel: 'Глубина:',
    depthAria: 'Глубина',
    recursion: 'Рекурсия',
    recursionHint: 'Повторные проходы сканирования: найденные записи ищут новые совпадения.',
    passesLabel: 'Проходов:',
    passesAria: 'Проходов',
    filterPlaceholder: 'Фильтр записей и тегов...',
    filterAll: 'Все ({n})',
    typeCount: '{badge} ({n})',
    untitled: 'Без названия',
    deleteEntryTitle: 'Удалить запись',
    noKeys: 'без ключей',
    entriesEmpty: 'Записи не найдены',
    addArticle: 'Добавить новую запись',
    entryNameLabel: 'Название записи лорбука',
    entryNamePh: 'Например: Орден Серебряного Клыка, Кафедральный собор...',
    active: 'Активна',
    disabled: 'Выключена',
    tokensLong: '{n} токенов',
    injectionLabel: 'Режим вставки в промпт',
    injectionPassive: 'Passive — общий блок лора',
    injectionActive: 'Active — событие сценария',
    injectionPassiveHint: 'Общий блок знаний мира в системном промпте.',
    injectionActiveHint: 'Директива-событие, дописывается к сообщению пользователя.',
    depthOverrideLabel: 'Индивидуальная глубина',
    depthOverrideHint: 'Сколько последних сообщений сканировать (пусто = из лорбука).',
    depthOverrideAria: 'Индивидуальная глубина',
    depthOverridePh: 'По умолчанию (из лорбука…)',
    triggerTitle: 'Тип и условия активации',
    triggerTypeLabel: 'Тип активации',
    trigKeywordHint: 'Срабатывает, когда ключ встречается в последних сообщениях.',
    trigAlwaysHint: 'Всегда в контексте, каждый ход без условий.',
    trigRandomHint: 'Напряжение +5 каждый ход; при 100 срабатывает с учётом шанса.',
    trigChainHint: 'Срабатывает после родительской записи, с задержкой.',
    trigRangeHint: 'Активна только в окне ходов (например, для пролога).',
    includeLabel: 'Ключи активации (Include, через запятую)',
    includePh: 'рыцари, меч, замок, серебряный клык...',
    includeHint: 'Запись сработает, когда хотя бы одно из этих слов встретится в последних сообщениях.',
    excludeLabel: 'Исключающие ключи (Exclude, через запятую)',
    excludePh: 'руины, прошлое, воспоминания...',
    excludeHint: 'Если в диалоге встретится любое из этих слов, запись активирована НЕ будет.',
    secondaryLabel: 'Вторичные ключи',
    secondaryPh: 'рыцарь, крепость...',
    secondaryHint: 'Используются только вместе с основными: например, «замок» и «рыцарь», чтобы не путать крепость с дверным замком.',
    selectiveLabel: 'Требовать вторичные ключи',
    logicLabel: 'Условие',
    logicAny: 'Хотя бы один',
    logicNotAll: 'Не все',
    logicNone: 'Ни одного',
    logicAll: 'Все',
    matchWhole: 'Только целые слова',
    caseSensitive: 'Учитывать регистр',
    useRegex: 'Регулярные выражения',
    matchHint: 'Обычный поиск ищет ключ внутри слова: «таверн» найдёт «таверну». Целые слова полезны для коротких ключей вроде AI; для русских корней их лучше не включать.',
    regexHint: 'Один шаблон в строке. Ошибка в шаблоне отключит ключ, запись продолжит работать по остальным.',
    regexPh: '\\bAI\\b\\nтаверн\\w*',
    shortKeyWarning: 'Короткие ключи {keys} совпадают внутри других слов. Включите «Только целые слова» или добавьте варианты вроде «ии».',
    priority: 'Приоритет',
    priorityHint: 'Больше — важнее, когда карточек больше, чем помещается в память.',
    priorityAria: 'Приоритет записи',
    reorderAria: 'Изменить порядок записи',
    reorderHint: 'Перетащите запись, чтобы изменить порядок. Стрелки ↑/↓ на ручке тоже работают.',
    importWarnings: 'Предупреждений: {n} (подробности в консоли).',
    alwaysOn: 'Запись всегда активна: она гарантированно добавляется в контекст диалога на каждом ходу.',
    probLabel: 'Вероятность срабатывания: {n}%',
    probHint: 'Каждый ход с вероятностью {n}% запись будет внедряться в контекст.',
    chainParent: 'Родительская запись',
    chainParentHint: 'Родитель выбирается из записей этого лорбука.',
    chainNone: '— не выбрано —',
    chainDelay: 'Задержка цепочки (ходов после родителя)',
    chainDelayAria: 'Задержка цепочки',
    chainRepeat: 'Повторять цепочку',
    chainRepeatHint: 'Срабатывать каждый раз после родителя, а не один раз.',
    rangeMin: 'Активна с хода (Min message, включительно)',
    rangeMinAria: 'Активна с хода',
    rangeMax: 'Активна до хода (Max message, 0 = без ограничений)',
    rangeMaxAria: 'Активна до хода',
    rangeHint: 'Окно ходов диалога, когда запись активна (макс. 0 = без конца).',
    sticky: 'Удержание',
    stickyHint: 'После срабатывания запись держится ещё N ходов.',
    stickyAria: 'Удержание',
    cooldown: 'Кулдаун',
    cooldownHint: 'Пауза перед повторным срабатыванием, ходов.',
    cooldownAria: 'Кулдаун',
    delay: 'Задержка',
    delayHint: 'Не срабатывать раньше N-го хода диалога.',
    delayAria: 'Задержка',
    chance: 'Вероятность',
    chanceHint: 'Бросок шанса каждый ход; 100 = всегда.',
    chanceAria: 'Вероятность',
    contentLabel: 'Содержание записи / Текст мира',
    contentHint: 'Факты, биографии, географические правила и детали, передаваемые в контекст ИИ',
    contentPh: 'Текст записи лорбука... Например: «Орден Серебряного Клыка — рыцарский орден, базирующийся в северной цитадели. Члены ордена славятся мастерством владения клинком и клятвой защиты слабых...»',
    noEntryTitle: 'Запись не выбрана',
    noEntryText: 'Выберите статью в списке слева или создайте новую, чтобы настроить триггеры и содержание.',
    createFirst: 'Создать первую запись',
    emptyBooksTitle: 'Книги знаний отсутствуют',
    emptyBooksText: 'Создайте вашу первую книгу знаний (лорбук) или импортируйте существующую из JSON-файла.',
    createBook: 'Создать лорбук',
    importJson: 'Импортировать JSON',
    trigKeywordLabel: 'Ключевые слова',
    trigKeywordBadge: 'Ключи',
    trigAlwaysLabel: 'Всегда в памяти',
    trigAlwaysBadge: 'Всегда',
    trigRandomLabel: 'Случайный',
    trigRandomBadge: 'Случайно',
    trigChainLabel: 'Цепочка',
    trigChainBadge: 'Цепочка',
    trigRangeLabel: 'Окно ходов',
    trigRangeBadge: 'Окно',
    newEntryName: 'Запись {n}',
    importEntryName: 'Запись {n}',
    toastEntryAdded: 'Новая запись добавлена в лорбук',
    toastLorebook: 'Лорбук',
    toastLorebooks: 'Лорбуки',
    toastEntryRemoved: 'Запись удалена',
    toastBookSaved: 'Лорбук «{name}» сохранен',
    newBookDlgTitle: 'Новый лорбук',
    newBookDlgText: 'Название книги знаний / мира:',
    newBookDlgPh: 'Например: Мир Тейвата, Киберпанк 2077...',
    renameDlgTitle: 'Переименовать лорбук',
    renameDlgText: 'Новое название лорбука:',
    toastRenamed: 'Лорбук переименован в «{name}»',
    deleteDlgTitle: 'Удаление лорбука',
    deleteDlgText: 'Вы уверены, что хотите удалить книгу знаний «{name}»?',
    toastDeleted: 'Лорбук «{name}» удален',
    toastExported: 'Лорбук успешно экспортирован в JSON',
    toastExportTitle: 'Экспорт',
    importSummary: 'Импортировано: {n} (всегда активных: {always}, пропущено: {skipped})',
    toastImportTitle: 'Импорт',
    toastParseError: 'Ошибка парсинга JSON лорбука',
    cardEmbedTitle: 'Импорт лорбука',
    cardEmbedText: 'Карточка содержит встроенный лорбук «{name}». Добавить его в библиотеку?',
    cardEmbedImport: 'Импортировать',
    cardEmbedSkip: 'Пропустить',
    cardEmbedSuccess: 'Лорбук «{name}» импортирован ({n} записей).',
    cardEmbedSuccessTitle: 'Импорт успешен'
  },
  view: {
    title: 'База знаний и Лорбуки',
    subtitle: 'Динамически активируемые записи канона мира по ключевым словам в репликах',
    addEntry: 'Добавить запись',
    searchPh: 'Поиск по названию, ключам и тексту…',
    activeBadge: 'активна',
    empty: 'Ничего не найдено. Реальные записи берутся из настроек и активного чата.',
    entryFallback: 'запись',
    demoTitle1: 'Цитадель Рассвета',
    demoKeys1: 'цитадель, крепость, замок',
    demoContent1: 'Неприступная крепость на восточном перевале, построенная во времена Первой Эры.',
    demoTitle2: 'Эликсир Памяти',
    demoKeys2: 'зелье, эликсир, снадобье',
    demoContent2: 'Редчайший алхимический состав, способный восстанавливать забытые фрагменты прошлого.',
    demoTitle3: 'Орден Звездных Стражей',
    demoKeys3: 'орден, стражи, паладины',
    demoContent3: 'Древний союз воинов и магов, оберегающий границы материального мира от искажений.'
  }
};
export const enEditorLorebooks: EditorLorebooksTranslations = {
  editor: {
    backTitle: 'Back to the editors list',
    back: 'Back',
    title: 'Lorebooks',
    subtitle: 'World knowledge bases and triggers',
    bookPlaceholder: 'Book…',
    createBookTitle: 'Create a new book',
    renameTitle: 'Rename the current book',
    importTitle: 'Import a lorebook from JSON',
    exportTitle: 'Export the current book to JSON',
    deleteTitle: 'Delete the current lorebook',
    save: 'Save',
    saved: 'Saved!',
    scanLabel: 'Scanning: depth {depth}',
    scanRecursion: ' + recursion {depth}',
    tokensShort: '{n} tokens',
    entriesCountLabel: 'Entries:',
    depthLabel: 'Depth:',
    depthAria: 'Depth',
    recursion: 'Recursion',
    recursionHint: 'Repeat scan passes: found entries search for new matches.',
    passesLabel: 'Passes:',
    passesAria: 'Passes',
    filterPlaceholder: 'Filter entries and tags...',
    filterAll: 'All ({n})',
    typeCount: '{badge} ({n})',
    untitled: 'Untitled',
    deleteEntryTitle: 'Delete entry',
    noKeys: 'no keys',
    entriesEmpty: 'No entries found',
    addArticle: 'Add a new entry',
    entryNameLabel: 'Lorebook entry title',
    entryNamePh: 'E.g.: Order of the Silver Fang, Cathedral of Dawn...',
    active: 'Active',
    disabled: 'Disabled',
    tokensLong: '{n} tokens',
    injectionLabel: 'Prompt injection mode',
    injectionPassive: 'Passive — shared lore block',
    injectionActive: 'Active — scenario event',
    injectionPassiveHint: 'Shared world-knowledge block in the system prompt.',
    injectionActiveHint: 'Event directive appended to the user message.',
    depthOverrideLabel: 'Individual depth (Override)',
    depthOverrideHint: 'How many recent messages to scan (empty = lorebook depth).',
    depthOverrideAria: 'Individual depth',
    depthOverridePh: 'Default (from lorebook…)',
    triggerTitle: 'Activation type & conditions',
    triggerTypeLabel: 'Activation type',
    trigKeywordHint: 'Triggers when a key appears in recent messages.',
    trigAlwaysHint: 'Always in context, every turn, no conditions.',
    trigRandomHint: 'Tension +5 each turn; fires at 100, chance roll applies.',
    trigChainHint: 'Triggers after the parent entry, with a delay.',
    trigRangeHint: 'Active only inside a turn window (e.g. for a prologue).',
    includeLabel: 'Activation keys (Include, comma-separated)',
    includePh: 'knights, sword, castle, silver fang...',
    includeHint: 'The entry triggers when at least one of these words appears in recent messages.',
    excludeLabel: 'Exclusion keys (Exclude, comma-separated)',
    excludePh: 'ruins, past, memories...',
    excludeHint: 'If any of these words appears in the dialogue, the entry will NOT activate.',
    secondaryLabel: 'Secondary keys',
    secondaryPh: 'knight, fortress...',
    secondaryHint: 'Used together with the primary keys: for example, "castle" and "knight", so a door lock does not trigger castle lore.',
    selectiveLabel: 'Require secondary keys',
    logicLabel: 'Condition',
    logicAny: 'At least one',
    logicNotAll: 'Not all',
    logicNone: 'None',
    logicAll: 'All',
    matchWhole: 'Whole words only',
    caseSensitive: 'Match case',
    useRegex: 'Regular expressions',
    matchHint: 'The default search matches inside words: "tavern" finds "taverns". Whole words help with short keys like AI; for Russian stems it is usually better to leave this off.',
    regexHint: 'One pattern per line. A broken pattern disables that key; the entry keeps working with the rest.',
    regexPh: '\\bAI\\b\\ntavern\\w*',
    shortKeyWarning: 'Short keys {keys} also match inside other words. Enable "Whole words only" or add variants such as "ии".',
    priority: 'Priority',
    priorityHint: 'Higher wins when there are more entries than the memory budget can hold.',
    priorityAria: 'Entry priority',
    reorderAria: 'Reorder entry',
    reorderHint: 'Drag the entry to change its order. The ↑/↓ arrow keys on the handle also work.',
    importWarnings: 'Warnings: {n} (see console for details).',
    alwaysOn: 'Entry is always active: it is guaranteed to be added to the dialogue context on every turn.',
    probLabel: 'Trigger chance: {n}%',
    probHint: 'Each turn the entry is injected into context with {n}% probability.',
    chainParent: 'Parent entry',
    chainParentHint: 'The parent is picked from this lorebook’s entries.',
    chainNone: '— none —',
    chainDelay: 'Chain delay (turns after parent)',
    chainDelayAria: 'Chain delay',
    chainRepeat: 'Repeat the chain',
    chainRepeatHint: 'Trigger every time after the parent, not just once.',
    rangeMin: 'Active from turn (Min message, inclusive)',
    rangeMinAria: 'Active from turn',
    rangeMax: 'Active until turn (Max message, 0 = unlimited)',
    rangeMaxAria: 'Active until turn',
    rangeHint: 'Dialogue turn window while the entry is active (max 0 = open end).',
    sticky: 'Sticky (hold, turns)',
    stickyHint: 'After firing, the entry holds for N more turns.',
    stickyAria: 'Sticky',
    cooldown: 'Cooldown (turns)',
    cooldownHint: 'Pause before it can fire again, in turns.',
    cooldownAria: 'Cooldown',
    delay: 'Delay (pause, turns)',
    delayHint: 'Do not fire before dialogue turn N.',
    delayAria: 'Delay',
    chance: 'Chance (% probability)',
    chanceHint: 'Chance roll every turn; 100 = always.',
    chanceAria: 'Chance',
    contentLabel: 'Entry content / world text',
    contentHint: 'Facts, biographies, geography rules and details passed into the AI context',
    contentPh: 'Lorebook entry text... E.g.: "The Order of the Silver Fang — a chivalric order based in the northern citadel, renowned for master swordcraft and their oath to protect the realm..."',
    noEntryTitle: 'No entry selected',
    noEntryText: 'Select an entry from the list on the left or create a new one to configure triggers and content.',
    createFirst: 'Create the first entry',
    emptyBooksTitle: 'No lorebooks',
    emptyBooksText: 'Create your first knowledge lorebook or import an existing one from a JSON file.',
    createBook: 'Create lorebook',
    importJson: 'Import JSON',
    trigKeywordLabel: 'Keywords',
    trigKeywordBadge: 'Keywords',
    trigAlwaysLabel: 'Always in memory',
    trigAlwaysBadge: 'Always On',
    trigRandomLabel: 'Random',
    trigRandomBadge: 'Random',
    trigChainLabel: 'Chain',
    trigChainBadge: 'Chain',
    trigRangeLabel: 'Turn window',
    trigRangeBadge: 'Scenario',
    newEntryName: 'Entry {n}',
    importEntryName: 'Entry {n}',
    toastEntryAdded: 'New entry added to the lorebook',
    toastLorebook: 'Lorebook',
    toastLorebooks: 'Lorebooks',
    toastEntryRemoved: 'Entry deleted',
    toastBookSaved: 'Lorebook "{name}" saved',
    newBookDlgTitle: 'New lorebook',
    newBookDlgText: 'Knowledge / world book title:',
    newBookDlgPh: 'E.g.: World of Teyvat, Cyberpunk 2077...',
    renameDlgTitle: 'Rename lorebook',
    renameDlgText: 'New lorebook title:',
    toastRenamed: 'Lorebook renamed to "{name}"',
    deleteDlgTitle: 'Delete lorebook',
    deleteDlgText: 'Are you sure you want to delete the knowledge book "{name}"?',
    toastDeleted: 'Lorebook "{name}" deleted',
    toastExported: 'Lorebook successfully exported to JSON',
    toastExportTitle: 'Export',
    importSummary: 'Imported: {n} (always-on: {always}, skipped: {skipped})',
    toastImportTitle: 'Import',
    toastParseError: 'Failed to parse the lorebook JSON',
    cardEmbedTitle: 'Import Lorebook',
    cardEmbedText: 'This card contains an embedded lorebook "{name}". Add it to your library?',
    cardEmbedImport: 'Import',
    cardEmbedSkip: 'Skip',
    cardEmbedSuccess: 'Lorebook "{name}" imported ({n} entries).',
    cardEmbedSuccessTitle: 'Import Success'
  },
  view: {
    title: 'Knowledge Base & Lorebooks',
    subtitle: 'World-canon entries dynamically activated by keywords in messages',
    addEntry: 'Add entry',
    searchPh: 'Search by title, keys and text…',
    activeBadge: 'active',
    empty: 'Nothing found. Real entries come from settings and the active chat.',
    entryFallback: 'entry',
    demoTitle1: 'Citadel of Dawn',
    demoKeys1: 'citadel, fortress, castle',
    demoContent1: 'An impregnable fortress on the eastern pass, built in the days of the First Era.',
    demoTitle2: 'Elixir of Memory',
    demoKeys2: 'potion, elixir, draught',
    demoContent2: 'An exceedingly rare alchemical brew capable of restoring forgotten fragments of the past.',
    demoTitle3: 'Order of the Starwardens',
    demoKeys3: 'order, wardens, paladins',
    demoContent3: 'An ancient union of warriors and mages guarding the borders of the material world against distortions.'
  }
};
