export type ModelSizeClass = '7b' | '12b' | 'small';
const SIZE_PATTERNS: Record<ModelSizeClass, RegExp> = {
  '7b': /(^|[^0-9a-z])(7b|8b)(?!it)([^0-9]|$)/i,
  '12b': /(^|[^0-9a-z])(1[2-4]b)([^0-9]|$)/i,
  small: /(^|[^0-9a-z])(0\.\d+b|[1-4]b)([^0-9]|$)/i,
};
export function matchesSizeClass(modelId: string, cls: ModelSizeClass): boolean {
  const re = SIZE_PATTERNS[cls];
  if (!re) return true;
  re.lastIndex = 0;
  return re.test(modelId || '');
}
