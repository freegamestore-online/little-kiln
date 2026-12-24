// Paint is a list of small steps. Replaying the list always gives the same pot,
// which makes undo, saving and the shelf cheap.
import { BANDS, GLAZES, STAMPS } from "./catalog";
import { arcTable, clamp, radiusAtV, type Shape } from "./shape";

export const TEX_W = 1024;
export const TEX_H = 512;
const METAL_SCALE = 0.5;

export type Op =
  | { k: "fill"; c: number }
  | { k: "handle"; c: number }
  /** c = -1 wipes back to bare clay. p = u,v pairs on the texture grid; -1,-1 lifts the brush. */
  | { k: "brush"; c: number; s: number; p: number[] }
  | { k: "stamp"; c: number; i: number; s: number; n: number; u: number; v: number }
  | { k: "band"; c: number; i: number; s: number; v: number };

type Ctx = CanvasRenderingContext2D;
export type MakeCanvas = (w: number, h: number) => HTMLCanvasElement;

const TAU = Math.PI * 2;

export class Painter {
  readonly color: HTMLCanvasElement;
  readonly metal: HTMLCanvasElement;
  handle = -1;
  inside = -1;
  /** Goes up on every change so the renderer knows when to upload again. */
  version = 0;
  private readonly cc: Ctx;
  private readonly mc: Ctx;
  private readonly sampler: Ctx;
  private shape: Shape;
  private arc: { len: number[]; total: number };
  private usesMetal = false;
  private seen = new Set<number>();
  private held: { color: HTMLCanvasElement; metal: HTMLCanvasElement; usesMetal: boolean } | null = null;
  private last: { x: number; y: number } | null = null;

  constructor(make: MakeCanvas, shape: Shape) {
    this.color = make(TEX_W, TEX_H);
    this.metal = make(TEX_W * METAL_SCALE, TEX_H * METAL_SCALE);
    this.cc = this.color.getContext("2d") as Ctx;
    this.mc = this.metal.getContext("2d") as Ctx;
    this.sampler = make(96, 48).getContext("2d", { willReadFrequently: true }) as Ctx;
    this.shape = shape;
    this.arc = arcTable(shape);
    this.clear();
  }

  reset(shape: Shape, ops: Op[]): void {
    this.shape = shape;
    this.arc = arcTable(shape);
    this.clear();
    for (const op of ops) this.apply(op);
  }

  private clear(): void {
    this.cc.setTransform(1, 0, 0, 1, 0, 0);
    this.cc.globalCompositeOperation = "source-over";
    this.cc.clearRect(0, 0, TEX_W, TEX_H);
    this.mc.setTransform(1, 0, 0, 1, 0, 0);
    this.mc.fillStyle = "#000";
    this.mc.fillRect(0, 0, TEX_W, TEX_H);
    this.usesMetal = false;
    this.handle = -1;
    this.inside = -1;
    this.version++;
  }

  /** Texture pixels per world unit, sideways and up, at height v. */
  private scaleAt(v: number): { sx: number; sy: number; r: number } {
    const r = radiusAtV(this.shape, this.arc, v);
    return { sx: TEX_W / (TAU * r), sy: TEX_H / this.arc.total, r };
  }

  /** Run the same drawing on the colour layer and on the metal mask. */
  private both(c: number, draw: (g: Ctx) => void): void {
    const glaze = GLAZES[c];
    const g = this.cc;
    g.save();
    if (glaze) {
      g.fillStyle = glaze.hex;
      g.strokeStyle = glaze.hex;
    } else {
      g.globalCompositeOperation = "destination-out";
      g.fillStyle = "#000";
      g.strokeStyle = "#000";
    }
    draw(g);
    g.restore();
    if (glaze?.metal) this.usesMetal = true;
    if (this.usesMetal) {
      const m = this.mc;
      const tone = glaze?.metal ? "#fff" : "#000";
      m.save();
      m.scale(METAL_SCALE, METAL_SCALE);
      m.fillStyle = tone;
      m.strokeStyle = tone;
      draw(m);
      m.restore();
    }
    this.version++;
  }

  apply(op: Op): void {
    switch (op.k) {
      case "fill":
        this.both(op.c, (g) => g.fillRect(0, 0, TEX_W, TEX_H));
        this.handle = op.c;
        this.inside = op.c;
        break;
      case "handle":
        this.handle = op.c;
        this.version++;
        break;
      case "brush":
        this.liftBrush();
        for (let i = 0; i < op.p.length; i += 2) {
          if (op.p[i]! < 0) this.last = null;
          else this.dab(op, op.p[i]!, op.p[i + 1]!);
        }
        break;
      case "stamp":
        this.stamp(op);
        break;
      case "band":
        this.band(op);
        break;
    }
  }

  liftBrush(): void {
    this.last = null;
    this.seen.clear();
  }

  private dab(op: { c: number; s: number }, x: number, y: number): void {
    const { sx, sy } = this.scaleAt(1 - y / TEX_H);
    const rx = op.s * sx;
    const ry = op.s * sy;
    const from = this.last ?? { x, y };
    let dx = x - from.x;
    if (dx > TEX_W / 2) dx -= TEX_W;
    if (dx < -TEX_W / 2) dx += TEX_W;
    const dy = y - from.y;
    const steps = Math.max(1, Math.ceil(Math.hypot(dx / rx, dy / ry) / 0.3));
    this.both(op.c, (g) => {
      g.beginPath();
      for (let i = this.last ? 1 : steps; i <= steps; i++) {
        const px = (((from.x + (dx * i) / steps) % TEX_W) + TEX_W) % TEX_W;
        const py = from.y + (dy * i) / steps;
        for (const ox of [-TEX_W, 0, TEX_W]) {
          if (px + ox + rx < 0 || px + ox - rx > TEX_W) continue;
          g.moveTo(px + ox + rx, py);
          g.ellipse(px + ox, py, rx, ry, 0, 0, TAU);
        }
      }
      g.fill();
    });
    this.last = { x, y };
  }

