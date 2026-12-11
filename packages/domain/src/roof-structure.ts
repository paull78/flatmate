import { isRecord } from "@fm/protocol";
import { shown } from "./format";

// The roof's structure (rafters.02, .03, .06): exposed members hanging under the roof's planes, set on the ceiling row
// as one optional field, absent when off. Drawn only: nothing fits against them.

export type { MemberKind, MemberSize, RoofStructure, StructureColour } from "./roof-shapes";
import type { MemberKind, MemberSize, RoofStructure, StructureColour } from "./roof-shapes";

export const STRUCTURE_COLOURS: readonly StructureColour[] = ["wood", "dark"];
/** Common timber sections: rafters 60 × 180, purlins and the ridge beam 120 × 240 (rafters.03). */
export const STRUCTURE_DEFAULTS: RoofStructure = { purlins: 1, spacing: 0.6, colour: "wood", rafterWidth: 0.06, rafterDepth: 0.18, purlinWidth: 0.12, purlinDepth: 0.24, ridgeWidth: 0.12, ridgeDepth: 0.24 };
export const STRUCTURE_RANGES = { purlins: { min: 0, max: 3 }, spacing: { min: 0.3, max: 1.2 }, w: { min: 0.03, max: 0.4 }, d: { min: 0.05, max: 0.6 } } as const;
/** How a member kind's size is named in a refusal. */
export const MEMBER_NAMES: Readonly<Record<MemberKind, string>> = { rafter: "A rafter's", purlin: "A purlin's", ridge: "The ridge beam's" };
const KINDS: readonly MemberKind[] = ["rafter", "purlin", "ridge"];
const KEYS = ["purlins", "spacing", "colour", ...KINDS.flatMap((k) => [`${k}Width`, `${k}Depth`])];

/** A member kind's size, from the structure's flat fields. */
export const memberSize = (s: RoofStructure, k: MemberKind): MemberSize => ({ w: s[`${k}Width`], d: s[`${k}Depth`] });

const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const inRange = (v: number, r: { min: number; max: number }): boolean => v >= r.min - 1e-9 && v <= r.max + 1e-9;

/** Why a structure's values are out of range, as a plain sentence, or null when they are all in range. */
export function structureError(s: RoofStructure): string | null {
  const { purlins, spacing, w, d } = STRUCTURE_RANGES;
  if (!Number.isInteger(s.purlins) || !inRange(s.purlins, purlins)) return `Purlins per slope must be ${purlins.min} to ${purlins.max}`;
  if (!inRange(s.spacing, spacing)) return `Rafter spacing must be between ${shown(spacing.min)} and ${shown(spacing.max)} m`;
  for (const k of KINDS) {
    const size = memberSize(s, k);
    if (!inRange(size.w, w)) return `${MEMBER_NAMES[k]} width must be between ${shown(w.min)} and ${shown(w.max)} m`;
    if (!inRange(size.d, d)) return `${MEMBER_NAMES[k]} depth must be between ${shown(d.min)} and ${shown(d.max)} m`;
  }
  return null;
}

/** A stored structure, shape and ranges, or null. */
export function parseRoofStructure(v: unknown): RoofStructure | null {
  if (!isRecord(v) || !Object.keys(v).every((k) => KEYS.includes(k))) return null;
  const { purlins, spacing, rafterWidth, rafterDepth, purlinWidth, purlinDepth, ridgeWidth, ridgeDepth } = v;
  const colour = STRUCTURE_COLOURS.find((c) => c === v.colour);
  if (!colour || !finite(purlins) || !finite(spacing) || !finite(rafterWidth) || !finite(rafterDepth) || !finite(purlinWidth) || !finite(purlinDepth) || !finite(ridgeWidth) || !finite(ridgeDepth)) return null;
  const s: RoofStructure = { purlins, spacing, colour, rafterWidth, rafterDepth, purlinWidth, purlinDepth, ridgeWidth, ridgeDepth };
  return structureError(s) === null ? s : null;
}
