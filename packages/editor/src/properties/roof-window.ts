import { BALCONY_ROOF_WINDOW_PRESETS, ROOF_WINDOW_PRESETS, ROOF_WINDOW_TYPES, roofWindowPresets, roofWindowType, roofWindowView, shown, type Document, type RoofWindowType } from "@fm/domain";
import { assertNever } from "@fm/protocol";
import { field, numberField, parseNumber, type FieldCommand, type Properties } from "./fields";

// A roof window's Properties (roofwin.09, balconywin AC-07): its type (Plain | Balcony), its preset among the type's
// (Custom when none matches), Width across its slope and Length along it (the true length), each change one
// setRoofWindow about its centre; switching the type keeps the size. The centre is read only, since it is dragged. The
// domain refuses what I28 forbids, with its lines.

const SECTION = "Roof window";

const typeLabel = (type: RoofWindowType): string => {
  switch (type) {
    case "plain":
      return "Plain";
    case "balcony":
      return "Balcony";
    default:
      return assertNever(type);
  }
};
const TYPE_OPTIONS = ROOF_WINDOW_TYPES.map((t) => ({ value: t, label: typeLabel(t) }));

export function roofWindowFields(doc: Document, id: string): Properties {
  const v = roofWindowView(doc, id);
  if (!v) return { kind: "none" };
  const type = roofWindowType(v);
  const presets = roofWindowPresets(type);
  const preset = presets.find((p) => p.w === v.w && p.l === v.l)?.id ?? "custom";
  const options = [...presets.map((p) => ({ value: p.id, label: p.label })), { value: "custom", label: "Custom", disabled: true }];
  return {
    kind: "roofWindow",
    fields: [
      { ...field(SECTION, "type", "Type", type, null, false), select: true, options: TYPE_OPTIONS },
      { ...field(SECTION, "preset", "Preset", preset, null, false), select: true, options },
      numberField(SECTION, "width", "Width", shown(v.w), "m", 0.01),
      numberField(SECTION, "length", "Length", shown(v.l), "m", 0.01),
      field(SECTION, "centre", "Centre", `${shown(v.at.x)}, ${shown(v.at.y)}`, "m"),
    ],
  };
}

export function roofWindowFieldCommand(id: string, fieldId: string, value: string): FieldCommand {
  if (fieldId === "type") {
    const windowType = ROOF_WINDOW_TYPES.find((t) => t === value);
    return windowType ? { type: "setRoofWindow", id, windowType } : null; // an unknown value changes nothing
  }
  if (fieldId === "preset") {
    // Preset ids are unique across types (balconywin.10), so the id alone names the size; the list shows the window's own.
    const p = [...ROOF_WINDOW_PRESETS, ...BALCONY_ROOF_WINDOW_PRESETS].find((q) => q.id === value);
    return p ? { type: "setRoofWindow", id, w: p.w, l: p.l } : null; // "custom" changes nothing
  }
  if (fieldId !== "width" && fieldId !== "length") return null;
  const v = parseNumber(value);
  if (!Number.isFinite(v)) return "notANumber";
  return fieldId === "width" ? { type: "setRoofWindow", id, w: v } : { type: "setRoofWindow", id, l: v };
}
