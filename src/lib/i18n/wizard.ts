export interface WizardRoadCopy {
  title: string;
  desc: string;
}
export interface WizardTourSlide {
  title: string;
  body: string;
}
export interface WizardTranslations {
  back: string;
  skip: string;
  skipAll: string;
  continue: string;
  start: string;
  close: string;
  stepOf: string;
  welcomeTitle: string;
  welcomeSubtitle: string;
  welcomeCta: string;
  licenseTitle: string;
  licenseSubtitle: string;
  licenseAge: string;
  licenseAccept: string;
  licenseOpenFirst: string;
  backupTitle: string;
  backupSubtitle: string;
  backupPick: string;
  backupRestore: string;
  backupNote: string;
  methodTitle: string;
  methodSubtitle: string;
  roadCloud: WizardRoadCopy;
  roadPlayer2: WizardRoadCopy;
  roadLocal: WizardRoadCopy;
  cloudTitle: string;
  cloudSubtitle: string;
  cloudShowAll: string;
  keyTitle: string;
  keyLabel: string;
  keyPlaceholder: string;
  keyPlaceholderOptional: string;
  keyWhere: string;
  keyHint: string;
  baseUrlHint: string;
  modelHint: string;
  keySave: string;
  keyShow: string;
  keyHide: string;
  baseUrlLabel: string;
  baseUrlPlaceholder: string;
  modelLabel: string;
  modelRefresh: string;
  modelRefreshing: string;
  modelCustom: string;
  modelList: string;
  modelCurrent: string;
  modelFetchFailed: string;
  player2Title: string;
  player2Body: string;
  player2Download: string;
  player2Check: string;
  player2Checking: string;
  player2Ok: string;
  player2Fail: string;
  localTitle: string;
  localBody: string;
  localDownload: string;
  localDownloading: string;
  localPickOther: string;
  characterTitle: string;
  characterSubtitle: string;
  characterOffline: string;
  characterOpen: string;
  tourSkipBlock: string;
  tour: WizardTourSlide[];
  finishTitle: string;
  finishBody: string;
  finishCta: string;
  rerunLabel: string;
  downloadExists: string;
  downloadBusy: string;
  langToggle: string;
  backupApplying: string;
  backupDone: string;
  backupRestartFail: string;
  backupFail: string;
  backupChars: string;
  backupConfirmRestore: string;
}
const ruRoadCloud: WizardRoadCopy = {
  title: 'Облачные нейросети',
  desc: 'Максимальный ум и скорость, нужен API-ключ',
};
const enRoadCloud: WizardRoadCopy = {
  title: 'Cloud AI',
  desc: 'Maximum intelligence and speed, requires an API key',
};
export const ruWizard: WizardTranslations = {
  back: 'Назад',
  skip: 'Пропустить',
  skipAll: 'Пропустить всё',
  continue: 'Далее',
  start: 'Начать',
  close: 'Закрыть',
  stepOf: 'Шаг {n} из {total}',
  welcomeTitle: 'Пора познакомиться поближе',
  welcomeSubtitle:
    'У каждой истории есть начало — и это ваше. Сейчас мы вместе настроим программу под вас и сделаем первый шаг в мир Soul of Waifu, где персонажи обретают память, голос и собственную жизнь прямо на вашем экране. Впереди лишь короткий ритуал посвящения — пара юридических формальностей на следующем шаге, чтобы всё было честно и прозрачно, а сразу после начнётся настоящая магия.',
  welcomeCta: 'Сделать первый шаг',
  licenseTitle: 'Правила и соглашения',
  licenseSubtitle:
    'Обязательный ритуал посвящения: условия использования Soul of Waifu. Откройте EULA — после этого путь откроется.',
  licenseAge: 'Мне исполнилось 18 лет, и я вправе принять это соглашение по применимому закону',
  licenseAccept: 'Принять и продолжить',
  licenseOpenFirst: 'Сначала откройте EULA выше',
  backupTitle: 'Уже были с нами?',
  backupSubtitle:
    'Переехали из версии 2.5.1 или старой линейки 3.x и сохраняли бэкап (.sowpack)? Вернём всё: персонажей, чаты, память и настройки. Бэкапа нет — просто идите дальше.',
  backupPick: 'Выбрать файл бэкапа',
  backupRestore: 'Восстановить и перезапустить',
  backupNote:
    'Текущие данные заменятся содержимым пакета. Страховочный снимок создастся автоматически.',
  methodTitle: 'Откуда герои черпают мысли?',
  methodSubtitle: 'Выберите, как будет работать интеллект персонажей. Всё можно легко изменить в настройках.',
  roadCloud: ruRoadCloud,
  roadPlayer2: {
    title: 'Player2',
    desc: 'Бесплатно без ключей, через приложение-мост',
  },
  roadLocal: {
    title: 'Локально на ПК',
    desc: 'Полная приватность без интернета, скачаем модель',
  },
  cloudTitle: 'Какой сервис подключим?',
  cloudSubtitle: 'Популярные провайдеры на виду, а весь остальной список доступен по кнопке ниже.',
  cloudShowAll: 'Показать всех провайдеров',
  keyTitle: 'Подключение к {provider}',
  keyLabel: 'API-ключ',
  keyPlaceholder: 'Вставьте ваш секретный ключ…',
  keyPlaceholderOptional: 'API-ключ (можно оставить пустым для своего сервера)…',
  keyWhere: 'Где взять ключ?',
  keyHint: 'Ключ хранится только на вашем устройстве и уходит лишь на серверы провайдера.',
  baseUrlHint: 'Нужно, только если у вас свой сервер или прокси. Для официального API оставьте пустым.',
  modelHint: 'Введите ключ и нажмите «Обновить список» — модели подтянутся сами. Или впишите название вручную.',
  keySave: 'Сохранить и продолжить',
  keyShow: 'Показать ключ',
  keyHide: 'Скрыть ключ',
  baseUrlLabel: 'Адрес сервера (Base URL)',
  baseUrlPlaceholder: 'Оставьте по умолчанию или укажите свой адрес…',
  modelLabel: 'Модель',
  modelRefresh: 'Обновить список',
  modelRefreshing: 'Связываемся с сервером…',
  modelCustom: 'Вписать вручную',
  modelList: 'Выбрать из списка',
  modelCurrent: 'Выбрана:',
  modelFetchFailed: 'Не удалось загрузить список моделей — впишите название вручную.',
  player2Title: 'Player2 — бесплатный доступ',
  player2Body:
    'Player2 берёт генерацию ответов на себя без возни с ключами. Скачайте приложение, запустите его в фоне — и персонажи оживут.',
  player2Download: 'Скачать Player2',
  player2Check: 'Проверить подключение',
  player2Checking: 'Ищем Player2 на компьютере…',
  player2Ok: 'Связь есть! Player2 готов к работе.',
  player2Fail:
    'Player2 пока не отвечает. Убедитесь, что приложение открыто, или пропустите этот шаг — настроите позже.',
  localTitle: 'Локальный разум прямо на ПК',
  localBody:
    'Для легкого старта мы рекомендуем rpDungeon Gemma (квант IQ4_XS): она отлично вживается в роли, мало весит и запустится даже на обычных видеокартах. Нажмите «Скачать» — загрузка спокойно пойдёт в фоне.',
  localDownload: 'Скачать Gemma IQ4_XS',
  localDownloading: 'Загружаем в коллекцию…',
  localPickOther: 'Выбрать другую модель в Хабе Моделей',
  characterTitle: 'С кем начнём знакомство?',
  characterSubtitle: 'Выберите первого персонажа для беседы. Остальных героев и миры всегда можно добавить в Soul Hub.',
  characterOffline: 'Без интернета список недоступен — двигайтесь дальше, персонажей легко добавить позже.',
  characterOpen: 'Открыть диалог',
  tourSkipBlock: 'Пропустить знакомство с режимами',
  tour: [
    {
      title: 'Текстовый чат',
      body: 'Сердце программы. Персонаж перед вами живо реагирует на ваши сообщения: эмоциями, позами и взглядом — от выразительных артов до анимированных SoW Live и 3D VRM-аватаров. Общайтесь свободно, а если ответ персонажа не понравится — перегенерируйте его.',
    },
    {
      title: 'Библиотека персонажей',
      body: 'Ваша личная коллекция: папки, избранное и быстрый импорт карточек из сообщества. В один клик открывайте диалог или отправляйте персонажа в голосовой звонок.',
    },
    {
      title: 'Режим звонка: SoW System',
      body: 'Шаг за пределы обычной переписки. Персонаж оказывается прямо перед вами — в камерной обстановке один на один. Общайтесь с помощью голоса так же свободно, как по телефону: собеседник озвучивается уникальным тембром, моментально замолкая, если вы решите его перебить.',
    },
    {
      title: 'Soul Lounge',
      body: 'Уютная гостиная, где несколько персонажей общаются между собой и с вами. Наблюдайте за их спорами, дружбой и химией со стороны или вовремя вмешивайтесь в разговор.',
    },
    {
      title: 'Soul Stage',
      body: 'Полноценная текстовая RPG с ИИ в роли гейммастера. Броски кубиков, часы угроз, квесты и инвентарь спутников превращают каждое приключение в захватывающую историю.',
    },
    {
      title: 'Хаб моделей',
      body: 'Ваш центр управления локальным ИИ. Скачивайте проверенные GGUF-модели напрямую с Hugging Face, запускайте их в один клик и тестируйте скорость своего железа.',
    },
    {
      title: 'Soul Hub',
      body: 'Врата в творчество сообщества. Тысячи готовых персонажей, кодексы глубокого лора и прописанные сцены — находите лучшие работы и забирайте к себе в один клик.',
    },
    {
      title: 'Мастерская',
      body: 'Создавайте свои миры с нуля: детальная прорисовка характера, стиль речи, скрытые переменные состояния и заметки автора. Ваши персонажи живут по вашим законам.',
    },
    {
      title: 'Soul Memory',
      body: 'Память, неподвластная времени. Персонаж помнит ваши секреты, ведёт личный дневник от своего лица и меняет отношение к вам. Ничто не теряется между сессиями.',
    },
    {
      title: 'Soul Companion',
      body: 'Персонаж выходит на рабочий стол поверх всех окон. Он видит происходящее на экране, комментирует ваши дела, напоминает об отдыхе и засыпает рядом, пока вы заняты.',
    },
  ],
  finishTitle: 'Всё готово к путешествию',
  finishBody:
    'Первый шаг сделан. Фоновые загрузки завершатся сами, а подсказки останутся под рукой в интерфейсе.',
  finishCta: 'Войти в Soul of Waifu',
  rerunLabel: 'Пройти знакомство заново',
  downloadExists: 'Эта модель уже есть в вашей коллекции.',
  downloadBusy: 'Уже идёт другая загрузка — дождитесь её окончания.',
  langToggle: 'Переключить язык / Switch language',
  backupApplying: 'Применение пакета и создание страховочного снимка...',
  backupDone: 'Восстановление успешно завершено!',
  backupRestartFail: 'Не удалось перезапустить приложение: {err}. Закройте и откройте его вручную, иначе восстановленные файлы будут перезаписаны.',
  backupFail: 'Восстановление не удалось: {err}',
  backupChars: 'перс.',
  backupConfirmRestore: 'Точно восстановить?',
};
export const enWizard: WizardTranslations = {
  back: 'Back',
  skip: 'Skip',
  skipAll: 'Skip all',
  continue: 'Continue',
  start: 'Start',
  close: 'Close',
  stepOf: 'Step {n} of {total}',
  welcomeTitle: 'It`s time to get to know each other better',
  welcomeSubtitle:
    'Every story has a beginning — and this one is yours. Together, we will tune the space for your setup and take the first step into a world where characters gain memory, voice, and a life of their own right on your screen. Just a brief ritual of formalities ahead to keep everything transparent and honest — and the magic begins.',
  welcomeCta: 'Take the First Step',
  licenseTitle: 'Terms & Agreements',
  licenseSubtitle:
    'A required rite of passage: the Soul of Waifu license terms. Open the EULA to unlock the way forward.',
  licenseAge: 'I am at least 18 years old and have the legal capacity to accept this agreement',
  licenseAccept: 'Accept & Continue',
  licenseOpenFirst: 'Please open the EULA above first',
  backupTitle: 'Coming back?',
  backupSubtitle:
    'Moving from 2.5.1 or an older 3.x and have a backup (.sowpack)? We will bring everything back: characters, chats, memory and settings. No backup — just move on.',
  backupPick: 'Choose backup file',
  backupRestore: 'Restore & restart',
  backupNote:
    'Current data will be replaced by the package contents. A safety snapshot is created automatically.',
  methodTitle: 'Where will their thoughts come from?',
  methodSubtitle: 'Choose how the character intelligence runs. You can easily change this later in Settings.',
  roadCloud: enRoadCloud,
  roadPlayer2: {
    title: 'Player2',
    desc: 'Free with no keys, via a lightweight bridge app',
  },
  roadLocal: {
    title: 'Local on your PC',
    desc: '100% private & offline, we will download a model',
  },
  cloudTitle: 'Which service shall we connect?',
  cloudSubtitle: 'Popular providers are up front; find the complete list right under the button below.',
  cloudShowAll: 'Show all providers',
  keyTitle: 'Connecting to {provider}',
  keyLabel: 'API Key',
  keyPlaceholder: 'Paste your secret key here…',
  keyPlaceholderOptional: 'API key (can be left blank for custom servers)…',
  keyWhere: 'Where do I get a key?',
  keyHint: 'The key stays on your device and is only sent to the provider servers.',
  baseUrlHint: 'Only needed for a custom server or proxy. Leave empty for the official API.',
  modelHint: 'Paste the key and press “Refresh list” — models fill in themselves. Or type the name manually.',
  keySave: 'Save & Continue',
  keyShow: 'Show key',
  keyHide: 'Hide key',
  baseUrlLabel: 'Server Address (Base URL)',
  baseUrlPlaceholder: 'Leave default or enter custom endpoint…',
  modelLabel: 'Model',
  modelRefresh: 'Refresh list',
  modelRefreshing: 'Reaching the server…',
  modelCustom: 'Enter manually',
  modelList: 'Choose from list',
  modelCurrent: 'Selected:',
  modelFetchFailed: 'Could not fetch model list — please enter the model name manually.',
  player2Title: 'Player2 — Free Access',
  player2Body:
    'Player2 handles text generation without dealing with API keys. Download the app, keep it open in the background — and your characters will come alive.',
  player2Download: 'Download Player2',
  player2Check: 'Check connection',
  player2Checking: 'Searching for Player2…',
  player2Ok: 'Connection established! Player2 is ready.',
  player2Fail:
    'Player2 is not responding yet. Make sure the app is open, or skip for now — you can connect later in Settings.',
  localTitle: 'Local Intelligence on Your PC',
  localBody:
    'For a smooth start, we recommend rpDungeon Gemma (IQ4_XS): it excels at roleplay, stays lightweight, and runs comfortably on standard GPUs. Click “Download” — it will quietly finish in the background.',
  localDownload: 'Download Gemma IQ4_XS',
  localDownloading: 'Downloading to library…',
  localPickOther: 'Pick another model in Hub',
  characterTitle: 'Who will you meet first?',
  characterSubtitle: 'Choose your first character. You can always discover more characters and worlds in the Soul Hub.',
  characterOffline: 'Offline mode — skipping online roster for now. You can easily add characters later.',
  characterOpen: 'Start Conversation',
  tourSkipBlock: 'Skip mode showcase',
  tour: [
    {
      title: 'Text Chat',
      body: 'The heart of the experience. The character before you reacts with emotions, poses, and gaze: from expressive 2D art to animated SoW Live and 3D VRM avatars. Converse freely — and if a reply doesn’t land, regenerate it.',
    },
    {
      title: 'Library of Characters',
      body: 'Your personal collection: folders, favorites, and seamless card imports from the community. Jump straight into a chat or invite a character to a voice call with a single tap.',
    },
    {
      title: 'Call Mode: SoW System',
      body: 'A step beyond ordinary text chat. The character appears right before you in an intimate, one-on-one setting. Talk with your voice as freely as on a real phone call: your companion speaks with a distinct tone, pausing the instant you interrupt.',
    },
    {
      title: 'Soul Lounge',
      body: 'A cozy parlor where multiple characters chat together and with you. Enjoy their organic banter, watch friendships unfold, or chime in whenever you like.',
    },
    {
      title: 'Soul Stage',
      body: 'A full tabletop RPG powered by an AI Game Master. Dice rolls, danger clocks, quests, and party inventory turn every session into a rich, unpredictable adventure.',
    },
    {
      title: 'Models Hub',
      body: 'Your local AI command center. Download tested GGUF models directly from Hugging Face, run them with one click, and benchmark your hardware speed.',
    },
    {
      title: 'Soul Hub',
      body: 'A gateway to community creations. Thousands of crafted characters, deep lorebooks, and pre-built scenes — find what inspires you and claim it in one click.',
    },
    {
      title: 'Workshop',
      body: 'Shape your own universes from scratch: fine-tune personalities, dialogue styles, state variables, and author notes. Your worlds follow your rules.',
    },
    {
      title: 'Soul Memory',
      body: 'Memory that never fades. Characters remember your secrets, keep personal diaries, and evolve their bond with you. Nothing is forgotten between chats.',
    },
    {
      title: 'Soul Companion',
      body: 'Your companion steps out onto your desktop above all windows. She observes your screen, comments on your tasks, reminds you to rest, and sleeps nearby while you work.',
    },
  ],
  finishTitle: 'Ready for the Journey',
  finishBody:
    'The first step is taken. Any background downloads will finish on their own, and help is always at hand across the interface.',
  finishCta: 'Enter Soul of Waifu',
  rerunLabel: 'Replay setup tour',
  downloadExists: 'This model is already in your collection.',
  downloadBusy: 'Another download is currently active — please wait for it to complete.',
  langToggle: 'Switch language / Переключить язык',
  backupApplying: 'Applying backup package & creating safety snapshot...',
  backupDone: 'Restore successfully completed!',
  backupRestartFail: 'Could not restart the app: {err}. Close and reopen it manually, otherwise the restored files will be overwritten.',
  backupFail: 'Restore failed: {err}',
  backupChars: 'chars',
  backupConfirmRestore: 'Really restore?',
};
