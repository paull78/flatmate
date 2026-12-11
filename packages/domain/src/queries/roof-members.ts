import type { Point } from "@fm/protocol";
import { boxOf, convexIntersection, dot } from "../geometry";
import { memo } from "../memo";
import { heightOnPlane, lowestOnPlanes } from "../planes";
import { CEILING_ID, FLOOR_BASE, type Document } from "../model";
import type { Box } from "../geometry";
import { dormerViews, roofBox, roofParts, type Plane } from "../roof";
import { roofWindowViews } from "./roof-windows";
import { memberSize } from "../roof-structure";
import type { Falls, MemberKind, RoofStructure } from "../roof-shapes";

// The roof's structure laid out (rafters.05): exposed members whose tops lie on the ceiling's planes, from the walls'
// box (their outer faces) up to the ridge, a hip or the high wall. Rafters run square to each slope's eave, centred
// between the gable walls' inner faces at no more than the spacing; purlins run along each slope at even heights; a
// ridge beam along each ridge. Under a low eave a member stops where its underside meets the floor. Drawn (rafters.01),
// and read by a hung piece's drop (`membersOver`, dropclear.02); fit refuses nothing against a member.

/** A point on the plan with its height. */
export type Point3 = { x: number; y: number; z: number };
/**
 * One member: its top edge from `a` to `b`, on `plane`, `w` wide and hanging `d` below the plane; `falls` is its
 * slope's side, null for a member on a crease (the ridge beam, a hip rafter).
 */
export type Member = { kind: MemberKind | "hip"; falls: Falls | null; a: Point3; b: Point3; w: number; d: number; plane: Plane };

const DOWN: Readonly<Record<Falls, Point>> = { "-y": { x: 0, y: -1 }, "+y": { x: 0, y: 1 }, "-x": { x: -1, y: 0 }, "+x": { x: 1, y: 0 } };
const on = (q: Plane, p: Point): Point3 => ({ x: p.x, y: p.y, z: heightOnPlane(q, p) });

/** The part of the line through `o` along `dir` inside the convex counter-clockwise `ring`, as [t0, t1], or null. */
function clipLine(ring: readonly Point[], o: Point, dir: Point): [number, number] | null {
  let [lo, hi] = [-Infinity, Infinity];
  for (const [i, a] of ring.entries()) {
    const b = ring[(i + 1) % ring.length] ?? a;
    const n = { x: -(b.y - a.y), y: b.x - a.x }; // inward for a counter-clockwise ring
    const [v, s] = [dot({ x: o.x - a.x, y: o.y - a.y }, n), dot(dir, n)];
    if (Math.abs(s) < 1e-12) {
      if (v < -1e-12) return null;
    } else if (s > 0) lo = Math.max(lo, -v / s);
    else hi = Math.min(hi, -v / s);
  }
  return hi - lo > 1e-6 ? [lo, hi] : null;
}

/** The thickest floor wall: how far a gable wall's inner face lies inside the walls' box. */
function wallThickness(doc: Document): number {
  return Math.max(0, ...Object.values(doc.walls).filter((w) => w.base === FLOOR_BASE && w.column !== true).map((w) => w.thickness));
}

/** Centres from `lo` to `hi` for members `w` wide, the first and last flush with the ends, no gap over `spacing`. */
function centres(lo: number, hi: number, w: number, spacing: number): number[] {
  const run = hi - lo - w;
  if (run < 0) return [];
  const n = Math.max(1, Math.ceil(run / spacing - 1e-9));
  return Array.from({ length: n + 1 }, (_, i) => lo + w / 2 + (run * i) / n);
}

