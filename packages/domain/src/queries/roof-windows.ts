import type { Point } from "@fm/protocol";
import type { Box } from "../geometry";
import { sortedIds } from "../graph";
import { memo } from "../memo";
import type { Document, RoofWindow } from "../model";
import { roofBox, roofOf, roofPlanes, type Falls, type Plane } from "../roof";

// Roof windows as the editor, MCP, the 3D view and the rule see them (roofwin.15): `roofWindowViews` is the one place
// a row becomes its slope, its rectangle on the plan, its plane and its corners. Cached by document identity and
// shared, so read-only. The slope's axes are the box's (`falls` is a side), so every rectangle is axis-aligned.

/** A point in metres with its height. */
export type Corner3 = { x: number; y: number; z: number };

/**
 * A roof window with its slope (the side that slope falls toward), its plane, `stretch` (the true length per plan length
 * up the slope, 1 / cos pitch), its rectangle on the plan, and its four corners on the plane, counter-clockwise from
 * the rectangle's lowest x and y.
 */
export type RoofWindowView = RoofWindow & { slope: Falls; plane: Plane; stretch: number; rect: Box; corners: Corner3[] };

/** A standard size (roofwin.03): width across the slope, length along it. */
export type RoofWindowPreset = { id: "small" | "medium" | "large" | "wide"; label: string; w: number; l: number };
/** The default, a common make's MK06 (78 × 118 cm). */
export const DEFAULT_ROOF_WINDOW: RoofWindowPreset = { id: "large", label: "Large", w: 0.78, l: 1.18 };
export const ROOF_WINDOW_PRESETS: readonly RoofWindowPreset[] = [
  { id: "small", label: "Small", w: 0.55, l: 0.78 },
  { id: "medium", label: "Medium", w: 0.78, l: 0.98 },
  DEFAULT_ROOF_WINDOW,
  { id: "wide", label: "Wide", w: 1.14, l: 1.18 },
];

export { ROOF_WINDOW_SIZES } from "../presets";

const OPPOSITE: Record<Falls, Falls> = { "-y": "+y", "+y": "-y", "-x": "+x", "+x": "-x" };
const alongY = (falls: Falls): boolean => falls === "-y" || falls === "+y";
const heightOn = (q: Plane, p: Point): number => q.c + q.gx * p.x + q.gy * p.y;

function viewOf(row: RoofWindow, falls: Falls, planes: readonly Plane[]): RoofWindowView | null {
  // The plane lowest under the centre is the window's slope: the first falls the roof's way, a gable's second the other.
  const [first, second] = planes;
  if (!first) return null;
  const useSecond = second !== undefined && heightOn(second, row.at) < heightOn(first, row.at);
  const plane = useSecond ? second : first;
  const slope = useSecond ? OPPOSITE[falls] : falls;
  const stretch = Math.sqrt(1 + plane.gx * plane.gx + plane.gy * plane.gy);
  const [halfX, halfY] = alongY(falls) ? [row.w / 2, row.l / stretch / 2] : [row.l / stretch / 2, row.w / 2];
  const rect: Box = { minX: row.at.x - halfX, minY: row.at.y - halfY, maxX: row.at.x + halfX, maxY: row.at.y + halfY };
  const ring: Point[] = [{ x: rect.minX, y: rect.minY }, { x: rect.maxX, y: rect.minY }, { x: rect.maxX, y: rect.maxY }, { x: rect.minX, y: rect.maxY }];
  return { ...row, slope, plane, stretch, rect, corners: ring.map((p) => ({ ...p, z: heightOn(plane, p) })) };
}

/** Every roof window, sorted by ID; none under a flat ceiling or with no floor walls (no roof to sit in). */
export const roofWindowViews = memo((doc: Document): readonly RoofWindowView[] => {
  const ids = sortedIds(doc.roofWindows);
  if (ids.length === 0) return [];
  const roof = roofOf(doc);
  if (roof.shape === "flat" || roofBox(doc) === null) return [];
  const planes = roofPlanes(doc);
  return ids.flatMap((id) => {
    const row = doc.roofWindows[id];
    const view = row ? viewOf(row, roof.falls, planes) : null;
    return view ? [view] : [];
  });
});

/**
 * The view a row would have in this drawing, stored or not: a tool's preview (roofwin.17). Null under a flat ceiling or
 * with no floor walls.
 */
export function roofWindowCandidate(doc: Document, row: RoofWindow): RoofWindowView | null {
  const roof = roofOf(doc);
  if (roof.shape === "flat" || roofBox(doc) === null) return null;
  return viewOf(row, roof.falls, roofPlanes(doc));
}

const byId = memo((doc: Document): ReadonlyMap<string, RoofWindowView> => new Map(roofWindowViews(doc).map((v) => [v.id, v])));

/** One roof window's view, or null when there is no such window or no sloped roof. */
export function roofWindowView(doc: Document, id: string): RoofWindowView | null {
  return byId(doc).get(id) ?? null;
}
