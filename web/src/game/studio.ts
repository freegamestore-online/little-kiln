// The studio: one pot at a time, from a lump of clay to the shelf. Owns the canvas, the
// render loop and every gesture; React only shows `snap` and calls the methods.
import { StudioAudio } from "./audio";
import { type Camera, fitDistance, project, rayAt, viewProjection } from "./camera";
import { handlePath, pick, type Hit } from "./mesh";
import { dailyOrder, freeCoins, judge, makeOrder, type Order, orderShape, type Verdict } from "./orders";
import { type Op, Painter, visibleOps } from "./paint";
import { Renderer, type Scene } from "./renderer";
import { arcTable, clamp, cloneShape, freshClay, matchScore, N, pushClay, type Shape, sponge, stretchClay } from "./shape";
import { drawCard, makeCanvas, Photographer } from "./photo";
import { buy, type Kind, loadSave, owns, packShape, type Save, SHELF_MAX, type ShelfPot, unpackShape, writeSave } from "./store";

export type Phase = "shape" | "kiln" | "cool" | "paint" | "done" | "view";
export type ShapeTool = "hands" | "finger" | "sponge";
export type PaintTool = "brush" | "dip" | "band" | "stamp" | "finish";

/** The kiln is at its best between these two marks on the gauge. */
export const SWEET: [number, number] = [0.66, 0.84];
export const BRUSHES = [0.05, 0.11, 0.22];
export const BANDS_AT = [0.22, 0.36, 0.56];
export const STAMPS_AT = [0.26, 0.42, 0.66];

export interface Snap {
  phase: Phase;
  shapeTool: ShapeTool;
  paintTool: PaintTool;
  colour: number;
  size: 0 | 1 | 2;
  stamp: number;
  band: number;
  ring: boolean;
  spinning: boolean;
  clay: number;
  finish: number;
  handles: 0 | 1 | 2;
  canUndo: boolean;
  canRedo: boolean;
  touched: boolean;
  coins: number;
  made: number;
  delivered: number;
  owned: string[];
  orders: Order[];
  order: Order | null;
  match: number;
  fire: number;
  verdict: Verdict | null;
  thanks: number;
  shelf: ShelfPot[];
  viewing: ShelfPot | null;
  hint: string;
  seen: string[];
  full: boolean;
  broken: boolean;
}

export function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

interface Drag {
  id: number;
  mode: "clay" | "turn" | "stroke" | "place";
  x: number;
  y: number;
  side: number;
  wx: number;
  wy: number;
  op?: Extract<Op, { k: "brush" }>;
  place?: Op;
}

const ease = (now: number, to: number, dt: number, rate: number) => to + (now - to) * Math.exp(-dt * rate);

export class Studio {
  snap: Snap;
  readonly audio = new StudioAudio();
  /** The kiln gauge listens here, every frame, without going through React. */
  onGauge: ((heat: number) => void) | null = null;

  private readonly save: Save;
  private readonly subs = new Set<() => void>();
  private canvas: HTMLCanvasElement | null = null;
  private guide: CanvasRenderingContext2D | null = null;
  private renderer: Renderer | null = null;
  private readonly photo = new Photographer();
  private raf = 0;
  private last = 0;
  private dirty = true;
  private w = 1;
  private h = 1;
  private dpr = 1;

  private shape: Shape = freshClay();
  private shapeVersion = 0;
  private arc = arcTable(this.shape);
  private painter: Painter;
  private ops: Op[] = [];
  private undone: Op[] = [];
  private shapes: Shape[] = [];
  private spin = 0;
  private spinSpeed = 0;
  private camera: Camera = { dist: 9, pitch: 0.24, targetY: 1, fov: 0.5, aspect: 1, shiftY: 0 };
  private cameraSet = false;
  private look = { dry: 0, glazed: 0, heat: 0, tone: 0, kiln: 0, night: 0, mess: 1, finger: 0, touch: 0 };
  private night = 0;
  private cursorV = -1;
  private kilnHeat = 0;
  private time = 0;
  private drag: Drag | null = null;
  private readonly pointers = new Map<number, { x: number; y: number }>();
  private work: { shape: Shape; ops: Op[]; clay: number; finish: number; fire: number; phase: Phase } | null = null;
  private saveTimer = 0;

