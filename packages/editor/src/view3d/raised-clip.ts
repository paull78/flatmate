import { boxOf, heightOnPlane, inConvex, lowestOnPlanes, pointInPolygon, signedArea, type Box, type Plane } from "@fm/domain";
import type { Point } from "@fm/protocol";
import { clipRing, cutUnder, lifted, mix3, newell, size, under, underCeiling } from "./ceiling-clip";
import type { Face3d, Point3, Raised } from "./types";

// Full walls under a ceiling raised by dormers (dormers.12): inside a dormer's rectangle the ceiling is its plane (the
// higher on its edge, so the eave wall's outer face, on the front, rises with it), elsewhere the main slopes. A vertical
// face is clipped stretch by stretch along its own line, the stretches split where the line crosses a rectangle's side,
// and the stretches joined back into one face, so the wall keeps no seam and its windows; a top is lifted piece by
// piece. With no dormer, ceiling-clip.ts as before.
//
//   one face, built to the top        under the main slope and the dormer's plane
//   ┌──────────────────────────┐            ┌──────┐  ← the dormer's front
//   │        ┌──┐              │      ┌─────┘┌──┐  └─────┐ ← the eave
//   │        └──┘              │      │      └──┘        │
//   └──────────────────────────┘      └──────────────────┘

const ON = 1e-6; // a point this near a rectangle's side is on it, and under the dormer
const EPS = 1e-9;



/** The ceiling's height at a plan point: a dormer's plane over its rectangle, else the lowest main plane. */
export function raisedHeight(planes: readonly Plane[], raised: readonly Raised[], p: Point): number {
  const r = highestAt(raised, p);
  return r ? heightOnPlane(r.plane, p) : lowestOnPlanes(planes, p);
}

/** The dormer whose rectangle holds a plan point, the higher where two touch (as the domain's ceiling, dormerfix.03). */
function highestAt(raised: readonly Raised[], p: Point): Raised | undefined {
  return raised.filter((d) => inConvex(p, d.ring, ON)).reduce<Raised | undefined>((best, d) => (best && heightOnPlane(best.plane, p) >= heightOnPlane(d.plane, p) ? best : d), undefined);
}

/**
 * A convex ring standing on a line in plan, cut under the ceiling stretch by stretch: `u` is a point's place along the
 * line, `z` its height, `plan` the plan point at a place. Each stretch is clipped under its ceiling (a dormer's plane,
 * or every main plane) and the stretches joined along their bottoms and tops into one ring; pieces, if a stretch is
 * empty between two that are not.
 */
export function underProfile<T extends Point>(ring: readonly T[], u: (p: T) => number, z: (p: T) => number, plan: (u: number) => Point, mix: (a: T, b: T, t: number) => T, planes: readonly Plane[], raised: readonly Raised[]): T[][] {
  const us = ring.map(u);
  const [lo, hi] = [Math.min(...us), Math.max(...us)];
  const [from, to] = [plan(lo), plan(hi)];
  const cuts = raised.flatMap(({ ring: r }) => r.map((p, i): number | null => {
    const q = r[(i + 1) % r.length] ?? p; // where the face's line crosses this side
    const [d, e] = [{ x: to.x - from.x, y: to.y - from.y }, { x: q.x - p.x, y: q.y - p.y }];
    const den = d.x * e.y - d.y * e.x;
    if (Math.abs(den) < EPS) return null;
    const t = ((p.x - from.x) * e.y - (p.y - from.y) * e.x) / den;
    const s = ((p.x - from.x) * d.y - (p.y - from.y) * d.x) / den;
    const at = lo + t * (hi - lo);
    return s >= -ON && s <= 1 + ON && at > lo + ON && at < hi - ON ? at : null;
  })).filter((c): c is number => c !== null);
  const edges = [lo, ...[...new Set(cuts)].sort((a, b) => a - b), hi];
  const stretches = edges.slice(1).map((b, i) => [edges[i] ?? lo, b] as const);
  const pieces = stretches.map(([a, b]) => {
    const inStretch = clipRing(clipRing([...ring], (p) => a - u(p), mix), (p) => u(p) - b, mix);
    const mid = plan((a + b) / 2);
    const r = highestAt(raised, mid);
    const ceilings = r ? [r.plane] : planes;
    return ceilings.reduce<T[]>((acc, q) => clipRing(acc, (p) => z(p) - heightOnPlane(q, plan(u(p))), mix), inStretch);
  });
  return joined(pieces, u, z);
}

