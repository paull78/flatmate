import { toMm } from "../format";
import { kindOf } from "../kinds";
import { lowerable } from "../lowering";
import type { Document } from "../model";
import { candidateShape, placementFit, type PlacementCandidate } from "./fit";
import { membersOver } from "./members-over";
import type { Member } from "./roof-members";
import { roomOver } from "./room-over";
import { surfaceTop } from "./vertical";

// A piece that fits lower (fitlower.02): a new hung piece whose elevation doesn't fit where it lands keeps its height and
// takes the highest elevation that does, from the room over it, as lowering takes a height (clarity.06), and from the
// roof's members over it (dropclear.02): a member is the one thing the drop sees that fit doesn't.

/** Where it drops to: the elevation, and the deck that limits it (null: the ceiling), or the member when one does. */
export type Dropped = { z: number; under: string | null; member?: Member["kind"] };

/**
 * The highest elevation at which the candidate fits at its place, keeping its height: the room over it less its
 * height, to the millimetre down, the room ending at the lowest roof member over it, when that is 0 or more and under its elevation, and the piece then fits. Null for a
 * kind that can't be lowered, an elevation of 0 or the ceiling, no room, or another reason it doesn't fit.
 */
export function droppedElevation(doc: Document, c: PlacementCandidate & { kind: string; w: number; d: number; h: number }): Dropped | null {
  const { z } = c;
  if (typeof z !== "number" || z <= 0 || !lowerable(c.kind) || kindOf(c.kind) === null) return null;
  const { ring, parts } = candidateShape(c.kind, c.at, c.w, c.d, c.rotation);
  const { room, under } = roomOver(doc, parts, ring, c.surface);
  const member = membersOver(doc, parts);
  const byMember = member === null ? Infinity : member.z - surfaceTop(doc, c.surface);
  const lower = Math.floor(toMm(Math.min(room, byMember) - c.h) + 1e-6) / 1000;
  if (lower < 0 || lower >= z) return null;
  if (!placementFit(doc, { ...c, z: lower }).fits) return null;
  return member !== null && byMember < room ? { z: lower, under, member: member.kind } : { z: lower, under };
}
