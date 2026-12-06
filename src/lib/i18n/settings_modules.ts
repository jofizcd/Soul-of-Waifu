export interface SettingsModulesTranslations {
  hero: {
    title: string;
    description: string;
  };
  webServer: {
    title: string;
    subtitle: string;
    sectionHeader: string;
    portLabel: string;
    portTooltip: string;
    badgeOnline: string;
    badgeStopped: string;
    statusRunning: string;
    statusStopped: string;
    start: string;
    stop: string;
    openBrowser: string;
    copyLink: string;
    linkCopied: string;
    regenerate: string;
    regenerateTooltip: string;
    stableHint: string;
    qrTitle: string;
    qrHint: string;
    ready: string;
    copyHint: string;
    localUrlLabel: string;
    otherIpsLabel: string;
    troubleshootTitle: string;
    troubleshootSameWifi: string;
    troubleshootVpn: string;
    troubleshootFirewall: string;
    troubleshootProxy: string;
  };
  ambient: {
    header: string;
    enableLabel: string;
    enableTooltip: string;
    trackLabel: string;
    trackTooltip: string;
    refreshTooltip: string;
    volumeLabel: string;
    volumeTooltip: string;
    openFolder: string;
  };
  emotionBody: {
    header: string;
    description: string;
    enableLabel: string;
    enableTooltip: string;
    strengthLabel: string;
    strengthTooltip: string;
  };
  cognitive: {
    header: string;
    enableTitle: string;
    enableSubtitle: string;
    enableTooltip: string;
    partsLabel: string;
    partCharacter: string;
    partCharacterHint: string;
    partUser: string;
    partUserHint: string;
    partTopics: string;
    partTopicsHint: string;
    partReflection: string;
    partReflectionHint: string;
    partReflectionNeedsTopics: string;
    partDiary: string;
    partDiaryHint: string;
    batchLabel: string;
    batchTooltip: string;
    batchAria: string;
    diaryModeLabel: string;
    diaryModeTooltip: string;
    diaryModeAlways: string;
    diaryModeMeaningful: string;
    summaryToggle: string;
    summaryTooltip: string;
    summaryLabel: string;
    summaryAria: string;
  };
  toast: {
    webBridgeTitle: string;
    ambientTitle: string;
    serverStarted: string;
    serverStopped: string;
    serverToggleError: string;
    openingBrowser: string;
    linkCopied: string;
    tokenRegenerated: string;
    tokenRegenerateError: string;
    tracksRefreshed: string;
    folderOpened: string;
    folderPath: string;
  };
  subModules: {
    title: string;
    subtitle: string;
  };
}
export const ruSettingsModules: SettingsModulesTranslations = {
  hero: {
    title: 'Модули SoW',
    description: 'Управление и настройка всех модулей Soul of Waifu'
  },
  webServer: {
    title: 'Локальный веб-сервер',
    subtitle: 'Беспроводное подключение смартфона или планшета к персонажу по домашней сети Wi-Fi',
    sectionHeader: 'СЕРВЕР ВЕБ-ИНТЕРФЕЙСА',
    portLabel: 'Сетевой порт сервера:',
    portTooltip: 'Сетевой TCP-порт для входящих подключений веб-интерфейса (по умолчанию 8000). Изменение порта доступно, когда сервер остановлен.',
    badgeOnline: 'СЕРВЕР ЗАПУЩЕН',
    badgeStopped: 'ОСТАНОВЛЕН',
    statusRunning: 'Статус: Работает на порту {port}',
    statusStopped: 'Статус: Остановлен',
    start: 'Запустить сервер',
    stop: 'Остановить сервер',
    openBrowser: 'В браузере',
    copyLink: 'Скопировать мобильную ссылку',
    linkCopied: 'Ссылка скопирована!',
    regenerate: 'Обновить ключ',
    regenerateTooltip: 'Создать новый ключ доступа. Старая ссылка перестанет работать — скопируйте новую.',
    stableHint: 'Ссылка постоянная: ключ сохраняется и не меняется при перезапусках. Обновляйте ключ, только если ссылка попала не в те руки.',
    qrTitle: 'QR-код для входа с телефона',
    qrHint: 'Наведите камеру телефона — ссылка откроется сама',
    ready: 'Веб-сервер Soul of Waifu готов к приёму соединений в локальной сети',
    copyHint: 'Скопируйте ссылку кнопкой выше и откройте её в браузере любого устройства - вы попадёте в веб-интерфейс Soul of Waifu и сможете продолжить общение с персонажами вне основного клиента.',
    localUrlLabel: 'Локальный URL:',
    otherIpsLabel: 'Если не открылось — попробуйте другой IP:',
    troubleshootTitle: 'Телефон не открывает? Проверьте:',
    troubleshootSameWifi: 'Телефон и компьютер в одной Wi-Fi сети (компьютер по кабелю — тоже ок, лишь бы роутер один).',
    troubleshootVpn: 'VPN на телефоне ВЫКЛЮЧЕН — иначе весь трафик уходит в туннель и домашние IP недоступны.',
    troubleshootFirewall: 'Брандмауэр Windows разрешает входящие на этот порт (частная сеть). Иначе возникнет ситуация, где на ПК открывается, а с телефона - либо отклонение соединения, либо вечная загрузка.',
    troubleshootProxy: 'Прокси на телефоне выключен для локальных адресов (иначе локальный IP уходит в прокси и режется).'
  },
  ambient: {
    header: 'ЗВУКОВОЙ ЭМБИЕНТ',
    enableLabel: 'Включать звуковой эмбиент по умолчанию',
    enableTooltip: 'Автоматически включать фоновый атмосферный эмбиент при заходе в чат с персонажем.',
    trackLabel: 'Трек по умолчанию:',
    trackTooltip: 'Фоновый звуковой трек, автоматически запускаемый при входе в чат с персонажем.',
    refreshTooltip: 'Обновить список аудио-треков',
    volumeLabel: 'Громкость по умолчанию:',
    volumeTooltip: 'Громкость воспроизведения фонового атмосферного эмбиента (0-100%).',
    openFolder: 'Открыть папку эмбиента (Добавить свои аудио)'
  },
  emotionBody: {
    header: 'ЭМОЦИИ ТЕЛА',
    description: 'Осанка, наклоны и жесты под эмоцию — только на моделях с костями.',
    enableLabel: 'Включить анимацию эмоций тела',
    enableTooltip: 'Персонаж с размеченным скелетом будет менять осанку, наклон головы и жесты рук под эмоцию. Работает только на моделях SoW Live с костями.',
    strengthLabel: 'Сила анимации:',
    strengthTooltip: 'Насколько выраженно тело реагирует на эмоцию. 100% — базовый уровень, 150% — подчёркнутая пластика.'
  },
  cognitive: {
    header: 'КОГНИТИВНАЯ АРХИТЕКТУРА',
    enableTitle: 'Включить Soul Memory (Агентная долгосрочная память)',
    enableSubtitle: 'Динамический эмоциональный срез, RAG-топики и хронологический дневник',
    enableTooltip: 'Персонаж будет помнить вас, ваши разговоры и обещания даже спустя недели. Без этого он видит только последние сообщения и забывает все, что было раньше.',
    partsLabel: 'Что генерировать:',
    partCharacter: 'Психология персонажа',
    partCharacterHint: 'Патч MEMORY.md: эмоции, цели, идентичность',
    partUser: 'Профиль пользователя',
    partUserHint: 'Патч USER.md: доверие, привычки, обещания',
    partTopics: 'Топики эпизодов',
    partTopicsHint: 'Архивист пишет файлы эпизодов и знаний',
    partReflection: 'Рефлексия',
    partReflectionHint: 'Выводы о динамике в топик reflections',
    partReflectionNeedsTopics: 'Требует включенные топики',
    partDiary: 'Тайный дневник',
    partDiaryHint: 'Запись от первого лица по итогам прогона',
    batchLabel: 'Интервал сообщений:',
    batchTooltip: 'Как часто персонаж осмысливает разговор и записывает важное в память. Например, 5 значит каждые пять сообщений. Поставьте 0, и память будет обновляться только когда вы сами нажмете «Осмыслить сейчас».',
    batchAria: 'Интервал сообщений',
    diaryModeLabel: 'Режим дневника:',
    diaryModeTooltip: '«Всегда» значит запись после каждого осмысления. «Только значимое» значит запись, только если случилось что-то важное: ссора, признание, обещание. Если долго ничего важного нет, запись все равно появится после третьего пропуска.',
    diaryModeAlways: 'Дневник всегда (каждый прогон)',
    diaryModeMeaningful: 'Дневник только о значимом',
    summaryToggle: 'Авто-суммаризация',
    summaryTooltip: 'Определяет интервал сообщений, после которого генерируется сжатая выжимка контекста диалога.',
    summaryLabel: 'Интервал сообщений:',
    summaryAria: 'Интервал сообщений'
  },
  toast: {
    webBridgeTitle: 'WebBridge',
    ambientTitle: 'Ambient',
    serverStarted: 'Локальный веб-сервер успешно запущен на порту {port}',
    serverStopped: 'Локальный веб-сервер остановлен',
    serverToggleError: 'Ошибка при переключении веб-сервера',
    openingBrowser: 'Открываем веб-интерфейс в браузере',
    linkCopied: 'Мобильная ссылка скопирована в буфер обмена!',
    tokenRegenerated: 'Ключ доступа обновлён — скопируйте новую ссылку',
    tokenRegenerateError: 'Не удалось обновить ключ доступа',
    tracksRefreshed: 'Список треков эмбиента обновлен (найдено: {count})',
    folderOpened: 'Папка эмбиента открыта: {path}',
    folderPath: 'Папка эмбиента: assets/ambient'
  },
  subModules: {
    title: 'Дополнительные модули',
    subtitle: 'Настройка фонового звукового эмбиента и когнитивной архитектуры Soul Memory'
  }
};
export const enSettingsModules: SettingsModulesTranslations = {
  hero: {
    title: 'SoW Modules',
    description: 'Manage and configure all Soul of Waifu modules.'
  },
  webServer: {
    title: 'Local Web Server',
    subtitle: 'Wireless smartphone / tablet connection to your character over home Wi-Fi',
    sectionHeader: 'WEB INTERFACE SERVER',
    portLabel: 'Server Network Port:',
    portTooltip: 'Network TCP port for incoming web interface connections (default 8000). Port change is available when server is stopped.',
    badgeOnline: 'ONLINE :{port}',
    badgeStopped: 'STOPPED',
    statusRunning: 'Status: Running on port {port}',
    statusStopped: 'Status: Stopped',
    start: 'Start Server',
    stop: 'Stop Server',
    openBrowser: 'Open in Browser',
    copyLink: 'Copy Mobile Link',
    linkCopied: 'Link Copied!',
    regenerate: 'Rotate key',
    regenerateTooltip: 'Generate a new access key. The old link stops working — copy the new one.',
    stableHint: 'The link is permanent: the key is stored and survives restarts. Rotate it only if the link leaked.',
    qrTitle: 'QR code for phone login',
    qrHint: 'Point your phone camera — the link opens itself',
    ready: 'WebBridge server is ready for local connections',
    copyHint: 'Copy the link with the button above and open it in your phone browser to reach the same character.',
    localUrlLabel: 'Local URL:',
    otherIpsLabel: 'If it does not open — try another IP:',
    troubleshootTitle: 'Phone cannot open it? Check:',
    troubleshootSameWifi: 'Phone and PC are on the same Wi-Fi network (PC on cable is fine too, as long as it is the same router).',
    troubleshootVpn: 'VPN on the phone is OFF — otherwise all traffic goes into the tunnel and home IPs are unreachable.',
    troubleshootFirewall: 'Windows Firewall allows inbound traffic on this port (private network). Symptom: opens on PC, but the phone gets “refused” or loads forever.',
    troubleshootProxy: 'Proxy on the phone is off for local addresses (otherwise the local IP goes to the proxy and gets cut).'
  },
  ambient: {
    header: 'AMBIENT AUDIO',
    enableLabel: 'Enable Ambient Audio by default',
    enableTooltip: 'Automatically start background ambient audio upon entering a chat with a character.',
    trackLabel: 'Default Track:',
    trackTooltip: 'Default ambient background track automatically played upon entering chat.',
    refreshTooltip: 'Refresh audio tracks list',
    volumeLabel: 'Default Volume:',
    volumeTooltip: 'Default background ambient audio playback volume (0-100%).',
    openFolder: 'Open Ambient Folder (Add your own audio)'
  },
  emotionBody: {
    header: 'BODY EMOTIONS',
    description: 'Posture, head tilt and hand gestures driven by emotion — rigged models only.',
    enableLabel: 'Enable body emotion animation',
    enableTooltip: 'Characters with a rigged skeleton change posture, head tilt and hand gestures with their emotion. Works only on SoW Live models with bones.',
    strengthLabel: 'Animation strength:',
    strengthTooltip: 'How strongly the body reacts to emotion. 100% is the baseline, 150% is exaggerated body language.'
  },
  cognitive: {
    header: 'COGNITIVE ARCHITECTURE',
    enableTitle: 'Enable Soul Memory (Agentic Long-Term Memory)',
    enableSubtitle: 'Dynamic emotional snapshots, episodic RAG topics and chronological diary',
    enableTooltip: 'The character will remember you, your conversations and promises even weeks later. Without this, they only see the last messages and forget everything from before.',
    partsLabel: 'Generate:',
    partCharacter: 'Character psychology',
    partCharacterHint: 'MEMORY.md patch: emotions, drives, identity',
    partUser: 'User profile',
    partUserHint: 'USER.md patch: trust, habits, promises',
    partTopics: 'Episode topics',
    partTopicsHint: 'Archivist writes episode and knowledge files',
    partReflection: 'Reflection',
    partReflectionHint: 'Dynamic insights into the reflections topic',
    partReflectionNeedsTopics: 'Requires episode topics',
    partDiary: 'Secret diary',
    partDiaryHint: 'First-person entry summarizing the run',
    batchLabel: 'Message interval:',
    batchTooltip: 'How often the character reflects on the conversation and writes important things to memory. For example, 5 means every five messages. Set 0 and memory will only update when you press “Reflect now” yourself.',
    batchAria: 'Message interval',
    diaryModeLabel: 'Diary mode:',
    diaryModeTooltip: '“Always” writes an entry after every reflection. “Meaningful only” writes one only when something important happened: a fight, a confession, a promise. If nothing important happens for a while, an entry still appears after the third skip.',
    diaryModeAlways: 'Diary always (every run)',
    diaryModeMeaningful: 'Diary for meaningful events only',
    summaryToggle: 'Auto-Summarization',
    summaryTooltip: 'This setting allows you to specify the number of messages after which a summary of your chat will be generated.',
    summaryLabel: 'Interval:',
    summaryAria: 'Message interval'
  },
  toast: {
    webBridgeTitle: 'WebBridge',
    ambientTitle: 'Ambient',
    serverStarted: 'Local WebBridge started on port {port}',
    serverStopped: 'Local WebBridge stopped',
    serverToggleError: 'Failed to toggle web server',
    openingBrowser: 'Opening web client in browser',
    linkCopied: 'Mobile pairing link copied to clipboard!',
    tokenRegenerated: 'Access key rotated — copy the new link',
    tokenRegenerateError: 'Failed to rotate access key',
    tracksRefreshed: 'Ambient audio tracks refreshed (found: {count})',
    folderOpened: 'Ambient folder opened: {path}',
    folderPath: 'Ambient folder: assets/ambient'
  },
  subModules: {
    title: 'Sub-Modules',
    subtitle: 'Background ambient atmosphere & cognitive Soul Memory architecture'
  }
};
