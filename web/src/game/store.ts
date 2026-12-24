import { BANDS, CLAYS, FINISHES, GLAZES, STAMPS } from "./catalog";
import type { Op } from "./paint";
import { type Order } from "./orders";
import { N, type Shape } from "./shape";

const KEY = "little-kiln-v1";
export const SHELF_MAX = 60;

/** A pot as saved: the profile is stored in thousandths to stay small. */
export interface PotData {
  r: number[];
  h: number;
  handles: 0 | 1 | 2;
  clay: number;
  fire: number;
  finish: number;
  ops: Op[];
}

export interface ShelfPot extends PotData {
  id: string;
  name: string;
  at: number;
  thumb: string;
  for?: string;
  stars?: number;
}

export type Kind = "glaze" | "stamp" | "band" | "clay" | "finish";

export interface Draft extends PotData {
  phase: "shape" | "paint";
  order: Order | null;
}

export interface Save {
  coins: number;
  made: number;
  delivered: number;
  owned: string[];
  orders: Order[];
  dailyDone: string;
  shelf: ShelfPot[];
  draft: Draft | null;
  seen: string[];
}

const LISTS: Record<Kind, { price: number }[]> = {
  glaze: GLAZES, stamp: STAMPS, band: BANDS, clay: CLAYS, finish: FINISHES,
};

export function emptySave(): Save {
  return { coins: 40, made: 0, delivered: 0, owned: [], orders: [], dailyDone: "", shelf: [], draft: null, seen: [] };
}

export function priceOf(kind: Kind, i: number): number {
  return LISTS[kind][i]?.price ?? 0;
}

export function owns(s: Save, kind: Kind, i: number): boolean {
  return priceOf(kind, i) === 0 || s.owned.includes(`${kind}${i}`);
}

export function buy(s: Save, kind: Kind, i: number): boolean {
  const price = priceOf(kind, i);
  if (owns(s, kind, i)) return true;
  if (s.coins < price) return false;
  s.coins -= price;
  s.owned.push(`${kind}${i}`);
  return true;
}

export function packShape(s: Shape): Pick<PotData, "r" | "h" | "handles"> {
  return { r: s.r.map((v) => Math.round(v * 1000)), h: Math.round(s.h * 1000), handles: s.handles };
}

export function unpackShape(p: Pick<PotData, "r" | "h" | "handles">): Shape {
  return { r: p.r.map((v) => v / 1000), h: p.h / 1000, handles: p.handles };
}

function goodPot(p: unknown): p is PotData {
  const q = p as PotData | null;
  return Boolean(
    q && Array.isArray(q.r) && q.r.length === N && q.r.every(Number.isFinite) && Number.isFinite(q.h) && Array.isArray(q.ops),
  );
}

export function parseSave(text: string | null): Save {
  const out = emptySave();
  if (!text) return out;
  try {
    const raw = JSON.parse(text) as Partial<Save>;
    for (const k of ["coins", "made", "delivered"] as const) {
      const v = raw[k];
      if (typeof v === "number" && Number.isFinite(v)) out[k] = Math.max(0, Math.round(v));
    }
    if (Array.isArray(raw.owned)) out.owned = raw.owned.filter((x) => typeof x === "string");
    if (Array.isArray(raw.seen)) out.seen = raw.seen.filter((x) => typeof x === "string");
    if (Array.isArray(raw.orders)) out.orders = raw.orders.filter((o) => o && typeof o.form === "number");
    if (typeof raw.dailyDone === "string") out.dailyDone = raw.dailyDone;
    if (Array.isArray(raw.shelf)) out.shelf = raw.shelf.filter(goodPot);
    if (goodPot(raw.draft)) out.draft = raw.draft;
  } catch {
    // A damaged save starts a fresh studio rather than a broken one.
  }
  return out;
}

export function loadSave(): Save {
  try {
    return parseSave(localStorage.getItem(KEY));
  } catch {
    return emptySave();
  }
}

/** Returns false when the browser has no room left. */
export function writeSave(s: Save): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
    return true;
  } catch {
    return false;
  }
}
