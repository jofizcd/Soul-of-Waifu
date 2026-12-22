export interface ModalExpressionsTranslations {
  sidebarTitle: string;
  motionTitle: string;
  motionStyle: string;
  motionProfiles: string;
  motionHelp: string;
  motionHint: string;
  motionLoad: string;
  motionDelete: string;
  motionError: string;
  motionNames: string;
  vowels: string;
  characterLabel: string;
  characterDefault: string;
  headerTitle: string;
  closeAria: string;
  cancel: string;
  saveSelection: string;
  browse: string;
  quickPickBundled: string;
  refreshListTitle: string;
  openFolderTitle: string;
  scanning: string;
  noBundled: string;
  pickBundled: string;
  modes: {
    nothing: {
      label: string;
      desc: string;
      cardTitle: string;
      cardBody: string;
      cardTip: string;
    };
    expressions: {
      label: string;
      desc: string;
      folderLabel: string;
      noImagesHint: string;
      expectedFilenamesTitle: string;
      spritesFormatHint: string;
      copyFilename: string;
      copiedToast: string;
    };
    sowlive: {
      label: string;
      desc: string;
      cardTitle: string;
      cardBody: string;
    };
    vrm: {
      label: string;
      desc: string;
      fileLabel: string;
      featuresTitle: string;
      featuresDesc: string;
    };
  };
  fileDialogs: {
    selectSpritesFolder: string;
    selectVrmFile: string;
    vrmFilterName: string;
  };
  toasts: {
    modeSaved: string;
    visualSettingsTitle: string;
  };
}
export const ruModalExpressions: ModalExpressionsTranslations = {
  sidebarTitle: 'ДВИЖОК ВИЗУАЛИЗАЦИИ',
  motionTitle: 'Библиотека движений VRMA',
  motionStyle: 'Манера движений',
  motionProfiles: 'Естественная|Спокойная|Застенчивая|Энергичная|Горделивая|Выключено',
  motionHelp: 'Свободная поза и плавные жесты обеими руками.|Руки ниже, движения медленнее, повороты корпуса сдержанные.|Плечи слегка сведены, кисти ближе друг к другу. Персонаж чаще отводит взгляд.|Широкие жесты, быстрые переходы и выразительные кивки.|Подбородок приподнят, плечи расправлены. Акцент на ведущей руке.|Отключает процедурные движения. Мимика, артикуляция и клипы сохраняются.',
  motionHint: 'Назначения общие для всех VRM на этом устройстве. После удаления снова используется встроенная анимация, если она есть.',
  motionLoad: 'Назначить .vrma',
  motionDelete: 'Убрать',
  motionError: 'Не удалось прочитать или сохранить VRMA',
  motionNames: 'Кивок|Приветствие|Отрицание|Пожать плечами|Скрестить руки|Наклон головы|Поклон',
  vowels: 'Формы рта',
  characterLabel: 'Персонаж',
  characterDefault: 'Персонаж',
  headerTitle: 'Настройки отображения персонажа',
  closeAria: 'Закрыть',
  cancel: 'Отмена',
  saveSelection: 'Сохранить выбор',
  browse: 'Обзор',
  quickPickBundled: 'БЫСТРЫЙ ВЫБОР',
  refreshListTitle: 'Обновить список',
  openFolderTitle: 'Открыть папку',
  scanning: '…сканирование…',
  noBundled: '— в папке ассетов ничего не найдено —',
  pickBundled: '— выбрать из папки ассетов… —',
  modes: {
    nothing: {
      label: 'Без визуализации',
      desc: 'Только статичная карточка персонажа',
      cardTitle: 'Статичный режим (Без оверлея)',
      cardBody: 'Деактивировать интерактивную визуализацию персонажа. На экране чата будет отображаться только статичная аватарка персонажа без динамической смены мимики и 3D анимаций.',
      cardTip: '💡 Этот режим максимально экономит системные ресурсы и подходит для слабых ПК.',
    },
    expressions: {
      label: 'Спрайты эмоций',
      desc: 'Папка с изображениями эмоций (.png, .gif)',
      folderLabel: 'ПАПКА СО СПРАЙТАМИ ЭМОЦИЙ',
      noImagesHint: ' (нет картинок)',
      expectedFilenamesTitle: 'Необходимые спрайты',
      spritesFormatHint: 'Имена файлов должны строго соответствовать списку ниже. Поддерживаемые форматы: .png и .gif.',
      copyFilename: 'Скопировать имя файла',
      copiedToast: 'Имя {file} скопировано в буфер',
    },
    sowlive: {
      label: 'SoW Live модель',
      desc: 'Собственная 2.5D модель (.sowlive)',
      cardTitle: 'Возможности SoW Live',
      cardBody: 'Собственный формат 2.5D-моделей Soul of Waifu: дыхание, моргание, взгляд, липсинк, эмоции и физика волос. Модели лежат в assets/emotions/sowlive.',
    },
    vrm: {
      label: 'VRM 3D модель',
      desc: '3D аватар (.vrm) в реальном времени',
      fileLabel: 'ФАЙЛ 3D МОДЕЛИ VRM (.VRM)',
      featuresTitle: 'Возможности 3D VRM сцены',
      featuresDesc: 'Поддержка формата VRM 0.x/1.0, физика волос и одежды, дыхание и моргание, ручное позиционирование и масштаб (ЛКМ/колесо), вращение камеры (ПКМ) и синхронизация губ (Lip-sync) с TTS голосом.',
    },
  },
  fileDialogs: {
    selectSpritesFolder: 'Выберите папку со спрайтами эмоций',
    selectVrmFile: 'Выберите файл модели VRM (.vrm)',
    vrmFilterName: 'VRM 3D Model',
  },
  toasts: {
    modeSaved: 'Режим визуализации для «{name}» успешно сохранен!',
    visualSettingsTitle: 'Настройки визуализации',
  },
};
export const enModalExpressions: ModalExpressionsTranslations = {
  sidebarTitle: 'VISUALIZATION ENGINE',
  motionTitle: 'VRMA motion library',
  motionStyle: 'Movement style',
  motionProfiles: 'Natural|Calm|Shy|Energetic|Proud|Off',
  motionHelp: 'Relaxed posture and flowing two-handed gestures.|Lower hands, slower movements and subtle turns.|Shoulders drawn in, hands close together and more frequent glances away.|Broad gestures, quicker transitions and expressive nods.|Chin up, shoulders back and an emphasis on the leading hand.|Disables procedural motion. Expressions, lip sync and clips stay active.',
  motionHint: 'Assignments apply to all VRMs on this device. Removing a clip restores the built-in animation when available.',
  motionLoad: 'Assign .vrma',
  motionDelete: 'Remove',
  motionError: 'Could not read or store VRMA',
  motionNames: 'Nod|Wave|Shake head|Shrug|Cross arms|Head tilt|Bow',
  vowels: 'Mouth shapes',
  characterLabel: 'Character',
  characterDefault: 'Character',
  headerTitle: 'Character Visualization Settings',
  closeAria: 'Close',
  cancel: 'Cancel',
  saveSelection: 'Save Selection',
  browse: 'Browse',
  quickPickBundled: 'QUICK PICK',
  refreshListTitle: 'Refresh list',
  openFolderTitle: 'Open folder',
  scanning: '…scanning…',
  noBundled: '— nothing found in the assets folder —',
  pickBundled: '— pick from the assets folder… —',
  modes: {
    nothing: {
      label: 'Nothing',
      desc: 'Static character card only',
      cardTitle: 'Static Avatar Only',
      cardBody: 'Deactivate advanced character`s visualization. Only the static character avatar card will be displayed during conversations without dynamic facial reactions or 3D animations.',
      cardTip: '💡 This mode minimizes RAM and GPU consumption and is optimal for lower-end PCs.',
    },
    expressions: {
      label: 'Expressions Images',
      desc: 'Folder with emotion sprites (.png, .gif)',
      folderLabel: 'EMOTION IMAGES DIRECTORY',
      noImagesHint: ' (no images)',
      expectedFilenamesTitle: 'Required Sprites',
      spritesFormatHint: 'Filenames must strictly match the list below. Supported formats: .png and .gif.',
      copyFilename: 'Copy filename',
      copiedToast: 'Filename {file} copied to clipboard',
    },
    sowlive: {
      label: 'SoW Live Model',
      desc: 'Native 2.5D model (.sowlive)',
      cardTitle: 'SoW Live Features',
      cardBody: 'Soul of Waifu native 2.5D model format: breathing, blinking, gaze, lip-sync, emotions and hair physics. Models live in assets/emotions/sowlive.',
    },
    vrm: {
      label: 'VRM 3D Model',
      desc: 'Full 3D VRM avatar in realtime',
      fileLabel: 'VRM 3D MODEL FILE (.VRM)',
      featuresTitle: 'VRM 3D Engine Features',
      featuresDesc: 'Full support for VRM 0.x/1.0, spring bones physics, breathing and blinking, manual placement and scale (drag/wheel), camera orbit (right-drag), and lip-sync with speech audio.',
    },
  },
  fileDialogs: {
    selectSpritesFolder: 'Select Emotion Sprites Folder',
    selectVrmFile: 'Select VRM Model File (.vrm)',
    vrmFilterName: 'VRM 3D Model',
  },
  toasts: {
    modeSaved: 'Visualization mode for "{name}" saved!',
    visualSettingsTitle: 'Visual Settings',
  },
};
