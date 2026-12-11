import { describe, expect, it } from "vitest";
import { CEILING_ID, ROOF_THICKNESS, motifDefaults, roofParts, roofWindowView, type Command, type Document, type Finish } from "@fm/domain";
import { roofFaces } from "../../src/view3d/roof-faces";
import { STYLE_3D } from "../../src/view3d/style";
import type { Face3d, Point3 } from "../../src/view3d/types";
import { view3dFrame } from "../../src/view3d-state";
import { FakeShell } from "../fake-shell";
import { roomDoc, withCommands } from "../builders";
import { normal } from "./visible";
import { sideShade } from "../../src/view3d/prism";
import { roofed, gable, roofWindow } from "../kit";

// A roof window in 3D (roofwin.07, .16, .22, AC-06): with Roof on, the window cuts its slope's slab, its top and
// underside being the decks' slabFills outlines with the windows as holes, one face per piece, so no seam crosses the
// top; the covering's pattern leaves the hole; a frame 0.06 m wide lines the cut through the slab, and an opaque pane in
// the windows' glass sits just below the top. A window touching the ridge, another window or (with no overhang) the eave
// leaves the hole open. roomDoc's outer box is −0.1…6.1 × −0.1…4.1.

const shed = (covering?: Finish, overhang = 0.3): Document => roofed({ height: 2.5, shape: "shed", pitch: 30, falls: "-y", overhang, ...(covering ? { covering } : {}) });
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
  const doc = withCommands(shed(), roofWindow("sky", 2, 2));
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
    const doc = withCommands(shed(tiles), roofWindow("sky", 2, 2));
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
    const doc = withCommands(gable(), roofWindow("sky", 2, Math.round((2 - half) * 1000) / 1000, 0.78, 0.98));
    openAndSeamless(doc, ["sky/r0"], { minX: -0.4, minY: -0.4, maxX: 6.4, maxY: 2 }, (f) => f.points.every((p) => p.y < 2 + EPS), 0);
  });

  it("a slope cut round a window stands no side on the ridge", () => {
    const half = (0.98 * cos(35)) / 2;
    const touching = withCommands(gable(), roofWindow("sky", 2, Math.round((2 - half) * 1000) / 1000, 0.78, 0.98));
    for (const doc of [touching, withCommands(gable(), roofWindow("sky", 2, 1))]) {
      const faces = roofFaces(doc, STYLE_3D, true);
      const unit = (f: Face3d): number => { const n = normal(f.points); return n.z / (Math.hypot(n.x, n.y, n.z) || 1); };
      const sides = faces.filter((f) => f.owner === "roof" && f.color !== STYLE_3D.glass && f.color !== STYLE_3D.roofWindowFrame && Math.abs(unit(f)) < 0.5);
      // Cut, not the plain slab: the slope's top has the window as a hole or a notch, and the eave keeps its side.
      expect(tops(faces).filter((f) => f.points.every((p) => p.y < 2 + EPS)).some((f) => f.holes.length > 0 || f.points.length > 4)).toBe(true);
      expect(sides.some((f) => f.points.every((p) => Math.abs(p.y + 0.4) < EPS))).toBe(true);
      const { creases } = roofParts(doc);
      expect(creases).toHaveLength(1);
      const onCrease = (p: Point3): boolean => creases.some((c) => Math.abs((p.x - c.a.x) * (c.b.y - c.a.y) - (p.y - c.a.y) * (c.b.x - c.a.x)) / Math.hypot(c.b.x - c.a.x, c.b.y - c.a.y) < EPS);
      expect(sides.filter((f) => f.points.every(onCrease))).toEqual([]);
      expect(sides.filter((f) => f.points.every((p) => Math.abs(p.y - 2) < EPS))).toEqual([]);
    }
  });

  it("two windows side by side: both open, no seam", () => {
    const doc = withCommands(shed(), roofWindow("a", 2, 2), roofWindow("b", 2.78, 2));
    openAndSeamless(doc, ["a/r0", "b/r0"], { minX: -0.4, minY: -0.4, maxX: 6.4, maxY: 4.4 }, () => true, 1);
  });

  it("no overhang, flush with the eave: the notch is open, and the frame's outward face closes it", () => {
    const half = (1.18 * cos(30)) / 2;
    const doc = withCommands(shed(undefined, 0), roofWindow("sky", 2, Math.round((-0.1 + half) * 1000) / 1000));
    const faces = openAndSeamless(doc, ["sky/r0"], { minX: -0.1, minY: -0.1, maxX: 6.1, maxY: 4.1 }, () => true, 0);
    const atEave = faces.filter((f) => f.points.every((p) => Math.abs(p.y + 0.1) < 0.002) && Math.abs(normal(f.points).z) < 0.5);
    const r = rectOf(doc, "sky/r0");
    const alongWindow = atEave.filter((f) => f.points.every((p) => p.x > r.minX - EPS && p.x < r.maxX + EPS));
    expect(alongWindow).toHaveLength(1);
    expect(alongWindow[0]?.color).toBe(STYLE_3D.roofWindowFrame);
    expect(normal(alongWindow[0]?.points ?? []).y).toBeLessThan(0); // facing out, down the slope
  });
});

