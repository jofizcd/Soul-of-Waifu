export interface ChainPoint {
  x: number;
  y: number;
}
export interface ChainOptions {
  k: number;
  damp: number;
  drive: number;
  limit: number;
}
export interface ChainState {
  remainder?: number;
  restX?: number[];
  base: ChainPoint;
  points: ChainPoint[];
  prev: ChainPoint[];
  lengths: number[];
  opts: ChainOptions;
  tip: ChainPoint;
}
export const DEFAULT_CHAIN_OPTIONS: ChainOptions = { k: 0.62, damp: 0.12, drive: 1, limit: 14 };
export function createChain(points: ChainPoint[], opts: Partial<ChainOptions> = {}): ChainState {
  const pts = points && points.length > 0 ? points.map((p) => ({ x: p.x, y: p.y })) : [{ x: 0, y: 0 }, { x: 0, y: 10 }];
  const lengths: number[] = [];
  for (let i = 1; i < pts.length; i++) {
    lengths.push(Math.max(0.5, Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y)));
  }
  const base = { x: pts[0].x, y: pts[0].y };
  return {
    base,
    restX: pts.map(p => p.x - base.x),
    points: pts.map((p) => ({ ...p })),
    prev: pts.map((p) => ({ ...p })),
    lengths,
    opts: {
      k: clamp(opts.k ?? DEFAULT_CHAIN_OPTIONS.k, 0.02, 3),
      damp: clamp(opts.damp ?? DEFAULT_CHAIN_OPTIONS.damp, 0, 1),
      drive: clamp(opts.drive ?? DEFAULT_CHAIN_OPTIONS.drive, 0, 5),
      limit: clamp(opts.limit ?? DEFAULT_CHAIN_OPTIONS.limit, 1, 200),
    },
    tip: {
      x: 0,
      y: (pts[pts.length - 1]?.y ?? 0) - base.y,
    },
  };
}
function clamp(v: number, lo: number, hi: number): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return lo;
  return Math.max(lo, Math.min(hi, n));
}
export function stepChain(
  state: ChainState,
  dt: number,
  input: { angleX?: number; angleY?: number; gravity?: number; wind?: number } = {},
): void {
  const step = clamp(dt, 0, 0.05);
  if (step <= 0 || state.points.length < 2) return;
  const h = 1 / 120;
  const elapsed = (state.remainder ?? 0) + step;
  const sub = Math.floor(elapsed / h + 1e-9);
  state.remainder = Math.max(0, elapsed - sub * h);
  const gravity = Number(input.gravity) || 0;
  const wind = Number(input.wind) || 0;
  const driveX = (Number(input.angleX) || 0) * state.opts.drive * 55;
  const driveY = (Number(input.angleY) || 0) * state.opts.drive * 55;
  for (let s = 0; s < sub; s++) {
    const g = h * h;
    for (let i = 1; i < state.points.length; i++) {
      const p = state.points[i];
      const prev = state.prev[i];
      const vx = (p.x - prev.x) * (1 - state.opts.damp);
      const vy = (p.y - prev.y) * (1 - state.opts.damp);
      prev.x = p.x;
      prev.y = p.y;
      const depth = i / (state.points.length - 1);
      const offset = p.x - state.base.x - (state.restX?.[i] ?? 0);
      p.x += vx + (driveX * depth + wind - offset * (36 + 84 * state.opts.k)) * g;
      p.y += vy + (driveY * depth + gravity) * g;
    }
    for (let pass = 0; pass < 3; pass++) {
      state.points[0].x = state.base.x;
      state.points[0].y = state.base.y;
      for (let i = 1; i < state.points.length; i++) {
        const a = state.points[i - 1];
        const b = state.points[i];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 0.0001;
        const target = state.lengths[i - 1];
        const diff = (d - target) / d;
        const kx = state.opts.k * diff;
        b.x -= dx * kx;
        b.y -= dy * kx;
        const rest = state.base.x + (state.restX?.[i] ?? 0);
        b.x = clamp(b.x, rest - state.opts.limit, rest + state.opts.limit);
      }
    }
  }
  const last = state.points[state.points.length - 1];
  state.tip.x = last.x - state.base.x - (state.restX?.[state.points.length - 1] ?? 0);
  state.tip.y = last.y - state.base.y;
}
export function chainTipOffset(state: ChainState): ChainPoint {
  return { x: state.tip.x, y: state.tip.y };
}
export function stepChains(
  chains: Map<string, ChainState>,
  dt: number,
  input: { angleX?: number; angleY?: number; gravity?: number; wind?: number } = {},
): void {
  for (const chain of chains.values()) stepChain(chain, dt, input);
}
