import type { Plane } from "@fm/domain";
import type { Point } from "@fm/protocol";
import { clipRing, mix2 } from "./ceiling-clip";
import { underProfile } from "./raised-clip";
import type { Primitive } from "../view/scene-types";

// A section under a sloped ceiling (roofs.14): the ceiling's planes in the section's frame, x along the line and d the
// depth past it, so the cut is clipped under the ceiling at d 0, the roof's band follows it, and a wall past the cut
// shows its sloped top.
//
//        roof band ╱‾‾‾‾‾‾‾‾╲  the band from the ceiling up, over the roof's stretch of the line
//       ▓▓▓▓▓▓▓▓▓▓╱          ╲▓▓  the cut, clipped under the ceiling
//       ▓        ╱  beyond:   ▓   a wall past the cut, its top the highest of the slope over its depth
//       ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓

/** A ceiling plane in the section's frame: z = a + b·x + c·d. */
export type SectionPlane = { a: number; b: number; c: number };

export function sectionPlanes(frame: { origin: Point; dir: Point; seen: Point }, planes: readonly Plane[]): SectionPlane[] {
  const { origin: o, dir, seen } = frame;
  return planes.map((q) => ({ a: q.c + q.gx * o.x + q.gy * o.y, b: q.gx * dir.x + q.gy * dir.y, c: q.gx * seen.x + q.gy * seen.y }));
}

/**
 * A dormer in the section's frame (dormers.12): its rectangle as (x, d), its plane, and the stretches of the line its
 * slab covers, its overhang past the front included.
 */
export type SectionRaised = { ring: readonly Point[]; plane: SectionPlane; slab: readonly (readonly [number, number])[] };

/** A section plane as a plan plane over (x, d), for the raised clip. */
const asPlane = (p: SectionPlane): Plane => ({ c: p.a, gx: p.b, gy: p.c });

/** A shape in the picture (x, z) clipped under the ceiling at depth 0 with its dormers: one ring, or pieces. */
export function underRaisedLine(points: readonly Point[], ps: readonly SectionPlane[], raised: readonly SectionRaised[]): Point[][] {
  if (raised.length === 0) return [underCeilingLine(points, ps)];
  return underProfile([...points], (p) => p.x, (p) => p.y, (x) => ({ x, y: 0 }), mix2, ps.map(asPlane), raised.map((r) => ({ ring: r.ring, plane: asPlane(r.plane), cheeks: false })));
}

/** Each dormer's slab where the line crosses it, from its plane up `band`. */
export function raisedBands(raised: readonly SectionRaised[], band: number): Point[][] {
  const z = (p: SectionPlane, x: number): number => p.a + p.b * x;
  return raised.flatMap((r) => r.slab.map(([lo, hi]) => [{ x: lo, y: z(r.plane, lo) }, { x: hi, y: z(r.plane, hi) }, { x: hi, y: z(r.plane, hi) + band }, { x: lo, y: z(r.plane, lo) + band }]));
}

/** The highest of a dormer's plane over depths d0–d1 at x, where its rectangle is; null where it isn't. */
function raisedTop(r: SectionRaised, x: number, d0: number, d1: number): number | null {
  const ds = r.ring.flatMap((a, i) => {
    const b = r.ring[(i + 1) % r.ring.length] ?? a;
    if ((a.x - x) * (b.x - x) > 0 || Math.abs(b.x - a.x) < 1e-12) return Math.abs(a.x - x) < 1e-9 ? [a.y] : [];
    return [a.y + ((x - a.x) / (b.x - a.x)) * (b.y - a.y)];
  });
  if (ds.length === 0) return null;
  const [lo, hi] = [Math.max(d0, Math.min(...ds)), Math.min(d1, Math.max(...ds))];
  return hi < lo - 1e-9 ? null : Math.max(r.plane.a + r.plane.b * x + r.plane.c * lo, r.plane.a + r.plane.b * x + r.plane.c * hi);
}

/** The ceiling at x and depth d. */
export const ceilingAt = (ps: readonly SectionPlane[], x: number, d = 0): number => Math.min(...ps.map((p) => p.a + p.b * x + p.c * d));

