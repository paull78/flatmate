import { describe, expect, it } from "vitest";
import type { Document, Section } from "@fm/domain";
import type { Point } from "@fm/protocol";
import { CANVAS_STYLE } from "../../src/view/picture";
import type { Primitive } from "../../src/view/scene-types";
import { sectionPicture } from "../../src/view3d/section-picture";
import { clearRoomDoc, withCommands } from "../builders";

// A section through a stair from below (spec: atticstair; atticstair.05): its guards stand to their height, the well
// itself is flat, no 1.00 m box. A 6 × 4 room; the stair's box x 1.55–2.45, y 0.9–3.5; the section across it at y 2,
// looking 0.3 m on, so no wall stands behind it.

const withStair = (sides: { left: boolean; right: boolean; end: boolean }): Document =>
  withCommands(clearRoomDoc(6, 4, "r"), { type: "placeObject", opId: "sb", state: "s0", object: { kind: "stairFromBelow", belowGuard: { kind: "railing", ...sides } }, at: { x: 2, y: 3.5 }, deck: null });
const across: Section = { id: "A", a: { x: 0.1, y: 2 }, b: { x: 5.9, y: 2 }, side: 1, depth: 0.3 };
const points = (p: Primitive): readonly Point[] => (p.kind === "segment" ? [p.a, p.b] : p.kind === "polygon" ? p.points : []);
/** The highest point drawn over the stair's width and its rails (section x 1.45–2.35, from a). */
const topOver = (doc: Document): number => Math.max(0, ...sectionPicture(doc, across, "s0", CANVAS_STYLE, 70).primitives.flatMap(points).filter((q) => q.x > 1.4 && q.x < 2.4).map((q) => q.y));

describe("a section through it", () => {
  it("draws its long sides' guards to 1.00, and with every side off nothing above the floor", () => {
    expect(topOver(withStair({ left: true, right: true, end: true }))).toBeCloseTo(1, 2);
    expect(topOver(withStair({ left: false, right: false, end: false }))).toBeLessThan(0.02);
  });
});
