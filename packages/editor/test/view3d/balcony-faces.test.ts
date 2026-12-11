import { describe, expect, it } from "vitest";
import { ROOF_THICKNESS, roofWindowView, type Ceiling, type Document, type Falls, type RoofWindowView } from "@fm/domain";
import { roofFaces } from "../../src/view3d/roof-faces";
import { STYLE_3D } from "../../src/view3d/style";
import type { Face3d, Point3 } from "../../src/view3d/types";
import { lookScene3d } from "../../src/view3d/look3d";
import { DEFAULT_ANGLES } from "../../src/view3d/camera3d";
import { withCommands } from "../builders";
import { roofed } from "../kit";

// A balcony roof window in 3D (balconywin.07, AC-09): drawn open at any pitch. The lower sash (0.45 × l) stands upright
// on the low edge; the top sash (0.55 × l) lies level from the high edge; a railing fills each side's triangle between
// the upright sash and the slope, its third corner where the sashes meet. The slab's opening and frame stay; the pane
// in the slab goes. The parts are found by geometry among what a balcony window adds to a plain one of the same size.

const SASH = 0.06; // the sashes' and railings' thickness: the frame's width
const EPS = 1e-6;
type Roof = Omit<Ceiling, "id">;
const shedAt = (pitch: number): Roof => ({ height: 2.5, shape: "shed", pitch, falls: "-y", overhang: 0.3 });
const withWindow = (roof: Roof, at: { x: number; y: number }, l: number, balcony: boolean): Document =>
  withCommands(roofed(roof), { type: "addRoofWindow", opId: "sky", at, w: 0.94, l, ...(balcony ? { windowType: "balcony" as const } : {}) });
const viewOf = (doc: Document): RoofWindowView => {
  const v = roofWindowView(doc, "sky/r0");
  if (!v) throw new Error("no window");
  return v;
};
const key = (f: Face3d): string => JSON.stringify([f.points, f.holes, f.color]);
/** The faces a balcony window has that a plain one of the same size does not, and the ones it drops. */
function added(roof: Roof, at: { x: number; y: number }, l: number) {
  const plain = roofFaces(withWindow(roof, at, l, false), STYLE_3D, true);
  const doc = withWindow(roof, at, l, true);
  const balcony = roofFaces(doc, STYLE_3D, true);
  const before = new Set(plain.map(key));
  const after = new Set(balcony.map(key));
  return { doc, more: balcony.filter((f) => !before.has(key(f))), gone: plain.filter((f) => !after.has(key(f))) };
}
/** A window's frame of reference: distance uphill from the low edge on the plan, across from its first side, and the slab's top at both edges. */
function frameOf(v: RoofWindowView, slope: Falls) {
  const r = v.rect;
  const [up, across, run] = ((): [(p: Point3) => number, (p: Point3) => number, number] => {
    switch (slope) {
      case "-y": return [(p) => p.y - r.minY, (p) => p.x - r.minX, r.maxY - r.minY];
      case "+y": return [(p) => r.maxY - p.y, (p) => p.x - r.minX, r.maxY - r.minY];
      case "-x": return [(p) => p.x - r.minX, (p) => p.y - r.minY, r.maxX - r.minX];
      case "+x": return [(p) => r.maxX - p.x, (p) => p.y - r.minY, r.maxX - r.minX];
    }
  })();
  const zAt = (x: number, y: number): number => v.plane.c + v.plane.gx * x + v.plane.gy * y + ROOF_THICKNESS;
  const low = slope === "-y" ? zAt(v.at.x, r.minY) : slope === "+y" ? zAt(v.at.x, r.maxY) : slope === "-x" ? zAt(r.minX, v.at.y) : zAt(r.maxX, v.at.y);
  const high = slope === "-y" ? zAt(v.at.x, r.maxY) : slope === "+y" ? zAt(v.at.x, r.minY) : slope === "-x" ? zAt(r.maxX, v.at.y) : zAt(r.minX, v.at.y);
  return { up, across, run, low, high, width: v.w };
}
const vertices = (fs: readonly Face3d[]): Point3[] => fs.flatMap((f) => [...f.points, ...f.holes.flat()]);

function parts(roof: Roof, at: { x: number; y: number }, l: number, slope: Falls) {
  const { doc, more, gone } = added(roof, at, l);
  const fr = frameOf(viewOf(doc), slope);
  const all = (f: Face3d, test: (p: Point3) => boolean) => [...f.points, ...f.holes.flat()].every(test);
  const lower = more.filter((f) => all(f, (p) => Math.abs(fr.up(p)) <= SASH / 2 + EPS && p.z >= fr.low - EPS && fr.across(p) > -EPS && fr.across(p) < fr.width + EPS));
  const top = more.filter((f) => all(f, (p) => Math.abs(p.z - fr.high) <= SASH / 2 + EPS));
  const side = (s: number) => more.filter((f) => !lower.includes(f) && !top.includes(f) && all(f, (p) => Math.abs(fr.across(p) - s) <= SASH / 2 + EPS));
  return { doc, more, gone, fr, lower, top, railings: [side(0), side(fr.width)] };
}

