import { STRUCTURE_COLOURS, STRUCTURE_DEFAULTS, STRUCTURE_RANGES, FALLS_LABELS, LOWER_HEIGHT, MAX_HIGH_SIDE, MAX_OVERHANG, MAX_PITCH, MIN_PITCH, ROOF_PRESETS, ROOF_SHAPES, MOTIF_IDS, DEFAULT_WALL_THICKNESS, shown, MAX_CEILING, MIN_CEILING, MIN_RIDGE, MIN_WALL_TOP, PROJECT_FIELDS, SET_FIELDS, MAX_WALL_THICKNESS, MIN_WALL_THICKNESS } from "@fm/domain";
import { MAX_NAME_CHARS } from "@fm/protocol";
import { z } from "zod";
import { MAX_LISTED_WALLS } from "./drawing";
import { deck, id, layout, m, MAX_DELETE, MAX_FIELD_VALUE, MAX_OBJECTS_MOVED, MAX_SIZE, MAX_WALLS, name, object, point, size } from "./schema-parts";

// The projects', walls' and ceiling's schemas, and those across the drawing (set_project_field, delete).

const ROOF_PRESET_IDS = ["tinyShed", "tinyGable", "smallShed", "smallGable", "aFrame"] as const satisfies readonly (typeof ROOF_PRESETS)[number]["id"][];
/** The falls directions as Claude names them, the plan's words in lower case (roofs.05). */
export const FALLS_WORDS = ["lower", "upper", "left", "right"] as const;
export const FALLS_OF_WORD = { lower: "-y", upper: "+y", left: "-x", right: "+x" } as const satisfies Record<(typeof FALLS_WORDS)[number], keyof typeof FALLS_LABELS>;
/** A gable's ends as Claude names them (attic.24, .32): none, both, or the hipped end's side in the words of `falls`. */
export const ENDS_WORDS = ["none", "both", ...FALLS_WORDS] as const;

const thickness = z.number().min(MIN_WALL_THICKNESS).max(MAX_WALL_THICKNESS).describe(`Wall thickness in metres, ${m(MIN_WALL_THICKNESS)} to ${m(MAX_WALL_THICKNESS)}; default ${m(DEFAULT_WALL_THICKNESS)}`);
const wallTop = z
  .union([z.number().min(MIN_WALL_TOP).max(MAX_CEILING), z.literal("ceiling")])
  .describe(
    `A wall's fixed height in metres above what it stands on (the floor, or its deck's top), from ${m(MIN_WALL_TOP)} up to ` +
      'the ceiling, or "ceiling" for a wall that follows the ceiling',
  );

// Project fields (sheet.06, .32): the key is the domain's list, as object kinds are, so a client sees the keys in the
// tool's schema and a wrong one stops here; the description adds labels and limits.
const ALL_FIELDS = [...PROJECT_FIELDS, ...SET_FIELDS];
const fieldKey = z.enum(ALL_FIELDS.map((f) => f.key)).describe(
  "The field: " + ALL_FIELDS.map((f) => `${f.key} (${f.label}, up to ${f.maxLength} characters${f.multiline ? ", line breaks allowed" : ""})`).join(", "),
);

// A wall's base (pillars.08, .09, .58): `on` is sent as addWall's base; where its ends go and what it may hold is the
// domain's check.
const wallOn = z
  .union([z.literal("floor"), deck])
  .optional()
  .describe(
    'What it stands on: "floor" (default) or a deck id at or above the floor\'s cut (a loft). A wall on a deck (a partition ' +
      "or knee wall on a loft) lies inside the deck, from its top up to the ceiling (set_wall_top: a height above the deck); " +
      "an end that meets a wall on the floor stops flush against its face and doesn't split it; its doors and windows " +
      "measure from the deck's top, and it makes no room",
  );
const newWall = { a: point, b: point, thickness: thickness.optional(), on: wallOn };
// A finish's fields (finishes.17, .27): loose here, so a value out of range comes back as the domain's message naming
// the range rather than zod's.
const finishNumber = z.number().min(-MAX_SIZE).max(MAX_SIZE);

