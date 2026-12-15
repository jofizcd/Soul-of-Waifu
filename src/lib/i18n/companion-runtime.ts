export interface CompanionRuntimeText {
  saveFailed: string;
  visionNoModel: string;
  visionTextOnly: string;
  screenshotOff: string;
  screenshotFailed: string;
  screenshotProcessFailed: string;
  screenshotDeclined: string;
  clipboardOff: string;
  clipboardDeclined: string;
  clipboardReadFailed: string;
  clipboardApproval: string;
  clipboardBusy: string;
  truncatedNote: string;
  reminderConfirm: (text: string, when: string, daily: boolean) => string;
  focusStart: (minutes: number, label: string) => string;
  focusOff: string;
  focusDone: (cycles: number) => string;
  breakOver: string;
}

export const companionPrompts = {
  visionDirective:
    'VISION_ANALYSIS: The user asked you to look at their screen. Describe what you see on the screenshot in detail, analyze their active workspace, and give your friendly personal feedback on their current activity in first person as their companion.',
  visionPrompt: 'Look at my screen and share your thoughts about what you see.',
  clipboardDirective:
    'CLIPBOARD_ANALYSIS: The user requested that you read their clipboard. Read and analyze the copied content, and provide your helpful thoughts in first person as their companion.',
  clipboardPrompt: (text: string, truncated: string) =>
    `Here is what is in my clipboard:\n"${text}${truncated}"\nWhat do you think about it?`,
  proactivePrompt: 'Say something to me or share your thoughts right now.',
  proactiveDirective:
    'PROACTIVE_SPEAK: The user clicked "Say something". Say something pleasant, interesting, or warm in first person.',
  wanderingPrompt: (thoughts: string) =>
    `What is on your mind right now? Share your thoughts${thoughts ? ` (your recent thoughts: ${thoughts})` : ''}.`,
  wanderingDirective:
    'WANDERING_MIND: The user asked what is on your mind. Sincerely and warmly share your thoughts in first person as a companion (referring to your inner notes/thoughts).',
  greetingPrompt: (period: string) =>
    `Companion window just opened (${period}). Greet me briefly and warmly in 1-2 sentences, without clichés.`,
  toolObligation:
    '[TOOL OBLIGATION] Tools listed in capabilities are real and available. When the user asks for an action a tool can do, you MUST call the tool — text alone is a failure. Never say "I cannot do that", call list/inspect first if unsure.',
};

export const companionRuntimeRu: CompanionRuntimeText = {
  saveFailed: 'Не удалось сохранить сообщение в чате.',
  visionNoModel: '❌ Модель ИИ не настроена или недоступна.',
  visionTextOnly: 'Эта модель не принимает изображения. Я могу ответить по тексту и последним результатам.',
  screenshotOff: '❌ Снимок экрана выключен в настройках.',
  screenshotFailed: '❌ Не удалось сделать снимок экрана.',
  screenshotProcessFailed: '❌ Не удалось обработать снимок экрана.',
  screenshotDeclined: '⚠️ Снимок экрана отключен или отклонен.',
  clipboardOff: 'Чтение буфера выключено в настройках.',
  clipboardDeclined: 'Чтение буфера отклонено.',
  clipboardReadFailed: '❌ Не удалось прочитать буфер обмена.',
  clipboardApproval: '⏸️ Чтение буфера требует подтверждения.',
  clipboardBusy: '❌ Не удалось прочитать буфер обмена (занят или недоступен).',
  truncatedNote: '…[обрезано]',
  reminderConfirm: (text, when, daily) =>
    `Запомнила: «${text}» — напомню в ${when}${daily ? ' (каждый день)' : ''}.`,
  focusStart: (minutes, label) =>
    `Фокусируемся ${minutes} мин${label ? ` — ${label}` : ''}. Я рядом и не буду отвлекать.`,
  focusOff: 'Фокус-режим выключен.',
  focusDone: (cycles) => `Отличная работа! Фокус №${cycles} завершён. Отдохнём 5 минут?`,
  breakOver: 'Перерыв окончен, я снова с тобой. Продолжим?',
};

export const companionRuntimeEn: CompanionRuntimeText = {
  saveFailed: 'Could not save this message to chat.',
  visionNoModel: '❌ AI model is not configured or unavailable.',
  visionTextOnly: 'This model does not accept images. I can answer from text and the last known results.',
  screenshotOff: '❌ Screenshots are off in Settings.',
  screenshotFailed: '❌ Failed to capture screenshot.',
  screenshotProcessFailed: '❌ Failed to process screenshot.',
  screenshotDeclined: '⚠️ Screenshot was disabled or declined.',
  clipboardOff: 'Clipboard access is disabled in Settings.',
  clipboardDeclined: 'Clipboard access was declined.',
  clipboardReadFailed: '❌ Failed to read clipboard.',
  clipboardApproval: '⏸️ Clipboard read needs approval.',
  clipboardBusy: '❌ Clipboard unavailable (busy or non-text content).',
  truncatedNote: '…[truncated]',
  reminderConfirm: (text, when, daily) => `Got it: "${text}" — I'll remind you at ${when}${daily ? ' (daily)' : ''}.`,
  focusStart: (minutes, label) => `Focusing for ${minutes} min${label ? ` — ${label}` : ''}. I'll stay quiet by your side.`,
  focusOff: 'Focus mode off.',
  focusDone: (cycles) => `Great work! Focus #${cycles} done. Take a 5 minute break?`,
  breakOver: 'Break is over, I am back with you. Ready to continue?',
};
