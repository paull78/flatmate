import { HEADROOM_HEIGHTS, shown } from "@fm/domain";
import type { Point } from "@fm/protocol";
import type { Region, XY } from "./drawing-types";

// What every part of the listing shares: the size limit, rounding and the region tests.

/** Above this many walls (in the drawing, or in the region asked for) a reply is an overview, not a listing. */
export const MAX_LISTED_WALLS = 300;
/** Metres: the ceiling height `areaAbove150` counts a room's floor under (attic.12, .31). */
export const AREA_ABOVE_HEIGHT = HEADROOM_HEIGHTS[0];

/** Coordinates and lengths, rounded exactly: Claude computes with them. */
export const round = (v: number, digits: number): number => Number(v.toFixed(digits));
/** An area as its tag shows it (format.ts's one rule): 3.045 m² reads 3.05 here too (cleanup.39). */
export const area = (v: number): number => Number(shown(v, 2));
export const xy = (p: Readonly<Point>): XY => [round(p.x, 3), round(p.y, 3)];

export const inside = (p: Readonly<Point>, r: Region): boolean => p.x >= r.min.x && p.x <= r.max.x && p.y >= r.min.y && p.y <= r.max.y;

/** Whether the extent (bounding box) of these points touches the region. */
export function touches(points: readonly Readonly<Point>[], r: Region): boolean {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  return Math.min(...xs) <= r.max.x && Math.max(...xs) >= r.min.x && Math.min(...ys) <= r.max.y && Math.max(...ys) >= r.min.y;
}
