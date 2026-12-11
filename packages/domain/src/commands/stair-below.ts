import { err } from "@fm/protocol";
import { domainError } from "../errors";
import { roundMm } from "../queries/footprints";
import { GUARD_HEIGHT_TEXT, isGuardHeight, type Document } from "../model";
import { isFiniteNumber, isValidId } from "../shape";
import { NOT_BELOW_TEXT, patchedBelowGuard } from "../stair-below";
import { finish, key, placementsOf } from "./object-helpers";
import type { CommandOf, CommandResult } from "./types";

/**
 * Sets a stair from below's guard (atticstair.03, .12): its kind for every side, each side on or off, and its height,
 * which is the object's own `h` in every configuration, so the overlap rule reads it. One object put; validated whole,
 * so a taller guard under something is refused like any taller piece.
 */
export function setStairBelow(doc: Document, cmd: CommandOf<"setStairBelow">): CommandResult {
  const object = isValidId(cmd.objectId) ? doc.objects[cmd.objectId] : undefined;
  if (!object) return err(domainError("notFound", "Object not found"));
  if (object.belowGuard === undefined) return err(domainError("invalidInput", NOT_BELOW_TEXT));
  const guard = patchedBelowGuard(object.belowGuard, cmd.guard?.kind, cmd.sides);
  if (typeof guard === "string") return err(domainError("invalidInput", guard));
  const height: unknown = cmd.guard?.height;
  if (height !== undefined && !(isFiniteNumber(height) && isGuardHeight(roundMm(height)))) return err(domainError("invalidInput", GUARD_HEIGHT_TEXT));
  const h = isFiniteNumber(height) ? Object.fromEntries(Object.keys(object.h).map((c) => [c, roundMm(height)])) : object.h;
  const next: Document = { ...doc, objects: { ...doc.objects, [object.id]: { ...object, belowGuard: guard, h } } };
  return finish(doc, next, [key("objects", object.id), ...placementsOf(doc, object.id).map((id) => key("placements", id))]);
}