function layout(doc: Document, s: RoofStructure): Member[] {
  const box = roofBox(doc);
  if (!box) return [];
  const boxRing: Point[] = [{ x: box.minX, y: box.minY }, { x: box.maxX, y: box.minY }, { x: box.maxX, y: box.maxY }, { x: box.minX, y: box.maxY }];
  const t = wallThickness(doc);
  const { parts, creases } = roofParts(doc);
  const planes = parts.map((p) => p.plane);
  const out: Member[] = [];
  const segment = (kind: Member["kind"], falls: Falls | null, plane: Plane, o: Point, dir: Point, ring: readonly Point[], size: { w: number; d: number }): void => {
    const span = clipLine(ring, o, dir);
    if (span) out.push({ kind, falls, a: on(plane, { x: o.x + dir.x * span[0], y: o.y + dir.y * span[0] }), b: on(plane, { x: o.x + dir.x * span[1], y: o.y + dir.y * span[1] }), ...size, plane });
  };
  for (const part of parts) {
    const ring = convexIntersection(part.ring, boxRing);
    if (ring.length < 3) continue;
    const down = DOWN[part.falls];
    const along = { x: Math.abs(down.y), y: Math.abs(down.x) }; // the eave's direction, +x or +y
    const [lo, hi] = along.x === 1 ? [box.minX + t, box.maxX - t] : [box.minY + t, box.maxY - t];
    const inner = convexIntersection(ring, along.x === 1
      ? [{ x: lo, y: box.minY }, { x: hi, y: box.minY }, { x: hi, y: box.maxY }, { x: lo, y: box.maxY }]
      : [{ x: box.minX, y: lo }, { x: box.maxX, y: lo }, { x: box.maxX, y: hi }, { x: box.minX, y: hi }]);
    for (const c of centres(lo, hi, memberSize(s, "rafter").w, s.spacing)) segment("rafter", part.falls, part.plane, along.x === 1 ? { x: c, y: 0 } : { x: 0, y: c }, down, ring, memberSize(s, "rafter"));
    if (inner.length < 3) continue;
    const reach = inner.map((p) => dot(p, down)); // along the fall: the eave at the most, the top at the least
    const [eave, top] = [Math.max(...reach), Math.min(...reach)];
    for (let k = 1; k <= s.purlins; k++) {
      const u = eave + ((top - eave) * k) / (s.purlins + 1);
      segment("purlin", part.falls, part.plane, { x: down.x * u, y: down.y * u }, along, inner, memberSize(s, "purlin"));
    }
  }
  for (const c of creases) {
    const mid = { x: (c.a.x + c.b.x) / 2, y: (c.a.y + c.b.y) / 2 };
    const roof = lowestOnPlanes(parts.map((p) => p.plane), mid);
    const plane = parts.find((p) => heightOnPlane(p.plane, mid) <= roof + 1e-9)?.plane; // the planes meet on a crease: either
    if (!plane) continue;
    if (c.kind === "hip") { // a hip rafter, at the ridge beam's size, from the walls' box up the hip
      const span = clipLine(boxRing, c.a, { x: c.b.x - c.a.x, y: c.b.y - c.a.y });
      const [p0, p1] = span ? [Math.max(0, span[0]), Math.min(1, span[1])] : [0, 0];
      if (p1 - p0 > 1e-9) out.push({ kind: "hip", falls: null, a: on(plane, { x: c.a.x + (c.b.x - c.a.x) * p0, y: c.a.y + (c.b.y - c.a.y) * p0 }), b: on(plane, { x: c.a.x + (c.b.x - c.a.x) * p1, y: c.a.y + (c.b.y - c.a.y) * p1 }), ...memberSize(s, "ridge"), plane });
      continue;
    }
    const dir = { x: c.b.x - c.a.x, y: c.b.y - c.a.y };
    const alongX = Math.abs(dir.x) >= Math.abs(dir.y);
    const [lo, hi] = alongX ? [box.minX + t, box.maxX - t] : [box.minY + t, box.maxY - t];
    const inner: Point[] = alongX
      ? [{ x: lo, y: box.minY }, { x: hi, y: box.minY }, { x: hi, y: box.maxY }, { x: lo, y: box.maxY }]
      : [{ x: box.minX, y: lo }, { x: box.maxX, y: lo }, { x: box.maxX, y: hi }, { x: box.minX, y: hi }];
    const span = clipLine(inner, c.a, dir);
    if (!span) continue;
    const [p0, p1] = [Math.max(0, span[0]), Math.min(1, span[1])];
    if (p1 - p0 > 1e-9) out.push({ kind: "ridge", falls: null, a: on(plane, { x: c.a.x + dir.x * p0, y: c.a.y + dir.y * p0 }), b: on(plane, { x: c.a.x + dir.x * p1, y: c.a.y + dir.y * p1 }), ...memberSize(s, "ridge"), plane });
  }
  // Cut out of each roof window and each dormer, which has no members of its own (dormers.12).
  const rects = [...roofWindowViews(doc).map((v) => v.rect), ...dormerViews(doc).map((v) => boxOf(v.rect))];
  return out.flatMap((m) => (m.kind === "rafter" || m.kind === "purlin" ? aroundWindows(m, rects) : [m])).flatMap((m) => aboveFloor(m, planes));
}