/** Convex rings in order along u, each kept counter-clockwise in (u, z), joined where they meet into x-monotone rings. */
function joined<T>(pieces: readonly T[][], u: (p: T) => number, z: (p: T) => number): T[][] {
  const area = (r: readonly T[]): number => r.reduce((s, p, i) => { const n = r[(i + 1) % r.length] ?? p; return s + u(p) * z(n) - u(n) * z(p); }, 0);
  const runs: T[][][] = [[]];
  for (const piece of pieces) {
    if (piece.length < 3 || Math.abs(area(piece)) < EPS) { if ((runs[runs.length - 1] ?? []).length > 0) runs.push([]); continue; }
    runs[runs.length - 1]?.push(area(piece) > 0 ? piece : [...piece].reverse());
  }
  const same = (p: T, q: T): boolean => Math.abs(u(p) - u(q)) < EPS && Math.abs(z(p) - z(q)) < EPS;
  const chain = (r: readonly T[], from: number, to: number): T[] => { const out: T[] = []; for (let i = from; ; i = (i + 1) % r.length) { const p = r[i]; if (p) out.push(p); if (i === to) return out; } };
  const pick = (r: readonly T[], better: (p: T, q: T) => boolean): number => r.reduce((best, p, i) => (better(p, r[best] ?? p) ? i : best), 0);
  return runs.filter((run) => run.length > 0).map((run) => {
    const lower: T[] = [];
    const upper: T[] = [];
    for (const r of run) {
      const ll = pick(r, (p, q) => u(p) < u(q) - EPS || (Math.abs(u(p) - u(q)) <= EPS && z(p) < z(q)));
      const lr = pick(r, (p, q) => u(p) > u(q) + EPS || (Math.abs(u(p) - u(q)) <= EPS && z(p) < z(q)));
      const ur = pick(r, (p, q) => u(p) > u(q) + EPS || (Math.abs(u(p) - u(q)) <= EPS && z(p) > z(q)));
      const ul = pick(r, (p, q) => u(p) < u(q) - EPS || (Math.abs(u(p) - u(q)) <= EPS && z(p) > z(q)));
      for (const p of chain(r, ll, lr)) if (!lower.some((q) => same(p, q))) lower.push(p);
      upper.unshift(...chain(r, ur, ul));
    }
    const top: T[] = [];
    for (const p of upper) if (!top.some((q) => same(p, q)) && !lower.some((q) => same(p, q))) top.push(p);
    return [...lower, ...top];
  });
}

/** Whether a ring's plan box meets a rectangle, its sides included. */
function touches(ring: readonly Point[], r: Box): boolean {
  const b = boxOf(ring);
  return b.minX <= r.maxX + ON && b.maxX >= r.minX - ON && b.minY <= r.maxY + ON && b.maxY >= r.minY - ON;
}

/** The part of a plan ring in a box, and the parts around it (left, right, then below and above within its x). */
function boxSplit(ring: readonly Point[], r: Box): { inside: Point[]; outside: Point[][] } {
  const mix = (a: Point, b: Point, t: number): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  const clip = (ps: readonly Point[], d: (p: Point) => number): Point[] => clipRing([...ps], d, mix);
  const mid = clip(clip(ring, (p) => r.minX - p.x), (p) => p.x - r.maxX);
  return {
    inside: clip(clip(mid, (p) => r.minY - p.y), (p) => p.y - r.maxY),
    outside: [clip(ring, (p) => p.x - r.minX), clip(ring, (p) => r.maxX - p.x), clip(mid, (p) => p.y - r.minY), clip(mid, (p) => r.maxY - p.y)].filter((ps) => ps.length >= 3),
  };
}

/**
 * Where a wall's top steps up into a dormer, the step across its thickness: on each edge of the lifted piece lying on
 * the rectangle's side with more of the top beyond it, from the main slope's height up to the dormer's, facing out.
 * None with the roof drawn: the cheek stands there, in the same plane, and two faces there would fight (sweep.18).
 */
function risers(face: Face3d, inside: readonly Point[], d: Raised, planes: readonly Plane[], raised: readonly Raised[]): Face3d[] {
  const r = boxOf(d.ring);
  const whole = face.points.map((p) => ({ x: p.x, y: p.y }));
  const area = inside.reduce((s, p, i) => { const n = inside[(i + 1) % inside.length] ?? p; return s + p.x * n.y - n.x * p.y; }, 0);
  return inside.flatMap((a, i): Face3d[] => {
    const b = inside[(i + 1) % inside.length] ?? a;
    const onSide = (Math.abs(a.x - b.x) < ON && [r.minX, r.maxX].some((x) => Math.abs(a.x - x) < ON)) || (Math.abs(a.y - b.y) < ON && [r.minY, r.maxY].some((y) => Math.abs(a.y - y) < ON));
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (!onSide || len < ON) return [];
    const s = area > 0 ? 1 : -1;
    const out = { x: (s * (b.y - a.y)) / len, y: (s * -(b.x - a.x)) / len };
    // Split where another dormer's rectangle starts or ends along the side, so each part steps up from the ceiling
    // just past it: the main slope, or a touching dormer's plane, and never up into a higher one (dormerfix.03).
    const others = raised.filter((o) => o !== d);
    const along = (p: Point): number => ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / len;
    const cuts = others.flatMap((o) => { const q = boxOf(o.ring); return [{ x: q.minX, y: q.minY }, { x: q.maxX, y: q.maxY }]; })
      .map(along).filter((t) => t > ON && t < len - ON).sort((x, y) => x - y);
    const at = (t: number): Point => ({ x: a.x + ((b.x - a.x) * t) / len, y: a.y + ((b.y - a.y) * t) / len });
    const ts = [0, ...cuts, len];
    return ts.slice(1).flatMap((t1, k): Face3d[] => {
      const t0 = ts[k] ?? 0;
      if (t1 - t0 < ON) return [];
      const [p0, p1] = [k === 0 ? a : at(t0), t1 === len ? b : at(t1)];
      const beyond = { x: (p0.x + p1.x) / 2 + out.x * 1e-4, y: (p0.y + p1.y) / 2 + out.y * 1e-4 };
      const next = highestAt(others, beyond);
      const below = (p: Point): number => (next ? heightOnPlane(next.plane, p) : lowestOnPlanes(planes, p));
      if (!pointInPolygon(beyond, whole) || heightOnPlane(d.plane, p0) - below(p0) < EPS) return [];
      const quad: Point3[] = [{ ...p0, z: below(p0) }, { ...p1, z: below(p1) }, { ...p1, z: heightOnPlane(d.plane, p1) }, { ...p0, z: heightOnPlane(d.plane, p0) }];
      const n = newell(quad);
      return [{ ...face, points: n.x * out.x + n.y * out.y >= 0 ? quad : [...quad].reverse(), holes: [] }];
    });
  });
}

