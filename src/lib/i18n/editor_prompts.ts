export interface EditorPromptsTranslations {
  back: string;
  backTitle: string;
  title: string;
  subtitle: string;
  presetNew: string;
  presetNewTitle: string;
  presetCopy: string;
  presetCopyTitle: string;
  presetDelete: string;
  presetDeleteTitle: string;
  presetSave: string;
  presetSaved: string;
  orderTitle: string;
  orderReset: string;
  orderResetTitle: string;
  orderHint: string;
  orderNote: string;
  promptTitle: string;
  promptHint: string;
  tokens: string;
  macrosLabel: string;
  macroInsertTitle: string;
  promptPh: string;
  compSystemLabel: string;
  compSystemDesc: string;
  compScenarioLabel: string;
  compScenarioDesc: string;
  compExamplesLabel: string;
  compExamplesDesc: string;
  guideTitle: string;
  guideHint: string;
  resetGuides: string;
  resetGuide: string;
  resetPrompt: string;
  modified: string;
  compCharLabel: string;
  compCharDesc: string;
  compPersonaLabel: string;
  compPersonaDesc: string;
  compLoreLabel: string;
  compLoreDesc: string;
  compSummaryLabel: string;
  compSummaryDesc: string;
  compNotesLabel: string;
  compNotesDesc: string;
  compCustomDesc: string;
  newPresetPrompt: string;
  macroCharDesc: string;
  macroUserDesc: string;
  macroPersonaDesc: string;
  macroDateDesc: string;
  macroTimeDesc: string;
  macroWeekdayDesc: string;
  macroTimezoneDesc: string;
  macroLastUserDateDesc: string;
  macroLastCharDateDesc: string;
  macroHoursSinceUserDesc: string;
  macroHoursSinceCharDesc: string;
  macroHoursBetweenUsersDesc: string;
  macroHoursBetweenCharsDesc: string;
  macroDaysSinceUserDesc: string;
  toastOrderReset: string;
  toastSection: string;
  toastPresetSaved: string;
  dlgNewTitle: string;
  dlgNewMessage: string;
  dlgNewPh: string;
  dlgDupTitle: string;
  dlgDupMessage: string;
  dlgDupDefault: string;
  dlgDupPh: string;
  toastDeleteProtected: string;
  dlgDeleteTitle: string;
  dlgDeleteText: string;
  toastDeleted: string;
  toastCopied: string;
  toastMacroTitle: string;
  presetBuiltin: string;
  presetDefault: string;
  presetDefaultOn: string;
  presetDefaultTitle: string;
  presetDefaultClearTitle: string;
  toastDefaultSet: string;
  toastDefaultCleared: string;
}
export const ruEditorPrompts: EditorPromptsTranslations = {
  back: 'Назад',
  backTitle: 'Вернуться к списку редакторов',
  title: 'Системные промпты',
  subtitle: 'Инструкции ИИ и порядок сборки контекста',
  presetNew: 'Новый',
  presetNewTitle: 'Создать новый пресет',
  presetCopy: 'Копия',
  presetCopyTitle: 'Создать копию текущего пресета',
  presetDelete: 'Удалить',
  presetDeleteTitle: 'Удалить выбранный пресет',
  presetSave: 'Сохранить пресет',
  presetSaved: 'Сохранено!',
  orderTitle: 'Порядок сборки контекста',
  orderReset: 'Сбросить порядок',
  orderResetTitle: 'Сбросить порядок компонентов к стандартному',
  orderHint: 'Перетащите блок или используйте стрелки ↑ и ↓. Раскройте инструкцию, чтобы изменить текст для модели. Изменения и сброс применяются после сохранения.',
  orderNote: 'Компоненты со статусом пустого значения (например, если лорбук не привязан) автоматически пропускаются пайплайном без образования лишних пустых строк.',
  promptTitle: 'Инструкции системного промпта',
  promptHint: 'Этот текст подается в роли системного сообщения модели (System Instruction)',
  tokens: 'токенов',
  macrosLabel: 'Макросы:',
  macroInsertTitle: '{desc} (клик для вставки)',
  promptPh: 'Введите системные инструкции для ИИ... Поддерживаются переменные {{char}}, {{user}}, {{scenario}} и др.',
  compSystemLabel: 'Системный промпт',
  compSystemDesc: 'Базовые системные инструкции, стиль и формат ответов модели',
  compScenarioLabel: 'Сценарий и обстановка',
  compScenarioDesc: 'Исходная сцена из поля «Сценарий» в карточке персонажа. Задаёт место, время и обстоятельства встречи. События переписки имеют приоритет.',
  compExamplesLabel: 'Примеры диалогов',
  compExamplesDesc: 'Образец речи из карточки, приветствия или своего текста, в зависимости от источника стиля. При отключённом источнике блок пропускается.',
  guideTitle: 'Инструкция для модели',
  guideHint: 'Текст перед содержимым блока. Можно использовать {{char}} и {{user}}. Оставьте поле пустым, чтобы убрать инструкцию.',
  resetGuides: 'Сбросить все инструкции',
  resetGuide: 'Сбросить инструкцию',
  resetPrompt: 'Сбросить текст промпта',
  modified: 'Изменено',
  compCharLabel: 'Информация о персонаже',
  compCharDesc: 'Имя, внешность, характер, биография и манера речи персонажа',
  compPersonaLabel: 'Информация о персоне',
  compPersonaDesc: 'Профиль игрока, его имя, внешность и предыстория в мире',
  compLoreLabel: 'Лорбук / База знаний',
  compLoreDesc: 'Активированные записи мира, правила вселенной и окружение',
  compSummaryLabel: 'Краткое содержание',
  compSummaryDesc: 'Сжатая память о прошедших событиях и ключевых поворотах сюжета',
  compNotesLabel: 'Заметки автора',
  compNotesDesc: 'Глобальные пожелания автора к следующему ответу. Заметка конкретного чата вставляется отдельно.',
  compCustomDesc: 'Пользовательский компонент',
  newPresetPrompt: 'Ты находишься в роли {{char}}. Отвечай живо и выразительно, обращаясь к {{user}}.',
  macroCharDesc: 'Имя активного персонажа',
  macroUserDesc: 'Имя персоны пользователя',
  macroPersonaDesc: 'Описание персоны',
  macroDateDesc: 'Текущая дата (ГГГГ-ММ-ДД)',
  macroTimeDesc: 'Текущее время (ЧЧ:ММ, 24ч, местное)',
  macroWeekdayDesc: 'День недели (на языке программы)',
  macroTimezoneDesc: 'Смещение от UTC, например UTC+03:00',
  macroLastUserDateDesc: 'Когда пользователь написал в прошлый раз (ГГГГ-ММ-ДД ЧЧ:ММ)',
  macroLastCharDateDesc: 'Когда персонаж ответил в прошлый раз (ГГГГ-ММ-ДД ЧЧ:ММ)',
  macroHoursSinceUserDesc: 'Часов с прошлого сообщения пользователя (0 — не было)',
  macroHoursSinceCharDesc: 'Часов с прошлого ответа персонажа',
  macroHoursBetweenUsersDesc: 'Часов между двумя последними сообщениями пользователя',
  macroHoursBetweenCharsDesc: 'Часов между двумя последними ответами персонажа',
  macroDaysSinceUserDesc: 'Дней с прошлого сообщения пользователя',
  toastOrderReset: 'Порядок сборки сброшен к стандарту',
  toastSection: 'Промпты',
  toastPresetSaved: 'Пресет «{name}» сохранен',
  dlgNewTitle: 'Новый пресет промпта',
  dlgNewMessage: 'Введите название пресета:',
  dlgNewPh: 'Например: Dark Fantasy Grim, Чат-ассистент...',
  dlgDupTitle: 'Дублировать пресет',
  dlgDupMessage: 'Название копии:',
  dlgDupDefault: '{name} (копия)',
  dlgDupPh: 'Например: Standard RP v2',
  toastDeleteProtected: 'Нельзя удалить стандартный системный пресет',
  dlgDeleteTitle: 'Удаление пресета',
  dlgDeleteText: 'Вы уверены, что хотите удалить пресет «{name}»? Это действие нельзя отменить.',
  toastDeleted: 'Пресет «{name}» удален',
  toastCopied: 'Скопировано: {token}',
  toastMacroTitle: 'Макрос',
  presetBuiltin: 'Встроенный (нативный)',
  presetDefault: 'Сделать дефолтным',
  presetDefaultOn: 'По умолчанию',
  presetDefaultTitle: 'Назначить пресетом по умолчанию для новых и импортируемых персонажей',
  presetDefaultClearTitle: 'Убрать пресет из дефолтных',
  toastDefaultSet: 'Пресет «{name}» — теперь по умолчанию для новых персонажей',
  toastDefaultCleared: 'Дефолтный пресет сброшен'
};
export const enEditorPrompts: EditorPromptsTranslations = {
  back: 'Back',
  backTitle: 'Back to the editors list',
  title: 'System prompts',
  subtitle: 'AI instructions & context assembly order',
  presetNew: 'New',
  presetNewTitle: 'Create new preset',
  presetCopy: 'Duplicate',
  presetCopyTitle: 'Duplicate the current preset',
  presetDelete: 'Delete',
  presetDeleteTitle: 'Delete the selected preset',
  presetSave: 'Save preset',
  presetSaved: 'Saved!',
  orderTitle: 'Context assembly order',
  orderReset: 'Reset order',
  orderResetTitle: 'Reset component order to default',
  orderHint: 'Drag a block or use ↑ and ↓ to reorder. Expand its instruction to edit what the model sees. Save to apply edits and resets.',
  orderNote: 'Components with an empty value (e.g. when no lorebook is attached) are automatically skipped by the pipeline without leaving stray blank lines.',
  promptTitle: 'System prompt instructions',
  promptHint: 'This text is supplied as the model system message (System Instruction)',
  tokens: 'tokens',
  macrosLabel: 'Macros:',
  macroInsertTitle: '{desc} (click to insert)',
  promptPh: 'Enter system instructions for the AI... Variables {{char}}, {{user}}, {{scenario}} and others are supported.',
  compSystemLabel: 'System prompt',
  compSystemDesc: 'Base system instructions, style and model response format',
  compScenarioLabel: 'Scenario and setting',
  compScenarioDesc: 'The Scenario field from the character card sets the initial time, place and circumstances. Later chat events take priority.',
  compExamplesLabel: 'Example dialogue',
  compExamplesDesc: 'A voice sample from the card, greeting or custom text, depending on the style source. Omitted when the source is off.',
  guideTitle: 'Model instruction',
  guideHint: 'Appears before the block content. Supports {{char}} and {{user}}. Leave blank to omit the instruction.',
  resetGuides: 'Reset all instructions',
  resetGuide: 'Reset instruction',
  resetPrompt: 'Reset prompt text',
  modified: 'Edited',
  compCharLabel: 'Character info',
  compCharDesc: 'Character name, appearance, personality, biography and speech manner',
  compPersonaLabel: 'Persona info',
  compPersonaDesc: 'Player profile: name, appearance and backstory in the world',
  compLoreLabel: 'Lorebook',
  compLoreDesc: 'Activated world articles, universe rules and environment',
  compSummaryLabel: 'Story summary',
  compSummaryDesc: 'Condensed memory of past events and key plot twists',
  compNotesLabel: "Author's notes",
  compNotesDesc: 'Global directions for the next reply. Chat-specific notes are inserted separately.',
  compCustomDesc: 'Custom component',
  newPresetPrompt: 'You are roleplaying as {{char}}. Respond vividly and expressively, addressing {{user}}.',
  macroCharDesc: 'Active character name',
  macroUserDesc: 'User persona name',
  macroPersonaDesc: 'Persona description',
  macroDateDesc: 'Current date (YYYY-MM-DD)',
  macroTimeDesc: 'Current time (HH:MM, 24h, local)',
  macroWeekdayDesc: 'Weekday (in the program language)',
  macroTimezoneDesc: 'UTC offset, e.g. UTC+03:00',
  macroLastUserDateDesc: 'When the user last wrote (YYYY-MM-DD HH:MM)',
  macroLastCharDateDesc: 'When the character last replied (YYYY-MM-DD HH:MM)',
  macroHoursSinceUserDesc: 'Hours since the previous user message (0 when none)',
  macroHoursSinceCharDesc: 'Hours since the previous character reply',
  macroHoursBetweenUsersDesc: 'Hours between the two latest user messages',
  macroHoursBetweenCharsDesc: 'Hours between the two latest character replies',
  macroDaysSinceUserDesc: 'Days since the previous user message',
  toastOrderReset: 'Assembly order reset to default',
  toastSection: 'Prompts',
  toastPresetSaved: 'Preset "{name}" saved',
  dlgNewTitle: 'New prompt preset',
  dlgNewMessage: 'Enter the preset name:',
  dlgNewPh: 'E.g.: Dark Fantasy Grim, Chat assistant...',
  dlgDupTitle: 'Duplicate preset',
  dlgDupMessage: 'Copy name:',
  dlgDupDefault: '{name} (copy)',
  dlgDupPh: 'E.g.: Standard RP v2',
  toastDeleteProtected: 'Cannot delete the standard system preset',
  dlgDeleteTitle: 'Delete preset',
  dlgDeleteText: 'Are you sure you want to delete the preset "{name}"? This action cannot be undone.',
  toastDeleted: 'Preset "{name}" deleted',
  toastCopied: 'Copied: {token}',
  toastMacroTitle: 'Macro',
  presetBuiltin: 'Built-in (native)',
  presetDefault: 'Set as default',
  presetDefaultOn: 'Default',
  presetDefaultTitle: 'Use as the default preset for new and imported characters',
  presetDefaultClearTitle: 'Remove the default preset',
  toastDefaultSet: 'Preset "{name}" is now default for new characters',
  toastDefaultCleared: 'Default preset cleared'
};
