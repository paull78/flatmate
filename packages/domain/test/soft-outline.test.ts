import { describe, expect, it } from "vitest";
import { cornerRadius, shapeArea, shapeRing } from "../src/shapes";

// The soft outline (symbols.01): a rounded rectangle, convex and inside the footprint at every size, drawn in straight
// lines like the other shapes. Footprint space: x from −w/2 to w/2, y from −d (front) to 0 (back).

describe("soft outline", () => {
  it("rounds its corners by min(0.06, 20 % of the smaller side)", () => {
    expect(cornerRadius(0.45, 0.4)).toBeCloseTo(0.06, 12);
    expect(cornerRadius(0.2, 1)).toBeCloseTo(0.04, 12);
    expect(cornerRadius(1, 0.1)).toBeCloseTo(0.02, 12);
    // The corner is cut: the rectangle's front-left corner isn't on the ring, and the straight edge starts r in.
    const ring = shapeRing("soft", 0.45, 0.4);
    expect(ring.some((p) => Math.abs(p.x + 0.225) < 1e-9 && Math.abs(p.y + 0.4) < 1e-9)).toBe(false);
    expect(ring.some((p) => Math.abs(p.x + 0.165) < 1e-9 && Math.abs(p.y + 0.4) < 1e-9)).toBe(true);
    expect(ring.some((p) => Math.abs(p.x + 0.225) < 1e-9 && Math.abs(p.y + 0.34) < 1e-9)).toBe(true);
  });

  it("has an area less than the rectangle's by about its four corners (shapeArea equals the ring's: shape-fit.test.ts)", () => {
    const r = 0.06;
    expect(shapeArea("soft", 0.45, 0.4)).toBeGreaterThan(0.45 * 0.4 - r * r);
    expect(shapeArea("soft", 0.45, 0.4)).toBeLessThan(0.45 * 0.4 - (4 - Math.PI) * r * r);
  });
});
