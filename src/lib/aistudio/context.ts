import type { StudioGenerationContext } from './generator';
import type { StudioDraft } from './types';
import { charactersStore } from '../stores/characters.svelte';
import { settingsStore } from '../stores/settings.svelte';

function lorebookContent(key: string): { name: string; text: string } {
  if (!key) return { name: '', text: '' };
  const books = settingsStore.userData?.lorebooks || {};
  const book = books[key];
  if (!book) return { name: key, text: '' };
  const entries = Array.isArray(book.entries) ? book.entries : [];
  const text = entries
    .slice(0, 10)
    .map((entry: any) => `[${entry.comment || entry.keys?.join('/') || 'Entry'}]: ${entry.content}`)
    .join('\n');
  return { name: String((book as any).name || key), text };
}

function characterContent(key: string): { name: string; text: string } {
  if (!key) return { name: '', text: '' };
  const characters = charactersStore.characters || [];
  const character = characters.find((item) => item.name === key || item.id === key);
  if (!character) return { name: key, text: '' };
  const description = String((character as any).description || character.tagline || '');
  return {
    name: character.name,
    text: `Name: ${character.name}\nTagline: ${character.tagline || ''}\nDescription: ${description}`,
  };
}

export function studioContextFor(draft: StudioDraft): StudioGenerationContext {
  const lorebook = lorebookContent(draft.context.lorebookKey);
  const character = characterContent(draft.context.characterKey);
  return {
    linkedLorebookName: lorebook.name || undefined,
    linkedLorebookText: lorebook.text || undefined,
    linkedCharacterName: character.name || undefined,
    linkedCharacterContext: character.text || undefined,
  };
}
