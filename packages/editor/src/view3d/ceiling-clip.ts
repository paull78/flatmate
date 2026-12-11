import { heightOnPlane, type Plane } from "@fm/domain";
import type { Point } from "@fm/protocol";
import type { Face3d, Point3 } from "./types";

// Full walls under a sloped ceiling (roofs.09, .16): a wall is built up to its highest point as before, then each face
// is clipped under the ceiling's planes (the lowest of the roof's planes, up to four with hips: a convex region, so one
// clip per plane), and every face that was its top is lifted onto the slope, split where a ridge or a hip crosses it.
//
//   built to the top          clipped                lifted top
//   ┌──────────────┐       ╱‾‾‾‾‾‾‾‾‾‾‾‾‾╲          ╱‾‾‾‾‾‾╲  one piece per plane
//   │              │      ╱                ╲
//   │    ┌──┐      │  →  │     ┌──┐        │       openings stay whole: I12 keeps
//   │    └──┘      │     │     └──┘        │       every head under the ceiling

const EPS = 1e-9;
/** How far a point lies above a plane: positive above it. */
const above = (q: Plane, p: Point3): number => p.z - heightOnPlane(q, p);

/** A ring clipped to the side of one plane where `d` is at most 0 (Sutherland–Hodgman against one half-space). */
export function clipRing<T extends Point>(ring: readonly T[], d: (p: T) => number, mix: (a: T, b: T, t: number) => T): T[] {
  const out: T[] = [];
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length] ?? a;
    const [da, db] = [d(a), d(b)];
    if (da <= EPS) out.push(a);
    if ((da <= EPS) !== (db <= EPS)) out.push(mix(a, b, da / (da - db)));
  });
  return out;
}

export const mix3 = (a: Point3, b: Point3, t: number): Point3 => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t });
export const mix2 = (a: Point, b: Point, t: number): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

/** A ring's normal (Newell), twice its area long: outward for a face wound from outside. */
export function newell(ring: readonly Point3[]): Point3 {
  let nx = 0;
  let ny = 0;
  let nz = 0;
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length] ?? a;
    nx += (a.y - b.y) * (a.z + b.z);
    ny += (a.z - b.z) * (a.x + b.x);
    nz += (a.x - b.x) * (a.y + b.y);
  });
  return { x: nx, y: ny, z: nz };
}

/** Twice a ring's area, projected on its own plane: small means the clip left a sliver or nothing. */
export function size(ring: readonly Point3[]): number {
  const n = newell(ring);
  return Math.hypot(n.x, n.y, n.z);
}

export const under = (planes: readonly Plane[], ring: readonly Point3[]): Point3[] =>
  planes.reduce<Point3[]>((r, q) => clipRing(r, (p) => above(q, p), mix3), [...ring]);

/** A face flat at `top` (a wall's or a cap's top) lifted onto the ceiling: one face per plane it lies under. */
export function lifted(face: Face3d, planes: readonly Plane[]): Face3d[] {
  return planes.flatMap((q, i): Face3d[] => {
    // The part of the face's outline where this plane is the lowest: under every other plane's height there.
    const others = planes.filter((_, k) => k !== i);
    const part = others.reduce<Point[]>((r, o) => clipRing(r, (p) => heightOnPlane(q, p) - heightOnPlane(o, p), mix2), face.points.map((p) => ({ x: p.x, y: p.y })));
    const points = part.map((p) => ({ x: p.x, y: p.y, z: heightOnPlane(q, p) }));
    return points.length >= 3 && size(points) > 1e-9 ? [{ ...face, points, holes: [] }] : [];
  });
}

/**
 * A full wall's faces, built up to `top`, cut under the ceiling's planes: a face flat at `top` is lifted onto them, any
 * other is clipped, and a face wholly above them is gone. Holes (openings) are kept as they are when the face keeps
 * them all, since a head is always under the ceiling.
 */
export function underCeiling(faces: readonly Face3d[], planes: readonly Plane[], top: number): Face3d[] {
  return faces.flatMap((f): Face3d[] => {
    if (f.points.every((p) => Math.abs(p.z - top) < 1e-7)) return lifted(f, planes);
    const points = under(planes, f.points);
    if (points.length < 3 || size(points) < 1e-9) return [];
    return [{ ...f, points, holes: f.holes.filter((h) => h.every((p) => planes.every((q) => above(q, p) <= EPS))) }];
  });
}

/**
 * What stands in a full wall's openings, cut under the ceiling's planes: a door's open leaf (or a sliding one's parked
 * leaf, a curtain's rod) leaves the wall's line, where a slope can come lower than its head, which I12 keeps under the
 * ceiling in the wall only. A face under every plane is kept as it is; a flat face facing up (a solid's top) is lifted
 * onto the planes where they come lower than it, so the cut solid is capped on the slope; any other is clipped, and a
 * face wholly above them is gone.
 *
 *   an open leaf, seen along the wall      cut and capped
 *   free end        wall                   free end      wall
 *   ┌──────────╱─┐                                  ╱─┐
 *   │       ╱    │                               ╱    │
 *   │    ╱       │  slope          →          ╱       │
 *  ╱│            │                           │        │
 *   └────────────┘                           └────────┘
 */
export function cutUnder(faces: readonly Face3d[], planes: readonly Plane[]): Face3d[] {
  return faces.flatMap((f): Face3d[] => {
    if ([...f.points, ...f.holes.flat()].every((p) => planes.every((q) => above(q, p) <= EPS))) return [f];
    const z = f.points[0]?.z ?? 0;
    if (f.holes.length === 0 && newell(f.points).z > 0 && f.points.every((p) => Math.abs(p.z - z) < 1e-7)) return lifted(f, [...planes, { c: z, gx: 0, gy: 0 }]);
    const points = under(planes, f.points);
    return points.length < 3 || size(points) < 1e-9 ? [] : [{ ...f, points, holes: f.holes.filter((h) => h.every((p) => planes.every((q) => above(q, p) <= EPS))) }];
  });
}
