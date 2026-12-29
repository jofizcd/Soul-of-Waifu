export interface ModalVoiceTranslations {
  sidebarTitle: string;
  modelsTabLabel: string;
  characterLabel: string;
  characterDefault: string;
  noVoiceHeader: string;
  configHeaderSuffix: string;
  closeAria: string;
  cancel: string;
  saveSelection: string;
  volumeLabel: string;
  previewPlay: string;
  previewStop: string;
  previewTitle: string;
  previewSample: string;
  engines: {
    nothing: {
      label: string;
      title: string;
      notice1: string;
      notice2: string;
    };
    edge: {
      label: string;
      languageLabel: string;
      speakerLabel: string;
      languages: {
        russian: string;
        english: string;
        japanese: string;
      };
      voices: {
        svetlana: string;
        dmitry: string;
      };
    };
    supertonic: {
      label: string;
      languageLabel: string;
      languages: {
        en: string;
        ar: string;
        bg: string;
        cs: string;
        da: string;
        de: string;
        el: string;
        es: string;
        et: string;
        fi: string;
        fr: string;
        hi: string;
        hr: string;
        hu: string;
        id: string;
        it: string;
        ja: string;
        ko: string;
        lt: string;
        lv: string;
        nl: string;
        pl: string;
        pt: string;
        ro: string;
        ru: string;
        sk: string;
        sl: string;
        sv: string;
        tr: string;
        uk: string;
        vi: string;
      };
      speakerLabel: string;
      speedLabel: string;
      weightsHint: string;
      consentNote: string;
    };
    kokoro: {
      version: string;
      original: string;
      russian: string;
      sveta: string;
      masha: string;
      dima: string;
      fpNote: string;
      ruNote: string;
      ruSample: string;
      enSample: string;
      label: string;
      speakerLabel: string;
      weightsHint: string;
      englishNote: string;
    };
    piper: {
      label: string;
      speakerLabel: string;
      groups: {
        russian: string;
        english: string;
      };
      speakers: {
        denis: string;
        dmitri: string;
        irina: string;
        ruslan: string;
        lessac: string;
        amy: string;
        ryan: string;
        kristin: string;
        bryce: string;
        hfc_female: string;
        glados: string;
      };
      weightsHint: string;
      espeakNotice: string;
      espeakDownload: string;
      espeakGplNote: string;
    };
    custom: {
      label: string;
      baseUrlLabel: string;
      useDefault: string;
      makeDefault: string;
      replaceDefault: string;
      removeDefault: string;
      sharedHint: string;
      keyHint: string;
      invalidShared: string;
      baseUrlPlaceholder: string;
      apiKeyLabel: string;
      modelLabel: string;
      modelPlaceholder: string;
      voiceLabel: string;
      voicePlaceholder: string;
      formatLabel: string;
      speedLabel: string;
      instructionsLabel: string;
      instructionsPlaceholder: string;
      hint: string;
    };
    alltalk: {
      label: string;
      serverUrlLabel: string;
      voiceLabel: string;
      voicePlaceholder: string;
      langLabel: string;
      languages: {
        english: string;
        russian: string;
      };
      hint: string;
    };
  };
  models: {
    title: string;
    subtitle: string;
    sttDivider: string;
    sttHeading: string;
    sttSubtitle: string;
    download: string;
    downloading: string;
    extracting: string;
    delete: string;
    select: string;
    active: string;
    ready: string;
    missing: string;
    licenseLabel: string;
    sizeLabel: string;
    langLabel: string;
  };
  toasts: {
    voiceSaved: string;
    ttsSettingsTitle: string;
    downloadDone: string;
    downloadFail: string;
    deleted: string;
    textTruncated: string;
  };
}
export const ruModalVoice: ModalVoiceTranslations = {
  sidebarTitle: 'ДВИЖКИ СИНТЕЗА РЕЧИ',
  modelsTabLabel: 'Модели',
  characterLabel: 'Персонаж',
  characterDefault: 'Персонаж',
  noVoiceHeader: 'Режим без озвучки',
  configHeaderSuffix: 'Configuration',
  closeAria: 'Закрыть',
  cancel: 'Отмена',
  saveSelection: 'Сохранить выбор',
  volumeLabel: 'Громкость озвучки',
  previewPlay: 'Тест',
  previewStop: 'Стоп',
  previewTitle: 'Прослушать голос',
  previewSample: 'Привет! Это пример звучания моего голоса.',
  engines: {
    nothing: {
      label: 'Без озвучки (None)',
      title: 'Уведомление о первом запуске TTS движков',
      notice1: 'Обратите внимание: перед первым запуском Supertonic, Kokoro или Piper программа предложит скачать необходимые нейросетевые веса во вкладке «Модели». После загрузки генерация голоса работает полностью автономно в оффлайн-режиме.',
      notice2: 'В режиме «Без озвучки» персонаж отвечает только текстом, не расходуя ресурсы процессора и видеокарты.',
    },
    edge: {
      label: 'Edge-TTS',
      languageLabel: 'ЯЗЫК ГОЛОСА',
      speakerLabel: 'СПИКЕР EDGE TTS',
      languages: {
        russian: 'Русский (Russian)',
        english: 'English (Английский)',
        japanese: '日本語 (Японский)',
      },
      voices: {
        svetlana: 'Светлана (Женский, естественный)',
        dmitry: 'Дмитрий (Мужской, четкий)',
      },
    },
    supertonic: {
      label: 'Supertonic (локально)',
      languageLabel: 'ЯЗЫК',
      languages: {
        en: 'English (Английский)',
        ar: 'العربية (Арабский)',
        bg: 'Български (Болгарский)',
        cs: 'Čeština (Чешский)',
        da: 'Dansk (Датский)',
        de: 'Deutsch (Немецкий)',
        el: 'Ελληνικά (Греческий)',
        es: 'Español (Испанский)',
        et: 'Eesti (Эстонский)',
        fi: 'Suomi (Финский)',
        fr: 'Français (Французский)',
        hi: 'हिन्दी (Хинди)',
        hr: 'Hrvatski (Хорватский)',
        hu: 'Magyar (Венгерский)',
        id: 'Bahasa Indonesia (Индонезийский)',
        it: 'Italiano (Итальянский)',
        ja: '日本語 (Японский)',
        ko: '한국어 (Корейский)',
        lt: 'Lietuvių (Литовский)',
        lv: 'Latviešu (Латышский)',
        nl: 'Nederlands (Нидерландский)',
        pl: 'Polski (Польский)',
        pt: 'Português (Португальский)',
        ro: 'Română (Румынский)',
        ru: 'Русский',
        sk: 'Slovenčina (Словацкий)',
        sl: 'Slovenščina (Словенский)',
        sv: 'Svenska (Шведский)',
        tr: 'Türkçe (Турецкий)',
        uk: 'Українська (Украинский)',
        vi: 'Tiếng Việt (Вьетнамский)',
      },
      speakerLabel: 'ГОЛОС (0–9)',
      speedLabel: 'СКОРОСТЬ',
      weightsHint: 'Нужен пакет supertonic-3 из вкладки «Модели». После загрузки вы можете пользоваться моделью полностью оффлайн.',
      consentNote: 'Не используйте синтез речи для обмана и клонирования чужих голосов без согласия владельцев.',
    },
    kokoro: {
      version: 'Версия Kokoro',
      original: 'Оригинальная · EN / ZH',
      russian: 'Русская · RU',
      sveta: 'Света',
      masha: 'Маша',
      dima: 'Дима',
      fpNote: 'Дополнение к Kokoro RU. Ускоряет русские голоса, особенно на NVIDIA. Сначала установите основной пакет, для видеокарты выберите CUDA в настройках озвучки.',
      ruNote: 'Света и Маша используют общую модель, Дима — отдельную. Обе входят в пакет. Для произношения используется eSpeak NG. В Windows программа распакует его рядом с моделью. В Linux и macOS установите espeak-ng перед загрузкой.',
      ruSample: 'Привет! Это пример звучания моего голоса.',
      enSample: 'Hello! This is a preview of my voice.',
      label: 'Kokoro (локально)',
      speakerLabel: 'Голос',
      weightsHint: 'Нужен пакет kokoro-en из вкладки «Модели». После загрузки вы можете пользоваться моделью полностью оффлайн.',
      englishNote: 'Kokoro multi-lang знает только английский и китайский.',
    },
    piper: {
      label: 'Piper (локально)',
      speakerLabel: 'ГОЛОС PIPER',
      groups: {
        russian: 'Русские',
        english: 'English (US)',
      },
      speakers: {
        denis: 'Денис (мужской)',
        dmitri: 'Дмитрий (мужской)',
        irina: 'Ирина (женский)',
        ruslan: 'Руслан (мужской)',
        lessac: 'Lessac (дикторский, мужской)',
        amy: 'Amy (ясный, женский)',
        ryan: 'Ryan (мужской)',
        kristin: 'Kristin (женский)',
        bryce: 'Bryce (мужской)',
        hfc_female: 'HFC Female (женский)',
        glados: 'GLaDOS (робот, фан)',
      },
      weightsHint: 'Каждый голос - это отдельная модель, которую вы можете скачать через вкладку "Модели".',
      espeakNotice: 'Для фонемизации нужен espeak-ng: установите его отдельно при необходимости.',
      espeakDownload: 'Скачать espeak-ng-data (~65 МБ, один раз)',
      espeakGplNote: 'Данные espeak-ng необходимо загружать отдельно.',
    },
    custom: {
      label: 'Свой API (Custom)',
      baseUrlLabel: 'BASE URL',
      useDefault: 'Использовать общий адрес',
      makeDefault: 'Сделать общим',
      replaceDefault: 'Заменить общий адрес',
      removeDefault: 'Убрать общий адрес',
      sharedHint: 'Общий адрес действует на этом устройстве для всех персонажей без своего URL. Голос и модель остаются индивидуальными.',
      keyHint: 'При вводе API-ключа адрес закрепляется за персонажем. Чтобы перейти на общий адрес, очистите ключ.',
      invalidShared: 'Не удалось сохранить адрес. Укажите HTTP(S) URL без логина, пароля, параметров и фрагмента.',
      baseUrlPlaceholder: 'https://api.openai.com/v1',
      apiKeyLabel: 'API-КЛЮЧ (ЕСЛИ НУЖЕН)',
      modelLabel: 'МОДЕЛЬ',
      modelPlaceholder: 'tts-1',
      voiceLabel: 'ГОЛОС',
      voicePlaceholder: 'alloy',
      formatLabel: 'ФОРМАТ ОТВЕТА',
      speedLabel: 'СКОРОСТЬ',
      instructionsLabel: 'ИНСТРУКЦИИ СТИЛЯ (ОПЦИОНАЛЬНО)',
      instructionsPlaceholder: 'Speak cheerfully…',
      hint: 'Любой OpenAI-совместимый TTS: POST {base}/audio/speech {model, voice, input, response_format, speed}. Можно вставить корень API (…/v1) или полный путь (…/v1/audio/speech). Подходят OpenAI, self-hosted серверы.',
    },
    alltalk: {
      label: 'AllTalk-сервер',
      serverUrlLabel: 'АДРЕС СЕРВЕРА',
      voiceLabel: 'ГОЛОС',
      voicePlaceholder: 'female_01.wav',
      langLabel: 'ЯЗЫК СИНТЕЗА',
      languages: {
        english: 'English (en)',
        russian: 'Русский (ru)',
      },
      hint: 'Подключение к внешнему AllTalk-серверу в вашей сети (обычно http://127.0.0.1:7851). Сам AllTalk не входит в сборку: поднимите его отдельно.',
    },
  },
  models: {
    title: 'Локальные модели TTS',
    sttDivider: 'Распознавание речи',
    sttHeading: 'Локальные модели распознавания',
    sttSubtitle:
      'Модели для распознавания вашей речи в звонке. Нужна только одна — они не связаны с голосом персонажа и не зависят от него.',
    subtitle: 'Скачиваются один раз, дальше синтез работает в оффлайне. Веса лежат в app/models/tts/.',
    download: 'Скачать',
    downloading: 'Загрузка…',
    extracting: 'Распаковка…',
    delete: 'Удалить',
    select: 'Выбрать',
    active: 'Активна',
    ready: 'Готова',
    missing: 'Не скачана',
    licenseLabel: 'Лицензия',
    sizeLabel: 'Размер',
    langLabel: 'Язык',
  },
  toasts: {
    voiceSaved: 'Настройки голоса для «{name}» успешно сохранены!',
    ttsSettingsTitle: 'Настройки TTS',
    downloadDone: 'Модель «{name}» загружена',
    downloadFail: 'Не удалось скачать модель: {error}',
    deleted: 'Модель «{name}» удалена',
    textTruncated: 'Текст длинный — озвучиваю первые {chars} символов.',
  },
};
export const enModalVoice: ModalVoiceTranslations = {
  sidebarTitle: 'TEXT TO SPEECH ENGINES',
  modelsTabLabel: 'Models (download)',
  characterLabel: 'Character',
  characterDefault: 'Character',
  noVoiceHeader: 'No Voice',
  configHeaderSuffix: 'Configuration',
  closeAria: 'Close',
  cancel: 'Cancel',
  saveSelection: 'Save Selection',
  volumeLabel: 'Voice volume',
  previewPlay: 'Test',
  previewStop: 'Stop',
  previewTitle: 'Preview voice',
  previewSample: 'Hello! This is a preview of my voice.',
  engines: {
    nothing: {
      label: 'None',
      title: 'First Run Notice for TTS Engines',
      notice1: 'Note: before the first launch of Supertonic, Kokoro or Piper, download the weights in the "Models" tab. After that voice generation works fully offline.',
      notice2: 'In "None" mode, the character replies with text only, without consuming compute or GPU resources.',
    },
    edge: {
      label: 'Edge-TTS',
      languageLabel: 'LANGUAGE',
      speakerLabel: 'SPEAKER VOICE',
      languages: {
        russian: 'Russian',
        english: 'English',
        japanese: 'Japanese',
      },
      voices: {
        svetlana: 'Svetlana (Female, natural)',
        dmitry: 'Dmitry (Male, clear)',
      },
    },
    supertonic: {
      label: 'Supertonic (local)',
      languageLabel: 'LANGUAGE',
      languages: {
        en: 'English',
        ar: 'العربية (Arabic)',
        bg: 'Български (Bulgarian)',
        cs: 'Čeština (Czech)',
        da: 'Dansk (Danish)',
        de: 'Deutsch (German)',
        el: 'Ελληνικά (Greek)',
        es: 'Español (Spanish)',
        et: 'Eesti (Estonian)',
        fi: 'Suomi (Finnish)',
        fr: 'Français (French)',
        hi: 'हिन्दी (Hindi)',
        hr: 'Hrvatski (Croatian)',
        hu: 'Magyar (Hungarian)',
        id: 'Bahasa Indonesia (Indonesian)',
        it: 'Italiano (Italian)',
        ja: '日本語 (Japanese)',
        ko: '한국어 (Korean)',
        lt: 'Lietuvių (Lithuanian)',
        lv: 'Latviešu (Latvian)',
        nl: 'Nederlands (Dutch)',
        pl: 'Polski (Polish)',
        pt: 'Português (Portuguese)',
        ro: 'Română (Romanian)',
        ru: 'Русский (Russian)',
        sk: 'Slovenčina (Slovak)',
        sl: 'Slovenščina (Slovenian)',
        sv: 'Svenska (Swedish)',
        tr: 'Türkçe (Turkish)',
        uk: 'Українська (Ukrainian)',
        vi: 'Tiếng Việt (Vietnamese)',
      },
      speakerLabel: 'VOICE (0–9)',
      speedLabel: 'SPEED',
      weightsHint: 'Needs the supertonic-3 pack from the "Models" tab. Fully offline afterwards.',
      consentNote: 'Do not use synthesis for deception or cloning voices without consent.',
    },
    kokoro: {
      version: 'Kokoro version',
      original: 'Original · EN / ZH',
      russian: 'Russian · RU',
      sveta: 'Sveta',
      masha: 'Masha',
      dima: 'Dima',
      fpNote: 'Optional faster weights for Kokoro RU, especially on NVIDIA. Install the base pack first and select CUDA in speech settings for GPU playback.',
      ruNote: 'Sveta and Masha share a model. Dima uses a separate one. Both are included. On Windows eSpeak NG is extracted beside the models. On Linux and macOS install espeak-ng before downloading.',
      ruSample: 'Привет! Это пример звучания моего голоса.',
      enSample: 'Hello! This is a preview of my voice.',
      label: 'Kokoro (local)',
      speakerLabel: 'Voice',
      weightsHint: 'Needs the kokoro-en pack from the "Models" tab. Fully offline afterwards.',
      englishNote: 'Kokoro multi-lang knows only English and Chinese.',
    },
    piper: {
      label: 'Piper (local)',
      speakerLabel: 'PIPER VOICE',
      groups: {
        russian: 'Russian',
        english: 'English (US)',
      },
      speakers: {
        denis: 'Denis (male)',
        dmitri: 'Dmitri (male)',
        irina: 'Irina (female)',
        ruslan: 'Ruslan (male)',
        lessac: 'Lessac (narrator, male)',
        amy: 'Amy (clear, female)',
        ryan: 'Ryan (male)',
        kristin: 'Kristin (female)',
        bryce: 'Bryce (male)',
        hfc_female: 'HFC Female (female)',
        glados: 'GLaDOS (robot, fun)',
      },
      weightsHint: 'Needs a voice pack from the "Models" tab. Piper voices are light and fast; Fully offline afterwards.',
      espeakNotice: 'Phonemization needs espeak-ng: install it separately.',
      espeakDownload: 'Download espeak-ng-data (~65 MB, once)',
      espeakGplNote: 'The espeak-ng data must be downloaded separately.',
    },
    custom: {
      label: 'Custom API',
      baseUrlLabel: 'BASE URL',
      useDefault: 'Use shared URL',
      makeDefault: 'Set as default',
      replaceDefault: 'Replace shared URL',
      removeDefault: 'Remove default',
      sharedHint: 'All characters without their own URL use this address on this device. Voices and models stay individual.',
      keyHint: 'Adding an API key pins the URL to this character. Clear the key to use the shared URL.',
      invalidShared: 'Could not save this URL. Use an HTTP(S) URL without credentials, query or fragment.',
      baseUrlPlaceholder: 'https://api.openai.com/v1',
      apiKeyLabel: 'API KEY (IF NEEDED)',
      modelLabel: 'MODEL',
      modelPlaceholder: 'tts-1',
      voiceLabel: 'VOICE',
      voicePlaceholder: 'alloy',
      formatLabel: 'RESPONSE FORMAT',
      speedLabel: 'SPEED',
      instructionsLabel: 'STYLE INSTRUCTIONS (OPTIONAL)',
      instructionsPlaceholder: 'Speak cheerfully…',
      hint: 'Any OpenAI-compatible TTS: POST {base}/audio/speech {model, voice, input, response_format, speed}. Paste the API root (…/v1) or the full path (…/v1/audio/speech). Works with OpenAI, self-hosted servers.',
    },
    alltalk: {
      label: 'AllTalk Server',
      serverUrlLabel: 'SERVER ADDRESS',
      voiceLabel: 'VOICE',
      voicePlaceholder: 'female_01.wav',
      langLabel: 'SYNTHESIS LANGUAGE',
      languages: {
        english: 'English (en)',
        russian: 'Русский (ru)',
      },
      hint: 'Connects to an external AllTalk server on your network (usually http://127.0.0.1:7851). AllTalk itself is not bundled: run it separately.',
    },
  },
  models: {
    title: 'Local TTS models',
    sttDivider: 'Speech recognition',
    sttHeading: 'Local recognition models',
    sttSubtitle:
      'Models used to understand your voice during a call. Only one is needed — they are independent of the character voice.',
    subtitle: 'Downloaded once, synthesis works offline afterwards. Weights live in app/models/tts/.',
    download: 'Download',
    downloading: 'Downloading…',
    extracting: 'Extracting…',
    delete: 'Delete',
    select: 'Select',
    active: 'Active',
    ready: 'Ready',
    missing: 'Not downloaded',
    licenseLabel: 'License',
    sizeLabel: 'Size',
    langLabel: 'Language',
  },
  toasts: {
    voiceSaved: 'Voice settings for "{name}" saved!',
    ttsSettingsTitle: 'Voice Settings',
    downloadDone: 'Model "{name}" downloaded',
    downloadFail: 'Model download failed: {error}',
    deleted: 'Model "{name}" deleted',
    textTruncated: 'Text is long — voicing the first {chars} characters.',
  },
};
