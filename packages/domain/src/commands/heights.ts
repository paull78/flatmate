import { err, ok, type Result } from "@fm/protocol";
import type { EntityKey } from "@fm/protocol";
import { MESSAGES, domainError, topologyMessage, type DomainError } from "../errors";
import { CEILING_ID, EPS, type Ceiling, type Document } from "../model";
import { MIN_CEILING, MIN_RIDGE } from "../ceiling";
import { metres, shown } from "../format";
import { sameFinish } from "../finishes";
import { outsideFields } from "../wall-defaults";
import { checkedFinish } from "./labels";
import { ENDS, FALLS, ROOF_SHAPES, type Falls } from "../roof-shapes";
import { MAX_PITCH, MIN_PITCH, highSide, roofBox, roofOf, solveRoof, type Roof } from "../roof";
import { diffPatch } from "../patch";
import { roundMm } from "../queries/footprints";
import { isFiniteNumber, isValidId } from "../shape";
import { validateDocument } from "../validate";
import { lockWall } from "./column-lock";
import type { CommandOf, CommandResult } from "./types";

// Wall tops and the ceiling (heights.10, .11). Each result is validated: I17 bounds a half wall, a flat ceiling and a
// slope's eave (attic.05, .36), I12 keeps openings off walls lower than 2.00 m (decks.17), and fit (I10, I11, I17)
// refuses a wall or ceiling that meets a piece. A roof edit is also refused when it leaves the ridge or high wall under
// 1.00 m and lower than it was (attic.22): a check on the edit, not an invariant, so wall edits never meet it.

function finish(doc: Document, next: Document, deps: EntityKey[]): CommandResult {
  const valid = validateDocument(next);
  if (!valid.ok) return err(domainError("invalid", topologyMessage(valid.error), valid.error));
  return ok({ doc: next, patch: diffPatch(doc, next, deps) });
}

/**
 * Sets a wall's top: a half wall's height above its base (kept to the millimetre) or "ceiling"; a deck as top is a free
 * column's only (pillars.23). Depends on the wall only.
 */
export function setWallTop(doc: Document, cmd: CommandOf<"setWallTop">): CommandResult {
  const wall = isValidId(cmd.wallId) ? doc.walls[cmd.wallId] : undefined;
  if (!wall) return err(domainError("notFound", "Wall not found"));
  const locked = lockWall(doc, wall.id); // pillars.22
  if (locked) return err(locked);
  const top: unknown = cmd.top; // MCP and the editor build commands from JSON
  if (isValidId(top) && Object.hasOwn(doc.decks, top)) return err(domainError("invalidInput", MESSAGES.onlyColumnsReachDecks));
  if (top !== "ceiling" && !isFiniteNumber(top)) return err(domainError("invalidInput", "Invalid height"));
  const value = top === "ceiling" ? top : roundMm(top);
  const deps: EntityKey[] = [{ table: "walls", id: wall.id }];
  if (wall.top === value) return ok({ doc, patch: diffPatch(doc, doc, deps) });
  return finish(doc, { ...doc, walls: { ...doc.walls, [wall.id]: { ...wall, top: value } } }, deps);
}

/**
 * Sets the ceiling's height, kept to the millimetre, writing the one row (created the first time). Every wall and
 * placement may change range with it, so the command depends on all of them: a concurrent edit to any conflicts.
 * Refused when a slope over walls would leave its ridge or high wall under 1.00 m and lower than before (attic.22).
 */
export function setCeiling(doc: Document, cmd: CommandOf<"setCeiling">): CommandResult {
  const next = nextCeiling(doc, cmd);
  if (!next.ok) return next;
  const deps: EntityKey[] = [
    { table: "ceilings", id: CEILING_ID },
    ...Object.keys(doc.walls).map((id): EntityKey => ({ table: "walls", id })),
    ...Object.keys(doc.placements).map((id): EntityKey => ({ table: "placements", id })),
  ];
  // A drawing with no row yet is flat at the default height: setting that changes nothing (knownbugs AC-05).
  const before: Ceiling = doc.ceilings[CEILING_ID] ?? { id: CEILING_ID, height: roofOf(doc).height };
  if (sameCeiling(before, next.value)) return ok({ doc, patch: diffPatch(doc, doc, deps) });
  const after: Document = { ...doc, ceilings: { [CEILING_ID]: next.value } };
  const low = lowRidge(doc, after);
  if (low) return err(low);
  return finish(doc, after, deps);
}

