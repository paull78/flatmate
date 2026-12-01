import { ROOF_WINDOW_PRESETS, roofWindowView, shown, type Document } from "@fm/domain";
import { field, numberField, parseNumber, type FieldCommand, type Properties } from "./fields";

// A roof window's Properties (roofwin.09): its preset (Custom when none matches), Width across its slope and Length along
// it (the true length), each typed value one setRoofWindow about its centre; the centre read only, since it is dragged.
// The domain refuses what I28 forbids, with its lines.

const SECTION = "Roof window";

export function roofWindowFields(doc: Document, id: string): Properties {
  const v = roofWindowView(doc, id);
  if (!v) return { kind: "none" };
  const preset = ROOF_WINDOW_PRESETS.find((p) => p.w === v.w && p.l === v.l)?.id ?? "custom";
  const options = [...ROOF_WINDOW_PRESETS.map((p) => ({ value: p.id, label: p.label })), { value: "custom", label: "Custom", disabled: true }];
  return {
    kind: "roofWindow",
    fields: [
      { ...field(SECTION, "preset", "Preset", preset, null, false), select: true, options },
      numberField(SECTION, "width", "Width", shown(v.w), "m", 0.01),
      numberField(SECTION, "length", "Length", shown(v.l), "m", 0.01),
      field(SECTION, "centre", "Centre", `${shown(v.at.x)}, ${shown(v.at.y)}`, "m"),
    ],
  };
}

export function roofWindowFieldCommand(id: string, fieldId: string, value: string): FieldCommand {
  if (fieldId === "preset") {
    const p = ROOF_WINDOW_PRESETS.find((q) => q.id === value);
    return p ? { type: "setRoofWindow", id, w: p.w, l: p.l } : null; // "custom" changes nothing
  }
  if (fieldId !== "width" && fieldId !== "length") return null;
  const v = parseNumber(value);
  if (!Number.isFinite(v)) return "notANumber";
  return fieldId === "width" ? { type: "setRoofWindow", id, w: v } : { type: "setRoofWindow", id, l: v };
}
