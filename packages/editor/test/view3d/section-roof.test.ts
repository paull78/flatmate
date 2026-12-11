import { describe, expect, it } from "vitest";
import { CEILING_ID, emptyDocument, pointInPolygon, rectangleRoom, type Ceiling, type Document, type Section } from "@fm/domain";
import { CANVAS_STYLE } from "../../src/view/plan-style";
import type { Primitive } from "../../src/view/scene-types";
import { SECTION_BAND } from "../../src/view3d/section-cut";
import { sectionBounds, sectionPicture, type SectionPicture } from "../../src/view3d/section-picture";
import { roomDoc, withCommands } from "../builders";
import { roofed } from "../kit";

// A section under a slope (roofs.14; AC-10): the cut follows the sloped ceiling and draws the roof's band out to the
// roof's outline (the walls' box plus the overhang, cut where the slope meets the floor along eaves and hipped ends);
// the walls past the cut take their sloped tops; the frame holds everything. roomDoc's outer box is
// −0.1…6.1 × −0.1…4.1; a cut across it at x 3, from y −1 to 5, runs along the slope of a shed falling −y.

const across: Section = { id: "A", a: { x: 3, y: -1 }, b: { x: 3, y: 5 }, side: 1, depth: null };
const INK = CANVAS_STYLE.section;
type Polygon = Extract<Primitive, { kind: "polygon" }>;
const polygons = (p: SectionPicture, color: string): Polygon[] => p.primitives.flatMap((q) => (q.kind === "polygon" && q.color === color ? [q] : []));
const filled = (p: SectionPicture, color: string, x: number, z: number): boolean =>
  polygons(p, color).some((q) => [q.points, ...q.holes].filter((r) => pointInPolygon({ x, y: z }, r)).length % 2 === 1);
const dark = (p: SectionPicture, x: number, z: number): boolean => filled(p, INK.cut, x, z);
const T = Math.tan((10 * Math.PI) / 180);
/** The ceiling of the shed falling −y over the line: x is the distance from y −1, so y = x − 1 and the low face is at x 0.9. */
const shedAt = (x: number): number => 2.5 + T * (x - 0.9);

describe("a section across a shed", () => {
  const doc = roofed({ height: 2.5, shape: "shed", pitch: 10, falls: "-y", overhang: 0.3 });
  const p = sectionPicture(doc, across, "s0", CANVAS_STYLE, 70);

  it("cuts the walls up to the slope: dark just under the ceiling at each wall, light just over it", () => {
    for (const x of [0.95, 5.05]) { // in the low wall (y −0.1…0.1) and the high wall (y 3.9…4.1)
      expect(dark(p, x, shedAt(x) - 0.01)).toBe(true);
      expect(dark(p, x, shedAt(x) + SECTION_BAND + 0.02)).toBe(false);
    }
  });

  it("draws the roof's band over the room, following the slope, with the overhang past each wall", () => {
    for (const x of [2, 3.5]) {
      expect(dark(p, x, shedAt(x) + SECTION_BAND / 2)).toBe(true);
      expect(dark(p, x, shedAt(x) - 0.05)).toBe(false); // the room under it
    }
    expect(dark(p, 0.7, shedAt(0.7) + SECTION_BAND / 2)).toBe(true); // 0.2 m past the low wall's outer face: the overhang
    expect(dark(p, 0.4, shedAt(0.4) + SECTION_BAND / 2)).toBe(false); // past the overhang's 0.30
  });

  it("frames the highest ceiling and its band", () => {
    expect(sectionBounds(doc, across).max.y).toBeGreaterThanOrEqual(2.5 + T * 4.2 + SECTION_BAND);
  });
});

describe("a section across a gable", () => {
  const doc = roofed({ height: 2.3, shape: "gable", pitch: 35, falls: "-y", overhang: 0.3 });
  const p = sectionPicture(doc, across, "s0", CANVAS_STYLE, 70);
  const ridge = 2.3 + Math.tan((35 * Math.PI) / 180) * 2.1;

  it("marks the eaves and the ridge where the line crosses the house, not past it", () => {
    const marks = p.primitives.flatMap((q) => (q.kind === "text" ? [q.text] : []));
    expect(marks).toEqual(expect.arrayContaining(["+2.30", "+3.77"]));
    expect(marks.some((t) => t.startsWith("+1."))).toBe(false);
  });

  it("has its band's apex on the ridge, over the room's middle", () => {
    expect(dark(p, 3, ridge + SECTION_BAND / 2)).toBe(true);
    expect(dark(p, 3, ridge - 0.05)).toBe(false);
  });

  it("the end wall beyond the cut shows its gable: filled under the ridge, empty over the eaves", () => {
    const beyond = polygons(p, INK.beyond).flatMap((q) => q.points);
    for (const pt of beyond) expect(pt.y).toBeLessThanOrEqual(ridge + 1e-6);
    expect(filled(p, INK.beyond, 3, 2.9)).toBe(true); // under the ridge (y 2)
    expect(filled(p, INK.beyond, 1.2, 2.9)).toBe(false); // y 0.2: the slope there is at 2.51
  });
});

