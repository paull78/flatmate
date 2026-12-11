import { describe, expect, it } from "vitest";
import { dormerView, execute, pointInPolygon, unwrap, type Command, type Document, type DormerView, type Section } from "@fm/domain";
import type { Point } from "@fm/protocol";
import { CANVAS_STYLE } from "../../src/view/plan-style";
import type { Primitive } from "../../src/view/scene-types";
import { sectionPicture, type SectionPicture } from "../../src/view3d/section-picture";
import { gable } from "../kit";

// Sections through a dormer (dormers.12, AC-13): the cut is clipped under the ceiling with the dormer, so the eave wall
// rises to its front; the roof's band follows the dormer's slab where the line crosses it, overhang included, and the
// main slope elsewhere, stepping at a cheek. The kit's gable: box −0.1…6.1 × −0.1…4.1, eaves 2.30 at 35°; the dormer at
// x 3 on the −y slope, 1.60 wide (x 2.2…3.8), 2.70 at its front (y −0.1), 5°, the roof's overhang 0.30.

const run = (doc: Document, ...cmds: Command[]): Document => cmds.reduce((d, c) => unwrap(execute(d, c)).doc, doc);
const attic = (): Document => run(gable(), { type: "addDormer", opId: "dm", falls: "-y", at: 3, w: 1.6, height: 2.7, pitch: 5 });
const view = (doc: Document): DormerView => {
  const v = dormerView(doc, "dm/m0");
  if (!v) throw new Error("no dormer");
  return v;
};
const cutting = (a: Point, b: Point): Section => ({ id: "A", a, b, side: 1, depth: null });
const picture = (doc: Document, s: Section): SectionPicture => sectionPicture(doc, s, "s0", CANVAS_STYLE, 70);
type Polygon = Extract<Primitive, { kind: "polygon" }>;
const INK = CANVAS_STYLE.section;
/** Whether the cut's ink fills (x, z): even-odd over a polygon's ring and holes. */
const dark = (p: SectionPicture, x: number, z: number): boolean =>
  p.primitives.some((q) => q.kind === "polygon" && q.color === INK.cut && [(q as Polygon).points, ...(q as Polygon).holes].filter((r) => pointInPolygon({ x, y: z }, r)).length % 2 === 1);
const zOn = (q: { c: number; gx: number; gy: number }, p: Point): number => q.c + q.gx * p.x + q.gy * p.y;
const HALF_BAND = 0.075; // inside the roof's band, which is 0.15 thick from the ceiling up

describe("a section through a dormer", () => {
  it("across the eave: the front wall rises to the dormer, and its roof's band runs from past its front to the main slope (AC-13)", () => {
    const doc = attic();
    const v = view(doc);
    const p = picture(doc, cutting({ x: 3, y: -1 }, { x: 3, y: 5 })); // x = y + 1
    const at = (y: number): number => y + 1;
    expect(dark(p, at(0), 2.6)).toBe(true); // the eave wall, above the main slope (2.37 there) and under the dormer's
    expect(dark(p, at(0), zOn(v.plane, { x: 3, y: 0 }) + HALF_BAND)).toBe(true); // its roof's band right over it
    for (const y of [-0.3, 0.3]) expect(dark(p, at(y), zOn(v.plane, { x: 3, y }) + HALF_BAND)).toBe(true); // its slab, overhang included
    expect(dark(p, at(0.3), zOn(v.part.plane, { x: 3, y: 0.3 }) + HALF_BAND)).toBe(false); // no main slab inside it
    expect(dark(p, at(1), zOn(v.part.plane, { x: 3, y: 1 }) + HALF_BAND)).toBe(true); // the main slab past its back
    const marks = p.primitives.flatMap((q) => (q.kind === "text" ? [q.text] : []));
    expect(marks).toEqual(expect.arrayContaining(["+2.70", `+${v.backHeight.toFixed(2)}`])); // its front and back
    const plain = picture(gable(), cutting({ x: 3, y: -1 }, { x: 3, y: 5 }));
    expect(dark(plain, at(0), 2.6)).toBe(false);
  });

  it("along the eave: the band steps at both cheeks", () => {
    const doc = attic();
    const v = view(doc);
    const p = picture(doc, cutting({ x: -1, y: 0.3 }, { x: 7, y: 0.3 })); // x = X + 1
    const [main, own] = [zOn(v.part.plane, { x: 0, y: 0.3 }), zOn(v.plane, { x: 3, y: 0.3 })];
    for (const X of [2, 4]) {
      expect(dark(p, X + 1, main + HALF_BAND)).toBe(true);
      expect(dark(p, X + 1, own + HALF_BAND)).toBe(false);
    }
    expect(dark(p, 3 + 1, own + HALF_BAND)).toBe(true);
    expect(dark(p, 3 + 1, main + HALF_BAND)).toBe(false);
  });

  it("along a cheek: the dormer's band, as its side is the higher (found by hand)", () => {
    const doc = attic();
    const v = view(doc);
    const p = picture(doc, cutting({ x: 2.2, y: -1 }, { x: 2.2, y: 5 })); // x = y + 1
    for (const y of [-0.3, 0.3]) expect(dark(p, y + 1, zOn(v.plane, { x: 2.2, y }) + HALF_BAND)).toBe(true);
    expect(dark(p, 1 + 1, zOn(v.part.plane, { x: 2.2, y: 1 }) + HALF_BAND)).toBe(true);
  });

  it("a wall past the cut takes its top from the dormer over it", () => {
    const s = cutting({ x: 7, y: 0.3 }, { x: -1, y: 0.3 }); // looks toward −y, at the eave wall; x = 7 − X
    const seen = (doc: Document, X: number, z: number): boolean =>
      picture(doc, s).primitives.some((q) => q.kind === "polygon" && q.color === INK.beyond && pointInPolygon({ x: 7 - X, y: z }, q.points));
    expect(seen(attic(), 3, 2.6)).toBe(true); // under the dormer, above the main slope (2.44 at most over the wall)
    expect(seen(attic(), 1, 2.6)).toBe(false); // beside it
    expect(seen(gable(), 3, 2.6)).toBe(false);
  });

  it("a section missing the dormer, looking away from it, is unchanged", () => {
    const s = cutting({ x: -1, y: 3 }, { x: 7, y: 3 }); // looks toward +y
    expect(picture(attic(), s)).toEqual(picture(gable(), s));
  });
});
