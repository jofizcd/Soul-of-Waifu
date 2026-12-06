export interface LoungeTranslations {
  title: string;
  empty: string;
  emptyHint: string;
  create: string;
  roomTitle: string;
  roomTopic: string;
  participants: string;
  addParticipant: string;
  removeParticipant: string;
  settings: string;
  localOnly: string;
  localOnlyHint: string;
  whereGoes: string;
  inputPlaceholder: string;
  send: string;
  stopAll: string;
  cue: string;
  cont: string;
  typing: string;
  queued: string;
  silent: string;
  speaking: string;
  inspector: string;
  cost: string;
  systemMsg: string;
  joinedMsg: string;
  leftMsg: string;
  errorRepeat: string;
  timeoutError: string;
  passStopped: string;
  createRoom: string;
  roomName: string;
  roomNamePlaceholder: string;
  topicPlaceholder: string;
  publicBlurb: string;
  publicBlurbHint: string;
  createCancel: string;
  noRooms: string;
  deleteRoom: string;
  confirmDelete: string;
  tokensUsed: string;
  back: string;
  open: string;
  count: string;
  voiceOn: string;
  voiceOff: string;
  backToMenu: string;
  emptyRoom: string;
  emptyRoomHint: string;
  loadOlderMessages: string;
  editRoom: string;
  save: string;
  aliasTaken: string;
  minTwo: string;
  searchRooms: string;
  dataSection: string;
  provider: string;
  cloudsHidden: string;
  searchRoster: string;
  createHint: string;
  behavior: string;
  turnMode: string;
  turnManual: string;
  turnAutoPing: string;
  turnRoundRobin: string;
  responders: string;
  respondersOne: string;
  respondersAll: string;
  autoCycle: string;
  maxChain: string;
  idleStop: string;
  tokenBudget: string;
  wpTitle: string;
  wpRefresh: string;
  wpNoBg: string;
  wpOpacity: string;
  wpApply: string;
  wpEmpty: string;
  freeTable: string;
  asCharacter: string;
  turnBusy: string;
  interrupted: string;
  waiting: string;
  roomStyle: string;
  roomStylePlaceholder: string;
  roomRules: string;
  roomRulesPlaceholder: string;
  temperature: string;
  muted: string;
  ctxTitle: string;
  ctxEmpty: string;
  ctxSummary: string;
  ctxSummaryEmpty: string;
  ctxEdit: string;
  ctxClear: string;
  ctxHistory: string;
  clearHistoryTitle: string;
  clearHistoryText: string;
  clearHistoryDone: string;
  ctxDigest: string;
  ctxDigestEmpty: string;
  ctxCopy: string;
  ctxMemory: string;
  ctxProviders: string;
  ctxNoBreakdown: string;
  maxSentences: string;
  maxSentencesShort: string;
  maxSentencesNormal: string;
  maxSentencesLong: string;
  untitled: string;
  roomVersionTooNew: string;
  autoSeries: string;
  autoSeriesTip: string;
  autoSeriesPause: string;
  autoSeriesPauseTip: string;
  autoSeriesRemaining: string;
  autoSeriesResume: string;
  autoSeriesResumeTip: string;
  autoSeriesResumeCount: string;
  autoSeriesLength: string;
  autoSeriesLengthHint: string;
  autoStoppedLimit: string;
  autoStoppedError: string;
  autoStoppedPasses: string;
  autoStoppedNoCandidates: string;
  autoStoppedGeneric: string;
  summaryFor: string;
  summaryLegacyDiscarded: string;
  whisper: string;
  whisperAll: string;
  whisperTo: string;
  whisperPlaceholder: string;
  whisperInvalid: string;
  mute: string;
  unmute: string;
  aliasesLabel: string;
  aliasesPlaceholder: string;
  voiceOverride: string;
  voiceAsCharacter: string;
  relationsTitle: string;
  relationsEmpty: string;
  relationsAdd: string;
  relationsRefresh: string;
  sentimentWarm: string;
  sentimentNeutral: string;
  sentimentTense: string;
  sentimentRival: string;
  sentimentCurious: string;
  relationNotePlaceholder: string;
  syncMemory: string;
  syncMemoryAll: string;
  syncMemoryDone: string;
  syncMemoryEmpty: string;
  quickCue: string;
  quickWhisper: string;
  quickMute: string;
  quickUnmute: string;
  quickMemory: string;
  promptBtnTip: string;
  promptTitle: string;
  promptDesc: string;
  moduleEnable: string;
  moduleVoice: string;
  promptVars: string;
  promptHardcodedTitle: string;
  promptHardcodedHint: string;
  promptReset: string;
  promptSaved: string;
  promptResetToast: string;
  ctxFilterAll: string;
  ctxFilterAllTip: string;
  ctxFilterSystem: string;
  ctxFilterSystemTip: string;
  ctxFilterHistory: string;
  ctxFilterHistoryTip: string;
  ctxExpandAll: string;
  ctxCollapseAll: string;
  ctxCopyPromptTip: string;
  ctxEditTip: string;
  ctxClearTip: string;
  relationsRefreshBtn: string;
  relationsRefreshTip: string;
  syncMemoryAllBtn: string;
  syncMemoryAllTip: string;
  ctxCopyBtn: string;
  ctxCopyTip: string;
  syncMemoryBtn: string;
  syncMemoryTip: string;
  ctxMemoryBtn: string;
  ctxMemoryTip: string;
}
export const ruLounge: LoungeTranslations = {
  title: 'Лаундж',
  empty: 'Нет комнат',
  emptyHint: 'Создайте первую комнату и позовите 2–5 персонажей.',
  create: 'Новая комната',
  roomTitle: 'Название комнаты',
  roomTopic: 'Тема комнаты',
  participants: 'Участники',
  addParticipant: 'Добавить участника',
  removeParticipant: 'Убрать',
  settings: 'Настройки комнаты',
  localOnly: 'Только локальная модель',
  localOnlyHint: 'Блокирует облачные провайдеры в этой комнате.',
  whereGoes: 'Куда уходит текст',
  inputPlaceholder: 'Написать всем… (@ — упомянуть)',
  send: 'Отправить',
  stopAll: 'Стоп всем',
  cue: 'Позвать',
  cont: 'Продолжить',
  typing: 'печатает…',
  queued: 'в очереди',
  silent: 'молчит',
  speaking: 'говорит',
  inspector: 'Промпт персонажа',
  cost: 'Токены комнаты',
  systemMsg: 'Система',
  joinedMsg: 'вошёл(ла) в комнату',
  leftMsg: 'покинул(а) комнату',
  errorRepeat: 'Повторить',
  timeoutError: '{alias}: провайдер молчит дольше лимита ожидания — проверьте сервер или смените провайдера.',
  passStopped: 'Все промолчали — авто-цикл остановлен.',
  createRoom: 'Создать комнату',
  roomName: 'Название',
  roomNamePlaceholder: 'Вечерние посиделки',
  topicPlaceholder: 'О чём болтаем?',
  publicBlurb: 'Публичное представление (до 240 символов)',
  publicBlurbHint: 'Единственное, что другие персонажи знают друг о друге. Проверяется игроком.',
  createCancel: 'Отмена',
  noRooms: 'Пока пусто — создайте комнату.',
  deleteRoom: 'Удалить комнату',
  confirmDelete: 'Удалить комнату и всю историю? Действие необратимо.',
  tokensUsed: 'Токенов: {n}',
  back: 'Назад',
  open: 'Открыть',
  count: 'Участники: {n}',
  voiceOn: 'Озвучка включена',
  voiceOff: 'Озвучка выключена',
  backToMenu: 'Назад в меню Лаунджа',
  editRoom: 'Редактировать комнату',
  save: 'Сохранить',
  aliasTaken: 'Такой алиас уже занят в комнате',
  minTwo: 'В комнате должно быть минимум 2 участника',
  searchRooms: 'Поиск комнат…',
  dataSection: 'Данные комнаты',
  provider: 'Провайдер',
  cloudsHidden: 'Облачные провайдеры скрыты: включён Local-only.',
  behavior: 'Поведение',
  turnMode: 'Режим ходов',
  turnManual: 'Вручную',
  turnAutoPing: 'Авто-пинги',
  turnRoundRobin: 'По кругу',
  responders: 'Отвечающих',
  respondersOne: 'Один',
  respondersAll: 'Все (до 5)',
  autoCycle: 'Авто-цикл болтовни',
  maxChain: 'Макс. длина цепочки',
  idleStop: 'Стоп при простое (сек)',
  tokenBudget: 'Бюджет токенов в час',
  emptyRoom: 'Пока тихо',
  emptyRoomHint: 'Напишите первое сообщение — ответит самый уместный собеседник.',
  loadOlderMessages: 'Загрузить более ранние сообщения',
  wpTitle: 'Фон комнаты',
  wpRefresh: 'Обновить',
  wpNoBg: 'Без фона',
  wpOpacity: 'Непрозрачность',
  wpApply: 'Применить',
  wpEmpty: 'Нет фонов — положите изображения в assets/backgrounds.',
  freeTable: 'Лаундж свободен',
  createHint: 'Минимум 2, максимум 5 участников.',
  searchRoster: 'Поиск персонажей…',
  asCharacter: 'Как у персонажа',
  turnBusy: 'Персонаж сейчас пишет — дождись ответа или нажми Стоп.',
  interrupted: 'Генерация прервана.',
  waiting: 'ждём {n} с / лимит {m} с',
  roomStyle: 'Стиль комнаты',
  roomStylePlaceholder: 'Тёплая таверна, лёгкий юмор, без пафоса',
  roomRules: 'Правила комнаты',
  roomRulesPlaceholder: 'Не перебивать игрока, без NSFW, короткие реплики',
  temperature: 'Температура',
  muted: 'Мут',
  ctxTitle: 'Контекст лаунжа',
  ctxEmpty: 'Пока нет сборки — отправьте первую реплику, появится breakdown последнего хода.',
  ctxSummary: 'Саммари',
  ctxSummaryEmpty: 'Саммари пока пустое — появится после ~70 реплик.',
  ctxEdit: 'Править',
  ctxClear: 'Очистить',
  ctxHistory: 'История',
  clearHistoryTitle: 'Очистить историю комнаты?',
  clearHistoryText: 'Все сообщения и саммари этой комнаты будут удалены. Участники и настройки комнаты сохранятся.',
  clearHistoryDone: 'История комнаты очищена',
  ctxDigest: 'Выжимка per-персонаж · opt-in в Soul Memory',
  ctxDigestEmpty: 'пока пусто',
  ctxCopy: 'Копия',
  ctxMemory: 'Память',
  ctxProviders: 'Провайдеры',
  ctxNoBreakdown: 'Нет данных сборки',
  maxSentences: 'Макс. предложений в ответе',
  maxSentencesShort: 'Коротко (2)',
  maxSentencesNormal: 'Обычно (3)',
  maxSentencesLong: 'Подробно (5)',
  untitled: 'Без названия',
  roomVersionTooNew: 'Комната создана более новой версией Soul Lounge (формат {version}). Обновите приложение, чтобы открыть её без потери данных.',
  autoSeries: 'Авто-ходы',
  autoSeriesTip: 'Начать автономную серию: до {n} реплик без вашего участия',
  autoSeriesPause: 'Пауза авто-ходов',
  autoSeriesPauseTip: 'Остановить запуск следующих авто-реплик. Текущая реплика может дописаться.',
  autoSeriesRemaining: 'Авто · {n}',
  autoSeriesResume: 'Продолжить авто-ходы',
  autoSeriesResumeTip: 'Продолжить с оставшимися {n} репликами',
  autoSeriesResumeCount: 'Продолжить · {n}',
  autoSeriesLength: 'Длина авто-серии',
  autoSeriesLengthHint: 'Сколько реплик персонажи могут сказать подряд после нажатия «Авто-ходы».',
  autoStoppedLimit: 'Авто-серия завершена',
  autoStoppedError: 'Авто-серия остановлена из-за ошибки провайдера',
  autoStoppedPasses: 'Авто-серия остановлена: персонажи молчат',
  autoStoppedNoCandidates: 'Авто-серия остановлена: нет подходящего собеседника',
  autoStoppedGeneric: 'Авто-серия остановлена',
  summaryFor: 'Личное саммари',
  summaryLegacyDiscarded: 'Старое общее саммари не используется: оно могло содержать шёпот. Новые личные саммари будут собраны заново.',
  whisper: 'Шёпот',
  whisperAll: 'Всем',
  whisperTo: 'Шёпот → {alias}',
  whisperPlaceholder: 'Шепнуть {alias}…',
  whisperInvalid: 'Участник для шёпота не найден',
  mute: 'Отошёл (Mute)',
  unmute: 'Вернуть (Unmute)',
  aliasesLabel: 'Прозвища / обращения',
  aliasesPlaceholder: 'через запятую: Алис, кэп',
  voiceOverride: 'Голос (TTS)',
  voiceAsCharacter: 'По карточке персонажа',
  relationsTitle: 'Отношения в комнате',
  relationsEmpty: 'Отношений пока нет — добавьте или обновите автоматически.',
  relationsAdd: 'Добавить связь',
  relationsRefresh: 'Обновить из чата',
  sentimentWarm: 'Тёплое',
  sentimentNeutral: 'Нейтральное',
  sentimentTense: 'Напряжённое',
  sentimentRival: 'Соперничество',
  sentimentCurious: 'Любопытство',
  relationNotePlaceholder: 'Короткая заметка о динамике…',
  syncMemory: 'В память',
  syncMemoryAll: 'Переварить для всех',
  syncMemoryDone: 'Сохранено в Soul Memory: {alias}',
  syncMemoryEmpty: 'Недостаточно реплик для записи в память',
  quickCue: 'Вызвать (Cue)',
  quickWhisper: 'Шепнуть',
  quickMute: 'Заглушить',
  quickUnmute: 'Вернуть в беседу',
  quickMemory: 'Soul Memory',
  promptBtnTip: 'Системный промпт Lounge',
  promptTitle: 'Стиль диалогов Soul Lounge',
  promptDesc: 'Глобальный стиль для всех комнат. Жёсткие правила агентности, адресатов и приватности остаются неизменными.',
  promptVars: 'Переменные: {{self}} — персонаж, {{others}} — остальные, {{player}} — игрок, {{roomTitle}} — комната, {{topic}} — тема.',
  promptHardcodedTitle: 'Неотключаемые правила движка',
  promptHardcodedHint: 'Ростер, запрет речи за других, правила адресатов, [PASS] и шёпот (visibleTo) добавляются автоматически и имеют приоритет над стилем.',
  moduleEnable: 'Показывать Soul Lounge в боковом меню',
  moduleVoice: 'Разрешить озвучку реплик Lounge',
  promptReset: 'Сбросить по умолчанию',
  promptSaved: 'Промпт Soul Lounge сохранён',
  promptResetToast: 'Промпт сброшен к стандартному',
  ctxFilterAll: 'Все',
  ctxFilterAllTip: 'Показать все блоки промпта и историю',
  ctxFilterSystem: 'Системные',
  ctxFilterSystemTip: 'Показать только системные блоки и инструкции',
  ctxFilterHistory: 'История',
  ctxFilterHistoryTip: 'Показать только реплики диалога в контексте',
  ctxExpandAll: 'Развернуть все',
  ctxCollapseAll: 'Свернуть все',
  ctxCopyPromptTip: 'Скопировать весь собранный промпт в буфер обмена',
  ctxEditTip: 'Редактировать накопленное саммари комнаты вручную',
  ctxClearTip: 'Удалить накопленное саммари комнаты',
  relationsRefreshBtn: 'Обновить (ИИ)',
  relationsRefreshTip: 'Проанализировать последние реплики и обновить отношения между участниками',
  syncMemoryAllBtn: 'Записать всем в память',
  syncMemoryAllTip: 'Сжать события комнаты и сохранить в Soul Memory каждого участника',
  ctxCopyBtn: 'Копировать реплики',
  ctxCopyTip: 'Скопировать видимый диалог этого персонажа в буфер обмена',
  syncMemoryBtn: 'Записать в память',
  syncMemoryTip: 'Сделать выжимку встречи и записать в Soul Memory этого персонажа',
  ctxMemoryBtn: 'Открыть память',
  ctxMemoryTip: 'Открыть окно просмотра Soul Memory этого персонажа',
};
export const enLounge: LoungeTranslations = {
  title: 'Soul Lounge',
  empty: 'No rooms',
  emptyHint: 'Create your first room and invite 2–5 characters.',
  create: 'New room',
  roomTitle: 'Room title',
  roomTopic: 'Room topic',
  participants: 'Participants',
  addParticipant: 'Add participant',
  removeParticipant: 'Remove',
  settings: 'Room settings',
  localOnly: 'Local-only room',
  localOnlyHint: 'Blocks cloud providers in this room.',
  whereGoes: 'Where text goes',
  inputPlaceholder: 'Write to all… (@ to mention)',
  send: 'Send',
  stopAll: 'Stop all',
  cue: 'Poke',
  cont: 'Continue',
  typing: 'typing…',
  queued: 'queued',
  silent: 'silent',
  speaking: 'speaking',
  inspector: 'Character prompt',
  cost: 'Room tokens',
  systemMsg: 'System',
  joinedMsg: 'joined the room',
  leftMsg: 'left the room',
  errorRepeat: 'Retry',
  timeoutError: '{alias}: provider silent past the first-token timeout — check the server or pick another provider.',
  passStopped: 'Everyone stayed silent — auto-cycle stopped.',
  createRoom: 'Create room',
  roomName: 'Title',
  roomNamePlaceholder: 'Evening hangout',
  topicPlaceholder: 'What are we chatting about?',
  publicBlurb: 'Public blurb (up to 240 chars)',
  publicBlurbHint: 'The only thing other characters know about each other. Confirmed by player.',
  createCancel: 'Cancel',
  noRooms: 'Empty yet — create a room.',
  deleteRoom: 'Delete room',
  confirmDelete: 'Delete the room and all history? This cannot be undone.',
  tokensUsed: 'Tokens: {n}',
  back: 'Back',
  open: 'Open',
  count: 'Participants: {n}',
  voiceOn: 'Voice on',
  voiceOff: 'Voice off',
  backToMenu: 'Back to lounge menu',
  editRoom: 'Edit room',
  save: 'Save',
  aliasTaken: 'This alias is already taken in the room',
  minTwo: 'Room needs at least 2 participants',
  searchRooms: 'Search rooms…',
  dataSection: 'Room data',
  provider: 'Provider',
  cloudsHidden: 'Cloud providers are hidden: Local-only is on.',
  behavior: 'Behavior',
  turnMode: 'Turn mode',
  turnManual: 'Manual',
  turnAutoPing: 'Auto pings',
  turnRoundRobin: 'Round robin',
  responders: 'Responders',
  respondersOne: 'One',
  respondersAll: 'All (up to 5)',
  autoCycle: 'Auto banter',
  maxChain: 'Max chain length',
  idleStop: 'Stop when idle (sec)',
  tokenBudget: 'Hourly token budget',
  emptyRoom: 'Quiet yet',
  emptyRoomHint: 'Write the first message — the most fitting interlocutor replies.',
  loadOlderMessages: 'Load earlier messages',
  wpTitle: 'Room background',
  wpRefresh: 'Refresh',
  wpNoBg: 'No background',
  wpOpacity: 'Opacity',
  wpApply: 'Apply',
  wpEmpty: 'No backgrounds — put images into assets/backgrounds.',
  freeTable: 'Lounge is free',
  createHint: '2-5 participants. Blurb is required: the only thing characters know about each other.',
  searchRoster: 'Search characters…',
  asCharacter: 'As character',
  turnBusy: 'A character is writing now — wait for the reply or press Stop.',
  interrupted: 'Generation interrupted.',
  waiting: 'waiting {n}s / limit {m}s',
  roomStyle: 'Room style',
  roomStylePlaceholder: 'Cozy tavern, light humor, no pathos',
  roomRules: 'Room rules',
  roomRulesPlaceholder: 'Do not interrupt the player, no NSFW, short replies',
  temperature: 'Temperature',
  muted: 'Mute',
  ctxTitle: 'Lounge context',
  ctxEmpty: 'No assembly yet — send the first message to see the last breakdown.',
  ctxSummary: 'Summary',
  ctxSummaryEmpty: 'Summary is empty yet — it appears after ~70 messages.',
  ctxEdit: 'Edit',
  ctxClear: 'Clear',
  ctxHistory: 'History',
  clearHistoryTitle: 'Clear the room history?',
  clearHistoryText: 'All messages and the summary of this room will be deleted. Participants and room settings are kept.',
  clearHistoryDone: 'Room history cleared',
  ctxDigest: 'Per-character digest · opt-in to Soul Memory',
  ctxDigestEmpty: 'empty yet',
  ctxCopy: 'Copy',
  ctxMemory: 'Memory',
  ctxProviders: 'Providers',
  ctxNoBreakdown: 'No build data',
  maxSentences: 'Max reply sentences',
  maxSentencesShort: 'Short (2)',
  maxSentencesNormal: 'Normal (3)',
  maxSentencesLong: 'Detailed (5)',
  untitled: 'Untitled',
  roomVersionTooNew: 'This room was created by a newer Soul Lounge version (format {version}). Update the app to open it without data loss.',
  autoSeries: 'Auto turns',
  autoSeriesTip: 'Start an autonomous series: up to {n} replies without you',
  autoSeriesPause: 'Pause auto turns',
  autoSeriesPauseTip: 'Stop scheduling further auto replies. The current reply may finish.',
  autoSeriesRemaining: 'Auto · {n}',
  autoSeriesResume: 'Resume auto turns',
  autoSeriesResumeTip: 'Continue with the remaining {n} replies',
  autoSeriesResumeCount: 'Resume · {n}',
  autoSeriesLength: 'Auto-series length',
  autoSeriesLengthHint: 'How many replies characters may make in a row after you press Auto turns.',
  autoStoppedLimit: 'Auto series finished',
  autoStoppedError: 'Auto series stopped because of a provider error',
  autoStoppedPasses: 'Auto series stopped: the characters stayed silent',
  autoStoppedNoCandidates: 'Auto series stopped: no suitable interlocutor',
  autoStoppedGeneric: 'Auto series stopped',
  summaryFor: 'Private recap',
  summaryLegacyDiscarded: 'The old shared summary is not used because it might contain whispers. New private recaps will be rebuilt.',
  whisper: 'Whisper',
  whisperAll: 'Everyone',
  whisperTo: 'Whisper → {alias}',
  whisperPlaceholder: 'Whisper to {alias}…',
  whisperInvalid: 'Whisper target not found',
  mute: 'Mute (stepped away)',
  unmute: 'Unmute',
  aliasesLabel: 'Aliases / nicknames',
  aliasesPlaceholder: 'comma-separated: Ali, cap',
  voiceOverride: 'Voice (TTS)',
  voiceAsCharacter: 'As character card',
  relationsTitle: 'Room relations',
  relationsEmpty: 'No relations yet — add one or refresh from chat.',
  relationsAdd: 'Add relation',
  relationsRefresh: 'Refresh from chat',
  sentimentWarm: 'Warm',
  sentimentNeutral: 'Neutral',
  sentimentTense: 'Tense',
  sentimentRival: 'Rival',
  sentimentCurious: 'Curious',
  relationNotePlaceholder: 'Short note on dynamics…',
  syncMemory: 'To memory',
  syncMemoryAll: 'Digest for all',
  syncMemoryDone: 'Saved to Soul Memory: {alias}',
  syncMemoryEmpty: 'Not enough messages to save to memory',
  quickCue: 'Cue',
  quickWhisper: 'Whisper',
  quickMute: 'Mute',
  quickUnmute: 'Unmute',
  quickMemory: 'Soul Memory',
  promptBtnTip: 'Lounge system prompt',
  promptTitle: 'Soul Lounge dialogue style',
  promptDesc: 'Global style for all rooms. Hard agency, addressee and privacy rules stay immutable.',
  promptVars: 'Variables: {{self}} (character), {{others}} (other participants), {{player}} (player), {{roomTitle}} (room), {{topic}} (topic).',
  promptHardcodedTitle: 'Hardcoded engine rules',
  promptHardcodedHint: 'Roster, anti-impersonation, addressee policy, [PASS], and private whisper (visibleTo) rules are always appended and override style.',
  moduleEnable: 'Show Soul Lounge in the sidebar',
  moduleVoice: 'Allow Lounge reply speech',
  promptReset: 'Reset to default',
  promptSaved: 'Soul Lounge prompt saved',
  promptResetToast: 'Prompt reset to default',
  ctxFilterAll: 'All',
  ctxFilterAllTip: 'Show all prompt blocks and history',
  ctxFilterSystem: 'System',
  ctxFilterSystemTip: 'Show system blocks and instructions only',
  ctxFilterHistory: 'History',
  ctxFilterHistoryTip: 'Show dialogue history turns only',
  ctxExpandAll: 'Expand all',
  ctxCollapseAll: 'Collapse all',
  ctxCopyPromptTip: 'Copy full assembled prompt to clipboard',
  ctxEditTip: 'Edit the accumulated room summary manually',
  ctxClearTip: 'Clear the accumulated room summary',
  relationsRefreshBtn: 'Refresh (AI)',
  relationsRefreshTip: 'Analyze recent messages and update character relations',
  syncMemoryAllBtn: 'Save all to memory',
  syncMemoryAllTip: 'Summarize room events and save to each participant Soul Memory',
  ctxCopyBtn: 'Copy transcript',
  ctxCopyTip: 'Copy this character visible dialogue to clipboard',
  syncMemoryBtn: 'Save to memory',
  syncMemoryTip: 'Digest this gathering and save to this character Soul Memory',
  ctxMemoryBtn: 'Open memory',
  ctxMemoryTip: 'Open Soul Memory viewer for this character',
};