  /** Paint live. Returns false when this spot is already covered by the same stroke. */
  strokeTo(op: { c: number; s: number; p: number[] }, u: number, v: number): boolean {
    const x = Math.round((u - Math.floor(u)) * TEX_W) % TEX_W;
    const y = Math.round((1 - clamp(v, 0, 1)) * TEX_H);
    const { sx, sy } = this.scaleAt(v);
    const cell = Math.round(x / Math.max(2, op.s * sx * 0.4)) * 4096 + Math.round(y / Math.max(1, op.s * sy * 0.3));
    if (this.seen.has(cell)) {
      if (this.last) op.p.push(-1, -1);
      this.last = null;
      return false;
    }
    this.seen.add(cell);
    op.p.push(x, y);
    this.dab(op, x, y);
    return true;
  }

  breakStroke(op: { p: number[] }): void {
    if (this.last) op.p.push(-1, -1);
    this.last = null;
  }

  private stamp(op: Extract<Op, { k: "stamp" }>): void {
    const motif = STAMPS[op.i];
    if (!motif) return;
    const { sx, sy } = this.scaleAt(op.v);
    this.both(op.c, (g) => {
      for (let i = 0; i < op.n; i++) {
        const x = ((op.u + i / op.n) % 1) * TEX_W;
        for (const ox of [-TEX_W, 0, TEX_W]) {
          if (Math.abs(x + ox - TEX_W / 2) > TEX_W / 2 + op.s * sx) continue;
          g.save();
          g.translate(x + ox, (1 - op.v) * TEX_H);
          g.scale(op.s * sx, op.s * sy);
          motif.draw(g);
          g.restore();
        }
      }
    });
  }

  private band(op: Extract<Op, { k: "band" }>): void {
    const motif = BANDS[op.i];
    if (!motif) return;
    // keep the whole pattern on the wall, clear of the rim and the foot
    const half = Math.min(0.5, (op.s * 0.5) / this.arc.total + 0.035);
    const v = clamp(op.v, half, 1 - half);
    const { sy, r } = this.scaleAt(v);
    let n = Math.max(3, Math.round((TAU * r) / (op.s * motif.aspect)));
    if (motif.name === "Checks" && n < 4) n = 4;
    this.both(op.c, (g) => {
      for (let i = -1; i <= n; i++) {
        g.save();
        g.translate((i / n) * TEX_W, (1 - v) * TEX_H);
        g.scale(TEX_W / (n * motif.aspect), op.s * sy);
        motif.draw(g);
        g.restore();
      }
    });
  }

  /** Remember the paint as it is now, so a stamp can be dragged about before it's let go. */
  hold(make: MakeCanvas): void {
    const copy = (src: HTMLCanvasElement) => {
      const c = make(src.width, src.height);
      c.getContext("2d")?.drawImage(src, 0, 0);
      return c;
    };
    this.held = { color: copy(this.color), metal: copy(this.metal), usesMetal: this.usesMetal };
  }

  putBack(): void {
    const h = this.held;
    if (!h) return;
    this.cc.clearRect(0, 0, TEX_W, TEX_H);
    this.cc.drawImage(h.color, 0, 0);
    this.mc.drawImage(h.metal, 0, 0);
    this.usesMetal = h.usesMetal;
    this.version++;
  }

  letGo(): void {
    this.held = null;
  }

  /** How many stamps of this size fit side by side at height v. */
  ringCount(v: number, size: number): number {
    return clamp(Math.round((TAU * this.scaleAt(v).r) / (size * 1.25)), 3, 24);
  }

  /** Share of the pot (0-1) covered by each glaze, plus bare clay under -1. */
  coverage(): Map<number, number> {
    const w = 96;
    const h = 48;
    const g = this.sampler;
    g.clearRect(0, 0, w, h);
    g.drawImage(this.color, 0, 0, w, h);
    const px = g.getImageData(0, 0, w, h).data;
    const rgb = GLAZES.map((q) => [1, 3, 5].map((i) => Number.parseInt(q.hex.slice(i, i + 2), 16)));
    const out = new Map<number, number>();
    let total = 0;
    for (let y = 0; y < h; y++) {
      const weight = this.scaleAt(1 - (y + 0.5) / h).r;
      for (let x = 0; x < w; x++) {
        const o = (y * w + x) * 4;
        let id = -1;
        if (px[o + 3]! > 127) {
          let best = Number.POSITIVE_INFINITY;
          rgb.forEach((q, i) => {
            const d = (q[0]! - px[o]!) ** 2 + (q[1]! - px[o + 1]!) ** 2 + (q[2]! - px[o + 2]!) ** 2;
            if (d < best) {
              best = d;
              id = i;
            }
          });
        }
        out.set(id, (out.get(id) ?? 0) + weight);
        total += weight;
      }
    }
    for (const [k, v] of out) out.set(k, v / total);
    return out;
  }
}

/** Steps hidden under a later full coat never show, so they needn't be saved. */
export function visibleOps(ops: Op[]): Op[] {
  let start = 0;
  ops.forEach((op, i) => {
    if (op.k === "fill") start = i;
  });
  return ops.slice(start);
}