describe("on a hipped end (AC-14)", () => {
  // Hipped on the left at 35°, overhang 0.3: the hip lines run x = y from (−0.4, −0.4) to (2, 2) and x = 4 − y on to
  // (−0.4, 4.4), so the hipped end's top is that triangle, 5.76 m². Windows added there store falls −x.
  const hipped = (...more: Command[]): Document => withCommands(roomDoc(), { type: "setCeiling", shape: "gable", pitch: 35, falls: "-y", height: 2.3, ends: "hipStart" }, ...more);
  const TRIANGLE = 5.76;
  const MM = 1e-3;
  const inTriangle = (p: { x: number; y: number }, tol = MM): boolean => p.x >= -0.4 - tol && p.x - p.y <= tol * Math.SQRT2 && p.x + p.y - 4 <= tol * Math.SQRT2;
  /** The slab's tops by their unit normal: a small piece's Newell normal is short (it scales with the area). */
  const upTops = (faces: readonly Face3d[]) => faces.filter((f) => {
    const n = normal(f.points);
    return f.owner === "roof" && f.outline !== false && f.color !== STYLE_3D.glass && f.color !== STYLE_3D.roofWindowFrame && n.z / (Math.hypot(n.x, n.y, n.z) || 1) > 0.5;
  });
  const endTops = (faces: readonly Face3d[]) => upTops(faces).filter((f) => f.points.every((p) => inTriangle(p)));
  /** Whether a segment lies on a line through c along d (unit), on the plan. */
  const onLine = (s: Seg, c: { x: number; y: number }, d: { x: number; y: number }): boolean =>
    [s.a, s.b].every((p) => Math.abs((p.x - c.x) * d.y - (p.y - c.y) * d.x) < MM);
  const onTriangle = (s: Seg): boolean => onLine(s, { x: -0.4, y: -0.4 }, { x: Math.SQRT1_2, y: Math.SQRT1_2 }) || onLine(s, { x: -0.4, y: 4.4 }, { x: Math.SQRT1_2, y: -Math.SQRT1_2 }) || onLine(s, { x: -0.4, y: 0 }, { x: 0, y: 1 });
  const WINDOW = 1.18 * cos(35) * 0.78; // 0.754

  it("a window on the hipped end has its hole there", () => {
    const doc = hipped(roofWindow("sky", 0.6, 2.0));
    expect(doc.roofWindows["sky/r0"]?.falls).toBe("-x");
    const faces = roofFaces(doc, STYLE_3D, false);
    const top = endTops(faces);
    const holes = top.flatMap((f) => f.holes);
    expect(holes).toHaveLength(1);
    const r = rectOf(doc, "sky/r0");
    const hole = holes[0] ?? [];
    expect(hole.map((p) => p.x).sort((a, b) => a - b).map((x) => Math.round(x * 1e6) / 1e6)).toEqual([r.minX, r.minX, r.maxX, r.maxX].map((x) => Math.round(x * 1e6) / 1e6));
    expect(r.maxX - r.minX).toBeCloseTo(1.18 * cos(35), 9); // 0.967
    expect(r.maxY - r.minY).toBeCloseTo(0.78, 9);
    for (const p of hole) expect(p.z).toBeCloseTo(2.3 + Math.tan((35 * Math.PI) / 180) * (p.x + 0.1) + ROOF_THICKNESS, 9);
    expect(planArea(top)).toBeCloseTo(TRIANGLE - WINDOW, 3);
    for (const s of top.flatMap(drawn)) expect(onTriangle(s) || onSide(s, r), JSON.stringify(s)).toBe(true);
    expect(panes(faces)).toHaveLength(1);
  });

  it("touching a hip: the notch is open", () => {
    // Its corner (1.410, 1.41) lies 0.3 mm past x = y, which I28 accepts.
    const doc = hipped(roofWindow("sky", 0.927, 1.8));
    const top = endTops(roofFaces(doc, STYLE_3D, false));
    expect(top.length).toBeGreaterThan(0);
    expect(top.flatMap((f) => f.holes)).toHaveLength(0);
    expect(planArea(top)).toBeCloseTo(TRIANGLE - WINDOW, 3);
    for (const p of top.flatMap((f) => f.points)) expect(inTriangle(p), JSON.stringify(p)).toBe(true);
  });

  it("touching both hips: two pieces, both open", () => {
    // Its corners (1.610, 1.61) and (1.610, 2.39) each lie 0.3 mm past a hip.
    const doc = hipped(roofWindow("sky", 1.127, 2.0));
    const top = endTops(roofFaces(doc, STYLE_3D, false));
    expect(top).toHaveLength(2);
    expect(top.flatMap((f) => f.holes)).toHaveLength(0);
    expect(planArea(top)).toBeCloseTo(TRIANGLE - WINDOW, 3);
  });

  it("with a covering, the pattern lies on the hipped end and none falls in a window", () => {
    for (const [x, y] of [[0.6, 2.0], [0.927, 1.8], [1.127, 2.0]] as const) {
      const doc = hipped(roofWindow("sky", x, y));
      const row = doc.ceilings[CEILING_ID];
      if (!row) throw new Error("no ceiling");
      const tiled: Document = { ...doc, ceilings: { [CEILING_ID]: { ...row, covering: motifDefaults("roofTiles") } } };
      const r = rectOf(tiled, "sky/r0");
      const lines = endTops(roofFaces(tiled, STYLE_3D, true)).flatMap((f) => f.lines ?? []);
      expect(lines.length).toBeGreaterThan(0);
      const inside = (p: Point3): boolean => p.x > r.minX + MM && p.x < r.maxX - MM && p.y > r.minY + MM && p.y < r.maxY - MM;
      for (const l of lines) expect(inside({ x: (l.a.x + l.b.x) / 2, y: (l.a.y + l.b.y) / 2, z: 0 }), JSON.stringify(l)).toBe(false);
    }
  });

  it("a long slope's trapezoid with a window keeps it", () => {
    // The −y part: (−0.4, −0.4), (6.4, −0.4), (6.4, 2), (2, 2), 13.44 m²; a Small window there stores −y.
    const doc = hipped(roofWindow("sky", 3, 0.5, 0.55, 0.78));
    expect(doc.roofWindows["sky/r0"]?.falls).toBe("-y");
    const top = upTops(roofFaces(doc, STYLE_3D, false)).filter((f) => f.points.every((p) => p.y <= 2 + EPS && p.y - p.x <= MM));
    expect(top.flatMap((f) => f.holes)).toHaveLength(1);
    expect(planArea(top)).toBeCloseTo(13.44 - 0.55 * 0.78 * cos(35), 3);
  });

  it("its sides stand on the eave, lit by their outward normal, never on a hip or a window's side", () => {
    for (const [x, y] of [[0.6, 2.0], [0.927, 1.8]] as const) {
      const doc = hipped(roofWindow("sky", x, y));
      const r = rectOf(doc, "sky/r0");
      const unit = (f: Face3d): number => { const n = normal(f.points); return n.z / (Math.hypot(n.x, n.y, n.z) || 1); };
      const sides = roofFaces(doc, STYLE_3D, false).filter((f) => f.owner === "roof" && f.color !== STYLE_3D.glass && f.color !== STYLE_3D.roofWindowFrame && Math.abs(unit(f)) < 0.5 && f.points.every((p) => inTriangle(p)));
      // A side face is a segment of the plan stood up: its plan points are its edge's two ends.
      const plan = (f: Face3d): Seg => ({ a: f.points[0] ?? { x: NaN, y: NaN, z: 0 }, b: f.points[1] ?? { x: NaN, y: NaN, z: 0 } });
      const eave = sides.filter((f) => onLine(plan(f), { x: -0.4, y: 0 }, { x: 0, y: 1 }));
      expect(eave.reduce((sum, f) => sum + Math.abs(plan(f).b.y - plan(f).a.y), 0)).toBeCloseTo(4.8, 9); // −0.4 to 4.4, the whole eave
      for (const f of eave) expect(f.color).toBe(sideShade({ x: -1, y: 0 }, STYLE_3D.roof)); // facing −x, toward the light
      const onHip = (s: Seg): boolean => onLine(s, { x: -0.4, y: -0.4 }, { x: Math.SQRT1_2, y: Math.SQRT1_2 }) || onLine(s, { x: -0.4, y: 4.4 }, { x: Math.SQRT1_2, y: -Math.SQRT1_2 });
      expect(sides.filter((f) => onHip(plan(f)))).toEqual([]);
      expect(sides.filter((f) => onSide(plan(f), r))).toEqual([]);
      expect(sides).toHaveLength(eave.length);
    }
  });

  describe("at eave 0, the outline cut to the box: a notch reaching a hip as well as the eave", () => {
    // AC-04's roof at 45°: the hipped end is (−0.1, −0.1), (2, 2), (−0.1, 4.1), 4.41 m². A window flush with the eave
    // is a notch in the box's fill; clipped to the triangle, its corners on a hip would pinch the ring there, which
    // earcut fills (fixes.06): each pinch splits it instead.
    const eave0 = (...more: Command[]): Document => withCommands(roomDoc(), { type: "setCeiling", shape: "gable", pitch: 45, falls: "-y", height: 0, ends: "hipStart" }, ...more);
    const inEnd = (p: { x: number; y: number }): boolean => p.x >= -0.1 - MM && p.x - p.y <= MM * Math.SQRT2 && p.x + p.y - 4 <= MM * Math.SQRT2;
    const gap = (p: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }): number => {
      const [dx, dy] = [b.x - a.x, b.y - a.y];
      const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
      return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
    };
    /** No corner within a millimetre of another edge of its own ring, nor of another corner. */
    const unpinched = (ring: readonly Point3[]): void => ring.forEach((p, k) => ring.forEach((a, i) => {
      if (i === k) return;
      expect(Math.hypot(p.x - a.x, p.y - a.y), JSON.stringify([p, a])).toBeGreaterThan(MM);
      const j = (i + 1) % ring.length;
      if (j !== k) expect(gap(p, a, ring[j] ?? a), JSON.stringify([p, a])).toBeGreaterThan(MM);
    }));

    it.each([
      // Its corners (1.000, 1) and (1.000, 3) lie 0.1 mm past the hips: the bottom, the apex and the top.
      { name: "touching the eave and both hips: three pieces", at: { x: 0.45, y: 2.0 }, w: 2.0, l: 1.556, pieces: 3 },
      // Its corner (0.608, 0.607) lies 0.4 mm past x = y: the bottom and the rest.
      { name: "touching the eave and one hip: two pieces", at: { x: 0.254, y: 0.997 }, w: 0.78, l: 1.0, pieces: 2 },
      // Its corner (0.608, 0.608) lies 0.3 mm inside x = y: the clip leaves it there, so it is moved onto the hip.
      { name: "touching the eave and one hip from inside: two pieces", at: { x: 0.254, y: 0.998 }, w: 0.78, l: 1.0, pieces: 2 },
    ])("$name", ({ at, w, l, pieces }) => {
      const doc = eave0(roofWindow("sky", at.x, at.y, w, l));
      expect(doc.roofWindows["sky/r0"]?.falls).toBe("-x");
      const r = rectOf(doc, "sky/r0");
      expect(r.minX).toBeCloseTo(-0.1, 3);
      const top = upTops(roofFaces(doc, STYLE_3D, false)).filter((f) => f.points.every(inEnd));
      expect(top).toHaveLength(pieces);
      expect(top.flatMap((f) => f.holes)).toHaveLength(0);
      // slabFills snaps the window's side within 1 mm of the eave onto it, at x = −0.1.
      expect(planArea(top)).toBeCloseTo(4.41 - (r.maxX + 0.1) * (r.maxY - r.minY), 3);
      for (const f of top) unpinched(f.points);
      // The frame lines the window's sides and the hips are creases: the end's only sides stand on the eave, x = −0.1.
      const unit = (f: Face3d): number => { const n = normal(f.points); return n.z / (Math.hypot(n.x, n.y, n.z) || 1); };
      const sides = roofFaces(doc, STYLE_3D, false).filter((f) => f.owner === "roof" && f.color !== STYLE_3D.glass && f.color !== STYLE_3D.roofWindowFrame && Math.abs(unit(f)) < 0.5 && f.points.every(inEnd));
      expect(sides.length).toBeGreaterThan(0);
      for (const f of sides) expect(f.points.every((p) => Math.abs(p.x + 0.1) < MM), JSON.stringify(f.points)).toBe(true);
    });
  });
});

describe("when nothing is drawn", () => {
  it("with Roof off there are no window faces", () => {
    const s = FakeShell.withDocument(withCommands(shed(), roofWindow("sky", 2, 2)));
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
