import { dormerView, shown, type Document } from "@fm/domain";
import { field, numberField, parseNumber, type FieldCommand, type Properties } from "./fields";

// A dormer's Properties (dormers.12, AC-11): Width along its eave, Front height (its front's top above the floor) and
// Pitch, each one setDormer; Depth, which follows from them and the slope, is read only. I29 refuses the rest, in its
// lines.

const SECTION = "Dormer";

export function dormerFields(doc: Document, id: string): Properties {
  const v = dormerView(doc, id);
  if (!v) return { kind: "none" };
  return {
    kind: "dormer",
    fields: [
      numberField(SECTION, "width", "Width", shown(v.w), "m", 0.01),
      numberField(SECTION, "height", "Front height", shown(v.height), "m", 0.01),
      numberField(SECTION, "pitch", "Pitch", String(Number(v.pitch.toFixed(1))), "°", 1),
      field(SECTION, "depth", "Depth", shown(v.depth), "m"),
    ],
  };
}

export function dormerFieldCommand(id: string, fieldId: string, value: string): FieldCommand {
  if (fieldId !== "width" && fieldId !== "height" && fieldId !== "pitch") return null;
  const v = parseNumber(value);
  if (!Number.isFinite(v)) return "notANumber";
  switch (fieldId) {
    case "width":
      return { type: "setDormer", id, w: v };
    case "height":
      return { type: "setDormer", id, height: v };
    case "pitch":
      return { type: "setDormer", id, pitch: v };
  }
}
