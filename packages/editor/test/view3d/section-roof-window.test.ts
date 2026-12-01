import { describe, expect, it } from "vitest";
import { CEILING_ID, execute, pointInPolygon, unwrap, type Ceiling, type Command, type Document, type Section } from "@fm/domain";
import { CANVAS_STYLE } from "../../src/view/plan-style";
import type { Primitive } from "../../src/view/scene-types";
import { SECTION_BAND } from "../../src/view3d/section-cut";
import { sectionPicture, type SectionPicture } from "../../src/view3d/section-picture";
import { roomDoc } from "../builders";

// A roof window in a section (roofwin.08, AC-07): where the line crosses it the roof's band breaks over its stretch,
// with a pane line along the slab's middle and the frame's two ends in section ink; a window the line misses is not
// drawn. roomDoc's outer box is −0.1…6.1 × −0.1…4.1; the cut at x 3 from y −1 to 5 runs along the slope of a shed
// falling −y, so x along the line is y + 1.

const run = (doc: Document, ...cmds: Command[]): Document => cmds.reduce((d, c) => unwrap(execute(d, c)).doc, doc);
const roofed = (c: Omit<Ceiling, "id">): Document => ({ ...roomDoc(), ceilings: { [CEILING_ID]: { id: CEILING_ID, ...c } } });
const along = (x: number): Section => ({ id: "A", a: { x, y: -1 }, b: { x, y: 5 }, side: 1, depth: null });
const INK = CANVAS_STYLE.section;
const T = Math.tan((10 * Math.PI) / 180);
const shedAt = (x: number): number => 2.5 + T * (x - 0.9);
const dark = (p: SectionPicture, x: number, z: number): boolean =>
  p.primitives.some((q) => q.kind === "polygon" && q.color === INK.cut && [q.points, ...q.holes].filter((r) => pointInPolygon({ x, y: z }, r)).length % 2 === 1);
type Segment = Extract<Primitive, { kind: "segment" }>;
const paneLines = (p: SectionPicture): Segment[] => p.primitives.flatMap((q) => (q.kind === "segment" && q.color === INK.paneLine ? [q] : []));

/** A shed falling −y at 10° with a Large window at (3, 2): its plan stretch y 1.419–2.581, so x 2.419–3.581 on the line. */
const doc = run(roofed({ height: 2.5, shape: "shed", pitch: 10, falls: "-y", overhang: 0.3 }), { type: "addRoofWindow", opId: "sky", at: { x: 3, y: 2 }, w: 0.78, l: 1.18 });
const half = (1.18 * Math.cos((10 * Math.PI) / 180)) / 2;
const [lo, hi] = [3 - half, 3 + half];

describe("a section through a roof window", () => {
  const p = sectionPicture(doc, along(3), "s0", CANVAS_STYLE, 70);

  it("breaks the roof's band over the window's stretch", () => {
    expect(dark(p, 3, shedAt(3) + SECTION_BAND / 2)).toBe(false);
    expect(dark(p, 2, shedAt(2) + SECTION_BAND / 2)).toBe(true); // the band before it
    expect(dark(p, 4, shedAt(4) + SECTION_BAND / 2)).toBe(true); // and after it
  });

  it("draws the frame's two ends, 0.06 m each, in section ink", () => {
    for (const x of [lo + 0.03, hi - 0.03]) expect(dark(p, x, shedAt(x) + SECTION_BAND / 2)).toBe(true);
    for (const x of [lo + 0.09, hi - 0.09]) expect(dark(p, x, shedAt(x) + SECTION_BAND / 2)).toBe(false);
  });

  it("draws a pane line along the slab's middle between the frame's ends", () => {
    const lines = paneLines(p).filter((s) => s.a.x > lo && s.b.x < hi + 1e-9);
    expect(lines).toHaveLength(1);
    const [l] = lines;
    expect(l?.a.x).toBeCloseTo(lo + 0.06, 6);
    expect(l?.b.x).toBeCloseTo(hi - 0.06, 6);
    for (const q of [l?.a, l?.b]) expect(q?.y).toBeCloseTo(shedAt(q?.x ?? 0) + SECTION_BAND / 2, 6);
  });

  it("a line that misses the window draws the band as before", () => {
    const miss = sectionPicture(doc, along(5), "s0", CANVAS_STYLE, 70);
    const plain = sectionPicture(roofed({ height: 2.5, shape: "shed", pitch: 10, falls: "-y", overhang: 0.3 }), along(5), "s0", CANVAS_STYLE, 70);
    expect(miss.primitives).toEqual(plain.primitives);
  });

  it("on a gable, a window on the far slope breaks that slope's band", () => {
    const g = run(roofed({ height: 2.3, shape: "gable", pitch: 35, falls: "-y", overhang: 0.3 }), { type: "addRoofWindow", opId: "up", at: { x: 3, y: 3 }, w: 0.78, l: 0.98 });
    const q = sectionPicture(g, along(3), "s0", CANVAS_STYLE, 70);
    const gableAt = (x: number): number => 2.3 + Math.tan((35 * Math.PI) / 180) * (5.1 - x); // the upper slope, falling toward y 4.1 (x 5.1)
    expect(dark(q, 4, gableAt(4) + SECTION_BAND / 2)).toBe(false); // y 3: in the window
    expect(dark(q, 2, 2.3 + Math.tan((35 * Math.PI) / 180) * (2 - 0.9) + SECTION_BAND / 2)).toBe(true); // the lower slope, whole
  });
});
