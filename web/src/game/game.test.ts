import { describe, expect, it } from "vitest";
import { type Camera, project, rayAt, viewProjection } from "./camera";
import { BANDS, GLAZES, STAMPS } from "./catalog";
import { pick, potMesh } from "./mesh";
import { dailyOrder, FORMS, freeCoins, HUES, judge, makeOrder, orderShape, orderText, seeded } from "./orders";
import { visibleOps, type Op } from "./paint";
import { arcTable, cloneShape, freshClay, LIMITS, matchScore, N, pushClay, sponge, stretchClay } from "./shape";
import { buy, emptySave, owns, packShape, parseSave, unpackShape } from "./store";

const inLimits = (r: number[]) => r.every((v) => v >= LIMITS.rMin - 1e-9 && v <= LIMITS.rMax + 1e-9);

describe("clay", () => {
  it("goes in and out where it's pushed and stays within the wheel", () => {
    const s = freshClay();
    const mid = Math.floor(N / 2);
    const before = s.r[mid]!;
    pushClay(s, 0.5, 0.1, 0.3);
    expect(s.r[mid]!).toBeGreaterThan(before + 0.05);
    for (let i = 0; i < 80; i++) pushClay(s, 0.5, -0.1, 0.3);
    expect(inLimits(s.r)).toBe(true);
    for (let i = 0; i < 80; i++) pushClay(s, 0.9, 0.1, 0.15);
    expect(inLimits(s.r)).toBe(true);
  });

  it("stretches within its limits", () => {
    const s = freshClay();
    stretchClay(s, 99);
    expect(s.h).toBe(LIMITS.hMax);
    stretchClay(s, -99);
    expect(s.h).toBe(LIMITS.hMin);
    expect(inLimits(s.r)).toBe(true);
  });

  it("is smoothed by the sponge", () => {
    const s = freshClay();
    s.r[30] = s.r[30]! + 0.2;
    const bump = () => Math.abs(s.r[30]! - (s.r[29]! + s.r[31]!) / 2);
    const before = bump();
    for (let i = 0; i < 6; i++) sponge(s, 30 / (N - 1), 0.4, 0.8);
    expect(bump()).toBeLessThan(before / 3);
  });

  it("builds a mesh with no broken numbers, with every number of handles", () => {
    for (const f of FORMS.keys()) {
      const o = { ...makeOrder(seeded(f), 9), form: f };
      const m = potMesh(orderShape(o));
      expect(m.data.every(Number.isFinite)).toBe(true);
      expect(Math.max(...m.index)).toBeLessThan(m.data.length / 9);
    }
  });
});

describe("touching the pot", () => {
  const camera: Camera = { dist: 8, pitch: 0.24, targetY: 0.8, fov: 0.5, aspect: 0.9, shiftY: 0 };

  it("lands on the spot the camera shows", () => {
    const s = freshClay();
    const { o, d } = rayAt(camera, 0, -0.12);
    const h = pick(s, arcTable(s), o, d);
    expect(h?.part).toBe("body");
    if (h?.part === "body") {
      expect(h.u).toBeCloseTo(0.75, 2);
      expect(h.v).toBeGreaterThan(0.3);
    }
    const p = { x: 0.3, y: 0.7, z: 1.2 };
    const n = project(viewProjection(camera), p);
    const r = rayAt(camera, n.x, n.y);
    const t = (p.z - r.o.z) / r.d.z;
    expect(r.o.x + r.d.x * t).toBeCloseTo(p.x, 4);
    expect(r.o.y + r.d.y * t).toBeCloseTo(p.y, 4);
  });

  it("misses beside the pot and finds handles", () => {
    const s = freshClay();
    const far = rayAt(camera, 0.95, 0);
    expect(pick(s, arcTable(s), far.o, far.d)).toBeNull();
    const mug = { ...cloneShape(s), handles: 1 as const };
    let found = false;
    for (let x = 0; x < 1; x += 0.01) {
      const q = rayAt(camera, x, -0.1);
      if (pick(mug, arcTable(mug), q.o, q.d)?.part === "handle") found = true;
    }
    expect(found).toBe(true);
  });
});

