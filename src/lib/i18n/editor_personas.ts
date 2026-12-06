export interface EditorPersonasTranslations {
  back: string;
  backTitle: string;
  title: string;
  subtitle: string;
  newPersona: string;
  save: string;
  saved: string;
  library: string;
  totalCount: string;
  searchPh: string;
  defaultBadge: string;
  noDescription: string;
  empty: string;
  createNew: string;
  untitled: string;
  defaultLabel: string;
  setDefault: string;
  delete: string;
  deleteTitle: string;
  deleteConfirmTitle: string;
  deleteConfirmText: string;
  avatarProfile: string;
  removeAvatar: string;
  chooseFile: string;
  avatarHint: string;
  avatarAlt: string;
  nameLabel: string;
  namePh: string;
  nameHintPre: string;
  nameHintPost: string;
  avatarUrlLabel: string;
  avatarUrlPh: string;
  descLabel: string;
  descHint: string;
  tokens: string;
  quickMacros: string;
  macroInsertTitle: string;
  descPh: string;
  infoNotePre: string;
  infoNotePost: string;
  macroUserDesc: string;
  macroCharDesc: string;
  macroPersonaDesc: string;
  toastCopied: string;
  toastMacroTitle: string;
  toastCreated: string;
  toastSection: string;
  toastNeedName: string;
  toastSaveError: string;
  toastSaved: string;
  toastDeleteLast: string;
  toastDeleted: string;
  toastDefaultUpdated: string;
  toastAvatarLoaded: string;
  newPersonaName: string;
}
export const ruEditorPersonas: EditorPersonasTranslations = {
  back: 'Назад',
  backTitle: 'Вернуться к списку редакторов',
  title: 'Персоны',
  subtitle: 'Профили игрока для диалогов',
  newPersona: 'Новая персона',
  save: 'Сохранить',
  saved: 'Сохранено!',
  library: 'Библиотека персон',
  totalCount: '{n} всего',
  searchPh: 'Поиск персон...',
  defaultBadge: 'DEFAULT',
  noDescription: 'Нет описания',
  empty: 'Персоны не найдены',
  createNew: 'Создать новую персону',
  untitled: 'Без названия',
  defaultLabel: 'По умолчанию',
  setDefault: 'Сделать основной',
  delete: 'Удалить',
  deleteTitle: 'Удалить персону',
  deleteConfirmTitle: 'Удаление персоны',
  deleteConfirmText: 'Вы уверены, что хотите удалить персону «{name}»? Это действие нельзя отменить.',
  avatarProfile: 'Аватар профиля',
  removeAvatar: 'Удалить',
  chooseFile: 'Выбрать файл',
  avatarHint: 'Рекомендуемый размер: 256×256 px',
  avatarAlt: 'Аватар',
  nameLabel: 'Имя персоны / пользователя',
  namePh: 'Например: Алекс, Артур, странник, наемник...',
  nameHintPre: 'Имя будет подставляться в диалоги вместо макроса ',
  nameHintPost: '.',
  avatarUrlLabel: 'URL-ссылка на аватар (опционально)',
  avatarUrlPh: 'https://... или data:image/png;base64,...',
  descLabel: 'Описание и биография персоны',
  descHint: 'Внешность, характер, роль в мире, манера речи и предыстория пользователя',
  tokens: 'токенов',
  quickMacros: 'Быстрые макросы:',
  macroInsertTitle: '{desc} (нажмите для вставки)',
  descPh: 'Опишите вашего персонажа: возраст, внешность, одежду, характер, манеру речи и предысторию. Например: «Спокойный путешественник в дорожном плаще, вежлив, наблюдателен, носит старинный амулет...»',
  infoNotePre: 'Текст персоны встраивается в системный промпт ИИ в секции ',
  infoNotePost: '. Это позволяет ИИ знать, с кем он говорит, и адекватно реагировать на ваш статус, внешность и предысторию.',
  macroUserDesc: 'Имя персоны / пользователя',
  macroCharDesc: 'Имя персонажа',
  macroPersonaDesc: 'Описание персоны',
  toastCopied: 'Скопировано: {token}',
  toastMacroTitle: 'Макрос',
  toastCreated: 'Создан новый профиль персоны',
  toastSection: 'Персоны',
  toastNeedName: 'Введите имя персоны',
  toastSaveError: 'Ошибка сохранения',
  toastSaved: 'Персона «{name}» сохранена',
  toastDeleteLast: 'Нельзя удалить последнюю оставшуюся персону',
  toastDeleted: 'Персона «{name}» удалена',
  toastDefaultUpdated: 'Персона по умолчанию обновлена',
  toastAvatarLoaded: 'Аватар загружен',
  newPersonaName: 'Новая персона'
};
export const enEditorPersonas: EditorPersonasTranslations = {
  back: 'Back',
  backTitle: 'Back to the editors list',
  title: 'Personas',
  subtitle: 'Player profiles for dialogues',
  newPersona: 'New persona',
  save: 'Save',
  saved: 'Saved!',
  library: 'Persona library',
  totalCount: '{n} total',
  searchPh: 'Search personas...',
  defaultBadge: 'DEFAULT',
  noDescription: 'No description',
  empty: 'No personas found',
  createNew: 'Create new persona',
  untitled: 'Untitled',
  defaultLabel: 'Default',
  setDefault: 'Set as default',
  delete: 'Delete',
  deleteTitle: 'Delete persona',
  deleteConfirmTitle: 'Delete persona',
  deleteConfirmText: 'Are you sure you want to delete the persona "{name}"? This cannot be undone.',
  avatarProfile: 'Profile avatar',
  removeAvatar: 'Remove',
  chooseFile: 'Choose file',
  avatarHint: 'Recommended size: 256×256 px',
  avatarAlt: 'Avatar',
  nameLabel: 'Persona / user name',
  namePh: 'E.g.: Alex, Arthur, wanderer, mercenary...',
  nameHintPre: 'The name will be substituted into dialogues in place of the ',
  nameHintPost: ' macro.',
  avatarUrlLabel: 'Avatar URL (optional)',
  avatarUrlPh: 'https://... or data:image/png;base64,...',
  descLabel: 'Persona description & biography',
  descHint: 'Appearance, personality, world role, speech manner and user backstory',
  tokens: 'tokens',
  quickMacros: 'Quick macros:',
  macroInsertTitle: '{desc} (click to insert)',
  descPh: 'Describe your character: age, appearance, clothing, personality, speech manner, and backstory. E.g.: "A calm traveler in a weathered cloak, polite, observant, carrying an ancient amulet..."',
  infoNotePre: 'Persona text is embedded into the AI system prompt in the ',
  infoNotePost: ' section. This lets the AI know who it is talking to and respond appropriately to your status, appearance and backstory.',
  macroUserDesc: 'Persona / user name',
  macroCharDesc: 'Character name',
  macroPersonaDesc: 'Persona description',
  toastCopied: 'Copied: {token}',
  toastMacroTitle: 'Macro',
  toastCreated: 'New persona profile created',
  toastSection: 'Personas',
  toastNeedName: 'Enter a persona name',
  toastSaveError: 'Save error',
  toastSaved: 'Persona "{name}" saved',
  toastDeleteLast: 'Cannot delete the last remaining persona',
  toastDeleted: 'Persona "{name}" deleted',
  toastDefaultUpdated: 'Default persona updated',
  toastAvatarLoaded: 'Avatar loaded',
  newPersonaName: 'New persona'
};