/**
 * A member where its underside stays on or over the floor (0.00): under a low eave it stops there, as on its plate.
 * Its underside is its depth under the roof along both its sides, and the roof is the lowest of the planes, so each
 * plane and side gives a linear limit along it; a hip rafter's or jack's sides on the next slope count (rafters.12).
 */
function aboveFloor(m: Member, planes: readonly Plane[]): Member[] {
  const d = { x: m.b.x - m.a.x, y: m.b.y - m.a.y };
  const len = Math.hypot(d.x, d.y);
  if (len < 1e-9) return [];
  const n = { x: (-d.y / len) * (m.w / 2), y: (d.x / len) * (m.w / 2) };
  let [t0, t1] = [0, 1];
  for (const side of [n, { x: -n.x, y: -n.y }]) {
    for (const q of planes) {
      const f0 = heightOnPlane(q, { x: m.a.x + side.x, y: m.a.y + side.y }) - m.d;
      const f1 = heightOnPlane(q, { x: m.b.x + side.x, y: m.b.y + side.y }) - m.d;
      if (f0 >= -1e-9 && f1 >= -1e-9) continue;
      if (f0 < 0 && f1 < 0) return [];
      const t = f0 / (f0 - f1); // where this side's underside meets the floor under this plane
      if (f0 < 0) t0 = Math.max(t0, t);
      else t1 = Math.min(t1, t);
    }
  }
  if (t1 - t0 < 1e-6) return [];
  const at = (t: number): Point3 => ({ x: m.a.x + d.x * t, y: m.a.y + d.y * t, z: m.a.z + (m.b.z - m.a.z) * t });
  return [{ ...m, a: at(t0), b: at(t1) }];
}

/** Where p + q·t lies strictly between lo and hi, as [t0, t1]; empty as [1, 0]. */
function slab(p: number, q: number, lo: number, hi: number): [number, number] {
  if (Math.abs(q) < 1e-12) return p > lo && p < hi ? [-Infinity, Infinity] : [1, 0];
  const [ta, tb] = [(lo - p) / q, (hi - p) / q];
  return [Math.min(ta, tb), Math.max(ta, tb)];
}

/** A member in the pieces left outside every roof window's rectangle, widened by half the member's width (rafters.05). */
function aroundWindows(m: Member, rects: readonly Box[]): Member[] {
  let pieces: [number, number][] = [[0, 1]];
  const d = { x: m.b.x - m.a.x, y: m.b.y - m.a.y };
  for (const r of rects) {
    const box = { minX: r.minX - m.w / 2, minY: r.minY - m.w / 2, maxX: r.maxX + m.w / 2, maxY: r.maxY + m.w / 2 };
    const [x0, x1] = slab(m.a.x, d.x, box.minX, box.maxX);
    const [y0, y1] = slab(m.a.y, d.y, box.minY, box.maxY);
    const [t0, t1] = [Math.max(0, x0, y0), Math.min(1, x1, y1)];
    if (t1 - t0 > 1e-9) {
      pieces = pieces.flatMap(([a, b]): [number, number][] => {
        const kept: [number, number][] = [];
        if (Math.min(b, t0) - a > 1e-6) kept.push([a, Math.min(b, t0)]);
        if (b - Math.max(a, t1) > 1e-6) kept.push([Math.max(a, t1), b]);
        return kept;
      });
    }
  }
  const at = (t: number): Point3 => ({ x: m.a.x + d.x * t, y: m.a.y + d.y * t, z: m.a.z + (m.b.z - m.a.z) * t });
  return pieces.map(([a, b]) => ({ ...m, a: at(a), b: at(b) }));
}

/** The roof's structure as stored, or null when off: the editor's and Claude's one reader of it (heights.27). */
export function roofStructure(doc: Document): RoofStructure | null {
  return doc.ceilings[CEILING_ID]?.structure ?? null;
}

/** The roof's members, per document: none with no structure, under a flat ceiling, or with no walls. */
export const roofMembers = memo((doc: Document): readonly Member[] => {
  const s = roofStructure(doc);
  return s ? layout(doc, s) : [];
});
