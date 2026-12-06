export interface ModalBenchmarkTranslations {
  title: string;
  subtitle: string;
  selectModelLabel: string;
  noLocalModels: string;
  selectModelPlaceholder: string;
  promptTokensLabel: string;
  contextSizeHint: string;
  genTokensLabel: string;
  replyLengthHint: string;
  paramsTitle: string;
  paramsHint: string;
  paramGpuLayers: string;
  paramMainGpu: string;
  paramTensorSplit: string;
  paramBackend: string;
  paramAuto: string;
  paramAll: string;
  statusIdle: string;
  statusRunning: string;
  statusDone: string;
  statusError: string;
  stoppingServer: string;
  runningLlamaBench: string;
  benchmarkFinished: string;
  benchmarkError: string;
  progressNotice: string;
  measuredResultLabel: string;
  lastResultLabel: string;
  noResultHint: string;
  promptProcessingTitle: string;
  promptProcessingDesc: string;
  tokenGenerationTitle: string;
  tokenGenerationDesc: string;
  tokensPerSec: string;
  backendLabel: string;
  layersLabel: string;
  startBenchmark: string;
  benchmarking: string;
  confirmStopTitle: string;
  confirmStopText: string;
  confirmStopConfirm: string;
  cancel: string;
  relaunchModel: string;
  relaunchHint: string;
  badges: {
    ultraFast: {
      text: string;
      desc: string;
    };
    comfortable: {
      text: string;
      desc: string;
    };
    moderate: {
      text: string;
      desc: string;
    };
    slow: {
      text: string;
      desc: string;
    };
  };
  toasts: {
    selectModelFirst: string;
    benchmarkSuccess: string;
    benchmarkError: string;
    relaunched: string;
    relaunchFailed: string;
  };
}
export const ruModalBenchmark: ModalBenchmarkTranslations = {
  title: 'Бенчмарк скорости',
  subtitle: 'Точный замер обработки промпта (PP) и генерации токенов (TG) движком llama.cpp',
  selectModelLabel: 'Тестируемая модель',
  noLocalModels: 'В папке нет скачанных моделей',
  selectModelPlaceholder: 'Выберите модель…',
  promptTokensLabel: 'Токены промпта (PP)',
  contextSizeHint: 'Объём контекста для теста',
  genTokensLabel: 'Токены генерации (TG)',
  replyLengthHint: 'Пробная длина ответа',
  paramsTitle: 'Параметры запуска',
  paramsHint: 'Замер использует ту же конфигурацию, что и сервер. Изменить её можно в Настройках → Настройки LLM.',
  paramGpuLayers: 'Слои на GPU',
  paramMainGpu: 'Основной GPU',
  paramTensorSplit: 'Распределение слоёв',
  paramBackend: 'Бэкенд',
  paramAuto: 'Авто',
  paramAll: 'Все',
  statusIdle: 'Готово к запуску',
  statusRunning: 'Выполняется',
  statusDone: 'Завершено',
  statusError: 'Ошибка',
  stoppingServer: 'Выгрузка модели и остановка сервера llama.cpp…',
  runningLlamaBench: 'Запуск llama-bench: прогрев и измерение…',
  benchmarkFinished: 'Замер успешно завершён',
  benchmarkError: 'Ошибка при выполнении замера',
  progressNotice: 'Замер обычно занимает от 20 до 60 секунд. Дождитесь завершения, не закрывая приложение.',
  measuredResultLabel: 'Текущий результат',
  lastResultLabel: 'Последний сохранённый замер',
  noResultHint: 'Замеров пока не было. Выберите модель и запустите тест.',
  promptProcessingTitle: 'Обработка промпта (PP)',
  promptProcessingDesc: 'Скорость чтения контекста и истории диалога до первого токена.',
  tokenGenerationTitle: 'Генерация токенов (TG)',
  tokenGenerationDesc: 'Скорость вывода реплик персонажа.',
  tokensPerSec: 'т/с',
  backendLabel: 'Бэкенд',
  layersLabel: 'Слои GPU',
  startBenchmark: 'Начать замер',
  benchmarking: 'Идёт замер…',
  confirmStopTitle: 'Остановить модель для замера?',
  confirmStopText: 'Модель «{name}» сейчас загружена в VRAM. Для точного замера её нужно выгрузить, а сервер — остановить. Продолжить?',
  confirmStopConfirm: 'Остановить и замерить',
  cancel: 'Отмена',
  relaunchModel: 'Вернуть модель в VRAM',
  relaunchHint: 'После замера сервер выключен. Запустите модель снова, чтобы продолжить общение.',
  badges: {
    ultraFast: {
      text: 'Молниеносная скорость (35+ т/с)',
      desc: 'Ответы персонажа генерируются мгновенно, значительно опережая чтение.',
    },
    comfortable: {
      text: 'Комфортная скорость (18–35 т/с)',
      desc: 'Оптимальная скорость для живого интерактивного общения и ролевого отыгрыша.',
    },
    moderate: {
      text: 'Умеренная скорость (9–18 т/с)',
      desc: 'Приемлемо для небольших реплик, но развёрнутые ответы потребуют ожидания.',
    },
    slow: {
      text: 'Медленная генерация (<9 т/с)',
      desc: 'Рекомендуется выбрать меньшую квантовку (Q4_K_M) или увеличить число слоёв на GPU.',
    },
  },
  toasts: {
    selectModelFirst: 'Выберите модель для тестирования',
    benchmarkSuccess: 'Замер успешно завершён!',
    benchmarkError: 'Ошибка замера: {error}',
    relaunched: 'Модель «{name}» снова запущена в VRAM',
    relaunchFailed: 'Не удалось запустить модель: {error}',
  },
};
export const enModalBenchmark: ModalBenchmarkTranslations = {
  title: 'Speed Benchmark',
  subtitle: 'Precise measurement of Prompt Processing (PP) and Token Generation (TG) with llama.cpp',
  selectModelLabel: 'Model to Benchmark',
  noLocalModels: 'No local models found',
  selectModelPlaceholder: 'Select a model…',
  promptTokensLabel: 'Prompt tokens (PP)',
  contextSizeHint: 'Context size for the test',
  genTokensLabel: 'Generation tokens (TG)',
  replyLengthHint: 'Sample reply length',
  paramsTitle: 'Launch parameters',
  paramsHint: 'The test uses the same configuration as the server. Change it in Settings → LLM Settings.',
  paramGpuLayers: 'GPU layers',
  paramMainGpu: 'Main GPU',
  paramTensorSplit: 'Tensor split',
  paramBackend: 'Backend',
  paramAuto: 'Auto',
  paramAll: 'All',
  statusIdle: 'Ready to run',
  statusRunning: 'Running',
  statusDone: 'Finished',
  statusError: 'Error',
  stoppingServer: 'Unloading the model and stopping the llama.cpp server…',
  runningLlamaBench: 'Running llama-bench: warm-up and measurement…',
  benchmarkFinished: 'Benchmark finished successfully',
  benchmarkError: 'Benchmark failed',
  progressNotice: 'The test usually takes 20–60 seconds. Let it finish without closing the app.',
  measuredResultLabel: 'Current result',
  lastResultLabel: 'Last saved benchmark',
  noResultHint: 'No benchmarks yet. Pick a model and run the test.',
  promptProcessingTitle: 'Prompt Processing (PP)',
  promptProcessingDesc: 'Speed of reading context and chat history before the first token.',
  tokenGenerationTitle: 'Token Generation (TG)',
  tokenGenerationDesc: 'Speed of producing character replies.',
  tokensPerSec: 't/s',
  backendLabel: 'Backend',
  layersLabel: 'GPU layers',
  startBenchmark: 'Start benchmark',
  benchmarking: 'Running…',
  confirmStopTitle: 'Stop the model to benchmark?',
  confirmStopText: 'The model “{name}” is currently loaded in VRAM. An accurate test requires unloading it and stopping the server. Continue?',
  confirmStopConfirm: 'Stop and benchmark',
  cancel: 'Cancel',
  relaunchModel: 'Reload model into VRAM',
  relaunchHint: 'The server is off after the test. Reload the model to keep chatting.',
  badges: {
    ultraFast: {
      text: 'Ultra-fast (35+ t/s)',
      desc: 'Instant generation, far exceeding human reading speed.',
    },
    comfortable: {
      text: 'Comfortable speed (18–35 t/s)',
      desc: 'Optimal speed for natural conversational roleplay.',
    },
    moderate: {
      text: 'Moderate speed (9–18 t/s)',
      desc: 'Acceptable for short turns, but long prose may feel slow.',
    },
    slow: {
      text: 'Slow generation (<9 t/s)',
      desc: 'Consider a lighter quantization (Q4_K_M) or offloading more GPU layers.',
    },
  },
  toasts: {
    selectModelFirst: 'Select a model to test',
    benchmarkSuccess: 'Benchmark completed!',
    benchmarkError: 'Failed: {error}',
    relaunched: 'Model “{name}” is running in VRAM again',
    relaunchFailed: 'Failed to launch model: {error}',
  },
};
