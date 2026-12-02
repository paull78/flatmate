import { describe, expect, it } from "vitest";
import { CEILING_ID, ROOF_THICKNESS, execute, motifDefaults, roofWindowView, unwrap, type Ceiling, type Command, type Document, type Finish } from "@fm/domain";
import { roofFaces } from "../../src/view3d/roof-faces";
import { STYLE_3D } from "../../src/view3d/style";
import type { Face3d, Point3 } from "../../src/view3d/types";
import { view3dFrame } from "../../src/view3d-state";
import { FakeShell } from "../fake-shell";
import { roomDoc } from "../builders";
import { normal } from "./visible";

// A roof window in 3D (roofwin.07, .16, .22, AC-06): with Roof on, the window cuts its slope's slab, its top and
// underside being the decks' slabFills outlines with the windows as holes, one face per piece, so no seam crosses the
// top; the covering's pattern leaves the hole; a frame 0.06 m wide lines the cut through the slab, and an opaque pane in
// the windows' glass sits just below the top. A window touching the ridge, another window or (with no overhang) the eave
// leaves the hole open. roomDoc's outer box is −0.1…6.1 × −0.1…4.1.

const run = (doc: Document, ...cmds: Command[]): Document => cmds.reduce((d, c) => unwrap(execute(d, c)).doc, doc);
const roofed = (c: Omit<Ceiling, "id">): Document => ({ ...roomDoc(), ceilings: { [CEILING_ID]: { id: CEILING_ID, ...c } } });
const add = (opId: string, x: number, y: number, w = 0.78, l = 1.18): Command => ({ type: "addRoofWindow", opId, at: { x, y }, w, l });
const shed = (covering?: Finish, overhang = 0.3): Document => roofed({ height: 2.5, shape: "shed", pitch: 30, falls: "-y", overhang, ...(covering ? { covering } : {}) });
const gable = (): Document => roofed({ height: 2.3, shape: "gable", pitch: 35, falls: "-y", overhang: 0.3 });
const cos = (deg: number): number => Math.cos((deg * Math.PI) / 180);
const EPS = 1e-6;

const tops = (faces: readonly Face3d[]) => faces.filter((f) => f.owner === "roof" && f.outline !== false && f.color !== STYLE_3D.glass && f.color !== STYLE_3D.roofWindowFrame && normal(f.points).z > 0.5);
const frames = (faces: readonly Face3d[]) => faces.filter((f) => f.color === STYLE_3D.roofWindowFrame);
const panes = (faces: readonly Face3d[]) => faces.filter((f) => f.color === STYLE_3D.glass);
/** A flat ring's area on the plan. */
const area = (ring: readonly Point3[]): number => Math.abs(ring.reduce((s, p, i) => { const n = ring[(i + 1) % ring.length] ?? p; return s + p.x * n.y - n.x * p.y; }, 0)) / 2;
const planArea = (fs: readonly Face3d[]): number => fs.reduce((s, f) => s + area(f.points) - f.holes.reduce((h, r) => h + area(r), 0), 0);
type Seg = { a: Point3; b: Point3 };
const drawn = (f: Face3d): Seg[] => (f.outline !== false ? [f.points, ...f.holes].flatMap((ring) => ring.map((a, i) => ({ a, b: ring[(i + 1) % ring.length] ?? a }))) : []);
type Rect = { minX: number; minY: number; maxX: number; maxY: number };
/** Whether a segment lies on a rectangle's side, on the plan. */
/** Within a millimetre along the side: slabFills snaps a window side within 1 mm of an edge onto it. */
const SPAN = 1e-3;
const onSide = (s: Seg, r: Rect): boolean =>
  ([r.minX, r.maxX].some((x) => Math.abs(s.a.x - x) < EPS && Math.abs(s.b.x - x) < EPS) && [s.a, s.b].every((p) => p.y > r.minY - SPAN && p.y < r.maxY + SPAN))
  || ([r.minY, r.maxY].some((y) => Math.abs(s.a.y - y) < EPS && Math.abs(s.b.y - y) < EPS) && [s.a, s.b].every((p) => p.x > r.minX - SPAN && p.x < r.maxX + SPAN));
const rectOf = (doc: Document, id: string): Rect => {
  const v = roofWindowView(doc, id);
  if (!v) throw new Error(`no ${id}`);
  return v.rect;
};

