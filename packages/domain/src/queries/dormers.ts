import type { Document, Dormer } from "../model";
import { frontOf } from "../dormer-geometry";
import { heightOnPlane } from "../planes";
import { dormerViews, roofBox, roofParts, type Falls } from "../roof";
import type { DormerView } from "../dormer-geometry";

// Dormers as every reader sees them (dormers.05, .06): `dormerViews` (built in the roof module, which reads them for
// every ceiling height) is the one place a row becomes its front on the walls' box, its plane, its depth and its
// rectangle. Cached by document identity and shared, so read-only.

export { dormerViews };
export type { DormerView };

/** One dormer's view, or null. */
export const dormerView = (doc: Document, id: string): DormerView | null => dormerViews(doc).find((v) => v.id === id) ?? null;

/** The view a row not yet in the drawing would have, for a ghost (dormers.10), as roofWindowCandidate is for roof windows. */
export const dormerCandidate = (doc: Document, row: Dormer): DormerView | null => dormerView({ ...doc, dormers: { ...doc.dormers, [row.id]: row } }, row.id);

/** The defaults (dormers.10): 1.60 m wide, the front at 2.20 m or 0.30 m above the slope's eave if higher, 5°. */
export const DORMER_HEIGHT = 2.2;
export const DORMER_RISE = 0.3;
export const DORMER_PITCH = 5;
export const DORMER_WIDTH = 1.6;

/** The default front's height on a slope: 2.20 m, or the eave plus 0.30 m when that is higher. */
export function defaultDormerHeight(doc: Document, falls: Falls): number {
  const box = roofBox(doc);
  const part = roofParts(doc).parts.find((p) => p.falls === falls);
  if (!box || !part) return DORMER_HEIGHT;
  const centre = falls === "-y" || falls === "+y" ? (box.minX + box.maxX) / 2 : (box.minY + box.maxY) / 2;
  const [a] = frontOf(falls, centre, 0, box);
  return Math.max(DORMER_HEIGHT, Math.round((heightOnPlane(part.plane, a) + DORMER_RISE) * 1000) / 1000);
}
