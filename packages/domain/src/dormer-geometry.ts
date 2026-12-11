import { assertNever, type Point } from "@fm/protocol";
import { distanceToSegment, inConvex, pointInPolygon, segmentIntersection, type Box } from "./geometry";
import type { Dormer } from "./model";
import { heightOnPlane, type PlaneLike } from "./planes";
import type { Falls } from "./roof-shapes";

// A dormer's geometry and the ceiling it makes (dormers.05, .06), pure: the roof module passes its box and parts in,
// so this module never imports it. The front lies on the walls' box edge the slope falls toward; the back is where
// the dormer's plane meets the slope's. Inside the rectangle the ceiling is the dormer's plane (never below the
// slope there); on a cheek, its two sides, a lowest reading takes the lower side and a highest the higher. Every
// slope's axes are the box's, so every rectangle is axis-aligned.

/** A ceiling plane, z = c + gx·x + gy·y (the roof module's `Plane`). */
/** A roof part as the roof module gives it. */
type PartLike = { plane: PlaneLike; falls: Falls; ring: Point[] };

/**
 * A dormer with its slope's part, its own plane, its front (two points on the box's edge, the room to their left), its
 * depth on the plan, its rectangle (front, then back; counter-clockwise) and the height of its back, on the slope.
 */
export type DormerView = Dormer & { part: PartLike; plane: PlaneLike; front: [Point, Point]; depth: number; rect: Point[]; backHeight: number };

/** Metres: a point this near a rectangle's edge is on it (coordinates are whole millimetres). */
const ON = 1e-6;

const tanOf = (deg: number): number => Math.tan((deg * Math.PI) / 180);

/** The front's two ends on the box's edge, ordered so the room (uphill) lies to their left. */
export function frontOf(falls: Falls, at: number, w: number, box: Box): [Point, Point] {
  const [lo, hi] = [at - w / 2, at + w / 2];
  switch (falls) {
    case "-y": return [{ x: lo, y: box.minY }, { x: hi, y: box.minY }];
    case "+y": return [{ x: hi, y: box.maxY }, { x: lo, y: box.maxY }];
    case "-x": return [{ x: box.minX, y: hi }, { x: box.minX, y: lo }];
    case "+x": return [{ x: box.maxX, y: lo }, { x: box.maxX, y: hi }];
    default: return assertNever(falls);
  }
}

/** One row's view on a sloped roof's box and parts, or null with no part falling its way. */
export function dormerViewOf(row: Dormer, box: Box, parts: readonly PartLike[]): DormerView | null {
  const part = parts.find((p) => p.falls === row.falls);
  if (!part) return null;
  const front = frontOf(row.falls, row.at, row.w, box);
  const slope = Math.hypot(part.plane.gx, part.plane.gy);
  if (slope === 0) return null;
  const up = { x: part.plane.gx / slope, y: part.plane.gy / slope };
  const own = tanOf(row.pitch);
  const mid = { x: (front[0].x + front[1].x) / 2, y: (front[0].y + front[1].y) / 2 };
  const rise = slope - own;
  const depth = rise > 0 ? Math.max(0, (row.height - heightOnPlane(part.plane, mid)) / rise) : 0; // I29 refuses the rest
  const plane: PlaneLike = { c: row.height - own * (up.x * mid.x + up.y * mid.y), gx: own * up.x, gy: own * up.y };
  const back = (p: Point): Point => ({ x: p.x + up.x * depth, y: p.y + up.y * depth });
  return { ...row, part, plane, front, depth, rect: [front[0], front[1], back(front[1]), back(front[0])], backHeight: row.height + own * depth };
}

/** Whether a point lies on one of a dormer's cheeks: its rectangle's sides from the front's ends to the back's. */
function onCheek(v: DormerView, p: Point): boolean {
  const [f0, f1, b1, b0] = v.rect;
  return !!(f0 && f1 && b1 && b0) && (distanceToSegment(p, f1, b1) <= ON || distanceToSegment(p, b0, f0) <= ON);
}

/**
 * The ceiling at a point with the dormers, unrounded, `main` reading the roof's planes: inside a dormer, its front and
 * back included, the dormer's plane; on a cheek the lower side (the slope's, or the lower of two dormers touching
 * there) when `low`, else the higher.
 */
export function ceilingWithDormers(views: readonly DormerView[], main: (p: Point) => number, p: Point, low: boolean): number {
  const holding = views.filter((v) => inConvex(p, v.rect, ON));
  if (holding.length === 0) return main(p);
  const heights = holding.map((v) => heightOnPlane(v.plane, p));
  if (!low) return Math.max(...heights);
  const inside = holding.find((v) => !onCheek(v, p));
  if (inside) return heightOnPlane(inside.plane, p);
  return holding.length > 1 ? Math.min(...heights) : main(p);
}

/**
 * The points where a reading over a ring (or along a segment, when not `closed`) can be extreme because of the dormers:
 * where its edges cross a rectangle's edges, and the rectangles' corners inside it or on it. With the ring's own
 * corners and the roof's crease points, every extreme is among them: each piece of the ceiling is concave or flat.
 */
export function dormerPoints(views: readonly DormerView[], ring: readonly Point[], closed: boolean): Point[] {
  const out: Point[] = [];
  const edges = closed ? ring.length : ring.length - 1;
  for (const v of views) {
    for (let i = 0; i < edges; i += 1) {
      const [a, b] = [ring[i], ring[(i + 1) % ring.length]];
      if (!a || !b) continue;
      for (let j = 0; j < v.rect.length; j += 1) {
        const [c, d] = [v.rect[j], v.rect[(j + 1) % v.rect.length]];
        if (!c || !d) continue;
        const hit = segmentIntersection(a, b, c, d);
        if (hit.kind === "point") out.push(hit.point);
      }
    }
    for (const c of v.rect) {
      const onEdge = Array.from({ length: edges }, (_, i) => [ring[i], ring[(i + 1) % ring.length]] as const).some(([a, b]) => !!a && !!b && distanceToSegment(c, a, b) <= ON);
      if (onEdge || (closed && pointInPolygon(c, ring))) out.push(c);
    }
  }
  return out;
}

/** Whether a point lies in any dormer's rectangle, its edges included. */
export const underDormer = (views: readonly DormerView[], p: Point): boolean => views.some((v) => inConvex(p, v.rect, ON));
