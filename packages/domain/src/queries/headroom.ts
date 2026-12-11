import type { Point } from "@fm/protocol";
import { clipHalfPlane, convexIntersection, signedArea } from "../geometry";
import { clipFloor, clipSegment, type ClipFloor } from "../geometry-clip";
import { toMm } from "../format";
import { memo } from "../memo";
import { heightOnPlane, lowestOnPlanes } from "../planes";
import { EPS, type Document } from "../model";
import { ceilingRawAt, dormerViews, roofBox, roofPlanes, type Plane } from "../roof";
import { areaWithDormers, dormerPieces, edgesWithDormers, wholeAbove, withoutRepeats } from "./dormer-headroom";
import { deckView } from "./decks";
import { floorRings } from "./floor";
import { isFloor, type Level } from "./levels";
import { zones } from "./zones";

// Where an attic has standing height (attic.10, .11, .25, .35): the ceiling is the lowest of the roof's planes, so where
// it is at least z is one convex region, the walls' box cut by each plane's half-plane. Its edges on the roof are the
// plan's 1.50 and 2.00 m lines; a room's floor cut by it is the room's area above 1.50 m. The roof only: a loft's
// underside or a beam makes no line.

export const HEADROOM_HEIGHTS = [1.5, 2] as const;

/** One height's lines at a level, each segment cut to the level's floor. */
export type HeadroomLines = { h: (typeof HEADROOM_HEIGHTS)[number]; segments: [Point, Point][] };

/** Metres: a region edge whose ends are this near a plane's z line lies on the roof. */
const ON_PLANE = 1e-7;
/**
 * Metres: a ceiling this near z is at z. Tight, on the planes unrounded, so the region, its lines and `areaAbove`'s null
 * rule agree: `ceilingAtPoint`'s whole mm, or a mm's tolerance, would read a corner just under h as at h while a line
 * crosses the floor.
 */
const SAME_HEIGHT = 1e-9;

const sloped = (q: Plane): boolean => q.gx !== 0 || q.gy !== 0;

/**
 * Where the roof's ceiling is at least z over the walls' box: a convex ring, counter-clockwise, or null with no box or
 * no area (z at the ridge or above). Agrees with `ceilingAtPoint` by construction: both take the lowest plane.
 */
export function headroomRegion(doc: Document, z: number): Point[] | null {
  const box = roofBox(doc);
  if (!box) return null;
  let ring: Point[] = [{ x: box.minX, y: box.minY }, { x: box.maxX, y: box.minY }, { x: box.maxX, y: box.maxY }, { x: box.minX, y: box.maxY }];
  for (const q of roofPlanes(doc)) {
    if (!sloped(q)) {
      if (q.c < z - SAME_HEIGHT) return null;
      continue;
    }
    const g2 = q.gx * q.gx + q.gy * q.gy;
    const a = { x: (q.gx * (z - q.c)) / g2, y: (q.gy * (z - q.c)) / g2 }; // on the plane's z line
    ring = withoutRepeats(clipHalfPlane(ring, a, { x: a.x + q.gy, y: a.y - q.gx })); // its left points up the slope
    if (ring.length < 3) return null;
  }
  return Math.abs(signedArea(ring)) <= EPS * EPS ? null : ring;
}

/**
 * Where the ceiling is at least z, dormers included (dormers.11): the main region and each dormer's piece, convex rings
 * whose union is the region (a piece covers the main region within its rectangle). Just the main region with none.
 */
export function headroomPieces(doc: Document, z: number): Point[][] {
  const main = headroomRegion(doc, z);
  return [...(main ? [main] : []), ...dormerPieces(doc, z)];
}

/** The level's floor as clip rings: the floor's rooms less their holes, or a loft's slab (the deck's fills less holes). */
function floorsAt(doc: Document, level: Level): ClipFloor[] {
  if (isFloor(level)) {
    return zones(doc).map((zone) => {
      const { outer, holes } = floorRings(zone);
      return clipFloor(outer, holes);
    });
  }
  return level.deckIds.flatMap((id) => (deckView(doc, id)?.fills ?? []).map((fill) => clipFloor(fill.ring, fill.holes)));
}