describe("a roof window cuts the slab", () => {
  const doc = run(shed(), add("sky", 2, 2));
  const faces = roofFaces(doc, STYLE_3D, true);
  const r = rectOf(doc, "sky/r0");

  it("the top has a hole at the window, on the plane a slab above the ceiling", () => {
    const holes = tops(faces).flatMap((f) => f.holes);
    expect(holes).toHaveLength(1);
    const hole = holes[0] ?? [];
    expect(hole.map((p) => p.x).sort((a, b) => a - b).map((x) => Math.round(x * 1e6) / 1e6)).toEqual([r.minX, r.minX, r.maxX, r.maxX].map((x) => Math.round(x * 1e6) / 1e6));
    const plane = roofWindowView(doc, "sky/r0")?.plane;
    for (const p of hole) expect(p.z).toBeCloseTo((plane?.c ?? 0) + (plane?.gx ?? 0) * p.x + (plane?.gy ?? 0) * p.y + ROOF_THICKNESS, 9);
  });

  it("the top is one piece: no outline runs across it, only its edges and the hole's", () => {
    const top = tops(faces);
    expect(top).toHaveLength(1);
    const outer = { minX: -0.4, minY: -0.4, maxX: 6.4, maxY: 4.4 };
    for (const s of top.flatMap(drawn)) expect(onSide(s, outer) || onSide(s, r), JSON.stringify(s)).toBe(true);
  });

  it("the frame lines the cut, 0.06 m wide, through the slab's thickness", () => {
    const f = frames(faces);
    expect(f.length).toBeGreaterThan(0);
    const xs = f.flatMap((x) => x.points.map((p) => p.x));
    expect(Math.min(...xs)).toBeCloseTo(r.minX, 9);
    expect(Math.max(...xs)).toBeCloseTo(r.maxX, 9);
    const innerFaces = f.filter((x) => x.points.every((p) => Math.abs(p.x - (r.minX + 0.06)) < EPS)); // the inner face on the left
    expect(innerFaces).toHaveLength(1);
    const zs = (innerFaces[0]?.points ?? []).map((p) => p.z);
    expect(Math.max(...zs) - Math.min(...zs)).toBeGreaterThan(ROOF_THICKNESS * 0.9);
  });

  it("the pane sits below the top inside the frame, in the windows' glass", () => {
    const [pane] = panes(faces);
    expect(pane).toBeDefined();
    for (const p of pane?.points ?? []) {
      expect(p.x).toBeGreaterThan(r.minX + 0.06 - EPS);
      expect(p.x).toBeLessThan(r.maxX - 0.06 + EPS);
    }
    const plane = roofWindowView(doc, "sky/r0")?.plane;
    for (const p of pane?.points ?? []) expect(p.z).toBeLessThan((plane?.c ?? 0) + (plane?.gx ?? 0) * p.x + (plane?.gy ?? 0) * p.y + ROOF_THICKNESS - 0.005);
  });

  it("the underside has the same hole", () => {
    const under = faces.filter((f) => f.owner === "roof" && normal(f.points).z < -0.5 && f.color === STYLE_3D.roof.shaded);
    expect(under.flatMap((f) => f.holes)).toHaveLength(1);
  });

  it("no slab side stands in the hole: the frame lines it", () => {
    const sides = faces.filter((f) => f.owner === "roof" && Math.abs(normal(f.points).z) < 0.5 && f.color !== STYLE_3D.roofWindowFrame);
    for (const s of sides) expect(s.points.every((p) => p.x > r.minX - EPS && p.x < r.maxX + EPS && p.y > r.minY - EPS && p.y < r.maxY + EPS)).toBe(false);
  });
});

describe("the covering's pattern", () => {
  it("continues on both sides of the window, and none falls in it", () => {
    const tiles = motifDefaults("roofTiles");
    const doc = run(shed(tiles), add("sky", 2, 2));
    const r = rectOf(doc, "sky/r0");
    const lines = tops(roofFaces(doc, STYLE_3D, true)).flatMap((f) => f.lines ?? []);
    const across = lines.filter((l) => Math.abs(l.a.y - l.b.y) < EPS); // courses along the eave
    expect(across.some((l) => l.a.y < r.minY - 0.05)).toBe(true);
    expect(across.some((l) => l.a.y > r.maxY + 0.05)).toBe(true);
    const inside = (p: Point3): boolean => p.x > r.minX + EPS && p.x < r.maxX - EPS && p.y > r.minY + EPS && p.y < r.maxY - EPS;
    for (const l of lines) expect(inside({ x: (l.a.x + l.b.x) / 2, y: (l.a.y + l.b.y) / 2, z: 0 })).toBe(false);
  });
});

