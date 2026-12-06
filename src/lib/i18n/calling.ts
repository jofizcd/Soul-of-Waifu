export interface CallingTranslations {
  title: string;
  presetsTooltip: string;
  presetsLabel: string;
  presetsHint: string;
  presetsImages: string;
  presetsClear: string;
  restoreF11: string;
  maximizeF11: string;
  minimize: string;
  closeEscape: string;
  status: {
    stopped: string;
    listening: string;
    processing: string;
    speaking: string;
  };
  meterLabel: string;
  captionIdle: string;
  captionThinking: string;
  captionStart: string;
  bargeInInterrupted: string;
  placeholderStopped: string;
  placeholderListening: string;
  sendTurnTooltip: string;
  mic: {
    enable: string;
    disable: string;
  };
  call: {
    start: string;
    end: string;
  };
  speakers: {
    enable: string;
    disable: string;
  };
  transcript: {
    show: string;
    hide: string;
    title: string;
    close: string;
    empty: string;
    interrupted: string;
    latest: string;
  };
  emotion: string;
  modelMissing: string;
  defaultCharName: string;
  defaultPersonality: string;
  toasts: {
    selectChar: string;
    callTitle: string;
    speechUnavailable: string;
    micUnavailable: string;
  };
  runtime: {
    speechNotRecognized: string;
    interruptedTag: string;
    micUnsupported: string;
    micDenied: string;
    micUnavailable: string;
    providerUnavailable: string;
    noTtsVoice: string;
    ttsFailed: string;
  };
  stt: {
    failed: string;
    noModelTitle: string;
    noModel: string;
    noModelShort: string;
  };
  voice: {
    micBusy: string;
  };
  placeholderInput: string;
  hideUiTooltip: string;
  showUiTooltip: string;
  vnDialogue: {
    title: string;
    fadeModeFade: string;
    fadeModeSticky: string;
    fadeTimeoutLabel: string;
    sizeTitle: string;
    sizeNormal: string;
    sizeLarge: string;
    sizeXl: string;
  };
}
export const ruCalling: CallingTranslations = {
  title: 'Soul of Waifu System',
  presetsTooltip: 'Фон сцены',
  presetsLabel: 'Цвет фона',
  presetsHint: 'Фон сцены',
  presetsImages: 'Галерея фонов',
  presetsClear: 'Сбросить фон',
  restoreF11: 'Восстановить (F11)',
  maximizeF11: 'Развернуть (F11)',
  minimize: 'Свернуть',
  closeEscape: 'Закрыть (Escape)',
  status: {
    stopped: 'Готов',
    listening: 'Слушаю',
    processing: 'Думаю',
    speaking: 'Говорю',
  },
  meterLabel: 'Уровень голоса',
  captionIdle: 'Реплика персонажа появится здесь',
  captionThinking: 'Думает…',
  captionStart: 'Нажмите кнопку звонка, чтобы начать разговор',
  bargeInInterrupted: '⚡ Barge-In Прервано',
  placeholderStopped: 'Начните звонок…',
  placeholderListening: 'Напечатайте реплику…',
  sendTurnTooltip: 'Отправить реплику',
  mic: {
    enable: 'Включить микрофон',
    disable: 'Отключить микрофон',
  },
  call: {
    start: 'Начать разговор',
    end: 'Завершить звонок',
  },
  speakers: {
    enable: 'Включить динамики',
    disable: 'Отключить динамики',
  },
  transcript: {
    show: 'История разговора',
    hide: 'Скрыть историю',
    title: 'История разговора',
    close: 'Закрыть историю',
    empty: 'Реплик пока нет.',
    interrupted: 'прервано',
    latest: 'К последним',
  },
  emotion: 'Эмоция',
  modelMissing: 'Модель не найдена — показан аватар',
  defaultCharName: 'Персонаж',
  defaultPersonality: 'Интерактивный голосовой вызов в реальном времени с поддержкой прерывания речи.',
  toasts: {
    selectChar: 'Выберите персонажа для звонка',
    callTitle: 'Звонок',
    speechUnavailable: 'Распознавание речи недоступно — печатайте реплики ниже',
    micUnavailable: 'Микрофон недоступен',
  },
  runtime: {
    speechNotRecognized: 'Реплика не распознана — напишите её или говорите чётче',
    interruptedTag: '[прервано]',
    micUnsupported: 'Браузер не поддерживает доступ к микрофону',
    micDenied: 'Доступ к микрофону запрещён — разрешите его или печатайте реплики текстом',
    micUnavailable: 'Микрофон недоступен — можно печатать реплики текстом',
    providerUnavailable: 'Собеседник недоступен: проверьте провайдера',
    noTtsVoice: 'Нет озвучки для этого ответа — проверьте движок TTS',
    ttsFailed: 'Озвучка не удалась: {error}',
  },
  stt: {
    failed: 'Локальное распознавание не удалось: {err}',
    noModelTitle: 'Звонок',
    noModel:
      'Локальная модель распознавания не установлена. Скачайте её в Настройках → Распознавание речи или печатайте реплики текстом.',
    noModelShort:
      'Модель распознавания не установлена — скачайте её в Настройках → Распознавание речи. Пока можно печатать реплики текстом.',
  },
  voice: {
    micBusy: 'Микрофон занят компаньоном',
  },
  placeholderInput: 'Напишите сообщение персонажу…',
  hideUiTooltip: 'Скрыть интерфейс (H)',
  showUiTooltip: 'Показать интерфейс (H)',
  vnDialogue: {
    title: 'Режим диалога',
    fadeModeFade: 'Авто-исчезновение',
    fadeModeSticky: 'Постоянный текст',
    fadeTimeoutLabel: 'Время показа:',
    sizeTitle: 'Размер реплики',
    sizeNormal: 'Обычный',
    sizeLarge: 'Большой',
    sizeXl: 'Максимальный',
  },
};
export const enCalling: CallingTranslations = {
  title: 'Soul of Waifu System',
  presetsTooltip: 'Stage backdrop',
  presetsLabel: 'Solid color',
  presetsHint: 'Scene backdrop',
  presetsImages: 'Backdrop gallery',
  presetsClear: 'Reset backdrop',
  restoreF11: 'Restore (F11)',
  maximizeF11: 'Maximize (F11)',
  minimize: 'Minimize',
  closeEscape: 'Close (Escape)',
  status: {
    stopped: 'Ready',
    listening: 'Listening',
    processing: 'Thinking',
    speaking: 'Speaking',
  },
  meterLabel: 'Voice level',
  captionIdle: "The character's line will appear here",
  captionThinking: 'Thinking…',
  captionStart: 'Press the call button to begin',
  bargeInInterrupted: '⚡ Barge-In Interrupted',
  placeholderStopped: 'Start call…',
  placeholderListening: 'Type a message…',
  placeholderInput: 'Type a message…',
  hideUiTooltip: 'Hide interface (H)',
  showUiTooltip: 'Show interface (H)',
  vnDialogue: {
    title: 'Dialogue mode',
    fadeModeFade: 'Auto-fade',
    fadeModeSticky: 'Sticky text',
    fadeTimeoutLabel: 'Display time:',
    sizeTitle: 'Dialogue box size',
    sizeNormal: 'Standard',
    sizeLarge: 'Large',
    sizeXl: 'Maximum',
  },
  sendTurnTooltip: 'Send message',
  mic: {
    enable: 'Enable microphone',
    disable: 'Mute microphone',
  },
  call: {
    start: 'Start call',
    end: 'End call',
  },
  speakers: {
    enable: 'Enable speakers',
    disable: 'Mute speakers',
  },
  transcript: {
    show: 'Conversation history',
    hide: 'Hide history',
    title: 'Conversation history',
    close: 'Close history',
    empty: 'No lines yet.',
    interrupted: 'interrupted',
    latest: 'Latest',
  },
  emotion: 'Emotion',
  modelMissing: 'Model not found — showing the avatar',
  defaultCharName: 'Character',
  defaultPersonality: 'Real-time interactive voice call with barge-in speech interruption support.',
  toasts: {
    selectChar: 'Select a character to start a call',
    callTitle: 'Call',
    speechUnavailable: 'Speech recognition unavailable — type messages below',
    micUnavailable: 'Microphone unavailable',
  },
  runtime: {
    speechNotRecognized: 'Your turn was not recognised — type it, or speak more clearly',
    interruptedTag: '[interrupted]',
    micUnsupported: 'Browser does not support microphone access',
    micDenied: 'Microphone permission denied — allow it or type messages below',
    micUnavailable: 'Microphone unavailable — you can type messages below',
    providerUnavailable: 'Character unavailable: check your LLM provider',
    noTtsVoice: 'No voice was produced for that reply — check the TTS engine',
    ttsFailed: 'Voice synthesis failed: {error}',
  },
  stt: {
    failed: 'Local recognition failed: {err}',
    noModelTitle: 'Call',
    noModel:
      'No local recognition model is installed. Download one in Settings → Speech recognition, or type your messages.',
    noModelShort:
      'No recognition model installed — download one in Settings → Speech recognition. You can type in the meantime.',
  },
  voice: {
    micBusy: 'Microphone is busy with the companion',
  },
};
