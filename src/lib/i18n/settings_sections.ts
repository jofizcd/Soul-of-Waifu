



export interface SettingsSectionsTranslations {
  system: {
    translation: string;
    audio: string;
    tts: string;
    stt: string;
    hardware: string;
  };
  tools: {
    permissions: string;
    companionTitle: string;
    companionDesc: string;
    companionToggle: string;
    companionOn: string;
    companionOff: string;
  };
  modules: {
    ambient: string;
    cognitive: string;
  };
  support: {
    updates: string;
    rerun: string;
  };
}

export const ruSettingsSections: SettingsSectionsTranslations = {
  system: {
    translation:
      'Перевод сообщений через Google или текущую языковую модель.',
    audio:
      'Устройства ввода и вывода для звонков, озвучки и распознавания речи. Если подключили новую гарнитуру, обновите список.',
    tts:
      'Как озвучиваются ответы персонажа. Режим решает, что читать: всё сообщение, только реплики или только текст вне звёздочек.',
    stt:
      'Локальное распознавание речи для звонков и голосового ввода. Модели скачиваются отдельно и работают без интернета.',
    hardware:
      'По этим данным подбираются рекомендации для локальных моделей.',
  },
  tools: {
    permissions:
      'Главный выключатель инструментов и уровни доступа к ним. Пока он выключен, модель не может вызывать функции, даже если отдельные инструменты включены ниже.',
    companionTitle: 'Согласование действий компаньона',
    companionDesc:
      'Тот же переключатель, что и в панели Companion: спрашивать подтверждение перед действиями с инструментами. Без ответа в течение 27 секунд действие отклоняется.',
    companionToggle: 'Спрашивать подтверждение у компаньона',
    companionOn: 'ВКЛ: компаньон покажет карточку на 27 секунд; без ответа действие отклоняется.',
    companionOff:
      'ВЫКЛ: действия выполняются без вопроса. Пассивный просмотр экрана всё равно включается отдельно.',
  },
  modules: {
    ambient:
      'Фоновый звук сцены: дорожка, громкость и папка с собственными треками. Играет во время чата и в звонках, если включён.',
    cognitive:
      'Soul Memory: долговременная память персонажа, саммари и дневник. Здесь включается сам модуль и выбирается, как часто обновлять память.',
  },
  support: {
    updates:
      'Проверка новых версий и установка подписанных обновлений. Текущая версия и канал показаны рядом с кнопкой.',
    rerun:
      'Повторно открыть мастер первого запуска: язык, тема, провайдер и базовые параметры. Персонажи и чаты не затрагиваются.',
  },
};

export const enSettingsSections: SettingsSectionsTranslations = {
  system: {
    translation:
      'Message translation through Google or the current language model.',
    audio:
      'Input and output devices for calls, voice playback and speech recognition. Refresh the list after connecting a new headset.',
    tts:
      'How character replies are voiced. The mode decides what gets read: the whole message, dialogue lines only, or text outside asterisks.',
    stt:
      'Local speech recognition for calls and voice input. Models are downloaded separately and work without an internet connection.',
    hardware:
      'RAM and GPU detected at startup. These details drive the recommendations for local models.',
  },
  tools: {
    permissions:
      'Master switch for tool use and access levels. While it is off, the model cannot call any function, even if individual tools are enabled below.',
    companionTitle: 'Companion action approval',
    companionDesc:
      'The same switch as in the Companion panel: ask for confirmation before tool actions. If no answer arrives within 27 seconds, the action is denied.',
    companionToggle: 'Ask approval for companion actions',
    companionOn: 'ON: the companion shows a 27-second card; silence counts as deny.',
    companionOff:
      'OFF: actions run without asking. Passive screen viewing is still opt-in separately.',
  },
  modules: {
    ambient:
      'Scene background sound: track, volume and a folder with your own audio. Plays during chat and calls when enabled.',
    cognitive:
      'Soul Memory: long-term character memory, summaries and diary. Enable the module here and choose how often memory is refreshed.',
  },
  support: {
    updates:
      'Checks for new versions and installs signed updates. The current version and channel are shown next to the button.',
    rerun:
      'Open the first-run wizard again: language, theme, provider and basic options. Characters and chats are left untouched.',
  },
};
