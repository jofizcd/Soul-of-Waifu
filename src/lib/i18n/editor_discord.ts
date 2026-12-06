export interface EditorDiscordTranslations {
  back: string;
  backTitle: string;
  title: string;
  subtitle: string;
  clear: string;
  clearTitle: string;
  saveToken: string;
  saved: string;
  showToken: string;
  hideToken: string;
  removeBinding: string;
  defaultBotName: string;
  activeChar: string;
  activeCharHint: string;
  badgeConnected: string;
  badgeNotConfigured: string;
  tokenLabel: string;
  tokenPh: string;
  hintPre: string;
  portalName: string;
  hintPost: string;
  infoNote: string;
  toastSection: string;
  toastNeedToken: string;
  toastTokenSaved: string;
  toastTokenCleared: string;
  startBot: string;
  stopBot: string;
  starting: string;
  statusRunning: string;
  statusStopped: string;
  statusError: string;
  statusStarting: string;
  autoStart: string;
  autoStartHint: string;
  guildsCount: string;
  bindingsTitle: string;
  bindingsHint: string;
  channelIdPh: string;
  selectChar: string;
  addBinding: string;
  noBindings: string;
  defaultCharLabel: string;
  defaultCharHint: string;
  activeCharOption: string;
  whitelistsTitle: string;
  whitelistsHint: string;
  allowedUsersLabel: string;
  allowedUsersPh: string;
  allowedGuildsLabel: string;
  allowedGuildsPh: string;
  allowedChannelsLabel: string;
  allowedChannelsPh: string;
  cooldownLabel: string;
  rpcTitle: string;
  rpcDesc: string;
  toastStarted: string;
  toastStopped: string;
  tabSettings: string;
  tabExplorer: string;
  refreshData: string;
  refreshing: string;
  selectGuild: string;
  selectChannel: string;
  selectMember: string;
  guildsTitle: string;
  channelsTitle: string;
  membersTitle: string;
  noGuildsFound: string;
  noChannelsFound: string;
  noMembersFound: string;
  noMessages: string;
  clearHistory: string;
  sendMessagePh: string;
  send: string;
  toastHistoryCleared: string;
  manualSendAs: string;
  boundTo: string;
  notBound: string;
  noActiveChannel: string;
  quickPickHint: string;
  manualInputToggle: string;
  onlineBadge: string;
  offlineBadge: string;
  addWhitelistMember: string;
  addWhitelistGuild: string;
  addWhitelistChannel: string;
  whitelistServerSelect: string;
  addMemberBtn: string;
  addGuildBtn: string;
  addChannelBtn: string;
}
export const ruEditorDiscord: EditorDiscordTranslations = {
  back: 'Назад',
  backTitle: 'Вернуться к списку редакторов',
  title: 'Discord Gateway',
  subtitle: 'Интеграция персонажей в Discord',
  clear: 'Очистить',
  clearTitle: 'Очистить токен',
  saveToken: 'Сохранить настройки',
  saved: 'Сохранено!',
  showToken: 'Показать',
  hideToken: 'Скрыть',
  removeBinding: 'Удалить привязку',
  defaultBotName: 'Discord Бот',
  activeChar: 'Активный персонаж: {name}',
  activeCharHint: 'Этот персонаж будет отвечать на сообщения в чатах Discord по умолчанию',
  badgeConnected: 'Онлайн',
  badgeNotConfigured: 'Не запущен',
  tokenLabel: 'Токен Discord-бота',
  tokenPh: 'Вставьте токен вашего Discord-бота из Discord Developer Portal...',
  hintPre: 'Создайте бота на ',
  portalName: 'Discord Developer Portal',
  hintPost: ', включите Message Content Intent и скопируйте токен бота сюда.',
  infoNote: 'Шлюз Discord связывает контекст Soul of Waifu с ботом. Персонажи помнят свою личность, сценарий и лорбуки при общении на сервере. Управление шлюзом работает напрямую через ядро v3.',
  toastSection: 'Discord Gateway',
  toastNeedToken: 'Вставьте токен Discord-бота',
  toastTokenSaved: 'Настройки Discord-бота сохранены',
  toastTokenCleared: 'Токен удалён',
  startBot: 'Запустить бота',
  stopBot: 'Остановить бота',
  starting: 'Запуск…',
  statusRunning: 'Бот активен',
  statusStopped: 'Бот остановлен',
  statusError: 'Ошибка подключения',
  statusStarting: 'Подключение…',
  autoStart: 'Автозапуск бота',
  autoStartHint: 'Автоматически запускать Discord-бота при старте Soul of Waifu',
  guildsCount: 'Подключено серверов: {count}',
  bindingsTitle: 'Привязка каналов к персонажам',
  bindingsHint: 'Назначьте разных персонажей на определенные каналы Discord',
  channelIdPh: 'ID канала Discord (например: 123456789012345678)...',
  selectChar: 'Выберите персонажа',
  addBinding: 'Привязать канал',
  noBindings: 'Нет индивидуальных привязок. Все каналы используют персонажа по умолчанию.',
  defaultCharLabel: 'Персонаж по умолчанию',
  defaultCharHint: 'Используется для каналов и личных сообщений без персональной привязки',
  activeCharOption: '★ Текущий активный персонаж',
  whitelistsTitle: 'Списки доступа и безопасность',
  whitelistsHint: 'Ограничьте доступ к боту по ID пользователей, серверов и каналов (через запятую или выберите из списка)',
  allowedUsersLabel: 'Разрешенные пользователи (Whitelist Users)',
  allowedUsersPh: 'Например: 123456789, 987654321 (пусто = доступны все)',
  allowedGuildsLabel: 'Разрешенные серверы',
  allowedGuildsPh: 'Например: 1122334455 (пусто = любые серверы)',
  allowedChannelsLabel: 'Разрешенные каналы',
  allowedChannelsPh: 'Например: 5566778899 (пусто = любые каналы)',
  cooldownLabel: 'Задержка от спама (кулдаун на пользователя, сек)',
  rpcTitle: 'Discord Rich Presence',
  rpcDesc: 'Отображать активность в профиле Discord',
  toastStarted: 'Discord-бот успешно запущен',
  toastStopped: 'Discord-бот остановлен',
  tabSettings: 'Настройки и Доступ',
  tabExplorer: 'Серверы и Диалоги',
  refreshData: 'Обновить данные',
  refreshing: 'Загрузка…',
  selectGuild: 'Выберите сервер',
  selectChannel: 'Выберите канал',
  selectMember: 'Выберите участника',
  guildsTitle: 'Серверы',
  channelsTitle: 'Каналы',
  membersTitle: 'Участники',
  noGuildsFound: 'Бот пока не добавлен ни на один сервер.',
  noChannelsFound: 'Каналы не найдены.',
  noMembersFound: 'Участники не найдены.',
  noMessages: 'В этом канале пока нет сообщений.',
  clearHistory: 'Очистить историю',
  sendMessagePh: 'Напишите сообщение в канал Discord…',
  send: 'Отправить',
  toastHistoryCleared: 'История сообщений канала очищена',
  manualSendAs: 'Отправка от лица: {name}',
  boundTo: 'Привязан: {char}',
  notBound: 'По умолчанию ({char})',
  noActiveChannel: 'Выберите канал слева для просмотра сообщений',
  quickPickHint: 'Выберите из списка подключенного бота или введите ID вручную',
  manualInputToggle: 'Ввести ID вручную',
  onlineBadge: 'Онлайн',
  offlineBadge: 'Офлайн',
  addWhitelistMember: 'Добавить выбранного участника в вайтлист',
  addWhitelistGuild: 'Добавить выбранный сервер в вайтлист',
  addWhitelistChannel: 'Добавить выбранный канал в вайтлист',
  whitelistServerSelect: 'Сервер для выбора участников и каналов:',
  addMemberBtn: 'Добавить участника',
  addGuildBtn: 'Добавить сервер',
  addChannelBtn: 'Добавить канал',
};
export const enEditorDiscord: EditorDiscordTranslations = {
  back: 'Back',
  backTitle: 'Back to the editors list',
  title: 'Discord Gateway',
  subtitle: 'Character integration in Discord',
  clear: 'Clear',
  clearTitle: 'Clear token',
  saveToken: 'Save Settings',
  saved: 'Saved!',
  showToken: 'Show',
  hideToken: 'Hide',
  removeBinding: 'Remove binding',
  defaultBotName: 'Discord Bot',
  activeChar: 'Active character: {name}',
  activeCharHint: 'This character will reply to messages in Discord chats by default',
  badgeConnected: 'Online',
  badgeNotConfigured: 'Not running',
  tokenLabel: 'Discord bot token',
  tokenPh: 'Paste your Discord bot token from the Discord Developer Portal...',
  hintPre: 'Create a bot at ',
  portalName: 'Discord Developer Portal',
  hintPost: ', enable Message Content Intent and copy the bot token here.',
  infoNote: 'The Discord gateway connects the Soul of Waifu context to the bot. Characters remember their personality, scenario and lorebooks when chatting on servers. Runs natively in the v3 runtime.',
  toastSection: 'Discord Gateway',
  toastNeedToken: 'Paste the Discord bot token',
  toastTokenSaved: 'Discord bot settings saved',
  toastTokenCleared: 'Token removed',
  startBot: 'Start Bot',
  stopBot: 'Stop Bot',
  starting: 'Starting…',
  statusRunning: 'Bot Active',
  statusStopped: 'Bot Stopped',
  statusError: 'Connection Error',
  statusStarting: 'Connecting…',
  autoStart: 'Auto-start Bot',
  autoStartHint: 'Start the Discord bot automatically when Soul of Waifu launches',
  guildsCount: 'Connected Guilds: {count}',
  bindingsTitle: 'Channel Character Bindings',
  bindingsHint: 'Assign specific characters to specific Discord channels',
  channelIdPh: 'Discord Channel ID (e.g.: 123456789012345678)...',
  selectChar: 'Select Character',
  addBinding: 'Bind Channel',
  noBindings: 'No custom bindings. All channels use the fallback character.',
  defaultCharLabel: 'Default Character',
  defaultCharHint: 'Used for channels and direct messages without a specific binding',
  activeCharOption: '★ Current Active Character',
  whitelistsTitle: 'Access Control & Whitelists',
  whitelistsHint: 'Restrict bot access by user, server and channel IDs (comma-separated or select from list)',
  allowedUsersLabel: 'Allowed Users',
  allowedUsersPh: 'E.g.: 123456789, 987654321 (empty = allow all)',
  allowedGuildsLabel: 'Allowed Guilds',
  allowedGuildsPh: 'E.g.: 1122334455 (empty = allow any)',
  allowedChannelsLabel: 'Allowed Channels',
  allowedChannelsPh: 'E.g.: 5566778899 (empty = allow any)',
  cooldownLabel: 'Anti-spam cooldown (per-user, seconds)',
  rpcTitle: 'Discord Rich Presence',
  rpcDesc: 'Show activity in Discord profile',
  toastStarted: 'Discord bot started successfully',
  toastStopped: 'Discord bot stopped',
  tabSettings: 'Settings & Security',
  tabExplorer: 'Servers & Dialogs',
  refreshData: 'Refresh Data',
  refreshing: 'Loading…',
  selectGuild: 'Select Guild',
  selectChannel: 'Select Channel',
  selectMember: 'Select Member',
  guildsTitle: 'Servers',
  channelsTitle: 'Channels',
  membersTitle: 'Members',
  noGuildsFound: 'Bot is not connected to any servers yet.',
  noChannelsFound: 'No channels found.',
  noMembersFound: 'No members found.',
  noMessages: 'No messages in this channel yet.',
  clearHistory: 'Clear History',
  sendMessagePh: 'Send a message to this Discord channel…',
  send: 'Send',
  toastHistoryCleared: 'Channel message history cleared',
  manualSendAs: 'Sending as: {name}',
  boundTo: 'Bound to: {char}',
  notBound: 'Default ({char})',
  noActiveChannel: 'Select a channel on the left to view messages',
  quickPickHint: 'Select from connected bot list or enter ID manually',
  manualInputToggle: 'Enter ID manually',
  onlineBadge: 'Online',
  offlineBadge: 'Offline',
  addWhitelistMember: 'Add selected member to whitelist',
  addWhitelistGuild: 'Add selected server to whitelist',
  addWhitelistChannel: 'Add selected channel to whitelist',
  whitelistServerSelect: 'Server context for access lists:',
  addMemberBtn: 'Add Member',
  addGuildBtn: 'Add Server',
  addChannelBtn: 'Add Channel',
};
