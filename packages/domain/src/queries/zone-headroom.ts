import type { Point } from "@fm/protocol";
import { convexIntersection, inConvex } from "../geometry";
import { dormerViews, roofBox } from "../roof";
import { lowWithDormers } from "./dormer-headroom";
import { kindOf } from "../kinds";
import type { Document } from "../model";
import { HEADROOM_HEIGHTS, headroomRegion } from "./headroom";
import { isFloor, levelOf } from "./levels";
import { footprintQuad, sizeOf } from "./footprints";
import { placementRange, surfaceTop } from "./vertical";

// Headroom per use (headuse.02, .04): a use zone needs the roof's ceiling a posture's height over its surface, Sit
// 1.50 m for a kind you sit at, Stand 2.00 m for the others: the plan's two headroom lines, so at the floor a zone is
// blocked by the roof exactly when it crosses its line. Floor and platforms only: a loft is for crouching.

export const [SIT_HEADROOM, STAND_HEADROOM] = HEADROOM_HEIGHTS;

/** Metres on the plan: a zone this little past its line still lies inside it, as I28 reads an edge. */
const ON_LINE = 0.001;

/**
 * The kinds you sleep in (headuse.03, .14): they have sit-up room, their top, up to a cap, being the mattress's, and
 * their side zones are Sit. Murphy and sofa beds' tops are a cabinet or a back.
 */
const SIT_UP_KINDS: ReadonlySet<string> = new Set(["bed", "mattress", "liftBed"]);

/**
 * The height over the floor a placement's use zones need the ceiling at: its surface plus its posture's headroom; null
 * on a loft's level, or for an unknown piece. Sit is a kind you sit at, a table or desk with its chairs, or a bed.
 */
export function zoneHeadroom(doc: Document, placementId: string): number | null {
  const p = doc.placements[placementId];
  const object = p ? doc.objects[p.object] : undefined;
  const kind = object ? kindOf(object.kind) : null;
  if (!p || !kind || !isFloor(levelOf(doc, p.deck))) return null;
  const sit = kind.sitAt || kind.aggregate !== null || SIT_UP_KINDS.has(kind.id); // a bed's side: you sit on its edge first (headuse.14)
  return surfaceTop(doc, p.deck) + (sit ? SIT_HEADROOM : STAND_HEADROOM);
}

/** Sit-up room (headuse.03, .10): the head strip's depth, the height over the mattress, and the mattress's top's cap. */
export const SIT_UP_DEPTH = 0.6;
export const SIT_UP_ABOVE = 0.9;
/** Metres over a bed's bottom: where the 3D bed draws a headboarded bed's mattress (legs, frame, mattress). */
const SIT_UP_MATTRESS = 0.55;

/**
 * A bed's sit-up area: the strip across its width, SIT_UP_DEPTH deep from its head (the back edge, where `at` lies);
 * null for a kind you don't sit up in, a bed hung from the ceiling (a lift bed up), or one on a loft.
 */
export function sitUpArea(doc: Document, placementId: string): Point[] | null {
  const p = doc.placements[placementId];
  const object = p ? doc.objects[p.object] : undefined;
  if (!p || !object || !SIT_UP_KINDS.has(object.kind) || object.z[p.config] === "ceiling" || !isFloor(levelOf(doc, p.deck))) return null;
  const size = sizeOf(doc, p);
  return size ? footprintQuad(p.at, size.w, Math.min(SIT_UP_DEPTH, size.d), p.rotation) : null;
}

/** The height over the floor a bed's sit-up area needs the ceiling at: its mattress's top plus SIT_UP_ABOVE; null without one. */
export function sitUpHeadroom(doc: Document, placementId: string): number | null {
  const range = sitUpArea(doc, placementId) ? placementRange(doc, placementId) : null;
  return range ? Math.min(range.top, range.bottom + SIT_UP_MATTRESS) + SIT_UP_ABOVE : null;
}

/**
 * Whether some part of `quad` under the roof lies where its ceiling is lower than `z`: the part inside the walls' box not
 * wholly inside the headroom region. A zone reaching past an outer wall is blocked by that wall, not by the roof.
 */
export function underRoof(doc: Document, quad: readonly Point[], z: number): boolean {
  const box = roofBox(doc);
  if (!box) return false;
  const part = convexIntersection(quad, [{ x: box.minX, y: box.minY }, { x: box.maxX, y: box.minY }, { x: box.maxX, y: box.maxY }, { x: box.minX, y: box.maxY }]);
  if (part.length < 3) return false;
  if (dormerViews(doc).length > 0) return lowWithDormers(doc, part, z, ON_LINE); // dormers.11
  const region = headroomRegion(doc, z);
  return region === null || !part.every((q) => inConvex(q, region, ON_LINE));
}
