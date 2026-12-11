import type { EntityKey } from "@fm/protocol";
import type { Violation } from "./errors";
import { GUARD_HEIGHT_TEXT, isGuardHeight, type Document } from "./model";
import { fromBelowOf } from "./stair-below";

// A stair from below's heights, after any edit (atticstair.27): its height is its guard's, 0.30 to 1.10 m, and it lies
// on its floor. A size or elevation edit, from a person or from Claude, is refused like setStairBelow's.

export const ON_FLOOR_TEXT = "A Stair from below lies on its floor: its elevation stays 0.00";

export function stairBelowViolations(doc: Document): Violation[] {
  const out: Violation[] = [];
  for (const id of Object.keys(doc.objects).sort()) {
    const object = doc.objects[id];
    if (!object || fromBelowOf(object.kind) === null) continue;
    const entities: EntityKey[] = [{ table: "objects", id }];
    if (Object.values(object.h).some((h) => !isGuardHeight(h))) out.push({ invariant: "I18", message: GUARD_HEIGHT_TEXT, entities });
    if (Object.values(object.z).some((z) => z !== 0)) out.push({ invariant: "I18", message: ON_FLOOR_TEXT, entities });
  }
  return out;
}
