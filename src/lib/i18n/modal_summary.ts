export interface ModalSummaryTranslations {
  title: string;
  messagesCount: string;
  lastSummarySeq: string;
  coverage: string;
  coverageNone: string;
  summaryTokens: string;
  summaryTextLabel: string;
  summaryTextHint: string;
  summaryTextPlaceholder: string;
  summaryPromptLabel: string;
  summaryPromptHint: string;
  summaryPromptPlaceholder: string;
  readMode: string;
  editMode: string;
  advancedSection: string;
  resetToDefault: string;
  clear: string;
  generateViaLlm: string;
  generateViaLlmTip: string;
  compactAll: string;
  compactAllTip: string;
  compacting: string;
  generating: string;
  save: string;
  nothingToGenerate: string;
  generatedEmpty: string;
  confirmClearTitle: string;
  confirmClearText: string;
  confirmClearYes: string;
  confirmClearNo: string;
  toasts: {
    saved: string;
    aiGenerated: string;
    compacted: string;
    nothingNew: string;
    generatedEmpty: string;
    resetPrompt: string;
    cleared: string;
  };
}
export const ruModalSummary: ModalSummaryTranslations = {
  title: 'Саммари диалога',
  messagesCount: 'Сообщений: {count}',
  lastSummarySeq: 'Саммари покрывает до #{seq}',
  coverage: 'Покрыто до сообщения #{seq} из {total}',
  coverageNone: 'Саммари пока пустое — покрытие отсутствует',
  summaryTokens: 'Токенов: {count}',
  summaryTextLabel: 'Текст саммари',
  summaryTextHint: '(подставляется в промпт как [Story Summary])',
  summaryTextPlaceholder: 'Краткое изложение сюжета. Подставляется в промпт как [Story Summary].',
  summaryPromptLabel: 'Промпт суммаризации',
  summaryPromptHint: '(системная инструкция для ИИ)',
  summaryPromptPlaceholder: 'Системный промпт для генерации саммари нейросетью.',
  readMode: 'Чтение',
  editMode: 'Правка',
  advancedSection: 'Дополнительно: промпт суммаризации',
  resetToDefault: 'Сбросить',
  clear: 'Очистить',
  generateViaLlm: 'Обновить саммари',
  generateViaLlmTip: 'Добавит в саммари только новые сообщения после последней отметки покрытия. Уже готовая часть не переписывается.',
  compactAll: 'Пересобрать по всей истории',
  compactAllTip: 'Заново перескажет весь чат с самого начала и полностью обновит саммари. Полезно, если саммари устарело или потеряло важные детали.',
  compacting: 'Сжатие…',
  generating: 'Генерация…',
  save: 'Сохранить',
  nothingToGenerate: 'Нет новых сообщений для суммирования — саммари уже актуально.',
  generatedEmpty: 'ИИ не вернул корректного саммари — прежнее сохранено без изменений.',
  confirmClearTitle: 'Очистить саммари?',
  confirmClearText: 'Текст саммари и метка покрытия будут сброшены. Это действие нельзя отменить.',
  confirmClearYes: 'Очистить',
  confirmClearNo: 'Отмена',
  toasts: {
    saved: 'Саммари и промпт сохранены',
    aiGenerated: 'Саммари сгенерировано через ИИ',
    compacted: 'Чат сжат: старые сообщения убраны из контекста, их содержание — в саммари',
    nothingNew: 'Нет новых сообщений для суммирования',
    generatedEmpty: 'ИИ не вернул корректного саммари — прежнее сохранено',
    resetPrompt: 'Промпт сброшен к исходному',
    cleared: 'Саммари очищено',
  },
};
export const enModalSummary: ModalSummaryTranslations = {
  title: 'Story Summary',
  messagesCount: 'Messages: {count}',
  lastSummarySeq: 'Summary covers up to #{seq}',
  coverage: 'Covered up to message #{seq} of {total}',
  coverageNone: 'Summary is empty — no coverage yet',
  summaryTokens: 'Tokens: {count}',
  summaryTextLabel: 'Summary Text',
  summaryTextHint: '(inserted into prompt as [Story Summary])',
  summaryTextPlaceholder: 'Brief plot summary. Inserted into prompt as [Story Summary].',
  summaryPromptLabel: 'Summarization Prompt',
  summaryPromptHint: '(system instruction for AI)',
  summaryPromptPlaceholder: 'System prompt for neural summarization.',
  readMode: 'Read',
  editMode: 'Edit',
  advancedSection: 'Advanced: summarization prompt',
  resetToDefault: 'Reset',
  clear: 'Clear',
  generateViaLlm: 'Update summary',
  generateViaLlmTip: 'Adds only new messages after the last coverage marker to the summary. The existing part is not rewritten.',
  compactAll: 'Rebuild from full history',
  compactAllTip: 'Re-reads the entire chat from the beginning and replaces the summary completely. Useful when the summary is stale or missing important details.',
  compacting: 'Compacting…',
  generating: 'Generating…',
  save: 'Save',
  nothingToGenerate: 'No new messages to summarize — the summary is already up to date.',
  generatedEmpty: 'The AI did not return a valid summary — the previous one was kept unchanged.',
  confirmClearTitle: 'Clear the summary?',
  confirmClearText: 'The summary text and its coverage marker will be reset. This cannot be undone.',
  confirmClearYes: 'Clear',
  confirmClearNo: 'Cancel',
  toasts: {
    saved: 'Summary and prompt saved',
    aiGenerated: 'Summary generated via AI',
    compacted: 'Chat compacted: old messages left the context, their content lives in the summary',
    nothingNew: 'No new messages to summarize',
    generatedEmpty: 'AI returned no valid summary — previous one kept',
    resetPrompt: 'Prompt reset to default',
    cleared: 'Summary cleared',
  },
};
