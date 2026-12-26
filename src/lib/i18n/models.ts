export interface ModelsTranslations {
  view: {
    title: string;
    subtitle: string;
    headerVramKnown: string;
    vramUnknown: string;
    engineOnline: string;
    engineStartingStage: string;
    engineStarting: string;
    engineError: string;
    engineStopped: string;
    offloadedTitle: string;
    benchLabel: string;
    loadHint: string;
    benchBtnTitle: string;
    benchBtn: string;
    downloadingLabel: string;
    cancelBtn: string;
    tabLocalTitle: string;
    tabLocalLabel: string;
    tabLocalSub: string;
    tabRecTitle: string;
    tabRecLabel: string;
    tabRecSub: string;
    tabPopTitle: string;
    tabPopLabel: string;
    hfSub: string;
    tabSearchTitle: string;
    tabSearchLabel: string;
    tabBenchTitle: string;
    tabBenchLabel: string;
    tabBenchSub: string;
    tabFavTitle: string;
    tabFavLabel: string;
    tabFavSub: string;
    favAddTitle: string;
    favRemoveTitle: string;
    favEmptyTitle: string;
    favEmptyDesc: string;
    favBrowseRec: string;
    favBrowseSearch: string;
    favDownloadedBadge: string;
    favRemoved: string;
    favAdded: string;
    dirTitle: string;
    openTitle: string;
    openBtn: string;
    changeDirBtn: string;
    resetDirBtn: string;
    resetDirTitle: string;
    dirReset: string;
    alreadyDefaultDir: string;
    refreshBtn: string;
    refreshDone: string;
    autoStart: string;
    autoStartTitle: string;
    sortByLabel: string;
    sortCompatLabel: string;
    sortCompatSub: string;
    sortDownloadsLabel: string;
    sortDownloadsSub: string;
    sortLikesLabel: string;
    sortLikesSub: string;
    sortRamAscLabel: string;
    sortRamAscSub: string;
    sortRamDescLabel: string;
    sortRamDescSub: string;
    sortNameLabel: string;
    sortNameSub: string;
    expandDesc: string;
    collapseDesc: string;
    filterPh: string;
    emptyTitle: string;
    emptyDesc: string;
    recBtn: string;
    searchBtn: string;
    filterEmpty: string;
    cardInfoTitle: string;
    chatBadge: string;
    cardInfoBtnTitle: string;
    deleteBtnTitle: string;
    vramEstimate: string;
    ggufContext: string;
    ggufLayers: string;
    setDefaultTitle: string;
    setDefaultBtn: string;
    unloadBtn: string;
    loadBtn: string;
    recBannerTitle: string;
    recBannerDesc: string;
    refreshTitle: string;
    hfOpenTitle: string;
    downloadsTooltip: string;
    likesTooltip: string;
    downloadBtn: string;
    popBannerTitle: string;
    popBannerDesc: string;
    popLoading: string;
    searchPh: string;
    searchingBtn: string;
    searchBtnLabel: string;
    filterAll: string;
    filter7b: string;
    filter12b: string;
    filterSmall: string;
    filterRp: string;
    filterCode: string;
    searchLoading: string;
    searchEmptyTitle: string;
    searchEmptyDesc: string;
    foundCount: string;
    compatMinRam: string;
    compatRecRam: string;
    compatFullGpu: string;
    compatPartialGpu: string;
    compatVramUnknown: string;
    localRecommendedFor: string;
    toastDlManager: string;
    toastDlComplete: string;
    toastVramMgmt: string;
    toastActiveModel: string;
    toastHub: string;
    toastExplorer: string;
    toastBench: string;
    toastDownloadFailedEvent: string;
    toastNoResults: string;
    toastHfConnError: string;
    toastBusy: string;
    connecting: string;
    dlStarted: string;
    dlDone: string;
    dlFailed: string;
    dlCancelled: string;
    unloaded: string;
    loaded: string;
    launchFailed: string;
    setActive: string;
    delTitle: string;
    delBody: string;
    delConfirm: string;
    delCancel: string;
    fileDeleted: string;
    deleteFailed: string;
    pickDirTitle: string;
    dirChanged: string;
    dirShown: string;
    dirOpenFailed: string;
  };
  infoModal: {
    title: string;
    localBadge: string;
    loading: string;
    authorLabel: string;
    downloadsLabel: string;
    likesLabel: string;
    licenseLabel: string;
    tagsLabel: string;
    readmeLabel: string;
    readmeMissing: string;
    closeBtn: string;
    downloadBtn: string;
    localFallbackBody: string;
  };
  quantModal: {
    title: string;
    hfOpenTitle: string;
    hint: string;
    fallbackWarn: string;
    loading: string;
    errorLabel: string;
    empty: string;
    recBadge: string;
    hqBadge: string;
    downloadBtn: string;
    filesAvailable: string;
    closeBtn: string;
    searchPlaceholder: string;
    noMatches: string;
  };
  contentPack: {
    title: string;
    sub: string;
    readyOk: string;
    missing: string;
    downloadBtn: string;
    downloading: string;
    verifying: string;
    extracting: string;
    cancelBtn: string;
    done: string;
    failed: string;
    cancelled: string;
    manualHint: string;
  };
  runtime: {
    extraFileMissing: string;
  };
}
export const ruModels: ModelsTranslations = {
  view: {
    title: 'Хаб Моделей',
    subtitle: 'Библиотека локальных языковых моделей',
    headerVramKnown: ' • {v} GB VRAM',
    vramUnknown: ' • VRAM неизвестна',
    engineOnline: 'Модель запущена (:{port})',
    engineStartingStage: 'llama.cpp ({stage}…)',
    engineStarting: 'Модель запускается…',
    engineError: 'Ошибка запуска модели',
    engineStopped: 'Модель остановлена',
    offloadedTitle: 'Выгружено {off} из {total} слоёв',
    benchLabel: 'Бенчмарк:',
    loadHint: 'Загрузите модель ниже или откройте вкладку бенчмарка',
    benchBtnTitle: 'Открыть вкладку точного замера скорости',
    benchBtn: 'Бенчмарк',
    downloadingLabel: 'Загрузка:',
    cancelBtn: 'Отмена',
    tabLocalTitle: 'Локальные GGUF в папке моделей',
    tabLocalLabel: 'Мои модели',
    tabLocalSub: 'Локальные GGUF',
    tabRecTitle: 'Кураторский список для RP',
    tabRecLabel: 'Рекомендованные',
    tabRecSub: 'Проверены сообществом',
    tabPopTitle: 'Топ загрузок Hugging Face',
    tabPopLabel: 'Популярное',
    hfSub: 'Hugging Face',
    tabSearchTitle: 'Живой поиск по каталогу',
    tabSearchLabel: 'Поиск',
    tabBenchTitle: 'Точный замер скорости обработки промпта и генерации токенов',
    tabBenchLabel: 'Бенчмарк',
    tabBenchSub: 'Замер PP и TG',
    tabFavTitle: 'Отложенные модели с Hugging Face',
    tabFavLabel: 'Избранное',
    tabFavSub: 'Отложено',
    favAddTitle: 'Добавить в избранное',
    favRemoveTitle: 'Убрать из избранного',
    favEmptyTitle: 'В избранном пока пусто',
    favEmptyDesc: 'Нажимайте на сердечко в «Рекомендованных», «Популярном» или «Поиске», чтобы отложить модель и вернуться к ней позже.',
    favBrowseRec: 'К рекомендациям',
    favBrowseSearch: 'К поиску',
    favDownloadedBadge: 'Уже скачана',
    favRemoved: 'Убрано из избранного',
    favAdded: 'Добавлено в избранное',
    dirTitle: 'Каталог моделей GGUF',
    openTitle: 'Открыть папку в файловом менеджере',
    openBtn: 'Открыть',
    changeDirBtn: 'Сменить папку',
    resetDirBtn: 'По умолчанию',
    resetDirTitle: 'Вернуться к стандартной папке моделей (assets/local_llm)',
    dirReset: 'Папка моделей сброшена на стандартную: {dir}',
    alreadyDefaultDir: 'Уже используется стандартная папка моделей',
    refreshBtn: 'Обновить',
    refreshDone: 'Список обновлён: {n} моделей',
    autoStart: 'Автозапуск',
    autoStartTitle: 'Автоматически запускать локальную модель при обращении к ней',
    sortByLabel: 'Сортировка моделей',
    sortCompatLabel: 'По совместимости с ПК',
    sortCompatSub: 'Полностью в VRAM → Несовместимые',
    sortDownloadsLabel: 'По популярности (скачиваниям)',
    sortDownloadsSub: 'От наибольшего числа загрузок',
    sortLikesLabel: 'По рейтингу (лайкам)',
    sortLikesSub: 'От наибольшего числа оценок',
    sortRamAscLabel: 'По памяти (от лёгких к тяжёлым)',
    sortRamAscSub: 'Сначала модели с меньшими требованиями',
    sortRamDescLabel: 'По памяти (от тяжёлых к лёгким)',
    sortRamDescSub: 'Сначала крупные модели',
    sortNameLabel: 'По названию (А – Я)',
    sortNameSub: 'Алфавитный порядок',
    expandDesc: 'Развернуть',
    collapseDesc: 'Свернуть',
    filterPh: 'Фильтр по имени, файлу или кванту…',
    emptyTitle: 'В папке нет локальных моделей',
    emptyDesc: 'Скачайте рекомендуемые модели или выполните поиск по репозиториям Hugging Face.',
    recBtn: 'Рекомендации',
    searchBtn: 'Поиск на Hugging Face',
    filterEmpty: 'По фильтру ничего не найдено',
    cardInfoTitle: 'Нажмите для просмотра описания и README',
    chatBadge: 'Чат',
    cardInfoBtnTitle: 'Информация и описание модели (README)',
    deleteBtnTitle: 'Удалить файл модели',
    vramEstimate: 'VRAM ~{v} ГБ',
    ggufContext: 'контекст {n}',
    ggufLayers: '{n} слоёв',
    setDefaultTitle: 'Модель запустится при начале чата, запускать вручную не нужно',
    setDefaultBtn: 'Сделать основной',
    unloadBtn: 'Выгрузить',
    loadBtn: 'Загрузить в VRAM',
    recBannerTitle: 'Проверенные модели для ролевого отыгрыша и диалогов',
    recBannerDesc: 'Список подобран на основе тестов сообщества Soul of Waifu. Совместимость рассчитывается автоматически под параметры вашего ПК.',
    refreshTitle: 'Обновить список',
    hfOpenTitle: 'Открыть на Hugging Face',
    downloadsTooltip: 'Скачивания',
    likesTooltip: 'Лайки',
    downloadBtn: 'Скачать',
    popBannerTitle: 'Трендовые GGUF модели с Hugging Face Hub',
    popBannerDesc: 'Сортировка по общему числу загрузок разработчиками и пользователями со всего мира.',
    popLoading: 'Запрос к API Hugging Face...',
    searchPh: 'Поиск модели: например Qwen2.5, Llama-3.1, Mistral, Cydonia...',
    searchingBtn: 'Поиск...',
    searchBtnLabel: 'Найти',
    filterAll: 'Все GGUF',
    filter7b: '7B - 8B',
    filter12b: '12B - 14B',
    filterSmall: '⚡ 1B - 4B Компактные',
    filterRp: '🎭 Roleplay & Characters',
    filterCode: '💻 Coding',
    searchLoading: 'Поиск моделей на Hugging Face...',
    searchEmptyTitle: 'Ничего не найдено',
    searchEmptyDesc: 'Попробуйте изменить запрос или выбрать другой тег',
    foundCount: 'Найдено моделей: {n}',
    compatMinRam: 'Требуется минимум {min} ГБ RAM (у вас {have} ГБ)',
    compatRecRam: 'Рекомендуется {rec} ГБ RAM (у вас {have} ГБ)',
    compatFullGpu: 'Полностью в GPU ({vram} ГБ VRAM)',
    compatPartialGpu: 'Запустится (Часть слоев в GPU, {vram} ГБ VRAM)',
    compatVramUnknown: 'VRAM неизвестна — сверьтесь с размером модели (нужно ~{vram} ГБ)',
    localRecommendedFor: 'Локальная квантованная GGUF модель',
    toastDlManager: 'Менеджер загрузок',
    toastDlComplete: 'Загрузка завершена',
    toastVramMgmt: 'Управление VRAM',
    toastActiveModel: 'Активная модель',
    toastHub: 'Хаб Моделей',
    toastExplorer: 'Файлы',
    toastBench: 'Бенчмарк',
    toastDownloadFailedEvent: 'Загрузка не удалась: {msg}',
    toastNoResults: 'Ничего не найдено — попробуйте другой запрос или тег',
    toastHfConnError: 'Ошибка соединения с Hugging Face',
    toastBusy: 'Уже выполняется загрузка другой модели',
    connecting: 'Подключение к Hugging Face Hub...',
    dlStarted: 'Начато скачивание «{file}»',
    dlDone: 'Модель «{file}» успешно загружена в {dir}!',
    dlFailed: 'Загрузка не удалась: {msg}',
    dlCancelled: 'Загрузка «{name}» остановлена (частичный файл сохранён)',
    unloaded: 'Модель «{name}» выгружена из VRAM',
    loaded: 'Модель «{name}» загружена в VRAM ({off}/{total} слоев offload)',
    launchFailed: 'Не удалось запустить модель: {msg}',
    setActive: 'Модель «{name}» установлена активной для чата',
    delTitle: 'Удалить модель с диска',
    delBody: 'Вы действительно хотите удалить файл «{file}» ({size})? Это действие необратимо.',
    delConfirm: 'Удалить',
    delCancel: 'Отмена',
    fileDeleted: 'Файл «{file}» удален',
    deleteFailed: 'Не удалось удалить: {msg}',
    pickDirTitle: 'Выберите папку для моделей GGUF',
    dirChanged: 'Папка моделей изменена на: {dir}',
    dirShown: 'Папка моделей: {dir}',
    dirOpenFailed: 'Не удалось открыть папку: {msg}'
  },
  infoModal: {
    title: 'Информация о модели',
    localBadge: 'Локальная модель',
    loading: 'Загрузка README и метаданных модели с Hugging Face...',
    authorLabel: 'Автор / Репо',
    downloadsLabel: 'Скачивания',
    likesLabel: 'Лайки',
    licenseLabel: 'Лицензия',
    tagsLabel: 'Теги модели',
    readmeLabel: 'Описание из README',
    readmeMissing: 'Описание в README.md для «{id}» не найдено. Вы можете открыть страницу репозитория на Hugging Face для получения дополнительной информации.',
    closeBtn: 'Закрыть',
    downloadBtn: 'Выбрать квант и скачать',
    localFallbackBody: 'Локальная модель в формате GGUF для инференса в Soul of Waifu (llama.cpp).\n\n- **Имя файла**: `{id}`\n- **Статус**: Находится в вашей локальной директории моделей\n\n*Модель не привязана к онлайн-репозиторию Hugging Face или интернет-соединение недоступно.*'
  },
  quantModal: {
    title: 'Выбор квантования модели',
    hfOpenTitle: 'Открыть репозиторий на Hugging Face',
    hint: 'Рекомендуется выбирать файлы с суффиксом Q4_K_M или Q5_K_M для оптимального баланса скорости генерации и точности текста.',
    fallbackWarn: 'Список файлов Hugging Face недоступен (нет сети?) — показаны типовые кванты. Если файла нет в репозитории, загрузка завершится ошибкой.',
    loading: 'Получение списка файлов из Hugging Face Hub...',
    errorLabel: 'Ошибка загрузки данных:',
    empty: 'В репозитории не найдено файлов формата GGUF.',
    recBadge: 'Рекомендуется',
    hqBadge: 'Высокое качество',
    downloadBtn: 'Скачать',
    filesAvailable: '{n} файлов доступно',
    closeBtn: 'Закрыть',
    searchPlaceholder: 'Поиск по имени или квантованию…',
    noMatches: 'Нет файлов под этот фильтр'
  },
  contentPack: {
    title: 'Память и детектор эмоций',
    sub: 'Локальные нейросети для памяти (эмбеддинги) и распознавания эмоций. Без них Soul Memory и эмоции по лицу не работают.',
    readyOk: 'Все файлы на месте, память и детектор готовы.',
    missing: 'Не хватает файлов: {n}. Скачайте контент-пак — без него память и детектор эмоций не работают.',
    downloadBtn: 'Скачать контент-пак (~550 МБ)',
    downloading: 'Скачиваем контент-пак…',
    verifying: 'Проверяем целостность…',
    extracting: 'Распаковываем…',
    cancelBtn: 'Отменить',
    done: 'Контент-пак установлен.',
    failed: 'Не удалось скачать: {msg}',
    cancelled: 'Скачивание отменено.',
    manualHint: 'Нет интернета на этом ПК? Скачайте sow-models-v1.zip из релиза content-pack-v1 и распакуйте в папку с программой (Windows) или в app/utils каталога данных приложения.'
  },
  runtime: {
    extraFileMissing: 'Файл {kind} «{name}» не найден в папке моделей — флаг пропущен (обновите список в Models Hub)',
  }
};
export const enModels: ModelsTranslations = {
  view: {
    title: 'Models Hub',
    subtitle: 'Local Language Model Library',
    headerVramKnown: ' • {v} GB VRAM',
    vramUnknown: ' • VRAM unknown',
    engineOnline: 'Model online (:{port})',
    engineStartingStage: 'llama.cpp ({stage}…)',
    engineStarting: 'Model starting…',
    engineError: 'Model error',
    engineStopped: 'Model stopped',
    offloadedTitle: 'Offloaded {off} of {total} layers',
    benchLabel: 'Bench:',
    loadHint: 'Load a model below or open the benchmark tab',
    benchBtnTitle: 'Open the precise speed test tab',
    benchBtn: 'Benchmark',
    downloadingLabel: 'Downloading:',
    cancelBtn: 'Cancel',
    tabLocalTitle: 'Local GGUF folder',
    tabLocalLabel: 'My Models',
    tabLocalSub: 'Local GGUF',
    tabRecTitle: 'Curated RP list',
    tabRecLabel: 'Recommended',
    tabRecSub: 'Community picks',
    tabPopTitle: 'Top HF downloads',
    tabPopLabel: 'Popular',
    hfSub: 'Hugging Face',
    tabSearchTitle: 'Live catalog search',
    tabSearchLabel: 'Search',
    tabBenchTitle: 'Precise prompt processing and token generation speed test',
    tabBenchLabel: 'Benchmark',
    tabBenchSub: 'Measure PP & TG',
    tabFavTitle: 'Shortlisted Hugging Face models',
    tabFavLabel: 'Favorites',
    tabFavSub: 'Shortlist',
    favAddTitle: 'Add to favorites',
    favRemoveTitle: 'Remove from favorites',
    favEmptyTitle: 'No favorites yet',
    favEmptyDesc: 'Tap the heart on Recommended, Popular or Search cards to shortlist a model and come back to it later.',
    favBrowseRec: 'Browse recommended',
    favBrowseSearch: 'Go to search',
    favDownloadedBadge: 'Downloaded',
    favRemoved: 'Removed from favorites',
    favAdded: 'Added to favorites',
    dirTitle: 'GGUF Models Directory',
    openTitle: 'Open folder in file manager',
    openBtn: 'Open',
    changeDirBtn: 'Change Directory',
    resetDirBtn: 'Default',
    resetDirTitle: 'Reset to default models folder (assets/local_llm)',
    dirReset: 'Models folder reset to default: {dir}',
    alreadyDefaultDir: 'Already using the default models folder',
    refreshBtn: 'Refresh',
    refreshDone: 'List refreshed: {n} models',
    autoStart: 'Autostart',
    autoStartTitle: 'Automatically start the local model when it is requested',
    sortByLabel: 'Sort models',
    sortCompatLabel: 'By PC compatibility',
    sortCompatSub: 'Full GPU offload → Incompatible',
    sortDownloadsLabel: 'By popularity (downloads)',
    sortDownloadsSub: 'Highest download count first',
    sortLikesLabel: 'By rating (likes)',
    sortLikesSub: 'Highest like count first',
    sortRamAscLabel: 'By memory (low to high)',
    sortRamAscSub: 'Lightweight models first',
    sortRamDescLabel: 'By memory (high to low)',
    sortRamDescSub: 'Large scale models first',
    sortNameLabel: 'By name (A – Z)',
    sortNameSub: 'Alphabetical order',
    expandDesc: 'Show more',
    collapseDesc: 'Show less',
    filterPh: 'Filter by name, file or quant…',
    emptyTitle: 'No local models found',
    emptyDesc: 'Download recommended GGUF models or search Hugging Face Hub.',
    recBtn: 'Recommendations',
    searchBtn: 'Hugging Face search',
    filterEmpty: 'No models match the filter',
    cardInfoTitle: 'Click to view model description & README',
    chatBadge: 'Chat',
    cardInfoBtnTitle: 'Model info & README',
    deleteBtnTitle: 'Delete file',
    vramEstimate: 'VRAM ~{v} GB',
    ggufContext: 'ctx {n}',
    ggufLayers: '{n} layers',
    setDefaultTitle: 'Auto-starts when you begin chatting, no manual launch needed',
    setDefaultBtn: 'Set as default',
    unloadBtn: 'Unload',
    loadBtn: 'Load VRAM',
    recBannerTitle: 'Curated RP & Dialogue Models',
    recBannerDesc: 'Selected and verified by the Soul of Waifu community. Hardware compatibility is computed automatically based on your specs.',
    refreshTitle: 'Refresh list',
    hfOpenTitle: 'Open on Hugging Face',
    downloadsTooltip: 'Downloads',
    likesTooltip: 'Likes',
    downloadBtn: 'Download',
    popBannerTitle: 'Trending GGUF Models from Hugging Face',
    popBannerDesc: 'Ranked by download counts from researchers and users worldwide.',
    popLoading: 'Querying Hugging Face API...',
    searchPh: 'Search model: e.g. Qwen2.5, Llama-3.1, Mistral, Cydonia...',
    searchingBtn: 'Searching...',
    searchBtnLabel: 'Search',
    filterAll: 'All GGUF',
    filter7b: '7B - 8B',
    filter12b: '12B - 14B',
    filterSmall: '⚡ 1B - 4B Compact',
    filterRp: '🎭 Roleplay & Characters',
    filterCode: '💻 Coding',
    searchLoading: 'Searching Hugging Face models...',
    searchEmptyTitle: 'No results found',
    searchEmptyDesc: 'Try a different query or category filter',
    foundCount: 'Models found: {n}',
    compatMinRam: 'Minimum {min} GB RAM required (you have {have} GB)',
    compatRecRam: 'Recommended {rec} GB RAM (you have {have} GB)',
    compatFullGpu: 'Fully loads into GPU ({vram} GB VRAM)',
    compatPartialGpu: 'Will run (Partial GPU offload, {vram} GB VRAM)',
    compatVramUnknown: 'VRAM unknown — check the model size (needs ~{vram} GB)',
    localRecommendedFor: 'Local quantized GGUF model',
    toastDlManager: 'Download Manager',
    toastDlComplete: 'Download Complete',
    toastVramMgmt: 'VRAM Management',
    toastActiveModel: 'Active Model',
    toastHub: 'Models Hub',
    toastExplorer: 'Files',
    toastBench: 'Benchmark',
    toastDownloadFailedEvent: 'Download failed: {msg}',
    toastNoResults: 'No results — try another query or tag',
    toastHfConnError: 'Hugging Face connection error',
    toastBusy: 'Another download is currently running',
    connecting: 'Connecting to Hugging Face Hub...',
    dlStarted: 'Download started: "{file}"',
    dlDone: 'Model "{file}" downloaded to {dir}!',
    dlFailed: 'Download failed: {msg}',
    dlCancelled: 'Download "{name}" cancelled (partial file kept)',
    unloaded: 'Model "{name}" unloaded from VRAM',
    loaded: 'Model "{name}" loaded into VRAM ({off}/{total} layers offloaded)',
    launchFailed: 'Failed to launch model: {msg}',
    setActive: 'Model "{name}" set as active LLM for chat',
    delTitle: 'Delete Model File',
    delBody: 'Are you sure you want to permanently delete "{file}" ({size})?',
    delConfirm: 'Delete',
    delCancel: 'Cancel',
    fileDeleted: 'File "{file}" deleted',
    deleteFailed: 'Delete failed: {msg}',
    pickDirTitle: 'Select Models Folder',
    dirChanged: 'Models directory set to: {dir}',
    dirShown: 'Models folder: {dir}',
    dirOpenFailed: 'Cannot open folder: {msg}'
  },
  infoModal: {
    title: 'Model Details',
    localBadge: 'Local File',
    loading: 'Loading model README & metadata from Hugging Face...',
    authorLabel: 'Author',
    downloadsLabel: 'Downloads',
    likesLabel: 'Likes',
    licenseLabel: 'License',
    tagsLabel: 'Tags',
    readmeLabel: 'Model README',
    readmeMissing: 'No README.md content found for "{id}". Check the Hugging Face repository page for more details.',
    closeBtn: 'Close',
    downloadBtn: 'Choose Quant & Download',
    localFallbackBody: 'Local GGUF model for inference in Soul of Waifu (llama.cpp).\n\n- **Filename**: `{id}`\n- **Status**: Stored locally in your models directory\n\n*This model is not linked to an online Hugging Face repository or network is unavailable.*'
  },
  quantModal: {
    title: 'Model quantization',
    hfOpenTitle: 'Open repo on Hugging Face',
    hint: 'Files ending with Q4_K_M or Q5_K_M are recommended for the optimal balance of inference speed and writing quality.',
    fallbackWarn: 'Hugging Face file list is unreachable (offline?) — showing typical quants. Download will fail if the file is not in the repo.',
    loading: 'Fetching available files from Hugging Face Hub...',
    errorLabel: 'Error fetching data:',
    empty: 'No GGUF files found in this repository.',
    recBadge: 'Recommended',
    hqBadge: 'High Quality',
    downloadBtn: 'Download',
    filesAvailable: '{n} files available',
    closeBtn: 'Close',
    searchPlaceholder: 'Search by name or quantization…',
    noMatches: 'No files match this filter'
  },
  contentPack: {
    title: 'Memory & emotion detector',
    sub: 'Local neural nets for memory (embeddings) and facial emotion detection. Soul Memory and face emotions need them.',
    readyOk: 'All files present, memory and detector are ready.',
    missing: 'Missing files: {n}. Download the content pack — memory and the emotion detector need it.',
    downloadBtn: 'Download content pack (~550 MB)',
    downloading: 'Downloading content pack…',
    verifying: 'Verifying integrity…',
    extracting: 'Extracting…',
    cancelBtn: 'Cancel',
    done: 'Content pack installed.',
    failed: 'Download failed: {msg}',
    cancelled: 'Download cancelled.',
    manualHint: 'No internet on this PC? Grab sow-models-v1.zip from the content-pack-v1 release and unpack it into the program folder (Windows) or the app data app/utils folder.'
  },
  runtime: {
    extraFileMissing: 'The {kind} file "{name}" was not found in the models folder — flag skipped (refresh the list in Models Hub)',
  }
};
