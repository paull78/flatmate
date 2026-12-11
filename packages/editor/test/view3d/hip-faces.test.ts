import { describe, expect, it } from "vitest";
import { ROOF_THICKNESS, emptyDocument, execute, motifDefaults, rectangleRoom, roofParts, unwrap, type Ceiling, type Command, type Document } from "@fm/domain";
import type { Point } from "@fm/protocol";
import { faces3d } from "../../src/view3d/faces";
import { view3dItems } from "../../src/view3d/items";
import { roofFaces } from "../../src/view3d/roof-faces";
import { STYLE_3D, finishShades } from "../../src/view3d/style";
import type { Face3d, Point3, WallItem } from "../../src/view3d/types";
import { normal } from "./visible";
import { withRoof } from "./kit";

// Hips in 3D (AC-04, AC-12): one slab per roof part, no side on a ridge or a hip, each part's covering laid
// down its own slope, and the walls clipped under every part's plane. `box(w, h)`'s walls' outer box is 0…w × 0…h.

const box = (w: number, h: number): Document => {
  let doc = emptyDocument();
  for (const cmd of rectangleRoom({ x: 0.1, y: 0.1 }, w - 0.2, h - 0.2)) doc = unwrap(execute(doc, cmd)).doc;
  return doc;
};
const ceilingAt = (doc: Document, p: Point): number => Math.min(...roofParts(doc).parts.map((x) => x.plane).map((q) => q.c + q.gx * p.x + q.gy * p.y));
const nz = (f: Face3d): number => { const n = normal(f.points); return n.z / (Math.hypot(n.x, n.y, n.z) || 1); };
const tops = (fs: readonly Face3d[]): Face3d[] => fs.filter((f) => f.outline !== false && nz(f) > 0.5);
const unders = (fs: readonly Face3d[]): Face3d[] => fs.filter((f) => nz(f) < -0.5);
const sides = (fs: readonly Face3d[]): Face3d[] => fs.filter((f) => Math.abs(nz(f)) < 0.5);
const mm = (v: number): number => Math.round(v * 1000) / 1000 + 0; // + 0 turns −0 into 0
/** A plan ring as a set: its distinct points to the millimetre, sorted, so neither start nor winding matters. */
const ringKey = (ps: readonly Point[]): string => [...new Set(ps.map((p) => `${mm(p.x).toFixed(3)},${mm(p.y).toFixed(3)}`))].sort().join(" ");
const bounds = (fs: readonly Face3d[]): number[] => {
  const ps = fs.flatMap((f) => f.points);
  return [Math.min(...ps.map((p) => p.x)), Math.max(...ps.map((p) => p.x)), Math.min(...ps.map((p) => p.y)), Math.max(...ps.map((p) => p.y))].map(mm);
};
const topZ = (ps: readonly Point3[]): number => Math.max(...ps.map((p) => p.z));
/** A crease's line (attic.57): drawn in a slab's shaded colour, the plain roof's or the standing seam's. */
const isCrease = (l: { color: string }): boolean => l.color === STYLE_3D.roof.shaded || l.color === finishShades(motifDefaults("standingSeam").colour).shaded;

// AC-04: a 6 × 4 box, eave 0 at 45°, ridge along x, a hip on the left; the gable end on the right keeps its overhang.
const hipLeft = (extra: Partial<Ceiling> = {}): Document =>
  withRoof(box(6, 4), { height: 0, shape: "gable", pitch: 45, falls: "-y", overhang: 0.3, ends: "hipStart", ...extra });
// AC-12: a 4 × 6 box, ridge along x (falls −y), hips at both ends: shorter along the ridge than the runs need.
const shortHips = (): Document => withRoof(box(4, 6), { height: 0, shape: "gable", pitch: 45, falls: "-y", overhang: 0.3, ends: "hips" });

/** Whether a point lies within `tol` of a segment. */
const nearSegment = (p: Point, a: Point, b: Point, tol: number): boolean => {
  const d = { x: b.x - a.x, y: b.y - a.y };
  const l2 = d.x * d.x + d.y * d.y;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * d.x + (p.y - a.y) * d.y) / l2));
  return Math.hypot(p.x - (a.x + t * d.x), p.y - (a.y + t * d.y)) <= tol;
};