describe("a section under a low eave", () => {
  const low = (height: number): SectionPicture => sectionPicture(roofed({ height, shape: "gable", pitch: 45, falls: "-y", overhang: 0.3 }), across, "s0", CANVAS_STYLE, 70);

  it("a section across a gable's eaves: the band ends where the slope meets 0.00 (AC-08)", () => {
    // the line's x is y + 1, so the eaves' outer face is at x 0.9; every z is above 0, where the floor's band is dark
    const p0 = low(0);
    expect(dark(p0, 0.95, 0.1)).toBe(true);
    expect(dark(p0, 0.85, 0.03)).toBe(false);
    const p1 = low(0.1);
    expect(dark(p1, 0.85, 0.1)).toBe(true);
    expect(dark(p1, 0.75, 0.03)).toBe(false);
    const p5 = low(0.5);
    expect(dark(p5, 0.65, 0.3)).toBe(true);
    expect(dark(p5, 0.55, 0.2)).toBe(false);
  });

  it("the floor's band runs the whole line under a low eave, as under a flat ceiling, never cut by the slope", () => {
    // Under an eave-0 gable the planes extended past the eaves fall below 0.00; the floor's band (−0.10 to 0.00) is not
    // the roof's and keeps its full length: dark at the line's ends, past the walls, as at its middle.
    for (const p of [low(0), low(0.1)]) {
      expect(dark(p, 0.05, -0.05)).toBe(true);
      expect(dark(p, 3, -0.05)).toBe(true);
      expect(dark(p, 5.95, -0.05)).toBe(true);
    }
  });

  it("a section along the ridge keeps 0.30 past the gable ends at eave 0", () => {
    // the ceiling on the line is 1.60, and the outline starts at line x 0.6 (x −0.4)
    const along: Section = { id: "A", a: { x: -1, y: 1.5 }, b: { x: 7, y: 1.5 }, side: 1, depth: null };
    const p = sectionPicture(roofed({ height: 0, shape: "gable", pitch: 45, falls: "-y", overhang: 0.3 }), along, "s0", CANVAS_STYLE, 70);
    expect(dark(p, 0.65, 1.65)).toBe(true);
    expect(dark(p, 0.55, 1.65)).toBe(false);
  });
});

