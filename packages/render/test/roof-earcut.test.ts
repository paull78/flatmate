import { describe, expect, it } from "vitest";
import { lookScene3d, newell, STYLE_3D, type Face3d } from "@fm/editor";
import { roomDoc, withCommands } from "@fm/editor/testing";
import type { Point } from "@fm/protocol";
import { LAYOUT3D, triangles3d } from "../src/index";

// A roof window on a hipped end stays open after triangulation (attic.21, AC-14): the hipped end's slab is a triangle
// cut round its window, a hole inside it, a notch where the window touches a hip, two pieces where it touches both.
// earcut fills a hole ring that nearly touches its outer ring (fixes.06), so the triangles' plan area must be the
// triangle's less the window's. The editor doesn't depend on @fm/render, so this lives here, as slab-earcut.test.ts does.

type Command = Parameters<typeof withCommands>[1];

/** Hipped on the left at 35°, overhang 0.3: the hipped end's top is (−0.4, −0.4), (2, 2), (−0.4, 4.4), 5.76 m². */
const hipped = (at: Point): ReturnType<typeof roomDoc> => withCommands(
  roomDoc(),
  { type: "setCeiling", shape: "gable", pitch: 35, falls: "-y", height: 2.3, ends: "hipStart" } satisfies Command,
  { type: "addRoofWindow", opId: "sky", at, w: 0.78, l: 1.18 },
);
const AREA = 5.76 - 1.18 * Math.cos((35 * Math.PI) / 180) * 0.78; // 5.006

const MM = 1e-3;
const inTriangle = (p: Point): boolean => p.x >= -0.4 - MM && p.x - p.y <= MM * Math.SQRT2 && p.x + p.y - 4 <= MM * Math.SQRT2;
const shoelace = (ring: readonly Point[]): number =>
  ring.reduce((sum, p, i) => {
    const q = ring[(i + 1) % ring.length] ?? p;
    return sum + (p.x * q.y - q.x * p.y) / 2;
  }, 0);

/** The plan area of the triangles earcut makes of these faces, overlaps counted twice. */
function triangulatedArea(faces: readonly Face3d[]): number {
  const { fill } = triangles3d(faces, "#000000");
  const stride = LAYOUT3D.face3d.strideFloats;
  let area = 0;
  for (let t = 0; t + 3 * stride <= fill.length; t += 3 * stride) {
    const at = (k: number): Point => ({ x: fill[t + k * stride] ?? NaN, y: fill[t + k * stride + 1] ?? NaN });
    area += Math.abs(shoelace([at(0), at(1), at(2)]));
  }
  return area;
}

const CASES = [
  { name: "inside the hipped end", at: { x: 0.6, y: 2.0 } },
  { name: "touching a hip", at: { x: 0.927, y: 1.8 } },
  { name: "touching both hips", at: { x: 1.127, y: 2.0 } },
];

describe("a window on a hipped end stays open after triangulation", () => {
  it.each(CASES)("$name", ({ at }) => {
    const s = lookScene3d(hipped(at), "s0", { yaw: 225, tilt: 35 }, STYLE_3D, true);
    if ("refused" in s) throw new Error(s.refused);
    const up = (f: Face3d): number => { const n = newell(f.points); return n.z / (Math.hypot(n.x, n.y, n.z) || 1); }; // Newell's normal scales with the area
    const tops = s.faces.filter((f) => f.owner === "roof" && f.color === STYLE_3D.roof.top && up(f) > 0.5 && f.points.every(inTriangle));
    expect(tops.length).toBeGreaterThan(0);
    expect(Math.abs(triangulatedArea(tops) - AREA)).toBeLessThan(0.01);
  });
});

describe("at eave 0, a window touching the eave and both hips stays open after triangulation", () => {
  // AC-04's roof at 45°, the outline cut to the box: the hipped end is (−0.1, −0.1), (2, 2), (−0.1, 4.1), 4.41 m². The
  // window is a notch at the eave whose corners reach both hips; a ring pinched there, earcut would fill the window.
  it("its triangles cover the end less the window", () => {
    const doc = withCommands(
      roomDoc(),
      { type: "setCeiling", shape: "gable", pitch: 45, falls: "-y", height: 0, ends: "hipStart" } satisfies Command,
      { type: "addRoofWindow", opId: "sky", at: { x: 0.45, y: 2.0 }, w: 2.0, l: 1.556 },
    );
    const s = lookScene3d(doc, "s0", { yaw: 225, tilt: 35 }, STYLE_3D, true);
    if ("refused" in s) throw new Error(s.refused);
    const up = (f: Face3d): number => { const n = newell(f.points); return n.z / (Math.hypot(n.x, n.y, n.z) || 1); };
    const inEnd = (p: Point): boolean => p.x >= -0.1 - MM && p.x - p.y <= MM * Math.SQRT2 && p.x + p.y - 4 <= MM * Math.SQRT2;
    const tops = s.faces.filter((f) => f.owner === "roof" && f.color === STYLE_3D.roof.top && up(f) > 0.5 && f.points.every(inEnd));
    const across = 1.556 * Math.cos(Math.PI / 4); // 1.100 along x, 2.0 along y
    expect(Math.abs(triangulatedArea(tops) - (4.41 - across * 2.0))).toBeLessThan(0.01);
  });
});
