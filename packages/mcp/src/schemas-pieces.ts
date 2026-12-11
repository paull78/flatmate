import { MATERIALS, GUARD_HEIGHT, MAX_GUARD_HEIGHT, MIN_GUARD_HEIGHT, HANDRAILS, familyKinds, kindConfigs, MAX_OBJECT_SIZE, MIN_HEIGHT, MIN_OBJECT_SIZE, MIN_ZONE_SIZE, OBJECT_KINDS, EDGE_TOLERANCE, type ObjectOption, type StairEdgeShape } from "@fm/domain";
import { PRESET_NAMES, presetNamesOf } from "./preset-names";
import { FURNITURE_SETS, PIECE_SWATCHES } from "@fm/editor";
import { z } from "zod";
import { MAX_NAME_CHARS } from "@fm/protocol";
import { deck, centre, id, layout, m, MAX_DELETE, name, object, point, rotation } from "./schema-parts";

/** The kinds that take an option, by label, lower case: "a, b or c". */
const optionKinds = (option: ObjectOption): string => {
  const labels = OBJECT_KINDS.filter((k) => !k.retired && k.options.includes(option)).map((k) => k.label.toLowerCase());
  return labels.length < 2 ? (labels[0] ?? "") : `${labels.slice(0, -1).join(", ")} or ${labels.at(-1) ?? ""}`;
};

/** The swatch names per material, for the colour fields (colours.06). */
const SWATCH_LISTS = MATERIALS.map((m) => `${m}: ${PIECE_SWATCHES[m].map((s) => s.name).join(", ")}`).join("; ");

// Layouts (spec: layouts): kinds and configurations are the domain's curated list. Rotation is any whole number
// of degrees (zod keeps it a safe integer); the domain normalises it to 0–359. A retired kind can't be placed
// (furnish.19), but stays in the configuration and preset enums, for stored pieces.
const placeable = OBJECT_KINDS.filter((k) => !k.retired);
const kind = z
  .enum(placeable.map((k) => k.id))
  .describe("Object kind; configurations with width × depth in metres, the first is the default: " +
    placeable.map((k) => `${k.id} = ${k.label} (${kindConfigs(k.id).map((c) => `${c.id} ${c.w}×${c.d}`).join(", ")})`).join("; "));
const config = z.enum([...new Set(OBJECT_KINDS.flatMap((k) => kindConfigs(k.id).map((c) => c.id)))]).describe("A configuration of the object's kind");
const objectSize = z.number().min(MIN_OBJECT_SIZE).max(MAX_OBJECT_SIZE);
const objectHeight = z.number().min(MIN_HEIGHT).max(MAX_OBJECT_SIZE); // lower than width and depth: a rug (catalog.22)
// Heights (heights.20, .37): "ceiling" is a word, the same on the wire and in storage; the domain checks the bounds
// against the ceiling, so its reason reaches Claude unchanged.
const elevation = z
  .union([z.number().min(0).max(MAX_OBJECT_SIZE), z.literal("ceiling")])
  .describe('Elevation of the bottom above the floor in metres, or "ceiling" to hang it against the ceiling (it follows the ceiling)');
// Size presets (smart.12, .42): every kind's names in one enum, as kinds are (sheet.32), named as preset-names.ts says
// (mcp step 06); a handler checks that the preset is one of the object's own kind.
const preset = z.enum(PRESET_NAMES).describe(
  `A standard size of the object's kind, by its name, or by its size when it has none ("${presetNamesOf("bathtub")[0] ?? ""}"); each is listed by ` +
    "name, width × depth in cm, other configurations' depths in brackets, then any height after h and elevation after at: " +
    OBJECT_KINDS.filter((k) => k.presets.length > 0).map((k) => `${k.id}: ${k.presets.map((p) => p.label).join(", ")}`).join("; "),
);
// A side's use zone (furnish.14, .20): on or off, the kind's default, or a depth and two insets along the side.
const inset = z.number().min(0).max(MAX_OBJECT_SIZE);
const zoneSide = (name: string) =>
  z
    .union([
      z.boolean(),
      z.literal("default"),
      z.object({ depth: z.number().min(MIN_ZONE_SIZE).max(MAX_OBJECT_SIZE).optional(), start: inset.optional(), end: inset.optional() }),
    ])
    .optional()
    .describe(
      `The ${name} side's use zone: true or false turns it on or off; { depth, start, end } turns it on with that depth ` +
        "and its two ends inset from the side's corners (front and back from the piece's left corner, left and right from " +
        "its back corner), in metres, numbers left out stay; \"default\" turns it on at the kind's default; " +
        "default: as it is" +
        (name === "front" ? ". On an L piece's front zone (two strips, one before each arm's inner edge) start trims the left arm's strip from that arm's front end and end the back arm's strip from that arm's right end" : ""),
    );
// What a built-in unit opens into: the family's members (smart.21), read from the kinds table, never by kind id.
const into = z
  .enum(familyKinds("builtIn").flatMap((k) => (k.opensInto === null ? [] : [k.opensInto.toLowerCase()])))
  .describe("What the built-in unit opens into");