/** A face flat at a wall's top lifted onto the ceiling: a dormer's plane over its rectangle, the main planes elsewhere. */
function liftedRaised(face: Face3d, planes: readonly Plane[], raised: readonly Raised[]): Face3d[] {
  let rest: Point[][] = [face.points.map((p) => ({ x: p.x, y: p.y }))];
  const out: Face3d[] = [];
  for (const d of raised) {
    const split = rest.map((ring) => boxSplit(ring, boxOf(d.ring))); // in plan, a dormer's rectangle runs along x and y
    out.push(...split.flatMap(({ inside }) => (inside.length >= 3 && Math.abs(signedArea(inside)) > EPS ? [...lifted({ ...face, points: inside.map((p) => ({ ...p, z: 0 })) }, [d.plane]), ...(d.cheeks ? [] : risers(face, inside, d, planes, raised))] : [])));
    rest = split.flatMap(({ outside }) => outside);
  }
  return [...out, ...rest.flatMap((ring) => lifted({ ...face, points: ring.map((p) => ({ ...p, z: 0 })) }, planes))];
}

/** underCeiling with the dormers raising the ceiling: a vertical face cut along its line, a top lifted piece by piece. */
export function underRaised(faces: readonly Face3d[], planes: readonly Plane[], raised: readonly Raised[], top: number): Face3d[] {
  if (raised.length === 0) return underCeiling(faces, planes, top);
  const keeps = (h: readonly Point3[]): boolean => h.every((p) => p.z <= raisedHeight(planes, raised, p) + EPS);
  return faces.flatMap((f): Face3d[] => {
    const near = raised.filter((d) => touches(f.points, boxOf(d.ring)));
    if (near.length === 0) return underCeiling([f], planes, top); // clear of every dormer: exactly as before
    if (f.points.every((p) => Math.abs(p.z - top) < 1e-7)) return liftedRaised(f, planes, near);
    const n = newell(f.points);
    const flat = Math.hypot(n.x, n.y);
    if (flat < EPS || Math.abs(n.z) > 1e-6 * flat) {
      const points = under(planes, f.points); // neither a top nor standing: as before
      return points.length < 3 || size(points) < EPS ? [] : [{ ...f, points, holes: f.holes.filter(keeps) }];
    }
    const [o, dir] = [f.points[0] ?? { x: 0, y: 0, z: 0 }, { x: -n.y / flat, y: n.x / flat }];
    const along = (p: Point3): number => (p.x - o.x) * dir.x + (p.y - o.y) * dir.y;
    const plan = (t: number): Point => ({ x: o.x + dir.x * t, y: o.y + dir.y * t });
    const rings = underProfile(f.points, along, (p) => p.z, plan, mix3, planes, near);
    const keepWinding = (r: Point3[]): Point3[] => { const m = newell(r); return m.x * n.x + m.y * n.y + m.z * n.z >= 0 ? r : [...r].reverse(); };
    return rings.filter((r) => r.length >= 3 && size(r) >= EPS).map((r) => ({ ...f, points: keepWinding(r), holes: f.holes.filter((h) => rings.length === 1 && keeps(h)) }));
  });
}

/** cutUnder with the dormers: a face under the raised ceiling is kept whole, any other cut as before. */
export function cutUnderRaised(faces: readonly Face3d[], planes: readonly Plane[], raised: readonly Raised[]): Face3d[] {
  if (raised.length === 0) return cutUnder(faces, planes);
  return faces.flatMap((f) => ([...f.points, ...f.holes.flat()].every((p) => p.z <= raisedHeight(planes, raised, p) + EPS) ? [f] : cutUnder([f], planes)));
}
