import { err } from "@fm/protocol";
import type { EntityKey } from "@fm/protocol";
import { domainError } from "../errors";
import { CEILING_ID, type Document, type RoofWindow } from "../model";
import { roundMm } from "../queries/footprints";
import { ROOF_WINDOW_TYPES, roofWindowType, slopeAt, type RoofWindowType } from "../queries/roof-windows";
import { isFiniteNumber, isValidId } from "../shape";
import { newRoofWindowId } from "./created-ids";
import { finish, key, validPoint } from "./object-helpers";
import { MAX_OP_ID_LENGTH, opIdUsed } from "./op-ids";
import type { CommandOf, CommandResult } from "./types";

// A roof window's commands (roofwin.03, .14): plan coordinates and sizes in, rounded to the millimetre; I28
// (validateDocument) makes every refusal of a well-formed value. Deleting one is deleteEntities.

/**
 * A roof window's rule reads the roof and the walls' box, but the window depends on the ceiling row only: a concurrent
 * wall edit that breaks the rule with it is caught by the server's whole-document check (roofwin.14).
 */
const deps = (id: string): EntityKey[] => [key("roofWindows", id), key("ceilings", CEILING_ID)];

/** The size given, to the millimetre, or null. */
const cleanSize = (v: unknown): number | null => (isFiniteNumber(v) ? roundMm(v) : null);

/** The type given: plain, balcony, or null for anything else (a command off the wire is not checked by its type). */
const cleanType = (v: unknown): RoofWindowType | null => ROOF_WINDOW_TYPES.find((t) => t === v) ?? null;

/**
 * The row with the slope under its centre stored as the one it keeps (attic.30); no key under a flat ceiling or with no
 * walls, where I28 refuses it anyway. Re-derived on every move or resize: a size change keeps the centre in its part.
 * Plain is no `type` key (balconywin.04).
 */
function keeping(doc: Document, row: Omit<RoofWindow, "falls" | "type">, type: RoofWindowType): RoofWindow {
  const falls = slopeAt(doc, row.at);
  const kept: RoofWindow = falls === null ? row : { ...row, falls };
  return type === "balcony" ? { ...kept, type } : kept;
}

/** Adds a roof window `${opId}/r0`: its centre `at` on the plan, `w` across its slope and `l` along it. */
export function addRoofWindow(doc: Document, cmd: CommandOf<"addRoofWindow">): CommandResult {
  if (!isValidId(cmd.opId) || cmd.opId.length > MAX_OP_ID_LENGTH) return err(domainError("invalidInput", "Invalid operation ID"));
  if (opIdUsed(doc, cmd.opId)) return err(domainError("invalidInput", "Operation ID already used"));
  if (!validPoint(cmd.at)) return err(domainError("invalidInput", "Invalid position"));
  const w = cleanSize(cmd.w);
  const l = cleanSize(cmd.l);
  if (w === null || l === null) return err(domainError("invalidInput", "Invalid size"));
  const type = cmd.windowType === undefined ? "plain" : cleanType(cmd.windowType);
  if (type === null) return err(domainError("invalidInput", "Invalid type"));
  const row = keeping(doc, { id: newRoofWindowId(cmd.opId), at: { x: roundMm(cmd.at.x), y: roundMm(cmd.at.y) }, w, l }, type);
  return finish(doc, { ...doc, roofWindows: { ...doc.roofWindows, [row.id]: row } }, deps(row.id));
}

/** Moves or resizes a roof window; the fields not given keep their values. */
export function setRoofWindow(doc: Document, cmd: CommandOf<"setRoofWindow">): CommandResult {
  const row = isValidId(cmd.id) ? doc.roofWindows[cmd.id] : undefined;
  if (!row) return err(domainError("notFound", "Roof window not found"));
  if (cmd.at !== undefined && !validPoint(cmd.at)) return err(domainError("invalidInput", "Invalid position"));
  const w = cmd.w === undefined ? row.w : cleanSize(cmd.w);
  const l = cmd.l === undefined ? row.l : cleanSize(cmd.l);
  if (w === null || l === null) return err(domainError("invalidInput", "Invalid size"));
  const type = cmd.windowType === undefined ? roofWindowType(row) : cleanType(cmd.windowType);
  if (type === null) return err(domainError("invalidInput", "Invalid type"));
  const at = cmd.at === undefined ? row.at : { x: roundMm(cmd.at.x), y: roundMm(cmd.at.y) };
  return finish(doc, { ...doc, roofWindows: { ...doc.roofWindows, [row.id]: keeping(doc, { id: row.id, at, w, l }, type) } }, deps(row.id));
}