/** A stair from below's guard and sides (atticstair.08): one kind and height on every side that is on. */
const belowGuard = z.object({
  kind: z.enum(["railing", "glass"]).optional().describe("Railing or glass, the same on every side; to leave a side open, switch it off in sides"),
  height: z.number().min(MIN_GUARD_HEIGHT).max(MAX_GUARD_HEIGHT).optional().describe(`Its height in metres, ${m(MIN_GUARD_HEIGHT)} to ${m(MAX_GUARD_HEIGHT)}`),
}).describe("Its guard; what's left out stays");
const belowSides = z.object({
  left: z.boolean().optional(),
  right: z.boolean().optional(),
  end: z.boolean().optional(),
}).describe("Which sides have the guard, true or false, named as you walk up toward its back edge (which is never guarded); the end is the side away from the back edge");

const on = z
  .union([z.literal("floor"), id])
  .optional()
  .describe('What the piece stands on: "floor" or a deck id; default: where it lands at the floor level (its surface now if it fits, else the floor, else a deck below the floor\'s cut under its centre; putting it on a loft needs on)');
// Stairs (stairs.10, stairdraw.08): the deck a stair reaches sets its height; links are explicit, so without it a new
// stair reaches nothing and a moved one keeps its link. The domain refuses it on furniture.
const reaches = deck
  .optional()
  .describe("Stairs only: the deck id the stair reaches; its height becomes that deck's top less what it stands on. Default: nothing (touching a deck's edge links nothing)");
const moveReaches = z
  .union([z.literal("nothing"), id])
  .optional()
  .describe('Stairs only: the deck id the stair now reaches (its height follows), or "nothing" to unlink it, keeping its height; default: what it reaches now');

// add_stair (stairdraw.16): stair kinds only, from the kinds table's stair column; the shape names the domain's
// StairEdgeShape. Which edges catch and what fits is the domain's to say.
const stairKinds = placeable.filter((k) => k.stair !== null);
const stairKind = z
  .enum(stairKinds.map((k) => k.id))
  .describe("A stair or ladder kind: " + stairKinds.map((k) => `${k.id} = ${k.label}`).join("; "));
// A stair's handrail (guards.28): a rung ladder has none, so it's ignored there by add_stair and refused by set_stair.
const handrail = z.enum(HANDRAILS);
const STAIR_SHAPES = ["straight", "l-left", "l-right"] as const satisfies readonly StairEdgeShape[];
const stairShape = z
  .enum(STAIR_SHAPES)
  .optional()
  .describe("straight (default), or an L turning left or right as seen from the floor facing the edge: l-left puts the lower flight on the left");

