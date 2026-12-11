import { describe, expect, it } from "vitest";
import type { Document } from "../src/model";
import { openingOutlineOf } from "../src/queries/opening-outline";
import { ceilingOver, cutHeight, wallRange, wallTopOver } from "../src/queries/vertical";
import { ceilingAlongSegment, ceilingAtPoint, highSide, highestCeilingAlong, highestCeilingOver } from "../src/roof";
import { validateDocument } from "../src/validate";
import { place } from "./helpers";
import { attic, DORMER, withDormers } from "./roof-kit";

// The ceiling under a dormer (dormers.06, AC-02, AC-03, AC-04): inside its rectangle the dormer's plane, elsewhere the
// main roof; on a cheek a lowest query reads the lower side, a highest query the higher; the front's edge, on the
// walls' box, is the dormer's. The main roof is untouched (dormers.15).

const tan5 = Math.tan((5 * Math.PI) / 180);
const roofed = (): Document => withDormers(attic(), DORMER); // front y 0, x 3..5; back at y (2.20 − 0.80) / (1 − tan 5°)
const D = (y: number): number => Math.round((2.2 + tan5 * y) * 1000) / 1000;
const wardrobe = (doc: Document, x: number): Document =>
  place(doc, { object: "w", kind: "wardrobe", at: [x, 0.8], state: "s0", size: { w: { standard: 1 }, d: { standard: 0.6 }, h: { standard: 2 } } });

describe("the ceiling at a point (AC-02)", () => {
  it("reads 2.20 at the front's middle and the dormer's plane inside", () => {
    expect(ceilingAtPoint(roofed(), { x: 4, y: 0 })).toBe(2.2);
    expect(ceilingAtPoint(roofed(), { x: 4, y: 1 })).toBe(D(1));
  });

  it("reads the main slope just outside a cheek and on it", () => {
    expect(ceilingAtPoint(roofed(), { x: 2.99, y: 1 })).toBe(1.8);
    expect(ceilingAtPoint(roofed(), { x: 3, y: 1 })).toBe(1.8);
  });

  it("reads the main slope past the dormer's back", () => {
    expect(ceilingAtPoint(roofed(), { x: 4, y: 2 })).toBe(2.8);
  });
});

describe("walls and openings under the dormer (AC-03)", () => {
  it("the eave wall's range tops at the dormer's plane over its inner face", () => {
    expect(wallRange(roofed(), "W1")?.top).toBe(D(0.2));
    expect(wallRange(attic(), "W1")?.top).toBe(1);
  });

  it("wallTopOver reads 2.20 over a span inside the front, and the main eave over one straddling a cheek", () => {
    expect(wallTopOver(roofed(), "W1", 3.3, 4.5)).toBe(2.2); // x 3.4 to 4.6, from joint a at x 0.1
    expect(wallTopOver(roofed(), "W1", 2.4, 3.4)).toBe(0.8); // x 2.5 to 3.5
  });

  it("a To ceiling window inside the front tops 0.10 under 2.20", () => {
    const o = { id: "o", wall: "W1", kind: "window" as const, offset: 3.4, width: 1.2, side: "left" as const, hinge: "a" as const, glazed: false, sill: 0.9, head: "ceiling" as const };
    const outline = openingOutlineOf(roofed(), o);
    expect(outline?.slice(2).map((p) => p.h)).toEqual([2.1, 2.1]);
  });

  it("the lowest along a segment inside the front is 2.20, across a cheek the main slope", () => {
    expect(ceilingAlongSegment(roofed(), { x: 3.2, y: 0 }, { x: 4.8, y: 0 })).toBe(2.2);
    expect(ceilingAlongSegment(roofed(), { x: 4, y: 1 }, { x: 6, y: 1 })).toBe(1.8);
  });

  it("the highest along a segment or over a ring that reaches the dormer reads its plane", () => {
    expect(highestCeilingAlong(roofed(), { x: 0, y: 0.5 }, { x: 8, y: 0.5 })).toBe(D(0.5));
    expect(highestCeilingOver(roofed(), [{ x: 2, y: 0.2 }, { x: 3.5, y: 0.2 }, { x: 3.5, y: 0.4 }, { x: 2, y: 0.4 }])).toBe(D(0.4));
  });
});

describe("pieces under the dormer (AC-04)", () => {
  it("a 2.00 m wardrobe refused by the slope fits inside the dormer", () => {
    expect(validateDocument(wardrobe(attic(), 4)).ok).toBe(false);
    expect(validateDocument(wardrobe(roofed(), 4)).ok).toBe(true);
    expect(ceilingOver(roofed(), [{ x: 3.5, y: 0.5 }, { x: 4.5, y: 0.5 }, { x: 4.5, y: 1.1 }, { x: 3.5, y: 1.1 }])).toBe(D(0.5));
  });

  it("and is refused straddling a cheek into the low side", () => {
    expect(validateDocument(wardrobe(roofed(), 3.2)).ok).toBe(false);
    expect(ceilingOver(roofed(), [{ x: 2.7, y: 0.5 }, { x: 3.7, y: 0.5 }, { x: 3.7, y: 1.1 }, { x: 2.7, y: 1.1 }])).toBe(1.3);
  });
});

describe("the main roof is untouched (dormers.15)", () => {
  it("the high side and the cut are the same with a dormer", () => {
    expect(highSide(roofed())).toBe(highSide(attic()));
    expect(cutHeight(roofed())).toBe(cutHeight(attic()));
  });
});