describe("a section under hips (AC-04, AC-08, AC-12)", () => {
  const withRow = (doc: Document, c: Omit<Ceiling, "id">): Document => ({ ...doc, ceilings: { [CEILING_ID]: { id: CEILING_ID, ...c } } });
  const HIP_LEFT = { shape: "gable", height: 0, pitch: 45, falls: "-y", overhang: 0, ends: "hipStart" } as const;
  const HIPS = { shape: "gable", height: 0, pitch: 45, falls: "-y", overhang: 0, ends: "hips" } as const;
  /** Outer box 0..6 × 0..4, a hip on the left: the ceiling is min(y, 4 − y, x). */
  const hipLeft = withRow(withCommands(emptyDocument(), ...rectangleRoom({ x: 0.1, y: 0.1 }, 5.8, 3.8)), HIP_LEFT);
  /** Outer box 0..4 × 0..6 (AC-12's box), hips at both ends: the ceiling is min(x, 4 − x, y, 6 − y). */
  const shortHipsWalls = withCommands(emptyDocument(), ...rectangleRoom({ x: 0.1, y: 0.1 }, 3.8, 5.8));
  const shortHips = withRow(shortHipsWalls, HIPS);
  const lowHip = roofed({ height: 0.1, shape: "gable", pitch: 45, falls: "-y", overhang: 0.3, ends: "hipStart" });
  const marks = (p: SectionPicture): string[] => p.primitives.flatMap((q) => (q.kind === "text" ? [q.text] : []));

  it("a section across the hipped end breaks its band at the hips", () => {
    // the line's x is y + 1; the ceiling along x 1 is y up to y 1, then 1.00, then 4 − y from y 3
    const p = sectionPicture(hipLeft, { id: "A", a: { x: 1, y: -1 }, b: { x: 1, y: 5 }, side: 1, depth: null }, "s0", CANVAS_STYLE, 70);
    expect(dark(p, 2, 1 + SECTION_BAND / 2)).toBe(true); // at the hip, y 1
    expect(dark(p, 4, 1 + SECTION_BAND / 2)).toBe(true); // at the other hip, y 3
    expect(dark(p, 3, 0.95)).toBe(false); // the room under it
    expect(marks(p)).toContain("+1.00");
    expect(marks(p).filter((t) => t.startsWith("+")).every((t) => Number(t.slice(1)) <= 1)).toBe(true);
  });

  it("a section along the ridge breaks at the hip", () => {
    // the line's x is world x + 1, along y 1: the ceiling is world x up to x 1, then 1.00
    const p = sectionPicture(hipLeft, { id: "A", a: { x: -1, y: 1 }, b: { x: 7, y: 1 }, side: 1, depth: null }, "s0", CANVAS_STYLE, 70);
    expect(dark(p, 3, 1 + SECTION_BAND / 2)).toBe(true); // past the hip, world x 2
    expect(dark(p, 1.5, 0.5 + SECTION_BAND / 2)).toBe(true); // on the hipped end, world x 0.5
  });

  it("at eave 0.10 a section through the hipped end starts its band 0.10 past that end, at 0", () => {
    // the line's x is world x + 1, along y 2: the ceiling is 0.2 + world x up to 2.20 at world x 2, then 2.20
    const p = sectionPicture(lowHip, { id: "A", a: { x: -1, y: 2 }, b: { x: 7, y: 2 }, side: 1, depth: null }, "s0", CANVAS_STYLE, 70);
    expect(dark(p, 0.85, 0.1)).toBe(true); // world x −0.15: the ceiling is 0.05, the band 0.05..0.15
    expect(dark(p, 0.75, 0.03)).toBe(false); // world x −0.25, past the outline's −0.20
    expect(dark(p, 2, 1.2 + SECTION_BAND / 2)).toBe(true); // world x 1, on the hipped end: the band follows its slope
    expect(dark(p, 7.3, 2.2 + SECTION_BAND / 2)).toBe(true); // world x 6.3: the gable end keeps its 0.30
    expect(dark(p, 7.45, 2.2 + SECTION_BAND / 2)).toBe(false); // world x 6.45, past 6.4
  });

  it("a section across a short hipped box marks the ridge it crosses", () => {
    // along y 3, the line's x is world x + 1: the ceiling is min(x, 4 − x), 2.00 at world x 2
    const p = sectionPicture(shortHips, { id: "A", a: { x: -1, y: 3 }, b: { x: 5, y: 3 }, side: 1, depth: null }, "s0", CANVAS_STYLE, 70);
    expect(dark(p, 3, 2 + SECTION_BAND / 2)).toBe(true);
    expect(dark(p, 2, 1 + SECTION_BAND / 2)).toBe(true);
    expect(marks(p)).toContain("+2.00");
  });

  it("a wall beyond the cut under hips rises to where the hips meet", () => {
    const doc = withRow(withCommands(shortHipsWalls, { type: "addWall", opId: "part", from: { at: { x: 0.1, y: 3 } }, to: { at: { x: 3.9, y: 3 } } }), HIPS);
    // outside the house looking +x: the line's x is 7 − y, so the partition (y 2.9..3.1) is at x 3.9..4.1
    const p = sectionPicture(doc, { id: "A", a: { x: -0.5, y: 7 }, b: { x: -0.5, y: -1 }, side: 1, depth: null }, "s0", CANVAS_STYLE, 70);
    const top = Math.max(...p.primitives.flatMap((q) => (q.kind === "polygon" ? q.points : [])).filter((pt) => Math.abs(pt.x - 4) < 0.15).map((pt) => pt.y));
    expect(top).toBeCloseTo(2, 2);
  });
});

describe("a flat drawing's section", () => {
  it("is unchanged by a stored flat shape", () => {
    const plain = sectionPicture(roomDoc(), across, "s0", CANVAS_STYLE, 70);
    const flat = sectionPicture(roofed({ height: 2.5, shape: "flat" }), across, "s0", CANVAS_STYLE, 70);
    expect(flat).toEqual(plain);
  });
});