/**
 * The refusal of a roof edit that leaves the ridge or high wall under MIN_RIDGE and lower than it was (attic.22), on
 * the same walls' box before and after; null with no walls (no box, no ridge: attic.09) or a flat ceiling.
 */
function lowRidge(doc: Document, next: Document): DomainError | null {
  const roof = roofOf(next);
  if (roof.shape === "flat" || roofBox(doc) === null) return null;
  const top = highSide(next);
  if (top >= MIN_RIDGE - EPS || top >= highSide(doc) - EPS) return null;
  const said = shown(top) === metres(MIN_RIDGE) ? shown(top, 3) : shown(top); // 0.995 to 0.999 would read "1.00"
  return domainError("invalidInput", `The roof's ${roof.shape === "shed" ? "high wall" : "ridge"} would be ${said} m; it must be at least ${metres(MIN_RIDGE)} m`);
}

const sameCeiling = (a: Ceiling, b: Ceiling): boolean => sameFinish(a.covering ?? null, b.covering ?? null) &&
  a.height === b.height && a.shape === b.shape && a.pitch === b.pitch && a.falls === b.falls && a.overhang === b.overhang && a.ends === b.ends;

/** The direction a first Shed or Gable starts from: falling across the box's shorter span, toward −y or −x (roofs.15). */
function fallsFromBox(doc: Document): Falls {
  const box = roofBox(doc);
  return box && box.maxY - box.minY > box.maxX - box.minX ? "-x" : "-y";
}

/**
 * The row after a setCeiling: what isn't given stays (roofs.20); a first slope takes its direction from the box and the
 * default pitch. Through the roof's edit rule (roofs.03, attic.07, .23): a high side solves the pitch from the low side
 * (needing the walls), never with a pitch; a height alone on a slope over walls keeps the high side and solves the
 * pitch, refused out of range or at the ridge; a height with anything else, or with no walls, keeps the pitch.
 */
function nextCeiling(doc: Document, cmd: CommandOf<"setCeiling">): Result<Ceiling, DomainError> {
  const { height, shape, pitch, highSide, falls, overhang, ends } = cmd; // MCP and the editor build commands from JSON
  for (const v of [height, pitch, highSide, overhang]) if (v !== undefined && !isFiniteNumber(v)) return err(domainError("invalidInput", "Invalid height"));
  if (shape !== undefined && !ROOF_SHAPES.some((s) => s === shape)) return err(domainError("invalidInput", "Invalid roof shape"));
  if (falls !== undefined && !FALLS.some((f) => f === falls)) return err(domainError("invalidInput", "Invalid roof direction"));
  if (ends !== undefined && !ENDS.some((e) => e === ends)) return err(domainError("invalidInput", "Invalid roof ends"));
  if (pitch !== undefined && highSide !== undefined) return err(domainError("invalidInput", "Give the pitch or the high side, not both"));
  const was = doc.ceilings[CEILING_ID];
  const roof = roofOf(doc);
  const newShape = shape ?? roof.shape;
  if (newShape === "flat" && roof.shape !== "flat" && height === undefined && roof.height < MIN_CEILING) { // attic.06, .31
    return err(domainError("invalidInput", `A flat ceiling is at least ${metres(MIN_CEILING)} m: raise the eaves first`));
  }
  const firstSlope = newShape !== "flat" && (was?.shape ?? "flat") === "flat" && was?.falls === undefined;
  // The roof being set, its new ends included, so a high side given with them is solved for it (attic.31).
  const base = { ...roof, shape: newShape, height: height ?? roof.height, falls: falls ?? (firstSlope ? fallsFromBox(doc) : roof.falls), ends: ends ?? roof.ends };
  const box = roofBox(doc);
  let solved = { height: base.height, pitch: pitch ?? roof.pitch };
  if (highSide !== undefined) {
    if (newShape === "flat") return err(domainError("invalidInput", "A flat ceiling has no high side"));
    const r = solveRoof(base, box, { highSide });
    if (!r) return err(domainError("invalidInput", "Draw the walls first: the ridge is measured over them"));
    solved = r;
  } else if (height !== undefined && roof.shape !== "flat" && box && heightAlone(cmd)) {
    const eave = solveRoof(roof, box, { height: roundMm(height) }); // rounded first: the stored eave and the kept ridge agree
    if (eave) {
      const refused = eaveRefusal(doc, eave.pitch);
      if (refused) return err(refused);
      solved = eave;
    }
  }
  const kept = ends ?? was?.ends; // never "gables" written on a row without ends: a no-op edit stays one
  const row: Ceiling = { // the covering, the structure and the ends kept while flat (attic.24, rafters.06), and the outside walls' default (inherit.07)
    id: CEILING_ID, height: roundMm(solved.height), ...(was?.covering ? { covering: was.covering } : {}), ...(was?.structure ? { structure: was.structure } : {}), ...(kept ? { ends: kept } : {}), ...outsideFields(was),
  };
  if (newShape === "flat" && was?.shape === undefined) return ok(row); // a never-shaped ceiling stores no slope, Flat given or not (knownbugs AC-05)
  return ok({ ...row, shape: newShape, pitch: solved.pitch, falls: base.falls, overhang: overhang === undefined ? base.overhang : roundMm(overhang) });
}