  constructor() {
    this.save = loadSave();
    const s = this.save;
    this.painter = new Painter(makeCanvas, this.shape);
    this.fillBoard();
    const d = s.draft;
    if (d) {
      this.setShape(unpackShape(d));
      this.ops = d.ops;
      if (d.phase === "paint") this.look = { ...this.look, dry: 1, mess: 0, tone: d.fire };
    }
    this.painter.reset(this.shape, this.ops);
    this.snap = {
      phase: d?.phase ?? "shape",
      shapeTool: "hands",
      paintTool: "brush",
      colour: 2,
      size: 1,
      stamp: 3,
      band: 1,
      ring: false,
      spinning: false,
      clay: d?.clay ?? 0,
      finish: d?.finish ?? 0,
      handles: this.shape.handles,
      canUndo: this.ops.length > 0,
      canRedo: false,
      touched: Boolean(d),
      coins: s.coins,
      made: s.made,
      delivered: s.delivered,
      owned: s.owned,
      orders: s.orders,
      order: d?.order ?? null,
      match: 0,
      fire: d?.fire ?? 0,
      verdict: null,
      thanks: 0,
      shelf: s.shelf,
      viewing: null,
      hint: "",
      seen: s.seen,
      full: false,
      broken: false,
    };
    this.updateMatch();
    this.hintFor();
  }

  // ---- talking to React ----

  subscribe = (f: () => void): (() => void) => {
    this.subs.add(f);
    return () => this.subs.delete(f);
  };

  read = (): Snap => this.snap;

  private set(p: Partial<Snap>): void {
    this.snap = { ...this.snap, ...p };
    this.dirty = true;
    for (const f of this.subs) f();
  }

  private hintFor(): void {
    const { phase, seen, order, shapeTool, paintTool, touched } = this.snap;
    let key = "";
    let text = "";
    if (phase === "shape" && !touched) {
      key = order ? "fit" : "shape";
      text = order
        ? "Match the dotted outline. Drag up for height, sideways for width."
        : "Drag the clay in, out, up or down to shape it.";
    } else if (phase === "shape" && shapeTool === "finger") {
      key = "finger";
      text = "Press in and run up or down for necks and grooves.";
    } else if (phase === "kiln") {
      key = "kiln";
      text = "Open the kiln when the needle is in the green.";
    } else if (phase === "paint" && (paintTool === "band" || paintTool === "stamp")) {
      key = paintTool;
      text = "Touch the pot, slide it into place, then let go.";
    } else if (phase === "paint" && paintTool === "brush") {
      key = "paint";
      text = "Paint on the pot. Drag beside it to turn it.";
    }
    this.snap = { ...this.snap, hint: key && !seen.includes(key) ? text : "" };
    this.hintKey = key;
  }
  private hintKey = "";

  private hintDone(): void {
    if (!this.snap.hint) return;
    this.save.seen = [...this.save.seen, this.hintKey];
    this.snap = { ...this.snap, seen: this.save.seen };
    this.set({ hint: "" });
  }

  // ---- canvas and loop ----

