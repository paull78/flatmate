import type { EntityKey } from "@fm/protocol";
import { MESSAGES, type Violation } from "./errors";
import { EPS, inSizeRange, type Document } from "./model";
import { ROOF_WINDOW_SIZES } from "./presets";
import { roofWindowViews, type RoofWindowView } from "./queries/roof-windows";
import { roofBox, roofOf } from "./roof";

// I28, where a roof window may be (roofwin.04, .19): the ceiling is a shed or a gable; its sizes are within the limits;
// it lies inside the walls' box (never on the overhang); on a gable within one slope; it overlaps no other. One line
// per clause whatever edit broke it, and the clauses come in that order, so the first broken one names the refusal.
// None names a window: a person never sees its ID. With no rows it checks nothing, so a drawing without roof windows
// costs what it did (roofs.27).

const windowKey = (id: string): EntityKey => ({ table: "roofWindows", id });
const CEILING = { table: "ceilings", id: "ceiling" } as const satisfies EntityKey;

/**
 * A side within 1 mm of the box's edge, the ridge or another window's side is on it (as holes, I22); a full millimetre
 * past it is not. Along the slope the plan length is l × cos(pitch), never a whole millimetre, so flush needs this.
 */
const TOUCH = EPS - 1e-9;

/** How far a window's rectangle reaches past the box, or 0. */
function pastBox(v: RoofWindowView, box: { minX: number; minY: number; maxX: number; maxY: number }): number {
  return Math.max(0, box.minX - v.rect.minX, box.minY - v.rect.minY, v.rect.maxX - box.maxX, v.rect.maxY - box.maxY);
}

/** On a gable, how far a window reaches past the ridge into the other slope, or 0. */
function pastRidge(v: RoofWindowView, ridge: number): number {
  switch (v.slope) {
    case "-y": return Math.max(0, v.rect.maxY - ridge);
    case "+y": return Math.max(0, ridge - v.rect.minY);
    case "-x": return Math.max(0, v.rect.maxX - ridge);
    case "+x": return Math.max(0, ridge - v.rect.minX);
  }
}

/** How deep two windows' rectangles overlap (the smaller of the two spans), or 0 when they are apart or touch. */
function overlapDepth(a: RoofWindowView, b: RoofWindowView): number {
  const x = Math.min(a.rect.maxX, b.rect.maxX) - Math.max(a.rect.minX, b.rect.minX);
  const y = Math.min(a.rect.maxY, b.rect.maxY) - Math.max(a.rect.minY, b.rect.minY);
  return Math.max(0, Math.min(x, y));
}

/** I28 for every roof window, clause by clause; each overlapping pair once. */
export function roofWindowViolations(doc: Document): Violation[] {
  const ids = Object.keys(doc.roofWindows).sort();
  if (ids.length === 0) return [];
  const roof = roofOf(doc);
  if (roof.shape === "flat") return ids.map((id) => ({ invariant: "I28", message: MESSAGES.roofWindowFlat, entities: [windowKey(id), CEILING] }));
  const box = roofBox(doc);
  if (!box) return ids.map((id) => ({ invariant: "I28", message: MESSAGES.roofWindowBox, entities: [windowKey(id)] }));
  const views = roofWindowViews(doc);
  const sizes: Violation[] = [];
  const outside: Violation[] = [];
  const across: Violation[] = [];
  const overlaps: Violation[] = [];
  const alongY = roof.falls === "-y" || roof.falls === "+y";
  const ridge = alongY ? (box.minY + box.maxY) / 2 : (box.minX + box.maxX) / 2;
  views.forEach((v, i) => {
    const one = (message: string): Violation => ({ invariant: "I28", message, entities: [windowKey(v.id), CEILING] });
    if (!inSizeRange(v.w, ROOF_WINDOW_SIZES.w) || !inSizeRange(v.l, ROOF_WINDOW_SIZES.l)) {
      sizes.push(one(MESSAGES.roofWindowSizes));
      return;
    }
    if (pastBox(v, box) > TOUCH) outside.push(one(MESSAGES.roofWindowBox));
    if (roof.shape === "gable" && pastRidge(v, ridge) > TOUCH) across.push(one(MESSAGES.roofWindowSlope));
    for (const other of views.slice(i + 1)) {
      if (overlapDepth(v, other) > TOUCH) overlaps.push({ invariant: "I28", message: MESSAGES.roofWindowsOverlap, entities: [windowKey(v.id), windowKey(other.id)] });
    }
  });
  return [...sizes, ...outside, ...across, ...overlaps];
}
