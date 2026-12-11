import { boxOf, heightOnPlane, type Box, type DormerView, type Finish } from "@fm/domain";
import { assertNever, type Point } from "@fm/protocol";
import { sideShade } from "./prism";
import { finishShades, type Style3d } from "./style";
import type { Face3d, Point3 } from "./types";

// A dormer's cheeks in 3D (dormers.12): on each side of its rectangle a triangle from the main slope up to its plane,
// from its front to its back, where the two meet. Faced both ways: outside in the outside walls' finish (the walls'
// grey without one), inside as the ceiling's step, in the roof's underside colour.

const OWNER = "roof";

/** The main slab's hole for a dormer: its rectangle, run out past its front to the roof's outline. */
export function dormerHole(v: DormerView, outline: readonly Point[]): Box {
  const [r, o] = [boxOf(v.rect), boxOf(outline)];
  switch (v.falls) {
    case "-y": return { ...r, minY: o.minY };
    case "+y": return { ...r, maxY: o.maxY };
    case "-x": return { ...r, minX: o.minX };
    case "+x": return { ...r, maxX: o.maxX };
    default: return assertNever(v.falls);
  }
}

/**
 * A slab edge less what lies on a side of a dormer's rectangle, where its cheeks and its own slab close the cut: the
 * strip's sides through the overhang stay. Every edge and rectangle runs along x or y.
 */
export function trimmedEdge(a: Point, b: Point, rects: readonly Box[], tol: number): [Point, Point][] {
  let runs: [Point, Point][] = [[a, b]];
  for (const r of rects) {
    runs = runs.flatMap(([p, q]): [Point, Point][] => {
      const alongX = Math.abs(p.y - q.y) <= tol && (Math.abs(p.y - r.minY) <= tol || Math.abs(p.y - r.maxY) <= tol);
      const alongY = Math.abs(p.x - q.x) <= tol && (Math.abs(p.x - r.minX) <= tol || Math.abs(p.x - r.maxX) <= tol);
      if (!alongX && !alongY) return [[p, q]];
      const [lo, hi] = alongX ? [r.minX, r.maxX] : [r.minY, r.maxY];
      const t = (u: Point): number => (alongX ? u.x : u.y);
      const at = (v: number): Point => (alongX ? { x: v, y: p.y } : { x: p.x, y: v });
      const [s, e] = [t(p), t(q)];
      const [from, to] = [Math.min(s, e), Math.max(s, e)];
      const keep = [[from, Math.min(to, lo)], [Math.max(from, hi), to]].filter(([u, w]) => (w ?? 0) - (u ?? 0) > tol);
      return keep.map(([u, w]): [Point, Point] => (s <= e ? [at(u ?? 0), at(w ?? 0)] : [at(w ?? 0), at(u ?? 0)]));
    });
  }
  return runs;
}

/** Up the dormer's slope, in plan, as a unit vector. */
function unitUp(v: DormerView): Point {
  const q = v.part.plane;
  const g = Math.hypot(q.gx, q.gy) || 1;
  return { x: q.gx / g, y: q.gy / g };
}

/** The dormer's ring on the plan with the roof's overhang past its front: the dormer's slab. */
export function dormerSlabRing(v: DormerView, overhang: number): Point[] {
  const up = unitUp(v);
  const out = (p: Point): Point => ({ x: p.x - up.x * overhang, y: p.y - up.y * overhang });
  const [f0, f1, b1, b0] = v.rect;
  return f0 && f1 && b1 && b0 ? [out(f0), out(f1), b1, b0] : [];
}

const cross = (a: Point3, b: Point3, c: Point3): Point3 => {
  const [u, w] = [{ x: b.x - a.x, y: b.y - a.y, z: b.z - a.z }, { x: c.x - a.x, y: c.y - a.y, z: c.z - a.z }];
  return { x: u.y * w.z - u.z * w.y, y: u.z * w.x - u.x * w.z, z: u.x * w.y - u.y * w.x };
};

/** The two cheeks, each faced outward (away from the dormer) and inward. */
export function cheekFaces(v: DormerView, style: Style3d, outside: Finish | null): Face3d[] {
  const [f0, f1, b1, b0] = v.rect;
  if (!(f0 && f1 && b1 && b0)) return [];
  const shades = outside ? finishShades(outside.colour) : style.wall;
  const along = { x: f1.x - f0.x, y: f1.y - f0.y };
  return ([[f0, b0, -1], [f1, b1, 1]] as const).flatMap(([front, back, side]) => {
    const tri: Point3[] = [
      { x: front.x, y: front.y, z: heightOnPlane(v.part.plane, front) },
      { x: back.x, y: back.y, z: v.backHeight },
      { x: front.x, y: front.y, z: heightOnPlane(v.plane, front) },
    ];
    const n = cross(tri[0] ?? tri[1] ?? { x: 0, y: 0, z: 0 }, tri[1] ?? { x: 0, y: 0, z: 0 }, tri[2] ?? { x: 0, y: 0, z: 0 });
    const outward = { x: along.x * side, y: along.y * side }; // away from the dormer, along the eave
    const outer = n.x * outward.x + n.y * outward.y > 0 ? tri : [...tri].reverse();
    const inner = [...outer].reverse();
    const len = Math.hypot(outward.x, outward.y) || 1;
    return [
      { points: outer, holes: [], color: sideShade({ x: outward.x / len, y: outward.y / len }, shades), owner: OWNER },
      { points: inner, holes: [], color: style.roof.shaded, owner: OWNER },
    ];
  });
}
