import type { Point } from "@fm/protocol";
import type { Box } from "../geometry";
import { sortedIds } from "../graph";
import { memo } from "../memo";
import { heightOnPlane } from "../planes";
import type { Document, RoofWindow } from "../model";
import { roofBox, roofOf, roofParts, type Falls, type Plane, type RoofPart } from "../roof";

// Roof windows as the editor, MCP, the 3D view and the rule see them (roofwin.15): `roofWindowViews` is the one place
// a row becomes its slope, its rectangle on the plan, its plane and its corners. Cached by document identity and
// shared, so read-only. A window faces the slope it keeps, `falls` on its row (attic.30); every slope's axes are the
// box's (`falls` is a side), so every rectangle is axis-aligned.

/** A point in metres with its height. */
export type Corner3 = { x: number; y: number; z: number };

/**
 * A roof window with its slope (the side that slope falls toward), its plane, `stretch` (the true length per plan length
 * up the slope, 1 / cos pitch), its rectangle on the plan, and its four corners on the plane, counter-clockwise from
 * the rectangle's lowest x and y.
 */
export type RoofWindowView = RoofWindow & { slope: Falls; plane: Plane; stretch: number; rect: Box; corners: Corner3[] };

/**
 * A standard size (roofwin.03): width across the slope, length along it. Ids are unique across both types
 * (balconywin.10), so an id alone names one size wherever it is read.
 */
export type RoofWindowPreset = { id: "small" | "medium" | "large" | "wide" | "balconyMedium" | "balconyLarge" | "balconyWide"; label: string; w: number; l: number };
/** The default, a common make's MK06 (78 × 118 cm). */
export const DEFAULT_ROOF_WINDOW: RoofWindowPreset = { id: "large", label: "Large", w: 0.78, l: 1.18 };
export const ROOF_WINDOW_PRESETS: readonly RoofWindowPreset[] = [
  { id: "small", label: "Small", w: 0.55, l: 0.78 },
  { id: "medium", label: "Medium", w: 0.78, l: 0.98 },
  DEFAULT_ROOF_WINDOW,
  { id: "wide", label: "Wide", w: 1.14, l: 1.18 },
];
/** The balcony default, a common make's balcony window at 94 × 252 cm (balconywin.05). */
export const DEFAULT_BALCONY_ROOF_WINDOW: RoofWindowPreset = { id: "balconyLarge", label: "Large", w: 0.94, l: 2.52 };
export const BALCONY_ROOF_WINDOW_PRESETS: readonly RoofWindowPreset[] = [
  { id: "balconyMedium", label: "Medium", w: 0.78, l: 2.52 },
  DEFAULT_BALCONY_ROOF_WINDOW,
  { id: "balconyWide", label: "Wide", w: 1.14, l: 2.52 },
];

/** A roof window's type (balconywin.04): stored as no `type` key for Plain, `type: "balcony"` for Balcony. */
export type RoofWindowType = "plain" | "balcony";
export const ROOF_WINDOW_TYPES: readonly RoofWindowType[] = ["plain", "balcony"];

/** The presets of a type. */
export const roofWindowPresets = (type: RoofWindowType): readonly RoofWindowPreset[] => (type === "balcony" ? BALCONY_ROOF_WINDOW_PRESETS : ROOF_WINDOW_PRESETS);

/** A row's type: Plain when it has no `type` key (balconywin.04). */
export const roofWindowType = (row: Pick<RoofWindow, "type">): RoofWindowType => row.type ?? "plain";

export { ROOF_WINDOW_SIZES } from "../presets";

const alongY = (falls: Falls): boolean => falls === "-y" || falls === "+y";
/** Two planes this close at a point are level there: a centre on a crease takes the first part (attic.30). */
const LEVEL = 1e-9;

/** The part whose plane is lowest at p, its slope the one under p; on a tie, the first in partsOf's order. */
function partUnder(parts: readonly RoofPart[], p: Point): RoofPart | undefined {
  return parts.reduce<RoofPart | undefined>((best, part) => (best === undefined || heightOnPlane(part.plane, p) < heightOnPlane(best.plane, p) - LEVEL ? part : best), undefined);
}

function viewOf(row: RoofWindow, parts: readonly RoofPart[]): RoofWindowView | null {
  // The slope it keeps (attic.30), or for a row saved without one, the slope under its centre. Its plane is that slope's
  // part's; when no part has it (an edit took it away) the view still stands on the part under its centre, so I28 sees
  // it and refuses the edit.
  const under = partUnder(parts, row.at);
  if (!under) return null;
  const slope = row.falls ?? under.falls;
  const plane = (parts.find((part) => part.falls === slope) ?? under).plane;
  const stretch = Math.sqrt(1 + plane.gx * plane.gx + plane.gy * plane.gy);
  const [halfX, halfY] = alongY(slope) ? [row.w / 2, row.l / stretch / 2] : [row.l / stretch / 2, row.w / 2];
  const rect: Box = { minX: row.at.x - halfX, minY: row.at.y - halfY, maxX: row.at.x + halfX, maxY: row.at.y + halfY };
  const ring: Point[] = [{ x: rect.minX, y: rect.minY }, { x: rect.maxX, y: rect.minY }, { x: rect.maxX, y: rect.maxY }, { x: rect.minX, y: rect.maxY }];
  return { ...row, slope, plane, stretch, rect, corners: ring.map((p) => ({ ...p, z: heightOnPlane(plane, p) })) };
}

/** Every roof window, sorted by ID; none under a flat ceiling or with no floor walls (no roof to sit in). */
export const roofWindowViews = memo((doc: Document): readonly RoofWindowView[] => {
  const ids = sortedIds(doc.roofWindows);
  if (ids.length === 0) return [];
  if (roofOf(doc).shape === "flat" || roofBox(doc) === null) return [];
  const { parts } = roofParts(doc);
  return ids.flatMap((id) => {
    const row = doc.roofWindows[id];
    const view = row ? viewOf(row, parts) : null;
    return view ? [view] : [];
  });
});

/**
 * The view a row would have in this drawing, stored or not: a tool's preview (roofwin.17). A row without `falls` takes
 * the slope under its centre, as a placed or moved window does. Null under a flat ceiling or with no floor walls.
 */
export function roofWindowCandidate(doc: Document, row: RoofWindow): RoofWindowView | null {
  if (roofOf(doc).shape === "flat" || roofBox(doc) === null) return null;
  return viewOf(row, roofParts(doc).parts);
}

/** The slope a window centred at p would keep (attic.30): null under a flat ceiling or with no floor walls. */
export function slopeAt(doc: Document, p: Point): Falls | null {
  if (roofOf(doc).shape === "flat" || roofBox(doc) === null) return null;
  return partUnder(roofParts(doc).parts, p)?.falls ?? null;
}

const byId = memo((doc: Document): ReadonlyMap<string, RoofWindowView> => new Map(roofWindowViews(doc).map((v) => [v.id, v])));

/** One roof window's view, or null when there is no such window or no sloped roof. */
export function roofWindowView(doc: Document, id: string): RoofWindowView | null {
  return byId(doc).get(id) ?? null;
}
