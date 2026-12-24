// Turns a clay profile into triangles, and turns a tap on the screen back into a spot on the pot.
import { arcTable, clamp, N, radiusAt, type Shape, WALL } from "./shape";

export const FLOATS = 9; // position 3, normal 3, uv 2, part 1
export const PART = { outer: 0, inner: 1, handle: 2 } as const;

const SEG = 96;
const TUBE_LEN = 26;
const TUBE_SEG = 12;

const COS: number[] = [];
const SIN: number[] = [];
for (let j = 0; j <= SEG; j++) {
  COS.push(Math.cos((j / SEG) * Math.PI * 2));
  SIN.push(Math.sin((j / SEG) * Math.PI * 2));
}

export interface Mesh {
  data: Float32Array;
  index: Uint16Array;
}

interface Ring {
  r: number;
  y: number;
  nr: number;
  ny: number;
  v: number;
  part: number;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** Spin a list of rings around the vertical axis. */
function lathe(rings: Ring[], extra: { data: number[]; index: number[] } = { data: [], index: [] }): Mesh {
  const row = SEG + 1;
  const count = rings.length * row;
  const data = new Float32Array(count * FLOATS + extra.data.length);
  const index = new Uint16Array((rings.length - 1) * SEG * 6 + extra.index.length);
  let o = 0;
  for (const g of rings) {
    for (let j = 0; j <= SEG; j++) {
      const c = COS[j]!;
      const s = SIN[j]!;
      data[o++] = g.r * c;
      data[o++] = g.y;
      data[o++] = g.r * s;
      data[o++] = g.nr * c;
      data[o++] = g.ny;
      data[o++] = g.nr * s;
      data[o++] = 1 - j / SEG; // so paint reads left to right from outside
      data[o++] = 1 - g.v;
      data[o++] = g.part;
    }
  }
  data.set(extra.data, o);
  let k = 0;
  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < SEG; j++) {
      const a = i * row + j;
      const b = a + row;
      index[k++] = a;
      index[k++] = b;
      index[k++] = a + 1;
      index[k++] = a + 1;
      index[k++] = b;
      index[k++] = b + 1;
    }
  }
  for (const i of extra.index) index[k++] = i + count;
  return { data, index };
}

/** The centre line of a handle, in the pot's own x/y plane (radius, height). */
export function handlePath(s: Shape): { x: number; y: number }[] {
  const t1 = 0.3;
  const t2 = s.handles === 2 ? 0.86 : 0.82;
  const y1 = t1 * s.h;
  const y2 = t2 * s.h;
  const x1 = radiusAt(s, t1) - 0.02;
  const x2 = radiusAt(s, t2) - 0.02;
  let belly = 0;
  for (let t = t1; t <= t2; t += 0.02) belly = Math.max(belly, radiusAt(s, t));
  const reach = belly + clamp(0.2 + s.h * 0.17, 0.26, 0.5);
  const pts: { x: number; y: number }[] = [];
  for (let i = 0; i <= TUBE_LEN; i++) {
    const u = i / TUBE_LEN;
    const a = (1 - u) ** 3;
    const b = 3 * (1 - u) ** 2 * u;
    const c = 3 * (1 - u) * u * u;
    const d = u ** 3;
    const c1 = (reach - 0.125 * (x1 + x2)) / 0.75;
    pts.push({
      x: a * x1 + b * c1 + c * c1 + d * x2,
      y: a * y1 + b * (y1 - 0.02) + c * (y2 + 0.12 * (y2 - y1)) + d * y2,
    });
  }
  return pts;
}

function handleMesh(s: Shape): { data: number[]; index: number[] } {
  const data: number[] = [];
  const index: number[] = [];
  const pts = handlePath(s);
  for (let n = 0; n < s.handles; n++) {
    const dir = n === 0 ? 1 : -1;
    const base = data.length / FLOATS;
    pts.forEach((p, i) => {
      const q0 = pts[Math.max(0, i - 1)]!;
      const q1 = pts[Math.min(pts.length - 1, i + 1)]!;
      const l = Math.hypot(q1.x - q0.x, q1.y - q0.y) || 1;
      const nx = (q1.y - q0.y) / l; // points away from the pot
      const ny = -(q1.x - q0.x) / l;
      const end = Math.abs(i / TUBE_LEN - 0.5) * 2;
      const flare = 1 + 0.45 * end ** 6;
      const thick = 0.052 * flare;
      const wide = 0.1 * flare;
      for (let j = 0; j <= TUBE_SEG; j++) {
        const a = (j / TUBE_SEG) * Math.PI * 2;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const nl = Math.hypot(ca / thick, sa / wide) || 1;
        const nn = ca / thick / nl;
        const nz = sa / wide / nl;
        data.push(
          dir * (p.x + nx * ca * thick), p.y + ny * ca * thick, sa * wide,
          dir * nx * nn, ny * nn, nz,
          j / TUBE_SEG, i / TUBE_LEN, PART.handle,
        );
      }
    });
    const row = TUBE_SEG + 1;
    for (let i = 0; i < TUBE_LEN; i++) {
      for (let j = 0; j < TUBE_SEG; j++) {
        const a = base + i * row + j;
        index.push(a, a + row, a + 1, a + 1, a + row, a + row + 1);
      }
    }
  }
  return { data, index };
}

