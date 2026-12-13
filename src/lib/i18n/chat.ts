export interface ChatTranslations {
  inputPlaceholder: string;
  send: string;
  stop: string;
  innerThoughts: string;
  emptyTitle: string;
  emptySubtitle: string;
  tokens: string;
  streaming: string;
  thinking: string;
  retry: string;
  turnBusyTitle: string;
  turnBusyText: string;
  emptyEditTitle: string;
  emptyEditText: string;
  regenPartialFail: string;
  persistFailTitle: string;
  persistFailText: string;
  toolApprovalTitle: string;
  toolLoopPauseTitle: string;
  toolLoopPauseText: string;
  toolLoopPausedNote: string;
  toolLoopContinue: string;
  toolLoopStop: string;
  translate: string;
  showOriginal: string;
  translating: string;
  promptProcessing: string;
  compactingChat: string;
  startingLocalServer: string;
  autoSummaryFailTitle: string;
  autoSummaryFailText: string;
  autoSummaryStartTitle: string;
  autoSummaryStartText: string;
  autoSummaryDoneTitle: string;
  autoSummaryDoneText: string;
  soulMemoryStartTitle: string;
  soulMemoryStartText: string;
  soulMemoryDoneTitle: string;
  soulMemoryDoneText: string;
  soulMemoryNoChangeTitle: string;
  soulMemoryNoChangeText: string;
  soulMemoryFailTitle: string;
  soulMemoryFailText: string;
  soulMemoryBreakerTitle: string;
  soulMemoryBreakerText: string;
  providerErrors: {
    needsKey: string;
    http401: string;
    http429: string;
    http5xx: string;
    http400: string;
    contextOverflow: string;
    llama: string;
    idleTimeout: string;
    ttfbTimeout: string;
    ttfbTimeoutLocal: string;
    emptyResponse: string;
    imageUnreadable: string;
    localVision: string;
    providerVision: string;
    localUnavailable: string;
    engineNotInstalled: string;
    networkError: string;
    generic: string;
  };
  runtime: {
    userNameFallback: string;
    defaultChatName: string;
    noActiveCharacter: string;
    chatNotFound: string;
    cannotDeleteOnlyChat: string;
    importChatPrefix: string;
    selectCharacterFirst: string;
    translatorOff: string;
    translateFailed: string;
    noUserMessageRegen: string;
    regenConfirmTitle: string;
    regenConfirmText: string;
    regenConfirmAction: string;
    noUserMessageRetry: string;
    localServerNotRunning: string;
    emptyImpersonationDraft: string;
    impersonationTitle: string;
    summaryTitle: string;
    branchNameDefault: string;
  };
};
export const ruChat: ChatTranslations = {
  inputPlaceholder: 'Напишите реплику или действие (Enter для отправки)...',
  send: 'Отправить',
  stop: 'Остановить',
  innerThoughts: 'Внутренний монолог и размышления персонажа',
  emptyTitle: 'Диалог не начат',
  emptySubtitle: 'Выберите персонажа в Главном Меню или прошлый диалог из списка чатов',
  tokens: 'токенов',
  streaming: 'Генерация ответа...',
  thinking: 'Размышляю...',
  retry: 'Повторить',
  turnBusyTitle: 'Чат',
  turnBusyText: 'Дождитесь окончания генерации ответа — новый ход пока недоступен.',
  emptyEditTitle: 'Чат',
  emptyEditText: 'Сообщение не может быть пустым.',
  regenPartialFail: 'Часть последующих сообщений не удалилась из хранилища — история может рассинхронизироваться.',
  persistFailTitle: 'Чат',
  persistFailText: 'Не удалось сохранить изменение в хранилище. Экран показывает новое, диск — старое.',
  toolApprovalTitle: 'Разрешить запуск инструмента?',
  toolLoopPauseTitle: 'Долгая работа с инструментами',
  toolLoopPauseText: 'Модель уже сделала {n} платных запросов за этот ход и продолжает вызывать инструменты. Продолжить? Каждый следующий запрос тоже оплачивается.',
  toolLoopPausedNote: '[Остановлено пользователем после {n} запросов к модели за ход.]',
  toolLoopContinue: 'Продолжить',
  toolLoopStop: 'Остановить',
  translate: 'Перевести',
  showOriginal: 'Показать оригинал',
  translating: 'Перевод…',
  promptProcessing: '⏳ Обработка промпта…',
  compactingChat: '⏳ Сжимаю историю чата в саммари, чтобы она поместилась в контекст…',
  startingLocalServer: 'Запуск локального сервера llama.cpp...',
  autoSummaryFailTitle: 'Саммари',
  autoSummaryFailText: 'Автосуммаризация не сработала: {error} Ручная генерация — через «Саммари» → «Сгенерировать».',
  autoSummaryStartTitle: 'Саммари',
  autoSummaryStartText: 'Автосуммаризация: обновляю саммари чата…',
  autoSummaryDoneTitle: 'Саммари',
  autoSummaryDoneText: 'Саммари обновлено: покрыто сообщений: {count}.',
  soulMemoryStartTitle: 'Soul Memory',
  soulMemoryStartText: 'Soul Memory: записываю новые факты…',
  soulMemoryDoneTitle: 'Soul Memory',
  soulMemoryDoneText: 'Soul Memory обновлена: изменений: {count}.',
  soulMemoryNoChangeTitle: 'Soul Memory',
  soulMemoryNoChangeText: 'Soul Memory проверена: изменений нет.',
  soulMemoryFailTitle: 'Soul Memory',
  soulMemoryFailText: 'Обновление Soul Memory не сработало: {error}',
  soulMemoryBreakerTitle: 'Soul Memory на паузе',
  soulMemoryBreakerText: 'Автообновление остановлено после повторных ошибок. Нажмите «Рефлексия» в памяти вручную, чтобы продолжить.',
  providerErrors: {
    needsKey: 'Нет API-ключа для «{provider}». Добавьте ключ: Настройки → API и провайдеры.',
    http401: 'Провайдер «{provider}» отклонил запрос (401/403). Проверьте API-ключ и квоты, затем нажмите «Повторить».',
    http429: '«{provider}» вернул 429 — исчерпан лимит запросов (у Mistral на бесплатном тарифе он очень строгий: ~1 запрос/сек). Одна автопопытка уже сделана. Подождите минуту, уменьшите «Макс. токенов» и нажмите «Повторить». Частые 429 — повод проверить квоты в консоли провайдера.',
    http5xx: 'Ошибка сервера «{provider}» (HTTP {code}). Попробуйте позже кнопкой «Повторить».',
    http400: '«{provider}» отклонил запрос (400). Чаще всего это переполнение контекста или занятый слот. Уменьшите контекст/историю и нажмите «Повторить».{detail}',
    contextOverflow: 'Контекст модели переполнен: промпт не помещается в окно ({limit} ток.). Старые сообщения были убраны, но этого не хватило. Уменьшите «Контекст» или «maxTokens» в Настройках → LLM, либо сожмите чат через «Суммаризация» (инспектор контекста).{detail}',
    llama: 'Локальный сервер сообщил об ошибке генерации: {detail}. Если это нехватка памяти — уменьшите контекст или число слоёв на GPU.',
    idleTimeout: '«{provider}» перестал присылать токены (тишина 2 мин). Возможно, сервер упал или завис (нехватка RAM/VRAM?). Проверьте статус в Хабе моделей и нажмите «Повторить».',
    ttfbTimeout: '«{provider}» не ответил за 30 секунд. Нажмите «Повторить».',
    ttfbTimeoutLocal: 'Локальная модель не начала генерацию за 10 минут (даже без пинг-сигналов). Скорее всего сервер завис или модель не влезает в память. Проверьте статус в Хабе моделей и нажмите «Повторить».',
    emptyResponse: '«{provider}» вернул пустой ответ без токенов и без ошибки. Такое бывает при переполнении контекста локальной модели — уменьшите контекст/историю и нажмите «Повторить».',
    imageUnreadable: 'Не удалось прочитать сохранённое изображение. Прикрепите его заново.',
    localVision: 'llama.cpp не принял изображение. Выберите модель с поддержкой зрения и совместимый mmproj в настройках LLM, затем перезапустите модель.',
    providerVision: '{provider} не принял изображение. Проверьте поддержку изображений у выбранной модели и формат файла.',
    localUnavailable: 'Не удалось соединиться с llama.cpp (:48596). Запустите модель в Хабе моделей и нажмите «Повторить».',
    engineNotInstalled: 'Бэкенд llama.cpp «{provider}» не установлен. Откройте Настройки → LLM и нажмите «Обновить движок», либо выберите другой бэкенд.',
    networkError: 'Сетевая ошибка: не удалось соединиться с «{provider}». Проверьте интернет/VPN и ключ, затем нажмите «Повторить». ({msg})',
    generic: 'Ошибка провайдера «{provider}»: {msg}',
  },
  runtime: {
    userNameFallback: 'Вы',
    defaultChatName: 'Основной',
    noActiveCharacter: 'Нет активного персонажа',
    chatNotFound: 'Чат не найден',
    cannotDeleteOnlyChat: 'Нельзя удалить единственный чат',
    importChatPrefix: 'Импорт',
    selectCharacterFirst: 'Сначала создайте или выберите персонажа в хабе',
    translatorOff: 'Переводчик выключен. Выберите движок: Настройки → Перевод сообщений.',
    translateFailed: 'Не удалось перевести сообщение',
    noUserMessageRegen: 'Не найдена реплика пользователя для перегенерации',
    regenConfirmTitle: 'Перегенерировать ответ?',
    regenConfirmText: 'Все последующие сообщения ({count}) будут удалены. Продолжить?',
    regenConfirmAction: 'Перегенерировать',
    noUserMessageRetry: 'Не найдена реплика пользователя для повтора',
    localServerNotRunning: 'Локальный сервер не запущен. Загрузите GGUF модель в Хабе моделей.',
    emptyImpersonationDraft: 'Модель вернула пустой черновик',
    impersonationTitle: 'Имперсонация',
    summaryTitle: 'Саммаризация',
    branchNameDefault: 'Ветка от',
  },
};
export const enChat: ChatTranslations = {
  inputPlaceholder: 'Write a message or action (Press Enter to send)...',
  send: 'Send',
  stop: 'Stop',
  innerThoughts: 'Inner Thoughts & Reasoning',
  emptyTitle: 'No active dialogue',
  emptySubtitle: 'Select a character from the Main Menu or a previous conversation from the chat list',
  tokens: 'tokens',
  streaming: 'Generating response...',
  thinking: 'Thinking...',
  retry: 'Retry',
  turnBusyTitle: 'Chat',
  turnBusyText: 'Wait for the current answer to finish — a new turn is unavailable yet.',
  emptyEditTitle: 'Chat',
  emptyEditText: 'A message cannot be empty.',
  regenPartialFail: 'Some following messages survived the storage cleanup — history may be out of sync.',
  persistFailTitle: 'Chat',
  persistFailText: 'Could not persist the change to storage. The screen shows the new text, the disk still has the old.',
  toolApprovalTitle: 'Allow this tool to run?',
  toolLoopPauseTitle: 'Long tool run',
  toolLoopPauseText: 'The model has already made {n} paid requests this turn and keeps calling tools. Continue? Every further request is billed too.',
  toolLoopPausedNote: '[Stopped by the user after {n} model requests this turn.]',
  toolLoopContinue: 'Continue',
  toolLoopStop: 'Stop',
  translate: 'Translate',
  showOriginal: 'Show original',
  translating: 'Translating…',
  promptProcessing: '⏳ Processing prompt…',
  compactingChat: '⏳ Compacting the chat history into a summary so it fits the context…',
  startingLocalServer: 'Starting local llama.cpp server...',
  autoSummaryFailTitle: 'Summary',
  autoSummaryFailText: 'Auto-summarization failed: {error} Manual generation is available via "Summary" → "Generate".',
  autoSummaryStartTitle: 'Summary',
  autoSummaryStartText: 'Auto-summarization: updating the chat summary…',
  autoSummaryDoneTitle: 'Summary',
  autoSummaryDoneText: 'Summary updated: {count} messages covered.',
  soulMemoryStartTitle: 'Soul Memory',
  soulMemoryStartText: 'Soul Memory: recording new facts…',
  soulMemoryDoneTitle: 'Soul Memory',
  soulMemoryDoneText: 'Soul Memory updated: {count} changes.',
  soulMemoryNoChangeTitle: 'Soul Memory',
  soulMemoryNoChangeText: 'Soul Memory checked: no changes.',
  soulMemoryFailTitle: 'Soul Memory',
  soulMemoryFailText: 'Soul Memory update failed: {error}',
  soulMemoryBreakerTitle: 'Soul Memory paused',
  soulMemoryBreakerText: 'Auto-update stopped after repeated errors. Press “Reflect” in memory manually to resume.',
  providerErrors: {
    needsKey: 'No API key for "{provider}". Add one: Settings → API & Providers.',
    http401: 'Provider "{provider}" rejected the request (401/403). Check the API key and quotas, then press "Retry".',
    http429: '"{provider}" returned 429 — request limit exhausted (very strict on Mistral free tier: ~1 req/sec). One automatic retry already done. Wait a minute, lower "Max tokens" and press "Retry". Frequent 429s — check quotas in the provider console.',
    http5xx: '"{provider}" server error (HTTP {code}). Try again later with "Retry".',
    http400: '"{provider}" rejected the request (400). Usually context overflow or a busy slot. Reduce context/history and press "Retry".{detail}',
    contextOverflow: 'The model context window overflowed: the prompt did not fit into {limit} tokens. Old messages were dropped, but that was not enough. Lower "Context" or "maxTokens" in Settings → LLM, or compact the chat with "Summary" (context inspector).{detail}',
    llama: 'Local server reported a generation error: {detail}. If it is out of memory — reduce context or GPU layers.',
    idleTimeout: '"{provider}" stopped sending tokens (2 min silence). The server may have crashed or hung (RAM/VRAM shortage?). Check status in the Model Hub and press "Retry".',
    ttfbTimeout: '"{provider}" did not respond within 30 seconds. Press "Retry".',
    ttfbTimeoutLocal: 'The local model produced no tokens for 10 minutes (not even keep-alive pings). The server is likely stuck or the model does not fit in memory. Check status in the Model Hub and press "Retry".',
    emptyResponse: '"{provider}" returned an empty response with no tokens and no error. This happens on local context overflow — reduce context/history and press "Retry".',
    imageUnreadable: 'Could not read the saved image. Please attach it again.',
    localVision: 'llama.cpp rejected the image. Select a vision model and its matching mmproj in LLM settings, then restart the model.',
    providerVision: '{provider} rejected the image. Check that the selected model accepts images and supports this file format.',
    localUnavailable: 'Could not connect to llama.cpp (:48596). Start a model in the Model Hub and press "Retry".',
    engineNotInstalled: 'The llama.cpp backend "{provider}" is not installed. Open Settings → LLM Settings and press "Update engine", or select another backend.',
    networkError: 'Network error: could not reach "{provider}". Check internet/VPN and the key, then press "Retry". ({msg})',
    generic: 'Provider "{provider}" error: {msg}',
  },
  runtime: {
    userNameFallback: 'You',
    defaultChatName: 'Main',
    noActiveCharacter: 'No active character',
    chatNotFound: 'Chat not found',
    cannotDeleteOnlyChat: 'Cannot delete the only chat',
    importChatPrefix: 'Import',
    selectCharacterFirst: 'Create or select a character in the Hub first',
    translatorOff: 'Translator is off. Choose an engine: Settings → Message Translation.',
    translateFailed: 'Failed to translate the message',
    noUserMessageRegen: 'No user message found to regenerate',
    regenConfirmTitle: 'Regenerate the reply?',
    regenConfirmText: 'All following messages ({count}) will be deleted. Continue?',
    regenConfirmAction: 'Regenerate',
    noUserMessageRetry: 'No user message found to retry',
    localServerNotRunning: 'The local server is not running. Load a GGUF model in the Model Hub.',
    emptyImpersonationDraft: 'The model returned an empty draft',
    impersonationTitle: 'Impersonation',
    summaryTitle: 'Summary',
    branchNameDefault: 'Branch from',
  },
};