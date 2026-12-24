/** Pure rules for the example "Orb Tap" game, kept apart from React so they are testable. */
export const ROUNDS = 12;

/** Points for a tap: more for a quick one, never less than 1. */
export function pointsFor(reactionMs: number): number {
  return Math.max(1, Math.round(10 - reactionMs / 150));
}

/** A position for the next orb, in percent of the play area, kept off the edges. */
export function nextOrb(random: () => number = Math.random): { x: number; y: number } {
  return { x: 10 + random() * 80, y: 10 + random() * 80 };
}
