import { fromBelowOf, heightsOf, shown, type BelowGuard, type LayoutObject, type Placement } from "@fm/domain";
import type { Field } from "../view/view-model-types";
import { field, numberField, parseNumber, withOptions, type FieldCommand } from "./fields";

// A stair from below's Guards group (atticstair.06): Left, Right and End switches, named as you walk up toward its back
// edge, which is never guarded; then one Kind and one Height for every side that is on. Its height is the piece's own.
// Field ids are "below.<name>".

const GUARDS = "Guards";
const SIDES = [["left", "Left"], ["right", "Right"], ["end", "End"]] as const;
const KINDS = [{ value: "railing", label: "Railing" }, { value: "glass", label: "Glass" }];

/** The Guards rows of a stair from below; none for any other piece. */
export function stairBelowFields(object: LayoutObject, p: Placement): Field[] {
  const guard = object.belowGuard;
  if (fromBelowOf(object.kind) === null || guard === undefined) return [];
  return [
    ...SIDES.map(([side, label]) => ({ ...field(GUARDS, `below.${side}`, label, String(guard[side]), null, false), toggle: true })),
    withOptions(field(GUARDS, "below.kind", "Kind", guard.kind, null, false), KINDS),
    numberField(GUARDS, "below.height", "Height", shown(heightsOf(object, p.config)?.h ?? 0), "m", 0.01),
  ];
}

/** A Guards row's command, one setStairBelow; undefined for a field that isn't one, null for a value no row offers. */
export function stairBelowFieldCommand(object: LayoutObject, fieldId: string, value: string): FieldCommand | undefined {
  if (!fieldId.startsWith("below.")) return undefined;
  const name = fieldId.slice("below.".length);
  const set = (more: { guard?: { kind?: BelowGuard["kind"]; height?: number }; sides?: Partial<Record<string, boolean>> }): FieldCommand => ({ type: "setStairBelow", objectId: object.id, ...more });
  if (name === "kind") return value === "railing" || value === "glass" ? set({ guard: { kind: value } }) : null;
  if (name === "height") { const n = parseNumber(value); return Number.isFinite(n) ? set({ guard: { height: n } }) : "notANumber"; }
  if (SIDES.some(([side]) => side === name) && (value === "true" || value === "false")) return set({ sides: { [name]: value === "true" } });
  return null;
}
