import { describe, expect, it } from "vitest";
import { ceilingAtPoint, emptyDocument, rectangleRoom, roofPlanes, type Document } from "@fm/domain";
import { shellBounds } from "../../src/view3d/camera3d";
import { faces3d } from "../../src/view3d/faces";
import { jointCaps } from "../../src/view3d/joint-caps";
import { view3dItems } from "../../src/view3d/items";
import { openingFaces } from "../../src/view3d/opening-faces";
import { STYLE_3D } from "../../src/view3d/style";
import type { Face3d, Point3, WallItem } from "../../src/view3d/types";
import { roomDoc, withCommands } from "../builders";
import { normal } from "./visible";
import { withRoof } from "./kit";

// Sloped walls in 3D (roofs.09, .16, .17; AC-05, AC-09): a full wall's faces rise to the ceiling along it, a gable's end
// walls reach the ridge, joint caps compare tops at the joint, and the camera frames the highest ceiling. roomDoc's
// outer box is −0.1…6.1 × −0.1…4.1.

const walls = (doc: Document): WallItem[] => view3dItems(doc, "s0").flatMap((i) => (i.item === "wall" ? [i] : []));
const facesOf = (doc: Document): Face3d[] => walls(doc).flatMap((w) => faces3d(w));
const ceilingAt = (doc: Document, p: Point3): number => Math.min(...roofPlanes(doc).map((q) => q.c + q.gx * p.x + q.gy * p.y));
const all = (f: Face3d): Point3[] => [...f.points, ...f.holes.flat()];

describe("full walls under a slope", () => {
  const shed = (): Document => withRoof(roomDoc(), { height: 2.5, shape: "shed", pitch: 10, falls: "-y", overhang: 0.3 });
  const gable = (): Document => withRoof(roomDoc(), { height: 2.3, shape: "gable", pitch: 35, falls: "-y", overhang: 0.3 });

  it("no face rises above the ceiling, and some point of each wall reaches it", () => {
    for (const doc of [shed(), gable()]) {
      for (const w of walls(doc)) {
        const fs = faces3d(w);
        for (const p of fs.flatMap(all)) expect(p.z).toBeLessThanOrEqual(ceilingAt(doc, p) + 1e-6);
        expect(fs.flatMap(all).some((p) => Math.abs(p.z - ceilingAt(doc, p)) < 1e-6)).toBe(true);
      }
    }
  });

  it("the tops lie on the ceiling at each wall's ends (1 mm)", () => {
    const doc = shed();
    const tops = facesOf(doc).filter((f) => f.points.every((p) => Math.abs(p.z - ceilingAt(doc, p)) < 1e-6) && normal(f.points).z > 0.5);
    expect(tops.length).toBeGreaterThanOrEqual(4);
    for (const p of tops.flatMap((f) => f.points)) expect(Math.abs(p.z - ceilingAtPoint(doc, p))).toBeLessThan(0.001);
  });

  it("a gable's end wall reaches the ridge on the ridge line", () => {
    const doc = gable();
    const ridge = Math.max(...facesOf(doc).flatMap(all).map((p) => p.z));
    expect(ridge).toBeCloseTo(2.3 + Math.tan((35 * Math.PI) / 180) * 2.1, 3);
    const apex = facesOf(doc).flatMap(all).filter((p) => Math.abs(p.z - ridge) < 1e-6);
    for (const p of apex) expect(p.y).toBeCloseTo(2, 6);
  });

  it("every face stays wound from outside: its normal points away from the wall's middle", () => {
    for (const doc of [shed(), gable()]) {
      for (const w of walls(doc)) {
        const xs = w.outline.map((p) => p.x);
        const ys = w.outline.map((p) => p.y);
        const mid = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2, z: 1 };
        for (const f of faces3d(w)) {
          const n = normal(f.points);
          const c = f.points.reduce((s, p) => ({ x: s.x + p.x / f.points.length, y: s.y + p.y / f.points.length, z: s.z + p.z / f.points.length }), { x: 0, y: 0, z: 0 });
          expect(n.x * (c.x - mid.x) + n.y * (c.y - mid.y) + n.z * (c.z - mid.z)).toBeGreaterThan(-1e-9);
        }
      }
    }
  });

  it("a window's hole stays whole inside its side face", () => {
    const doc = withCommands(shed(), { type: "addOpening", opId: "w", wall: Object.keys(roomDoc().walls)[0] ?? "", kind: "window", offset: 2, width: 1 });
    const holed = facesOf(doc).filter((f) => f.holes.length > 0);
    expect(holed.length).toBe(2);
    for (const f of holed) expect(f.holes[0]?.length).toBe(4);
  });

  it("a flat drawing's wall faces are unchanged", () => {
    const flat = roomDoc();
    expect(facesOf(withRoof(flat, { height: 2.5, shape: "flat" }))).toEqual(facesOf(flat));
  });
});

