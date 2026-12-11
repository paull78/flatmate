import { describe, expect, it } from "vitest";
import { cornerRadius, shapeArea, shapeRing } from "../src/shapes";

// The pan outline (symbols.01): a flat back with rounded corners and a full front, convex and inside the footprint at
// every size (the ring checks for every outline: shapes.test.ts). Footprint space: x from −w/2 to w/2, y from −d (front) to 0 (back).

describe("pan outline", () => {
  it("has a straight back between its rounded corners, so it sits flush on a wall", () => {
    const [w, d] = [0.36, 0.54];
    const r = cornerRadius(w, d);
    const back = shapeRing("pan", w, d).filter((p) => Math.abs(p.y) < 1e-9).map((p) => p.x).sort((a, b) => a - b);
    expect(back).toHaveLength(2);
    expect(back[0]).toBeCloseTo(-w / 2 + r, 9);
    expect(back[1]).toBeCloseTo(w / 2 - r, 9);
  });

  it("is symmetric, and its front is full: at half the depth it is still nearly the whole width", () => {
    const [w, d] = [0.36, 0.54];
    const ring = shapeRing("pan", w, d);
    for (const p of ring) expect(ring.some((q) => Math.abs(q.x + p.x) < 1e-9 && Math.abs(q.y - p.y) < 1e-9), `${p.x}, ${p.y}`).toBe(true);
    const widest = Math.max(...ring.filter((p) => p.y < -d * 0.7).map((p) => p.x));
    expect(widest).toBeGreaterThan(0.33 * w); // a plain half ellipse would be narrower here, a rectangle would be 0.5 w
    expect(widest).toBeLessThan(0.5 * w);
  });

  it("has an area under its rectangle's (shapeArea equals the ring's: shape-fit.test.ts)", () => {
    expect(shapeArea("pan", 0.36, 0.54)).toBeLessThan(0.36 * 0.54);
  });
});
