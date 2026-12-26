export const SCENARIO_MENU_LIMIT = 8;
export type CompanionMenuSize = 'small' | 'medium' | 'large';
const SIZE_ORDER: Record<CompanionMenuSize, { w: number; h: number }> = {
  small: { w: 320, h: 480 },
  medium: { w: 440, h: 660 },
  large: { w: 600, h: 900 },
};
export function petSizeFor(preset: CompanionMenuSize): { w: number; h: number } {
  return SIZE_ORDER[preset];
}
export function sizePresetForWidth(width: number): CompanionMenuSize {
  const w = Number(width) || SIZE_ORDER.medium.w;
  if (w <= (SIZE_ORDER.small.w + SIZE_ORDER.medium.w) / 2) return 'small';
  if (w >= (SIZE_ORDER.medium.w + SIZE_ORDER.large.w) / 2) return 'large';
  return 'medium';
}