/**
 * The region's edges lying on the roof where it is z: both ends on one sloped plane's z line, never the box's sides,
 * whether or not a floor would hide them. Exported for its test.
 */
export function roofEdges(doc: Document, z: number): [Point, Point][] {
  const ring = headroomRegion(doc, z);
  const planes = roofPlanes(doc).filter(sloped);
  const on = (p: Point, q: Plane): boolean => Math.abs(heightOnPlane(q, p) - z) <= ON_PLANE;
  const main = (ring ?? []).flatMap((p, i, all): [Point, Point][] => {
    const q = all[(i + 1) % all.length];
    return q && planes.some((plane) => on(p, plane) && on(q, plane)) ? [[p, q]] : [];
  });
  return dormerViews(doc).length === 0 ? main : edgesWithDormers(doc, ring, main, z);
}

const linesCache = memo((_doc: Document) => new Map<number, HeadroomLines[]>());

/**
 * The 1.50 and 2.00 m lines at a level (attic.11, .25, .35), measured from its surface and cut to its floor: at the
 * floor's level the rooms' floors less their holes (a platform ignored), at a loft's its slab. Only the heights with
 * segments, in ascending order; empty when there are none. Cached per document and level height, so read-only.
 */
export function headroomLinesAt(doc: Document, level: Level): HeadroomLines[] {
  const cache = linesCache(doc);
  const key = toMm(level.height);
  const hit = cache.get(key);
  if (hit) return hit;
  const floors = floorsAt(doc, level);
  const lines = HEADROOM_HEIGHTS.flatMap((h): HeadroomLines[] => {
    const segments = roofEdges(doc, level.height + h).flatMap(([a, b]) =>
      floors.flatMap((floor) => clipSegment(a, b, floor).map((piece): [Point, Point] => [piece.a, piece.b])),
    );
    return segments.length > 0 ? [{ h, segments }] : [];
  });
  cache.set(key, lines);
  return lines;
}

const clippedArea = (ring: readonly Readonly<Point>[], region: readonly Point[]): number => Math.abs(signedArea(convexIntersection(ring, region)));

/**
 * A room's floor where the ceiling is at least h (attic.12, .25), its holes' footprints left out as in its area,
 * unrounded. Null for an unknown room (by its face key) or an unavailable area, and when the ceiling is at least h over
 * the whole floor, which its corners decide (the ceiling being concave), on the same unrounded planes as the lines: the
 * one rule for whether the figure shows. Null so means no line at h crosses the floor (no line may also mean 0).
 */
export function areaAbove(doc: Document, zoneId: string, h: number): number | null {
  const zone = zones(doc).find((z) => z.face.key === zoneId);
  if (!zone || zone.floor === null || zone.area === null) return null;
  const planes = roofPlanes(doc);
  if (dormerViews(doc).length > 0) {
    if (wholeAbove(doc, zone.floor, h, (p) => ceilingRawAt(doc, p))) return null;
    const main = headroomRegion(doc, h);
    const holes = zone.holes.reduce((sum, hole) => sum + (hole.footprint ? areaWithDormers(doc, hole.footprint, main, h) : 0), 0);
    return Math.max(0, areaWithDormers(doc, zone.floor, main, h) - holes);
  }
  if (zone.floor.every((p) => lowestOnPlanes(planes, p) >= h - SAME_HEIGHT)) return null;
  const region = headroomRegion(doc, h);
  if (!region) return 0;
  const holes = zone.holes.reduce((sum, hole) => sum + (hole.footprint ? clippedArea(hole.footprint, region) : 0), 0);
  return Math.max(0, clippedArea(zone.floor, region) - holes);
}
