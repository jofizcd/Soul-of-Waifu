export interface ModalImportSourceTranslations {
  title: string;
  description: string;
  fromFile: string;
  fromFileSub: string;
  fromUrl: string;
  fromUrlSub: string;
  urlPlaceholder: string;
  invalidUrlError: string;
  downloadFailedError: string;
  allFolder: string;
  importedCharacterDefault: string;
  cancel: string;
  loading: string;
  pickFile: string;
  download: string;
  toasts: {
    desktopOnly: string;
    downloadingCard: string;
    importSuccess: string;
    importTitle: string;
  };
}
export const ruModalImportSource: ModalImportSourceTranslations = {
  title: 'Импорт карточки персонажа',
  description: 'Из локального PNG/JSON файла — или сразу по ссылке (chub.ai, RisuAI Realm, JannyAI, JanitorAI или прямой .png).',
  fromFile: 'Из файла',
  fromFileSub: 'PNG / JSON',
  fromUrl: 'По ссылке',
  fromUrlSub: 'Chub / Realm / JannyAI / PNG',
  urlPlaceholder: 'https://chub.ai/characters/author/character  (или прямая ссылка на .png)',
  invalidUrlError: 'Вставьте ссылку на страницу chub.ai, RisuAI Realm, JannyAI, JanitorAI или прямую ссылку на .png',
  downloadFailedError: 'Не удалось скачать карточку',
  allFolder: 'Все',
  importedCharacterDefault: 'Импортированный персонаж',
  cancel: 'Отмена',
  loading: 'Загрузка…',
  pickFile: 'Выбрать файл…',
  download: 'Скачать',
  toasts: {
    desktopOnly: 'Импорт по ссылке доступен только в десктопном режиме',
    downloadingCard: 'Скачивание карточки…',
    importSuccess: 'Карточка «{name}» успешно импортирована!',
    importTitle: 'Импорт',
  },
};
export const enModalImportSource: ModalImportSourceTranslations = {
  title: 'Import Character Card',
  description: 'From a local PNG/JSON file — or straight from a link (chub.ai, RisuAI Realm, JannyAI, JanitorAI or direct .png).',
  fromFile: 'From file',
  fromFileSub: 'PNG / JSON',
  fromUrl: 'From URL',
  fromUrlSub: 'Chub / Realm / JannyAI / PNG',
  urlPlaceholder: 'https://chub.ai/characters/author/character  (or direct .png link)',
  invalidUrlError: 'Paste a Chub AI, RisuAI Realm, JannyAI, JanitorAI or direct .png link',
  downloadFailedError: 'Download failed',
  allFolder: 'All',
  importedCharacterDefault: 'Imported Character',
  cancel: 'Cancel',
  loading: 'Loading…',
  pickFile: 'Pick file…',
  download: 'Download',
  toasts: {
    desktopOnly: 'URL import requires desktop mode',
    downloadingCard: 'Downloading card…',
    importSuccess: 'Card "{name}" imported!',
    importTitle: 'Import',
  },
};
