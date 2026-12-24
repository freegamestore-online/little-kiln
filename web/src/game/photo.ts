import { type Camera, fitDistance } from "./camera";
import { handlePath } from "./mesh";
import { type Op, Painter, TEX_W } from "./paint";
import { Renderer } from "./renderer";
import type { Shape } from "./shape";
import { type PotData, type ShelfPot, unpackShape } from "./store";

export function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

export const SITE = "little-kiln.freegamestore.online";

export function portrait(shape: Shape, aspect: number): Camera {
  let wide = Math.max(...shape.r);
  if (shape.handles) for (const p of handlePath(shape)) wide = Math.max(wide, p.x + 0.1);
  const height = shape.h + 0.55;
  const fov = 0.5;
  return { fov, aspect, shiftY: 0, pitch: shape.h < 0.7 ? 0.42 : 0.24, targetY: height / 2 - 0.3, dist: fitDistance(fov, aspect, wide + 0.2, height) };
}

/** How far to turn a pot so its first stamp, or its longest brush stroke, faces the camera. */
export function bestSide(ops: Op[]): number {
  let u = -1;
  const stamp = ops.find((o) => o.k === "stamp");
  if (stamp?.k === "stamp") u = stamp.u;
  else {
    let most = 0;
    for (const o of ops) {
      if (o.k !== "brush" || o.c < 0 || o.p.length <= most) continue;
      most = o.p.length;
      const mid = o.p[Math.floor(o.p.length / 4) * 2]!;
      if (mid >= 0) u = mid / TEX_W;
    }
  }
  return u < 0 ? 0.35 : Math.PI / 2 - (1 - u) * Math.PI * 2 + 0.2;
}

/** Takes the pictures: a small one for the shelf, a big one to share. */
export class Photographer {
  private canvas: HTMLCanvasElement | null = null;
  private renderer: Renderer | null = null;

  private shoot(pot: PotData, w: number, h: number): HTMLCanvasElement | null {
    try {
      if (!this.canvas || !this.renderer) {
        this.canvas = makeCanvas(w, h);
        const gl = this.canvas.getContext("webgl", { antialias: true, alpha: false, preserveDrawingBuffer: true });
        if (!gl) return null;
        this.renderer = new Renderer(gl);
      }
      if (this.canvas.width !== w || this.canvas.height !== h) {
        this.canvas.width = w;
        this.canvas.height = h;
      }
      const shape = unpackShape(pot);
      const painter = new Painter(makeCanvas, shape);
      painter.reset(shape, pot.ops);
      this.renderer.draw(
        {
          shape, painter, shapeVersion: 0, clay: pot.clay, finish: pot.finish, spin: bestSide(pot.ops), camera: portrait(shape, w / h),
          dry: 1, glazed: 1, heat: 0, tone: pot.fire, kiln: 0, night: 0, mess: 0, finger: 0, touch: 0, cursorV: -1, time: 0,
        },
        w, h,
      );
      return this.canvas;
    } catch {
      return null;
    }
  }

  thumb(pot: PotData): string {
    const big = this.shoot(pot, 400, 480);
    if (!big) return "";
    const small = makeCanvas(200, 240);
    const g = small.getContext("2d");
    if (!g) return "";
    g.imageSmoothingQuality = "high";
    g.drawImage(big, 0, 0, 200, 240);
    return small.toDataURL("image/jpeg", 0.82);
  }

  large(pot: PotData): HTMLCanvasElement | null {
    return this.shoot(pot, 1080, 1140);
  }
}

export function drawCard(photo: Photographer, pot: ShelfPot): Promise<Blob | null> {
  const pic = photo.large(pot);
  const card = makeCanvas(1080, 1350);
  const g = card.getContext("2d");
  if (!pic || !g) return Promise.resolve(null);
  g.fillStyle = "#f7efe3";
  g.fillRect(0, 0, 1080, 1350);
  g.drawImage(pic, 0, 0);
  g.textAlign = "center";
  g.fillStyle = "#3a2418";
  let px = 68;
  do {
    g.font = `700 ${px}px Fraunces, Georgia, serif`;
    px -= 4;
  } while (g.measureText(pot.name).width > 960 && px > 30);
  g.fillText(pot.name, 540, 1236);
  g.fillStyle = "#8a6a55";
  g.font = "500 32px Manrope, system-ui, sans-serif";
  g.fillText(`Made on Little Kiln · ${SITE}`, 540, 1300);
  return new Promise((done) => card.toBlob(done, "image/png"));
}
