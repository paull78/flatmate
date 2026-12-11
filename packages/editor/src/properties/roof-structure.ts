import { STRUCTURE_DEFAULTS, memberSize, roofStructure, shown, type Document, type MemberKind, type RoofStructure } from "@fm/domain";
import type { Field } from "../view/view-model-types";
import { field, numberField, parseNumber, type FieldCommand } from "./fields";

// The Roof section's Structure rows (rafters.02, .03): a switch, off by default; on, Purlins, Spacing, Colour and each
// member kind's width and depth. Every change sends the whole structure with one value changed, one setRoofStructure.

const SECTION = "Roof";
const MEMBERS: readonly [MemberKind, string][] = [["rafter", "Rafter"], ["purlin", "Purlin"], ["ridge", "Ridge"]];
const PURLINS = ["0", "1", "2", "3"].map((v) => ({ value: v, label: v }));
const COLOURS = [{ value: "wood", label: "Wood" }, { value: "dark", label: "Dark" }];

/** The Structure rows under a shed or a gable: the switch, then the values while it is on. */
export function structureFields(doc: Document): Field[] {
  const s = roofStructure(doc) ?? undefined;
  const toggle: Field = { ...field(SECTION, "structure.on", "Structure", String(s !== undefined), null, false), toggle: true };
  if (!s) return [toggle];
  return [
    toggle,
    { ...field(SECTION, "structure.purlins", "Purlins", String(s.purlins), null, false), options: PURLINS },
    numberField(SECTION, "structure.spacing", "Spacing", shown(s.spacing), "m", 0.05),
    { ...field(SECTION, "structure.colour", "Colour", s.colour, null, false), options: COLOURS },
    ...MEMBERS.flatMap(([k, name]) => [
      numberField(SECTION, `structure.${k}.w`, `${name} width`, shown(memberSize(s, k).w), "m", 0.01),
      numberField(SECTION, `structure.${k}.d`, `${name} depth`, shown(memberSize(s, k).d), "m", 0.01),
    ]),
  ];
}

/** The command for a committed Structure field, or null for a value that is not one. */
export function structureCommand(doc: Document, fieldId: string, value: string): FieldCommand {
  const s = roofStructure(doc) ?? undefined;
  const send = (structure: RoofStructure | null): FieldCommand => ({ type: "setRoofStructure", structure });
  if (fieldId === "structure.on") return value === "true" ? send(s ?? STRUCTURE_DEFAULTS) : value === "false" ? send(null) : null;
  if (!s) return null;
  if (fieldId === "structure.colour") return value === "wood" || value === "dark" ? send({ ...s, colour: value }) : null;
  const n = parseNumber(value);
  if (!Number.isFinite(n)) return "notANumber";
  if (fieldId === "structure.purlins") return send({ ...s, purlins: n });
  if (fieldId === "structure.spacing") return send({ ...s, spacing: n });
  const member = MEMBERS.find(([k]) => fieldId === `structure.${k}.w` || fieldId === `structure.${k}.d`)?.[0];
  if (!member) return null;
  return send(fieldId.endsWith(".w") ? { ...s, [`${member}Width`]: n } : { ...s, [`${member}Depth`]: n });
}