describe("hips in 3D", () => {
  it("a hip on the left: two trapezoids and a triangle meeting at the hips (AC-04)", () => {
    const doc = hipLeft();
    const fs = roofFaces(doc, STYLE_3D, true);
    expect([tops(fs).length, unders(fs).length, sides(fs).length]).toEqual([3, 3, 5]);
    expect(fs).toHaveLength(11);
    expect(tops(fs).map((f) => ringKey(f.points)).sort()).toEqual(
      [
        [{ x: 0, y: 0 }, { x: 2, y: 2 }, { x: 0, y: 4 }],
        [{ x: 0, y: 0 }, { x: 6.3, y: 0 }, { x: 6.3, y: 2 }, { x: 2, y: 2 }],
        [{ x: 0, y: 4 }, { x: 2, y: 2 }, { x: 6.3, y: 2 }, { x: 6.3, y: 4 }],
      ].map(ringKey).sort(),
    );
    expect(bounds(fs)).toEqual([0, 6.3, 0, 4]);
    for (const p of fs.flatMap((f) => f.points)) {
      const under = ceilingAt(doc, p);
      expect(Math.abs(p.z - under) < 1e-6 || Math.abs(p.z - under - ROOF_THICKNESS) < 1e-6).toBe(true);
    }
    const triangle = unders(fs).find((f) => f.points.every((p) => p.x <= 2 + 1e-6));
    expect(triangle?.points).toHaveLength(3);
    for (const p of triangle?.points ?? []) expect(p.z).toBeCloseTo(p.x, 9);
    expect(topZ(fs.flatMap((f) => f.points))).toBeCloseTo(2 + ROOF_THICKNESS, 6);
  });

  it("no side face stands on a ridge or a hip", () => {
    for (const doc of [hipLeft(), shortHips()]) {
      const { creases } = roofParts(doc);
      expect(creases.length).toBeGreaterThan(0);
      const onCrease = sides(roofFaces(doc, STYLE_3D, true)).filter((f) => creases.some((c) => f.points.every((p) => nearSegment(p, c.a, c.b, 1e-6))));
      expect(onCrease).toEqual([]);
    }
    // AC-04 in plain numbers: nothing stands on the hips x = y and x + y = 4 (x ≤ 2), nor on the ridge y = 2.
    const lines: ((p: Point) => boolean)[] = [(p) => Math.abs(p.x - p.y) < 1e-6 && p.x <= 2 + 1e-6, (p) => Math.abs(p.x + p.y - 4) < 1e-6 && p.x <= 2 + 1e-6, (p) => Math.abs(p.y - 2) < 1e-6];
    for (const on of lines) expect(sides(roofFaces(hipLeft(), STYLE_3D, true)).filter((f) => f.points.every(on))).toEqual([]);
  });

  it("hips on a box too short along its ridge meet at a ridge across (AC-12)", () => {
    const fs = roofFaces(shortHips(), STYLE_3D, true);
    expect([tops(fs).length, unders(fs).length, sides(fs).length]).toEqual([4, 4, 4]);
    expect(fs).toHaveLength(12);
    expect(tops(fs).map((f) => ringKey(f.points)).sort()).toEqual(
      [
        [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 2, y: 2 }],
        [{ x: 0, y: 6 }, { x: 4, y: 6 }, { x: 2, y: 4 }],
        [{ x: 0, y: 0 }, { x: 2, y: 2 }, { x: 2, y: 4 }, { x: 0, y: 6 }],
        [{ x: 4, y: 0 }, { x: 4, y: 6 }, { x: 2, y: 4 }, { x: 2, y: 2 }],
      ].map(ringKey).sort(),
    );
    expect(bounds(fs)).toEqual([0, 4, 0, 6]);
    const ps = fs.flatMap((f) => f.points);
    const high = topZ(ps);
    expect(high).toBeCloseTo(2 + ROOF_THICKNESS, 6);
    const apex = ps.filter((p) => Math.abs(p.z - high) < 1e-6);
    for (const p of apex) {
      expect(p.x).toBeCloseTo(2, 6);
      expect(p.y).toBeGreaterThanOrEqual(2 - 1e-6);
      expect(p.y).toBeLessThanOrEqual(4 + 1e-6);
    }
    expect(Math.min(...apex.map((p) => p.y))).toBeCloseTo(2, 6);
    expect(Math.max(...apex.map((p) => p.y))).toBeCloseTo(4, 6);
  });

  it("the hipped end's slab reaches past its end as the eaves do (AC-08 in 3D, hipped)", () => {
    expect(bounds(roofFaces(hipLeft({ height: 0.1 }), STYLE_3D, true))).toEqual([-0.1, 6.3, -0.1, 4.1]);
  });

  it("each part lays its own covering pattern, a hipped end's along its own eave", () => {
    const seam = motifDefaults("standingSeam");
    const top = tops(roofFaces(hipLeft({ covering: seam }), STYLE_3D, true));
    expect(top).toHaveLength(3);
    for (const f of top) expect(f.color).toBe(seam.colour);
    const triangle = top.find((f) => f.points.every((p) => p.x <= 2 + 1e-6));
    const lines = (triangle?.lines ?? []).filter((l) => !isCrease(l));
    expect(lines.length).toBeGreaterThan(3);
    for (const l of lines) expect(Math.abs(l.a.y - l.b.y)).toBeLessThan(1e-6); // straight down the hipped end's slope
    const ys = [...new Set(lines.map((l) => Math.round(l.a.y * 1e6) / 1e6))].sort((a, b) => a - b);
    for (let i = 1; i < ys.length; i++) expect((ys[i] ?? 0) - (ys[i - 1] ?? 0)).toBeCloseTo(0.45, 6);
    for (const p of lines.flatMap((l) => [l.a, l.b])) {
      expect(p.x).toBeGreaterThanOrEqual(-1e-6);
      expect(p.x).toBeLessThanOrEqual(Math.min(p.y, 4 - p.y) + 1e-6);
    }
    const trapezoids = top.filter((f) => f !== triangle);
    const seams = trapezoids.flatMap((f) => f.lines ?? []).filter((l) => !isCrease(l)); // the creases' lines are not seams (attic.57)
    expect(seams.length).toBeGreaterThan(10);
    for (const l of seams) expect(Math.abs(l.a.x - l.b.x)).toBeLessThan(1e-6);
  });

  it("every face is wound from outside", () => {
    for (const [doc, centre] of [[hipLeft(), { x: 3, y: 2 }], [shortHips(), { x: 2, y: 3 }]] as const) {
      const fs = roofFaces(doc, STYLE_3D, true);
      for (const f of tops(fs)) expect(nz(f)).toBeGreaterThan(0);
      for (const f of unders(fs)) expect(nz(f)).toBeLessThan(0);
      for (const f of sides(fs)) {
        const n = normal(f.points);
        const c = { x: f.points.reduce((s, p) => s + p.x, 0) / f.points.length, y: f.points.reduce((s, p) => s + p.y, 0) / f.points.length };
        expect(n.x * (c.x - centre.x) + n.y * (c.y - centre.y)).toBeGreaterThan(0);
      }
    }
  });

  const walls = (doc: Document): WallItem[] => view3dItems(doc, "s0").flatMap((i) => (i.item === "wall" ? [i] : []));
  const all = (f: Face3d): Point3[] => [...f.points, ...f.holes.flat()];

  it("a hipped end's wall rises across its own thickness only", () => {
    const doc = hipLeft();
    const ws = walls(doc);
    const left = ws.filter((w) => w.outline.every((p) => p.x <= 0.2 + 1e-6));
    expect(left).toHaveLength(1);
    const leftFaces = left.flatMap((w) => faces3d(w));
    expect(leftFaces.length).toBeGreaterThan(0);
    expect(topZ(leftFaces.flatMap(all))).toBeCloseTo(0.2, 6);
    for (const p of ws.flatMap((w) => faces3d(w)).flatMap(all)) expect(p.z).toBeLessThanOrEqual(ceilingAt(doc, p) + 1e-6);
    const planes = roofParts(doc).parts.map((x) => x.plane);
    expect(planes).toHaveLength(3);
    for (const w of ws) expect(w.planes).toEqual(planes);
  });

  it("a half wall under hips keeps its own top: no roof planes, not lifted to the slope", () => {
    const run = (d: Document, cmd: Command): Document => unwrap(execute(d, cmd)).doc;
    const walled = run(run(box(6, 4), { type: "addWall", opId: "half", from: { at: { x: 3, y: 2 } }, to: { at: { x: 5, y: 2 } } }), { type: "setWallTop", wallId: "half/w0", top: 1 });
    const doc = withRoof(walled, { height: 0, shape: "gable", pitch: 45, falls: "-y", overhang: 0.3, ends: "hipStart" });
    const half = walls(doc).filter((w) => w.wall === "half/w0");
    expect(half).toHaveLength(1);
    expect(half[0]?.planes).toBeNull();
    expect(half[0]?.full).toBe(false);
    expect(topZ(half.flatMap((w) => faces3d(w)).flatMap(all))).toBeCloseTo(1, 6); // the roof is 1.90 or more over it
  });

  it("under hips, a partition along the ridge 1.50 m in is a full wall reaching 1.50 m (AC-04)", () => {
    const walled = unwrap(execute(box(6, 4), { type: "addWall", opId: "part", from: { at: { x: 0.1, y: 1.4 } }, to: { at: { x: 5.9, y: 1.4 } } })).doc;
    const doc = withRoof(walled, { height: 0, shape: "gable", pitch: 45, falls: "-y", overhang: 0.3, ends: "hips" });
    const partition = walls(doc).filter((w) => w.outline.every((p) => p.y >= 1.3 - 1e-6 && p.y <= 1.5 + 1e-6));
    expect(partition).toHaveLength(1);
    const [item] = partition;
    expect(item?.full).toBe(true);
    expect(item?.top).toBeCloseTo(1.5, 9);
    const ps = partition.flatMap((w) => faces3d(w)).flatMap(all);
    expect(topZ(ps)).toBeCloseTo(1.5, 6);
    for (const p of ps.filter((q) => Math.abs(q.z - 1.5) < 1e-6)) {
      expect(p.y).toBeCloseTo(1.5, 6);
      expect(p.x).toBeGreaterThanOrEqual(1.5 - 1e-6);
      expect(p.x).toBeLessThanOrEqual(4.5 + 1e-6);
    }
    for (const p of ps) {
      expect(p.z).toBeLessThanOrEqual(p.x + 1e-6);
      expect(p.z).toBeLessThanOrEqual(6 - p.x + 1e-6);
    }
  });
});

