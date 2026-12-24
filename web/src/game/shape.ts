// The clay: a surface of revolution stored as N radii from foot (0) to rim (N-1).

export const N = 72;
export const WALL = 0.075;
export const LIMITS = { rMin: 0.15, rMax: 1.25, footMin: 0.28, hMin: 0.34, hMax: 2.8 };

export type Handles = 0 | 1 | 2;

export interface Shape {
  r: number[];
  h: number;
  handles: Handles;
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function freshClay(): Shape {
  const r: number[] = [];
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1);
    r.push(0.74 + 0.1 * Math.sin(Math.PI * Math.min(1, t * 1.15)) - 0.05 * t);
  }
  return { r, h: 0.95, handles: 0 };
}

export function cloneShape(s: Shape): Shape {
  return { r: s.r.slice(), h: s.h, handles: s.handles };
}

export function radiusAt(s: Shape, t: number): number {
  const x = clamp(t, 0, 1) * (N - 1);
  const i = Math.min(N - 2, Math.floor(x));
  const f = x - i;
  return s.r[i]! * (1 - f) + s.r[i + 1]! * f;
}

/** Keep the wall inside the wheel's limits and free of cliffs the clay couldn't hold. */
function settle(s: Shape, outward: boolean): void {
  const { r } = s;
  const step = (2.6 * s.h) / (N - 1);
  for (let i = 0; i < N; i++) r[i] = clamp(r[i]!, i < 4 ? LIMITS.footMin : LIMITS.rMin, LIMITS.rMax);
  if (outward) {
    for (let i = 1; i < N; i++) r[i] = Math.max(r[i]!, r[i - 1]! - step);
    for (let i = N - 2; i >= 0; i--) r[i] = Math.max(r[i]!, r[i + 1]! - step);
  } else {
    for (let i = 1; i < N; i++) r[i] = Math.min(r[i]!, r[i - 1]! + step);
    for (let i = N - 2; i >= 0; i--) r[i] = Math.min(r[i]!, r[i + 1]! + step);
  }
}

/** Push (dr < 0) or pull (dr > 0) the wall around height t. `width` is in world units. */
export function pushClay(s: Shape, t: number, dr: number, width: number): void {
  for (let i = 0; i < N; i++) {
    const d = ((i / (N - 1) - t) * s.h) / width;
    s.r[i] = s.r[i]! + dr * Math.exp(-d * d);
  }
  settle(s, dr > 0);
  sponge(s, t, width * 1.5, 0.12);
}

export function stretchClay(s: Shape, dh: number): void {
  const before = s.h;
  s.h = clamp(s.h + dh, LIMITS.hMin, LIMITS.hMax);
  // Clay is not endless: pulling a pot up thins it a little, pressing it down spreads it.
  const k = (before / s.h) ** 0.12;
  for (let i = 0; i < N; i++) s.r[i] = s.r[i]! * k;
  settle(s, k > 1);
}

/** Smooth bumps around height t. */
export function sponge(s: Shape, t: number, width: number, amount: number): void {
  const src = s.r.slice();
  for (let i = 0; i < N; i++) {
    const d = ((i / (N - 1) - t) * s.h) / width;
    const w = amount * Math.exp(-d * d);
    const a = src[Math.max(0, i - 1)]!;
    const b = src[Math.min(N - 1, i + 1)]!;
    s.r[i] = src[i]! * (1 - w) + ((a + b) / 2) * w;
  }
}

/** How much two silhouettes overlap, as a friendly 0-100. */
export function matchScore(a: Shape, b: Shape): number {
  const top = Math.max(a.h, b.h);
  let inter = 0;
  let union = 0;
  const M = 140;
  for (let i = 0; i < M; i++) {
    const y = ((i + 0.5) / M) * top;
    const ra = y <= a.h ? radiusAt(a, y / a.h) : 0;
    const rb = y <= b.h ? radiusAt(b, y / b.h) : 0;
    inter += Math.min(ra, rb);
    union += Math.max(ra, rb);
  }
  const iou = inter / union;
  let score = clamp(((iou - 0.5) / (0.955 - 0.5)) * 100, 0, 100);
  if (a.handles !== b.handles) score = Math.max(0, score - 20);
  return Math.round(score);
}

/** Arc length from foot to rim: s[i] for each radius, so paint isn't stretched on curves. */
export function arcTable(s: Shape): { len: number[]; total: number } {
  const len = [0];
  const dy = s.h / (N - 1);
  for (let i = 1; i < N; i++) len.push(len[i - 1]! + Math.hypot(s.r[i]! - s.r[i - 1]!, dy));
  return { len, total: len[N - 1]! };
}

/** Radius at paint coordinate v (0 foot, 1 rim, measured along the wall). */
export function radiusAtV(s: Shape, arc: { len: number[]; total: number }, v: number): number {
  const want = clamp(v, 0, 1) * arc.total;
  let i = 1;
  while (i < N - 1 && arc.len[i]! < want) i++;
  const a = arc.len[i - 1]!;
  const b = arc.len[i]!;
  const f = b > a ? clamp((want - a) / (b - a), 0, 1) : 0;
  return s.r[i - 1]! * (1 - f) + s.r[i]! * f;
}

/** Build a shape from a few [height 0-1, radius] knots with a smooth curve through them. */
export function fromKnots(knots: [number, number][], h: number, handles: Handles = 0): Shape {
  const r: number[] = [];
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1);
    let k = 0;
    while (k < knots.length - 2 && t > knots[k + 1]![0]) k++;
    const p1 = knots[k]!;
    const p2 = knots[k + 1]!;
    const p0 = knots[k - 1] ?? p1;
    const p3 = knots[k + 2] ?? p2;
    const span = p2[0] - p1[0];
    const u = clamp((t - p1[0]) / span, 0, 1);
    const m1 = p0 === p1 ? (p2[1] - p1[1]) / span : (p2[1] - p0[1]) / (p2[0] - p0[0]);
    const m2 = p3 === p2 ? (p2[1] - p1[1]) / span : (p3[1] - p1[1]) / (p3[0] - p1[0]);
    const u2 = u * u;
    const u3 = u2 * u;
    const v =
      (2 * u3 - 3 * u2 + 1) * p1[1] +
      (u3 - 2 * u2 + u) * span * m1 +
      (-2 * u3 + 3 * u2) * p2[1] +
      (u3 - u2) * span * m2;
    r.push(clamp(v, LIMITS.rMin, LIMITS.rMax));
  }
  return { r, h, handles };
}
