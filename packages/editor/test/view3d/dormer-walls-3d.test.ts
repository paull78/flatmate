import { describe, expect, it } from "vitest";
import { dormerView, execute, motifDefaults, unwrap, withOutside, type Command, type Document, type DormerView } from "@fm/domain";
import type { Point } from "@fm/protocol";
import { DEFAULT_ANGLES } from "../../src/view3d/camera3d";
import { faces3d } from "../../src/view3d/faces";
import { lookScene3d } from "../../src/view3d/look3d";
import { view3dItems } from "../../src/view3d/items";
import type { Face3d, WallItem } from "../../src/view3d/types";
import { gable } from "../kit";
import { normal } from "./visible";

// Walls under a dormer in 3D (dormers.12, AC-12): a full wall is clipped under the ceiling with the dormer, the
// dormer's plane across its rectangle (the higher on its edge) and the main slopes elsewhere, so the eave wall rises
// across the front in one face with a step at each cheek, keeping its windows. The kit's gable: box −0.1…6.1 ×
// −0.1…4.1, eaves 2.30 at 35°; the dormer at x 3 on the −y slope, 1.60 wide (x 2.2…3.8), 2.70 at its front, 5°.

const run = (doc: Document, ...cmds: Command[]): Document => cmds.reduce((d, c) => unwrap(execute(d, c)).doc, doc);
const DORMER: Command = { type: "addDormer", opId: "dm", falls: "-y", at: 3, w: 1.6, height: 2.7, pitch: 5 };
const attic = (...more: Command[]): Document => run(gable(), DORMER, ...more);
const view = (doc: Document): DormerView => {
  const v = dormerView(doc, "dm/m0");
  if (!v) throw new Error("no dormer");
  return v;
};
const zOn = (q: { c: number; gx: number; gy: number }, p: Point): number => q.c + q.gx * p.x + q.gy * p.y;
const unit = (f: Face3d): { x: number; y: number; z: number } => { const n = normal(f.points); const l = Math.hypot(n.x, n.y, n.z) || 1; return { x: n.x / l, y: n.y / l, z: n.z / l }; };
const mm = (v: number): number => Math.round(v * 1000) / 1000 + 0;
// The roof hidden by default: the walls close themselves, steps included; with it drawn the cheeks stand at the steps.
const walls = (doc: Document, roof = false): WallItem[] => view3dItems(doc, "s0", { roof }).filter((i): i is WallItem => i.item === "wall");
/** The wall whose outline holds the plan point. */
function wallAt(doc: Document, p: Point, roof = false): WallItem {
  const w = walls(doc, roof).find((i) => {
    const xs = i.outline.map((q) => q.x);
    const ys = i.outline.map((q) => q.y);
    return p.x >= Math.min(...xs) && p.x <= Math.max(...xs) && p.y >= Math.min(...ys) && p.y <= Math.max(...ys);
  });
  if (!w) throw new Error(`no wall at ${p.x}, ${p.y}`);
  return w;
}
/** The wall's side face facing `dir`, lying on the line through `at` across that direction. */
const side = (fs: readonly Face3d[], dir: Point, at: number): Face3d | undefined =>
  fs.find((f) => { const n = unit(f); return Math.abs(n.x - dir.x) < 1e-6 && Math.abs(n.y - dir.y) < 1e-6 && f.points.every((p) => Math.abs((dir.x !== 0 ? p.x : p.y) - at) < 1e-9); });
const corners = (f: Face3d | undefined): string[] => (f?.points ?? []).map((p) => `${mm(p.x)},${mm(p.y)},${mm(p.z)}`);