/**
 * The roof a setCeiling would leave, or null when the command is refused for its own fields; no check of the drawing
 * after it and no ridge rule. For MCP, which reads the shape and direction an edit leaves (a first slope's from the box).
 */
export function roofAfter(doc: Document, cmd: CommandOf<"setCeiling">): Roof | null {
  const next = nextCeiling(doc, cmd);
  return next.ok ? roofOf({ ...doc, ceilings: { [CEILING_ID]: next.value } }) : null;
}

/** A setCeiling that gives a height and nothing else: any other field, `ends` included, keeps the pitch. */
const heightAlone = (cmd: CommandOf<"setCeiling">): boolean =>
  Object.entries(cmd).every(([k, v]) => k === "type" || k === "height" || v === undefined);

/** The refusal of an eave that would reach the ridge or put the pitch out of range (attic.07), or null. */
function eaveRefusal(doc: Document, pitch: number): DomainError | null {
  if (pitch <= 0) {
    const shed = roofOf(doc).shape === "shed";
    return domainError("invalidInput", `The ${shed ? "low wall" : "eaves"} would reach the ${shed ? "high wall" : "ridge"} at ${shown(highSide(doc))} m`);
  }
  if (pitch >= MIN_PITCH && pitch <= MAX_PITCH) return null;
  let digits = 1; // one more until it no longer reads as the bound it breaks: 60.006° says "60.01", not "60.0"
  while (digits < 6 && [MIN_PITCH, MAX_PITCH].some((b) => pitch.toFixed(digits) === b.toFixed(digits))) digits += 1;
  return domainError("invalidInput", `The pitch would be ${pitch.toFixed(digits)}°; it must be between ${MIN_PITCH}° and ${MAX_PITCH}°`);
}

/**
 * Sets or clears the roof's covering (AC-06) on the one ceiling row, with a floor's checks on the
 * roof's motifs; refused under a flat ceiling, which has no roof (roofs.01). The ceiling row is its only dependency.
 */
export function setRoofCovering(doc: Document, cmd: CommandOf<"setRoofCovering">): CommandResult {
  const was = doc.ceilings[CEILING_ID];
  if (!was || roofOf(doc).shape === "flat") return err(domainError("invalidInput", "A flat ceiling has no roof"));
  const finish = checkedFinish(cmd.finish, "roof");
  if (!finish.ok) return finish;
  const deps: EntityKey[] = [{ table: "ceilings", id: CEILING_ID }];
  if (sameFinish(was.covering ?? null, finish.value)) return ok({ doc, patch: diffPatch(doc, doc, deps) });
  const row: Ceiling = { ...was };
  if (finish.value) row.covering = finish.value;
  else delete row.covering;
  const next: Document = { ...doc, ceilings: { [CEILING_ID]: row } };
  return ok({ doc: next, patch: diffPatch(doc, next, deps) });
}
