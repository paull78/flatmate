import { describe, expect, it } from "vitest";
import { ROOF_THICKNESS, dormerView, execute, motifDefaults, roofOutline, unwrap, withOutside, type Command, type Document, type DormerView } from "@fm/domain";
import type { Point } from "@fm/protocol";
import { DEFAULT_ANGLES } from "../../src/view3d/camera3d";
import { lookScene3d } from "../../src/view3d/look3d";
import { roofFaces } from "../../src/view3d/roof-faces";
import { STYLE_3D, finishShades } from "../../src/view3d/style";
import type { Face3d } from "../../src/view3d/types";
import { gable } from "../kit";
import { normal } from "./visible";

// A dormer's roof in 3D (dormers.12, AC-12): the main slab cut by its rectangle and its front's strip through the
// overhang; its own slab, ROOF_THICKNESS thick on its plane, with the roof's overhang past its front only; two cheeks,
// triangles from the main slope up to its plane, faced both ways. The kit's gable: box −0.1…6.1 × −0.1…4.1, eaves
// 2.30 at 35°, overhang 0.30; the dormer at x 3 on the −y slope, 1.60 wide, 2.70 at its front, 5°.

const run = (doc: Document, cmd: Command): Document => unwrap(execute(doc, cmd)).doc;
const attic = (base: Document = gable()): Document => run(base, { type: "addDormer", opId: "dm", falls: "-y", at: 3, w: 1.6, height: 2.7, pitch: 5 });
const view = (doc: Document): DormerView => {
  const v = dormerView(doc, "dm/m0");
  if (!v) throw new Error("no dormer");
  return v;
};
const zOn = (q: { c: number; gx: number; gy: number }, p: Point): number => q.c + q.gx * p.x + q.gy * p.y;
const nz = (f: Face3d): number => { const n = normal(f.points); return n.z / (Math.hypot(n.x, n.y, n.z) || 1); };
const nx = (f: Face3d): number => { const n = normal(f.points); return n.x / (Math.hypot(n.x, n.y, n.z) || 1); };
const tops = (fs: readonly Face3d[]): Face3d[] => fs.filter((f) => f.outline !== false && nz(f) > 0.5);

/** Whether a plan point lies inside a ring (even-odd). */
function inside(ring: readonly Point[], p: Point): boolean {
  let hit = false;
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length] ?? a;
    if (a.y > p.y !== b.y > p.y && p.x < a.x + ((p.y - a.y) / (b.y - a.y)) * (b.x - a.x)) hit = !hit;
  });
  return hit;
}
/** Whether a face covers a plan point: in its ring and out of its holes. */
const covers = (f: Face3d, p: Point): boolean => inside(f.points, p) && !f.holes.some((h) => inside(h, p));
/** The top faces lying on a plane's top (ROOF_THICKNESS above it). */
const topsOn = (fs: readonly Face3d[], q: { c: number; gx: number; gy: number }): Face3d[] =>
  tops(fs).filter((f) => f.points.every((p) => Math.abs(p.z - zOn(q, p) - ROOF_THICKNESS) < 1e-6));

