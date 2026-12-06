export interface ModalCharacterDetailTranslations {
  characterBadge: string;
  noCreatorNotes: string;
  configuration: string;
  tabs: {
    identity: string;
    scenario: string;
    examples: string;
    chats: string;
    actions: string;
  };
  tabTitles: {
    identity: string;
    scenario: string;
    examples: string;
    chats: string;
    actions: string;
  };
  messagesPill: string;
  closeAria: string;
  sections: {
    description: string;
    personality: string;
    firstMessage: string;
    scenario: string;
    exampleMessages: string;
    alternateGreetings: string;
  };
  chatsTab: {
    newChatBtn: string;
    noChats: string;
    defaultChatName: string;
    messagesCount: string;
    currentBadge: string;
    deleteAria: string;
  };
  actionsTab: {
    openChat: string;
    call3dMode: string;
    voiceSettings: string;
    expressions: string;
    editCharacter: string;
    duplicateCharacter: string;
    conversationMethod: string;
    removeFromFolder: string;
    moveToFolder: string;
    exportCard: string;
    deleteCharacter: string;
  };
  prompts: {
    newChatTitle: string;
    newChatPrompt: string;
    newChatPlaceholder: string;
    newChatCreate: string;
    newChatCancel: string;
    deleteChatTitle: string;
    deleteChatConfirm: string;
    deleteChatConfirmBtn: string;
    deleteChatCancelBtn: string;
    moveFolderTitle: string;
    moveFolderPromptInFolder: string;
    moveFolderPromptGeneral: string;
    removeFromFolderOption: string;
    exportCardTitle: string;
    exportCardPngFilter: string;
    exportCardJsonFilter: string;
    deleteCharTitle: string;
    deleteCharConfirm: string;
    deleteCharConfirmBtn: string;
    deleteCharCancelBtn: string;
  };
  toasts: {
    openChatFailed: string;
    newChatCreated: string;
    newChatFailed: string;
    switchChatFailed: string;
    deleteChatSuccess: string;
    deleteChatFailed: string;
    removedFromFolder: string;
    movedToFolder: string;
    cardExported: string;
    charDuplicated: string;
    duplicateFailed: string;
    providerChanged: string;
    providerChangeFailed: string;
    charDeleted: string;
  };
}
export const ruModalCharacterDetail: ModalCharacterDetailTranslations = {
  characterBadge: 'Персонаж',
  noCreatorNotes: 'Без заметок создателя',
  configuration: 'Конфигурация',
  tabs: {
    identity: 'Личность',
    scenario: 'Сценарий',
    examples: 'Примеры',
    chats: 'Чаты',
    actions: 'Действия',
  },
  tabTitles: {
    identity: 'Личность персонажа',
    scenario: 'Сценарий и приветствие',
    examples: 'Примеры диалогов',
    chats: 'Чаты персонажа',
    actions: 'Действия и настройки',
  },
  messagesPill: '{count} сообщ.',
  closeAria: 'Закрыть',
  sections: {
    description: 'Описание',
    personality: 'Личность',
    firstMessage: 'Первое сообщение',
    scenario: 'Сценарий',
    exampleMessages: 'Примеры сообщений',
    alternateGreetings: 'Альтернативные приветствия ({count})',
  },
  chatsTab: {
    newChatBtn: 'Новый чат',
    noChats: 'Чатов пока нет — создайте первый.',
    defaultChatName: 'Основной',
    messagesCount: '{count} сообщ.',
    currentBadge: ' • текущий',
    deleteAria: 'Удалить чат {name}',
  },
  actionsTab: {
    openChat: 'Открыть чат',
    call3dMode: 'Звонок / 3D режим',
    voiceSettings: 'Настройки голоса',
    expressions: 'Эмоции и экспрессия',
    editCharacter: 'Редактировать персонажа',
    duplicateCharacter: 'Дублировать персонажа',
    conversationMethod: 'Метод общения',
    removeFromFolder: 'Убрать из папки «{folder}»',
    moveToFolder: 'Переместить в папку',
    exportCard: 'Экспорт (.png / .json)',
    deleteCharacter: 'Удалить персонажа',
  },
  prompts: {
    newChatTitle: 'Новый чат',
    newChatPrompt: 'Название нового чата:',
    newChatPlaceholder: 'Например: Чат {count}',
    newChatCreate: 'Создать',
    newChatCancel: 'Отмена',
    deleteChatTitle: 'Удалить чат',
    deleteChatConfirm: 'Удалить чат «{name}»? Сообщения будут стёрты безвозвратно.',
    deleteChatConfirmBtn: 'Удалить',
    deleteChatCancelBtn: 'Отмена',
    moveFolderTitle: 'Папка персонажа',
    moveFolderPromptInFolder: '«{name}» сейчас в папке «{folder}». Выберите новую или уберите из папки:',
    moveFolderPromptGeneral: 'Выберите папку для «{name}»:',
    removeFromFolderOption: 'Убрать из папки (в общий список)',
    exportCardTitle: 'Экспорт карточки «{name}»',
    exportCardPngFilter: 'Character PNG Card',
    exportCardJsonFilter: 'JSON Card',
    deleteCharTitle: 'Удалить персонажа',
    deleteCharConfirm: 'Удалить «{name}» из библиотеки? Данные чата и память будут стёрты с диска.',
    deleteCharConfirmBtn: 'Удалить',
    deleteCharCancelBtn: 'Отмена',
  },
  toasts: {
    openChatFailed: 'Не удалось открыть чат: {error}',
    newChatCreated: 'Новый чат создан и выбран',
    newChatFailed: 'Не удалось создать чат: {error}',
    switchChatFailed: 'Не удалось переключить чат: {error}',
    deleteChatSuccess: 'Чат удалён',
    deleteChatFailed: 'Не удалось удалить чат: {error}',
    removedFromFolder: '«{name}» убран из папки (персонаж сохранён)',
    movedToFolder: '«{name}» перемещён в папку «{folder}»',
    cardExported: 'Карточка «{name}» экспортирована',
    charDuplicated: 'Персонаж дублирован: «{name}»',
    duplicateFailed: 'Дублирование не удалось: {error}',
    providerChanged: 'Метод общения «{name}»: {provider}',
    providerChangeFailed: 'Не удалось сменить провайдера: {error}',
    charDeleted: 'Персонаж «{name}» удалён',
  },
};
export const enModalCharacterDetail: ModalCharacterDetailTranslations = {
  characterBadge: 'Character',
  noCreatorNotes: 'No creator notes',
  configuration: 'Configuration',
  tabs: {
    identity: 'Identity',
    scenario: 'Scenario',
    examples: 'Examples',
    chats: 'Chats',
    actions: 'Actions',
  },
  tabTitles: {
    identity: 'Character Identity',
    scenario: 'Scenario & Greeting',
    examples: 'Dialogue Examples',
    chats: 'Character Chats',
    actions: 'Actions & Settings',
  },
  messagesPill: '{count} msgs',
  closeAria: 'Close',
  sections: {
    description: 'Description',
    personality: 'Personality',
    firstMessage: 'First Message',
    scenario: 'Scenario',
    exampleMessages: 'Example Messages',
    alternateGreetings: 'Alternate Greetings ({count})',
  },
  chatsTab: {
    newChatBtn: 'New Chat',
    noChats: 'No chats yet — create the first one.',
    defaultChatName: 'Main',
    messagesCount: '{count} msgs',
    currentBadge: ' • current',
    deleteAria: 'Delete chat {name}',
  },
  actionsTab: {
    openChat: 'Open Chat',
    call3dMode: 'Call / 3D Mode',
    voiceSettings: 'Voice Settings',
    expressions: 'Emotions & Expressions',
    editCharacter: 'Edit Character',
    duplicateCharacter: 'Duplicate Character',
    conversationMethod: 'Conversation Method',
    removeFromFolder: 'Remove from folder "{folder}"',
    moveToFolder: 'Move to Folder',
    exportCard: 'Export (.png / .json)',
    deleteCharacter: 'Delete Character',
  },
  prompts: {
    newChatTitle: 'New Chat',
    newChatPrompt: 'Name for the new chat:',
    newChatPlaceholder: 'e.g. Chat {count}',
    newChatCreate: 'Create',
    newChatCancel: 'Cancel',
    deleteChatTitle: 'Delete Chat',
    deleteChatConfirm: 'Delete chat "{name}"? Messages will be permanently erased.',
    deleteChatConfirmBtn: 'Delete',
    deleteChatCancelBtn: 'Cancel',
    moveFolderTitle: 'Character Folder',
    moveFolderPromptInFolder: '"{name}" is currently in folder "{folder}". Choose a new folder or remove from folder:',
    moveFolderPromptGeneral: 'Choose a folder for "{name}":',
    removeFromFolderOption: 'Remove from folder (to general list)',
    exportCardTitle: 'Export character card "{name}"',
    exportCardPngFilter: 'Character PNG Card',
    exportCardJsonFilter: 'JSON Card',
    deleteCharTitle: 'Delete Character',
    deleteCharConfirm: 'Delete "{name}" from library? Chat logs and memory will be erased from disk.',
    deleteCharConfirmBtn: 'Delete',
    deleteCharCancelBtn: 'Cancel',
  },
  toasts: {
    openChatFailed: 'Failed to open chat: {error}',
    newChatCreated: 'New chat created and selected',
    newChatFailed: 'Failed to create chat: {error}',
    switchChatFailed: 'Failed to switch chat: {error}',
    deleteChatSuccess: 'Chat deleted',
    deleteChatFailed: 'Failed to delete chat: {error}',
    removedFromFolder: '"{name}" removed from folder (character preserved)',
    movedToFolder: '"{name}" moved to folder "{folder}"',
    cardExported: 'Card "{name}" exported',
    charDuplicated: 'Character duplicated: "{name}"',
    duplicateFailed: 'Duplication failed: {error}',
    providerChanged: 'Conversation method for "{name}": {provider}',
    providerChangeFailed: 'Failed to change provider: {error}',
    charDeleted: 'Character "{name}" deleted',
  },
};
