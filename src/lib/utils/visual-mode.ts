export type VisualMode = 'Nothing' | 'Expressions Images' | 'SoW Live' | 'VRM';
const LEGACY_VRM_MODES = new Set(['VRM', 'VRM 3D Model/VRM']);
export type VisualKind = 'sprite' | 'sowlive' | 'vrm' | 'static';
export interface VisualModeInput {
  current_sow_system_mode?: string | null;
  expression_images_folder?: string | null;
  sowlive_model?: string | null;
  vrm_model_file?: string | null;
}
export interface ResolvedVisualMode {
  mode: VisualMode;
  kind: VisualKind;
  missing: Exclude<VisualMode, 'Nothing'> | null;
}
function trimmed(v: unknown): string {
  return typeof v === 'string' ? v.trim() : '';
}
export function normalizeVisualMode(raw: unknown): VisualMode {
  const s = trimmed(raw);
  if (LEGACY_VRM_MODES.has(s)) return 'VRM';
  if (s === 'Expressions Images' || s === 'SoW Live' || s === 'VRM') return s;
  return 'Nothing';
}
export function resolveVisualMode(char: VisualModeInput | null | undefined): ResolvedVisualMode {
  const mode = normalizeVisualMode(char?.current_sow_system_mode);
  if (mode === 'Expressions Images') {
    return trimmed(char?.expression_images_folder)
      ? { mode, kind: 'sprite', missing: null }
      : { mode, kind: 'static', missing: mode };
  }
  if (mode === 'SoW Live') {
    return trimmed(char?.sowlive_model)
      ? { mode, kind: 'sowlive', missing: null }
      : { mode, kind: 'static', missing: mode };
  }
  if (mode === 'VRM') {
    return trimmed(char?.vrm_model_file)
      ? { mode, kind: 'vrm', missing: null }
      : { mode, kind: 'static', missing: mode };
  }
  return { mode: 'Nothing', kind: 'static', missing: null };
}
