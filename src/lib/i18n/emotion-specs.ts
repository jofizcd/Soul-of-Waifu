export interface EmotionSpec {
  id: string;
  filename: string;
  emoji: string;
  ru: string;
  en: string;
}

export const EMOTION_SPECS: EmotionSpec[] = [
  { id: 'neutral', filename: 'neutral.png', emoji: '😐', ru: 'Нейтральное / Базовое', en: 'Neutral / Base' },
  { id: 'joy', filename: 'joy.png', emoji: '😊', ru: 'Радость / Счастье', en: 'Joy / Happy' },
  { id: 'amusement', filename: 'amusement.png', emoji: '😄', ru: 'Веселье / Смех', en: 'Amusement' },
  { id: 'excitement', filename: 'excitement.png', emoji: '🤩', ru: 'Восторг / Азарт', en: 'Excitement' },
  { id: 'admiration', filename: 'admiration.png', emoji: '✨', ru: 'Восхищение', en: 'Admiration' },
  { id: 'optimism', filename: 'optimism.png', emoji: '🌟', ru: 'Оптимизм / Надежда', en: 'Optimism' },
  { id: 'pride', filename: 'pride.png', emoji: '😏', ru: 'Гордость / Триумф', en: 'Pride' },
  { id: 'relief', filename: 'relief.png', emoji: '😌', ru: 'Облегчение', en: 'Relief' },
  { id: 'approval', filename: 'approval.png', emoji: '👍', ru: 'Одобрение', en: 'Approval' },
  { id: 'gratitude', filename: 'gratitude.png', emoji: '🙏', ru: 'Благодарность', en: 'Gratitude' },
  { id: 'love', filename: 'love.png', emoji: '❤️', ru: 'Любовь / Нежность', en: 'Love' },
  { id: 'caring', filename: 'caring.png', emoji: '🥰', ru: 'Забота / Сочувствие', en: 'Caring' },
  { id: 'desire', filename: 'desire.png', emoji: '🫦', ru: 'Желание / Страсть', en: 'Desire' },
  { id: 'embarrassment', filename: 'embarrassment.png', emoji: '😳', ru: 'Смущение / Румянец', en: 'Embarrassment' },
  { id: 'curiosity', filename: 'curiosity.png', emoji: '🤔', ru: 'Любопытство', en: 'Curiosity' },
  { id: 'surprise', filename: 'surprise.png', emoji: '😲', ru: 'Удивление / Шок', en: 'Surprise' },
  { id: 'realization', filename: 'realization.png', emoji: '💡', ru: 'Осознание', en: 'Realization' },
  { id: 'confusion', filename: 'confusion.png', emoji: '🤨', ru: 'Замешательство', en: 'Confusion' },
  { id: 'anger', filename: 'anger.png', emoji: '😡', ru: 'Гнев / Ярость', en: 'Anger' },
  { id: 'annoyance', filename: 'annoyance.png', emoji: '😒', ru: 'Раздражение', en: 'Annoyance' },
  { id: 'disapproval', filename: 'disapproval.png', emoji: '👎', ru: 'Неодобрение', en: 'Disapproval' },
  { id: 'disappointment', filename: 'disappointment.png', emoji: '😞', ru: 'Разочарование', en: 'Disappointment' },
  { id: 'disgust', filename: 'disgust.png', emoji: '🤢', ru: 'Отвращение', en: 'Disgust' },
  { id: 'sadness', filename: 'sadness.png', emoji: '😢', ru: 'Грусть / Печаль', en: 'Sadness' },
  { id: 'grief', filename: 'grief.png', emoji: '😭', ru: 'Горе / Скорбь', en: 'Grief' },
  { id: 'fear', filename: 'fear.png', emoji: '😨', ru: 'Страх / Испуг', en: 'Fear' },
  { id: 'nervousness', filename: 'nervousness.png', emoji: '😰', ru: 'Нервозность', en: 'Nervousness' },
  { id: 'remorse', filename: 'remorse.png', emoji: '🥺', ru: 'Раскаяние / Вина', en: 'Remorse' },
];
