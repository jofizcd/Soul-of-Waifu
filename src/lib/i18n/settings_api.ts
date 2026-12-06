export interface SettingsApiTranslations {
  hero: {
    title: string;
    description: string;
    providerMetric: string;
    keysMetric: string;
  };
  provider: {
    title: string;
    methodLabel: string;
  };
  customNotice: {
    title: string;
    description: string;
    step1: string;
    step2: string;
    step3: string;
    hint: string;
  };
  config: {
    titleTemplate: string;
  };
  token: {
    label: string;
    tooltip: string;
    placeholderOptional: string;
    placeholderDefault: string;
    showKey: string;
    hideKey: string;
    showAria: string;
    hideAria: string;
  };
  baseUrl: {
    label: string;
    tooltip: string;
    placeholder: string;
  };
  onDevice: {
    title: string;
    localDesc: string;
    player2Desc: string;
  };
  model: {
    openai: string;
    mistral: string;
    claude: string;
    gemini: string;
    deepseek: string;
    grok: string;
    qwen: string;
    zai: string;
    openaiTooltip: string;
    mistralTooltip: string;
    claudeTooltip: string;
    geminiTooltip: string;
  };
  openrouter: {
    label: string;
    searchPlaceholder: string;
    emptyPlaceholder: string;
    chooseTooltip: string;
    chooseButton: string;
    activeModel: string;
  };
  presets: {
    toggle: string;
  };
  modelsFetch: {
    fetchButton: string;
    fetching: string;
    customToggle: string;
    listToggle: string;
    customPlaceholder: string;
    fetchedSuccess: string;
    fetchFailed: string;
    selectPlaceholder: string;
  };
  toast: {
    openrouterApplied: string;
    openrouterTitle: string;
    providerChanged: string;
  };
}
export const ruSettingsApi: SettingsApiTranslations = {
  hero: {
    title: 'API и провайдеры',
    description: 'Облачные ключи, кастомные эндпоинты и модели',
    providerMetric: 'Провайдер',
    keysMetric: 'Ключей'
  },
  provider: {
    title: 'Выбор провайдера диалога',
    methodLabel: 'Метод диалога'
  },
  customNotice: {
    title: 'Подключение других провайдеров (OpenAI-совместимый API)',
    description: 'Если нужного сервиса нет в списке (например Together AI, Perplexity, OpenPipe, vLLM, Ollama, LM Studio или сторонний прокси):',
    step1: 'Выберите метод диалога «Open AI» в селекторе выше.',
    step2: 'В поле «Базовый URL (Endpoint)» укажите адрес эндпоинта (например, https://api.together.xyz/v1 или http://localhost:11434/v1).',
    step3: 'Введите API-ключ в поле «API Ключ (Токен)» и укажите точный идентификатор модели.',
    hint: 'Метод «Open AI» полностью совместим с любыми сервисами, поддерживающими спецификацию OpenAI Chat Completions API.'
  },
  config: {
    titleTemplate: '{provider} НАСТРОЙКИ'
  },
  token: {
    label: 'API Ключ (Токен)',
    tooltip: 'Секретный API-ключ для авторизации запросов в {provider}. Сохраняется индивидуально.',
    placeholderOptional: 'Введите API ключ (Опционально)',
    placeholderDefault: 'Введите API ключ',
    showKey: 'Показать ключ',
    hideKey: 'Скрыть ключ',
    showAria: 'Показать токен',
    hideAria: 'Скрыть токен'
  },
  baseUrl: {
    label: 'Базовый URL (Endpoint)',
    tooltip: 'Пользовательский URL эндпоинта (например, для стороннего OpenAI-совместимого прокси, Together AI или локального Ollama/vLLM). Оставьте пустым для официального API провайдера.',
    placeholder: 'Пользовательский URL эндпоинта (Опционально)'
  },
  onDevice: {
    title: 'Локальный метод — ключи не нужны',
    localDesc: 'Local LLM работает через встроенный движок llama.cpp. Модель, устройство и эндпоинт настраиваются во вкладке «Локальная модель», API-ключ не требуется.',
    player2Desc: 'Player2 использует локальный шлюз Player2 с фиксированным ключом. Отдельные ключ, эндпоинт и модель здесь не настраиваются.'
  },
  model: {
    openai: 'Модель OpenAI',
    mistral: 'Модель Mistral',
    claude: 'Модель Claude',
    gemini: 'Модель Gemini',
    deepseek: 'Модель DeepSeek',
    grok: 'Модель Grok',
    qwen: 'Модель Qwen',
    zai: 'Модель Z.AI',
    openaiTooltip: 'Идентификатор модели OpenAI (например gpt-6-astra, gpt-6.1-sol, gpt-6-luna).',
    mistralTooltip: 'Идентификатор модели Mistral (например mistral-large-4, mistral-medium-latest, mistral-small-latest, ministral-14b-latest).',
    claudeTooltip: 'Идентификатор модели Anthropic Claude (например claude-fable-5-1, claude-opus-5-5, claude-sonnet-5-5, claude-haiku-5-5).',
    geminiTooltip: 'Идентификатор модели Google Gemini (например gemini-3.8-flash, gemini-3.1-pro-preview, gemini-3.7-flash).'
  },
  openrouter: {
    label: 'Модель',
    searchPlaceholder: 'Поиск моделей...',
    emptyPlaceholder: 'Модели не найдены',
    chooseTooltip: 'Применить модель, выбранную в выпадающем списке',
    chooseButton: 'Выбрать',
    activeModel: 'Текущая модель:'
  },
  presets: {
    toggle: 'Предустановленные модели всех провайдеров'
  },
  modelsFetch: {
    fetchButton: 'Загрузить по API',
    fetching: 'Загрузка...',
    customToggle: 'Ввести вручную',
    listToggle: 'Выбрать из списка',
    customPlaceholder: 'Введите название модели (например, custom-model-id)',
    fetchedSuccess: 'Получено моделей по API: {count}',
    fetchFailed: 'Не удалось связаться с API (офлайн/ошибка ключа). Используется каталог.',
    selectPlaceholder: 'Выберите модель из списка'
  },
  toast: {
    openrouterApplied: 'Модель OpenRouter установлена: {model}',
    openrouterTitle: 'OpenRouter',
    providerChanged: 'Активный провайдер: {provider}'
  }
};
export const enSettingsApi: SettingsApiTranslations = {
  hero: {
    title: 'API & Providers',
    description: 'Cloud keys, custom endpoints and models',
    providerMetric: 'Provider',
    keysMetric: 'Keys'
  },
  provider: {
    title: 'Conversation Provider',
    methodLabel: 'Conversation Method'
  },
  customNotice: {
    title: 'Connecting Other Providers (OpenAI-Compatible API)',
    description: 'If your provider is not in the list (e.g. Together AI, Perplexity, OpenPipe, vLLM, Ollama, LM Studio or custom proxy):',
    step1: 'Select "Open AI" as the conversation method above.',
    step2: 'In "Base URL (Endpoint)", enter your provider\'s endpoint URL (e.g. https://api.together.xyz/v1 or http://localhost:11434/v1).',
    step3: 'Enter your API key into "API Token" and specify the model identifier.',
    hint: 'The "Open AI" method is fully compatible with any service implementing the OpenAI Chat Completions API standard.'
  },
  config: {
    titleTemplate: '{provider} SETTINGS'
  },
  token: {
    label: 'API Token',
    tooltip: 'Secret API key for authorization in {provider}. Saved individually per provider.',
    placeholderOptional: 'Write API value (Optional)',
    placeholderDefault: 'Write API value',
    showKey: 'Show key',
    hideKey: 'Hide key',
    showAria: 'Show token',
    hideAria: 'Hide token'
  },
  baseUrl: {
    label: 'Base URL',
    tooltip: 'Custom endpoint URL (e.g. for a third-party OpenAI-compatible proxy, Together AI or local Ollama/vLLM). Leave empty for the provider official API.',
    placeholder: 'Custom Endpoint URL (Optional)'
  },
  onDevice: {
    title: 'On-device method — no keys needed',
    localDesc: 'Local LLM runs through the built-in llama.cpp engine. Model, device and endpoint are configured in the "Local Model" tab; no API key is required.',
    player2Desc: 'Player2 uses the local Player2 gateway with a fixed key. No separate key, endpoint or model needs to be configured here.'
  },
  model: {
    openai: 'OpenAI Model',
    mistral: 'Mistral Model',
    claude: 'Claude Model',
    gemini: 'Gemini Model',
    deepseek: 'DeepSeek Model',
    grok: 'Grok Model',
    qwen: 'Qwen Model',
    zai: 'Z.AI Model',
    openaiTooltip: 'OpenAI model identifier (e.g. gpt-6-astra, gpt-6.1-sol, gpt-6-luna).',
    mistralTooltip: 'Mistral model identifier (e.g. mistral-large-4, mistral-medium-latest, mistral-small-latest, ministral-14b-latest).',
    claudeTooltip: 'Anthropic Claude model identifier (e.g. claude-fable-5-1, claude-opus-5-5, claude-sonnet-5-5, claude-haiku-5-5).',
    geminiTooltip: 'Google Gemini model identifier (e.g. gemini-3.8-flash, gemini-3.1-pro-preview, gemini-3.7-flash).'
  },
  openrouter: {
    label: 'Model',
    searchPlaceholder: 'Search models...',
    emptyPlaceholder: 'No models found',
    chooseTooltip: 'Apply the model currently highlighted in the list',
    chooseButton: 'Choose',
    activeModel: 'Active model:'
  },
  presets: {
    toggle: 'All Provider Model Presets'
  },
  modelsFetch: {
    fetchButton: 'Fetch via API',
    fetching: 'Fetching...',
    customToggle: 'Custom Name',
    listToggle: 'Pick from List',
    customPlaceholder: 'Enter model identifier (e.g. custom-model-id)',
    fetchedSuccess: 'Fetched models via API: {count}',
    fetchFailed: 'Failed to connect to API (offline/key error). Using catalog.',
    selectPlaceholder: 'Select a model from the list'
  },
  toast: {
    openrouterApplied: 'OpenRouter model applied: {model}',
    openrouterTitle: 'OpenRouter',
    providerChanged: 'Active provider: {provider}'
  }
};