  attach(canvas: HTMLCanvasElement, guide: HTMLCanvasElement): () => void {
    this.canvas = canvas;
    this.guide = guide.getContext("2d");
    this.startGl();
    const measure = () => {
      const box = canvas.getBoundingClientRect();
      if (!box.width || !box.height) return;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.w = box.width;
      this.h = box.height;
      canvas.width = Math.round(box.width * this.dpr);
      canvas.height = Math.round(box.height * this.dpr);
      guide.width = canvas.width;
      guide.height = canvas.height;
      this.cameraSet = false;
      this.dirty = true;
    };
    const ro = new ResizeObserver(measure);
    ro.observe(canvas);
    measure();
    const lost = (e: Event) => {
      e.preventDefault();
      this.renderer = null;
    };
    const back = () => this.startGl();
    const hide = () => {
      if (document.hidden) {
        this.audio.pause();
        this.flush();
      } else {
        this.audio.wake();
        this.last = 0;
      }
    };
    const down = (e: PointerEvent) => this.down(e);
    const move = (e: PointerEvent) => this.move(e);
    const up = (e: PointerEvent) => this.up(e);
    const flush = () => this.flush();
    canvas.addEventListener("webglcontextlost", lost);
    canvas.addEventListener("webglcontextrestored", back);
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", flush);
    const loop = (t: number) => {
      this.raf = requestAnimationFrame(loop);
      const dt = this.last ? Math.min(0.05, (t - this.last) / 1000) : 0.016;
      this.last = t;
      this.tick(dt);
    };
    this.raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(this.raf);
      ro.disconnect();
      canvas.removeEventListener("webglcontextlost", lost);
      canvas.removeEventListener("webglcontextrestored", back);
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", flush);
      this.flush();
      this.audio.pause();
      this.renderer = null;
      this.canvas = null;
    };
  }

  private startGl(): void {
    if (!this.canvas) return;
    try {
      const gl = this.canvas.getContext("webgl", { antialias: true, alpha: false, powerPreference: "low-power" });
      if (!gl) throw new Error("no webgl");
      this.renderer = new Renderer(gl);
      this.dirty = true;
    } catch {
      this.set({ broken: true });
    }
  }

  setNight(n: boolean): void {
    this.night = n ? 1 : 0;
    this.dirty = true;
  }

  /** Where the camera would like to be for this pot and phase. */
  private frame(): { targetY: number; dist: number; pitch: number } {
    const { phase, order } = this.snap;
    let tall = this.shape.h;
    let wide = 0;
    for (const r of this.shape.r) wide = Math.max(wide, r);
    if (this.shape.handles) for (const p of handlePath(this.shape)) wide = Math.max(wide, p.x + 0.1);
    const working = phase === "shape";
    if (working && order) {
      const o = orderShape(order);
      tall = Math.max(tall, o.h);
      wide = Math.max(wide, ...o.r);
      if (o.handles) for (const p of handlePath(o)) wide = Math.max(wide, p.x + 0.1);
    }
    const below = working ? 0.42 : 0.3;
    const above = working ? 0.42 : 0.3;
    const height = Math.max(working ? 1.9 : 1.2, tall + below + above);
    const halfW = working ? Math.max(1.35, wide + 0.12) : wide + 0.3;
    return {
      targetY: height / 2 - below,
      dist: fitDistance(this.camera.fov, this.w / this.h, halfW, height),
      pitch: phase === "kiln" ? 0.16 : tall < 0.7 ? 0.42 : 0.24,
    };
  }

  private tick(dt: number): void {
    const s = this.snap;
    const L = this.look;
    this.time += dt;
    let busy = false;

    // wheel
    const full = s.phase === "shape" ? (this.shape.handles ? 1.1 : 6.5)
      : s.phase === "paint" && s.spinning ? 2.6
      : s.phase === "kiln" || s.phase === "cool" ? 0.5
      : s.phase === "done" || s.phase === "view" ? 0.55 : 0;
    const turning = this.drag?.mode === "turn";
    if (!turning) {
      this.spinSpeed = ease(this.spinSpeed, full, dt, full ? 2.2 : 4);
      if (Math.abs(this.spinSpeed) < 0.004) this.spinSpeed = 0;
      this.spin += this.spinSpeed * dt;
    }
    if (this.spinSpeed || turning) busy = true;
    this.audio.level("wheel", s.phase === "shape" ? 0.5 : s.phase === "paint" ? Math.min(0.25, Math.abs(this.spinSpeed) * 0.08) : 0);

    // kiln
    if (s.phase === "kiln") {
      const speed = 0.13 + 0.05 * Math.sin(this.time * 1.7) + 0.03 * Math.sin(this.time * 4.1);
      this.kilnHeat = Math.min(1, this.kilnHeat + speed * dt);
      if (this.kilnHeat >= 1) this.openKiln();
    }
    this.onGauge?.(this.kilnHeat);
    this.audio.level("kiln", s.phase === "kiln" ? 0.5 + this.kilnHeat * 0.6 : 0);

    // looks drift towards where they belong
    const hot = s.phase === "kiln";
    const wet = s.phase === "shape";
    const want: Record<keyof typeof L, [number, number]> = {
      dry: [wet ? 0 : hot ? 0.6 : 1, wet ? 9 : 2],
      glazed: [s.phase === "done" || s.phase === "view" ? 1 : s.phase === "paint" ? (s.paintTool === "finish" ? 1 : 0.45) : 0, 4],
      heat: [hot ? this.kilnHeat : 0, hot ? 6 : 1.9],
      tone: [wet || hot ? 0 : clamp(s.fire, -1, 1), 2],
      kiln: [hot ? 1 : 0, 2.4],
      night: [this.night, 5],
      mess: [wet ? 1 : 0, 4],
      finger: [this.drag?.mode === "clay" && s.shapeTool !== "hands" ? 1 : 0, 12],
      touch: [this.drag?.mode === "clay" ? 1 : 0, 12],
    };
    for (const k of Object.keys(want) as (keyof typeof L)[]) {
      const [to, rate] = want[k];
      if (L[k] === to) continue;
      const v = ease(L[k], to, dt, rate);
      L[k] = Math.abs(v - to) < 0.002 ? to : v;
      busy = true;
    }
    if (s.phase === "cool" && L.heat < 0.06) this.enterPaint();

    // camera
    const f = this.frame();
    const c = this.camera;
    c.aspect = this.w / this.h;
    if (!this.cameraSet) {
      Object.assign(c, f);
      this.cameraSet = true;
    } else if (this.drag?.mode !== "clay" && this.drag?.mode !== "stroke") {
      for (const k of ["targetY", "dist", "pitch"] as const) {
        if (Math.abs(c[k] - f[k]) < 0.001) continue;
        c[k] = ease(c[k], f[k], dt, 3.2);
        busy = true;
      }
    }

    // a brush held against a turning pot keeps painting
    if (this.drag?.mode === "stroke" && this.spinSpeed) this.paintAt(this.drag);
    const working = this.drag && (this.drag.mode === "clay" || this.drag.mode === "stroke");
    this.audio.level(this.snap.phase === "shape" ? "clay" : "brush", working ? 0.22 : 0);
    if (!working) {
      this.audio.level("clay", 0);
      this.audio.level("brush", 0);
    }

    if (!busy && !this.dirty) return;
    this.dirty = false;
    this.renderer?.draw(this.scene(), Math.round(this.w * this.dpr), Math.round(this.h * this.dpr));
    this.drawGuide();
  }

  private scene(): Scene {
    return {
      shape: this.shape,
      shapeVersion: this.shapeVersion,
      painter: this.painter,
      clay: this.snap.clay,
      finish: this.snap.finish,
      spin: this.spin,
      camera: this.camera,
      ...this.look,
      cursorV: this.cursorV,
      time: this.time,
    };
  }

  /** The dotted outline of what the customer has in mind. */
  private drawGuide(): void {
    const g = this.guide;
    if (!g) return;
    const W = this.w * this.dpr;
    const H = this.h * this.dpr;
    g.clearRect(0, 0, W, H);
    const { phase, order } = this.snap;
    if (phase !== "shape" || !order) return;
    const o = orderShape(order);
    const m = viewProjection(this.camera);
    const at = (x: number, y: number): [number, number] => {
      const p = project(m, { x, y, z: 0 });
      return [((p.x + 1) / 2) * W, ((1 - p.y) / 2) * H];
    };
    const path = (pts: [number, number][]) => {
      g.beginPath();
      for (const [x, y] of pts) g.lineTo(...at(x, y));
      for (const [w, col] of [[4.5, "rgba(20,12,8,.45)"], [2.4, "#fff6e8"]] as const) {
        g.lineWidth = w * this.dpr;
        g.strokeStyle = col;
        g.stroke();
      }
    };
    g.lineCap = "round";
    g.lineJoin = "round";
    g.setLineDash([1, 7 * this.dpr]);
    for (const side of [1, -1]) path(o.r.map((r, i) => [r * side, (i / (N - 1)) * o.h]));
    path([[-o.r[N - 1]!, o.h], [o.r[N - 1]!, o.h]]);
    if (o.handles) path(handlePath(o).map((p) => [p.x, p.y]));
    if (o.handles === 2) path(handlePath(o).map((p) => [-p.x, p.y]));
    g.setLineDash([]);
  }

  // ---- fingers ----

  private ndc(x: number, y: number): [number, number] {
    return [(x / this.w) * 2 - 1, 1 - (y / this.h) * 2];
  }

  /** The spot on the upright plane through the middle of the wheel. */
  private onPlane(x: number, y: number): { x: number; y: number } {
    const { o, d } = rayAt(this.camera, ...this.ndc(x, y));
    const t = -o.z / d.z;
    return { x: o.x + d.x * t, y: o.y + d.y * t };
  }

  private hit(x: number, y: number): Hit {
    const { o, d } = rayAt(this.camera, ...this.ndc(x, y));
    const c = Math.cos(this.spin);
    const s = Math.sin(this.spin);
    const back = (p: { x: number; y: number; z: number }) => ({ x: c * p.x + s * p.z, y: p.y, z: -s * p.x + c * p.z });
    return pick(this.shape, this.arc, back(o), back(d));
  }

  private local(e: PointerEvent): { x: number; y: number } {
    const b = (e.currentTarget as Element).getBoundingClientRect();
    return { x: e.clientX - b.left, y: e.clientY - b.top };
  }

  private down(e: PointerEvent): void {
    if (e.button > 0) return;
    this.audio.wake();
    try {
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
    } catch {
      // The finger already left; the drag simply ends sooner.
    }
    const p = this.local(e);
    this.pointers.set(e.pointerId, p);
    if (this.drag) {
      // a second finger turns the pot instead
      if (this.snap.phase === "paint" && this.pointers.size === 2) {
        this.endDrag();
        this.drag = { id: e.pointerId, mode: "turn", ...p, side: 1, wx: 0, wy: 0 };
      }
      return;
    }
    const base = { id: e.pointerId, ...p, side: 1, wx: 0, wy: 0 };
    const { phase, paintTool, colour, size, stamp, band, ring } = this.snap;
    if (phase === "shape") {
      const q = this.onPlane(p.x, p.y);
      this.shapes.push(cloneShape(this.shape));
      if (this.shapes.length > 60) this.shapes.shift();
      this.drag = { ...base, mode: "clay", side: q.x >= 0 ? 1 : -1 };
      this.hintDone();
      if (this.snap.shapeTool === "sponge") this.smooth(p.y);
      return;
    }
    if (phase === "paint" && paintTool !== "finish") {
      const h = this.hit(p.x, p.y);
      if (h) {
        this.hintDone();
        if (paintTool === "dip") {
          this.commit(h.part === "handle" ? { k: "handle", c: colour } : { k: "fill", c: colour });
          this.audio.tap();
        } else if (h.part === "handle") {
          this.commit({ k: "handle", c: colour });
          this.audio.tap();
        } else if (paintTool === "brush") {
          const op = { k: "brush" as const, c: colour, s: BRUSHES[size]!, p: [] };
          this.painter.liftBrush();
          this.drag = { ...base, mode: "stroke", op };
          this.paintAt(this.drag);
        } else {
          const s = (paintTool === "band" ? BANDS_AT : STAMPS_AT)[size]!;
          const place: Op = paintTool === "band"
            ? { k: "band", c: colour, i: band, s, v: h.v }
            : { k: "stamp", c: colour, i: stamp, s, n: ring ? 2 : 1, u: h.u, v: h.v };
          this.painter.hold(makeCanvas);
          this.drag = { ...base, mode: "place", place };
          this.placeAt(this.drag);
        }
        this.dirty = true;
        return;
      }
    }
    if (phase !== "kiln" && phase !== "cool") this.drag = { ...base, mode: "turn" };
  }

  private move(e: PointerEvent): void {
    const p = this.local(e);
    if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, p);
    const d = this.drag;
    if (!d || d.id !== e.pointerId) return;
    if (d.mode === "turn") {
      const dx = p.x - d.x;
      const k = 3.4 / Math.min(this.w, 520);
      this.spin -= dx * k;
      this.spinSpeed = clamp(-dx * k * 40, -9, 9);
      d.x = p.x;
      d.y = p.y;
    } else if (d.mode === "clay") {
      this.shapeTo(d, p);
    } else if (d.mode === "stroke") {
      const from = { x: d.x, y: d.y };
      const steps = Math.min(12, Math.ceil(Math.hypot(p.x - from.x, p.y - from.y) / 9));
      for (let i = 1; i <= steps; i++) {
        d.x = from.x + ((p.x - from.x) * i) / steps;
        d.y = from.y + ((p.y - from.y) * i) / steps;
        this.paintAt(d);
      }
    } else {
      d.x = p.x;
      d.y = p.y;
      this.placeAt(d);
    }
    this.dirty = true;
  }

  private up(e: PointerEvent): void {
    this.pointers.delete(e.pointerId);
    if (this.drag?.id === e.pointerId) this.endDrag();
  }

  private endDrag(): void {
    const d = this.drag;
    this.drag = null;
    this.cursorV = -1;
    this.dirty = true;
    if (!d) return;
    if (d.mode === "clay") {
      const before = this.shapes[this.shapes.length - 1];
      if (before && before.h === this.shape.h && before.r.every((r, i) => r === this.shape.r[i])) this.shapes.pop();
      this.updateMatch();
      this.set({ canUndo: this.shapes.length > 0, touched: this.shapes.length > 0 || this.snap.touched });
      this.autosave();
    } else if (d.mode === "stroke" && d.op && d.op.p.length) {
      this.painter.liftBrush();
      this.keep(d.op);
    } else if (d.mode === "place" && d.place) {
      this.painter.letGo();
      this.audio.tap();
      this.keep(d.place);
    }
  }

  private smooth(y: number): void {
    const t = clamp(this.onPlane(0, y).y / this.shape.h, 0, 1);
    sponge(this.shape, t, 0.5, 0.75);
    sponge(this.shape, t, 0.5, 0.75);
    this.cursorV = t;
    this.reshaped();
  }

  private shapeTo(d: Drag, p: { x: number; y: number }): void {
    const a = this.onPlane(d.x, d.y);
    const b = this.onPlane(p.x, p.y);
    d.x = p.x;
    d.y = p.y;
    const dx = (b.x - a.x) * d.side;
    const dy = b.y - a.y;
    d.wx = d.wx * 0.7 + Math.abs(dx);
    d.wy = d.wy * 0.7 + Math.abs(dy);
    const lean = d.wx ** 2 / (d.wx ** 2 + d.wy ** 2 + 1e-9);
    const t = clamp(b.y / this.shape.h, 0, 1);
    const tool = this.snap.shapeTool;
    if (tool === "sponge") {
      this.smooth(p.y);
      return;
    }
    const steps = Math.max(1, Math.ceil(Math.abs(dx) / 0.03));
    if (tool === "hands") {
      stretchClay(this.shape, dy * (1 - lean));
      for (let i = 0; i < steps; i++) pushClay(this.shape, t, (dx * lean) / steps, 0.36);
    } else {
      for (let i = 0; i < steps; i++) pushClay(this.shape, t, dx / steps, 0.15);
    }
    this.cursorV = t;
    this.reshaped();
  }

  private reshaped(): void {
    this.shapeVersion++;
    this.dirty = true;
    if (this.snap.order) this.updateMatch();
  }

  private setShape(s: Shape): void {
    this.shape = s;
    this.shapeVersion++;
    this.arc = arcTable(s);
    this.dirty = true;
  }

  private updateMatch(): void {
    const { order, phase } = this.snap;
    const m = order && phase !== "view" ? matchScore(this.shape, orderShape(order)) : 0;
    if (m !== this.snap.match) this.set({ match: m });
  }

  private paintAt(d: Drag): void {
    if (!d.op) return;
    const h = this.hit(d.x, d.y);
    if (h?.part === "body") {
      if (d.op.p.length > 6000) return;
      this.painter.strokeTo(d.op, h.u, h.v);
      this.cursorV = h.v;
    } else {
      this.painter.breakStroke(d.op);
    }
    this.dirty = true;
  }

  private placeAt(d: Drag): void {
    const op = d.place;
    if (!op || (op.k !== "band" && op.k !== "stamp")) return;
    const h = this.hit(d.x, d.y);
    if (h?.part !== "body") return;
    op.v = clamp(h.v, 0.03, 0.97);
    if (op.k === "stamp") {
      op.u = h.u;
      if (this.snap.ring) op.n = this.painter.ringCount(op.v, op.s);
    }
    this.painter.putBack();
    this.painter.apply(op);
  }

  // ---- shaping ----

  setShapeTool(t: ShapeTool): void {
    this.snap = { ...this.snap, shapeTool: t };
    this.hintFor();
    this.set({});
  }

  setClay(i: number): void {
    this.set({ clay: i });
    this.autosave();
  }

  cycleHandles(): void {
    this.shapes.push(cloneShape(this.shape));
    const handles = ((this.shape.handles + 1) % 3) as 0 | 1 | 2;
    this.setShape({ ...cloneShape(this.shape), handles });
    this.audio.tap();
    this.set({ handles, canUndo: true, touched: true });
    this.updateMatch();
    this.autosave();
  }

  /** Clears the wheel. Any order stays pinned. */
  newClay(): void {
    if (this.snap.phase === "shape" && this.snap.touched) this.shapes.push(cloneShape(this.shape));
    else this.shapes = [];
    this.setShape(freshClay());
    this.set({ handles: 0, canUndo: this.shapes.length > 0, touched: false });
    this.updateMatch();
    this.autosave();
  }

  undo(): void {
    if (this.drag) return;
    if (this.snap.phase === "shape") {
      const s = this.shapes.pop();
      if (!s) return;
      this.setShape(s);
      this.set({ handles: s.handles, canUndo: this.shapes.length > 0 });
      this.updateMatch();
    } else if (this.snap.phase === "paint") {
      const op = this.ops.pop();
      if (!op) return;
      this.undone.push(op);
      this.painter.reset(this.shape, this.ops);
      this.set({ canUndo: this.ops.length > 0, canRedo: true });
    }
    this.autosave();
  }

  redo(): void {
    const op = this.undone.pop();
    if (!op || this.drag || this.snap.phase !== "paint") return;
    this.painter.apply(op);
    this.painter.liftBrush();
    this.ops.push(op);
    this.set({ canUndo: true, canRedo: this.undone.length > 0 });
    this.autosave();
  }

  // ---- kiln ----

  fireKiln(): void {
    if (this.snap.phase !== "shape") return;
    this.endDrag();
    this.kilnHeat = 0;
    this.shapes = [];
    this.ops = [];
    this.undone = [];
    this.painter.reset(this.shape, []);
    this.arc = arcTable(this.shape);
    this.snap = { ...this.snap, phase: "kiln", canUndo: false, canRedo: false };
    this.hintFor();
    this.set({});
  }

  openKiln(): void {
    if (this.snap.phase !== "kiln") return;
    const h = this.kilnHeat;
    const [lo, hi] = SWEET;
    const fire = h < lo ? (h - lo) / lo : h > hi ? (h - hi) / (1 - hi) : 0;
    this.hintDone();
    this.audio.chime();
    this.set({ phase: "cool", fire: Math.round(fire * 100) / 100, hint: "" });
    this.save.draft = null;
  }

  private enterPaint(): void {
    this.snap = { ...this.snap, phase: "paint", spinning: false, canUndo: false, canRedo: false };
    this.hintFor();
    this.set({});
    this.autosave();
  }

  // ---- painting ----

  setPaint(p: Partial<Pick<Snap, "paintTool" | "colour" | "size" | "stamp" | "band" | "ring" | "spinning" | "finish">>): void {
    this.snap = { ...this.snap, ...p };
    this.hintFor();
    this.set({});
    if (p.finish !== undefined) this.autosave();
  }

  private commit(op: Op): void {
    this.painter.apply(op);
    this.keep(op);
  }

  private keep(op: Op): void {
    this.ops.push(op);
    this.undone = [];
    this.set({ canUndo: true, canRedo: false });
    this.autosave();
  }

  // ---- finishing ----

  finishPot(): void {
    if (this.snap.phase !== "paint") return;
    this.endDrag();
    const { order, fire } = this.snap;
    const verdict = order ? judge(order, this.shape, this.ops, this.painter.coverage(), fire) : null;
    this.set({
      phase: "done",
      spinning: false,
      hint: "",
      verdict,
      thanks: verdict ? verdict.coins : freeCoins(this.ops, fire),
      full: this.save.shelf.length >= SHELF_MAX,
    });
    if (verdict) this.audio.stars(verdict.stars);
    else this.audio.chime();
  }

  keepPainting(): void {
    if (this.snap.phase === "done") this.set({ phase: "paint", verdict: null });
  }

  /** Put the pot on the shelf, collect the coins and clear the wheel. */
  shelve(name: string): boolean {
    const { phase, order, verdict, clay, finish, fire, thanks } = this.snap;
    if (phase !== "done" || this.save.shelf.length >= SHELF_MAX) return false;
    const s = this.save;
    const pot: ShelfPot = {
      ...packShape(this.shape),
      clay,
      finish,
      fire,
      ops: visibleOps(this.ops),
      id: `${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`,
      name: name.trim().slice(0, 28) || "Little pot",
      at: Date.now(),
      thumb: "",
      ...(order && verdict ? { for: order.who, stars: verdict.stars } : {}),
    };
    pot.thumb = this.photo.thumb(pot);
    s.shelf = [pot, ...s.shelf];
    s.made += 1;
    s.coins += thanks;
    if (order) {
      s.delivered += 1;
      if (order.daily) s.dailyDone = order.id;
      s.orders = s.orders.filter((o) => o.id !== order.id);
      this.fillBoard();
    }
    this.audio.coin();
    this.blank(null);
    this.flush();
    return true;
  }

  private blank(order: Order | null): void {
    this.work = null;
    this.ops = [];
    this.undone = [];
    this.shapes = [];
    this.setShape(freshClay());
    this.painter.reset(this.shape, []);
    const s = this.save;
    this.snap = {
      ...this.snap,
      phase: "shape", shapeTool: "hands", handles: 0, finish: 0, fire: 0, order, verdict: null, viewing: null,
      canUndo: false, canRedo: false, touched: false, spinning: false,
      coins: s.coins, made: s.made, delivered: s.delivered, orders: s.orders, shelf: s.shelf,
    };
    this.updateMatch();
    this.hintFor();
    this.set({});
    this.autosave();
  }

  // ---- orders ----

  private fillBoard(): void {
    const s = this.save;
    const day = today();
    const daily = dailyOrder(day);
    s.orders = s.orders.filter((o) => !o.daily || o.id === daily.id);
    if (s.dailyDone !== daily.id && !s.orders.some((o) => o.daily)) s.orders.push(daily);
    while (s.orders.filter((o) => !o.daily).length < 3) s.orders.push(makeOrder(Math.random, s.delivered, s.orders));
    s.orders.sort((a, b) => Number(Boolean(a.daily)) - Number(Boolean(b.daily)));
  }

  /** Is there work on the wheel that a new pot would throw away? */
  get busy(): boolean {
    const { phase, touched } = this.snap;
    return phase !== "view" && (phase !== "shape" || touched);
  }

  /** Is a half-made pot waiting while they look at the shelf? */
  get holding(): boolean {
    const w = this.work;
    return Boolean(w && (w.phase !== "shape" || this.snap.touched));
  }

  /** On the wheel the order just joins the pot in hand; after firing it needs fresh clay. */
  takeOrder(o: Order | null): void {
    this.leaveView();
    if (this.snap.phase === "shape") {
      this.snap = { ...this.snap, order: o };
      this.updateMatch();
      this.hintFor();
      this.set({});
      this.autosave();
    } else {
      this.blank(o);
    }
  }

  swapOrder(id: string): void {
    const s = this.save;
    s.orders = s.orders.map((o) => (o.id === id ? makeOrder(Math.random, s.delivered, s.orders) : o));
    this.set({ orders: s.orders });
    this.autosave();
  }

  startOver(): void {
    if (this.snap.phase === "view") this.leaveView();
    else this.blank(this.snap.order);
  }

  // ---- shelf ----

  view(pot: ShelfPot): void {
    if (this.snap.phase === "kiln" || this.snap.phase === "cool") return;
    if (!this.work) {
      const { clay, finish, fire, phase } = this.snap;
      this.work = { shape: this.shape, ops: this.ops, clay, finish, fire, phase };
    }
    this.setShape(unpackShape(pot));
    this.painter.reset(this.shape, pot.ops);
    Object.assign(this.look, { dry: 1, mess: 0, heat: 0, kiln: 0, glazed: 1, tone: pot.fire });
    this.cameraSet = false;
    this.set({ phase: "view", viewing: pot, clay: pot.clay, finish: pot.finish, fire: pot.fire, hint: "" });
  }

  leaveView(): void {
    const w = this.work;
    if (this.snap.phase !== "view" || !w) return;
    this.work = null;
    this.setShape(w.shape);
    this.ops = w.ops;
    this.painter.reset(this.shape, this.ops);
    this.look.dry = w.phase === "shape" ? 0 : 1;
    this.look.tone = w.phase === "shape" ? 0 : w.fire;
    this.cameraSet = false;
    this.snap = { ...this.snap, phase: w.phase, viewing: null, clay: w.clay, finish: w.finish, fire: w.fire };
    this.updateMatch();
    this.hintFor();
    this.set({});
  }

  /** Start a new pot from the shape of one on the shelf. */
  throwAgain(pot: ShelfPot): void {
    this.work = null;
    this.blank(null);
    this.setShape(unpackShape(pot));
    this.look.dry = 0;
    this.cameraSet = false;
    this.set({ handles: this.shape.handles, clay: owns(this.save, "clay", pot.clay) ? pot.clay : 0, touched: true, hint: "" });
    this.autosave();
  }

  rename(id: string, name: string): void {
    const s = this.save;
    s.shelf = s.shelf.map((p) => (p.id === id ? { ...p, name: name.trim().slice(0, 28) || p.name } : p));
    this.set({ shelf: s.shelf, viewing: s.shelf.find((p) => p.id === id) ?? null });
    this.flush();
  }

  remove(id: string): void {
    const s = this.save;
    s.shelf = s.shelf.filter((p) => p.id !== id);
    this.leaveView();
    this.set({ shelf: s.shelf, full: false });
    this.flush();
  }

  /** A picture to keep or send. */
  async card(pot: ShelfPot): Promise<Blob | null> {
    return drawCard(this.photo, pot);
  }

  // ---- coins and saving ----

  unlock(kind: Kind, i: number): boolean {
    const ok = buy(this.save, kind, i);
    if (ok) {
      this.audio.coin();
      this.set({ coins: this.save.coins, owned: [...this.save.owned] });
      this.autosave();
    }
    return ok;
  }

  owns(kind: Kind, i: number): boolean {
    return owns(this.save, kind, i);
  }

  private autosave(): void {
    window.clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => this.flush(), 400);
  }

  private flush(): void {
    window.clearTimeout(this.saveTimer);
    const s = this.snap;
    const w = this.work;
    const phase = w?.phase ?? s.phase;
    const painting = phase === "paint" || phase === "done" || phase === "cool";
    const touched = painting || s.touched || s.order;
    this.save.draft = touched
      ? {
          ...packShape(w?.shape ?? this.shape),
          clay: w?.clay ?? s.clay,
          finish: w?.finish ?? s.finish,
          fire: w?.fire ?? s.fire,
          ops: painting ? (w?.ops ?? this.ops) : [],
          phase: painting ? "paint" : "shape",
          order: s.order,
        }
      : null;
    if (!writeSave(this.save)) this.set({ hint: "This browser is out of room, so new pots may not be saved." });
  }

  key(e: KeyboardEvent): void {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
      e.preventDefault();
      if (e.shiftKey) this.redo();
      else this.undo();
    } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      if (this.snap.phase === "shape") return;
      this.spin += e.key === "ArrowLeft" ? -0.18 : 0.18;
      this.dirty = true;
    } else if (e.key === " " && this.snap.phase === "kiln") {
      e.preventDefault();
      this.openKiln();
    }
  }
}
