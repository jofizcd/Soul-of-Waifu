export interface ModalCallModeTranslations {
  title: string;
  subtitle: string;
  sow: {
    name: string;
    description: string;
    badge: string;
  };
  companion: {
    name: string;
    description: string;
    badge: string;
  };
  cancel: string;
  start: string;
  starting: string;
  openFailed: string;
  openFailedTitle: string;
  noCharacter: string;
  needsTts: string;
  ttsDisabledHint: string;
  companionNeeds3d: string;
  companionMissingAsset: string;
  companionDisabledHint: string;
}
export const ruModalCallMode: ModalCallModeTranslations = {
  title: 'Режим общения',
  subtitle: 'Выберите, как открыть персонажа.',
  sow: {
    name: 'Soul of Waifu System',
    description:
      'Режим голосового общения с персонажем в отдельном окне — как в визуальной новелле.',
    badge: 'Откровенный разговор',
  },
  companion: {
    name: 'Soul Companion',
    description:
      'Вывод персонажа прямо на рабочий стол: разговаривает, помнит и поддерживает. Только для персонажей с SoW Live или VRM.',
    badge: 'Окно в реальность',
  },
  cancel: 'Отмена',
  start: 'Открыть',
  starting: 'Открываем…',
  openFailed: 'Не удалось открыть окно: {err}',
  openFailedTitle: 'Звонок',
  noCharacter: 'Персонаж не выбран. Откройте его в библиотеке и попробуйте снова.',
  needsTts:
    'У персонажа не настроена озвучка. Назначьте голос в настройках озвучки персонажа, чтобы открыть этот режим.',
  ttsDisabledHint: 'Нужен TTS',
  companionNeeds3d:
    'Soul Companion работает только с SoW Live или VRM. У этого персонажа другой метод визуализации — смените его в редакторе персонажа.',
  companionMissingAsset:
    'У персонажа выбран 3D-режим, но файл модели не найден. Проверьте визуализацию в редакторе персонажа.',
  companionDisabledHint: 'Нужны SoW Live или VRM',
};
export const enModalCallMode: ModalCallModeTranslations = {
  title: 'Communication mode',
  subtitle: 'Choose how to open your character.',
  sow: {
    name: 'Soul of Waifu System',
    description:
      'A voice chat mode with your character in a separate window — like a visual novel.',
    badge: 'Heart-to-Heart Chat',
  },
  companion: {
    name: 'Soul Companion',
    description:
      'Bring a character to your desktop: they talk, remember and offer support. Requires a SoW Live or VRM model.',
    badge: 'Window to Reality',
  },
  cancel: 'Cancel',
  start: 'Open',
  starting: 'Opening…',
  openFailed: 'Could not open the window: {err}',
  openFailedTitle: 'Call',
  noCharacter: 'No character selected. Open one in the library and try again.',
  needsTts:
    'This character has no voice assigned. Set a voice in the character voice settings to open this mode.',
  ttsDisabledHint: 'Needs TTS',
  companionNeeds3d:
    'Soul Companion only works with SoW Live or VRM. This character uses another visualisation method — change it in the character editor.',
  companionMissingAsset:
    'This character has a 3D mode selected, but the model file was not found. Check the visualisation settings in the character editor.',
  companionDisabledHint: 'Needs SoW Live or VRM',
};
