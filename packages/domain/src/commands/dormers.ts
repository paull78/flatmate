import { err } from "@fm/protocol";
import type { EntityKey } from "@fm/protocol";
import { domainError } from "../errors";
import { CEILING_ID, type Document, type Dormer } from "../model";
import { roundMm } from "../queries/footprints";
import { defaultDormerHeight, DORMER_PITCH, dormerView } from "../queries/dormers";
import { dormerOpenings, frontWalls, offsetPerMetre } from "../dormers";
import { FALLS } from "../roof-shapes";
import { isFiniteNumber, isValidId } from "../shape";
import { newDormerId } from "./created-ids";
import { finish, key } from "./object-helpers";
import { MAX_OP_ID_LENGTH, opIdUsed } from "./op-ids";
import type { CommandOf, CommandResult } from "./types";

// A dormer's commands (dormers.05): the front's centre along its eave, its width and its front's top to the
// millimetre, its pitch to a tenth of a degree; I29 (validateDocument) makes every refusal of a well-formed value.
// Deleting one is deleteEntities.

/**
 * The dormer, the ceiling row it sits in and the full walls under its front, as the edit leaves them (dormers.09): a
 * concurrent edit to any of them conflicts; anything else I29 reads is the server's whole-document check (roofwin.14).
 */
function deps(next: Document, id: string): EntityKey[] {
  const view = dormerView(next, id);
  const walls = view ? [...new Set(frontWalls(next, view).map((w) => w.id))].sort().map((w) => key("walls", w)) : [];
  return [key("dormers", id), key("ceilings", CEILING_ID), ...walls];
}

const cleanMm = (v: unknown): number | null => (isFiniteNumber(v) ? roundMm(v) : null);
const cleanPitch = (v: unknown): number | null => (isFiniteNumber(v) ? Math.round(v * 10) / 10 : null);

/** Adds a dormer `${opId}/m0` on the slope `falls`, its front centred at `at` along that eave. */
export function addDormer(doc: Document, cmd: CommandOf<"addDormer">): CommandResult {
  if (!isValidId(cmd.opId) || cmd.opId.length > MAX_OP_ID_LENGTH) return err(domainError("invalidInput", "Invalid operation ID"));
  if (opIdUsed(doc, cmd.opId)) return err(domainError("invalidInput", "Operation ID already used"));
  const falls = FALLS.find((f) => f === cmd.falls);
  if (falls === undefined) return err(domainError("invalidInput", "Invalid slope"));
  const at = cleanMm(cmd.at);
  if (at === null) return err(domainError("invalidInput", "Invalid position"));
  const w = cleanMm(cmd.w);
  const height = cmd.height === undefined ? defaultDormerHeight(doc, falls) : cleanMm(cmd.height);
  if (w === null || height === null) return err(domainError("invalidInput", "Invalid size"));
  const pitch = cmd.pitch === undefined ? DORMER_PITCH : cleanPitch(cmd.pitch);
  if (pitch === null) return err(domainError("invalidInput", "Invalid pitch"));
  const row: Dormer = { id: newDormerId(cmd.opId), falls, at, w, height, pitch };
  const next = { ...doc, dormers: { ...doc.dormers, [row.id]: row } };
  return finish(doc, next, deps(next, row.id));
}

/** Moves a dormer along its eave or changes its width, front or pitch; the fields not given keep their values. */
export function setDormer(doc: Document, cmd: CommandOf<"setDormer">): CommandResult {
  const row = isValidId(cmd.id) ? doc.dormers[cmd.id] : undefined;
  if (!row) return err(domainError("notFound", "Dormer not found"));
  const at = cmd.at === undefined ? row.at : cleanMm(cmd.at);
  if (at === null) return err(domainError("invalidInput", "Invalid position"));
  const w = cmd.w === undefined ? row.w : cleanMm(cmd.w);
  const height = cmd.height === undefined ? row.height : cleanMm(cmd.height);
  if (w === null || height === null) return err(domainError("invalidInput", "Invalid size"));
  const pitch = cmd.pitch === undefined ? row.pitch : cleanPitch(cmd.pitch);
  if (pitch === null) return err(domainError("invalidInput", "Invalid pitch"));
  const next = { ...doc, dormers: { ...doc.dormers, [row.id]: { ...row, at, w, height, pitch } }, openings: carried(doc, row.id, at - row.at) };
  const moved = Object.keys(next.openings).filter((o) => next.openings[o] !== doc.openings[o]).map((o) => key("openings", o));
  return finish(doc, next, [...deps(next, row.id), ...moved]);
}

/** The openings with a dormer's own shifted along their walls by its move along the eave (dormers.08, .17). */
function carried(doc: Document, id: string, by: number): Document["openings"] {
  const view = dormerView(doc, id);
  if (by === 0 || !view) return doc.openings;
  const openings = { ...doc.openings };
  for (const o of dormerOpenings(doc, id).map((oid) => doc.openings[oid])) {
    const sign = o ? offsetPerMetre(doc, view, o.wall) : null;
    if (o && sign !== null) openings[o.id] = { ...o, offset: roundMm(o.offset + sign * by) };
  }
  return openings;
}
