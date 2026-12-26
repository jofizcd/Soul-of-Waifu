export interface HubTranslations {
  greetingBack: string;
  searchPh: string;
  sort: {
    nameAsc: string;
    nameDesc: string;
    recent: string;
    messages: string;
    dateNew: string;
    dateOld: string;
    tokensDesc: string;
    tokensAsc: string;
  };
  allFolder: string;
  favoritesFolder: string;
  inFavorites: string;
  addToFavorites: string;
  removeFromFavorites: string;
  showAll: string;
  onlyFavorites: string;
  favorites: string;
  emptyFavoritesTitle: string;
  emptyFavoritesHint: string;
  showAllCharacters: string;
  removeFromFolder: string;
  tooltips: {
    createChar: string;
    importCard: string;
    newFolder: string;
    importBtn: string;
  };
  deleteFolderTip: string;
  deleteFolderAria: string;
  emptySearchTitle: string;
  emptyCreateTitle: string;
  emptySearchHint: string;
  emptyCreateHint: string;
  loading: string;
  loadError: string;
  retry: string;
  createFirst: string;
  deleteTitle: string;
  deleteText: string;
  deleteConfirm: string;
  folderMoveTitle: string;
  folderMoveTitleCurrent: string;
  folderMoveText: string;
  folderMoveTextCurrent: string;
  newFolderTitle: string;
  newFolderLabel: string;
  newFolderPh: string;
  deleteFolderTitle: string;
  deleteFolderText: string;
  pickCardTitle: string;
  dropHint: string;
  dropHintSub: string;
  card: {
    folder: string;
    detail: string;
    favorite: string;
    edit: string;
    provider: string;
    call: string;
    voice: string;
    expressions: string;
    delete: string;
  };
  titles: {
    lib: string;
    org: string;
    hub: string;
    cardImport: string;
    import: string;
    error: string;
  };
  toasts: {
    charDeleted: string;
    charDeleteFailed: string;
    removedFromFolder: string;
    movedToFolder: string;
    folderCreated: string;
    folderDeleted: string;
    cardImported: string;
    importFail: string;
    dropUnsupported: string;
  };
};
export const ruHub: HubTranslations = {
  greetingBack: 'С возвращением, {name}',
  searchPh: 'Поиск персонажа...',
  sort: {
    nameAsc: 'Имя  А → Я',
    nameDesc: 'Имя  Я → А',
    recent: 'Недавно открытые',
    messages: 'Больше сообщений',
    dateNew: 'Дата добавления ↓',
    dateOld: 'Дата добавления ↑',
    tokensDesc: 'Больше токенов',
    tokensAsc: 'Меньше токенов'
  },
  allFolder: 'Все',
  favoritesFolder: 'Избранное',
  inFavorites: 'В избранном',
  addToFavorites: 'В избранное',
  removeFromFavorites: 'Убрать из избранного',
  showAll: 'Показать всех',
  onlyFavorites: 'Только избранные',
  favorites: 'Избранные',
  emptyFavoritesTitle: 'Нет избранных персонажей',
  emptyFavoritesHint: 'Нажмите на звёздочку на карточке персонажа, чтобы добавить его в избранное для быстрого доступа.',
  showAllCharacters: 'Показать всех персонажей',
  removeFromFolder: 'Убрать из папки (в общий список)',
  tooltips: {
    createChar: 'Создать нового персонажа',
    importCard: 'Импортировать карточку: файл (.png / .json) или ссылка (chub.ai, Risu, .png)',
    newFolder: 'Создать новую папку для персонажей',
    importBtn: 'Импортировать карточку'
  },
  deleteFolderTip: 'Удалить папку «{name}»',
  deleteFolderAria: 'Удалить папку {name}',
  emptySearchTitle: 'Персонажи не найдены',
  emptyCreateTitle: 'Здесь пока тихо',
  emptySearchHint: 'Попробуйте изменить поисковый запрос или переключить активную папку',
  emptyCreateHint: 'Создайте первого персонажа — с историей, характером и внешностью — или импортируйте карточку',
  loading: 'Загружаем библиотеку…',
  loadError: 'Не удалось загрузить библиотеку персонажей',
  retry: 'Повторить',
  createFirst: 'Создать персонажа',
  deleteTitle: 'Удалить персонажа',
  deleteText: 'Вы уверены, что хотите удалить «{name}» из библиотеки? Данные чата и память будут стёрты с диска.',
  deleteConfirm: 'Удалить',
  folderMoveTitle: 'Переместить в папку',
  folderMoveTitleCurrent: 'Папка персонажа',
  folderMoveText: 'Выберите папку для «{name}»:',
  folderMoveTextCurrent: '«{name}» сейчас в папке «{folder}». Выберите новую или уберите из папки:',
  newFolderTitle: 'Создать новую папку',
  newFolderLabel: 'Введите название категории:',
  newFolderPh: 'Например: Романтические истории',
  deleteFolderTitle: 'Удалить папку',
  deleteFolderText: 'Удалить папку «{name}»? Персонажи из неё вернутся в общий список.',
  pickCardTitle: 'Выберите карточку персонажа (.png, .json)',
  dropHint: 'Отпустите файл, чтобы импортировать карточку',
  dropHintSub: 'Поддерживаются карточки .png и .json',
  card: {
    folder: 'Папка: переместить или убрать',
    detail: 'Карточка персонажа',
    favorite: 'В избранном',
    edit: 'Редактировать персонажа',
    provider: 'Провайдер: {label}',
    call: 'Звонок / Soul Companion',
    voice: 'Настройки озвучки',
    expressions: 'Эмоции и экспрессия',
    delete: 'Удалить персонажа'
  },
  titles: {
    lib: 'Библиотека',
    org: 'Организация',
    hub: 'Хаб',
    cardImport: 'Импорт карточки',
    import: 'Импорт',
    error: 'Ошибка'
  },
  toasts: {
    charDeleted: 'Персонаж «{name}» успешно удалён',
    charDeleteFailed: 'Не удалось удалить персонажа',
    removedFromFolder: '«{name}» убран из папки (персонаж сохранён)',
    movedToFolder: '«{name}» перемещен в папку «{folder}»',
    folderCreated: 'Папка «{name}» создана',
    folderDeleted: 'Папка «{name}» удалена. Персонажи возвращены в общий список.',
    cardImported: 'Карточка «{name}» успешно импортирована!',
    importFail: 'Ошибка при импорте карточки: {error}',
    dropUnsupported: 'Поддерживаются только карточки .png и .json'
  }
};
export const enHub: HubTranslations = {
  greetingBack: 'Welcome back, {name}',
  searchPh: 'Search characters...',
  sort: {
    nameAsc: 'Name  A → Z',
    nameDesc: 'Name  Z → A',
    recent: 'Recently opened',
    messages: 'Most messages',
    dateNew: 'Date added ↓',
    dateOld: 'Date added ↑',
    tokensDesc: 'Most tokens',
    tokensAsc: 'Least tokens'
  },
  allFolder: 'All',
  favoritesFolder: 'Favorites',
  inFavorites: 'In Favorites',
  addToFavorites: 'Add to Favorites',
  removeFromFavorites: 'Remove from favorites',
  showAll: 'Show all',
  onlyFavorites: 'Only favorites',
  favorites: 'Favorites',
  emptyFavoritesTitle: 'No favorite characters',
  emptyFavoritesHint: 'Click the star icon on any character card to add them to your favorites for quick access.',
  showAllCharacters: 'Show all characters',
  removeFromFolder: 'Remove from folder (to the general list)',
  tooltips: {
    createChar: 'Create a new character',
    importCard: 'Import a card: file (.png / .json) or link (chub.ai, Risu, .png)',
    newFolder: 'Create a new folder for characters',
    importBtn: 'Import card'
  },
  deleteFolderTip: 'Delete folder \u201C{name}\u201D',
  deleteFolderAria: 'Delete folder {name}',
  emptySearchTitle: 'No characters found',
  emptyCreateTitle: 'It’s quiet in here',
  emptySearchHint: 'Try a different search query or switch the active folder',
  emptyCreateHint: 'Create your first character with a story, personality, and look - or import an existing card',
  loading: 'Loading library…',
  loadError: 'Could not load the character library',
  retry: 'Retry',
  createFirst: 'Create character',
  deleteTitle: 'Delete character',
  deleteText: 'Are you sure you want to delete \u201C{name}\u201D from the library? Chat data and memory will be erased from disk.',
  deleteConfirm: 'Delete',
  folderMoveTitle: 'Move to folder',
  folderMoveTitleCurrent: 'Character\u2019s folder',
  folderMoveText: 'Choose a folder for \u201C{name}\u201D:',
  folderMoveTextCurrent: '\u201C{name}\u201D is currently in folder \u201C{folder}\u201D. Choose a new one or remove from folder:',
  newFolderTitle: 'Create new folder',
  newFolderLabel: 'Enter a category name:',
  newFolderPh: 'E.g.: Romantic stories',
  deleteFolderTitle: 'Delete folder',
  deleteFolderText: 'Delete folder \u201C{name}\u201D? Its characters will return to the general list.',
  pickCardTitle: 'Select a character card (.png, .json)',
  dropHint: 'Drop the file to import the card',
  dropHintSub: 'Supported: .png and .json cards',
  card: {
    folder: 'Folder: move or remove',
    detail: 'Character card',
    favorite: 'Favorited',
    edit: 'Edit character',
    provider: 'Provider: {label}',
    call: 'Call / Soul Companion',
    voice: 'Voice settings',
    expressions: 'Emotions & expressions',
    delete: 'Delete character'
  },
  titles: {
    lib: 'Library',
    org: 'Organization',
    hub: 'Hub',
    cardImport: 'Card import',
    import: 'Import',
    error: 'Error'
  },
  toasts: {
    charDeleted: 'Character \u201C{name}\u201D deleted successfully',
  charDeleteFailed: 'Could not delete the character',
    removedFromFolder: '\u201C{name}\u201D removed from folder (character kept)',
    movedToFolder: '\u201C{name}\u201D moved to folder \u201C{folder}\u201D',
    folderCreated: 'Folder \u201C{name}\u201D created',
    folderDeleted: 'Folder \u201C{name}\u201D deleted. Characters moved back to the general list.',
    cardImported: 'Card \u201C{name}\u201D imported successfully!',
    importFail: 'Card import failed: {error}',
    dropUnsupported: 'Only .png and .json cards are supported'
  }
};
