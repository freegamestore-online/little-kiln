import { describe, expect, it } from "vitest";
import { nextOrb, pointsFor, ROUNDS } from "./orbs";

describe("orbs", () => {
  it("scores quick taps higher and never below 1", () => {
    expect(pointsFor(0)).toBe(10);
    expect(pointsFor(300)).toBeGreaterThan(pointsFor(900));
    expect(pointsFor(60_000)).toBe(1);
  });
  it("keeps orbs off the edges", () => {
    expect(nextOrb(() => 0)).toEqual({ x: 10, y: 10 });
    expect(nextOrb(() => 1)).toEqual({ x: 90, y: 90 });
  });
  it("has a positive round count", () => {
    expect(ROUNDS).toBeGreaterThan(0);
  });
});