describe("windows that touch", () => {
  /**
   * The cut is open and seamless, and earcut can fill it: no hole ring touches the outer ring or another hole (fixes.06),
   * so a notch is traced into the outer ring and touching windows make one hole: `holes` hole rings in all.
   */
  const openAndSeamless = (doc: Document, ids: string[], outer: Rect, slope: (f: Face3d) => boolean, holes: number) => {
    const faces = roofFaces(doc, STYLE_3D, true);
    const top = tops(faces).filter(slope);
    expect(top.flatMap((f) => f.holes)).toHaveLength(holes);
    const rects = ids.map((id) => rectOf(doc, id));
    const windows = rects.reduce((s, r) => s + (r.maxX - r.minX) * (r.maxY - r.minY), 0);
    // Within the millimetre a window's centre is rounded to, and slabFills snaps a side within 1 mm onto an edge.
    expect(planArea(top)).toBeCloseTo((outer.maxX - outer.minX) * (outer.maxY - outer.minY) - windows, 3);
    // Touching windows make one hole: its outline runs on their sides' lines, across both.
    const union = { minX: Math.min(...rects.map((r) => r.minX)), minY: Math.min(...rects.map((r) => r.minY)), maxX: Math.max(...rects.map((r) => r.maxX)), maxY: Math.max(...rects.map((r) => r.maxY)) };
    for (const s of top.flatMap(drawn)) expect(onSide(s, outer) || onSide(s, union) || rects.some((r) => onSide(s, r)), JSON.stringify(s)).toBe(true);
    return faces;
  };

  it("touching the ridge: the hole stays open, no seam", () => {
    const half = (0.98 * cos(35)) / 2;
    const doc = run(gable(), add("sky", 2, Math.round((2 - half) * 1000) / 1000, 0.78, 0.98));
    openAndSeamless(doc, ["sky/r0"], { minX: -0.4, minY: -0.4, maxX: 6.4, maxY: 2 }, (f) => f.points.every((p) => p.y < 2 + EPS), 0);
  });

  it("two windows side by side: both open, no seam", () => {
    const doc = run(shed(), add("a", 2, 2), add("b", 2.78, 2));
    openAndSeamless(doc, ["a/r0", "b/r0"], { minX: -0.4, minY: -0.4, maxX: 6.4, maxY: 4.4 }, () => true, 1);
  });

  it("no overhang, flush with the eave: the notch is open, and the frame's outward face closes it", () => {
    const half = (1.18 * cos(30)) / 2;
    const doc = run(shed(undefined, 0), add("sky", 2, Math.round((-0.1 + half) * 1000) / 1000));
    const faces = openAndSeamless(doc, ["sky/r0"], { minX: -0.1, minY: -0.1, maxX: 6.1, maxY: 4.1 }, () => true, 0);
    const atEave = faces.filter((f) => f.points.every((p) => Math.abs(p.y + 0.1) < 0.002) && Math.abs(normal(f.points).z) < 0.5);
    const r = rectOf(doc, "sky/r0");
    const alongWindow = atEave.filter((f) => f.points.every((p) => p.x > r.minX - EPS && p.x < r.maxX + EPS));
    expect(alongWindow).toHaveLength(1);
    expect(alongWindow[0]?.color).toBe(STYLE_3D.roofWindowFrame);
    expect(normal(alongWindow[0]?.points ?? []).y).toBeLessThan(0); // facing out, down the slope
  });
});

describe("when nothing is drawn", () => {
  it("with Roof off there are no window faces", () => {
    const s = FakeShell.withDocument(run(shed(), add("sky", 2, 2)));
    s.ui({ type: "toggle3d" });
    expect(view3dFrame(s.state)?.scene.roof ?? []).toEqual([]);
    s.ui({ type: "toggleRoof3d" });
    expect(panes(view3dFrame(s.state)?.scene.roof ?? [])).toHaveLength(1);
  });

  it("a roof with no windows gives the same faces as before", () => {
    expect(roofFaces(shed(), STYLE_3D, true)).toEqual(roofFaces({ ...shed(), roofWindows: {} }, STYLE_3D, true));
    expect(tops(roofFaces(gable(), STYLE_3D, true))).toHaveLength(2);
  });
});
