export interface SettingsLlmTranslations {
  hero: {
    title: string;
    description: string;
    engineLabel: string;
  };
  preset: {
    label: string;
    toastTitle: string;
    saved: string;
    newTitle: string;
    newMessage: string;
    newPlaceholder: string;
    created: string;
    cannotRename: string;
    renameTitle: string;
    renameMessage: string;
    renamedTo: string;
    cannotDelete: string;
    deleteTitle: string;
    deleteMessage: string;
    confirmDelete: string;
    cancel: string;
    deleted: string;
    applied: string;
    saveAria: string;
    saveTooltip: string;
    newAria: string;
    newTooltip: string;
    renameAria: string;
    renameTooltip: string;
    deleteAria: string;
    deleteTooltip: string;
  };
  tabs: {
    general: string;
    generalHint: string;
    advanced: string;
    advancedHint: string;
  };
  context: {
    cardTitle: string;
    label: string;
    tooltip: string;
    unlimited: string;
  };
  general: {
    cardTitle: string;
    responseControl: string;
    maxTokensLabel: string;
    maxTokensTooltip: string;
    reasoningLabel: string;
    reasoningTooltip: string;
    endpointSamplers: string;
    reasoningOff: string;
    reasoningLow: string;
    reasoningMedium: string;
    reasoningHigh: string;
    creativity: string;
    tempLabel: string;
    temperatureTooltip: string;
    topPLabel: string;
    topPTooltip: string;
    penalties: string;
    freqLabel: string;
    freqTooltip: string;
    presenceLabel: string;
    presenceTooltip: string;
  };
  advancedBanner: string;
  hardware: {
    cardTitle: string;
    inferenceEngine: string;
    endpointLabel: string;
    endpointTooltip: string;
    computeLabel: string;
    computeTooltip: string;
    backendLabel: string;
    backendTooltip: string;
    updateTooltip: string;
    checking: string;
    installing: string;
    getLatest: string;
    update: string;
    versionLabel: string;
    versionTooltip: string;
    versionUnknown: string;
    kvLabel: string;
    kvTooltip: string;
    kvF16: string;
    kvQ8: string;
    kvQ41: string;
    kvQ40: string;
    mlockTooltip: string;
    flashTooltip: string;
    thinkLabel: string;
    reasoningTooltip: string;
    settingsChanged: string;
    runningArgs: string;
    lastRequestLabel: string;
    tokenUnit: string;
    promptRate: string;
    generationRate: string;
    firstTokenLabel: string;
    msUnit: string;
    valueCacheLabel: string;
    autoValueCache: string;
    microBatchLabel: string;
    restartTitle: string;
    restartServerBtn: string;
    restartServerTip: string;
    restartDone: string;
    restartFailed: string;
    deviceLabel: string;
    deviceTooltip: string;
    deviceAuto: string;
    allGpus: string;
    deviceUndetected: string;
    cudaVariantLabel: string;
    cudaVariantTooltip: string;
    splitLabel: string;
    splitTooltip: string;
    splitPlaceholder: string;
    splitInvalid: string;
    splitEven: string;
    restartNote: string;
  };
  performance: {
    section: string;
    gpuLabel: string;
    gpuTooltip: string;
    moeLabel: string;
    moeTooltip: string;
    moeCacheMibTooltip: string;
    moeCacheCpuShareTooltip: string;
    batchLabel: string;
    batchTooltip: string;
    threadsLabel: string;
    threadsTooltip: string;
    customLabel: string;
    customTooltip: string;
    customPlaceholder: string;
    customPreviewLabel: string;
    customNoArgs: string;
  };
  draftVision: {
    cardTitle: string;
    cardHint: string;
    mtpSection: string;
    mtpEnable: string;
    mtpEnableTip: string;
    mtpFileLabel: string;
    mtpFileTip: string;
    mtpFilePh: string;
    mtpSameAsMain: string;
    mtpNoFileHint: string;
    mtpMaxLabel: string;
    mtpMaxTip: string;
    mmprojSection: string;
    mmprojEnable: string;
    mmprojEnableTip: string;
    mmprojFileLabel: string;
    mmprojFileTip: string;
    mmprojFilePh: string;
    mmprojAutoBadge: string;
    mmprojNoFileHint: string;
    clearFile: string;
  };
  prompting: {
    cardTitle: string;
    structureSection: string;
    chatTemplateLabel: string;
    chatTemplateTooltip: string;
    chatAuto: string;
    stopLabel: string;
    stopTooltip: string;
  };
  sampling: {
    cardTitle: string;
    enableLabel: string;
    enableTooltip: string;
    resetLabel: string;
    resetTooltip: string;
    resetDone: string;
    minPSection: string;
    adaptiveTip: string;
    adaptiveTargetLabel: string;
    adaptiveTargetTip: string;
    adaptiveDecayLabel: string;
    adaptiveDecayTip: string;
    sigmaTip: string;
    sigmaLabel: string;
    sigmaValueTip: string;
    minPLabel: string;
    minPTooltip: string;
    tempSection: string;
    dynMinLabel: string;
    dynMinTooltip: string;
    dynMaxLabel: string;
    dynMaxTooltip: string;
    xtcSection: string;
    xtcProbLabel: string;
    xtcProbTooltip: string;
    xtcThreshLabel: string;
    xtcThreshTooltip: string;
    drySection: string;
    dryMultLabel: string;
    dryMultTooltip: string;
    dryBaseLabel: string;
    dryBaseTooltip: string;
    dryLenLabel: string;
    dryLenTooltip: string;
    penaltyStrength: string;
    topKTip: string;
    repeatTip: string;
    repeatWindowTip: string;
    dryWindowTip: string;
  };
  engine: {
    toastTitle: string;
    upToDate: string;
    updateTitle: string;
    updateMessage: string;
    updateMessageHeavy: string;
    updateMessageHeavyCuda: string;
    companionNote: string;
    downloadInstall: string;
    cancel: string;
    updated: string;
    failed: string;
    notInstalled: string;
    noDevices: string;
    copyDiagnostics: string;
    diagnosticsCopied: string;
    diagnosticsFailed: string;
    checkEngine: string;
    checkOk: string;
  };
};
export const ruSettingsLlm: SettingsLlmTranslations = {
  hero: {
    title: 'Настройки LLM',
    description: 'Изменение параметров генерации текста и запуска локальных языковых моделей',
    engineLabel: 'Движок',
  },
  preset: {
    label: 'ПРЕСЕТ',
    toastTitle: 'LLM Presets',
    saved: 'Пресет «{name}» сохранен',
    newTitle: 'Новый пресет LLM',
    newMessage: 'Введите название нового пресета:',
    newPlaceholder: 'Например: Fast Chat 8k',
    created: 'Пресет «{name}» создан',
    cannotRename: 'Нельзя переименовать пресет по умолчанию',
    renameTitle: 'Переименовать пресет',
    renameMessage: 'Новое название:',
    renamedTo: 'Пресет переименован в «{name}»',
    cannotDelete: 'Нельзя удалить пресет по умолчанию',
    deleteTitle: 'Удаление пресета',
    deleteMessage: 'Вы действительно хотите удалить пресет «{name}»?',
    confirmDelete: 'Удалить',
    cancel: 'Отмена',
    deleted: 'Пресет «{name}» удален',
    applied: 'Применен пресет: {name}',
    saveAria: 'Сохранить',
    saveTooltip: 'Перезаписать выбранный пресет текущими настройками',
    newAria: 'Новый пресет',
    newTooltip: 'Сохранить текущие настройки как новый пресет',
    renameAria: 'Переименовать',
    renameTooltip: 'Переименовать выбранный пресет',
    deleteAria: 'Удалить',
    deleteTooltip: 'Удалить выбранный пресет',
  },
  tabs: {
    general: 'Общие',
    generalHint: 'работает для всех провайдеров',
    advanced: 'Продвинутые',
    advancedHint: 'локальные модели / опытным пользователям',
  },
  context: {
    cardTitle: 'Размер контекстного окна',
    label: 'Размер контекста',
    tooltip: 'Бюджет истории для всех моделей: сколько прошлых сообщений подставляется в промпт.',
    unlimited: 'Unlimited',
  },
  general: {
    cardTitle: 'Основные параметры генерации',
    responseControl: 'УПРАВЛЕНИЕ ОТВЕТОМ',
    maxTokensLabel: 'Макс. токенов',
    maxTokensTooltip: 'Лимит ответа включает размышления. Окно контекста делят запрос и ответ. Если задать лимит близким к размеру окна или равным ему, для истории и генерации может не хватить места. Чат резервирует под ответ до 60% окна и ограничивает фактический ответ свободным остатком. Для начала выберите 10–25% окна.',
    reasoningLabel: 'Глубина рассуждений',
    reasoningTooltip: 'Управляет объемом внутреннего мыслительного процесса моделей перед генерацией ответа. Применяется к OpenAI o-series/GPT-5, Claude thinking, Gemini, DeepSeek R1, Grok. Для локальных моделей через llama.cpp задаёт бюджет рассуждений сервера (--reasoning-budget).',
    endpointSamplers: 'Использовать сэмплеры сервера для Local LLM и Open AI API (включая совместимые серверы)',
    reasoningOff: 'Отключено (Off)',
    reasoningLow: 'Низкая (Low)',
    reasoningMedium: 'Средняя (Medium)',
    reasoningHigh: 'Высокая (High)',
    creativity: 'КРЕАТИВНОСТЬ И СЭМПЛИРОВАНИЕ',
    tempLabel: 'Температура',
    temperatureTooltip: 'От 0.0 до 2.0. Чем выше значение, тем более креативным и неожиданным становится текст.',
    topPLabel: 'Top-P',
    topPTooltip: 'Top-P ограничивает суммарную вероятность вариантов. При 1 этот фильтр выключен. Min-P работает и при меньших значениях, но выбор может стать слишком узким.',
    penalties: 'ШТРАФЫ ЗА ПОВТОРЫ',
    freqLabel: 'Штраф за частоту',
    freqTooltip: 'От 0.0 до 2.0. Штрафует слова пропорционально их частоте в тексте. Способствует разнообразию словарного запаса.',
    presenceLabel: 'Штраф за присутствие',
    presenceTooltip: 'От 0.0 до 2.0. Штрафует слова за сам факт их появления. Стимулирует обсуждение новых тем.',
  },
  advancedBanner: 'Эти параметры в первую очередь управляют локальными языковыми моделями через llama.cpp. Облачные провайдеры игнорируют неподдерживаемые поля.',
  hardware: {
    cardTitle: 'Аппаратное ускорение и бэкенд',
    inferenceEngine: 'ДВИЖОК ИНФЕРЕНСА',
    endpointLabel: 'Адрес сервера',
    endpointTooltip: 'Локальный сетевой адрес и порт встроенного HTTP-сервера llama.cpp.',
    computeLabel: 'Вычислительное устройство',
    computeTooltip: 'Выбор вычислительного устройства (GPU или CPU) для локального инференса.',
    backendLabel: 'Вариант бэкенда',
    backendTooltip: 'Графический бэкенд (Vulkan, CUDA, HIP, SYCL) для аппаратного ускорения инференса.',
    updateTooltip: 'Скачать и установить последние скомпилированные бинарники llama.cpp для выбранного вычислительного бэкенда.',
    checking: 'Проверка…',
    installing: 'Установка…',
    getLatest: 'Скачать {latest}',
    update: 'Обновить',
    versionLabel: 'Версия движка',
    versionTooltip: 'Текущая установленная версия скомпилированного движка llama.cpp для выбранного бэкенда.',
    versionUnknown: '{key}: версия неизвестна',
    kvLabel: 'Тип K-кэша',
    kvTooltip: 'Квантование кеша контекста для значительной экономии VRAM при длинных диалогах.',
    kvF16: 'f16 (Полная точность)',
    kvQ8: 'q8_0 (8-бит квантование)',
    kvQ41: 'q4_1 (4-бит сбалансированный)',
    kvQ40: 'q4_0 (4-бит максимум экономии)',
    mlockTooltip: 'Блокирует модель в оперативной памяти (RAM), предотвращая её сброс в файл подкачки (swap). На Windows VirtualLock часто недоступен: загрузка не сломается, но появится предупреждение и блокировка не применится.',
    flashTooltip: 'Для квантования V нужен Flash Attention. В режиме «Авто» V использует F16 на Vulkan и при выключенном Flash Attention, иначе тип K. Квантование V на Vulkan может вызвать артефакты.',
    thinkLabel: 'Включить режим рассуждений (<think>)',
    reasoningTooltip: 'Для локальных reasoning-моделей (Qwen3, DeepSeek-R1-Distill, gpt-oss и др.): сервер запускается с бюджетом рассуждений и отдаёт мышление отдельно от ответа. Перезапустите сервер в продвинутых настройках.',
    settingsChanged: "Настройки изменились. Перезапустите сервер для применения.",
    runningArgs: "Аргументы запущенного llama-server",
    lastRequestLabel: "Последний запрос",
    tokenUnit: "ток.",
    promptRate: "Промпт",
    generationRate: "Генерация",
    firstTokenLabel: "Первый токен",
    msUnit: "мс",
    valueCacheLabel: "Тип V-кэша",
    autoValueCache: "Авто",
    microBatchLabel: "Микробатч",
    restartTitle: 'Локальный сервер',
    restartServerBtn: 'Перезапустить сервер',
    restartServerTip: 'Остановить и запустить локальный сервер заново с текущими настройками (нужно после смены режима рассуждений).',
    restartDone: 'Сервер перезапущен с новыми настройками.',
    restartFailed: 'Не удалось перезапустить сервер: {err}',
    deviceLabel: 'Видеокарта для инференса',
    deviceTooltip: 'Режим выбора GPU. Авто — использовать все карты с делением по свободной VRAM. Конкретная карта — только она (--split-mode none). «Все GPU» — ровный Tensor Split.',
    deviceAuto: 'Автоматически (все GPU, по VRAM)',
    allGpus: 'Все GPU (ровный Tensor Split)',
    deviceUndetected: 'Видеокарты не обнаружены — проверьте драйверы. Режим Авто использует все GPU с делением по VRAM.',
    cudaVariantLabel: 'CUDA рантайм',
    cudaVariantTooltip: 'Версия NVIDIA runtime для CUDA-бэкенда. 12.4 — проверенная по умолчанию (на Linux upstream поставляет 12.8), 13.5 — новейшая и требует свежий драйвер NVIDIA. При обновлении качаются оба архива: llama + cudart (~650 МБ суммарно).',
    splitLabel: 'Разнос по видеокартам',
    splitTooltip: 'Доли нагрузки на каждую видеокарту через запятую, например «60, 40». Пусто: для конкретной карты — только она; для Авто — деление по свободной VRAM; для «Все GPU» — ровный сплит.',
    splitPlaceholder: '60, 40',
    splitInvalid: 'Формат: положительные числа через запятую или пробел (до 16 значений).',
    splitEven: 'Поровну',
    restartNote: 'Применяется при следующем запуске локального сервера.',
  },
  performance: {
    section: 'ПРОИЗВОДИТЕЛЬНОСТЬ И НАСТРОЙКА ПАМЯТИ',
    gpuLabel: 'Слои GPU',
    gpuTooltip: 'Сколько слоев модели разгрузить в видеопамять (GPU VRAM). Уменьшите, если не хватает VRAM.',
    moeCacheMibTooltip: 'Сколько видеопамяти выделить под кэш экспертов MoE, хранящихся в оперативной памяти. Чем больше кэш, тем реже приходится передавать веса на видеокарту. 0 МиБ отключает кэш.',
    moeCacheCpuShareTooltip: 'Когда кэш заполнен и нужного эксперта в нём нет, часть вычислений можно оставить на CPU. При 0 веса всегда передаются на GPU, при 0,5 половину таких запросов обрабатывает CPU, при 1 — все.',
    moeLabel: 'Слои CPU MoE',
    moeTooltip: '0 = Отключено. Сколько слоев Mixture of Experts (MoE) оставить в оперативной памяти CPU. Критично для огромных MoE моделей. Большие значения (например, 100) переносят все MoE-слои на CPU: GPU-бэкенд перестаёт ускорять обработку промпта, и первый ответ на длинном контексте может занять минуты.',
    batchLabel: 'Размер промт-батча',
    batchTooltip: 'Максимальный размер логического батча при обработке промпта. По умолчанию 512 токенов. Размер микробатча ограничивает число токенов за один физический проход.',
    threadsLabel: 'Потоки CPU',
    threadsTooltip: '0 = Авто. Установите равным числу физических ядер процессора для оптимальной скорости на CPU.',
    customLabel: 'Пользовательские аргументы',
    customTooltip: 'Дополнительные флаги командной строки для запуска встроенного сервера llama-server (например, --temp 0.8).',
    customPlaceholder: 'Введите дополнительные флаги командной строки (через пробел или с новой строки)...',
    customPreviewLabel: 'Распознанные аргументы',
    customNoArgs: 'Нет дополнительных аргументов'
  },
  draftVision: {
    cardTitle: 'MTP-ускорение и Vision (mmproj)',
    cardHint: 'Draft-модель для спекулятивного декодирования и проектор для мультимодальных моделей. Флаги подставляются в llama-server автоматически — писать --model-draft и --mmproj вручную больше не нужно.',
    mtpSection: 'MTP DRAFT-МОДЕЛЬ (СПЕКУЛЯТИВНОЕ ДЕКОДИРОВАНИЕ)',
    mtpEnable: 'Включить MTP draft-модель',
    mtpEnableTip: 'Запускать сервер с --model-draft: черновая модель предсказывает токены, основная проверяет пачкой. Ускорение до 1.5–2× на поддерживаемых моделях.',
    mtpFileLabel: 'Draft-файл',
    mtpFileTip: 'GGUF-файл черновой модели из папки моделей. Обычно отдельный маленький файл вида *-MTP.gguf. Режим выбирается сам: *-MTP.gguf — MTP (draft-mtp), обычная маленькая модель — классический draft (draft-simple).',
    mtpFilePh: 'Выберите draft-файл…',
    mtpSameAsMain: 'совпадает с основной',
    mtpNoFileHint: 'Выберите draft-файл, иначе флаг не будет передан.',
    mtpMaxLabel: 'Draft-max',
    mtpMaxTip: 'Сколько черновых токенов предсказывать за шаг (--spec-draft-n-max). Больше — быстрее, но промахи дороже. По умолчанию 16.',
    mmprojSection: 'VISION-ПРОЕКТОР (MMPROJ)',
    mmprojEnable: 'Включить mmproj',
    mmprojEnableTip: 'Запускать сервер с --mmproj: проектор для понимания изображений мультимодальными моделями. После изменения перезапустите модель.',
    mmprojFileLabel: 'mmproj-файл',
    mmprojFileTip: 'GGUF-файл проектора из папки моделей, обычно вида *mmproj*.gguf.',
    mmprojFilePh: 'Выберите mmproj-файл…',
    mmprojAutoBadge: 'авто',
    mmprojNoFileHint: 'Не удалось однозначно определить mmproj. Выберите совместимый проектор в настройках LLM или отключите его для текстового режима.',
    clearFile: 'Очистить выбор'
  },
  prompting: {
    cardTitle: 'Шаблоны промптов и форматирование',
    structureSection: 'СТРУКТУРА И СИНТАКСИС ПРОМТА',
    chatTemplateLabel: 'Шаблон чата (Prompt)',
    chatTemplateTooltip: 'Формат оборачивания системных инструкций и реплик (Auto, ChatML, Llama-3, DeepSeek, Qwen и т.д.).',
    chatAuto: 'Авто (Извлечь из GGUF)',
    stopLabel: 'Стоп-токены',
    stopTooltip: 'Последовательности символов или токенов, при генерации которых модель немедленно прекращает ответ.',
  },
  sampling: {
    cardTitle: 'Продвинутые сэмплеры локальных LLM',
    enableLabel: 'Включить расширенные сэмплеры',
    enableTooltip: 'Включает расширенные настройки. Начните с Min-P или выберите ролевой пресет с Adaptive-P и Top-nσ.',
    resetLabel: 'Сбросить',
    resetTooltip: 'Оставить Min-P 0,05 и выключить переопределение Top-K, Repetition Penalty, Adaptive-P, Top-nσ, динамическую температуру, XTC и DRY. Основная температура, Top-P и обычные штрафы сохранятся.',
    resetDone: 'Расширенные настройки сэмплинга сброшены',
    minPSection: 'ДИНАМИЧЕСКОЕ ОТСЕЧЕНИЕ (MIN-P)',
    adaptiveTip: 'Для локальной модели. Подстраивает выбор следующего токена с учётом предыдущих. Попробуйте, если реплики слишком предсказуемы.',
    adaptiveTargetLabel: 'Целевая вероятность',
    adaptiveTargetTip: 'Начните с 0,55. Повышайте на 0,05 для более привычных формулировок или снижайте для разнообразия. Строгие фильтры ограничивают эффект.',
    adaptiveDecayLabel: 'Влияние предыдущих токенов',
    adaptiveDecayTip: 'При 0,90 учитывается примерно 10 последних токенов. Уменьшите для более быстрой реакции на смену стиля, увеличьте для плавности.',
    sigmaTip: 'Для локальной модели. Отсекает варианты, которые модель оценивает намного ниже лучшего. Попробуйте, если в репликах появляются неуместные слова.',
    sigmaLabel: 'Порог отсечения (σ)',
    sigmaValueTip: 'Начните с 2,5. Ниже — строже отбор, выше — больше разнообразия. Если вместе с Min-P реплики стали однообразными, увеличьте порог или ослабьте Min-P.',
    minPLabel: 'Min-P',
    minPTooltip: 'Порог относительно самого вероятного токена. При 0,05 остаются варианты с вероятностью от 5% его вероятности. Если вместе с Top-nσ выбор слишком узкий, уменьшите Min-P.',
    tempSection: 'Динамическая температура',
    dynMinLabel: 'Дин. темп. мин.',
    dynMinTooltip: 'Нижняя граница динамической температуры. Установите 0 для отключения. В активном режиме диапазон заменяет основную температуру.',
    dynMaxLabel: 'Дин. темп. макс.',
    dynMaxTooltip: 'Для включения задайте максимум выше ненулевого минимума. С Adaptive-P сначала попробуйте фиксированную температуру 1.',
    xtcSection: 'ЭКСКЛЮЗИВНОЕ ОТСЕЧЕНИЕ (XTC)',
    xtcProbLabel: 'Вероятность XTC',
    xtcProbTooltip: 'Вероятность исключения популярных вариантов. При 0 XTC выключен. С Adaptive-P начните с 0, чтобы не отсеивать варианты до его работы.',
    xtcThreshLabel: 'Порог XTC',
    xtcThreshTooltip: 'Порог отсечения XTC. Токены с вероятностью выше порога (кроме абсолютного топа) отбрасываются.',
    drySection: 'СЭМПЛЕР DRY (НЕ ПОВТОРЯЙСЯ)',
    dryMultLabel: 'Множитель DRY',
    dryMultTooltip: 'Штраф за повторение последовательностей токенов. При 0 выключен. Увеличивайте постепенно, если персонаж дословно повторяет целые фразы.',
    dryBaseLabel: 'База DRY',
    dryBaseTooltip: 'Экспоненциальная база для расчета штрафа DRY в зависимости от длины совпадения (по умолчанию 1.75).',
    dryLenLabel: 'Допустимая длина DRY',
    dryLenTooltip: 'Минимальная длина последовательности токенов (N-граммы), начиная с которой активируется штраф DRY (по умолчанию 2).',
    penaltyStrength: 'Сила штрафа',
    topKTip: 'Оставляет K самых вероятных вариантов следующего токена. Меньше K — строже выбор. При 0 фильтр отключён. Если переключатель выключен, действует настройка сервера.',
    repeatTip: 'Снижает вероятность недавно использованных токенов. 1 — без штрафа. Начните с 1,05. Слишком высокий штраф может искажать имена и окончания слов.',
    repeatWindowTip: 'Сколько последних токенов учитывать для штрафа. Начните с 256. Чем короче окно, тем быстрее можно снова использовать знакомые слова.',
    dryWindowTip: 'Сколько последних токенов проверять на повтор целых фраз. 0 — весь контекст. Для длинного чата попробуйте 2048.',
  },
  engine: {
    toastTitle: 'llama.cpp Engine',
    upToDate: 'Движок {key} уже актуален ({ver})',
    updateTitle: 'Обновить движок llama.cpp',
    updateMessage: 'Доступна сборка {latest} для «{key}» (установлена {current}). Скачать {asset}{heavy} и заменить бинарники? Сервер должен быть остановлен.',
    updateMessageHeavy: ' (~250–400 МБ)',
    updateMessageHeavyCuda: ' (~250 МБ + рантайм ~390 МБ)',
    companionNote: ' + рантайм {companion}',
    downloadInstall: 'Скачать и установить',
    cancel: 'Отмена',
    updated: 'Движок {key} обновлён до {installed}',
    failed: 'Обновление не удалось: {msg}',
    notInstalled: 'Бэкенд «{key}» не установлен. Нажмите «Обновить движок», чтобы скачать сборку llama.cpp под этот бэкенд. Загрузка моделей и бенчмарк заблокированы.',
    noDevices: 'Бэкенд «{key}» не видит ни одной GPU: llama-server будет работать на CPU. Обновите драйвер (для Vulkan — компонент ICD) или выберите другой бэкенд.',
    copyDiagnostics: 'Скопировать диагностику',
    diagnosticsCopied: 'Диагностика скопирована в буфер обмена.',
    diagnosticsFailed: 'Не удалось скопировать диагностику: {msg}',
    checkEngine: 'Проверить движок',
    checkOk: 'Движок {key} установлен ({ver}).',
  },
};
export const enSettingsLlm: SettingsLlmTranslations = {
  hero: {
    title: 'LLM Settings',
    description: 'Configure text generation parameters and local language model execution.',
    engineLabel: 'Engine',
  },
  preset: {
    label: 'PRESET',
    toastTitle: 'LLM Presets',
    saved: 'Preset "{name}" saved',
    newTitle: 'New LLM Preset',
    newMessage: 'Enter name for the new preset:',
    newPlaceholder: 'e.g., Fast Chat 8k',
    created: 'Preset "{name}" created',
    cannotRename: 'Cannot rename the Default preset',
    renameTitle: 'Rename Preset',
    renameMessage: 'New preset name:',
    renamedTo: 'Preset renamed to "{name}"',
    cannotDelete: 'Cannot delete the Default preset',
    deleteTitle: 'Delete Preset',
    deleteMessage: 'Are you sure you want to delete preset "{name}"?',
    confirmDelete: 'Delete',
    cancel: 'Cancel',
    deleted: 'Preset "{name}" deleted',
    applied: 'Applied preset: {name}',
    saveAria: 'Save',
    saveTooltip: 'Overwrite the selected preset with current settings',
    newAria: 'New Preset',
    newTooltip: 'Save current settings as a new preset',
    renameAria: 'Rename',
    renameTooltip: 'Rename the selected preset',
    deleteAria: 'Delete',
    deleteTooltip: 'Delete the selected preset',
  },
  tabs: {
    general: 'General',
    generalHint: 'works for every provider',
    advanced: 'Advanced',
    advancedHint: 'local models / power users',
  },
  context: {
    cardTitle: 'Context Window',
    label: 'Context Size',
    tooltip: 'History budget for every provider: how many past messages enter the prompt.',
    unlimited: 'Unlimited',
  },
  general: {
    cardTitle: 'General Generation Parameters',
    responseControl: 'RESPONSE CONTROL',
    maxTokensLabel: 'Max Tokens',
    maxTokensTooltip: 'The output limit includes reasoning. Input and output share the context window. A limit near or equal to the window can leave too little room for history or generation. Chat reserves up to 60% for output and caps the actual reply at the remaining space. Start with 10–25% of the window.',
    reasoningLabel: 'Reasoning Effort',
    reasoningTooltip: 'Controls how much internal reasoning models may do before answering. Applies to OpenAI o-series/GPT-5, Claude extended thinking, Gemini, Grok, DeepSeek, Qwen and GLM reasoning models. For local models via llama.cpp it sets the server reasoning budget (--reasoning-budget).',
    endpointSamplers: 'Use server sampling defaults for Local LLM and Open AI API (including compatible servers)',
    reasoningOff: 'Off',
    reasoningLow: 'Low',
    reasoningMedium: 'Medium',
    reasoningHigh: 'High',
    creativity: 'CREATIVITY & SAMPLING',
    tempLabel: 'Temperature',
    temperatureTooltip: '0.0 to 2.0. Higher values make the output more creative.',
    topPLabel: 'Top-P',
    topPTooltip: 'Top-P limits the cumulative probability of candidates. Set it to 1 to disable this filter. Min-P also works at lower values, but the combination may leave too few choices.',
    penalties: 'REPETITION PENALTIES',
    freqLabel: 'Frequency Penalty',
    freqTooltip: '0.0 to 2.0. Penalizes words based on their frequency in the text. Encourages wider vocabulary.',
    presenceLabel: 'Presence Penalty',
    presenceTooltip: '0.0 to 2.0. Penalizes words if they appeared at all. Encourages switching topics.',
  },
  advancedBanner: "These settings primarily control local models running through llama.cpp. Cloud providers simply ignore the fields they don't support.",
  hardware: {
    cardTitle: 'Hardware & Backend',
    inferenceEngine: 'INFERENCE ENGINE',
    endpointLabel: 'Server Endpoint',
    endpointTooltip: 'Local network address and port of the embedded llama.cpp HTTP server.',
    computeLabel: 'Compute Device',
    computeTooltip: 'Selection of compute device (GPU or CPU) for local inference.',
    backendLabel: 'Backend Variant',
    backendTooltip: 'Graphics backend (Vulkan, CUDA, HIP, SYCL) for hardware acceleration.',
    updateTooltip: 'Download and install the latest llama.cpp binaries for the selected backend.',
    checking: 'Checking…',
    installing: 'Installing…',
    getLatest: 'Get {latest}',
    update: 'Update',
    versionLabel: 'Engine version',
    versionTooltip: 'Currently installed version of the compiled llama.cpp engine for the selected backend.',
    versionUnknown: '{key}: version unknown',
    kvLabel: 'K Cache Type',
    kvTooltip: 'Quantize Context Cache to save massive amounts of VRAM on long contexts.',
    kvF16: 'f16 (Full Precision)',
    kvQ8: 'q8_0 (8-bit Quantized)',
    kvQ41: 'q4_1 (4-bit Balanced)',
    kvQ40: 'q4_0 (4-bit Maximum Saving)',
    mlockTooltip: 'Lock model in RAM, preventing paging/swapping to disk. On Windows VirtualLock is often unavailable: loading still succeeds, but a warning appears and locking is skipped.',
    flashTooltip: 'Quantized V requires Flash Attention. Auto uses F16 on Vulkan or when Flash Attention is off, otherwise it follows K. Quantized V on Vulkan may cause artifacts.',
    thinkLabel: 'Enable Thinking/Reasoning Mode (<think>)',
    reasoningTooltip: 'For local reasoning models (Qwen3, DeepSeek-R1-Distill, gpt-oss, etc.): the server starts with a reasoning budget and exposes thinking separately from the answer. Restart the server in advanced settings.',
    settingsChanged: "Settings changed. Restart the server to apply them.",
    runningArgs: "Running llama-server arguments",
    lastRequestLabel: "Last request",
    tokenUnit: "tokens",
    promptRate: "Prompt",
    generationRate: "Generation",
    firstTokenLabel: "First token",
    msUnit: "ms",
    valueCacheLabel: "V cache type",
    autoValueCache: "Auto",
    microBatchLabel: "Microbatch",
    restartTitle: 'Local Server',
    restartServerBtn: 'Restart server',
    restartServerTip: 'Stop and start the local server again with current settings (needed after changing the reasoning mode).',
    restartDone: 'Server restarted with the new settings.',
    restartFailed: 'Failed to restart server: {err}',
    deviceLabel: 'Inference GPU',
    deviceTooltip: 'GPU selection mode. Automatic — use all cards, split by free VRAM. A specific card — only that one (--split-mode none). "All GPUs" — even Tensor Split.',
    deviceAuto: 'Automatic (all GPUs, by VRAM)',
    allGpus: 'All GPUs (even Tensor Split)',
    deviceUndetected: 'No GPUs detected — check drivers. Automatic mode uses all GPUs with a VRAM-based split.',
    cudaVariantLabel: 'CUDA runtime',
    cudaVariantTooltip: 'NVIDIA runtime version for the CUDA backend. 12.4 is the proven default (upstream ships 12.8 on Linux), 13.5 is the latest and needs a recent NVIDIA driver. Update downloads both archives: llama + cudart (~650 MB total).',
    splitLabel: 'Split across GPUs',
    splitTooltip: 'Per-GPU workload shares, comma-separated, e.g. "60, 40". Empty: for a specific card — only it; for Automatic — split by free VRAM; for "All GPUs" — even split.',
    splitPlaceholder: '60, 40',
    splitInvalid: 'Format: positive numbers separated by comma or space (up to 16 values).',
    splitEven: 'Split evenly',
    restartNote: 'Applies on next local server start.',
  },
  performance: {
    section: 'PERFORMANCE & MEMORY TUNING',
    gpuLabel: 'GPU Layers',
    gpuTooltip: 'How many model layers to offload to GPU. Reduce if running out of VRAM.',
    moeCacheMibTooltip: 'VRAM reserved for caching MoE experts stored in system RAM. A larger cache can reduce weight transfers to the GPU. Set to 0 MiB to disable caching.',
    moeCacheCpuShareTooltip: 'Once the cache is full, this controls how often the CPU handles a missing expert. At 0, weights are always uploaded to the GPU. At 0.5, the CPU handles half of all misses. At 1, it handles all misses.',
    moeLabel: 'CPU MoE Layers',
    moeTooltip: '0 = Disabled. How many Mixture of Experts (MoE) layers to keep in CPU RAM. Essential for huge MoE models. Large values (e.g. 100) move every MoE layer to the CPU: the GPU backend stops accelerating prompt processing and the first reply on a long context can take minutes.',
    batchLabel: 'Prompt Batch Size',
    batchTooltip: 'Maximum logical batch size for prompt processing. Defaults to 512 tokens. The microbatch size limits the tokens processed in one physical pass.',
    threadsLabel: 'CPU Threads',
    threadsTooltip: '0 = Auto. Set to your physical CPU core count for optimal inference speed on CPU.',
    customLabel: 'Custom Arguments',
    customTooltip: 'Additional command line arguments passed to the embedded llama-server process.',
    customPlaceholder: 'Enter additional command-line flags (separated by spaces or newlines)...',
    customPreviewLabel: 'Parsed Arguments',
    customNoArgs: 'No custom arguments'
  },
  draftVision: {
    cardTitle: 'MTP Draft & Vision (mmproj)',
    cardHint: 'Draft model for speculative decoding and projector for multimodal models. Flags are passed to llama-server automatically — no need to hand-write --model-draft and --mmproj anymore.',
    mtpSection: 'MTP DRAFT MODEL (SPECULATIVE DECODING)',
    mtpEnable: 'Enable MTP draft model',
    mtpEnableTip: 'Launch the server with --model-draft: the draft model predicts tokens, the main model verifies them in batches. Up to 1.5–2× faster on supported models.',
    mtpFileLabel: 'Draft file',
    mtpFileTip: 'GGUF draft-model file from the models folder. Usually a separate small file like *-MTP.gguf. The mode is picked automatically: *-MTP.gguf runs MTP (draft-mtp), a plain small model runs classic draft (draft-simple).',
    mtpFilePh: 'Select a draft file…',
    mtpSameAsMain: 'same as main',
    mtpNoFileHint: 'Select a draft file, otherwise the flag will not be passed.',
    mtpMaxLabel: 'Draft max',
    mtpMaxTip: 'How many draft tokens to predict per step (--spec-draft-n-max). Higher is faster but misses cost more. Default 16.',
    mmprojSection: 'VISION PROJECTOR (MMPROJ)',
    mmprojEnable: 'Enable mmproj',
    mmprojEnableTip: 'Launch the server with --mmproj: projector for image understanding by multimodal models. Restart the model after making changes.',
    mmprojFileLabel: 'mmproj file',
    mmprojFileTip: 'GGUF projector file from the models folder, usually named like *mmproj*.gguf.',
    mmprojFilePh: 'Select an mmproj file…',
    mmprojAutoBadge: 'auto',
    mmprojNoFileHint: 'Could not identify a unique mmproj. Select a matching projector in LLM settings or disable it for text-only use.',
    clearFile: 'Clear selection'
  },
  prompting: {
    cardTitle: 'Prompting & Formatting',
    structureSection: 'PROMPT STRUCTURE & SYNTAX',
    chatTemplateLabel: 'Chat Template',
    chatTemplateTooltip: 'Prompt format template for formatting dialog turns (Auto, ChatML, Llama-3, DeepSeek, Qwen, etc.).',
    chatAuto: 'Auto (Extract from GGUF)',
    stopLabel: 'Stop Strings',
    stopTooltip: 'Sequences or tokens that immediately halt model text generation when produced.',
  },
  sampling: {
    cardTitle: 'Advanced Local LLM Sampling',
    enableLabel: 'Enable Advanced Sampling',
    enableTooltip: 'Enable advanced sampling. Start with Min-P or choose a roleplay preset with Adaptive-P and Top-nσ.',
    resetLabel: 'Reset',
    resetTooltip: 'Set Min-P to 0.05 and disable the Top-K override, Repetition Penalty, Adaptive-P, Top-nσ, dynamic temperature, XTC and DRY. Keep the main temperature, Top-P and frequency and presence penalties.',
    resetDone: 'Advanced sampling settings reset',
    minPSection: 'DYNAMIC TRUNCATION (MIN-P)',
    adaptiveTip: 'For local models. Adjusts the next token choice based on recent choices. Try it if dialogue feels too predictable.',
    adaptiveTargetLabel: 'Target probability',
    adaptiveTargetTip: 'Start at 0.55. Raise by 0.05 for more predictable wording or lower for variety. Strict filters limit the effect.',
    adaptiveDecayLabel: 'History decay',
    adaptiveDecayTip: 'At 0.90, about 10 recent tokens influence the adjustment. Lower values react faster to style changes. Higher values smooth the adjustment.',
    sigmaTip: 'For local models. Filters out tokens scored far below the best candidate. Try it if dialogue contains out-of-place words.',
    sigmaLabel: 'Cutoff (σ)',
    sigmaValueTip: 'Start at 2.5. Lower values filter more strictly. Higher values allow more variety. If replies become repetitive with Min-P, raise this threshold or lower Min-P.',
    minPLabel: 'Min-P',
    minPTooltip: 'At 0.05, tokens need at least 5% of the leading token’s probability. Lower Min-P if combining it with Top-nσ makes replies too predictable.',
    tempSection: 'Dynamic Temperature',
    dynMinLabel: 'Dynamic Temp Min',
    dynMinTooltip: 'Lower bound for dynamic temperature. Set to 0 to disable. The active range replaces the main temperature.',
    dynMaxLabel: 'Dynamic Temp Max',
    dynMaxTooltip: 'Set this above a positive minimum to enable dynamic temperature. Try a fixed temperature of 1 first with Adaptive-P.',
    xtcSection: 'EXCLUSIVE TRUNCATION (XTC)',
    xtcProbLabel: 'XTC Probability',
    xtcProbTooltip: 'Chance of removing popular candidates. Start at 0 with Adaptive-P so XTC leaves the choices intact.',
    xtcThreshLabel: 'XTC Threshold',
    xtcThreshTooltip: 'XTC truncation threshold. Candidates above this threshold are pruned out to encourage novelty.',
    drySection: "DRY (DON'T REPEAT YOURSELF) SAMPLER",
    dryMultLabel: 'DRY Multiplier',
    dryMultTooltip: 'Penalizes repeated token sequences. Set to 0 to disable. Increase gradually if the character repeats entire phrases verbatim.',
    dryBaseLabel: 'DRY Base',
    dryBaseTooltip: 'Exponential base for DRY penalty scaling relative to match length (default: 1.75).',
    dryLenLabel: 'DRY Allowed Length',
    dryLenTooltip: 'Minimum token sequence length before DRY penalty triggers (default: 2).',
    penaltyStrength: 'Penalty strength',
    topKTip: 'Keep the K most likely next tokens. Lower K narrows the choice. Set 0 to disable filtering. Switch off to use the server default.',
    repeatTip: 'Discourages recently used tokens. 1 is neutral. Try 1.05. High values can distort names and word endings.',
    repeatWindowTip: 'Number of recent tokens checked for repetition. Start with 256. Shorter windows allow earlier words to recur sooner.',
    dryWindowTip: 'Recent tokens checked for repeated phrases. 0 uses the full context. Try 2048 for long chats.',
  },
  engine: {
    toastTitle: 'llama.cpp Engine',
    upToDate: 'Engine {key} is up to date ({ver})',
    updateTitle: 'Update llama.cpp engine',
    updateMessage: 'Build {latest} is available for "{key}" (installed {current}). Download {asset}{heavy} and replace binaries? The server must be stopped.',
    updateMessageHeavy: ' (~250–400 MB)',
    updateMessageHeavyCuda: ' (~250 MB + runtime ~390 MB)',
    companionNote: ' + runtime {companion}',
    downloadInstall: 'Download & install',
    cancel: 'Cancel',
    updated: 'Engine {key} updated to {installed}',
    failed: 'Update failed: {msg}',
    notInstalled: 'The "{key}" backend is not installed. Press "Update engine" to download the llama.cpp build for it. Loading models and benchmarking are blocked until then.',
    noDevices: 'The "{key}" backend sees no GPU: llama-server will run on the CPU. Update the GPU driver (for Vulkan — the ICD component) or select another backend.',
    copyDiagnostics: 'Copy diagnostics',
    diagnosticsCopied: 'Diagnostics copied to the clipboard.',
    diagnosticsFailed: 'Could not copy diagnostics: {msg}',
    checkEngine: 'Check engine',
    checkOk: 'Engine {key} is installed ({ver}).',
  },
};