describe("walls under a dormer in 3D", () => {
  it("the eave wall's outside face reaches 2.70 across the front and the eave beside it, in one face (AC-12)", () => {
    const doc = attic();
    const outside = side(faces3d(wallAt(doc, { x: 1, y: 0 })), { x: 0, y: -1 }, -0.1);
    expect(outside).toBeDefined();
    const cs = corners(outside);
    for (const c of ["2.2,-0.1,2.3", "2.2,-0.1,2.7", "3.8,-0.1,2.7", "3.8,-0.1,2.3"]) expect(cs).toContain(c);
    expect(Math.max(...(outside?.points ?? []).filter((p) => p.x < 2.2 - 1e-6 || p.x > 3.8 + 1e-6).map((p) => p.z))).toBeCloseTo(2.3, 9);
  });

  it("its inside face rises to the dormer's plane there, and the top is lifted onto it", () => {
    const doc = attic();
    const v = view(doc);
    const fs = faces3d(wallAt(doc, { x: 1, y: 0 }));
    const inside = side(fs, { x: 0, y: 1 }, 0.1);
    const top = Math.max(...(inside?.points ?? []).filter((p) => p.x > 2.2 && p.x < 3.8).map((p) => p.z));
    expect(top).toBeCloseTo(zOn(v.plane, { x: 3, y: 0.1 }), 3); // built to its range's top, to the millimetre
    const lifted = fs.filter((f) => unit(f).z > 0.5 && f.points.every((p) => Math.abs(p.z - zOn(v.plane, p)) < 1e-9));
    expect(lifted).toHaveLength(1);
    // the step at each cheek across the wall's thickness, from the eave's slope up to the dormer's plane, facing out
    for (const [x, out] of [[2.2, -1], [3.8, 1]] as const) {
      const step = fs.filter((f) => f.points.every((p) => Math.abs(p.x - x) < 1e-9) && Math.abs(unit(f).x - out) < 1e-6 && f.points.some((p) => p.z > 2.6));
      expect(step).toHaveLength(1);
    }
  });

  it("with the roof drawn the cheek stands where the step was, so no wall face lies in the cheek's plane (no two faces fighting there; sweep.18)", () => {
    const doc = attic();
    const inPlane = (fs: readonly Face3d[], x: number): Face3d[] => fs.filter((f) => f.points.every((p) => Math.abs(p.x - x) < 1e-9));
    for (const x of [2.2, 3.8]) {
      expect(inPlane(faces3d(wallAt(doc, { x: 1, y: 0 }, true)), x), `x ${x}, roof drawn`).toEqual([]);
      expect(inPlane(faces3d(wallAt(doc, { x: 1, y: 0 }, false)), x), `x ${x}, roof hidden`).toHaveLength(1);
      const scene = lookScene3d(doc, "s0", DEFAULT_ANGLES, undefined, true);
      if ("refused" in scene) throw new Error(scene.refused);
      const owners = inPlane(scene.faces, x).filter((f) => Math.min(...f.points.map((p) => p.y)) < 0.1 - 1e-9 && Math.max(...f.points.map((p) => p.y)) > -0.1 + 1e-9).map((f) => f.owner);
      expect(owners.filter((o) => o !== "roof"), `x ${x}: over the wall's thickness the roof's faces only (the cheek, the slab's edge)`).toEqual([]);
      expect(owners.length, `x ${x}: the cheek's two sides at least`).toBeGreaterThanOrEqual(2);
    }
  });

  it("a wall across the room under the dormer rises to the dormer's plane to its back, then follows the slope", () => {
    const doc = attic({ type: "addWall", opId: "in", from: { at: { x: 3, y: 0.3 } }, to: { at: { x: 3, y: 1.8 } } });
    const v = view(doc);
    const face = side(faces3d(wallAt(doc, { x: 3, y: 1.5 })), { x: 1, y: 0 }, 3.1);
    expect(face).toBeDefined();
    const ps = face?.points ?? [];
    const near = (y: number): number => Math.max(...ps.filter((p) => Math.abs(p.y - y) < 1e-6).map((p) => p.z));
    const back = v.rect[2]?.y ?? 0;
    expect(near(0.3)).toBeCloseTo(zOn(v.plane, { x: 3.1, y: 0.3 }), 9);
    expect(near(back)).toBeCloseTo(v.backHeight, 6);
    expect(near(1.8)).toBeCloseTo(zOn(v.part.plane, { x: 3.1, y: 1.8 }), 3); // before the ridge, at y 2; built to its range's top, to the millimetre
  });

  it("a window in the front above the main eave keeps its hole, at its sill and head", () => {
    const base = attic();
    const eave = Object.values(base.walls).find((w) => { const [a, b] = [base.joints[w.a], base.joints[w.b]]; return a && b && a.y === 0 && b.y === 0; });
    if (!eave) throw new Error("no eave wall");
    const from = base.joints[eave.a]?.x ?? 0;
    const offset = (base.joints[eave.b]?.x ?? 0) > from ? 2.6 - from : from - 3.4; // x 2.6…3.4
    const doc = run(base, { type: "addOpening", opId: "win", wall: eave.id, kind: "window", offset, width: 0.8, sill: 0.9, head: 2.5 });
    const outside = side(faces3d(wallAt(doc, { x: 1, y: 0 })), { x: 0, y: -1 }, -0.1);
    expect(outside?.holes).toHaveLength(1);
    const zs = (outside?.holes[0] ?? []).map((p) => mm(p.z));
    expect([Math.min(...zs), Math.max(...zs)]).toEqual([0.9, 2.5]);
  });

  it("the outside walls' pattern runs up the raised front, and not above the eave beside it", () => {
    const base = gable();
    const ceiling = Object.values(base.ceilings)[0];
    if (!ceiling) throw new Error("no ceiling");
    const doc = run({ ...base, ceilings: { [ceiling.id]: withOutside(ceiling, { finish: motifDefaults("brick"), lower: null }) } }, DORMER);
    const eave = view3dItems(doc, "s0", { finishes: true, roof: true }).find((i): i is WallItem => i.item === "wall" && i.outline.some((p) => Math.abs(p.y + 0.1) < 1e-9) && i.outline.some((p) => Math.abs(p.y - 0.1) < 1e-9));
    if (!eave) throw new Error("no eave wall");
    const ends = faces3d(eave).flatMap((f) => f.lines ?? []).flatMap((l) => [l.a, l.b]).filter((p) => p.y < -0.1 + 0.01);
    expect(Math.max(...ends.filter((p) => p.x > 2.3 && p.x < 3.7).map((p) => p.z))).toBeGreaterThan(2.6);
    expect(Math.max(...ends.filter((p) => p.x < 2.1 || p.x > 3.9).map((p) => p.z))).toBeLessThanOrEqual(2.3 + 1e-9);
  });

  it("a wall with no dormer over it is clipped as before", () => {
    const [plain, dormered] = [gable(), attic()];
    const far = (doc: Document): Face3d[] => faces3d(wallAt(doc, { x: 1, y: 4 }));
    expect(far(dormered)).toEqual(far(plain));
    const gableEnd = (doc: Document): Face3d[] => faces3d(wallAt(doc, { x: 6, y: 2 }));
    expect(gableEnd(dormered)).toEqual(gableEnd(plain));
  });

  it("two touching dormers of different heights: a wall on their shared cheek reaches the higher, whichever id comes first (dormerfix.03)", () => {
    // The 1.60 m dormer at x 3 (2.70) touches one at x 4.6 (3.00) along x 3.8; a partition runs up that line from the
    // eave wall. Where the two rectangles meet, the ceiling is the higher dormer's plane, as the domain's ceiling says.
    const dormer = (id: string, at: number, height: number): Command => ({ type: "addDormer", opId: id, falls: "-y", at, w: 1.6, height, pitch: 5 });
    const partition: Command = { type: "addWall", opId: "pw", from: { at: { x: 3.8, y: 0 } }, to: { at: { x: 3.8, y: 1.8 } } };
    const lowFirst = run(gable(), dormer("a", 3, 2.7), dormer("b", 4.6, 3), partition);
    const highFirst = run(gable(), dormer("a", 4.6, 3), dormer("b", 3, 2.7), partition);
    const key = (doc: Document, roof: boolean): string[] => walls(doc, roof).flatMap((w) => faces3d(w)).map((f) => corners(f).sort().join(" ")).sort();
    for (const roof of [false, true]) expect(key(lowFirst, roof), `roof ${roof}`).toEqual(key(highFirst, roof));
    const onCheek = walls(lowFirst).flatMap((w) => faces3d(w)).filter((f) => f.points.every((p) => Math.abs(p.x - 3.8) < 1e-9) && f.points.some((p) => p.y < 0));
    expect(onCheek.length).toBeGreaterThan(0);
    expect(Math.max(...onCheek.flatMap((f) => f.points.map((p) => p.z)))).toBeGreaterThan(3 - 1e-9);
  });
});
