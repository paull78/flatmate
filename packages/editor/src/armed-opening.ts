import { DEFAULT_OPENING_KIND, roofOf, type Document, type RoofWindowType } from "@fm/domain";
import type { ArmedOpening } from "./types";

// What the Opening tool places (roofwin.02, .17): an opening kind, or a roof window of a type (balconywin AC-06), which
// is a choice of the tool and not a row of OPENING_KINDS, so no wall opening can take it. One function says what is
// armed, so the tool and the picker never disagree.

/** The Opening tool's choice for a roof window. */
export const ROOF_WINDOW_CHOICE = "roofWindow";
/** The Opening tool's choice for a balcony roof window. */
export const BALCONY_ROOF_WINDOW_CHOICE = "balconyRoofWindow";
/** The Opening tool's choice for a dormer (dormers.09). */
export const DORMER_CHOICE = "dormer";
export type { ArmedOpening } from "./types";

/** The roof window type a choice places, or null for a wall opening's kind. */
export function roofWindowChoice(armed: ArmedOpening): RoofWindowType | null {
  if (armed === ROOF_WINDOW_CHOICE) return "plain";
  return armed === BALCONY_ROOF_WINDOW_CHOICE ? "balcony" : null;
}

/** Whether a choice goes on the roof (a roof window or a dormer), not on a wall. */
export const onRoof = (armed: ArmedOpening): boolean => roofWindowChoice(armed) !== null || armed === DORMER_CHOICE;

/** What the tool places in this drawing: a roof window or a dormer falls back to the default kind under a flat ceiling. */
export function armedOpening(doc: Document | null, armed: ArmedOpening): ArmedOpening {
  if (!onRoof(armed)) return armed;
  return doc !== null && roofOf(doc).shape !== "flat" ? armed : DEFAULT_OPENING_KIND;
}