export const PIECE_SCHEMAS = {
  place_object: {
    guard: belowGuard.optional().describe(`A stairFromBelow's guard: Railing (default) or Glass, ${m(GUARD_HEIGHT)} m high unless given; refused on another kind`),
    sides: belowSides.optional().describe("A stairFromBelow's sides that have its guard; default: left, right and end"),
    layout,
    kind,
    centre,
    rotation: rotation.optional(),
    name: name.optional(),
    preset: preset.optional(),
    on,
    reaches,
    colour: z.string().max(MAX_NAME_CHARS).optional().describe(`A swatch name of the piece's material (${SWATCH_LISTS}) or a colour #rrggbb, for its main material in 3D; see set_colour`),
    everyLayout: z.boolean().optional().describe(
      "false places it in this layout only, an exception; true in every layout or not at all, refused naming a layout where it doesn't fit; default: every layout where it fits, else this one with result.note",
    ),
    width: objectSize.optional().describe(
      `The new piece's width in metres, ${m(MIN_OBJECT_SIZE)} to ${MAX_OBJECT_SIZE}, in place of its kind's or preset's, shared by all its configurations; pass depth with it. A stair kind is refused`,
    ),
    depth: objectSize.optional().describe(
      `The new piece's depth in metres, ${m(MIN_OBJECT_SIZE)} to ${MAX_OBJECT_SIZE}, its first configuration's (a Murphy bed's closed depth); pass width with it. Its height and elevation stay its preset's or kind's`,
    ),
    height: objectHeight.optional().describe(
      `The new piece's height in metres, ${m(MIN_HEIGHT)} to ${MAX_OBJECT_SIZE}, in place of its kind's or preset's; its elevation stays. The tool never lowers a piece by itself: ` +
        "one too tall for what's over it is refused, with the ranges, until you pass this. A kind with two configurations, an elevation against the ceiling or a stair is refused. " +
        "Without it, a hung piece (a wall light, a wall shelf) whose elevation doesn't fit there keeps its height and hangs at the highest elevation that fits; the result's `elevation` gives it",
    ),
  },
  move_object: {
    layout,
    object: object.optional().describe("An object id from get_drawing's objects; or objects for a group"),
    objects: z.array(object).min(1).max(50).optional().describe("A group: object ids moved and turned together as one edit, all or none; with centre and turn only"),
    turn: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]).optional().describe(
      "Groups only: degrees counter-clockwise the group turns about its box's centre, each piece with it; default 0",
    ),
    centre: centre.optional().describe("The new centre (a group's: its bounding box's); default: where it is"), rotation: rotation.optional(), on, reaches: moveReaches,
    everyLayout: z.boolean().optional().describe("true makes the piece the same in every layout at this layout's place (after any move), false an exception each layout places on its own (before any move)"),
  },
  add_stair: {
    layout,
    kind: stairKind,
    reaches: deck.describe("The deck the stair goes up to, a deck id from get_drawing's decks"),
    at: point.describe(`Where the middle of the stair's back goes: a point on one of the deck's edges, within ${EDGE_TOLERANCE * 100} cm`),
    shape: stairShape,
    handrail: handrail.optional().describe("What its handrails are, railing, glass or none, on both sides of every flight; default: glass if the deck's side or hole its top arrives on is glass, else railing. A rung ladder has none. Drawn only: it refuses nothing"),
  },
  set_configuration: { layout, object, config },
  set_stair: {
    object: id.describe("A stair's object id from get_drawing's objects"),
    riser: z.number().nullable().optional().describe("The target riser in metres (a rung ladder's spacing): the riser count is the rise over it, rounded up, and the run stays. null clears it, back to the kind's largest riser"),
    going: z.number().optional().describe("The going in metres: the run becomes the treads times this, its back edge staying. A spiral stair has none"),
    handrail: handrail.optional().describe("A spiral's handrail, or both sides of a flight: railing, glass or none; it stays when the deck it reaches changes. A rung ladder has none"),
    handrailLeft: handrail.optional().describe("A flight's left handrail as you walk up; an L's other flight takes it too. A spiral has one handrail"),
    handrailRight: handrail.optional().describe("A flight's right handrail as you walk up; an L's other flight takes it too"),
    hooks: z.boolean().optional().describe("A rung ladder only: true hangs it by two hooks over the edge it reaches (drawn only), false leans it with a handhold"),
    leftEntry: z.boolean().optional().describe("A winder stair only: true enters its turning treads from the left side of its front square, false from the right; its left and right use zones swap with it"),
  },
  // Either a preset, or a width and a depth: zod raw shapes can't say "one of", so the handler refuses other mixes.
  set_size: {
    object,
    preset: preset.optional(),
    config: config.optional().describe("The configuration whose depth, height or elevation to set; needed when the kind has two"),
    width: objectSize.optional().describe(`Width in metres, ${m(MIN_OBJECT_SIZE)} to ${MAX_OBJECT_SIZE}, shared by all the object's configurations; a spiral stair's diameter, its depth kept equal`),
    depth: objectSize.optional().describe(`Depth in metres, ${m(MIN_OBJECT_SIZE)} to ${MAX_OBJECT_SIZE}`),
    height: objectHeight.optional().describe(`Height in metres, ${m(MIN_HEIGHT)} to ${MAX_OBJECT_SIZE}`),
    elevation: elevation.optional(),
    backArm: objectSize.optional().describe("An L piece's arm depth: back runs along the width, left along the depth"),
    leftArm: objectSize.optional().describe("An L piece's arm depth: back runs along the width, left along the depth"),
  },
  set_zones: { layout, object, front: zoneSide("front"), back: zoneSide("back"), left: zoneSide("left"), right: zoneSide("right") },
  set_options: {
    object,
    opensInto: into.optional().describe("What a built-in unit opens into: switches it within its family, its sizes kept; sent before the other options, which a switch drops"),
    computer: z.boolean().optional().describe("A desk's or a desk with chair's \"With computer\": true puts one on it, false takes it off"),
    roundChairs: z.boolean().optional().describe(`"Round chairs" of a ${optionKinds("roundChairs")}: true gives its chairs round seats and backs, false square ones`),
  },
  place_set: {
    set: z.enum(FURNITURE_SETS.map((s) => s.id)).describe(`The set: ${FURNITURE_SETS.map((s) => `${s.id} (${s.label})`).join(", ")}`),
    layout,
    centre: centre.describe("Where the centre of the set's overall box goes"),
    rotation: rotation.optional(),
  },
  set_stair_below: {
    object: id.describe("The object id from get_drawing's objects of a stairFromBelow"),
    guard: belowGuard.optional(),
    sides: belowSides.optional(),
  },
  set_colour: {
    objects: z.array(id).min(1).max(MAX_DELETE).describe(`Object ids from get_drawing's objects, up to ${MAX_DELETE}; several take one colour as one edit`),
    colour: z.string().max(MAX_NAME_CHARS).nullable().describe(`A swatch name of the piece's material (${SWATCH_LISTS}) or a colour #rrggbb, for its main material in 3D; null for the kind's default colour`),
  },
  break_apart: { object: id.describe("The object id from get_drawing's objects of a table or desk with chairs") },
};
