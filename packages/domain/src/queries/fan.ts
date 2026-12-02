import type { Point } from "@fm/protocol";
import { kindOf } from "../kinds";
import { EPS, type Document } from "../model";
import { placedPiece } from "../shapes";
import { footprintQuad, quadCentre } from "./footprints";
import { rangeOf, surfaceTop, type Range } from "./vertical";

// The fan rule (I27; lights.06, .15): a ceiling fan's bottom is at least FAN_HEADROOM above the top of the surface it
// stands on, one constant read where a kind's `light` is "fan". The refusal names the kind's presets that would keep it
// at the same place, worked out from the presets table so a renamed preset can't make the text wrong.

/** m: the least height of a fan's blades above what it stands on: Australia's 2.1 m, close to the US 7 ft. */
export const FAN_HEADROOM = 2.1;

/** Whether a kind's pieces keep the fan rule: its light family is "fan". */
export const isFan = (kind: string): boolean => kindOf(kind)?.light === "fan";

/** How far a range's bottom is above `surface`'s top. */
export const headroomOf = (doc: Document, range: Range, surface: string | null): number => range.bottom - surfaceTop(doc, surface);

/** Whether a range on `surface` keeps the fan rule. */
export const fanClear = (doc: Document, range: Range, surface: string | null): boolean => headroomOf(doc, range, surface) >= FAN_HEADROOM - EPS;

/**
 * The names of `kind`'s presets that keep the fan rule centred on `centre` at `rotation` on `surface`, in the table's
 * order: each preset's own footprint, hung as it hangs.
 */
export function fittingFanPresets(doc: Document, kind: string, centre: Point, rotation: number, surface: string | null): string[] {
  return (kindOf(kind)?.presets ?? []).flatMap((p) => {
    const config = Object.keys(p.d)[0];
    const d = config === undefined ? undefined : p.d[config];
    const h = config === undefined ? undefined : p.h?.[config];
    const z = config === undefined ? undefined : p.z?.[config];
    if (d === undefined || h === undefined || z === undefined) return [];
    // The preset's footprint anchored so its centre stays where the fan's is.
    const offset = quadCentre(footprintQuad({ x: 0, y: 0 }, p.w, d, rotation)) ?? { x: 0, y: 0 };
    const ring = placedPiece(kind, { x: centre.x - offset.x, y: centre.y - offset.y }, p.w, d, rotation).outline;
    return fanClear(doc, rangeOf(doc, kind, { h, z }, ring, surface), surface) ? [p.id] : [];
  });
}
