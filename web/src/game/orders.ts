import { BANDS, GLAZES, STAMPS } from "./catalog";
import type { Op } from "./paint";
import { clamp, fromKnots, type Handles, matchScore, type Shape } from "./shape";

export type Rng = () => number;

export function seeded(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Form {
  name: string;
  h: number;
  handles?: Handles;
  /** 1 easy to 3 hard. */
  level: number;
  knots: [number, number][];
}

export const FORMS: Form[] = [
  { name: "cereal bowl", h: 0.8, level: 1, knots: [[0, 0.42], [0.2, 0.62], [0.5, 0.86], [0.8, 0.99], [1, 1.04]] },
  { name: "tumbler", h: 1.5, level: 1, knots: [[0, 0.52], [0.3, 0.56], [0.7, 0.62], [1, 0.68]] },
  { name: "coffee mug", h: 1.25, handles: 1, level: 1, knots: [[0, 0.6], [0.2, 0.67], [0.6, 0.68], [1, 0.66]] },
  { name: "flower pot", h: 1.35, level: 1, knots: [[0, 0.55], [0.5, 0.74], [0.8, 0.86], [0.86, 0.95], [1, 0.97]] },
  { name: "moon jar", h: 1.8, level: 2, knots: [[0, 0.45], [0.2, 0.84], [0.5, 1.06], [0.8, 0.84], [0.95, 0.5], [1, 0.5]] },
  { name: "bud vase", h: 1.9, level: 2, knots: [[0, 0.42], [0.18, 0.68], [0.38, 0.72], [0.6, 0.42], [0.78, 0.22], [0.92, 0.22], [1, 0.3]] },
  { name: "ginger jar", h: 1.9, level: 2, knots: [[0, 0.46], [0.3, 0.62], [0.62, 0.9], [0.8, 0.82], [0.9, 0.5], [1, 0.5]] },
  { name: "trumpet vase", h: 2.2, level: 2, knots: [[0, 0.5], [0.15, 0.42], [0.4, 0.34], [0.7, 0.44], [0.9, 0.7], [1, 0.88]] },
  { name: "honey pot", h: 1.4, level: 2, knots: [[0, 0.55], [0.25, 0.82], [0.55, 0.88], [0.82, 0.68], [0.9, 0.62], [1, 0.72]] },
  { name: "water jug", h: 2, handles: 1, level: 2, knots: [[0, 0.5], [0.25, 0.76], [0.45, 0.78], [0.7, 0.48], [0.85, 0.42], [1, 0.54]] },
  { name: "tall bottle", h: 2.5, level: 3, knots: [[0, 0.48], [0.15, 0.6], [0.4, 0.62], [0.55, 0.46], [0.66, 0.24], [0.92, 0.19], [1, 0.26]] },
  { name: "two-handled urn", h: 2.35, handles: 2, level: 3, knots: [[0, 0.38], [0.22, 0.62], [0.5, 0.84], [0.68, 0.64], [0.8, 0.36], [0.92, 0.34], [1, 0.46]] },
  { name: "gourd vase", h: 2.3, level: 3, knots: [[0, 0.46], [0.14, 0.74], [0.3, 0.82], [0.48, 0.52], [0.56, 0.42], [0.72, 0.52], [0.88, 0.32], [1, 0.26]] },
  { name: "wide platter", h: 0.4, level: 2, knots: [[0, 0.6], [0.3, 0.82], [0.7, 1.06], [1, 1.2]] },
];

interface Hue {
  word: string;
  glazes: number[];
}

export const HUES: Hue[] = [
  { word: "blue", glazes: [2, 3, 12, 13, 20] },
  { word: "green", glazes: [4, 5, 13, 14, 18] },
  { word: "yellow", glazes: [6, 17] },
  { word: "orange", glazes: [7] },
  { word: "red", glazes: [8, 19] },
  { word: "pink", glazes: [9, 16] },
  { word: "purple", glazes: [10, 15] },
  { word: "white", glazes: [0] },
  { word: "black", glazes: [1, 20] },
  { word: "brown", glazes: [11] },
];

export type Extra = { k: "band"; i: number } | { k: "stamp"; i: number } | null;

export interface Order {
  id: string;
  who: string;
  face: number;
  form: number;
  /** Small changes to the form so no two orders are quite alike. */
  tall: number;
  wide: number;
  hue: number;
  extra: Extra;
  pay: number;
  daily?: boolean;
}

const NAMES = [
  "Ivy", "Marlow", "Tomas", "Noor", "Wren", "Kofi", "Greta", "Sunny", "Hana", "Otis", "Bea", "Lars",
  "Priyanka", "Jun", "Odette", "Rafi", "Mabel", "Ezra", "Tilly", "Anouk", "Bruno", "Saffron", "Milo", "Yara",
];

const HELLOS = [
  "I'm after a", "Could you make me a", "My kitchen needs a", "I'd love a", "It's a gift: a", "For my windowsill, a", "I broke my old one. A",
];

export function orderShape(o: Order): Shape {
  const f = FORMS[o.form]!;
  return fromKnots(f.knots.map(([t, r]) => [t, r * o.wide]), clamp(f.h * o.tall, 0.36, 2.7), f.handles ?? 0);
}

function pickFrom<T>(rng: Rng, list: T[]): T {
  return list[Math.floor(rng() * list.length)]!;
}

/** `done` is how many orders have been delivered; requests slowly get trickier. */
export function makeOrder(rng: Rng, done: number, avoid: Order[] = [], daily?: string): Order {
  const level = daily ? 3 : done < 2 ? 1 : done < 6 ? 2 : 3;
  const used = new Set(avoid.map((o) => o.form));
  const names = new Set(avoid.map((o) => o.who));
  const pool = FORMS.map((f, i) => ({ f, i })).filter((x) => x.f.level <= level && !used.has(x.i));
  const { f, i } = pickFrom(rng, pool);
  const free = (list: { price: number }[]) => list.map((x, k) => (x.price === 0 ? k : -1)).filter((k) => k >= 0);
  const wantsExtra = daily ? true : rng() < (done < 1 ? 0 : done < 4 ? 0.5 : 0.8);
  let extra: Extra = null;
  if (wantsExtra) {
    extra = rng() < 0.55 ? { k: "band", i: pickFrom(rng, free(BANDS)) } : { k: "stamp", i: pickFrom(rng, free(STAMPS)) };
  }
  const base = 20 + f.level * 12 + (extra ? 10 : 0);
  // no two people on the board ask for the same colour or in the same words
  const hues = HUES.map((_, k) => k).filter((k) => !avoid.some((o) => o.hue === k));
  const hellos = HELLOS.map((_, k) => k).filter((k) => !avoid.some((o) => o.face % HELLOS.length === k));
  const wobble = done < 2 && !daily ? 0 : 0.12;
  return {
    id: daily ? `day-${daily}` : `o${Math.floor(rng() * 1e9).toString(36)}`,
    who: pickFrom(rng, NAMES.filter((n) => !names.has(n))),
    face: Math.floor(rng() * 1e5) * HELLOS.length + pickFrom(rng, hellos),
    form: i,
    tall: 1 + (rng() * 2 - 1) * wobble,
    wide: 1 + (rng() * 2 - 1) * wobble * 0.6,
    hue: pickFrom(rng, hues),
    extra,
    pay: daily ? base * 2 : base,
    daily: Boolean(daily),
  };
}

export function dailyOrder(day: string): Order {
  let seed = 7;
  for (const ch of day) seed = Math.imul(seed ^ ch.charCodeAt(0), 16777619);
  return makeOrder(seeded(seed), 8, [], day);
}

export function extraWords(e: Extra): string {
  if (!e) return "";
  if (e.k === "band") return `a ${BANDS[e.i]!.name.toLowerCase()} band`;
  return `${STAMPS[e.i]!.name.toLowerCase()} stamps`;
}

export function orderText(o: Order): string {
  const f = FORMS[o.form]!;
  const hello = HELLOS[o.face % HELLOS.length]!;
  const tail = o.extra ? `, with ${extraWords(o.extra)}` : "";
  return `${hello} ${f.name}, mostly ${HUES[o.hue]!.word}${tail}.`;
}

export interface Verdict {
  shape: number;
  colour: number;
  colourOk: boolean;
  extraOk: boolean;
  total: number;
  stars: 0 | 1 | 2 | 3;
  coins: number;
}

export function judge(o: Order, shape: Shape, ops: Op[], coverage: Map<number, number>, fire: number): Verdict {
  const fit = matchScore(shape, orderShape(o));
  let hue = 0;
  for (const g of HUES[o.hue]!.glazes) hue += coverage.get(g) ?? 0;
  const colour = Math.round(clamp(hue / 0.45, 0, 1) * 100);
  let extraOk = true;
  if (o.extra) {
    const e = o.extra;
    extraOk = ops.some((p) => (p.k === "band" || p.k === "stamp") && p.k === e.k && p.i === e.i);
  }
  const total = Math.round(fit * 0.6 + colour * 0.28 + (extraOk ? 12 : 0));
  const stars = total >= 85 ? 3 : total >= 68 ? 2 : total >= 45 ? 1 : 0;
  const coins = Math.round(o.pay * [0.25, 0.6, 0.85, 1.25][stars]!) + (Math.abs(fire) < 0.15 ? 8 : 0);
  return { shape: fit, colour, colourOk: colour >= 60, extraOk, total, stars, coins };
}

/** A small thank-you for pots made just for fun. */
export function freeCoins(ops: Op[], fire: number): number {
  const colours = new Set(ops.map((o) => o.c).filter((c) => GLAZES[c]));
  const kinds = new Set(ops.filter((o) => o.k !== "handle").map((o) => o.k));
  return 8 + Math.min(12, colours.size * 3) + Math.min(12, kinds.size * 3) + (Math.abs(fire) < 0.15 ? 8 : 0);
}
