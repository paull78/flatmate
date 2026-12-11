import { materialOf, type LayoutObject } from "@fm/domain";
import { PIECE_SWATCHES, colourCommand, materialSlots, swatchName } from "../colours";
import { STYLE_3D } from "../view3d/style";
import type { Field } from "../view/view-model-types";
import { field, withOptions, type FieldCommand } from "./fields";

// A piece's Colour row in the Object section (spec: colours; colours.06): a finish-style summary row, a swatch and
// "Default", the swatch's name or "Custom #rrggbb", opening to its material's swatches with Default first, and Custom
// (the picker beside the typed hex). A kind with no material has no row. Each change is one command through
// colourCommand, whose refusal (the selection blue) is the toast.

const ROW = "row:colour";
const DEFAULT = "default";

/** The Colour row and the fields under it, or none for a kind that takes no colour. */
export function colourFields(object: LayoutObject): Field[] {
  const material = materialOf(object.kind);
  if (material === null) return [];
  const own = object.colour ?? null;
  const name = own === null ? null : swatchName(material, own);
  const text = own === null ? "Default" : (name ?? `Custom ${own}`);
  const shown = own ?? STYLE_3D.slots[materialSlots(material)[0] ?? "plain"].top; // Default shows the kind's own colour
  const summary: Field = { ...field("Object", ROW, "Colour", text, null), finish: { colour: shown, motif: "plain", open: false } };
  const swatches = PIECE_SWATCHES[material].map((s) => ({ value: s.colour, label: s.name }));
  const custom = own !== null && name === null ? [{ value: own, label: `Custom ${own}` }] : [];
  const under = (f: Field): Field => ({ ...f, inFinish: ROW });
  return [
    summary,
    under({ ...withOptions(field("Object", "colour", "Colour", own ?? DEFAULT, null, false), [{ value: DEFAULT, label: "Default" }, ...swatches, ...custom]), select: true }),
    under({ ...field("Object", "colourHex", "Custom", shown, null, false), colour: true }),
  ];
}

/** The command a Colour field's value makes, a refusal to toast, or null for another field. */
export function colourFieldCommand(object: LayoutObject, fieldId: string, value: string): FieldCommand | undefined {
  if (fieldId !== "colour" && fieldId !== "colourHex") return undefined;
  const input = fieldId === "colour" && value === DEFAULT ? null : value.trim();
  const cmd = colourCommand((id) => (id === object.id ? object.kind : null), [object.id], input);
  return cmd.ok ? cmd.value : { toast: cmd.error };
}