/** A roof member kind's width across and depth below the roof (rafters.03), in metres. */
const memberWidth = z.number().optional().describe(`${m(STRUCTURE_RANGES.w.min)} to ${m(STRUCTURE_RANGES.w.max)} m`);
const memberDepth = z.number().optional().describe(`${m(STRUCTURE_RANGES.d.min)} to ${m(STRUCTURE_RANGES.d.max)} m`);

export const WALL_SCHEMAS = {
  create_project: { name: z.string().trim().min(1).max(MAX_NAME_CHARS) },
  open_project: { id: id.describe("A project id from list_projects") },
  get_drawing: {
    region: z
      .object({ min: point, max: point })
      .refine((r) => r.min.x <= r.max.x && r.min.y <= r.max.y, { message: "min must not exceed max" })
      .optional()
      .describe(`List only what touches this box; needed for drawings of more than ${MAX_LISTED_WALLS} walls`),
  },
  draw_room: {
    corner: point.describe("The room's lower-left corner (smallest x and y) on the walls' lines, in metres; y points up"),
    width: size.describe("The room's size along x in metres, between the walls' lines"),
    depth: size.describe("The room's size along y in metres, between the walls' lines"),
    thickness: thickness.optional(),
  },
  add_wall: newWall,
  add_walls: { walls: z.array(z.object(newWall)).min(1).max(MAX_WALLS).describe("Walls from a to b, drawn in this order") },
  set_wall_length: { wall: id.describe("A wall id"), length: size.describe("New length in metres; endpoint a stays") },
  set_wall_thickness: { wall: id.describe("A wall id"), thickness: thickness.describe(`New wall thickness in metres, ${m(MIN_WALL_THICKNESS)} to ${m(MAX_WALL_THICKNESS)}`) },
  set_wall_top: { wall: id.describe("A wall id"), top: wallTop },
  set_ceiling: {
    preset: z.enum(ROOF_PRESET_IDS).optional().describe(`A roof preset: ${ROOF_PRESETS.map((p) => `${p.id} (${p.label}, ${m(p.height)} m at ${p.pitch}°)`).join(", ")}, each with gables at both ends; the other values change it`),
    shape: z.enum(ROOF_SHAPES).optional().describe("flat, or a shed or gable roof whose underside is the ceiling over the floor walls' outer box"),
    height: z.number().min(0).max(MAX_CEILING).optional().describe(`The flat ceiling's height, ${m(MIN_CEILING)} to ${MAX_CEILING}, or a roof's low side (a shed's low wall, a gable's eaves) at the walls' outer face, ${m(0)} to ${MAX_CEILING}, in metres. Given alone on a roof over walls it keeps the high side and the pitch follows; with pitch both are set; with highSide the pitch is solved between them; otherwise the pitch stays. A roof edit can't leave its ridge or high wall under ${m(MIN_RIDGE)} m and lower than before`),
    pitch: z.number().min(MIN_PITCH).max(MAX_PITCH).optional().describe(`The roof's pitch in degrees, ${MIN_PITCH} to ${MAX_PITCH}; the high side follows. Not with highSide`),
    highSide: z.number().max(MAX_HIGH_SIDE).optional().describe("A shed's high wall or a gable's ridge in metres, measured over the walls, so it needs the walls; the pitch is solved for the current width. Not with pitch"),
    falls: z.enum(FALLS_WORDS).optional().describe("The side of the plan the roof falls toward: a shed's low side; a gable falls toward it and its opposite"),
    overhang: z.number().min(0).max(MAX_OVERHANG).optional().describe(`How far the roof reaches past the walls in metres, ${m(0)} to ${m(MAX_OVERHANG)}; along the eaves it stops where the slope meets the floor; drawn only`),
    ends: z.enum(ENDS_WORDS).optional().describe("A gable's ends: none (a vertical gable at each), both (hips), or the hipped end's side: left or right for a ridge along x, lower or upper for a ridge along y; every slope takes the roof's pitch; kept through a switch to shed or flat"),
    structure: z.union([z.literal(false), z.object({
      purlins: z.number().int().optional().describe(`Purlins per slope, ${STRUCTURE_RANGES.purlins.min} to ${STRUCTURE_RANGES.purlins.max}`),
      spacing: z.number().optional().describe(`The most between rafters in metres, ${m(STRUCTURE_RANGES.spacing.min)} to ${m(STRUCTURE_RANGES.spacing.max)}`),
      colour: z.enum(STRUCTURE_COLOURS).optional(),
      rafterWidth: memberWidth, rafterDepth: memberDepth, purlinWidth: memberWidth, purlinDepth: memberDepth, ridgeWidth: memberWidth, ridgeDepth: memberDepth,
    }).strict()]).optional().describe(`The roof's exposed structure, drawn only, under a shed or gable: rafters down each slope, purlins along them, a ridge beam and hip rafters; false removes it. What's left out stays, or takes the defaults (${STRUCTURE_DEFAULTS.purlins} purlin, ${m(STRUCTURE_DEFAULTS.spacing)} m, ${STRUCTURE_DEFAULTS.colour})`),
  },
  move_joint: { joint: id.describe("A joint id"), to: point },
  straighten_wall: { wall: id.describe("A wall id: any piece of the side to straighten") },
  split_wall: {
    wall: id.describe("A wall id"),
    offset: z.number().min(0).max(MAX_SIZE).describe("Where to split, in metres along the wall's room-side face from the face's start (the clear distance a dimension there shows)"),
  },
  move_walls: {
    walls: z.array(id.describe("A wall id")).min(1).max(500).describe("The walls to move: every end of each moves by the same amount"),
    by: point.describe("How far to move them, in metres; y points up"),
    objects: z.array(object).min(1).max(MAX_OBJECTS_MOVED).optional().describe("Pieces moved with the walls by the same amount, as one edit, all or none; needs layout"),
    layout: layout.optional().describe("The layout the objects are in; a piece the same in every layout moves in every layout"),
  },
  label_room: { point: point.describe("A point inside the room"), name },
  rename: { id: id.describe("A room label id (get_drawing's rooms), a layout id (layouts) or a piece's object id (objects)"), name },
  set_finish: {
    label: id.optional().describe("A room label id from get_drawing's rooms: the room's floor"),
    deck: id.optional().describe("A deck id from get_drawing's decks: the deck's floor"),
    wall: id.optional().describe("A wall id from get_drawing's walls: one side of it, with side"),
    side: z.enum(["left", "right"]).optional().describe("With wall: the side, looking from joint a to joint b"),
    wallsOf: id.optional().describe("A room label id: the room's walls default, shown by every side facing it that isn't custom"),
    roof: z.literal(true).optional().describe("The roof's covering (a shed or gable ceiling)"),
    outside: z.literal(true).optional().describe("The house's outside walls: every wall side facing outside that isn't custom"),
    reset: z.literal(true).optional().describe("With wall and side, no motif: return a custom side to the default it faces (none for a wall on a loft)"),
    lower: z.boolean().optional().describe("With wall, wallsOf or outside: the lower band (tiles to a height) instead of the finish"),
    height: finishNumber.optional().describe(`With lower: the band's top above the wall's bottom, metres; default kept, or ${shown(LOWER_HEIGHT.default)}`),
    motif: z.enum([...MOTIF_IDS, "none"]).optional().describe('The motif, or "none" to remove the finish (or the band); not with reset'),
    colour: z.string().max(MAX_NAME_CHARS).optional().describe("The base colour as #rrggbb; default: kept, or the motif's"),
    strength: finishNumber.optional().describe("How strongly the pattern's lines show over the base colour, a whole percent"),
    size: finishNumber.optional().describe("Metres in whole millimetres, within the motif's range (see the description)"),
    angle: finishNumber.int().optional().describe("The pattern's turn in whole degrees counter-clockwise, under a half turn"),
  },
};

export const FIELD_SCHEMAS = {
  set_project_field: { key: fieldKey, value: z.string().max(MAX_FIELD_VALUE).describe('The new value; "" clears the field') },
  delete: {
    ids: z.array(id).min(1).max(MAX_DELETE).describe("Wall, column, joint, room label, opening, dimension, deck, hole, roof window, dormer (its openings go with it), named area, piece (object), section (its letter) or layout ids"),
    layout: layout.optional().describe("The layout a piece leaves; needed when ids holds a piece"),
  },
};
