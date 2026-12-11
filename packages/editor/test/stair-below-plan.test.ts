import { describe, expect, it } from "vitest";
import { levels, type Document } from "@fm/domain";
import type { Point } from "@fm/protocol";
import { stairBelowLines } from "../src/view/symbols/below";
import { CANVAS_STYLE, pictureLayers, planPicture } from "../src/view/picture";
import { floorView, paperView, viewAt } from "../src/view/plan-view";
import type { Primitive } from "../src/view/scene-types";
import { clearRoomDoc, withCommands } from "./builders";

// A stair from below on the plan and on paper (spec: atticstair, AC-04, AC-01, AC-03; atticstair.04): treads every 0.26 m
// from its back edge (the arrival end) down to a break line, a DN arrow, its guards; nothing past the break.

type Seg = { a: Point; b: Point };
const segs = (ps: readonly Primitive[]): Seg[] => ps.flatMap((p) => (p.kind === "segment" ? [{ a: p.a, b: p.b }] : []));
const r3 = (n: number): number => Math.round(n * 1000) / 1000;
/** The treads: lines straight across the whole width, by their y. */
const treads = (w: number, ps: readonly Primitive[]): number[] =>
  segs(ps).filter((s) => Math.abs(s.a.y - s.b.y) < 1e-9 && Math.abs(Math.abs(s.a.x - s.b.x) - w) < 1e-9).map((s) => r3(s.a.y)).sort((p, q) => q - p);

describe("its symbol (AC-04)", () => {
  it("0.90 × 2.60: treads 0.26 m apart from the back edge, then one break line and a down arrow; nothing below the break", () => {
    const lines = stairBelowLines(0.9, 2.6, 0.26);
    expect(treads(0.9, lines)).toEqual([-0.26, -0.52, -0.78, -1.04, -1.3]);
    const lowest = Math.min(...segs(lines).flatMap((s) => [s.a.y, s.b.y]));
    expect(lowest).toBeGreaterThan(-2.6 * 0.58 - 0.1); // the break line's lowest point: the flight goes on below it
    const arrow = segs(lines).filter((s) => Math.abs(s.a.x) < 0.2 && Math.abs(s.b.x) < 0.2 && s.a.y !== s.b.y);
    expect(arrow.length).toBeGreaterThanOrEqual(3); // a shaft and a head pointing down the flight
  });

  it("3.00 long draws more treads at the same spacing", () => {
    expect(treads(0.9, stairBelowLines(0.9, 3, 0.26))).toEqual([-0.26, -0.52, -0.78, -1.04, -1.3, -1.56]);
  });
});

/** A 6 × 4 room with a stair from below, its back edge's middle at `at`. */
function withStair(at: Point, more: Record<string, unknown> = {}): Document {
  return withCommands(clearRoomDoc(6, 4, "r"), { type: "placeObject", opId: "sb", state: "s0", object: { kind: "stairFromBelow", ...more }, at, deck: null, linked: false });
}
const picture = (doc: Document, paper = false): Primitive[] => {
  const view = paper ? paperView("s0", levels(doc)[0]!) : floorView(doc, "s0");
  return pictureLayers(planPicture(doc, view, CANVAS_STYLE, 40, false));
};
const texts = (ps: readonly Primitive[]): string[] => ps.flatMap((p) => (p.kind === "text" ? [p.text] : []));
const guardColour = CANVAS_STYLE.guard.ink;
const guardLines = (ps: readonly Primitive[]): Seg[] => ps.flatMap((p) => (p.kind === "segment" && p.color === guardColour && "px" in p.width && p.width.px === CANVAS_STYLE.guard.line ? [{ a: p.a, b: p.b }] : []));

describe("on the plan and on paper (AC-04, AC-01, AC-03)", () => {
  it("the plan and the paper view write DN beside it", () => {
    const doc = withStair({ x: 2, y: 3.5 });
    expect(texts(picture(doc))).toContain("DN");
    expect(texts(picture(doc, true))).toContain("DN");
  });

  it("its guards draw on the left, right and end; its left switched off, two", () => {
    expect(guardLines(picture(withStair({ x: 2, y: 3.5 })))).toHaveLength(3);
    expect(guardLines(picture(withStair({ x: 2, y: 3.5 }, { belowGuard: { kind: "railing", left: false, right: true, end: true } })))).toHaveLength(2);
  });

  it("against the left wall no guard draws along it", () => {
    const along = guardLines(picture(withStair({ x: 0.55, y: 3.5 })));
    expect(along).toHaveLength(2);
    expect(along.every((s) => s.a.x > 0.2 || s.b.x > 0.2)).toBe(true);
  });
});

describe("at a loft's level (At levels)", () => {
  // A 6 × 4 room under 3.20 with a loft (top 2.45) over x 0.2–3.8; the stair from below on the floor under it.
  const house = (): Document => withCommands(clearRoomDoc(6, 4, "r"), { type: "setCeiling", height: 3.2 },
    { type: "addDeck", opId: "k", preset: "loft", at: { x: 2, y: 2.05 }, w: 3.6, d: 3.7, top: 2.45 },
    { type: "placeObject", opId: "sb", state: "s0", object: { kind: "stairFromBelow" }, at: { x: 2, y: 3.5 }, deck: null });
  const at = (doc: Document, i: number): Primitive[] => { const level = levels(doc)[i]; return level ? pictureLayers(planPicture(doc, viewAt("s0", level), CANVAS_STYLE, 40, false)) : []; };
  const inBox = (s: Seg): boolean => [s.a, s.b].every((q) => q.x > 1.5 && q.x < 2.5 && q.y > 0.85 && q.y < 3.55); // its box, not the loft's own guards

  it("the floor draws it with DN and its guards; the loft's level hides it and its guards, as any floor piece under it", () => {
    const doc = house();
    expect(levels(doc)).toHaveLength(2);
    expect(texts(at(doc, 0))).toContain("DN");
    expect(guardLines(at(doc, 0)).filter(inBox).length).toBeGreaterThanOrEqual(3);
    expect(texts(at(doc, 1))).not.toContain("DN");
    expect(guardLines(at(doc, 1)).filter(inBox)).toEqual([]);
  });
});
