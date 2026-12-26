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
    originalGguf: string;
    selectedContext: string;
    runningContext: string;
    runningContextForModel: string;
    layers: string;
  };
  general: {
    cardTitle: string;
    responseControl: string;
    maxTokensLabel: string;
    maxTokensTooltip: string;
    reasoningLabel: string;
    reasoningTooltip: string;
    endpointSamplers: string;
    endpointSamplersTooltip: string;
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
    valueCacheTooltip: string;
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
  };
  performance: {
    section: string;
    moeSection: string;
    gpuLabel: string;
    gpuTooltip: string;
    moeLabel: string;
    moeTooltip: string;
    moeCacheMibTooltip: string;
    moeCacheCpuShareTooltip: string;
    batchLabel: string;
    batchTooltip: string;
    microBatchTooltip: string;
    threadsLabel: string;
    threadsTooltip: string;
    customLabel: string;
    customTooltip: string;
    customPlaceholder: string;
    customPreviewLabel: string;
    customNoArgs: string;
  };
  optimizations: {
    cardTitle: string;
    cardHint: string;
    contextOrderOptimization: string;
    contextOrderOptimizationTooltip: string;
    backgroundSlotIsolation: string;
    backgroundSlotIsolationTooltip: string;
    slotIsolationActive: string;
    slotIsolationRestartRequired: string;
    slotIsolationWaiting: string;
    slotIsolationUnsupported: string;
    slotIsolationCustomArgs: string;
    slotIsolationUnconfirmed: string;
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
    saveTooltip: 'Сохранить текущие параметры в выбранный пресет, заменив его настройки',
    newAria: 'Новый пресет',
    newTooltip: 'Создать новый пресет из текущих параметров, не изменяя выбранный',
    renameAria: 'Переименовать',
    renameTooltip: 'Переименовать выбранный пресет (кроме встроенного Default)',
    deleteAria: 'Удалить',
    deleteTooltip: 'Удалить выбранный пресет (кроме встроенного Default)',
  },
  tabs: {
    general: 'Общие',
    generalHint: 'основные параметры для всех провайдеров',
    advanced: 'Продвинутые',
    advancedHint: 'локальный движок и тонкая настройка',
  },
  context: {
    cardTitle: 'Размер контекстного окна',
    label: 'Размер контекста',
    tooltip: 'Размер контекстного окна в токенах: сколько текста модель может учитывать за один запрос — системный промпт, история, лор, память и будущий ответ. Больше — длиннее память диалога, но выше расход VRAM/ОЗУ и медленнее обработка. Для локальной модели значение ограничено обученным контекстом GGUF (он показан ниже) и доступной памятью; «Unlimited» снимает ограничение истории в приложении, но сервер получает -c 0 и использует родной контекст модели. Для облачных провайдеров это бюджет истории, отправляемой в запрос.',
    unlimited: 'Unlimited',
    originalGguf: 'Исходный контекст GGUF: {n}',
    selectedContext: 'Выбрано: {n}',
    runningContext: 'Сервер: {n}',
    runningContextForModel: 'Сервер ({name}): {n}',
    layers: 'слоёв: {n}',
  },
  general: {
    cardTitle: 'Основные параметры генерации',
    responseControl: 'УПРАВЛЕНИЕ ОТВЕТОМ',
    maxTokensLabel: 'Макс. токенов',
    maxTokensTooltip: 'Максимальное количество токенов, которое модель может сгенерировать в одном ответе. У reasoning-моделей сюда входят и скрытые токены размышлений, поэтому слишком маленький лимит может обрезать ответ ещё до финальной части. Промпт и ответ делят одно контекстное окно: приложение резервирует под ответ до 60% окна и ограничивает фактическую длину свободным местом. Ориентир — 10–25% контекста (например, 1024–4096 токенов при окне 8192–16384).',
    reasoningLabel: 'Глубина рассуждений',
    reasoningTooltip: 'Определяет, сколько модель может рассуждать перед финальным ответом. У облачных провайдеров передаётся как reasoning effort (поддерживается OpenAI o-series/GPT-5, Claude, Gemini, DeepSeek, Grok, Qwen и другими; неподдерживающие модели параметр игнорируют). Для локального llama.cpp задаёт бюджет thinking: «Низкая» — около 1000, «Средняя» — около 4000, «Высокая» — около 10000 токенов; «Отключено» выключает размышления. Чем выше уровень, тем лучше сложные задачи, но больше расход времени и контекста; для простых ролевых ответов обычно хватает «Отключено» или «Низкая». После изменения локального режима перезапустите сервер.',
    endpointSamplers: 'Использовать сэмплеры сервера (Local LLM / Open AI)',
    endpointSamplersTooltip: 'Если включено, приложение перестаёт отправлять свои temperature, top_p, top_k, min_p, repeat/frequency/presence penalties и другие сэмплеры для Local LLM и Open AI (включая совместимые серверы) — используются значения, настроенные на самом сервере или в API провайдера. Полезно, если вы хотите управлять сэмплированием на стороне сервера. Если выключено, применяются параметры генерации из этого окна.',
    reasoningOff: 'Отключено (Off)',
    reasoningLow: 'Низкая (Low)',
    reasoningMedium: 'Средняя (Medium)',
    reasoningHigh: 'Высокая (High)',
    creativity: 'КРЕАТИВНОСТЬ И СЭМПЛИРОВАНИЕ',
    tempLabel: 'Температура',
    temperatureTooltip: 'Управляет случайностью выбора следующего токена (0–2). При 0 модель всегда выбирает самый вероятный вариант — ответы детерминированные и сухие; 0.7–0.9 — баланс для диалогов и ролевых сцен; выше 1.0 — более креативно и непредсказуемо, но чаще встречаются ошибки и бессвязность. Слишком низкая температура делает речь шаблонной, слишком высокая — хаотичной. Если включена динамическая температура в продвинутых настройках, она заменяет это значение.',
    topPLabel: 'Top-P',
    topPTooltip: 'Top-P (nucleus sampling) оставляет для выбора минимальный набор самых вероятных токенов, чья суммарная вероятность достигает P. Например, 0.9 означает «оставить 90% вероятностной массы», а 1.0 полностью отключает фильтр. Чем ниже значение, тем уже и безопаснее выбор, но выше риск повторов и бедности речи; обычно используют 0.9–0.95. Работает вместе с Top-K и Min-P: несколько строгих фильтров одновременно могут чрезмерно сузить выбор.',
    penalties: 'ШТРАФЫ ЗА ПОВТОРЫ',
    freqLabel: 'Штраф за частоту',
    freqTooltip: 'Штраф за частоту (0–2; 0 — выключен): чем чаще токен уже встречался в ответе, тем сильнее снижается его вероятность. Помогает против зацикливания и повторяющихся слов, но не мешает использовать слово один раз. Начинайте с небольших значений 0.1–0.5; слишком высокий штраф делает речь неестественной и ломает грамматику.',
    presenceLabel: 'Штраф за присутствие',
    presenceTooltip: 'Штраф за присутствие (0–2; 0 — выключен): один раз снижает вероятность любого токена, который уже появился в ответе, независимо от того, сколько раз он повторялся. Подталкивает модель к новым словам и темам; в отличие от штрафа за частоту не наказывает за количество повторов. Обычно достаточно 0.1–0.6; слишком высокие значения могут увести ответ от темы.',
  },
  advancedBanner: 'Эти параметры относятся к встроенному локальному движку llama.cpp: выбор GPU/CPU, бэкенд, память, батчи, шаблоны и сэмплеры. Облачные провайдеры используют только общие параметры генерации и поддерживаемые ими поля; незнакомые настройки игнорируются.',
  hardware: {
    cardTitle: 'Аппаратное ускорение и бэкенд',
    inferenceEngine: 'ДВИЖОК ИНФЕРЕНСА',
    endpointLabel: 'Адрес сервера',
    endpointTooltip: 'Внутренний адрес и порт, по которому приложение подключается к локальному серверу llama.cpp (по умолчанию 127.0.0.1:48596). Поле только для справки — менять его здесь не нужно. Сервер слушает только этот компьютер; если порт занят, приложение сообщит об ошибке при запуске.',
    computeLabel: 'Вычислительное устройство',
    computeTooltip: 'Где выполнять вычисления локальной модели. GPU — использовать видеокарту и выбранный ниже бэкенд (обычно в разы быстрее); CPU — считать только на процессоре (медленнее, но работает без подходящей видеокарты и драйверов). Для GPU нужна установленная сборка выбранного бэкенда и рабочий драйвер; если модель не помещается в VRAM, часть слоёв может остаться на CPU.',
    backendLabel: 'Вариант бэкенда',
    backendTooltip: 'Какой GPU-бэкенд использует llama.cpp: Vulkan — универсальный вариант для NVIDIA, AMD и Intel; CUDA (NVIDIA) — обычно самый быстрый на GeForce/RTX; HIP (AMD) — для видеокарт Radeon; SYCL (Intel) — для GPU Intel. Для каждого бэкенда нужна своя сборка движка (кнопка обновления ниже). Неподходящий бэкенд может не найти GPU и запуститься на CPU.',
    updateTooltip: 'Проверить наличие и скачать актуальную сборку llama.cpp для выбранного бэкенда (для CUDA также загружается CUDA Runtime). Нужны интернет и свободное место; сервер должен быть остановлен. После обновления перезапустите локальный сервер.',
    checking: 'Проверка…',
    installing: 'Установка…',
    getLatest: 'Скачать {latest}',
    update: 'Обновить',
    versionLabel: 'Версия движка',
    versionTooltip: 'Версия установленной сборки llama-server для текущего бэкенда. Сборки для разных бэкендов обновляются отдельно. Если версия не определена, движок ещё не установлен или файлы не найдены; при наличии новой версии появится кнопка обновления.',
    versionUnknown: '{key}: версия неизвестна',
    kvLabel: 'Тип K-кэша',
    kvTooltip: 'Тип хранения K-кэша (ключей внимания) для контекста. f16 — полная точность и максимальное качество; q8_0 — примерно вдвое меньше памяти при небольшой потере качества (хороший компромисс); q4_1/q4_0 — ещё сильнее экономят VRAM, но могут ухудшить качество и стабильность на длинном контексте. На веса модели не влияет. V-кэш настраивается отдельно ниже; квантованный V требует Flash Attention. После изменения перезапустите сервер.',
    kvF16: 'f16 (Полная точность)',
    kvQ8: 'q8_0 (8-бит квантование)',
    kvQ41: 'q4_1 (4-бит сбалансированный)',
    kvQ40: 'q4_0 (4-бит максимум экономии)',
    valueCacheTooltip: 'Тип хранения V-кэша (значений внимания). «Авто» выбирает f16 на Vulkan и при выключенном Flash Attention, а в остальных случаях повторяет тип K-кэша. F16 — полная точность; q8_0 — примерно вдвое меньше памяти с небольшими потерями качества; q4_1/q4_0 — максимальная экономия, но выше риск артефактов и ухудшения качества. Квантованные варианты доступны только при включённом Flash Attention. После изменения перезапустите сервер.',
    mlockTooltip: 'Просит систему держать веса модели в оперативной памяти и не выгружать их в файл подкачки (режим --load-mode mmap+mlock). Полезно только при нехватке RAM или частом свопе; требует достаточного запаса ОЗУ. На Windows VirtualLock часто ограничен рабочим набором процесса: если закрепление не удалось, сервер всё равно запустится, но в лог/интерфейс придёт предупреждение и модель останется в обычном режиме. На VRAM не влияет.',
    flashTooltip: 'Flash Attention — оптимизированная реализация внимания: ускоряет обработку длинного контекста и снижает расход памяти, поэтому обычно его стоит держать включённым. Квантованные типы V-кэша (q8_0/q4_1/q4_0) требуют включённого Flash Attention. На некоторых драйверах и моделях возможны артефакты; если они появились, попробуйте выбрать f16 для V-кэша или отключить Flash Attention. После изменения перезапустите сервер.',
    thinkLabel: 'Включить режим рассуждений (<think>)',
    reasoningTooltip: 'Включает или выключает режим размышлений (thinking) для локальных моделей, которые его поддерживают: Qwen3, DeepSeek-R1-Distill, gpt-oss и др. Когда включено, llama-server получает бюджет рассуждений и старается отдать скрытые мысли отдельно от финального ответа; когда выключено, thinking принудительно отключается. Глубина рассуждений задаётся соседним параметром. После изменения перезапустите сервер в продвинутых настройках.',
    settingsChanged: "Настройки изменились. Перезапустите сервер, чтобы применить их.",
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
    restartServerTip: 'Перезапустить локальный сервер с текущими настройками. Нужно после изменения параметров, которые применяются при запуске: режим рассуждений, движок/бэкенд, память, батчи, GPU-слои, изоляция слотов и т.п.',
    restartDone: 'Сервер перезапущен с новыми настройками.',
    restartFailed: 'Не удалось перезапустить сервер: {err}',
    deviceLabel: 'Видеокарта для инференса',
    deviceTooltip: 'Какие видеокарты использовать для локальной модели. «Автоматически» — все найденные GPU с распределением слоёв по свободной VRAM; конкретная карта — только она (--main-gpu, без разбиения между картами); «Все GPU» — все карты с указанными долями tensor split (по умолчанию поровну). Для одной видеокарты обычно оставляйте «Автоматически». Изменение применяется при следующем запуске сервера.',
    deviceAuto: 'Автоматически (все GPU, по VRAM)',
    allGpus: 'Все GPU (ровный Tensor Split)',
    deviceUndetected: 'Видеокарты не найдены. Проверьте драйверы и установленную сборку выбранного бэкенда; режим «Автоматически» попробует использовать все доступные GPU с распределением по VRAM.',
    cudaVariantLabel: 'CUDA рантайм',
    cudaVariantTooltip: 'Версия CUDA Runtime для CUDA-сборки llama.cpp. 12.4 — проверенный вариант, совместимый с большинством драйверов NVIDIA; 13.5 — более новый, требует свежий драйвер. При обновлении движка скачиваются и бинарники llama.cpp, и CUDA Runtime (~650 МБ суммарно). Если не уверены, оставьте 12.4.',
    splitLabel: 'Разнос по видеокартам',
    splitTooltip: 'Доли загрузки между видеокартами через запятую или пробел, например 70, 30 (это пропорции, сумма не обязана быть 100). Пусто — автоматическое распределение по свободной VRAM для «Автоматически»/«Все GPU» или загрузка только выбранной карты. Для одной карты поле не нужно. Применяется при следующем запуске сервера.',
    splitPlaceholder: '60, 40',
    splitInvalid: 'Формат: положительные числа через запятую или пробел (до 16 значений).',
    splitEven: 'Поровну',
  },
  performance: {
    section: 'ПРОИЗВОДИТЕЛЬНОСТЬ И НАСТРОЙКА ПАМЯТИ',
    moeSection: 'НАСТРОЙКА MOE-МОДЕЛЕЙ',
    gpuLabel: 'Слои GPU',
    gpuTooltip: 'Сколько слоёв модели выгрузить в видеопамять GPU (параметр --gpu-layers). 0 — все вычисления на CPU; 1–98 — точное число слоёв; 99–100 — авторежим: llama.cpp сам выбирает, сколько слоёв поместится в свободную VRAM, а остальное оставляет на CPU. Если модель не помещается и падает с ошибкой памяти — уменьшите значение; если VRAM достаточно — оставьте 99–100. После изменения перезапустите сервер.',
    moeCacheMibTooltip: 'Размер VRAM-кэша (в МиБ) для экспертов MoE, которые остались в оперативной памяти (заданы параметром «Слои CPU MoE»). 0 — кэш выключен. Часто используемые эксперты попадают в этот кэш и считаются на GPU быстрее, чем при загрузке из RAM. Имеет смысл только при «Слоях CPU MoE» больше 0. Больше кэш — выше вероятность попадания, но меньше VRAM остаётся под модель и контекст; начните с 512–2048 МиБ.',
    moeCacheCpuShareTooltip: 'Доля промахов кэша (0–1), которую CPU вычисляет сам из RAM-копии эксперта, вместо загрузки эксперта на GPU. 0 — все промахи уходят на GPU; 0.5 — половина считается на CPU; 1 — все промахи на CPU (кэш перестаёт пополняться и может работать медленнее). Обычно достаточно 0 или 0.2–0.5 при быстрой RAM и PCIe; подбирайте экспериментально.',
    moeLabel: 'Слои CPU MoE',
    moeTooltip: 'Только для MoE-моделей (Mixtral, Qwen-MoE, gpt-oss и подобных). Оставляет экспертные (MoE) веса первых N слоёв в оперативной памяти CPU, чтобы остальная модель поместилась в VRAM. 0 — параметр не передаётся, все эксперты остаются на GPU; для обычных dense-моделей настройка ни на что не влияет. Большие значения (например, 100) переносят все эксперты на CPU и могут сильно замедлить обработку промпта и первый ответ. Подбирайте минимальное N, при котором модель помещается в VRAM.',
    batchLabel: 'Размер промт-батча',
    batchTooltip: 'Логический размер батча обработки промпта (--batch-size): сколько токенов входящего текста сервер обрабатывает за один шаг. В Soul of Waifu по умолчанию 512; больше ускоряет обработку длинного промпта (первый токен), но требует больше памяти под вычислительный буфер; меньше — экономнее. На генерацию по одному токену влияет слабо. Микробатч не может быть больше этого значения.',
    microBatchTooltip: 'Физический размер микробатча (--ubatch-size): сколько токенов реально обрабатывается за один проход вычислений. Обычно 512. Должен быть не больше размера промпт-батча. Меньше — ниже пиковый расход памяти, но медленнее обработка промпта; больше — быстрее, но требует памяти. Меняйте при нехватке VRAM/памяти или для тонкой оптимизации.',
    threadsLabel: 'Потоки CPU',
    threadsTooltip: 'Количество CPU-потоков для обработки промпта и генерации (--threads/--threads-batch). 0 — авто: llama.cpp сам выбирает число потоков. На чистом CPU обычно лучше указать число физических ядер, а не логических потоков. На GPU потоки всё равно участвуют в части работы, особенно при неполной выгрузке слоёв; слишком большое число потоков может замедлить из-за переключений.',
    customLabel: 'Пользовательские аргументы',
    customTooltip: 'Дополнительные флаги командной строки, которые добавляются к запуску llama-server (например, --temp 0.8 --threads 8). Если флаг совпадает с управляемым приложением, приложение заменит свой аргумент вашим; параметры --parallel/--kv-unified/-np/-kvu также отключают автоматическую изоляцию слотов. Неверные флаги могут помешать запуску сервера; не указывайте здесь секреты. После изменения перезапустите сервер.',
    customPlaceholder: 'Введите дополнительные флаги командной строки (через пробел или с новой строки)...',
    customPreviewLabel: 'Распознанные аргументы',
    customNoArgs: 'Нет дополнительных аргументов'
  },
  optimizations: {
    cardTitle: 'Оптимизации локального движка',
    cardHint: 'Ускоряют встроенный llama.cpp в длинных диалогах и при фоновых задачах. Оставьте включёнными для стандартных пресетов; если используете нестандартные шаблоны или аргументы запуска, можно отключить и сравнить.',
    contextOrderOptimization: 'Оптимизация порядка контекста',
    contextOrderOptimizationTooltip: 'Переставляет блоки промпта для локального llama.cpp: постоянные инструкции, профиль персонажа, статичный лор и история остаются в начале, а изменяющиеся данные памяти и динамического лора переносятся ближе к текущему сообщению. Благодаря этому llama.cpp переиспользует KV-кэш и быстрее начинает следующие ответы в длинных диалогах. Правила, шаблоны состояния и additionalContext остаются в системной части; на нестандартных пресетах результат может отличаться.',
    backgroundSlotIsolation: 'Изоляция фоновых запросов',
    backgroundSlotIsolationTooltip: 'Запускает llama-server с двумя слотами и общим KV-буфером (--parallel 2 --kv-unified), если движок это поддерживает. Основной чат закрепляется за слотом 0 и сохраняет свой кэш, а память и суммаризация по очереди выполняются в слоте 1. Слоты используют общий контекст модели. Если движок не поддерживает режим или в пользовательских аргументах уже есть --parallel/--kv-unified, изоляция автоматически отключается. После изменения перезапустите сервер.',
    slotIsolationActive: 'Активна: чат — слот 0, фон — слот 1',
    slotIsolationRestartRequired: 'Требуется перезапуск сервера для применения',
    slotIsolationWaiting: 'Ожидание запуска сервера',
    slotIsolationUnsupported: 'Недоступна в установленной версии llama.cpp',
    slotIsolationCustomArgs: 'Отключена: пользовательские аргументы задают --parallel/--kv-unified',
    slotIsolationUnconfirmed: 'Режим пока не подтверждён сервером (/props)',
  },
  draftVision: {
    cardTitle: 'MTP-ускорение и Vision (mmproj)',
    cardHint: 'Черновая модель или MTP-голова для спекулятивного декодирования и отдельный проектор для понимания изображений. Приложение само передаёт нужные флаги llama-server (--model-draft, --spec-type, --spec-draft-n-max, --mmproj).',
    mtpSection: 'MTP DRAFT-МОДЕЛЬ (СПЕКУЛЯТИВНОЕ ДЕКОДИРОВАНИЕ)',
    mtpEnable: 'Включить MTP draft-модель',
    mtpEnableTip: 'Включает спекулятивное декодирование: быстрая черновая модель (или MTP-голова) предсказывает несколько следующих токенов, а основная модель проверяет их за один проход. Принятые токены ускоряют генерацию, но черновик занимает дополнительную память, а при низком проценте принятия скорость может упасть. Тип выбирается автоматически: файл с «MTP» в имени запускает draft-mtp, обычная маленькая модель — draft-simple. После изменения перезапустите сервер.',
    mtpFileLabel: 'Draft-файл',
    mtpFileTip: 'GGUF-файл черновой модели или MTP-файл из папки моделей. Если в имени файла есть MTP (например, *-MTP.gguf), включается режим draft-mtp; иначе используется классический draft-simple. Черновая модель должна быть совместима с основной по словарю и архитектуре и не должна совпадать с основной моделью. Без выбранного файла спекулятивный режим не запускается.',
    mtpFilePh: 'Выберите draft-файл…',
    mtpSameAsMain: 'совпадает с основной',
    mtpNoFileHint: 'Файл черновой модели не выбран — спекулятивное декодирование не будет включено. Выберите совместимый файл или выключите переключатель.',
    mtpMaxLabel: 'Draft-max',
    mtpMaxTip: 'Сколько токенов черновая модель предсказывает за один шаг (--spec-draft-n-max). Больше — потенциально быстрее, но ошибки черновика дороже проверять; при низком проценте принятия уменьшите значение. В приложении по умолчанию 16, в llama.cpp — 3; для начала попробуйте 3–8 и повышайте, только если скорость растёт.',
    mmprojSection: 'VISION-ПРОЕКТОР (MMPROJ)',
    mmprojEnable: 'Включить mmproj',
    mmprojEnableTip: 'Подключает мультимодальный проектор (--mmproj), чтобы модель могла понимать изображения. Проектор — отдельный GGUF-файл, обычно *mmproj*.gguf; без него модель работает только с текстом. Требует совместимую vision-модель и дополнительную память/VRAM. После изменения перезапустите сервер.',
    mmprojFileLabel: 'mmproj-файл',
    mmprojFileTip: 'GGUF-файл проектора изображений, совместимый с основной моделью (обычно *mmproj*.gguf). Список формируется из файлов в папке моделей. Если оставить поле пустым, приложение попробует автоматически подобрать подходящий проектор по имени; если не получится — выберите файл вручную или отключите mmproj для текстового режима.',
    mmprojFilePh: 'Выберите mmproj-файл…',
    mmprojAutoBadge: 'авто',
    mmprojNoFileHint: 'Не удалось автоматически подобрать совместимый mmproj. Выберите файл проектора вручную или отключите mmproj, чтобы работать в текстовом режиме.',
    clearFile: 'Сбросить выбранный файл'
  },
  prompting: {
    cardTitle: 'Шаблоны промптов и форматирование',
    structureSection: 'СТРУКТУРА И СИНТАКСИС ПРОМТА',
    chatTemplateLabel: 'Шаблон чата (Prompt)',
    chatTemplateTooltip: 'Шаблон чата определяет, как сообщения system/user/assistant превращаются в текст для модели: системный блок, разделители ролей и специальные токены. «Авто» берёт шаблон из метаданных GGUF — обычно это правильный выбор. Ручной вариант (ChatML, Llama-3, Qwen, Mistral и др.) нужен только для нестандартных моделей или если в GGUF нет шаблона; неподходящий шаблон ломает роли, формат ответа и вызов инструментов.',
    chatAuto: 'Авто (Извлечь из GGUF)',
    stopLabel: 'Стоп-токены',
    stopTooltip: 'Стоп-последовательности: когда модель генерирует одну из них, ответ немедленно завершается. Вводите через запятую (до 4 штук), можно писать \\n для переноса строки; стандартные примеры: \\nUser:, </s>, <|eot_id|>, <|im_end|>. Если поле пустое, используются стандартные стоп-токены модели и шаблона. Не добавляйте обычные слова — ответы будут обрываться.',
  },
  sampling: {
    cardTitle: 'Продвинутые сэмплеры локальных LLM',
    enableLabel: 'Включить расширенные сэмплеры',
    enableTooltip: 'Включает расширенную цепочку сэмплеров для локального llama.cpp (и Min-P для OpenRouter). Пока переключатель выключен, используются базовые Temperature, Top-P и штрафы, а остальные параметры не отправляются. Начните с Min-P 0.05 или готового ролевого пресета с Adaptive-P/Top-nσ; меняйте по одному параметру, чтобы понимать эффект.',
    resetLabel: 'Сбросить',
    resetTooltip: 'Сбросить расширенные сэмплеры к безопасным значениям: Min-P 0.05 включён, остальные дополнительные фильтры (Top-K, repetition penalty, Adaptive-P, Top-nσ, динамическая температура, XTC, DRY) выключены. Основные Temperature, Top-P и frequency/presence штрафы не меняются.',
    resetDone: 'Расширенные настройки сэмплинга сброшены',
    minPSection: 'ДИНАМИЧЕСКОЕ ОТСЕЧЕНИЕ (MIN-P)',
    adaptiveTip: 'Adaptive-P — сэмплер, который подстраивает вероятность выбираемых токенов под заданную цель, опираясь на последние токены. Помогает, когда ответы слишком предсказуемые или, наоборот, хаотичные. Лучше всего работает с мягкими фильтрами (например, Min-P) и ставится последним в цепочке; жёсткие Top-K/Top-P могут ослабить его эффект.',
    adaptiveTargetLabel: 'Целевая вероятность',
    adaptiveTargetTip: 'Целевая вероятность выбираемых токенов (0–1). Начните с 0.55. Повышайте на 0.05 (0.6–0.7), если нужны более простые и предсказуемые формулировки; снижайте (0.4–0.5) для большего разнообразия и неожиданности. Слишком экстремальные значения вместе со строгими фильтрами делают речь странной.',
    adaptiveDecayLabel: 'Влияние предыдущих токенов',
    adaptiveDecayTip: 'Скорость адаптации Adaptive-P (0–0.99). 0.9 соответствует примерно 10 последним токенам (1 / (1 − 0.9)). Меньшие значения быстрее реагируют на смену стиля, большие — плавнее и стабильнее; практический максимум 0.99.',
    sigmaTip: 'Top-nσ отсекает токены, чей logit значительно ниже лучшего токена, ориентируясь на стандартное отклонение распределения. Это уменьшает случайный «шум» в ответах и меньше зависит от температуры.',
    sigmaLabel: 'Порог отсечения (σ)',
    sigmaValueTip: 'Порог Top-nσ в стандартных отклонениях (0.1–10). Меньше значение (1.0–2.0) — строже отбор, остаются только близкие к лидеру токены; больше (2.5–3.5) — шире выбор и разнообразнее. Начните с 2.5; если вместе с Min-P речь стала однообразной, увеличьте порог или ослабьте Min-P.',
    minPLabel: 'Min-P',
    minPTooltip: 'Min-P оставляет только токены, вероятность которых не меньше min_p от вероятности самого вероятного токена. 0 — выключено; 0.05 — кандидаты должны иметь хотя бы 5% шанса лидера; больше (0.1–0.2) — строже и безопаснее, меньше (0.01–0.03) — разнообразнее. Обычно 0.02–0.1; при сочетании с Top-nσ или жёстким Top-P выбор может стать слишком узким.',
    tempSection: 'Динамическая температура',
    dynMinLabel: 'Дин. темп. мин.',
    dynMinTooltip: 'Динамическая температура меняет случайность в зависимости от уверенности модели: при низкой энтропии температура ближе к минимуму, при высокой — к максимуму. Минимум должен быть больше 0, а максимум — больше минимума; иначе параметр не применяется. Активный диапазон заменяет обычную «Температуру» из общих настроек. Для старта попробуйте 0.75–1.25.',
    dynMaxLabel: 'Дин. темп. макс.',
    dynMaxTooltip: 'Верхняя граница динамической температуры (0–2). Должна быть больше минимума; чем шире диапазон, тем сильнее различается случайность на уверенных и неопределённых шагах. Слишком широкий диапазон (например, 0–2) делает поведение нестабильным; начните с 1.25.',
    xtcSection: 'ЭКСКЛЮЗИВНОЕ ОТСЕЧЕНИЕ (XTC)',
    xtcProbLabel: 'Вероятность XTC',
    xtcProbTooltip: 'Вероятность срабатывания XTC на каждом шаге (0–1). XTC периодически убирает самые «очевидные» токены, чтобы модель не застревала в шаблонных фразах. 0 — выключено; 0.3–0.5 — заметное разнообразие; выше 0.7 — риск потери связности. Порог XTC должен быть не выше 0.5, иначе фильтр не работает.',
    xtcThreshLabel: 'Порог XTC',
    xtcThreshTooltip: 'Порог вероятности для XTC: токены с вероятностью выше порога считаются «очевидными» и могут быть исключены (кроме наименее вероятного из них). Меньше порог — агрессивнее вмешательство (0.05–0.1); больше — мягче. В llama.cpp значения выше 0.5 полностью отключают XTC.',
    drySection: 'СЭМПЛЕР DRY (НЕ ПОВТОРЯЙСЯ)',
    dryMultLabel: 'Множитель DRY',
    dryMultTooltip: 'DRY (Don’t Repeat Yourself) штрафует повторяющиеся последовательности токенов, а не отдельные токены. 0 — выключено; 0.7–1.0 — мягкий старт; выше — сильнее подавляет повторы целых фраз. Полезен для длинных ролевых ответов, где модель повторяет одинаковые обороты; слишком большое значение ломает естественные повторы и имена.',
    dryBaseLabel: 'База DRY',
    dryBaseTooltip: 'База экспоненты DRY (1–3, по умолчанию 1.75). Определяет, как быстро растёт штраф с длиной повторяющейся последовательности: больше база — резче наказание за длинные повторы, меньше — мягче. Без необходимости не меняйте.',
    dryLenLabel: 'Допустимая длина DRY',
    dryLenTooltip: 'Допустимая длина повторения для DRY (1–10 токенов, по умолчанию 2): последовательности не длиннее этого значения штрафом не облагаются. Больше значение — терпимее к повторам, меньше — агрессивнее (1 начинает штрафовать почти с первого повтора).',
    penaltyStrength: 'Сила штрафа',
    topKTip: 'Top-K оставляет для выбора K самых вероятных токенов. 0 — отключить ограничение; меньше K (20–40) — строже и предсказуемее, больше (64–100) — разнообразнее. Если переключатель выключен, приложение не передаёт top_k и используется значение сервера. По умолчанию в приложении 64.',
    repeatTip: 'Repetition penalty снижает вероятность токенов, которые уже встречались в последних N токенах. 1.0 — без штрафа; 1.05 — лёгкое подавление повторов; 1.1–1.2 — заметное. Слишком высокий штраф искажает имена, окончания слов и грамматику. Начните с 1.05.',
    repeatWindowTip: 'Сколько последних токенов учитывать для repetition penalty. 256 — значение по умолчанию в приложении; больше — штраф помнит более далёкие повторы, меньше — разрешает быстрее использовать знакомые слова. Слишком большое окно на длинном контексте может быть медленнее и мешать естественным повторам имён.',
    dryWindowTip: 'Сколько последних токенов проверять на повторяющиеся последовательности для DRY (0–32768). 0 — весь доступный контекст (может быть медленно на очень длинных чатах); 2048–8192 — практичный компромисс для длинных диалогов; меньше — быстрее, но видит только недавние повторы.',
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
    saveTooltip: 'Save the current settings into the selected preset, replacing its values',
    newAria: 'New Preset',
    newTooltip: 'Create a new preset from the current settings without changing the selected one',
    renameAria: 'Rename',
    renameTooltip: 'Rename the selected preset (except the built-in Default)',
    deleteAria: 'Delete',
    deleteTooltip: 'Delete the selected preset (except the built-in Default)',
  },
  tabs: {
    general: 'General',
    generalHint: 'core settings for every provider',
    advanced: 'Advanced',
    advancedHint: 'local engine and fine-tuning',
  },
  context: {
    cardTitle: 'Context Window',
    label: 'Context Size',
    tooltip: 'Context window size in tokens: how much text the model can consider in one request — system prompt, history, lore, memory and the upcoming reply. Larger values allow longer chats but use more VRAM/RAM and slow processing. For a local model the value is limited by the model’s trained GGUF context (shown below) and available memory; “Unlimited” removes the app-side history cap, while the server receives -c 0 and uses the model’s native context. For cloud providers this is the history budget sent with the request.',
    unlimited: 'Unlimited',
    originalGguf: 'Original GGUF context: {n}',
    selectedContext: 'Selected: {n}',
    runningContext: 'Server: {n}',
    runningContextForModel: 'Server ({name}): {n}',
    layers: 'layers: {n}',
  },
  general: {
    cardTitle: 'General Generation Parameters',
    responseControl: 'RESPONSE CONTROL',
    maxTokensLabel: 'Max Tokens',
    maxTokensTooltip: 'Maximum number of tokens the model may generate in one reply. For reasoning models this includes hidden thinking tokens, so a very small limit can cut the reply before its final answer. Prompt and reply share one context window: the app reserves up to 60% of the window for output and caps the actual length to the available space. A good starting point is 10–25% of the window (for example, 1024–4096 tokens with an 8192–16384 window).',
    reasoningLabel: 'Reasoning Effort',
    reasoningTooltip: 'Controls how much the model may think before the final answer. For cloud providers it is sent as reasoning effort (supported by OpenAI o-series/GPT-5, Claude, Gemini, DeepSeek, Grok, Qwen and others; unsupported models ignore it). For local llama.cpp it sets the thinking budget: Low is about 1000, Medium about 4000 and High about 10000 tokens; Off disables reasoning. Higher levels help with complex tasks but use more time and context; simple roleplay replies usually work well with Off or Low. Restart the server after changing the local mode.',
    endpointSamplers: 'Use server sampling defaults (Local LLM / Open AI)',
    endpointSamplersTooltip: 'When enabled, the app stops sending its own temperature, top_p, top_k, min_p, repeat/frequency/presence penalties and other samplers for Local LLM and Open AI (including compatible servers), so the values configured on the server or by the API provider are used. Useful when you want to control sampling on the server side. When disabled, the generation settings from this window are applied.',
    reasoningOff: 'Off',
    reasoningLow: 'Low',
    reasoningMedium: 'Medium',
    reasoningHigh: 'High',
    creativity: 'CREATIVITY & SAMPLING',
    tempLabel: 'Temperature',
    temperatureTooltip: 'Controls how randomly the next token is chosen (0–2). At 0 the model always picks the most likely token, giving deterministic, dry replies; 0.7–0.9 is a balanced range for dialogue and roleplay; above 1.0 responses become more creative and unpredictable, but errors and incoherence are more likely. Too low makes speech repetitive, too high makes it chaotic. If dynamic temperature is enabled in Advanced settings, it replaces this value.',
    topPLabel: 'Top-P',
    topPTooltip: 'Top-P (nucleus sampling) keeps the smallest set of most likely tokens whose cumulative probability reaches P. For example, 0.9 means “keep 90% of the probability mass”, while 1.0 disables the filter. Lower values narrow the choice for safer output but increase repetition and blandness; 0.9–0.95 is typical. It works together with Top-K and Min-P: several strict filters at once can narrow the choice too much.',
    penalties: 'REPETITION PENALTIES',
    freqLabel: 'Frequency Penalty',
    freqTooltip: 'Frequency penalty (0–2; 0 is off): the more often a token has already appeared in the reply, the more its probability is reduced. Helps against loops and repeated words, without penalizing a word used only once. Start with small values such as 0.1–0.5; too high a penalty makes speech unnatural and breaks grammar.',
    presenceLabel: 'Presence Penalty',
    presenceTooltip: 'Presence penalty (0–2; 0 is off): applies a one-time reduction to any token that has already appeared in the reply, no matter how many times. Pushes the model toward new words and topics; unlike frequency penalty it does not grow with repeat count. Values around 0.1–0.6 are usually enough; very high values can pull the reply off topic.',
  },
  advancedBanner: 'These parameters control the built-in local llama.cpp engine: GPU/CPU selection, backend, memory, batches, templates and samplers. Cloud providers use only general generation settings and the fields they support; unknown settings are ignored.',
  hardware: {
    cardTitle: 'Hardware & Backend',
    inferenceEngine: 'INFERENCE ENGINE',
    endpointLabel: 'Server Endpoint',
    endpointTooltip: 'Internal address and port used by the app to connect to the local llama.cpp server (default 127.0.0.1:48596). This field is for reference only — no need to change it here. The server listens on this computer only; if the port is busy, the app reports an error at startup.',
    computeLabel: 'Compute Device',
    computeTooltip: 'Where the local model runs. GPU — use the graphics card and the backend selected below (usually many times faster); CPU — run on the processor only (slower, but works without a compatible GPU or drivers). GPU mode requires an installed build of the selected backend and working drivers; if the model does not fit in VRAM, some layers may remain on the CPU.',
    backendLabel: 'Backend Variant',
    backendTooltip: 'Which GPU backend llama.cpp uses: Vulkan — universal for NVIDIA, AMD and Intel; CUDA (NVIDIA) — usually fastest on GeForce/RTX; HIP (AMD) — for Radeon cards; SYCL (Intel) — for Intel GPUs. Each backend needs its own engine build (update button below). An unsuitable backend may find no GPU and fall back to CPU.',
    updateTooltip: 'Check for and download the latest llama.cpp build for the selected backend (for CUDA, the CUDA Runtime is downloaded too). Requires internet access and free disk space; stop the server before updating. Restart the local server afterwards.',
    checking: 'Checking…',
    installing: 'Installing…',
    getLatest: 'Get {latest}',
    update: 'Update',
    versionLabel: 'Engine version',
    versionTooltip: 'Version of the installed llama-server build for the current backend. Each backend is updated separately. If the version is unknown, the engine is not installed yet or its files were not found; when a newer version is available, an update button appears.',
    versionUnknown: '{key}: version unknown',
    kvLabel: 'K Cache Type',
    kvTooltip: 'Storage type for the K cache (attention keys) of the context. f16 — full precision and maximum quality; q8_0 — about half the memory with little quality loss (a good compromise); q4_1/q4_0 — save even more VRAM but may hurt quality and stability on long contexts. Does not affect model weights. The V cache is configured separately below; quantized V requires Flash Attention. Restart the server after changing.',
    kvF16: 'f16 (Full Precision)',
    kvQ8: 'q8_0 (8-bit Quantized)',
    kvQ41: 'q4_1 (4-bit Balanced)',
    kvQ40: 'q4_0 (4-bit Maximum Saving)',
    valueCacheTooltip: 'Storage type for the V cache (attention values). “Auto” uses f16 on Vulkan and when Flash Attention is off, and otherwise follows the K cache type. F16 — full precision; q8_0 — about half the memory with little quality loss; q4_1/q4_0 — maximum savings but higher risk of artifacts and quality loss. Quantized options are available only with Flash Attention enabled. Restart the server after changing.',
    mlockTooltip: 'Asks the system to keep model weights in RAM instead of paging them to disk (load mode --load-mode mmap+mlock). Useful only when RAM is short or the system swaps frequently; requires enough free RAM. On Windows, VirtualLock is often limited by the process working set: if locking fails, the server still starts, but a warning appears in the log/UI and the model stays in normal mode. Does not affect VRAM.',
    flashTooltip: 'Flash Attention is an optimized attention implementation: it speeds up long-context processing and reduces memory use, so it is usually best left enabled. Quantized V cache types (q8_0/q4_1/q4_0) require Flash Attention. Some drivers/models may show artifacts; if they do, try f16 for the V cache or disable Flash Attention. Restart the server after changing.',
    thinkLabel: 'Enable Thinking/Reasoning Mode (<think>)',
    reasoningTooltip: 'Enables or disables thinking mode for local models that support it: Qwen3, DeepSeek-R1-Distill, gpt-oss and others. When enabled, llama-server receives a reasoning budget and tries to return hidden thoughts separately from the final answer; when disabled, thinking is forced off. The reasoning depth is controlled by the adjacent parameter. Restart the server in Advanced settings after changing.',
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
    restartServerTip: 'Restart the local server with the current settings. Required after changing startup parameters: reasoning mode, engine/backend, memory, batches, GPU layers, slot isolation and similar options.',
    restartDone: 'Server restarted with the new settings.',
    restartFailed: 'Failed to restart server: {err}',
    deviceLabel: 'Inference GPU',
    deviceTooltip: 'Which GPUs to use for the local model. Automatic — use all detected GPUs and split layers by free VRAM; a specific card — use only that one (--main-gpu, no splitting); All GPUs — use every card with the given tensor-split shares (even by default). With a single GPU, keep Automatic. Changes take effect on the next server start.',
    deviceAuto: 'Automatic (all GPUs, by VRAM)',
    allGpus: 'All GPUs (even Tensor Split)',
    deviceUndetected: 'No GPUs detected. Check drivers and the installed build of the selected backend; Automatic mode will try to use all available GPUs and split work by VRAM.',
    cudaVariantLabel: 'CUDA runtime',
    cudaVariantTooltip: 'CUDA Runtime version for the CUDA llama.cpp build. 12.4 is the proven option compatible with most NVIDIA drivers; 13.5 is newer and requires a recent driver. Engine updates download both the llama.cpp binaries and the CUDA Runtime (~650 MB total). If unsure, keep 12.4.',
    splitLabel: 'Split across GPUs',
    splitTooltip: 'Load shares across GPUs, comma- or space-separated, for example 70, 30 (proportions, they do not have to sum to 100). Empty — split by free VRAM for Automatic/All GPUs, or load only the selected card. Not needed with a single GPU. Applied on the next server start.',
    splitPlaceholder: '60, 40',
    splitInvalid: 'Format: positive numbers separated by comma or space (up to 16 values).',
    splitEven: 'Split evenly',
  },
  performance: {
    section: 'PERFORMANCE & MEMORY TUNING',
    moeSection: 'MOE MODEL TUNING',
    gpuLabel: 'GPU Layers',
    gpuTooltip: 'How many model layers to offload to GPU VRAM (--gpu-layers). 0 — compute everything on the CPU; 1–98 — an exact layer count; 99–100 — automatic mode: llama.cpp chooses how many layers fit into free VRAM and leaves the rest on the CPU. If the model runs out of memory, reduce the value; if VRAM is sufficient, keep 99–100. Restart the server after changing.',
    moeCacheMibTooltip: 'Size of the VRAM cache (in MiB) for MoE experts kept in system RAM (configured by “CPU MoE Layers”). 0 disables the cache. Frequently used experts land in this cache and are computed on the GPU faster than loading them from RAM. Useful only when CPU MoE Layers are above 0. A larger cache improves hit rate but leaves less VRAM for the model and context; start with 512–2048 MiB.',
    moeCacheCpuShareTooltip: 'Share of cache misses (0–1) that the CPU computes from its RAM copy of an expert instead of uploading it to the GPU. 0 — all misses go to the GPU; 0.5 — half are computed on the CPU; 1 — every miss goes to the CPU (the cache stops refilling and may run slower). Usually 0 or 0.2–0.5 with fast RAM and PCIe; tune experimentally.',
    moeLabel: 'CPU MoE Layers',
    moeTooltip: 'For MoE models only (Mixtral, Qwen-MoE, gpt-oss and similar). Keeps the expert (MoE) weights of the first N layers in system RAM so the rest of the model fits into VRAM. 0 — the flag is not passed and all experts stay on the GPU; dense models are unaffected. Large values (for example 100) move every expert to the CPU and can severely slow prompt processing and the first reply. Choose the smallest N that makes the model fit in VRAM.',
    batchLabel: 'Prompt Batch Size',
    batchTooltip: 'Logical prompt batch size (--batch-size): how many input tokens the server processes per step. Defaults to 512 in Soul of Waifu; larger values speed up long-prompt processing (first token) but need more memory for compute buffers; smaller values are more economical. It has little effect on per-token generation. The microbatch size cannot exceed this value.',
    microBatchTooltip: 'Physical microbatch size (--ubatch-size): how many tokens are actually processed in one compute pass. Usually 512. Must not exceed the prompt batch size. Smaller — lower peak memory use but slower prompt processing; larger — faster but needs more memory. Change it when memory is tight or for fine-tuning.',
    threadsLabel: 'CPU Threads',
    threadsTooltip: 'Number of CPU threads for prompt processing and generation (--threads/--threads-batch). 0 — Auto: llama.cpp chooses the thread count itself. On CPU-only setups it is usually best to match the number of physical cores rather than logical threads. On GPU, threads still handle part of the work, especially with partial offload; too many threads can slow things down due to context switching.',
    customLabel: 'Custom Arguments',
    customTooltip: 'Extra command-line flags appended to the llama-server launch command (for example, --temp 0.8 --threads 8). If a flag duplicates an app-managed option, the app replaces its own argument with yours; --parallel/--kv-unified/-np/-kvu also disable automatic slot isolation. Invalid flags may prevent the server from starting; do not put secrets here. Restart the server after changing.',
    customPlaceholder: 'Enter additional command-line flags (separated by spaces or newlines)...',
    customPreviewLabel: 'Parsed Arguments',
    customNoArgs: 'No custom arguments'
  },
  optimizations: {
    cardTitle: 'Local Engine Optimizations',
    cardHint: 'Speed up the built-in llama.cpp engine in long chats and background tasks. Keep enabled for standard presets; if you use non-standard templates or launch options, you can disable them and compare.',
    contextOrderOptimization: 'Context order optimization',
    contextOrderOptimizationTooltip: 'Reorders prompt blocks for the local llama.cpp engine: permanent instructions, character profile, static lore and history stay at the front, while changing memory and dynamic lore data move closer to the current message. This lets llama.cpp reuse the KV cache and start later replies faster in long chats. Rules, state templates and additionalContext stay in the system section; results may vary with custom presets.',
    backgroundSlotIsolation: 'Background request isolation',
    backgroundSlotIsolationTooltip: 'Starts llama-server with two slots and a shared KV buffer (--parallel 2 --kv-unified) when the engine supports it. Main chat is pinned to slot 0 and keeps its cache, while memory and summarization run one at a time in slot 1. The slots share the model context. If the engine does not support the mode or custom arguments already contain --parallel/--kv-unified, isolation is disabled automatically. Restart the server after changing.',
    slotIsolationActive: 'Active: chat on slot 0, background on slot 1',
    slotIsolationRestartRequired: 'Server restart required to apply',
    slotIsolationWaiting: 'Waiting for server start',
    slotIsolationUnsupported: 'Unavailable in the installed llama.cpp version',
    slotIsolationCustomArgs: 'Disabled: custom arguments set --parallel/--kv-unified',
    slotIsolationUnconfirmed: 'Not yet confirmed by the server (/props)',
  },
  draftVision: {
    cardTitle: 'MTP Draft & Vision (mmproj)',
    cardHint: 'Draft model or MTP head for speculative decoding and a separate projector for image understanding. The app passes the required llama-server flags automatically (--model-draft, --spec-type, --spec-draft-n-max, --mmproj).',
    mtpSection: 'MTP DRAFT MODEL (SPECULATIVE DECODING)',
    mtpEnable: 'Enable MTP draft model',
    mtpEnableTip: 'Enables speculative decoding: a fast draft model (or MTP head) predicts several next tokens and the main model verifies them in one pass. Accepted tokens speed up generation, but the draft needs extra memory, and with a low acceptance rate generation can become slower. The mode is chosen automatically: a file with “MTP” in its name runs draft-mtp, a plain small model runs draft-simple. Restart the server after changing.',
    mtpFileLabel: 'Draft file',
    mtpFileTip: 'GGUF draft-model or MTP file from the models folder. If the filename contains MTP (for example, *-MTP.gguf), draft-mtp mode is used; otherwise classic draft-simple is used. The draft model must match the main model’s tokenizer and architecture and must not be the main model itself. Without a selected file speculative decoding does not start.',
    mtpFilePh: 'Select a draft file…',
    mtpSameAsMain: 'same as main',
    mtpNoFileHint: 'No draft-model file selected — speculative decoding will not be enabled. Choose a compatible file or turn the switch off.',
    mtpMaxLabel: 'Draft max',
    mtpMaxTip: 'How many tokens the draft model predicts per step (--spec-draft-n-max). More can be faster, but draft mistakes are more expensive to verify; reduce it when acceptance is low. The app default is 16 and llama.cpp’s default is 3; start with 3–8 and raise it only if speed improves.',
    mmprojSection: 'VISION PROJECTOR (MMPROJ)',
    mmprojEnable: 'Enable mmproj',
    mmprojEnableTip: 'Connects a multimodal projector (--mmproj) so the model can understand images. The projector is a separate GGUF file, usually *mmproj*.gguf; without it the model works with text only. Requires a compatible vision model and extra RAM/VRAM. Restart the server after changing.',
    mmprojFileLabel: 'mmproj file',
    mmprojFileTip: 'GGUF image-projector file compatible with the main model (usually *mmproj*.gguf). The list is built from files in the models folder. If left empty, the app tries to pick a matching projector automatically by filename; if it cannot, choose the file manually or disable mmproj for text-only use.',
    mmprojFilePh: 'Select an mmproj file…',
    mmprojAutoBadge: 'auto',
    mmprojNoFileHint: 'Could not automatically find a compatible mmproj. Select the projector file manually or disable mmproj for text-only use.',
    clearFile: 'Clear selected file'
  },
  prompting: {
    cardTitle: 'Prompting & Formatting',
    structureSection: 'PROMPT STRUCTURE & SYNTAX',
    chatTemplateLabel: 'Chat Template',
    chatTemplateTooltip: 'The chat template defines how system/user/assistant messages are turned into model text: system block, role separators and special tokens. “Auto” extracts the template from GGUF metadata and is usually the right choice. Manual formats (ChatML, Llama-3, Qwen, Mistral, etc.) are needed only for custom models or when the GGUF has no template; a mismatched template breaks roles, answer formatting and tool calls.',
    chatAuto: 'Auto (Extract from GGUF)',
    stopLabel: 'Stop Strings',
    stopTooltip: 'Stop sequences: when the model generates any of them, the reply ends immediately. Enter them comma-separated (up to 4 items); \\n is supported for a line break. Common examples: \\nUser:, </s>, <|eot_id|>, <|im_end|>. When empty, the model’s and template’s default stop tokens are used. Do not add ordinary words here or replies will be cut off.',
  },
  sampling: {
    cardTitle: 'Advanced Local LLM Sampling',
    enableLabel: 'Enable Advanced Sampling',
    enableTooltip: 'Enables the extended sampler chain for local llama.cpp (and Min-P for OpenRouter). While this switch is off, only the basic Temperature, Top-P and penalties are used and the other sampler settings are not sent. Start with Min-P 0.05 or a ready roleplay preset with Adaptive-P/Top-nσ; change one parameter at a time so you can see its effect.',
    resetLabel: 'Reset',
    resetTooltip: 'Reset advanced samplers to safe values: Min-P 0.05 enabled, all other extra filters (Top-K, repetition penalty, Adaptive-P, Top-nσ, dynamic temperature, XTC, DRY) disabled. The main Temperature, Top-P and frequency/presence penalties are kept.',
    resetDone: 'Advanced sampling settings reset',
    minPSection: 'DYNAMIC TRUNCATION (MIN-P)',
    adaptiveTip: 'Adaptive-P is a sampler that adapts the probability of chosen tokens toward a target using recent tokens. It helps when replies feel too predictable or, conversely, chaotic. It works best with light filters (such as Min-P) and is placed last in the chain; strict Top-K/Top-P may limit its effect.',
    adaptiveTargetLabel: 'Target probability',
    adaptiveTargetTip: 'Target probability for selected tokens (0–1). Start at 0.55. Raise it by 0.05 (0.6–0.7) for simpler, more predictable wording; lower it (0.4–0.5) for more variety and surprise. Extreme values combined with strict filters can make speech odd.',
    adaptiveDecayLabel: 'History decay',
    adaptiveDecayTip: 'Adaptive-P adaptation speed (0–0.99). 0.9 corresponds to roughly the last 10 tokens (1 / (1 − 0.9)). Lower values react faster to style changes, higher values are smoother and more stable; practical maximum is 0.99.',
    sigmaTip: 'Top-nσ removes tokens whose logit is far below the best token, using the standard deviation of the distribution. This reduces random noise in replies and depends less on temperature.',
    sigmaLabel: 'Cutoff (σ)',
    sigmaValueTip: 'Top-nσ threshold in standard deviations (0.1–10). Lower values (1.0–2.0) filter more strictly and keep only tokens close to the leader; higher values (2.5–3.5) allow a wider, more varied choice. Start at 2.5; if replies become repetitive together with Min-P, raise this threshold or relax Min-P.',
    minPLabel: 'Min-P',
    minPTooltip: 'Min-P keeps only tokens whose probability is at least min_p times the probability of the most likely token. 0 disables it; 0.05 means candidates need at least 5% of the leader’s chance; higher (0.1–0.2) is stricter and safer, lower (0.01–0.03) is more varied. Typically 0.02–0.1; combined with Top-nσ or a strict Top-P the choice may become too narrow.',
    tempSection: 'Dynamic Temperature',
    dynMinLabel: 'Dynamic Temp Min',
    dynMinTooltip: 'Dynamic temperature varies randomness depending on model confidence: at low entropy the temperature is closer to the minimum, at high entropy closer to the maximum. The minimum must be above 0 and the maximum above the minimum, otherwise the range is not applied. An active range replaces the regular Temperature from General settings. Try 0.75–1.25 first.',
    dynMaxLabel: 'Dynamic Temp Max',
    dynMaxTooltip: 'Upper bound for dynamic temperature (0–2). Must be greater than the minimum; a wider range makes randomness differ more between confident and uncertain steps. Very wide ranges (for example 0–2) can make behavior unstable; start with 1.25.',
    xtcSection: 'EXCLUSIVE TRUNCATION (XTC)',
    xtcProbLabel: 'XTC Probability',
    xtcProbTooltip: 'Chance that XTC fires at each step (0–1). XTC periodically removes the most “obvious” tokens so the model does not get stuck in formulaic phrases. 0 disables it; 0.3–0.5 adds noticeable variety; above 0.7 risks losing coherence. The XTC threshold must be 0.5 or lower, otherwise the filter does nothing.',
    xtcThreshLabel: 'XTC Threshold',
    xtcThreshTooltip: 'Probability threshold for XTC: tokens above it are considered “obvious” and may be excluded (all except the least likely of them). A lower threshold is more aggressive (0.05–0.1); higher is softer. In llama.cpp values above 0.5 disable XTC completely.',
    drySection: "DRY (DON'T REPEAT YOURSELF) SAMPLER",
    dryMultLabel: 'DRY Multiplier',
    dryMultTooltip: 'DRY (Don’t Repeat Yourself) penalizes repeated token sequences rather than single tokens. 0 is off; 0.7–1.0 is a gentle start; higher suppresses repeated whole phrases more strongly. Useful for long roleplay replies where the model keeps repeating the same wording; too high a value breaks natural repetition and names.',
    dryBaseLabel: 'DRY Base',
    dryBaseTooltip: 'DRY exponential base (1–3, default 1.75). Controls how quickly the penalty grows with the length of a repeated sequence: a higher base punishes long repeats more sharply, a lower base is softer. Leave unchanged unless needed.',
    dryLenLabel: 'DRY Allowed Length',
    dryLenTooltip: 'Allowed repetition length for DRY (1–10 tokens, default 2): sequences no longer than this value are not penalized. Higher values tolerate more repetition, lower values are more aggressive (1 starts penalizing almost from the first repeat).',
    penaltyStrength: 'Penalty strength',
    topKTip: 'Top-K keeps the K most likely tokens for selection. 0 disables the limit; lower K (20–40) is stricter and more predictable, higher K (64–100) is more varied. When the switch is off, the app does not send top_k and the server value is used. App default is 64.',
    repeatTip: 'Repetition penalty reduces the probability of tokens already seen in the last N tokens. 1.0 is no penalty; 1.05 is light repetition suppression; 1.1–1.2 is noticeable. Too high a penalty distorts names, word endings and grammar. Start with 1.05.',
    repeatWindowTip: 'How many recent tokens count for the repetition penalty. 256 is the app default; larger values remember older repeats, smaller values let familiar words reappear sooner. A very large window on long context can be slower and may fight natural repetition of names.',
    dryWindowTip: 'How many recent tokens DRY scans for repeated sequences (0–32768). 0 uses the entire available context (can be slow on very long chats); 2048–8192 is a practical compromise for long dialogues; smaller is faster but sees only recent repeats.',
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
