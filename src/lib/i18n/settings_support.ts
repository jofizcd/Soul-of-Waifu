export interface SettingsSupportTranslations {
  hero: {
    title: string;
    subtitle: string;
  };
  updates: {
    title: string;
    checkBtn: string;
    checking: string;
    upToDate: string;
    unsupported: string;
    availableTitle: string;
    availableText: string;
    downloadBtn: string;
    downloading: string;
    readyTitle: string;
    readyText: string;
    restartBtn: string;
    laterBtn: string;
    errorTitle: string;
    errorText: string;
    notesTitle: string;
    signed: string;
  };
  report: {
    title: string;
    subtitle: string;
    generateBtn: string;
    generating: string;
    previewTitle: string;
    copyBtn: string;
    copiedBtn: string;
    discordBtn: string;
    privacyTitle: string;
    privacyText: string;
    redactedTitle: string;
    redactedText: string;
    empty: string;
  };
}
export const ruSettingsSupport: SettingsSupportTranslations = {
  hero: {
    title: 'Обновления и поддержка',
    subtitle: 'Проверка обновлений программы и блок для отчёта о проблеме'
  },
  updates: {
    title: 'Обновления',
    checkBtn: 'Проверить обновления',
    checking: 'Проверяем...',
    upToDate: 'У вас последняя версия',
    unsupported: 'Обновления доступны только в собранном приложении',
    availableTitle: 'Доступно обновление',
    availableText: 'Нажмите «Скачать и установить»: программа загрузит обновление и предложит перезапуститься. Данные и настройки сохранятся.',
    downloadBtn: 'Скачать и установить',
    downloading: 'Скачиваем обновление...',
    readyTitle: 'Обновление готово',
    readyText: 'Перезапустите программу, чтобы изменения вступили в силу.',
    restartBtn: 'Перезапустить сейчас',
    laterBtn: 'Позже',
    errorTitle: 'Не удалось проверить обновления',
    errorText: 'Это обычно значит, что нет связи с GitHub. Попробуйте позже.',
    notesTitle: 'Что изменилось',
    signed: 'Вышло новое обновление. Рекомендуем установить.'
  },
  report: {
    title: 'Сообщить о проблеме',
    subtitle: 'Собирает версию, систему и последние строки логов в один блок для Discord.',
    generateBtn: 'Собрать отчёт',
    generating: 'Собираем...',
    previewTitle: 'Что уйдёт в сообщение',
    copyBtn: 'Скопировать',
    copiedBtn: 'Скопировано',
    discordBtn: 'Открыть Discord',
    privacyTitle: 'Что НЕ попадает в отчёт',
    privacyText: 'Тексты сообщений, имена персонажей, названия сцен и сессий, содержимое настроек и ключи API. Ничего из этого не собирается.',
    redactedTitle: 'Дополнительно удалено из логов',
    redactedText: 'Имена персонажей в скобках, абсолютные пути и имена файлов.',
    empty: 'Отчёт ещё не собран. Нажмите «Собрать отчёт».'
  }
};
export const enSettingsSupport: SettingsSupportTranslations = {
  hero: {
    title: 'Updates & Support',
    subtitle: 'Program update checks and the problem report block'
  },
  updates: {
    title: 'Updates',
    checkBtn: 'Check for updates',
    checking: 'Checking...',
    upToDate: 'You are on the latest version',
    unsupported: 'Updates are only available in the packaged app',
    availableTitle: 'Update available',
    availableText: 'Press "Download and install": the app will download the update and ask you to restart. Your data and settings are kept.',
    downloadBtn: 'Download and install',
    downloading: 'Downloading update...',
    readyTitle: 'Update ready',
    readyText: 'Restart the app for the changes to take effect.',
    restartBtn: 'Restart now',
    laterBtn: 'Later',
    errorTitle: 'Could not check for updates',
    errorText: 'This usually means no connection to GitHub. Try again later.',
    notesTitle: 'What changed',
    signed: 'A new update is out. We recommend installing it.'
  },
  report: {
    title: 'Report a problem',
    subtitle: 'Collects the version, the system and the last log lines into one block for Discord.',
    generateBtn: 'Build report',
    generating: 'Collecting...',
    previewTitle: 'What goes into the message',
    copyBtn: 'Copy',
    copiedBtn: 'Copied',
    discordBtn: 'Open Discord',
    privacyTitle: 'What is NOT included',
    privacyText: 'Message text, character names, scene and session names, settings contents and API keys. None of it is collected.',
    redactedTitle: 'Additionally removed from the logs',
    redactedText: 'Character names in parentheses, absolute paths and file names.',
    empty: 'No report yet. Press "Build report".'
  }
};
