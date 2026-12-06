export interface ModalAuthorNotesTranslations {
  title: string;
  toastSaved: string;
  globalTitle: string;
  globalHint: string;
  globalPlaceholder: string;
  chatTitle: string;
  depthLabel: string;
  depthInfo: {
    title: string;
    depth0: string;
    depth1to3: string;
    depth4plus: string;
  };
  chatPlaceholder: string;
  cancel: string;
  save: string;
}
export const ruModalAuthorNotes: ModalAuthorNotesTranslations = {
  title: 'Заметки автора',
  toastSaved: 'Заметки автора сохранены',
  globalTitle: 'Глобальные заметки (все персонажи)',
  globalHint: 'Действуют на <b>все диалоги</b> во всей программе. Используются для единого стиля повествования (например, оформление мыслей в кавычках, запрет цензуры, акцент на сенсорных деталях, реалистичные диалоги).',
  globalPlaceholder: 'Например: [Стиль: пиши от третьего лица в прошедшем времени. Не говори за пользователя. Избегай шаблонных фраз и морализаторства.]',
  chatTitle: 'Заметка текущего диалога',
  depthLabel: 'Глубина (Depth):',
  depthInfo: {
    title: 'Параметр Depth ({depth}): указывает, на сколько реплик от конца чата внедряется заметка.',
    depth0: '0 — в самый конец контекста (максимальный приоритет, прямо перед ответом).',
    depth1to3: '1–3 (рекомендуется) — за несколько реплик до конца (естественное влияние на ход сцены).',
    depth4plus: '4+ — глубже в историю (фоновое напоминание о факте или ситуации).',
  },
  chatPlaceholder: 'Например: [Сцена: за окном бушует сильная гроза. Персонаж сильно устал и говорит тихим голосом. Мы находимся в библиотеке особняка.]',
  cancel: 'Отмена',
  save: 'Сохранить заметки',
};
export const enModalAuthorNotes: ModalAuthorNotesTranslations = {
  title: "Author's Notes",
  toastSaved: 'Author notes saved',
  globalTitle: 'Global Notes (all characters)',
  globalHint: 'Applied to <b>all conversations</b> across the app. Used for overarching storytelling guidance (e.g. formatting style, sensory details, natural dialogue).',
  globalPlaceholder: 'Example: [Style: write in third-person past tense. Do not speak for user. Avoid cliches and moralizing.]',
  chatTitle: 'Current Chat Note',
  depthLabel: 'Depth:',
  depthInfo: {
    title: 'Depth parameter ({depth}): specifies how many turns back from the end of the chat the note is inserted.',
    depth0: '0 — at the very end of context (maximum priority, right before reply).',
    depth1to3: '1–3 (recommended) — a few turns from the end (natural scene steering).',
    depth4plus: '4+ — deeper in history (background context reminder).',
  },
  chatPlaceholder: 'Example: [Scene: a thunderstorm is raging outside. The character is tired and speaks in a quiet voice. We are inside a mansion library.]',
  cancel: 'Cancel',
  save: 'Save Notes',
};