describe.each([15, 40, 60])("a balcony window open at %i°", (pitch) => {
  const l = 2.52;
  const { more, gone, fr, lower, top, railings } = parts(shedAt(pitch), { x: 2, y: 2 }, l, "-y");

  it("drops the pane in the slab and keeps its frame", () => {
    expect(gone.map((f) => f.color)).toEqual([STYLE_3D.glass]);
    expect(more.length).toBe(lower.length + top.length + railings.flat().length);
  });

  it("the lower sash is vertical, its foot on the low edge, 0.45 × l high", () => {
    expect(lower.length).toBeGreaterThan(0);
    const zs = vertices(lower).map((p) => p.z);
    expect(Math.min(...zs)).toBeCloseTo(fr.low, 9);
    expect(Math.max(...zs)).toBeCloseTo(fr.low + 0.45 * l, 9);
    const across = vertices(lower).map(fr.across);
    expect([Math.min(...across), Math.max(...across)].map((a) => Math.round(a * 1e6) / 1e6)).toEqual([0, 0.94]);
  });

  it("the top sash is level, hinged on the high edge, 0.55 × l long", () => {
    expect(top.length).toBeGreaterThan(0);
    const ups = vertices(top).map(fr.up);
    expect(Math.max(...ups)).toBeCloseTo(fr.run, 9);
    expect(fr.run - Math.min(...ups)).toBeCloseTo(0.55 * l, 9);
    const zs = vertices(top).map((p) => p.z);
    expect(Math.max(...zs) - Math.min(...zs)).toBeCloseTo(SASH, 9);
  });

  it("each railing fills the triangle between the upright sash and the slope", () => {
    const corners = [[0, fr.low], [0, fr.low + 0.45 * l], [0.45 * fr.run, fr.low + 0.45 * (fr.high - fr.low)]];
    for (const railing of railings) {
      expect(railing.length).toBeGreaterThan(0);
      const pts = vertices(railing).map((p) => [fr.up(p), p.z]);
      for (const [u, z] of corners) expect(pts.some(([pu, pz]) => Math.abs((pu ?? 0) - (u ?? 0)) < EPS && Math.abs((pz ?? 0) - (z ?? 0)) < EPS)).toBe(true);
    }
  });
});

describe("a balcony window elsewhere", () => {
  it("on a hipped end the pose follows that end's fall (−x)", () => {
    const roof: Roof = { height: 2.3, shape: "gable", pitch: 35, falls: "-y", overhang: 0, ends: "hips" };
    const { doc, fr, lower, top, railings } = parts(roof, { x: 0.4, y: 2 }, 1.2, "-x");
    expect(viewOf(doc).slope).toBe("-x");
    expect(Math.max(...vertices(lower).map((p) => p.z))).toBeCloseTo(fr.low + 0.45 * 1.2, 9);
    expect(fr.run - Math.min(...vertices(top).map(fr.up))).toBeCloseTo(0.55 * 1.2, 9);
    expect(railings.every((r) => r.length > 0)).toBe(true);
  });

  it("a plain window's faces are unchanged by the balcony code: frame and pane only", () => {
    const doc = withWindow(shedAt(30), { x: 2, y: 2 }, 1.18, false);
    const faces = roofFaces(doc, STYLE_3D, true).filter((f) => f.color === STYLE_3D.roofWindowFrame || f.color === STYLE_3D.glass);
    expect(faces.filter((f) => f.color === STYLE_3D.glass)).toHaveLength(1);
    expect(faces.filter((f) => f.color === STYLE_3D.roofWindowFrame)).toHaveLength(10); // top, underside, four outer and four inner sides
  });

  it("look draws it open, from the same faces", () => {
    const doc = withWindow(shedAt(30), { x: 2, y: 2 }, 2.52, true);
    const scene = lookScene3d(doc, "s0", DEFAULT_ANGLES, STYLE_3D, true);
    if ("refused" in scene) throw new Error(scene.refused);
    const { lower } = parts(shedAt(30), { x: 2, y: 2 }, 2.52, "-y");
    const inLook = new Set(scene.faces.map(key));
    expect(lower.length).toBeGreaterThan(0);
    for (const f of lower) expect(inLook.has(key(f))).toBe(true);
  });
});
