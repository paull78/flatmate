import { describe, expect, it } from "vitest";
import type { Face3d, Point3 } from "@fm/editor";
import { GLASS_OPACITY, LAYOUT3D, SUN, triangles3d } from "../src/index";

// The sun and the vertex flags (shadows.01, .03, .07): a face toward the sun carries sunlit 1, one turned away 0; glass
// goes to its own buffer at GLASS_OPACITY and is never sunlit; edges carry alpha 1 and sunlit 0.

const F = LAYOUT3D.face3d.strideFloats;
const at = (name: string): number => LAYOUT3D.face3d.attributes.find((a) => a.name === name)?.offset ?? -1;
const p = (x: number, y: number, z: number): Point3 => ({ x, y, z });
const face = (points: Point3[], extra: Partial<Face3d> = {}): Face3d => ({ points, holes: [], color: "#808080", owner: "f", ...extra });

/** A unit box's top and four sides, wound from outside. */
const box: Face3d[] = [
  face([p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1)]), // top, +z
  face([p(0, 1, 0), p(0, 0, 0), p(0, 0, 1), p(0, 1, 1)], { owner: "west" }), // −x
  face([p(1, 1, 0), p(0, 1, 0), p(0, 1, 1), p(1, 1, 1)], { owner: "north" }), // +y
  face([p(0, 0, 0), p(1, 0, 0), p(1, 0, 1), p(0, 0, 1)], { owner: "south" }), // −y
  face([p(1, 0, 0), p(1, 1, 0), p(1, 1, 1), p(1, 0, 1)], { owner: "east" }), // +x
];

/** Each vertex's value of attribute `name` in `data`. */
const values = (data: Float32Array, name: string): number[] => {
  const out: number[] = [];
  for (let i = at(name); i < data.length; i += F) out.push(data[i] ?? NaN);
  return out;
};

describe("the sun and the vertex flags", () => {
  it("the sun comes from the north-west, 55° up", () => {
    expect(Math.hypot(SUN.x, SUN.y, SUN.z)).toBeCloseTo(1, 9);
    expect(SUN.x).toBeLessThan(0);
    expect(SUN.y).toBeGreaterThan(0);
    expect(SUN.x).toBeCloseTo(-SUN.y, 9);
    expect((Math.asin(SUN.z) * 180) / Math.PI).toBeCloseTo(55, 9);
  });

  it("sunlit marks the top and the north and west sides, not the south and east; edges are never sunlit", () => {
    const sunlit = (f: Face3d): number[] => values(triangles3d([f], "#000000").fill, "a_sunlit");
    const [top, west, north, south, east] = box.map(sunlit);
    for (const s of [top, west, north]) expect(new Set(s)).toEqual(new Set([1]));
    for (const s of [south, east]) expect(new Set(s)).toEqual(new Set([0]));
    const { edges } = triangles3d(box, "#000000");
    expect(new Set(values(edges, "a_sunlit"))).toEqual(new Set([0]));
    expect(new Set(values(edges, "a_alpha"))).toEqual(new Set([1]));
  });

  it("glass goes to the glass buffer at GLASS_OPACITY, never sunlit; opaque faces to fill at alpha 1", () => {
    const pane = face([p(0, 0, 0), p(1, 0, 0), p(1, 0, 1), p(0, 0, 1)].reverse(), { glass: true }); // faces +y, toward the sun
    const { fill, glass } = triangles3d([box[0] as Face3d, pane], "#000000");
    expect(fill.length / F).toBe(6);
    expect(glass.length / F).toBe(6);
    expect(new Set(values(glass, "a_alpha"))).toEqual(new Set([Math.fround(GLASS_OPACITY)]));
    expect(new Set(values(glass, "a_sunlit"))).toEqual(new Set([0]));
    expect(new Set(values(fill, "a_alpha"))).toEqual(new Set([1]));
  });
});
