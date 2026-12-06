export interface ModalAboutTranslations {
  ariaLabel: string;
  title: string;
  wordmark: string;
  tagline: string;
  versionLabel: string;
  motto: string;
  close: string;
  description1: string;
  description2: string;
  joinCommunity: string;
  discord: string;
  joinCommunitySuffix: string;
  features: {
    memoryTitle: string;
    memoryDesc: string;
    stageTitle: string;
    stageDesc: string;
    companionTitle: string;
    companionDesc: string;
    llmTitle: string;
    llmDesc: string;
  };
  footer: {
    madeWithLove: string;
    website: string;
    docs: string;
    support: string;
  };
}
export const ruModalAbout: ModalAboutTranslations = {
  ariaLabel: 'О программе',
  title: 'О программе',
  wordmark: 'SOUL OF WAIFU',
  tagline: 'SOUL SOLSTICE',  versionLabel: 'ВЕРСИЯ',
  motto: 'A HOME FOR EVERY SOUL',
  close: 'Закрыть',
  description1: '— десктопная программа, позволяющая вам вести масштабные и глубокие ролевые игры и создавать автономных полезных ИИ-компаньонов с возможностью их вывода на рабочий стол с полной приватностью и поддержкой как локальных языковых моделей, так и ведущих облачных нейросетей.',
  description2: 'Внутри Soul of Waifu - множество систем, которые помогут вам использовать нейросети для различных сценариев ролевых игр и взаимодействия с искусственным интеллектом. В их число входят Soul Memory (долговременная память персонажа), Soul Stage (ролевой режим в духе DnD с ИИ-мастером), Soul Companion (компаньон на рабочем столе) - и десятки других возможностей.',
  joinCommunity: 'Присоединяйтесь к сообществу в ',
  discord: 'Discord',
  joinCommunitySuffix: ', чтобы делиться персонажами, лорбуками, опытом и развивать Soul of Waifu вместе.',
  features: {
    memoryTitle: 'Soul Memory',
    memoryDesc: 'Многослойная долговременная память, дневники и эволюция отношений',
    stageTitle: 'Soul Stage',
    stageDesc: 'Расширенный ролевой режим в стиле DnD с отдельным ИИ-гейммастером',
    companionTitle: 'Soul Companion',
    companionDesc: 'Режим настольного компаньона с выводом SoW Live / VRM модели на рабочий стол',
    llmTitle: 'Локальные & Cloud LLM',
    llmDesc: 'Приватный встроенный llama.cpp (GGUF) и ведущие облачные API',
  },
  footer: {
    madeWithLove: 'Создано с любовью: ',
    website: 'Сайт',
    docs: 'Документация',
    support: 'Поддержать',
  },
};
export const enModalAbout: ModalAboutTranslations = {
  ariaLabel: 'About',
  title: 'About',
  wordmark: 'SOUL OF WAIFU',
  tagline: 'SOUL SOLSTICE',  versionLabel: 'VERSION',
  motto: 'A HOME FOR EVERY SOUL',
  close: 'Close',
  description1: '— a desktop application that lets you run large-scale, immersive role-playing games and create autonomous, helpful AI companions that can live on your desktop — all with complete privacy and support for both local language models and leading cloud neural networks.',
  description2: 'Soul of Waifu features a variety of systems that help you use AI for role-playing scenarios and interactions. These include Soul Memory (long-term memory for your character), Soul Stage (a D&D-style role-playing mode with an AI game master), Soul Companion (a desktop companion), and dozens of other features.',
  joinCommunity: 'Join our community on ',
  discord: 'Discord',
  joinCommunitySuffix: ' to share characters, lorebooks, and experiences, and to help Soul of Waifu grow together.',
  features: {
    memoryTitle: 'Soul Memory',
    memoryDesc: 'Multi-layered long-term memory, diaries, and evolving relationships',
    stageTitle: 'Soul Stage',
    stageDesc: 'Advanced D&D-style roleplay mode solo or with party guided by an AI Game Master',
    companionTitle: 'Soul Companion',
    companionDesc: 'Desktop companion mode displaying SoW Live or VRM models on your desktop',
    llmTitle: 'Local & Cloud LLMs',
    llmDesc: 'Private built-in llama.cpp (GGUF) and leading cloud provider APIs',
  },
  footer: {
    madeWithLove: 'Made with ❤️ by ',
    website: 'Website',
    docs: 'Docs',
    support: 'Support',
  },
};