describe("orders", () => {
  it("can all be made from free glazes, stamps and bands", () => {
    for (const h of HUES) expect(h.glazes.some((g) => GLAZES[g]!.price === 0)).toBe(true);
    const rng = seeded(3);
    for (let i = 0; i < 300; i++) {
      const o = makeOrder(rng, i % 12);
      const list = o.extra?.k === "band" ? BANDS : STAMPS;
      if (o.extra) expect(list[o.extra.i]!.price).toBe(0);
      expect(matchScore(orderShape(o), orderShape(o))).toBe(100);
      expect(orderText(o)).not.toMatch(/undefined|NaN/);
      expect(orderShape(o).h).toBeLessThanOrEqual(LIMITS.hMax);
    }
  });

  it("asks for different colours in different words", () => {
    const rng = seeded(11);
    const board: ReturnType<typeof makeOrder>[] = [];
    for (let i = 0; i < 4; i++) board.push(makeOrder(rng, 0, board));
    expect(new Set(board.map((o) => o.hue)).size).toBe(4);
    expect(new Set(board.map((o) => orderText(o).split(" a")[0])).size).toBe(4);
  });

  it("gives everyone the same pot of the day", () => {
    expect(dailyOrder("2026-12-24")).toEqual(dailyOrder("2026-12-24"));
    expect(dailyOrder("2026-12-24").form + dailyOrder("2026-12-24").face).not.toBe(dailyOrder("2026-12-25").form + dailyOrder("2026-12-25").face);
  });

  it("pays three stars for a good match and little for plain clay", () => {
    const o = { ...makeOrder(seeded(5), 9), extra: { k: "band" as const, i: 1 } };
    const g = HUES[o.hue]!.glazes[0]!;
    const ops: Op[] = [{ k: "fill", c: g }, { k: "band", c: 1, i: 1, s: 0.3, v: 0.5 }];
    const good = judge(o, orderShape(o), ops, new Map([[g, 0.7], [1, 0.3]]), 0);
    expect(good.stars).toBe(3);
    const poor = judge(o, freshClay(), [], new Map([[-1, 1]]), 0.8);
    expect(poor.stars).toBeLessThan(2);
    expect(good.coins).toBeGreaterThan(poor.coins);
    expect(freeCoins(ops, 0)).toBeGreaterThan(freeCoins([], 1));
  });

  it("notices when the shape is off", () => {
    const o = { ...makeOrder(seeded(5), 9), form: 10, tall: 1, wide: 1 };
    expect(matchScore(freshClay(), orderShape(o))).toBeLessThan(40);
  });
});

describe("saving", () => {
  it("brings a pot back as it was", () => {
    const s = freshClay();
    const back = unpackShape(packShape(s));
    expect(back.h).toBeCloseTo(s.h, 3);
    expect(back.r.length).toBe(N);
  });

  it("survives a damaged save", () => {
    expect(parseSave("{oops")).toEqual(emptySave());
    expect(parseSave('{"coins":"lots","shelf":[{"r":[1]}],"orders":[null]}')).toEqual(emptySave());
  });

  it("only sells what can be paid for, once", () => {
    const s = emptySave();
    s.coins = 35;
    expect(owns(s, "glaze", 0)).toBe(true);
    expect(buy(s, "glaze", 23)).toBe(false);
    expect(buy(s, "glaze", 12)).toBe(true);
    expect(s.coins).toBe(5);
    expect(buy(s, "glaze", 12)).toBe(true);
    expect(s.coins).toBe(5);
  });

  it("drops paint hidden under a later coat", () => {
    const ops: Op[] = [{ k: "fill", c: 1 }, { k: "handle", c: 2 }, { k: "fill", c: 3 }, { k: "handle", c: 4 }];
    expect(visibleOps(ops)).toEqual(ops.slice(2));
  });
});
