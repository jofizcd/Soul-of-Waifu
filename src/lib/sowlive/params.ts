export type SowParamGroup = 'head' | 'body' | 'eyes' | 'brows' | 'mouth' | 'physics';
export interface SowParamMeta {
  id: string;
  min: number;
  max: number;
  def: number;
  group: SowParamGroup;
}
export const SOW_PARAMS: readonly SowParamMeta[] = [
  { id: 'SowAngleX', min: -30, max: 30, def: 0, group: 'head' },
  { id: 'SowAngleY', min: -30, max: 30, def: 0, group: 'head' },
  { id: 'SowAngleZ', min: -30, max: 30, def: 0, group: 'head' },
  { id: 'SowBodyAngleX', min: -10, max: 10, def: 0, group: 'body' },
  { id: 'SowBodyAngleY', min: -10, max: 10, def: 0, group: 'body' },
  { id: 'SowBodyAngleZ', min: -10, max: 10, def: 0, group: 'body' },
  { id: 'SowEyeLOpen', min: 0, max: 1, def: 1, group: 'eyes' },
  { id: 'SowEyeROpen', min: 0, max: 1, def: 1, group: 'eyes' },
  { id: 'SowEyeLSmile', min: 0, max: 1, def: 0, group: 'eyes' },
  { id: 'SowEyeRSmile', min: 0, max: 1, def: 0, group: 'eyes' },
  { id: 'SowEyeForm', min: -1, max: 1, def: 0, group: 'eyes' },
  { id: 'SowEyeBallX', min: -1, max: 1, def: 0, group: 'eyes' },
  { id: 'SowEyeBallY', min: -1, max: 1, def: 0, group: 'eyes' },
  { id: 'SowBrowLY', min: -1, max: 1, def: 0, group: 'brows' },
  { id: 'SowBrowRY', min: -1, max: 1, def: 0, group: 'brows' },
  { id: 'SowBrowLX', min: -1, max: 1, def: 0, group: 'brows' },
  { id: 'SowBrowRX', min: -1, max: 1, def: 0, group: 'brows' },
  { id: 'SowBrowLAngle', min: -1, max: 1, def: 0, group: 'brows' },
  { id: 'SowBrowRAngle', min: -1, max: 1, def: 0, group: 'brows' },
  { id: 'SowBrowLForm', min: -1, max: 1, def: 0, group: 'brows' },
  { id: 'SowBrowRForm', min: -1, max: 1, def: 0, group: 'brows' },
  { id: 'SowMouthOpen', min: 0, max: 1, def: 0, group: 'mouth' },
  { id: 'SowMouthForm', min: -1, max: 1, def: 0, group: 'mouth' },
  { id: 'SowMouthShape', min: -1, max: 1, def: 0.2, group: 'mouth' },
  { id: 'SowVowel', min: -1, max: 1, def: 0, group: 'mouth' },
  { id: 'SowBreath', min: 0, max: 1, def: 0, group: 'physics' },
  { id: 'SowCheek', min: 0, max: 1, def: 0, group: 'physics' },
  { id: 'SowShoulderY', min: -1, max: 1, def: 0, group: 'body' },
  { id: 'SowHairFront', min: -1, max: 1, def: 0, group: 'physics' },
  { id: 'SowHairSide', min: -1, max: 1, def: 0, group: 'physics' },
  { id: 'SowHairBack', min: -1, max: 1, def: 0, group: 'physics' },
];
export const SOW_PARAM_RANGES: Readonly<Record<string, [number, number]>> = Object.fromEntries(
  SOW_PARAMS.map((p) => [p.id, [p.min, p.max] as [number, number]]),
);
export const SOW_PARAM_DEFAULTS: Readonly<Record<string, number>> = Object.fromEntries(
  SOW_PARAMS.map((p) => [p.id, p.def]),
);
export function clampSowParam(id: string, v: number): number {
  const range = SOW_PARAM_RANGES[id];
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  if (!range) return n;
  return Math.max(range[0], Math.min(range[1], n));
}