describe("a dormer's roof in 3D", () => {
  it("the main slab has a hole where the dormer is, reaching the outline at the front", () => {
    const doc = attic();
    const v = view(doc);
    const main = topsOn(roofFaces(doc, STYLE_3D, false), v.part.plane);
    const minY = Math.min(...roofOutline(doc).map((p) => p.y));
    expect(main.some((f) => covers(f, { x: 1, y: 1 }))).toBe(true); // the slope beside it
    expect(main.some((f) => covers(f, { x: 3, y: 0.2 }))).toBe(false); // in its rectangle
    expect(main.some((f) => covers(f, { x: 3, y: minY + 0.05 }))).toBe(false); // in the strip through the overhang
    expect(main.some((f) => covers(f, { x: 2.1, y: minY + 0.05 }))).toBe(true); // the overhang beside the strip
    expect(main.some((f) => covers(f, { x: 3, y: (v.rect[2]?.y ?? 0) - 0.05 }))).toBe(false); // just below its back
    expect(main.some((f) => covers(f, { x: 3, y: (v.rect[2]?.y ?? 0) + 0.05 }))).toBe(true); // the slope above its back
  });

  it("the dormer's slab lies on its plane, 0.15 thick, with the overhang past its front only", () => {
    const doc = attic();
    const v = view(doc);
    const fs = roofFaces(doc, STYLE_3D, false);
    const own = topsOn(fs, v.plane);
    expect(own).toHaveLength(1);
    const ps = own[0]?.points ?? [];
    const [xs, ys] = [ps.map((p) => p.x), ps.map((p) => p.y)];
    expect([Math.min(...xs), Math.max(...xs)]).toEqual([2.2, 3.8]); // no overhang past the cheeks
    expect(Math.max(...ys)).toBeCloseTo(v.rect[2]?.y ?? 0, 9); // to its back
    expect(Math.min(...ys)).toBeCloseTo(-0.1 - 0.3, 9); // the roof's overhang past its front
    const under = fs.filter((f) => nz(f) < -0.5 && f.points.every((p) => Math.abs(p.z - zOn(v.plane, p)) < 1e-6));
    expect(under).toHaveLength(1);
  });

  it("two cheeks, each a triangle from the main slope to the dormer's plane, faced both ways", () => {
    const doc = attic();
    const v = view(doc);
    const fs = roofFaces(doc, STYLE_3D, false).filter((f) => f.points.length === 3 && Math.abs(nx(f)) > 0.99);
    for (const x of [2.2, 3.8]) {
      const here = fs.filter((f) => f.points.every((p) => Math.abs(p.x - x) < 1e-9));
      expect(here).toHaveLength(2);
      expect(here.map((f) => Math.sign(nx(f))).sort()).toEqual([-1, 1]);
      for (const f of here) {
        expect(f.points).toHaveLength(3);
        const zs = f.points.map((p) => Math.round(p.z * 1000) / 1000).sort((a, b) => a - b);
        expect(zs).toEqual([2.3, Math.round(v.backHeight * 1000) / 1000, 2.7].sort((a, b) => a - b));
      }
    }
  });

  it("the covering colours the dormer's slab top, and the cheeks take the outside walls' finish outside", () => {
    const seam = motifDefaults("standingSeam");
    const brick = { ...motifDefaults("brick"), colour: "#a0522d" };
    const base = gable();
    const ceiling = Object.values(base.ceilings)[0];
    if (!ceiling) throw new Error("no ceiling");
    const doc = attic({ ...base, ceilings: { [ceiling.id]: withOutside({ ...ceiling, covering: seam }, { finish: brick, lower: null }) } });
    const v = view(doc);
    const fs = roofFaces(doc, STYLE_3D, true);
    expect(topsOn(fs, v.plane)[0]?.color).toBe(finishShades(seam.colour).top);
    const left = fs.filter((f) => f.points.length === 3 && f.points.every((p) => Math.abs(p.x - 2.2) < 1e-9) && nx(f) < 0);
    expect(left.map((f) => f.color)).toEqual([finishShades(brick.colour).lit]);
    const bare = roofFaces(attic(), STYLE_3D, false);
    expect(topsOn(bare, v.plane)[0]?.color).toBe(STYLE_3D.roof.top); // slate without a covering
  });

  it("look draws its slab and cheeks with the roof on, and none of them with it off", () => {
    const doc = attic();
    const v = view(doc);
    const key = (f: Face3d): string => JSON.stringify([f.points, f.holes, f.color]);
    const own = roofFaces(doc, STYLE_3D, true).filter((f) => f.points.length === 3 || topsOn([f], v.plane).length === 1);
    expect(own).toHaveLength(5); // the slab's top and four cheek faces
    const scene = (roof: boolean): Set<string> => {
      const s = lookScene3d(doc, "s0", DEFAULT_ANGLES, STYLE_3D, roof);
      if ("refused" in s) throw new Error(s.refused);
      return new Set(s.faces.map(key));
    };
    const [on, off] = [scene(true), scene(false)];
    for (const f of own) expect(on.has(key(f))).toBe(true);
    for (const f of own) expect(off.has(key(f))).toBe(false);
  });

  it("a roof with no dormers draws as before", () => {
    const fs = roofFaces(gable(), STYLE_3D, false);
    expect(fs.filter((f) => f.points.length === 3)).toEqual([]);
  });
});
