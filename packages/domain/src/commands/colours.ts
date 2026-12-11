import { err, ok } from "@fm/protocol";
import type { EntityKey } from "@fm/protocol";
import { colourRefusal, withoutColour } from "../colours";
import { domainError } from "../errors";
import type { Document } from "../model";
import { diffPatch } from "../patch";
import { isValidId } from "../shape";
import { key } from "./object-helpers";
import type { CommandOf, CommandResult } from "./types";

/**
 * Sets or clears the colour of several objects, all or none (colours.09): each kind must take a colour (colours.11). One
 * object put each; the selection blue is refused by the editor, which builds the command (colours.10).
 */
export function setObjectColour(doc: Document, cmd: CommandOf<"setObjectColour">): CommandResult {
  if (cmd.objectIds.length === 0) return err(domainError("invalidInput", "No object given"));
  const objects = { ...doc.objects };
  const deps: EntityKey[] = [];
  for (const id of cmd.objectIds) {
    const object = isValidId(id) ? doc.objects[id] : undefined;
    if (!object) return err(domainError("notFound", "Object not found"));
    if (cmd.colour !== null) {
      const refused = colourRefusal(object.kind, cmd.colour);
      if (refused !== null) return err(domainError("invalidInput", refused));
    }
    deps.push(key("objects", object.id));
    objects[object.id] = cmd.colour === null ? withoutColour(object) : { ...object, colour: cmd.colour };
  }
  // A colour takes part only in I8, shape-checked above, like a name.
  const next: Document = { ...doc, objects };
  return ok({ doc: next, patch: diffPatch(doc, next, deps) });
}
