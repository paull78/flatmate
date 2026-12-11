import { reasonOf } from "../toast-text";
import type { Field } from "../view/view-model-types";
import { NEAR_SQUARE_DEG } from "../snapping/near-square";
import { FLOOR_BASE, MIN_WALL_TOP, ceilingAlong, deckLabel, deckView, execute, halfWallTop, roundMm, wallHelperDimension, wallRange, type Document, shown, offAxisAngle, straightenPlans } from "@fm/domain";
import { field, numberField, parseNumber, type FieldCommand, type Properties } from "./fields";
import { wallSideCommand, wallSideFields } from "./wall-finish";

/**
 * A wall's length (read-only: typed on the canvas), thickness (layout-states.27), base (read-only: the floor, or the
 * deck it was drawn on, pillars.14) and top (heights.10): "To ceiling", a switch, and the top's height above the base,
 * read-only while it follows the ceiling.
 */
export function wallFields(doc: Document, wallId: string): Properties {
  const h = wallHelperDimension(doc, wallId);
  const wall = doc.walls[wallId];
  const range = wallRange(doc, wallId);
  if (!h || !wall || !range) return { kind: "none" };
  const full = halfWallTop(doc, wallId) === null;
  const top = shown(range.top - range.bottom);
  const base = wall.base === FLOOR_BASE ? null : deckView(doc, wall.base);
  return {
    kind: "wall",
    split: true, // Properties' Split arms the Split gesture (straight step 15)
    fields: [
      field("Wall", "length", "Length", shown(h.length), "m"),
      numberField("Wall", "thickness", "Thickness", shown(wall.thickness), "m", 0.05),
      field("Wall", "base", "Base", base ? deckLabel(base) : "Floor", null),
      ...toCeilingFields(doc, wallId, full),
      full ? field("Wall", "top", "Top", top, "m") : numberField("Wall", "top", "Top", top, "m", 0.01),
      ...angleField(doc, wallId),
      ...straightenField(doc, wallId),
      ...wallSideFields(doc, wallId),
    ],
  };
}

export function wallFieldCommand(doc: Document, wallId: string, fieldId: string, value: string): FieldCommand {
  switch (fieldId) {
    case "thickness": {
      const thickness = parseNumber(value);
      return Number.isFinite(thickness) ? { type: "setWallThickness", wallId, thickness } : "notANumber";
    }
    case "top": {
      const top = parseNumber(value);
      return Number.isFinite(top) ? { type: "setWallTop", wallId, top } : "notANumber";
    }
    case "straighten":
      return { type: "straightenWalls", wallId };
    case "toCeiling": {
      if (value === "true") return { type: "setWallTop", wallId, top: "ceiling" };
      if (value !== "false") return null;
      const top = offTop(doc, wallId);
      return top === null ? null : { type: "setWallTop", wallId, top };
    }
    default:
      if (fieldId.startsWith("left.") || fieldId.startsWith("right.")) return wallSideCommand(doc, wallId, fieldId, value);
      return null;
  }
}

/**
 * The fixed top a full wall takes when "To ceiling" is switched off, or null without a range: its height above its base,
 * stopping following the ceiling; typing a lower Top then makes it a half wall (decks.56). Under a slope a full wall
 * rises to the highest ceiling over it and a fixed top may reach only the lowest (I17, roofs.17), so it takes the
 * lowest ceiling along it.
 */
function offTop(doc: Document, wallId: string): number | null {
  const range = wallRange(doc, wallId);
  return range ? roundMm(Math.min(range.top, ceilingAlong(doc, wallId)) - range.bottom) : null;
}

/**
 * The "To ceiling" switch (heights.10). Switching it off stores the lowest ceiling along the wall (`offTop`); where that
 * is under a half wall's minimum, the switch is off with the half wall's refusal under it (attic.05, .31). The refusal
 * is the I17 violation on this wall itself, not `reasonOf`'s: validation finds a door on the wall (I12) first.
 */
function toCeilingFields(doc: Document, wallId: string, full: boolean): Field[] {
  const reason = full ? lowWallReason(doc, wallId) : null;
  const toggle: Field = { ...field("Wall", "toCeiling", "To ceiling", String(full), null, reason !== null), toggle: true };
  return reason === null ? [toggle] : [toggle, { ...field("Wall", "toCeiling.reason", "", reason, null), hint: true }];
}

/** Why a full wall can't take a fixed top, or null: a dry run only where the top would be under `MIN_WALL_TOP`. */
function lowWallReason(doc: Document, wallId: string): string | null {
  const top = offTop(doc, wallId);
  if (top === null || top >= MIN_WALL_TOP) return null;
  const r = execute(doc, { type: "setWallTop", wallId, top });
  if (r.ok) return null;
  const v = r.error.violations.find((x) => x.invariant === "I17" && x.entities.some((k) => k.table === "walls" && k.id === wallId));
  return v ? (v.plain ?? v.message) : null;
}

/** A wall off both axes by more than 0 and at most 1° shows its angle, read-only (straight.11): an invisible slant, found. */
function angleField(doc: Document, wallId: string): Field[] {
  const angle = offAxisAngle(doc, wallId);
  if (angle <= 0 || angle > NEAR_SQUARE_DEG) return [];
  return [field("Wall", "angle", "Angle", angle < 0.01 ? "less than 0.01°" : `${angle.toFixed(2)}°`, null)];
}

/**
 * Straighten (straight.43): on a wall whose side is nearly straight and nearly square but not exactly, an action that
 * puts the whole side on one line; where the drawing refuses it, the action is off with the reason under it.
 */
function straightenField(doc: Document, wallId: string): Field[] {
  if (straightenPlans(doc, wallId) === null) return [];
  const reason = reasonOf(doc, { type: "straightenWalls", wallId });
  const action: Field = { ...field("Wall", "straighten", "", "Straighten", null, reason !== null), action: true };
  return reason === null ? [action] : [action, { ...field("Wall", "straighten.reason", "", reason, null), hint: true }];
}
