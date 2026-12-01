import { DEFAULT_OPENING_KIND, roofOf, type Document } from "@fm/domain";
import type { ArmedOpening } from "./types";

// What the Opening tool places (roofwin.02, .17): an opening kind, or a roof window, which is a choice of the tool and
// not a row of OPENING_KINDS, so no wall opening can take it. One function says what is armed, so the tool and the
// picker never disagree.

/** The Opening tool's choice for a roof window. */
export const ROOF_WINDOW_CHOICE = "roofWindow";
export type { ArmedOpening } from "./types";

/** What the tool places in this drawing: the roof window falls back to the default kind under a flat ceiling. */
export function armedOpening(doc: Document | null, armed: ArmedOpening): ArmedOpening {
  if (armed !== ROOF_WINDOW_CHOICE) return armed;
  return doc !== null && roofOf(doc).shape !== "flat" ? armed : DEFAULT_OPENING_KIND;
}
