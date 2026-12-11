import { describe, expect, it } from "vitest";
import { pointInPolygon, type Document, type Section } from "@fm/domain";
import type { Point } from "@fm/protocol";
import { CANVAS_STYLE } from "../../src/view/plan-style";
import type { Primitive } from "../../src/view/scene-types";
import { sectionPicture, type SectionPicture } from "../../src/view3d/section-picture";
import { roomDoc, wallBetween, withCommands } from "../builders";

// A To ceiling window in sections (AC-08; gablewin.14): a cut across it draws its top where the line crosses it, a
// window beyond draws its outline, and a cut along the wall, inside its thickness, draws it to its lowest top (the
// stated limit). The sample room under a 35° gable falling −y (eaves 2.30): the east wall, x 6 from y 0 to 4 (faces
// 5.9 and 6.1), is a gable end, its window from y 1.4 to 2.6 across the ridge at y 2, sill 0.90.

const INK = CANVAS_STYLE.section;
const TAN35 = Math.tan((35 * Math.PI) / 180);
const mm = (v: number): number => Math.round(v * 1000) / 1000;
const topAt = (y: number): number => mm(mm(2.3 + TAN35 * Math.min(y + 0.1, 4.1 - y)) - 0.1);

function gableWindow(): Document {
  const doc = withCommands(roomDoc(), { type: "setCeiling", shape: "gable", falls: "-y", height: 2.3, pitch: 35 });
  const wall = wallBetween(doc, { x: 6, y: 0 }, { x: 6, y: 4 });
  const ay = doc.joints[doc.walls[wall]?.a ?? ""]?.y ?? 0;
  return withCommands(doc, { type: "addOpening", opId: "w", wall, kind: "window", offset: ay === 0 ? 1.4 : ay - 2.6, width: 1.2, sill: 0.9, head: "ceiling" });
}
const cutting = (a: Point, b: Point, side: 1 | -1 = 1): Section => ({ id: "A", a, b, side, depth: null });
const picture = (s: Section): SectionPicture => sectionPicture(gableWindow(), s, "s0", CANVAS_STYLE, 70);
type Polygon = Extract<Primitive, { kind: "polygon" }>;
const polygons = (p: SectionPicture, color: string): Polygon[] => p.primitives.flatMap((q) => (q.kind === "polygon" && q.color === color ? [q] : []));
const filled = (p: SectionPicture, color: string, x: number, z: number): boolean =>
  polygons(p, color).some((q) => [q.points, ...q.holes].filter((r) => pointInPolygon({ x, y: z }, r)).length % 2 === 1);
/** A cut across the east wall at `y`, from inside: the wall lies at x 0.9 to 1.1 in the picture. */
const across = (y: number): Section => cutting({ x: 5, y }, { x: 7, y });

describe("a To ceiling window cut across (AC-08)", () => {
  it.each([2, 1.5, 2.45])("at y %s the pane reaches the top where the line crosses the window, wall above it", (y) => {
    const p = picture(across(y));
    expect(filled(p, INK.pane, 1, topAt(y) - 0.03)).toBe(true);
    expect(filled(p, INK.cut, 1, topAt(y) - 0.03)).toBe(false);
    expect(filled(p, INK.cut, 1, topAt(y) + 0.03)).toBe(true);
    expect(filled(p, INK.pane, 1, topAt(y) + 0.03)).toBe(false);
  });
});

describe("a To ceiling window cut along its wall (gablewin.14)", () => {
  it("draws it to its lowest top, and the wall stays one shape", () => {
    const p = picture(cutting({ x: 6, y: -0.5 }, { x: 6, y: 4.5 }));
    const x = (y: number): number => y + 0.5;
    const bare = sectionPicture(withCommands(roomDoc(), { type: "setCeiling", shape: "gable", falls: "-y", height: 2.3, pitch: 35 }), cutting({ x: 6, y: -0.5 }, { x: 6, y: 4.5 }), "s0", CANVAS_STYLE, 70);
    expect(polygons(p, INK.cut)).toHaveLength(polygons(bare, INK.cut).length); // the floor's band, the wall, the roof's band
    expect(polygons(p, INK.cut).filter((q) => q.holes.length === 1)).toHaveLength(1); // the wall, holed once
    expect(filled(p, INK.pane, x(2), topAt(1.4) - 0.03)).toBe(true);
    expect(filled(p, INK.cut, x(2), topAt(1.4) + 0.03)).toBe(true); // the stated limit: wall up from the lowest top
  });
});

describe("a To ceiling window beyond (AC-08)", () => {
  it("is drawn as its outline, its apex a corner", () => {
    const p = picture(cutting({ x: 3, y: 0 }, { x: 3, y: 4 }, -1));
    const glass = polygons(p, INK.glass);
    const apex = glass.flatMap((q) => q.points).filter((q) => Math.abs(q.y - topAt(2)) < 1e-6);
    expect(apex.length).toBeGreaterThan(0);
    expect(glass.some((q) => q.points.length === 5)).toBe(true);
  });
});