describe("joint caps and the camera under a slope", () => {
  it("full walls meeting at a T under a slope get no cap", () => {
    const doc = withCommands(withRoof(roomDoc(), { height: 2.5, shape: "shed", pitch: 10, falls: "-y", overhang: 0.3 }), { type: "addWall", opId: "t", from: { at: { x: 3, y: 0 } }, to: { at: { x: 3, y: 4 } } });
    expect([...jointCaps(doc).values()].flat()).toEqual([]);
  });

  it("the camera frames the highest ceiling", () => {
    const doc = withRoof(roomDoc(), { height: 2.5, shape: "shed", pitch: 10, falls: "-y", overhang: 0.3 });
    expect(shellBounds(doc)?.top).toBeCloseTo(2.5 + Math.tan((10 * Math.PI) / 180) * 4.2, 2);
  });
});

// What stands in an opening under a slope: a door's open leaf leaves the wall's line, where the slope can come lower than
// its head (I12 keeps the head under the ceiling in the wall only), so it is cut under the wall's planes and capped on
// them, as the wall is. A partition at x 2.3 under a shed falling −x at 35°, its swing door's leaf opening down the slope
// (side "left", towards −x) or up it ("right").
describe("a door's open leaf under a slope", () => {
  const onPlanes = (w: WallItem, p: Point3): number => Math.min(...(w.planes ?? []).map((q) => q.c + q.gx * p.x + q.gy * p.y));
  const partition = (doc: Document, x: number): WallItem | undefined => walls(doc).find((w) => w.outline.every((p) => Math.abs(p.x - x) <= 0.1 + 1e-9));
  const doorDoc = (side: "left" | "right"): Document => withCommands(
    withRoof(roomDoc(), { height: 0.5, shape: "shed", pitch: 35, falls: "-x", overhang: 0.3 }),
    { type: "addWall", opId: "p", from: { at: { x: 2.3, y: 0 } }, to: { at: { x: 2.3, y: 4 } } },
    { type: "addOpening", opId: "d", wall: "p/w0", kind: "swing", offset: 1, width: 0.8, side },
  );

  it("a leaf opening down the slope is cut under the ceiling, its whole length kept and capped on the slope", () => {
    const w = partition(doorDoc("left"), 2.3);
    if (!w) throw new Error("no partition");
    const fs = faces3d(w);
    for (const p of fs.flatMap(all)) expect(p.z).toBeLessThanOrEqual(onPlanes(w, p) + 1e-6);
    const uncut = openingFaces("wall/p/w0", w, STYLE_3D).flatMap(all);
    expect(Math.min(...uncut.map((p) => p.z > onPlanes(w, p) ? p.x : Infinity))).toBeLessThan(2.2); // it did poke through, off the wall
    expect(Math.min(...fs.flatMap(all).map((p) => p.x))).toBeCloseTo(Math.min(...uncut.map((p) => p.x)), 9);
    const caps = fs.filter((f) => normal(f.points).z > 0 && f.points.every((p) => p.x < 2.2 - 1e-6 && Math.abs(p.z - onPlanes(w, p)) < 1e-6));
    expect(caps.length).toBeGreaterThan(0);
  });

  it("a leaf opening up the slope, under the ceiling, is drawn as it was", () => {
    const w = partition(doorDoc("right"), 2.3);
    if (!w) throw new Error("no partition");
    const fs = faces3d(w);
    for (const f of openingFaces("wall/p/w0", w, STYLE_3D)) expect(fs).toContainEqual(f);
  });

  it("the attic of AC-11: no face of a wall rises through the hipped end over its door's leaf", () => {
    let doc = emptyDocument();
    doc = withCommands(doc, ...rectangleRoom({ x: 0, y: 0 }, 10, 8.85));
    doc = withCommands(doc,
      { type: "addWall", opId: "p", from: { at: { x: 3.4, y: 0 } }, to: { at: { x: 3.4, y: 8.85 } } },
      { type: "setCeiling", shape: "gable", falls: "-y", height: 0.05, highSide: 2.8, ends: "hipStart" },
      { type: "addOpening", opId: "d", wall: "p/w0", kind: "swing", offset: 4.025, width: 0.8 },
    );
    const w = partition(doc, 3.4);
    if (!w) throw new Error("no partition");
    expect(w.planes?.length).toBe(3);
    for (const p of faces3d(w).flatMap(all)) expect(p.z).toBeLessThanOrEqual(onPlanes(w, p) + 1e-6);
  });
});
