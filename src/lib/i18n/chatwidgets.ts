export interface ChatWidgetsTranslations {
  input: {
    attachFiles: string;
    attachTitle: string;
    memSelectChar: string;
    memSyncForced: string;
    memSyncEmpty: string;
    memStarted: string;
    memSumChar: string;
    memSumUser: string;
    memSumTopics: string;
    memSumTopicOne: string;
    memSumDiary: string;
    memNoChange: string;
    memParseFailed: string;
    memAccumulating: string;
    memAccumDefault: string;
    memError: string;
    memErrorDefault: string;
    memSkipped: string;
    personaTitle: string;
    personaLabel: string;
    personaChanged: string;
    personaTitle2: string;
    personaPickerSubtitle: string;
    personaPickerSearchPh: string;
    personaPickerEmpty: string;
    personaPickerEmptyHint: string;
    personaPickerReset: string;
    personaPickerManage: string;
    personaPickerCount: string;
    personaPickerDefaultBadge: string;
    toolsOn: string;
    toolsOff: string;
    toolsTitle: string;
    directorPh: string;
    personaTip: string;
    memAnalyzing: string;
    memTip: string;
    summaryAnalyzing: string;
    summaryTip: string;
    attachTip: string;
    messagePh: string;
    stopTip: string;
    sendTip: string;
    directorTip: string;
    impersonatingTip: string;
    impersonateTip: string;
    toolsTip: string;
    attachUnsupportedTitle: string;
    attachUnsupported: string;
    clearLabel: string;
    removeLabel: string;
    attachTooLarge: string;
    attachLimit: string;
    attachUnsupportedType: string;
    attachUnreadable: string;
    attachEmpty: string;
    attachPickerTitle: string;
    attachFilesFilter: string;
  };
  list: {
    deleteTitle: string;
    deleteText: string;
    deleteConfirm: string;
    deletedTitle: string;
    deletedMsg: string;
    continueTitle: string;
    continueText: string;
    continueConfirm: string;
    continueNothing: string;
    imageFail: string;
    imageTitle: string;
    scrollTip: string;
    hiddenMore: string;
    emptyImagePrompt: string;
    attachDropHint: string;
  };
  bubble: {
    replayTip: string;
    synthesizingTip: string;
    pauseTip: string;
    resumeTip: string;
    prevVariant: string;
    nextVariant: string;
    actions: string;
    actionsFor: string;
    copied: string;
    copy: string;
    copyFail: string;
    retryImage: string;
    filesTitle: string;
    downloadFile: string;
    viewFile: string;
    toolsUsed: string;
    edit: string;
    directorLabel: string;
    directorHint: string;
    directorAdd: string;
    directorEdit: string;
    directorEditTip: string;
    directorRemove: string;
    directorRemoveTip: string;
    directorPlaceholder: string;
    directorSave: string;
    directorCancel: string;
    about: string;
    speak: string;
    regen: string;
    genImage: string;
    branch: string;
    continueFrom: string;
    remove: string;
    thinkingHide: string;
    thinkingShow: string;
    copyThought: string;
    thoughtCopied: string;
    copyThoughtBtn: string;
    diceTotal: string;
    diceSuccess: string;
    diceFail: string;
    editCancel: string;
    editSave: string;
    imgCollapse: string;
    imgExpand: string;
    imgAlt: string;
    generatedAlt: string;
    continuation: string;
  };
  budget: {
    optimal: string;
    moderate: string;
    critical: string;
    context: string;
    title: string;
    sysCard: string;
    persona: string;
    summary: string;
    soulMemory: string;
    activeLore: string;
    authorsNote: string;
    state: string;
    history: string;
    available: string;
    reserve: string;
    inContextA: string;
    inContextB: string;
    inContextC: string;
    truncated: string;
    inspectorHint: string;
    summaryCovers: string;
    approxHint: string;
  };
  ambient: {
    noTracks: string;
    folderHint: string;
    listRefreshed: string;
    refreshList: string;
    title: string;
    stop: string;
    play: string;
    trackLabel: string;
    loading: string;
    emptyHint: string;
    volume: string;
    playing: string;
    muted: string;
    openFolder: string;
    folderBtn: string;
    dialogTitle: string;
  };
  viz: {
    expression: string;
    model3d: string;
    resizeAria: string;
    resizeTitle: string;
    vrmMissing: string;
    sowliveComing: string;
    framing: string;
    framingAuto: string;
    framingFull: string;
    framingBust: string;
    framingFace: string;
  };
};
export const ruChatwidgets: ChatWidgetsTranslations = {
  input: {
    attachFiles: 'Прикреплено файлов: {n}',
    attachTitle: 'Вложения',
    memSelectChar: 'Сначала выберите персонажа',
    memSyncForced: 'Память обновлена{extra}',
    memSyncEmpty: 'Soul Memory: нового для записи нет — память актуальна',
    memStarted: 'Soul Memory: анализирую последние события…',
    memSumChar: 'память персонажа',
    memSumUser: 'профиль пользователя',
    memSumTopics: 'топики ({n})',
    memSumTopicOne: 'топик «{name}»',
    memSumDiary: 'дневник',
    memNoChange: 'Soul Memory: в последних событиях нет значимых изменений',
    memParseFailed: 'Soul Memory: модель вернула невалидный JSON — трекер не сдвинут, будет ретрай',
    memAccumulating: 'Soul Memory: {detail}',
    memAccumDefault: 'батч ещё не накоплен',
    memError: 'Soul Memory: ошибка синхронизации — {detail}',
    memErrorDefault: 'неизвестная ошибка',
    memSkipped: 'Soul Memory: пропуск ({detail})',
    personaTitle: 'Смена персоны пользователя',
    personaLabel: 'Выберите активную персону для диалога:',
    personaChanged: 'Активная персона изменена: «{name}»',
    personaTitle2: 'Персоны',
    personaPickerSubtitle: 'Кто сейчас говорит от вашего имени',
    personaPickerSearchPh: 'Найти персону по имени или описанию…',
    personaPickerEmpty: 'Ничего не найдено',
    personaPickerEmptyHint: 'Попробуйте другой запрос или сбросьте фильтр',
    personaPickerReset: 'Сбросить',
    personaPickerManage: 'Настроить персоны',
    personaPickerCount: '{n}',
    personaPickerDefaultBadge: 'По умолч.',
    toolsOn: 'Инструменты персонажа активированы',
    toolsOff: 'Инструменты персонажа отключены',
    toolsTitle: 'AI Capabilities',
    directorPh: 'Сюжетная директива к следующему сообщению (куда повернуть сюжет или как отреагировать персонажу)...',
    personaTip: 'Сменить персону: {name}',
    memAnalyzing: 'Анализ диалога…',
    memTip: 'Зафиксировать воспоминание (Soul Memory)',
    summaryAnalyzing: 'Суммирую диалог…',
    summaryTip: 'Саммари диалога: посмотреть и сгенерировать',
    attachTip: 'Прикрепить файл: картинки, текст/код, PDF, DOCX (до 5 шт., до 15 МБ)',    messagePh: 'Напишите сообщение как {name}...',
    stopTip: 'Остановить генерацию',
    sendTip: 'Отправить сообщение (Enter)',
    directorTip: 'Сюжетная директива: прикрепится к следующему сообщению и сохранится для перегенерации',
    impersonatingTip: 'Генерация черновика…',
    impersonateTip: 'Имперсонация — черновик от лица пользователя',
    toolsTip: 'Инструменты персонажа',
    attachUnsupportedTitle: 'Вложения',
    attachUnsupported: 'Файлы пока не отправляются в текстовый чат — учитывается только текст сообщения.',
    clearLabel: 'Очистить',
    removeLabel: 'Убрать',
    attachTooLarge: 'Файл «{name}» больше 15 МБ — пропущен.',
    attachLimit: 'К сообщению можно прикрепить не больше 5 файлов.',
    attachUnsupportedType: '«{name}»: тип не поддерживается. Можно: картинки, текст/код, PDF, DOCX.',
    attachUnreadable: 'Не удалось прочитать «{name}».',
    attachEmpty: 'В «{name}» нет извлекаемого текста — пропущен.',
    attachPickerTitle: 'Выберите файлы для вложения',
    attachFilesFilter: 'Images, text, PDF, DOCX',
  },
  list: {
    deleteTitle: 'Удалить сообщение?',
    deleteText: 'Сообщение будет удалено из диалога без возможности восстановления. Удаление своей реплики также уберёт следующие за ней ответы модели, иначе она будет «помнить» удалённое.',
    deleteConfirm: 'Удалить',
    deletedTitle: 'Удалено',
    deletedMsg: 'Удалено сообщений: {n} (реплика и следующие ответы).',
    continueTitle: 'Продолжить отсюда?',
    continueText: 'Удалить все сообщения после этого ({count} шт.)? Действие нельзя отменить.',
    continueConfirm: 'Удалить',
    continueNothing: 'После этого сообщения нет других — удалять нечего.',
    imageFail: 'Не удалось сгенерировать изображение',
    imageTitle: 'Генерация изображений',
    scrollTip: 'Прокрутить к последнему сообщению',
    hiddenMore: 'скрытых — нажмите или прокрутите вверх, чтобы загрузить',
    emptyImagePrompt: 'В сообщении нет текста для генерации изображения.',
    attachDropHint: 'Отпустите файлы, чтобы прикрепить к сообщению'
  },
  bubble: {
    replayTip: 'Воспроизвести озвучку сообщения',
    synthesizingTip: 'Генерация озвучки…',
    pauseTip: 'Приостановить озвучку',
    resumeTip: 'Продолжить озвучку',
    prevVariant: 'Предыдущий вариант ответа',
    nextVariant: 'Следующий вариант ответа',
    actions: 'Действия',
    actionsFor: 'Действия с сообщением',
    copied: 'Скопировано!',
    copy: 'Копировать',
    copyFail: 'Не удалось скопировать — буфер обмена недоступен',
    retryImage: 'Повторить',
    filesTitle: 'Вложения',
    downloadFile: 'Скачать файл',
    viewFile: 'Просмотреть файл',
    toolsUsed: 'Инструменты: {n}',
    edit: 'Редактировать',
    directorLabel: 'Сюжетная директива',
    directorHint: 'Эта директива прикреплена к сообщению и снова попадёт в промпт при перегенерации ответа на него.',
    directorAdd: 'Добавить директиву',
    directorEdit: 'Изменить директиву',
    directorEditTip: 'Редактировать сюжетную директиву',
    directorRemove: 'Удалить директиву',
    directorRemoveTip: 'Удалить директиву из сообщения',
    directorPlaceholder: 'Куда направить сцену или как персонаж должен отреагировать…',
    directorSave: 'Сохранить',
    directorCancel: 'Отмена',
    about: 'О персонаже',
    speak: 'Озвучить текст',
    regen: 'Перегенерировать',
    genImage: 'Сгенерировать изображение',
    branch: 'Ветвление диалога',
    continueFrom: 'Продолжить отсюда',
    remove: 'Удалить',
    thinkingHide: '▾ ХОД МЫСЛЕЙ (скрыть)',
    thinkingShow: '▸ ХОД МЫСЛЕЙ (показать)',
    copyThought: 'Скопировать ход мыслей',
    thoughtCopied: 'Скопировано',
    copyThoughtBtn: 'Копировать мысль',
    diceTotal: 'Итог: {total}',
    diceSuccess: 'УСПЕХ',
    diceFail: 'ПРОВАЛ',
    editCancel: 'Отмена',
    editSave: 'Сохранить',
    imgCollapse: 'Свернуть изображение',
    imgExpand: 'Развернуть изображение',
    imgAlt: 'Изображение из сообщения',
    generatedAlt: 'Сгенерированная сцена',
    continuation: 'Продолжение',
  },
  budget: {
    optimal: 'Оптимально (<60%)',
    moderate: 'Умеренно (60–84%)',
    critical: 'Критично (≥85%)',
    context: 'Контекст:',
    title: 'Бюджет токенов',
    sysCard: 'Система и карта',
    persona: 'Персона',
    summary: 'Саммари',
    soulMemory: 'Soul Memory',
    activeLore: 'Активный лор',
    authorsNote: 'Заметка автора',
    state: 'Состояние',
    history: 'История чата',
    available: 'Доступно',
    reserve: 'Резерв под ответ',
    inContextA: 'В контексте:',
    inContextB: 'из',
    inContextC: 'сообщ.',
    truncated: 'Обрезано',
    inspectorHint: 'Нажмите для подробного инспектора промпта',
    summaryCovers: 'Покрывает до #{seq}',
    approxHint: 'Приблизительная оценка: блоки считаются отдельно и могут отличаться от размера полного запроса.'
  },
  ambient: {
    noTracks: 'Нет треков: положите .mp3/.wav в assets/ambient',
    folderHint: 'Папка эмбиента: assets/ambient',
    listRefreshed: 'Список треков обновлён (найдено: {n})',
    refreshList: 'Обновить список треков',
    title: 'Ambient',
    stop: 'Остановить',
    play: 'Играть',
    trackLabel: 'Звуковая атмосфера',
    loading: 'Загрузка треков…',
    emptyHint: 'Треков нет — положите .mp3/.wav в assets/ambient и нажмите «Открыть папку».',
    volume: 'Громкость',
    playing: 'Играет',
    muted: 'Выключено',
    openFolder: 'Открыть папку эмбиента',
    folderBtn: 'Папка',
    dialogTitle: 'Фоновый звук'
  },
  viz: {
    expression: 'Эмоция персонажа',
    model3d: '3D-модель персонажа',
    resizeAria: 'Изменить ширину области визуализации',
    resizeTitle: 'Потяните, чтобы изменить ширину области визуализации',
    vrmMissing: 'VRM модель не найдена',
    sowliveComing: 'SoW Live модель не выбрана',
    framing: 'Кадр',
    framingAuto: 'Авто',
    framingFull: 'В рост',
    framingBust: 'По грудь',
    framingFace: 'Лицо',
  }
};
export const enChatwidgets: ChatWidgetsTranslations = {
  input: {
    attachFiles: 'Attached files: {n}',
    attachTitle: 'Attachments',
    memSelectChar: 'Select a character first',
    memSyncForced: 'Memory updated{extra}',
    memSyncEmpty: 'Soul Memory: nothing new to record — memory is up to date',
    memStarted: 'Soul Memory: analyzing recent events…',
    memSumChar: 'character memory',
    memSumUser: 'user profile',
    memSumTopics: 'topics ({n})',
    memSumTopicOne: 'topic “{name}”',
    memSumDiary: 'diary',
    memNoChange: 'Soul Memory: no significant changes in recent events',
    memParseFailed: 'Soul Memory: model returned invalid JSON — tracker unchanged, will retry',
    memAccumulating: 'Soul Memory: {detail}',
    memAccumDefault: 'batch not accumulated yet',
    memError: 'Soul Memory: sync error — {detail}',
    memErrorDefault: 'unknown error',
    memSkipped: 'Soul Memory: skipped ({detail})',
    personaTitle: 'Switch user persona',
    personaLabel: 'Choose the active persona for the dialogue:',
    personaChanged: 'Active persona changed: \u201C{name}\u201D',
    personaTitle2: 'Personas',
    personaPickerSubtitle: 'Who is speaking as you right now',
    personaPickerSearchPh: 'Find a persona by name or description…',
    personaPickerEmpty: 'Nothing found',
    personaPickerEmptyHint: 'Try a different query or reset the filter',
    personaPickerReset: 'Reset',
    personaPickerManage: 'Manage personas',
    personaPickerCount: '{n}',
    personaPickerDefaultBadge: 'Default',
    toolsOn: 'Character tools enabled',
    toolsOff: 'Character tools disabled',
    toolsTitle: 'AI Capabilities',
    directorPh: 'Story directive for the next message (where to steer the plot or how the character should react)...',
    personaTip: 'Switch persona: {name}',
    memAnalyzing: 'Analyzing dialogue…',
    memTip: 'Commit memory (Soul Memory)',
    summaryAnalyzing: 'Summarizing dialogue…',
    summaryTip: 'Dialogue summary: view and generate',
    attachTip: 'Attach a file: images, text/code, PDF, DOCX (up to 5, up to 15 MB)',
    messagePh: 'Write a message as {name}...',
    stopTip: 'Stop generation',
    sendTip: 'Send message (Enter)',
    directorTip: 'Story directive: attached to the next message and kept for regeneration',
    impersonatingTip: 'Drafting…',
    impersonateTip: 'Impersonate — draft as the user',
    toolsTip: 'Character tools',
    attachUnsupportedTitle: 'Attachments',
    attachUnsupported: 'Files are not sent to the text chat yet — only the message text counts.',
    clearLabel: 'Clear',
    removeLabel: 'Remove',
    attachTooLarge: '“{name}” exceeds 15 MB — skipped.',
    attachLimit: 'No more than 5 files per message.',
    attachUnsupportedType: '“{name}”: unsupported type. Allowed: images, text/code, PDF, DOCX.',
    attachUnreadable: 'Could not read “{name}”.',
    attachEmpty: '“{name}” has no extractable text — skipped.',
    attachPickerTitle: 'Select files to attach',
    attachFilesFilter: 'Images, text, PDF, DOCX',
  },
  list: {
    deleteTitle: 'Delete message?',
    deleteText: 'The message will be permanently removed from the dialogue. Deleting your own turn also removes the model replies that follow it, otherwise the model keeps "remembering" the deleted text.',
    deleteConfirm: 'Delete',
    deletedTitle: 'Deleted',
    deletedMsg: 'Removed {n} messages (your turn and the following replies).',
    continueTitle: 'Continue from here?',
    continueText: 'Delete all messages after this one ({count})? This cannot be undone.',
    continueConfirm: 'Delete',
    continueNothing: 'There are no messages after this one — nothing to delete.',
    imageFail: 'Failed to generate image',
    imageTitle: 'Image generation',
    scrollTip: 'Scroll to the latest message',
    hiddenMore: 'hidden — press or scroll up to load',
    emptyImagePrompt: 'The message has no text to generate an image from.',
    attachDropHint: 'Drop files to attach them to the message'
  },
  bubble: {
    replayTip: 'Replay message voice-over',
    synthesizingTip: 'Synthesizing voice…',
    pauseTip: 'Pause voice-over',
    resumeTip: 'Resume voice-over',
    prevVariant: 'Previous response variant',
    nextVariant: 'Next response variant',
    actions: 'Actions',
    actionsFor: 'Message actions',
    copied: 'Copied!',
    copy: 'Copy',
    copyFail: 'Copy failed — clipboard unavailable',
    retryImage: 'Retry',
    filesTitle: 'Attachments',
    downloadFile: 'Download file',
    viewFile: 'View file',
    toolsUsed: 'Tools: {n}',
    edit: 'Edit',
    directorLabel: 'Story directive',
    directorHint: 'This directive is attached to the message and will be included again when the response to it is regenerated.',
    directorAdd: 'Add directive',
    directorEdit: 'Edit directive',
    directorEditTip: 'Edit the story directive',
    directorRemove: 'Remove directive',
    directorRemoveTip: 'Remove the directive from the message',
    directorPlaceholder: 'Where to steer the scene or how the character should react…',
    directorSave: 'Save',
    directorCancel: 'Cancel',
    about: 'About character',
    speak: 'Voice the text',
    regen: 'Regenerate',
    genImage: 'Generate image',
    branch: 'Branch dialogue',
    continueFrom: 'Continue from here',
    remove: 'Delete',
    thinkingHide: '▾ THINKING PROCESS (hide)',
    thinkingShow: '▸ THINKING PROCESS (show)',
    copyThought: 'Copy train of thought',
    thoughtCopied: 'Copied',
    copyThoughtBtn: 'Copy thought',
    diceTotal: 'Total: {total}',
    diceSuccess: 'SUCCESS',
    diceFail: 'FAILURE',
    editCancel: 'Cancel',
    editSave: 'Save',
    imgCollapse: 'Collapse image',
    imgExpand: 'Expand image',
    imgAlt: 'Image from the message',
    generatedAlt: 'Generated scene',
    continuation: 'Continuation',
  },
  budget: {
    optimal: 'Optimal (<60%)',
    moderate: 'Moderate (60–84%)',
    critical: 'Critical (≥85%)',
    context: 'Context:',
    title: 'Token budget',
    sysCard: 'System & Card',
    persona: 'Persona',
    summary: 'Summary',
    soulMemory: 'Soul Memory',
    activeLore: 'Active Lore',
    authorsNote: 'Author\u2019s Note',
    state: 'State',
    history: 'Chat History',
    available: 'Available',
    reserve: 'Answer reserve',
    inContextA: 'In context:',
    inContextB: 'of',
    inContextC: 'messages',
    truncated: 'Truncated',
    inspectorHint: 'Click for the detailed prompt inspector',
    summaryCovers: 'Covers up to #{seq}',
    approxHint: 'Approximate estimate: blocks are counted separately and may differ from the full request size.'
  },
  ambient: {
    noTracks: 'No tracks: drop .mp3/.wav into assets/ambient',
    folderHint: 'Ambient folder: assets/ambient',
    listRefreshed: 'Track list refreshed (found: {n})',
    refreshList: 'Refresh track list',
    title: 'Ambient',
    stop: 'Stop',
    play: 'Play',
    trackLabel: 'Soundscape track',
    loading: 'Loading tracks…',
    emptyHint: 'No tracks — drop .mp3/.wav into assets/ambient and press \u201COpen folder\u201D.',
    volume: 'Volume',
    playing: 'Playing',
    muted: 'Muted',
    openFolder: 'Open ambient folder',
    folderBtn: 'Folder',
    dialogTitle: 'Ambient Audio'
  },
  viz: {
    expression: 'Character expression',
    model3d: 'Character 3D Model',
    resizeAria: 'Resize visualization panel width',
    resizeTitle: 'Drag to resize the visualization panel',
    vrmMissing: 'VRM model not found',
    sowliveComing: 'No SoW Live model selected',
    framing: 'Frame',
    framingAuto: 'Auto',
    framingFull: 'Full',
    framingBust: 'Bust',
    framingFace: 'Face',
  }
};
