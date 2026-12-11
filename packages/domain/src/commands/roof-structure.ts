import { err, ok, type EntityKey } from "@fm/protocol";
import { domainError } from "../errors";
import { CEILING_ID, type Ceiling, type Document } from "../model";
import { diffPatch } from "../patch";
import { roofOf } from "../roof";
import { structureError } from "../roof-structure";
import type { CommandOf, CommandResult } from "./types";

/**
 * Sets or clears the roof's structure (rafters.07), as setRoofCovering sets the covering: only the ceiling row changes,
 * only values out of range are refused, and none of the roof's height or fit checks run, since the members are drawn
 * only. Refused under a flat ceiling, which has no roof.
 */
export function setRoofStructure(doc: Document, cmd: CommandOf<"setRoofStructure">): CommandResult {
  const was = doc.ceilings[CEILING_ID];
  if (!was || roofOf(doc).shape === "flat") return err(domainError("invalidInput", "A flat ceiling has no roof"));
  const bad = cmd.structure ? structureError(cmd.structure) : null;
  if (bad) return err(domainError("invalidInput", bad));
  const deps: EntityKey[] = [{ table: "ceilings", id: CEILING_ID }];
  const row: Ceiling = { ...was };
  if (cmd.structure) row.structure = cmd.structure;
  else delete row.structure;
  const next: Document = { ...doc, ceilings: { [CEILING_ID]: row } };
  return ok({ doc: next, patch: diffPatch(doc, next, deps) });
}