/** A shape in the picture (x, z) clipped under the ceiling at depth 0. */
export function underCeilingLine(points: readonly Point[], ps: readonly SectionPlane[]): Point[] {
  return ps.reduce<Point[]>((r, p) => clipRing(r, (pt) => pt.y - (p.a + p.b * pt.x), mix2), [...points]);
}

/**
 * The roof's band over the stretches of the line it covers: from the ceiling up `band`, broken at `breaks`, the x of
 * each crease the line crosses (a ridge or a hip, attic.20), between which the ceiling is straight.
 */
export function roofBands(ps: readonly SectionPlane[], stretches: readonly (readonly [number, number])[], breaks: readonly number[], band: number): Point[][] {
  return stretches.map(([lo, hi]) => {
    const xs = [lo, ...breaks.filter((x) => x > lo && x < hi), hi];
    return [...xs.map((x) => ({ x, y: ceilingAt(ps, x) })), ...[...xs].reverse().map((x) => ({ x, y: ceilingAt(ps, x) + band }))];
  });
}

/**
 * A full wall past the cut over x `lo`–`hi`, its depths `d0`–`d1`: from `bottom` up to the highest of the ceiling over
 * that depth at each x, sampled finely enough for a straight wall's top. The ceiling is the lowest of the planes, so its
 * highest over a depth is at an end or where two planes meet (a ridge or a hip crossing the wall).
 */
export function slopedWall(ps: readonly SectionPlane[], lo: number, hi: number, bottom: number, d0: number, d1: number, raised: readonly SectionRaised[] = []): Point[] {
  const topAt = (x: number): number => {
    const ds = [d0, d1];
    ps.forEach((p, i) => ps.slice(i + 1).forEach((q) => {
      if (Math.abs(p.c - q.c) <= 1e-12) return;
      const d = (q.a - p.a + (q.b - p.b) * x) / (p.c - q.c); // where the two planes meet at this x
      if (d > d0 && d < d1) ds.push(d);
    }));
    const main = Math.max(...ds.map((d) => ceilingAt(ps, x, d)));
    return Math.max(main, ...over.map((r) => raisedTop(r, x, d0, d1) ?? main)); // a dormer over it raises it (dormers.12)
  };
  const n = 24;
  // A dormer's sides, either side, so its step stands upright.
  const over = raised.filter((r) => Math.min(...r.ring.map((p) => p.y)) <= d1 && Math.max(...r.ring.map((p) => p.y)) >= d0);
  const steps = over.flatMap((r) => r.ring.flatMap((p) => [p.x - 1e-6, p.x + 1e-6])).filter((x) => x > lo && x < hi);
  const xs = [...Array.from({ length: n + 1 }, (_, i) => hi - ((hi - lo) * i) / n), ...steps].sort((a, b) => b - a);
  const tops = xs.map((x) => ({ x, y: topAt(x) }));
  return [{ x: lo, y: bottom }, { x: hi, y: bottom }, ...tops];
}

/** A roof window's frame on the line: its plan width, as the plan's inner line and the 3D frame (roofwin.07, .13). */
const FRAME = 0.06;

/**
 * A roof window the line crosses over `lo`–`hi` (roofwin.08): the frame's two ends, FRAME wide, as the band's ink, and a
 * pane line along the slab's middle between them. The window lies within one slope, so the line is straight.
 */
export function roofWindowCut(ps: readonly SectionPlane[], [lo, hi]: readonly [number, number], band: number, ink: string, paneInk: string, paneWidth: number): Primitive[] {
  const end = (a: number, b: number): Primitive => ({
    kind: "polygon", holes: [], color: ink,
    points: [{ x: a, y: ceilingAt(ps, a) }, { x: b, y: ceilingAt(ps, b) }, { x: b, y: ceilingAt(ps, b) + band }, { x: a, y: ceilingAt(ps, a) + band }],
  });
  const [a, b] = [lo + FRAME, hi - FRAME];
  if (b <= a) return [end(lo, hi)];
  return [end(lo, a), end(b, hi), { kind: "segment", a: { x: a, y: ceilingAt(ps, a) + band / 2 }, b: { x: b, y: ceilingAt(ps, b) + band / 2 }, width: { px: paneWidth }, color: paneInk, cap: "butt" }];
}
