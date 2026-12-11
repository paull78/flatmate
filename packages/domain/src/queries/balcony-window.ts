import type { Point } from "@fm/protocol";
import { assertNever } from "@fm/protocol";
import type { Box } from "../geometry";
import { memo } from "../memo";
import type { Document } from "../model";
import type { Falls } from "../roof";
import { roofWindowType, roofWindowViews, type RoofWindowView } from "./roof-windows";

// A balcony roof window's own geometry (balconywin.02): its clear zone on the floor. Read from `roofWindowViews`, so a
// window the views leave out (no sloped roof) has none.

/** How deep a balcony window's clear zone reaches uphill from under its low edge (balconywin.02): a standing person. */
export const BALCONY_ZONE_DEPTH = 0.9;

/** A box as a counter-clockwise ring from its lowest x and y, as swings and use zones are. */
const ring = (b: Box): Point[] => [{ x: b.minX, y: b.minY }, { x: b.maxX, y: b.minY }, { x: b.maxX, y: b.maxY }, { x: b.minX, y: b.maxY }];

/** The zone's box: the window's width, BALCONY_ZONE_DEPTH from the rectangle's side at the bottom of its fall, uphill. */
function zoneBox(r: Box, slope: Falls): Box {
  const d = BALCONY_ZONE_DEPTH;
  switch (slope) {
    case "-y": return { ...r, maxY: r.minY + d };
    case "+y": return { ...r, minY: r.maxY - d };
    case "-x": return { ...r, maxX: r.minX + d };
    case "+x": return { ...r, minX: r.maxX - d };
    default: return assertNever(slope);
  }
}

/** How far up a balcony window its lower sash reaches, as a share of its length: where its two sashes meet (AC-10). */
export const BALCONY_LOWER_SHARE = 0.45;

type Segment = readonly [Point, Point];
/** A balcony window's three lines across its width, on the plan: its low edge, its high edge, and where its sashes meet. */
export type BalconyLines = { low: Segment; high: Segment; meet: Segment };

/** The line across a rectangle at a share of its run from its low side, for a fall: the edges at 0 and 1. */
function across(r: Box, slope: Falls, share: number): Segment {
  switch (slope) {
    case "-y": { const y = r.minY + share * (r.maxY - r.minY); return [{ x: r.minX, y }, { x: r.maxX, y }]; }
    case "+y": { const y = r.maxY - share * (r.maxY - r.minY); return [{ x: r.minX, y }, { x: r.maxX, y }]; }
    case "-x": { const x = r.minX + share * (r.maxX - r.minX); return [{ x, y: r.minY }, { x, y: r.maxY }]; }
    case "+x": { const x = r.maxX - share * (r.maxX - r.minX); return [{ x, y: r.minY }, { x, y: r.maxY }]; }
    default: return assertNever(slope);
  }
}

/**
 * A balcony window's lines across its width (balconywin.07), each from the same side to the same side: the low edge
 * (the lower sash's hinge), the high edge (the top sash's), and where the sashes meet, BALCONY_LOWER_SHARE of the plan
 * length up from the low edge. Null for a plain window. The plan and 3D both read them.
 */
export function balconyLines(v: RoofWindowView): BalconyLines | null {
  if (roofWindowType(v) !== "balcony") return null;
  return { low: across(v.rect, v.slope, 0), high: across(v.rect, v.slope, 1), meet: across(v.rect, v.slope, BALCONY_LOWER_SHARE) };
}

/** Where a balcony window's two sashes meet, on the plan, across its rectangle's full width; null for a plain window. */
export const balconySashLine = (v: RoofWindowView): Segment | null => balconyLines(v)?.meet ?? null;

/** The zone of one window's view, or null for a plain window. */
const zoneOf = (v: RoofWindowView): readonly Point[] | null => (roofWindowType(v) === "balcony" ? ring(zoneBox(v.rect, v.slope)) : null);

/** Every balcony window's clear zone, by window ID, sorted by ID. Shared and read-only. */
export const balconyZones = memo((doc: Document): ReadonlyMap<string, readonly Point[]> => {
  const out = new Map<string, readonly Point[]>();
  for (const v of roofWindowViews(doc)) {
    const zone = zoneOf(v);
    if (zone) out.set(v.id, zone);
  }
  return out;
});

/** One window's clear zone, or null for a plain window, a missing one, or no sloped roof. */
export function balconyZone(doc: Document, id: string): readonly Point[] | null {
  return balconyZones(doc).get(id) ?? null;
}
