export interface StagePromptStrings {
  loreHeader: string;
  gmMoves: string;
  rulesetPbta: string;
  rulesetD100: string;
  genreGuideline: string;
  veilWhisper: string;
  veilThought: string;
}
export interface StagePromptTranslations {
  p: StagePromptStrings;
}
export const enStagePrompt: StagePromptTranslations = {
  p: {
    loreHeader: 'World lore:',
gmMoves: 'Dramaturgical Principles (peaks need valleys — the Narrative Rhythm block is the final word on pacing):\n1. Alternate pressure and release. After a victory, a resolved crisis, or an intense confrontation, give the party a breath (max 2 turns): quiet beats, tending wounds, loose ends - but ALWAYS with one quiet hook (an environmental trace, rumor, find, or sensory detail) and one visible next step. Never chain confrontation into confrontation, never spawn replacement enemies or trials right after a kill, and never answer victory with pure stillness.\n2. Present the situation so the player can see what is at stake and what a decision would cost — through what the world does, not through a menu.\n3. Telegraph before you strike: foreshadow every new danger at least one turn ahead. No ambushes out of nowhere.\n4. End on the world, matching the prescribed rhythm: pressing forward in a peak, breathing out in a valley — but even a valley ends with a thread forward (exit, rumor, quest pointer). Never close a turn by enumerating what the player could do next.\n5. Follow the Narrative Direction block: carry the story through its milestones in order, but never railroad. The milestone says WHAT the story is moving toward; the player decides how, at what cost, and whether it happens at all. Never mention the milestones themselves.',
    rulesetPbta: 'Action Resolution (2d6 PbtA): 10+ is a complete success with no cost. 7-9 is a mixed success with a complication, compromise, or minor cost. 6- is a failure prompting an immediate GM move / threat advancement.',
    rulesetD100: 'Action Resolution (D100 Roll-Under): Player must roll equal to or under their stat to succeed. Below 1/5th stat is an Extreme Success; 96-100 is a Fumble.',
    genreGuideline: 'Genre & Atmosphere ({genre}): ground scenes in concrete, verifiable detail — a specific object, number, sound or smell in the room — rather than a sweep of adjectives. One precise detail per beat; let the reader do the feeling.',
    veilWhisper: '[whisper you do not hear]',
    veilThought: '[inner thought, unheard]',
  },
};
export function stagePromptTable(): StagePromptStrings {
  return enStagePrompt.p;
}