// The creases drawn (attic.57): every face's outline is in `edge`, nearly the roof's own grey, so a ridge or hip between two
// tops reads as nothing; each crease is drawn once as a line in the roof's shaded colour, lifted with the covering's
// pattern so it shows over the tops and their outlines.
describe("the creases drawn on the roof's top", () => {
  const creaseLines = (doc: Document) => roofFaces(doc, STYLE_3D, false).flatMap((f) => f.lines ?? []).filter((l) => l.color === STYLE_3D.roof.shaded);
  const lift = ROOF_THICKNESS + STYLE_3D.patternLift;

  it("a hip on the left draws its ridge and its two hips, each once, on the slab's top", () => {
    const doc = hipLeft();
    const lines = creaseLines(doc);
    expect(lines).toHaveLength(roofParts(doc).creases.length);
    expect(lines).toHaveLength(3);
    for (const l of lines) for (const p of [l.a, l.b]) expect(p.z).toBeCloseTo(ceilingAt(doc, p) + lift, 9);
    expect(lines.some((l) => Math.abs(l.a.y - 2) < 1e-9 && Math.abs(l.b.y - 2) < 1e-9 && Math.abs(Math.abs(l.b.x - l.a.x) - 4.3) < 1e-9)).toBe(true); // the ridge, x 2 to the gable end's outline at 6.30
  });

  it("a plain gable draws its ridge; a shed has none", () => {
    expect(creaseLines(hipLeft({ ends: "gables" }))).toHaveLength(1);
    expect(creaseLines(withRoof(box(6, 4), { height: 2.4, shape: "shed", pitch: 10, falls: "-y", overhang: 0.3 }))).toHaveLength(0);
  });

  it("the short hipped box draws its ridge across and four hips", () => {
    expect(creaseLines(shortHips())).toHaveLength(5);
  });

  it("the shaded colour differs from the roof's top and from the outlines", () => {
    expect(STYLE_3D.roof.shaded).not.toBe(STYLE_3D.roof.top);
    expect(STYLE_3D.roof.shaded).not.toBe(STYLE_3D.edge);
  });
});