export function potMesh(s: Shape): Mesh {
  const arc = arcTable(s);
  const rings: Ring[] = [];
  const dy = s.h / (N - 1);
  // rounded foot
  const f = s.r[0]!;
  rings.push({ r: f - 0.05, y: 0, nr: 0.3, ny: -0.95, v: 0, part: PART.outer });
  for (let i = 0; i < N; i++) {
    const a = s.r[Math.max(0, i - 1)]!;
    const b = s.r[Math.min(N - 1, i + 1)]!;
    const run = i === 0 || i === N - 1 ? dy : 2 * dy;
    const slope = (b - a) / run;
    const l = Math.hypot(1, slope);
    rings.push({
      r: s.r[i]!, y: Math.max(i * dy, i === 0 ? 0.03 : 0), nr: 1 / l, ny: -slope / l,
      v: arc.len[i]! / arc.total, part: PART.outer,
    });
  }
  // rounded lip
  const top = s.r[N - 1]!;
  const w = Math.min(WALL, top * 0.45);
  for (let k = 1; k <= 7; k++) {
    const a = (k / 8) * Math.PI;
    rings.push({
      r: top - w / 2 + Math.cos(a) * (w / 2), y: s.h + Math.sin(a) * (w / 2),
      nr: Math.cos(a), ny: Math.sin(a), v: 1, part: k < 5 ? PART.outer : PART.inner,
    });
  }
  // inside wall and floor
  const IN = 30;
  const floor = Math.min(0.1, s.h * 0.2);
  for (let i = 0; i <= IN; i++) {
    const y = s.h - (i / IN) * (s.h - floor);
    const t = y / s.h;
    const slope = (radiusAt(s, t + 0.02) - radiusAt(s, t - 0.02)) / (0.04 * s.h);
    const l = Math.hypot(1, slope);
    rings.push({
      r: Math.max(0.04, radiusAt(s, t) - w), y, nr: -1 / l, ny: slope / l,
      v: 1 - i / IN, part: PART.inner,
    });
  }
  const last = rings[rings.length - 1]!;
  rings.push({ r: last.r * 0.9, y: floor - 0.015, nr: -0.4, ny: 0.9, v: 0, part: PART.inner });
  rings.push({ r: 0, y: floor - 0.02, nr: 0, ny: 1, v: 0, part: PART.inner });
  return lathe(rings, s.handles ? handleMesh(s) : undefined);
}

/** A turned solid with hard edges, from [radius, height] corners listed from the top down. */
export function turned(corners: [number, number][]): Mesh {
  const rings: Ring[] = [];
  for (let i = 0; i < corners.length - 1; i++) {
    const [r0, y0] = corners[i]!;
    const [r1, y1] = corners[i + 1]!;
    const l = Math.hypot(r1 - r0, y1 - y0) || 1;
    const nr = (y0 - y1) / l;
    const ny = (r1 - r0) / l;
    rings.push({ r: r0, y: y0, nr, ny, v: 0, part: 0 }, { r: r1, y: y1, nr, ny, v: 0, part: 0 });
  }
  return lathe(rings);
}

export type Hit = { part: "body"; u: number; v: number } | { part: "handle" } | null;

/** Where does a ray (in the pot's own space) first touch the pot? */
export function pick(s: Shape, arc: { len: number[]; total: number }, o: Vec3, d: Vec3): Hit {
  const dy = s.h / (N - 1);
  let best = Number.POSITIVE_INFINITY;
  let hit: Hit = null;
  for (let i = 0; i < N - 1; i++) {
    const r0 = s.r[i]!;
    const k = (s.r[i + 1]! - r0) / dy;
    const y0 = i * dy;
    const c0 = r0 + k * (o.y - y0);
    const c1 = k * d.y;
    const A = d.x * d.x + d.z * d.z - c1 * c1;
    const B = 2 * (o.x * d.x + o.z * d.z - c0 * c1);
    const C = o.x * o.x + o.z * o.z - c0 * c0;
    const disc = B * B - 4 * A * C;
    if (disc < 0 || Math.abs(A) < 1e-9) continue;
    const q = Math.sqrt(disc);
    for (const t of [(-B - q) / (2 * A), (-B + q) / (2 * A)]) {
      if (t <= 0 || t >= best) continue;
      const y = o.y + d.y * t;
      if (y < y0 - 1e-6 || y > y0 + dy + 1e-6) continue;
      const x = o.x + d.x * t;
      const z = o.z + d.z * t;
      const r = Math.hypot(x, z);
      // skip the far side seen through the mouth of the pot
      if ((x * d.x + z * d.z) / r - k * d.y >= 0) continue;
      best = t;
      const u = Math.atan2(z, x) / (Math.PI * 2);
      const f = clamp((y - y0) / dy, 0, 1);
      hit = { part: "body", u: 1 - (u - Math.floor(u)), v: (arc.len[i]! * (1 - f) + arc.len[i + 1]! * f) / arc.total };
    }
  }
  if (s.handles) {
    const dl = Math.hypot(d.x, d.y, d.z);
    for (const p of handlePath(s)) {
      for (let n = 0; n < s.handles; n++) {
        const px = (n === 0 ? p.x : -p.x) - o.x;
        const py = p.y - o.y;
        const t = (px * d.x + py * d.y - o.z * d.z) / (dl * dl);
        if (t <= 0 || t > best) continue;
        const gap = Math.hypot(px - d.x * t, py - d.y * t, -o.z - d.z * t);
        if (gap < 0.12) return { part: "handle" };
      }
    }
  }
  return hit;
}
