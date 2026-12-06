export interface SettingsBackupGroupsTranslations {
  characters: { title: string; desc: string };
  user_data: { title: string; desc: string };
  api_keys: { title: string; desc: string };
  soul_memory: { title: string; desc: string };
  soul_stage: { title: string; desc: string };
  soul_lounge: { title: string; desc: string };
  avatars_cache: { title: string; desc: string };
  media_assets: { title: string; desc: string };
  chat_media: { title: string; desc: string };
  character_assets: { title: string; desc: string };
  sowlive_projects: { title: string; desc: string };
  ai_studio: { title: string; desc: string };
  tts_voices: { title: string; desc: string };
  stt_models: { title: string; desc: string };
}
export interface SettingsBackupTranslations {
  hero: {
    title: string;
    subtitle: string;
    selected: string;
    size: string;
    snapshots: string;
  };
  create: {
    title: string;
    recalculate: string;
    recalculateTip: string;
    defaults: string;
    defaultsTip: string;
    selectAll: string;
    clear: string;
    subtitle: string;
    mandatory: string;
    sensitive: string;
    sensitiveTip: string;
    heavy: string;
    heavyTip: string;
    targetLabel: string;
    targetTip: string;
    browse: string;
    totalSize: string;
    createBtn: string;
    buildingBtn: string;
  };
  localModelsNotice: {
    title: string;
    body: string;
    path: string;
    openFolder: string;
  };
  groups: SettingsBackupGroupsTranslations;
  restore: {
    title: string;
    subtitle: string;
    pickTitle: string;
    pickHint: string;
    pickBtn: string;
    changeFile: string;
    appVersion: string;
    schemaVersion: string;
    characters: string;
    exportedAt: string;
    contentsTitle: string;
    newerTitle: string;
    newerText: string;
    safetyTitle: string;
    safetyText: string;
    restoringBtn: string;
    restoreBtn: string;
  };
  snapshots: {
    title: string;
    retained: string;
    subtitle: string;
    empty: string;
    filesCount: string;
    rollback: string;
    delete: string;
    deleteConfirm: string;
    deletedToast: string;
    openFolder: string;
    refresh: string;
  };
  runtime: {
    backupTitle: string;
    charactersLocked: string;
    defaultsReset: string;
    sizesRecalculated: string;
    chooseSaveTitle: string;
    savePathChosen: string;
    snapshotDeleteTitle: string;
    charactersRequired: string;
    exportGathering: string;
    exportBuilding: string;
    exportSuccessStatus: string;
    exportSavedToast: string;
    exportCompleteTitle: string;
    chooseRestoreTitle: string;
    readPackFailed: string;
    packLoaded: string;
    restoreTitle: string;
    restoreConfirm: string;
    restoreReplace: string;
    restoreValidating: string;
    restoreApplying: string;
    restoreSuccessStatus: string;
    legacyMigrated: string;
    notesLine: string;
    restoreCompleteTitle: string;
    restoreCompleteText: string;
    restartNow: string;
    later: string;
    restartFailed: string;
    restartManually: string;
    rollbackTitle: string;
    rollbackConfirm: string;
    rollbackAction: string;
    rollbackDone: string;
  };
}
export const ruSettingsBackup: SettingsBackupTranslations = {
  hero: {
    title: 'Резервное копирование и миграция',
    subtitle: 'Переносимые .sowpack-пакеты и безопасное восстановление данных.',
    selected: 'Выбрано:',
    size: 'Объем:',
    snapshots: 'Снимков:'
  },
  create: {
    title: 'СОЗДАНИЕ РЕЗЕРВНОЙ КОПИИ (.SOWPACK)',
    recalculate: 'Пересчитать',
    recalculateTip: 'Пересканировать директории и обновить объем данных',
    defaults: 'По умолчанию',
    defaultsTip: 'Сбросить выбор к рекомендуемому набору',
    selectAll: 'Выбрать всё',
    clear: 'Снять всё',
    subtitle: 'Отметьте компоненты для включения в переносимый архив. Персонажи и чаты являются ядром профиля и включены обязательно.',
    mandatory: 'Обязательно',
    sensitive: 'Секреты API',
    sensitiveTip: 'Содержит приватные токены и ключи API',
    heavy: 'Большой объем',
    heavyTip: 'Может занимать большой объем дискового пространства',
    targetLabel: 'Файл назначения:',
    targetTip: 'Путь к файлу .sowpack, в который будут упакованы и сохранены выбранные данные.',
    browse: 'Обзор...',
    totalSize: 'Итоговый размер архива:',
    createBtn: 'Создать бэкап (.sowpack)',
    buildingBtn: 'Создание пакета...'
  },
  groups: {
    characters: {
      title: 'Персонажи и диалоги (Обязательно)',
      desc: 'Все карточки персонажей, ветки чатов, системные промпты, персоны пользователя и прикрепленные лорбуки'
    },
    user_data: {
      title: 'Конфигурация и интерфейс',
      desc: 'Настройки UI темы, параметры озвучки, горячие клавиши, кастомные селекторы и локальные пресеты'
    },
    api_keys: {
      title: 'API-ключи и эндпоинты',
      desc: 'Ключи OpenRouter, OpenAI, Claude, DeepSeek, Google Gemini и токены подключений'
    },
    soul_memory: {
      title: 'Soul Memory (память)',
      desc: 'Хранилище семантической долговременной памяти HNSW, граф ассоциаций фактов и векторные эмбеддинги'
    },
    soul_stage: {
      title: 'Сцены Soul Stage и память NPC',
      desc: 'Сцены текстовой ролевой игры, память NPC, состояние локаций, квесты и параметры интерактивности'
    },
    soul_lounge: {
      title: 'Комнаты Soul Lounge',
      desc: 'Групповые комнаты, история сообщений, отношения участников и саммари'
    },
    avatars_cache: {
      title: 'Кеш аватарок и превью',
      desc: 'Оптимизированные миниатюры карточек персонажей, иконки пользователей и быстрый кеш хаба'
    },
    media_assets: {
      title: 'Фоны и эмбиент-аудио',
      desc: 'Кастомные изображения фонов чатов и аудиотреки атмосферного эмбиента (.mp3, .ogg)'
    },
    chat_media: {
      title: 'Медиа чатов: картинки и вложения',
      desc: 'Сгенерированные изображения, вложения сообщений, кэш внешних картинок и озвучка'
    },
    character_assets: {
      title: 'Ассеты визуализации персонажей',
      desc: 'Модели SoW Live, статичные изображения эмоций, VRM-аватары, текстуры и параметры физики'
    },
    sowlive_projects: {
      title: 'Проекты SoW Live Studio',
      desc: 'Редактируемые проекты, слои, текстуры, версии, эмоции и движения из Studio'
    },
    ai_studio: {
      title: 'RP AI Studio: черновики и версии',
      desc: 'Черновики персонажей, лорбуков и сцен Soul Stage, история версий и настройки генерации'
    },
    tts_voices: {
      title: 'Веса движков Text-to-Speech',
      desc: 'Локальные веса движков Text-to-Speech'
    },
    stt_models: {
      title: 'Веса распознавания речи (STT)',
      desc: 'Локальные модели распознавания речи и голосовой активности (VAD)'
    }
  },
  localModelsNotice: {
    title: 'Веса локальных языковых моделей не входят в бэкап',
    body: 'Файлы .gguf занимают гигабайты, поэтому копировать их в архив бессмысленно. Если у вас есть локальные языковые модели, перенесите их самостоятельно в папку ниже — на новом компьютере положите их туда же, и программа подхватит их автоматически.',
    path: 'assets/local_llm',
    openFolder: 'Открыть папку моделей'
  },
  restore: {
    title: 'ВОССТАНОВЛЕНИЕ ДАННЫХ ИЗ АРХИВА',
    subtitle: 'Импортируйте ранее сохраненный пакет .sowpack. Перед перезаписью файлов приложение автоматически создаст страховочный снимок текущего состояния.',
    pickTitle: 'Нажмите для выбора пакета бэкапа',
    pickHint: 'Поддерживаются файлы *.sowpack и архивы *.zip',
    pickBtn: 'Выбрать файл пакета',
    changeFile: 'Сменить файл',
    appVersion: 'Версия приложения',
    schemaVersion: 'Схема пакета',
    characters: 'Персонажей',
    exportedAt: 'Дата создания',
    contentsTitle: 'Содержимое пакета:',
    newerTitle: 'Внимание: версия пакета новее приложения',
    newerText: 'Этот пакет был создан в более новой версии программы. Некоторые новые параметры могут быть проигнорированы текущей версией.',
    safetyTitle: 'Страховочный снимок перед перезаписью',
    safetyText: 'Перед распаковкой система автоматически сохраняет архив всех ваших текущих персонажей, памяти и конфигураций в директорию Backups/snapshots/. Вы в любой момент сможете откатить изменения.',
    restoringBtn: 'Восстановление файлов...',
    restoreBtn: 'Восстановить данные из пакета...'
  },
  snapshots: {
    title: 'СТРАХОВОЧНЫЕ СНИМКИ И ОТКАТ',
    retained: 'Хранится: {count}/5',
    subtitle: 'Автоматические снимки системы перед каждой операцией восстановления. Если после импорта что-то пошло не так, нажмите «Откатить» для мгновенного возврата.',
    empty: 'Страховочных снимков пока нет',
    filesCount: '{count} файлов',
    rollback: 'Откатить',
    delete: 'Удалить',
    deleteConfirm: 'Вы уверены, что хотите удалить снимок «{name}»?',
    deletedToast: 'Снимок «{name}» удален',
    openFolder: 'Открыть папку со снимками',
    refresh: 'Обновить'
  },
  runtime: {
    backupTitle: 'Бэкап',
    charactersLocked: 'Персонажи не могут быть исключены из бэкапа',
    defaultsReset: 'Сброшено к рекомендуемому набору',
    sizesRecalculated: 'Размеры категорий пересчитаны',
    chooseSaveTitle: 'Выберите путь сохранения пакета бэкапа',
    savePathChosen: 'Выбран путь: {path}',
    snapshotDeleteTitle: 'Удаление страховочного снимка',
    charactersRequired: 'Персонажи обязательны для создания архива',
    exportGathering: 'Сбор манифеста и проверка файлов...',
    exportBuilding: 'Создание .sowpack архива...',
    exportSuccessStatus: 'Бэкап успешно создан!',
    exportSavedToast: 'Бэкап сохранен: {path}',
    exportCompleteTitle: 'Бэкап готов',
    chooseRestoreTitle: 'Выберите пакет бэкапа для восстановления',
    readPackFailed: 'Не удалось прочитать пакет: {error}',
    packLoaded: 'Пакет загружен: {name}',
    restoreTitle: 'Восстановление из бэкапа',
    restoreConfirm: 'Текущие персонажи, чаты, персоны, лорбуки, сцены и память будут ЗАМЕНЕНЫ содержимым пакета.\n\nПеред перезаписью автоматически создается страховочный снимок ваших текущих данных в Backups/snapshots/.\n\nПродолжить восстановление?',
    restoreReplace: 'Да, заменить и восстановить',
    restoreValidating: 'Проверка манифеста и валидация архива...',
    restoreApplying: 'Применение пакета и создание страховочного снимка...',
    restoreSuccessStatus: 'Восстановление успешно завершено!',
    legacyMigrated: '\n\nФайлы формата 2.5.1 перенесены в структуру v3: {relocated}.\nПрименены миграции: {steps}.',
    notesLine: '\nЗамечания: {notes}',
    restoreCompleteTitle: 'Восстановление завершено',
    restoreCompleteText: 'Восстановлено файлов: {applied}.{legacy}{notes}\n\nПриложение сейчас работает со СТАРЫМИ данными в памяти. Если не перезапустить его, следующее же сохранение перезапишет восстановленные файлы прежними данными.\n\nПерезапустить сейчас?',
    restartNow: 'Перезапустить сейчас',
    later: 'Позже',
    restartFailed: 'Не удалось перезапустить приложение: {error}. Закройте и откройте его вручную, иначе восстановленные файлы будут перезаписаны.',
    restartManually: 'Восстановленные файлы будут перезаписаны, пока приложение не перезапущено. Перезапустите его вручную.',
    rollbackTitle: 'Откат к страховочному снимку',
    rollbackConfirm: 'Вы уверены, что хотите восстановить профиль из снимка «{name}»?\nЭто вернет состояние файлов на момент {date}.',
    rollbackAction: 'Откатить',
    rollbackDone: 'Откат к снимку «{name}» успешно выполнен'
  }
};
export const enSettingsBackup: SettingsBackupTranslations = {
  hero: {
    title: 'Backup & Data Migration',
    subtitle: 'Portable .sowpack bundles and safe restore with safety snapshots.',
    selected: 'Selected:',
    size: 'Size:',
    snapshots: 'Snapshots:'
  },
  create: {
    title: 'CREATE BACKUP ARCHIVE (.SOWPACK)',
    recalculate: 'Recalculate',
    recalculateTip: 'Rescan local folders and update sizes',
    defaults: 'Defaults',
    defaultsTip: 'Reset selections to recommended preset',
    selectAll: 'Select All',
    clear: 'Clear',
    subtitle: 'Select components to bundle into the portable package. Characters and dialogue logs are mandatory profile items.',
    mandatory: 'Mandatory',
    sensitive: 'Sensitive Keys',
    sensitiveTip: 'Contains private API tokens and secrets',
    heavy: 'Heavy Assets',
    heavyTip: 'May take substantial storage space',
    targetLabel: 'Target Archive File:',
    targetTip: 'Destination .sowpack archive file path to bundle and save selected data.',
    browse: 'Browse...',
    totalSize: 'Total estimated package:',
    createBtn: 'Create Backup (.sowpack)',
    buildingBtn: 'Building Package...'
  },
  groups: {
    characters: {
      title: 'Characters & dialogues (Core)',
      desc: 'All character cards, chat branches, system prompts, user personas and linked lorebooks'
    },
    user_data: {
      title: 'Configuration & preferences',
      desc: 'UI theme, TTS settings, keybindings, custom selectors and local presets'
    },
    api_keys: {
      title: 'API keys & endpoints',
      desc: 'OpenRouter, OpenAI, Claude, DeepSeek, Google Gemini keys and service credentials'
    },
    soul_memory: {
      title: 'Soul Memory (cognitive)',
      desc: 'HNSW semantic long-term memory store, associative fact graph and vector embeddings'
    },
    soul_stage: {
      title: 'Soul Stage scenes & NPC memory',
      desc: 'Text RPG scenes, NPC state memory, world locations, quest logs and interactive scripts'
    },
    soul_lounge: {
      title: 'Soul Lounge rooms',
      desc: 'Group rooms, message history, participant relations and summaries'
    },
    avatars_cache: {
      title: 'Avatars & card thumbs cache',
      desc: 'Optimized character card thumbnails, user avatar icons and hub cache'
    },
    media_assets: {
      title: 'Backgrounds & ambient audio',
      desc: 'Custom chat wallpapers and ambient soundscape audio files (.mp3, .ogg)'
    },
    chat_media: {
      title: 'Chat media: images & attachments',
      desc: 'Generated images, message attachments, external image cache and TTS audio'
    },
    character_assets: {
      title: 'Character visualization assets',
      desc: 'SoW Live models, static emotion images, VRM 3D avatars, textures and physics definitions'
    },
    sowlive_projects: {
      title: 'SoW Live Studio projects',
      desc: 'Editable projects, layers, textures, versions, emotions and motions from Studio'
    },
    ai_studio: {
      title: 'RP AI Studio drafts & versions',
      desc: 'Character, lorebook, and Soul Stage scene drafts, version history, and generation settings'
    },
    tts_voices: {
      title: 'Text-to-Speech weights',
      desc: 'Local TTS packages'
    },
    stt_models: {
      title: 'Speech recognition weights (STT)',
      desc: 'Local speech recognition and voice activity (VAD) models'
    }
  },
  localModelsNotice: {
    title: 'Local language model weights are not part of a backup',
    body: 'GGUF files run to gigabytes, so copying them into the archive is pointless. If you use local language models, move them over yourself into the folder below — on the new machine put them in the same place and the app will pick them up automatically.',
    path: 'assets/local_llm',
    openFolder: 'Open models folder'
  },
  restore: {
    title: 'RESTORE DATA FROM PACKAGE',
    subtitle: 'Import a previously exported .sowpack package. Before replacing existing files, an automatic safety snapshot will be recorded.',
    pickTitle: 'Click to select a backup package',
    pickHint: 'Supports *.sowpack bundles and *.zip archives',
    pickBtn: 'Select Package File',
    changeFile: 'Change File',
    appVersion: 'App Version',
    schemaVersion: 'Schema Version',
    characters: 'Characters',
    exportedAt: 'Exported At',
    contentsTitle: 'Package Components:',
    newerTitle: 'Warning: Newer package version',
    newerText: 'This archive was created in a newer release of Soul of Waifu. Some novel parameters may not be recognized.',
    safetyTitle: 'Pre-Restore Safety Snapshot Guarantee',
    safetyText: 'Before writing any files, an archive of your active characters, memories, and settings is preserved in Backups/snapshots/. You can revert anytime with one click.',
    restoringBtn: 'Restoring files...',
    restoreBtn: 'Restore Data from Package...'
  },
  snapshots: {
    title: 'SAFETY SNAPSHOTS & ROLLBACK',
    retained: 'Retained: {count}/5',
    subtitle: 'Snapshots captured automatically prior to each restore operation. If an import causes issues, click "Rollback" to revert immediately.',
    empty: 'No safety snapshots recorded yet',
    filesCount: '{count} files',
    rollback: 'Rollback',
    delete: 'Delete',
    deleteConfirm: 'Are you sure you want to delete snapshot "{name}"?',
    deletedToast: 'Snapshot "{name}" deleted',
    openFolder: 'Open snapshots folder',
    refresh: 'Refresh'
  },
  runtime: {
    backupTitle: 'Backup',
    charactersLocked: 'Characters cannot be excluded from a backup',
    defaultsReset: 'Reset to recommended defaults',
    sizesRecalculated: 'Category sizes recalculated',
    chooseSaveTitle: 'Choose Save Path for Backup Package',
    savePathChosen: 'Save path chosen: {path}',
    snapshotDeleteTitle: 'Delete Safety Snapshot',
    charactersRequired: 'Characters are required for backup',
    exportGathering: 'Gathering manifest & validating files...',
    exportBuilding: 'Building .sowpack archive...',
    exportSuccessStatus: 'Backup created successfully!',
    exportSavedToast: 'Backup saved: {path}',
    exportCompleteTitle: 'Backup Complete',
    chooseRestoreTitle: 'Select Backup Package to Restore',
    readPackFailed: 'Could not read the package: {error}',
    packLoaded: 'Package inspected: {name}',
    restoreTitle: 'Restore from Backup',
    restoreConfirm: 'Your current characters, personas, lorebooks, scenes and memories will be REPLACED by the package contents.\n\nAn automatic safety snapshot will be created in Backups/snapshots/ before anything is overwritten.\n\nContinue with restore?',
    restoreReplace: 'Yes, Replace & Restore',
    restoreValidating: 'Validating package archive & manifest...',
    restoreApplying: 'Applying backup package & creating safety snapshot...',
    restoreSuccessStatus: 'Restore successfully completed!',
    legacyMigrated: '\n\nLegacy 2.5.1 files relocated into the v3 tree: {relocated}.\nMigrations applied: {steps}.',
    notesLine: '\nNotes: {notes}',
    restoreCompleteTitle: 'Restore Complete',
    restoreCompleteText: 'Files restored: {applied}.{legacy}{notes}\n\nThe app is still running with the OLD data in memory. Without a restart the next save will overwrite the restored files with the stale copy.\n\nRestart now?',
    restartNow: 'Restart Now',
    later: 'Later',
    restartFailed: 'Could not restart the app: {error}. Close and reopen it manually, otherwise the restored files will be overwritten.',
    restartManually: 'Restored files will be overwritten until the app is restarted. Please restart it manually.',
    rollbackTitle: 'Rollback to Safety Snapshot',
    rollbackConfirm: 'Are you sure you want to rollback to snapshot "{name}"?\nThis will revert files to the state as of {date}.',
    rollbackAction: 'Rollback',
    rollbackDone: 'Rolled back to snapshot "{name}"'
  }
};
