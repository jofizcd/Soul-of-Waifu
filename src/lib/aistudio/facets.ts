export const SUGGESTED_GENRES: readonly string[] = [
  'Fantasy',
  'Cyberpunk',
  'Sci-Fi',
  'Urban Fantasy',
  'Dark Fantasy',
  'Anime / Slice of Life',
  'Post-Apocalyptic',
  'Supernatural',
  'Steampunk',
  'Mystery',
];

export const SUGGESTED_ROLES: readonly string[] = [
  'Companion',
  'Mentor',
  'Rival / Nemesis',
  'Guardian / Protector',
  'Leader / Commander',
  'Mage / Scholar',
  'Rogue / Thief',
  'Healer / Medic',
  'Scientist / Engineer',
  'Detective / Investigator',
];

export function uniqueFacets(selected: readonly string[], suggestions: readonly string[]): string[] {
  return Array.from(new Set([...selected, ...suggestions]));
}

export function filterFacets(items: readonly string[], query: string): string[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...items];
  return items.filter((item) => item.toLowerCase().includes(q));
}

export function toggleFacet(selected: readonly string[], value: string): string[] {
  const facet = value.trim();
  if (!facet) return [...selected];
  return selected.includes(facet)
    ? selected.filter((item) => item !== facet)
    : [...selected, facet];
}

export function addFacet(selected: readonly string[], value: string): string[] {
  const facet = value.trim().replace(/^#/, '');
  if (!facet || selected.includes(facet)) return [...selected];
  return [...selected, facet];
}

export function removeFacet(selected: readonly string[], value: string): string[] {
  return selected.filter((item) => item !== value);
}

export function selectedFirst(selected: readonly string[], suggestions: readonly string[]): string[] {
  return [...selected, ...suggestions.filter((item) => !selected.includes(item))];
}
