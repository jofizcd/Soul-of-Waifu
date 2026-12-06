export interface ModalGatewayDetailTranslations {
  modalTitle: string;
  creatorDefault: string;
  downloadsLabel: string;
  favoritesLabel: string;
  favoritesHint: string;
  sections: {
    description: string;
    personality: string;
    scenario: string;
    firstMessage: string;
    exampleMessages: string;
    alternateGreetings: string;
  };
  close: string;
  importing: string;
  downloadToHub: string;
  fallbackGreeting: string;
  defaultFolder: string;
  toasts: {
    downloadSuccess: string;
    importError: string;
  };
}
export const ruModalGatewayDetail: ModalGatewayDetailTranslations = {
  modalTitle: 'Карточка персонажа: {name}',
  creatorDefault: 'SoulOfWaifu',
  downloadsLabel: '💾 {count} загрузок',
  favoritesLabel: 'в избранном',
  favoritesHint: 'Сколько пользователей добавили карточку в избранное',
  sections: {
    description: 'Описание',
    personality: 'Личность',
    scenario: 'Сценарий',
    firstMessage: 'Первое сообщение',
    exampleMessages: 'Пример диалога',
    alternateGreetings: 'Доп. приветствия ({count})',
  },
  close: 'Закрыть',
  importing: 'Импорт…',
  downloadToHub: 'Скачать в библиотеку',
  fallbackGreeting: 'Привет! Я так рада встретиться с тобой!',
  defaultFolder: 'Все',
  toasts: {
    downloadSuccess: 'Персонаж «{name}» успешно скачан и добавлен в Хаб!',
    importError: 'Не удалось импортировать: {error}',
  },
};
export const enModalGatewayDetail: ModalGatewayDetailTranslations = {
  modalTitle: 'Character Card: {name}',
  creatorDefault: 'SoulOfWaifu',
  downloadsLabel: '💾 {count} downloads',
  favoritesLabel: 'favorited',
  favoritesHint: 'How many users saved this card to favorites',
  sections: {
    description: 'Description',
    personality: 'Personality',
    scenario: 'Scenario',
    firstMessage: 'First Message',
    exampleMessages: 'Example Dialogue',
    alternateGreetings: 'Alternate Greetings ({count})',
  },
  close: 'Close',
  importing: 'Importing…',
  downloadToHub: 'Download to Hub',
  fallbackGreeting: 'Hello! I am so glad to meet you!',
  defaultFolder: 'Все',
  toasts: {
    downloadSuccess: 'Character "{name}" successfully downloaded and added to Hub!',
    importError: 'Failed to import: {error}',
  },
};
