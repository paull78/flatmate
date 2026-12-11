import { describe, expect, it } from "vitest";
import { dormerViews, roofWindowViews, type Command } from "@fm/domain";
import type { Point } from "@fm/protocol";
import { arrowBox, clearPlace, roofLines } from "../src/view/roof-layer";
import { CANVAS_STYLE } from "../src/view/plan-style";
import type { Primitive } from "../src/view/scene-types";
import { withCommands } from "./builders";
import { roofed } from "./kit";

// A slope's arrow and its pitch move along the fall line, toward the eave first, to the nearest place clear of every
// roof window's and dormer's rectangle inside their part; with no clear place they stay put (sweep AC-02). roomDoc's
// box is −0.1…6.1 × −0.1…4.1; a shed's arrow sits at (1.45, 2.00) pointing −y.

type Box = { minX: number; minY: number; maxX: number; maxY: number };
const overlaps = (a: Box, b: Box): boolean => a.minX < b.maxX && b.minX < a.maxX && a.minY < b.maxY && b.minY < a.maxY;
const bounds = (pts: readonly Point[]): Box => ({ minX: Math.min(...pts.map((p) => p.x)), minY: Math.min(...pts.map((p) => p.y)), maxX: Math.max(...pts.map((p) => p.x)), maxY: Math.max(...pts.map((p) => p.y)) });
/** The slope arrow's stem: the one undashed segment along y, 0.44 m long (the stem less its head); a dormer at pitch 0 has no arrow. */
const stem = (ps: readonly Primitive[]): Extract<Primitive, { kind: "segment" }> => {
  const s = ps.flatMap((p) => (p.kind === "segment" && p.dash === undefined && Math.abs(p.a.x - p.b.x) < 1e-9 && Math.abs(Math.abs(p.a.y - p.b.y) - 0.44) < 1e-6 ? [p] : []));
  if (s.length !== 1) throw new Error(`expected one arrow, got ${s.length}`);
  return s[0] as Extract<Primitive, { kind: "segment" }>;
};
const mid = (s: { a: Point; b: Point }): Point => {
  const len = Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y);
  return { x: s.a.x + ((s.b.x - s.a.x) / len) * 0.3, y: s.a.y + ((s.b.y - s.a.y) / len) * 0.3 };
};
const DOWN = { x: 0, y: -1 };
const shed = (height: number, pitch: number) => roofed({ height, shape: "shed", pitch, falls: "-y", overhang: 0.3 });

describe("slope arrows clear of roof windows and dormers (AC-02)", () => {
  it("an arrow clear of every window keeps its old place", () => {
    const doc = withCommands(shed(2.5, 10), { type: "addRoofWindow", opId: "rw", at: { x: 4.5, y: 2 }, w: 0.78, l: 1.18 });
    const at = mid(stem(roofLines(doc, CANVAS_STYLE)));
    expect([at.x, at.y].map((v) => Number(v.toFixed(6)))).toEqual([1.45, 2]);
  });

  it("an arrow under a roof window moves clear of it along the fall line, inside its part", () => {
    const doc = withCommands(shed(2.5, 10), { type: "addRoofWindow", opId: "rw", at: { x: 1.45, y: 2 }, w: 0.78, l: 1.18 });
    const window = roofWindowViews(doc)[0]?.rect;
    if (!window) throw new Error("no window");
    const at = mid(stem(roofLines(doc, CANVAS_STYLE)));
    expect(at.x).toBeCloseTo(1.45, 6);
    expect(overlaps(arrowBox(at, DOWN), window)).toBe(false);
    expect(at.y).toBeLessThan(2); // toward the eave first, and there is room there
    expect(at.y - 0.3).toBeGreaterThan(-0.1);
  });

  it("an arrow under a dormer moves clear of it", () => {
    const add: Command = { type: "addDormer", opId: "dm", falls: "-y", at: 1.45, w: 2, height: 2.2, pitch: 0 };
    const doc = withCommands(shed(1.2, 30), add);
    const rect = dormerViews(doc)[0]?.rect;
    if (!rect) throw new Error("no dormer");
    const at = mid(stem(roofLines(doc, CANVAS_STYLE)));
    expect(at.x).toBeCloseTo(1.45, 6);
    expect(overlaps(arrowBox(at, DOWN), bounds(rect))).toBe(false);
  });

  it("with no clear place in its part the arrow keeps its place", () => {
    const ring = [{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 3, y: 4 }, { x: 0, y: 4 }];
    const all: Box = { minX: -1, minY: -1, maxX: 4, maxY: 5 };
    expect(clearPlace({ x: 1.45, y: 2 }, DOWN, ring, [all])).toEqual({ x: 1.45, y: 2 });
    expect(clearPlace({ x: 1.45, y: 2 }, DOWN, ring, [])).toEqual({ x: 1.45, y: 2 });
  });
});
