export const FOLDER_ALL = 'All';
export const FOLDER_FAVORITES = 'Favorites';

const LEGACY_ALL = 'Все';
const LEGACY_FAVORITES = 'Избранное';
export const LEGACY_DEFAULT_CHAT_NAME = 'Основной';

export function normalizeFolderName(name: string | null | undefined): string {
  const value = (name ?? '').trim();
  if (!value) return FOLDER_ALL;
  const lower = value.toLowerCase();
  if (value === LEGACY_ALL || lower === 'all') return FOLDER_ALL;
  if (value === LEGACY_FAVORITES || lower === 'favorites' || lower === 'favourites') {
    return FOLDER_FAVORITES;
  }
  return value;
}

export function isAllFolder(name: string | null | undefined): boolean {
  return normalizeFolderName(name) === FOLDER_ALL;
}

export function isFavoritesFolder(name: string | null | undefined): boolean {
  return normalizeFolderName(name) === FOLDER_FAVORITES;
}

export function isCustomFolder(name: string | null | undefined): boolean {
  const normalized = normalizeFolderName(name);
  return normalized !== FOLDER_ALL && normalized !== FOLDER_FAVORITES;
}
