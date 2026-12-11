import { describe, expect, it } from "vitest";
import { STRUCTURE_DEFAULTS, execute, pointInPolygon, unwrap, type Document, type Section } from "@fm/domain";
import { sectionInBox } from "../../src/export/page-section";
import { CANVAS_STYLE } from "../../src/view/plan-style";
import type { Primitive } from "../../src/view/scene-types";
import { sectionPicture, type SectionPicture } from "../../src/view3d/section-picture";
import { gable } from "../kit";

// The roof's structure in sections (rafters.04; AC-07): members the line crosses are cut, dark; those past it are
// outlined, white, far to near with the rest. roomDoc's walls' box is −0.1…6.1 × −0.1…4.1 (inner faces x 0.1, 5.9); its
// gable falls −y from 2.30 at 35°, the ridge along x at y 2.0; rafters stand at x 0.13 + 0.574 k, k 0…10.

const INK = CANVAS_STYLE.section;
const T = Math.tan((35 * Math.PI) / 180);
const roofAt = (y: number): number => 2.3 + T * (y < 2 ? y + 0.1 : 4.1 - y);
const RAFTERS = Array.from({ length: 11 }, (_, k) => 0.13 + 0.574 * k);
const on = (doc: Document): Document => unwrap(execute(doc, { type: "setRoofStructure", structure: STRUCTURE_DEFAULTS })).doc;
type Polygon = Extract<Primitive, { kind: "polygon" }>;
const filled = (p: readonly Primitive[], color: string, x: number, z: number): boolean =>
  p.filter((q): q is Polygon => q.kind === "polygon" && q.color === color).some((q) => [q.points, ...q.holes].filter((r) => pointInPolygon({ x, y: z }, r)).length % 2 === 1);
/** A cut along x at `y`, from x −1 to 7: a point x along the picture is at plan x − 1. */
const alongX = (y: number): Section => ({ id: "A", a: { x: -1, y }, b: { x: 7, y }, side: 1, depth: null });
const picture = (doc: Document, s: Section): SectionPicture => sectionPicture(doc, s, "s0", CANVAS_STYLE, 70);

describe("the roof's structure in a section", () => {
  it("a cut across the rafters shows their sections at the spacing, under the roof's line", () => {
    const z = roofAt(1.5) - 0.09; // halfway down a rafter's 0.18
    const p = picture(on(gable()), alongX(1.5)).primitives;
    for (const x of RAFTERS) expect(filled(p, INK.cut, x + 1, z), `rafter at ${x}`).toBe(true);
    for (const x of RAFTERS.slice(1)) expect(filled(p, INK.cut, x - 0.287 + 1, z), `between, at ${x - 0.287}`).toBe(false);
    expect(filled(p, INK.cut, (RAFTERS[5] ?? 0) + 1, roofAt(1.5) - 0.25)).toBe(false); // nothing under a rafter's depth
  });

  it("a cut along the ridge shows the ridge beam cut between the gable walls, and the rafters past it outlined", () => {
    const p = picture(on(gable()), alongX(2)).primitives;
    for (const x of [1, 3, 5]) expect(filled(p, INK.cut, x + 1, roofAt(2) - 0.12), `ridge at ${x}`).toBe(true);
    const z = 2.6; // past the line, over the eave wall's top: only rafters
    for (const x of RAFTERS.slice(1, -1)) expect(filled(p, INK.beyond, x + 1, z), `rafter beyond at ${x}`).toBe(true);
    expect(filled(p, INK.beyond, (RAFTERS[4] ?? 0) + 0.287 + 1, z)).toBe(false);
  });

  it("with the structure off, the picture is as before", () => {
    const off = unwrap(execute(on(gable()), { type: "setRoofStructure", structure: null })).doc;
    expect(picture(off, alongX(1.5)).primitives).toEqual(picture(gable(), alongX(1.5)).primitives);
  });

  it("the sheet's section draws them too", () => {
    const box = { x: 0, y: 0, w: 200, h: 120 };
    const at = { scale: 50, framing: { x: 4, y: 2 } };
    const [withS, without] = [sectionInBox(on(gable()), alongX(1.5), "s0", at, box), sectionInBox(gable(), alongX(1.5), "s0", at, box)];
    expect(withS.length).toBeGreaterThan(without.length + RAFTERS.length - 1);
  });
});
