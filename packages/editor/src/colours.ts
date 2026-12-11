import { assertNever, colourRefusal, err, kindOf as kindRow, materialOf, ok, type Command, type Material, type Result } from "@fm/domain";
import { STYLE_3D, type Shades, type Slot } from "./view3d/style";

// A piece's colour in the editor (spec: colours; colours.06, .07, .10, .13): the named swatches of each material, the
// name read back from a stored hex, the 3D shades a colour gives, and the refusal near the selection blue. Properties
// and Claude's tools build their command here, so the refusal lives in one place (the domain checks the format and
// that the kind takes a colour).
//
//   "Navy" ──┐
//   "#1F3A5F"├─▶ colourCommand ─▶ setObjectColour { objectIds, colour: "#2c3e5c" | null }
//   null ────┘        │
//                     └─ refused: not the material's swatch, too close to the selection, no material

export type Swatch = { name: string; colour: string };

/**
 * The swatches per material. A colour is the top a piece shows under the 3D light (its lit and shaded sides darken it),
 * so painted's White is the laminate slot's own default, wood's Light oak and metal's Steel theirs, and fabric's
 * default (a sage) is Sage. Every swatch is clear of the selection, the floor, a deck's top and the background (the colours test).
 */
/** Every material's White, first in its list (colours.22): laminate's top, 16 from the background, never #ffffff. */
const WHITE = "#f8f7f3";

export const PIECE_SWATCHES: Readonly<Record<Material, readonly Swatch[]>> = {
  fabric: [
    { name: "White", colour: WHITE },
    { name: "Oat", colour: "#d8c8ad" },
    { name: "Light grey", colour: "#c4c4c0" },
    { name: "Charcoal", colour: "#4a4a4c" },
    { name: "Navy", colour: "#2c3e5c" },
    { name: "Sage", colour: "#9db09a" },
    { name: "Mustard", colour: "#d4a239" },
    { name: "Terracotta", colour: "#c0654a" },
    { name: "Blush", colour: "#e3b5ac" },
  ],
  wood: [
    { name: "White", colour: WHITE },
    { name: "Light oak", colour: "#d6b88f" },
    { name: "Oak", colour: "#b98b57" },
    { name: "Walnut", colour: "#6e4a32" },
    { name: "White-washed", colour: "#e6dccb" },
    { name: "Black stained", colour: "#2f2b28" },
  ],
  painted: [
    { name: "White", colour: WHITE },
    { name: "Cream", colour: "#efe6cf" },
    { name: "Light grey", colour: "#cfd0cd" },
    { name: "Anthracite", colour: "#44474a" },
    { name: "Sage", colour: "#a3b39c" },
    { name: "Navy", colour: "#2b3a55" },
    { name: "Black", colour: "#232323" },
  ],
  metal: [
    { name: "White", colour: WHITE },
    { name: "Steel", colour: "#bcc1c6" },
    { name: "Black", colour: "#2e2e30" },
    { name: "Brass", colour: "#c9a560" },
  ],
};

/** The refusal of a colour whose shades come near the selection blue's (colours.07). */
export const COLOUR_TOO_CLOSE = "Too close to the selection colour: pick another blue";

/** The distance the slots keep from the selection, the floor and the background (the style test, the e2e tolerance). */
const CLEAR = 14;

const channels = (hex: string): readonly number[] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const toHex = (c: readonly number[]): string => `#${c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("")}`;
const scaled = (hex: string, k: number): string => toHex(channels(hex).map((v) => v * k));
const distance = (a: string, b: string): number => {
  const [x, y] = [channels(a), channels(b)];
  return Math.hypot(...x.map((v, i) => v - (y[i] ?? 0)));
};

/** The 3D slots a material's colour paints (colours.13): fabric covers a rug's and a mattress's linen too. */
export function materialSlots(material: Material): readonly Slot[] {
  switch (material) {
    case "fabric": return ["fabric", "linen"];
    case "wood": return ["wood"];
    case "painted": return ["laminate"];
    case "metal": return ["metal"];
    default: return assertNever(material);
  }
}

/** A coloured piece's shades: the colour as its top, lit and shaded at the slots' ratios (about 0.89 and 0.775 of the top). */
export function pieceShades(colour: string): Shades {
  return { top: colour, lit: scaled(colour, 0.891), shaded: scaled(colour, 0.776) };
}

/** Why a well-formed colour can't be used, or null: one of its shades within the slots' distance of a selection shade. */
export function colourIssue(colour: string): string | null {
  const mine = Object.values(pieceShades(colour));
  const selection = Object.values(STYLE_3D.selected);
  return mine.some((a) => selection.some((b) => distance(a, b) <= CLEAR)) ? COLOUR_TOO_CLOSE : null;
}

/** The swatch name a stored colour matches in its material, or null (a custom colour). */
export function swatchName(material: Material, colour: string): string | null {
  return PIECE_SWATCHES[material].find((s) => s.colour === colour)?.name ?? null;
}

/**
 * The colour `input` gives a piece of `kind`: a swatch name of its material (any case), or a hex (any case, stored in
 * lower case); refused for a kind with no material, a name off its material's list, and a colour near the selection.
 */
export function colourFor(kind: string, input: string): Result<string, string> {
  const material = materialOf(kind);
  if (material === null) return err(`A ${kindRow(kind)?.label ?? kind} takes no colour`);
  const swatches = PIECE_SWATCHES[material];
  const colour = /^#[0-9a-fA-F]{6}$/.test(input) ? input.toLowerCase() : swatches.find((s) => s.name.toLowerCase() === input.toLowerCase())?.colour;
  if (colour === undefined) return err(`"${input}" is not a ${material} swatch: ${swatches.map((s) => s.name).join(", ")}, or #rrggbb`);
  const refused = colourRefusal(kind, colour) ?? colourIssue(colour);
  return refused === null ? ok(colour) : err(refused);
}

/**
 * The command that sets `input` on the objects (`colourFor` each, all one colour), or null for the kinds' default.
 * `kindOf` reads an object's kind from the drawing.
 */
export function colourCommand(kindOf: (id: string) => string | null, objectIds: readonly string[], input: string | null): Result<Command, string> {
  if (objectIds.length === 0) return err("No object given");
  const colours = new Set<string>();
  for (const id of objectIds) {
    const kind = kindOf(id);
    if (kind === null) return err("Object not found");
    if (input === null) continue;
    const colour = colourFor(kind, input);
    if (!colour.ok) return colour;
    colours.add(colour.value);
  }
  if (colours.size > 1) return err(`"${input ?? ""}" is a different colour on each material: colour them one material at a time`);
  return ok({ type: "setObjectColour", objectIds: [...objectIds], colour: input === null ? null : ([...colours][0] ?? null) });
}
