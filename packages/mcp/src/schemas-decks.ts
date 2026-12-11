import { BALCONY_ZONE_DEPTH, DORMER_HEIGHT, DORMER_MIN_RISE, DORMER_MIN_WIDTH, DORMER_PITCH, DORMER_WIDTH, BALCONY_ROOF_WINDOW_PRESETS, DEFAULT_BALCONY_ROOF_WINDOW, DEFAULT_ROOF_WINDOW, ROOF_WINDOW_PRESETS, ROOF_WINDOW_SIZES, DECK_PRESETS, GUARDS, GUARD_DROP, GUARD_HEIGHT, MAX_GUARD_HEIGHT, MIN_GUARD_HEIGHT, DECK_THICKNESS, SIZE_LIMITS, sizeRange, isDeckPreset, MAX_CEILING, MAX_DECK_TOP, MIN_AREA_SIZE, MIN_DECK_SIZE, MIN_DECK_TOP, MIN_WALL_TOP, PLAN_SIDES } from "@fm/domain";
import { z } from "zod";
import { deck, id, m, MAX_SIZE, name, point, size } from "./schema-parts";

// The decks', holes', roof windows', dormers', named areas' and columns' schemas.

// Decks (decks.08, .16): presets and limits are the domain's; whether a deck fits (I18) is the domain's check, whose
// refusal reaches Claude unchanged. `on` names the surface a piece stands on: the floor or a deck ID.
const deckPreset = z
  .enum(Object.keys(DECK_PRESETS).filter(isDeckPreset))
  .describe(
    "The deck's preset, default platform: " +
      Object.entries(DECK_PRESETS)
        .map(([id, p]) => `${id} = ${p.name} (top ${m(p.top)} m, ${p.solid ? "solid" : `hollow, a ${m(DECK_THICKNESS)} m slab`})`)
        .join("; "),
  );
const guardSide = z.object({
  kind: z.enum(GUARDS).optional().describe("railing, glass or none"),
  height: z.number().min(MIN_GUARD_HEIGHT).max(MAX_GUARD_HEIGHT).optional().describe(`Metres above the deck's top, ${m(MIN_GUARD_HEIGHT)} to ${m(MAX_GUARD_HEIGHT)} (default ${m(GUARD_HEIGHT)}); a wall closes a side only as tall; left out: kept`),
}).strict();
const deckSize = z.number().min(MIN_DECK_SIZE).max(MAX_SIZE);
const roofWindowSize = z.number().positive().max(MAX_SIZE); // the domain refuses what I28 forbids, in its words
const roofWindowPreset = z.enum(["small", "medium", "large", "wide", "balconyMedium", "balconyLarge", "balconyWide"]);
const roofWindowType = z.enum(["plain", "balcony"]);
const dormerSize = z.number().positive().max(MAX_SIZE); // the domain refuses what I29 forbids, in its words
const presetList = (ps: readonly { id: string; w: number; l: number }[]): string => ps.map((p) => `${p.id} ${m(p.w)} × ${m(p.l)}`).join(", ");
const areaSize = z.number().min(MIN_AREA_SIZE).max(MAX_SIZE);
const deckFields = {
  name: name.optional().describe("The deck's name; default: the preset's, numbered when taken"),
  centre: point.describe("The deck's centre in metres; y points up"),
  width: deckSize.describe(`Width in metres along x before rotation, at least ${m(MIN_DECK_SIZE)}`),
  depth: deckSize.describe(`Depth in metres along y before rotation, at least ${m(MIN_DECK_SIZE)}`),
  rotation: z.number().int().optional().describe("Whole degrees, counter-clockwise; default 0"),
  top: z.number().min(MIN_DECK_TOP).max(MAX_DECK_TOP).optional().describe(`The deck's top above the floor in metres, ${m(MIN_DECK_TOP)} to ${MAX_DECK_TOP}`),
  solid: z.boolean().optional().describe(`true: filled from the floor to its top; false: hollow, a ${m(DECK_THICKNESS)} m slab under its top`),
  guard: z.enum(GUARDS).optional().describe(`What every side's open edges have: railing, glass or none (each side keeps its height). A new deck higher than ${m(GUARD_DROP)} m starts with a railing on all four sides, a lower one with none; a side keeps its guard when the top changes. Drawn only: it refuses nothing`),
  guards: z.object(Object.fromEntries(PLAN_SIDES.map((s) => [s, guardSide.optional()]))).strict().optional()
    .describe(`Per side, by where it faces on the plan now (upper is +y, right +x): kind and height; given over guard. A turned deck's names follow its new rotation`),
};

// Columns (pillars.15, .19): sizes are bounded only here, so a width or depth out of the column limits reaches the
// domain and comes back with its range; whether a column fits is the domain's check.
const { width: columnWidth, depth: columnDepth } = SIZE_LIMITS.column;
const columnFields = {
  centre: point.describe("The column's centre in metres; y points up"),
  width: size.describe(`Width in metres along its rotation, ${sizeRange(columnWidth)}`),
  depth: size.describe(`Depth in metres across it, ${sizeRange(columnDepth)}`),
  rotation: z.number().min(-360).max(360).describe("Degrees counter-clockwise from +x to its width"),
};
// A column's base and top (pillars.23, .48): `on` is its base, `top` a height from it; the domain checks the rest.
const columnOn = z
  .union([z.literal("floor"), deck])
  .optional()
  .describe('What it stands on: "floor" (default) or a deck id at or above the floor\'s cut (a loft); it then lies on that deck, from its top up');
const columnTop = z
  .union([z.literal("ceiling"), z.number().min(MIN_WALL_TOP).max(MAX_CEILING), deck])
  .optional()
  .describe(
    `"ceiling" (default), a height in metres above its base, at least ${m(MIN_WALL_TOP)}, or, for a free column on the floor only, ` +
      "a deck id at or above the floor's cut (a loft): it then reaches up to the deck's underside and lies within the deck on the plan",
  );

export const DECK_SCHEMAS = {
  add_deck: { preset: deckPreset.optional(), ...deckFields },
  set_deck: {
    deck,
    name: deckFields.name.describe("The deck's new name"),
    centre: deckFields.centre.optional().describe("The deck's new centre; default: where it is"),
    width: deckFields.width.optional(),
    depth: deckFields.depth.optional(),
    rotation: deckFields.rotation.describe("Whole degrees, counter-clockwise"),
    top: deckFields.top,
    solid: deckFields.solid,
    guard: deckFields.guard,
    guards: deckFields.guards,
  },
  add_hole: {
    deck,
    centre: point.describe("The hole's centre in metres, in plan coordinates; y points up"),
    width: deckSize.describe(`Width in metres along the deck's width (its x before rotation), at least ${m(MIN_DECK_SIZE)}`),
    depth: deckSize.describe(`Depth in metres along the deck's depth, at least ${m(MIN_DECK_SIZE)}`),
    guard: guardSide.optional().describe(`What all its sides have; default: a railing at ${m(GUARD_HEIGHT)} on a deck above ${m(GUARD_DROP)} m, else none`),
  },
  set_hole: {
    hole: id.describe("A hole id from get_drawing's decks[].holes"),
    centre: point.optional().describe("The new centre in plan coordinates; default: where it is"),
    width: deckSize.optional().describe("The new width along the deck's width; default: as it is"),
    depth: deckSize.optional().describe("The new depth along the deck's depth; default: as it is"),
    guard: guardSide.optional().describe("What all its sides have; what's left out stays"),
  },
  add_roof_window: {
    centre: point.describe("The window's centre on the plan in metres; y points up. It lies in one slope of a shed or gable, inside the walls' outer box"),
    kind: roofWindowType.optional().describe(`plain, or balcony: two sashes that open into a small balcony, with a clear zone ${m(BALCONY_ZONE_DEPTH)} m deep on the floor in front of it; default plain, or a balcony preset's`),
    preset: roofWindowPreset.optional().describe(`A standard size of its type. Plain: ${presetList(ROOF_WINDOW_PRESETS)}; default ${DEFAULT_ROOF_WINDOW.id}. Balcony: ${presetList(BALCONY_ROOF_WINDOW_PRESETS)}; default ${DEFAULT_BALCONY_ROOF_WINDOW.id}`),
    width: roofWindowSize.optional().describe(`Width across the slope in metres, ${m(ROOF_WINDOW_SIZES.w.min)} to ${m(ROOF_WINDOW_SIZES.w.max)}; over a preset's`),
    length: roofWindowSize.optional().describe(`Length along the slope, its true length in metres, ${m(ROOF_WINDOW_SIZES.l.min)} to ${m(ROOF_WINDOW_SIZES.l.max)}; over a preset's`),
  },
  set_roof_window: {
    roofWindow: id.describe("A roof window id from get_drawing's roof.windows"),
    centre: point.optional().describe("The new centre on the plan; default: where it is"),
    kind: roofWindowType.optional().describe("plain or balcony; its size stays; default: as it is, or a balcony preset's"),
    preset: roofWindowPreset.optional().describe("A standard size of its type to resize it to, about its centre"),
    width: roofWindowSize.optional().describe("The new width across the slope; default: as it is"),
    length: roofWindowSize.optional().describe("The new length along the slope; default: as it is"),
  },
  add_dormer: {
    centre: point.describe("A point on the plan over the slope it sits on, in metres; y points up. Its front is centred on it along that slope's eave, flush with the eave wall"),
    width: dormerSize.optional().describe(`Width along the eave in metres, at least ${m(DORMER_MIN_WIDTH)}; default ${m(DORMER_WIDTH)}`),
    height: dormerSize.optional().describe(`The front's top above the floor in metres, at least ${m(DORMER_MIN_RISE)} above the eaves; default ${m(DORMER_HEIGHT)} or ${m(DORMER_MIN_RISE)} above the eaves if higher`),
    pitch: z.number().min(0).max(90).optional().describe(`Its roof's pitch in degrees, flatter than the slope's; default ${DORMER_PITCH}`),
  },
  set_dormer: {
    dormer: id.describe("A dormer id from get_drawing's roof.dormers"),
    centre: point.optional().describe("A point to centre its front on along its eave; default: where it is"),
    width: dormerSize.optional().describe("The new width along the eave; default: as it is"),
    height: dormerSize.optional().describe("The front's new top above the floor; default: as it is"),
    pitch: z.number().min(0).max(90).optional().describe("Its roof's new pitch in degrees; default: as it is"),
  },
  add_area: {
    name: name.optional().describe("The area's name, as on its tag; default: the first free \"Area N\""),
    centre: point.describe("The area's centre in metres, in plan coordinates; y points up. It must lie in a room"),
    width: areaSize.describe(`Width in metres along x, at least ${m(MIN_AREA_SIZE)}`),
    depth: areaSize.describe(`Depth in metres along y, at least ${m(MIN_AREA_SIZE)}`),
  },
  set_area: {
    area: id.describe("A named area's id from get_drawing's rooms[].areas"),
    name: name.optional().describe("The new name; default: as it is"),
    centre: point.optional().describe("The new centre in plan coordinates, in a room; default: where it is"),
    width: areaSize.optional().describe("The new width along x; default: as it is"),
    depth: areaSize.optional().describe("The new depth along y; default: as it is"),
  },
  add_column: { ...columnFields, rotation: columnFields.rotation.optional().describe("Degrees counter-clockwise from +x to its width; default 0"), on: columnOn, top: columnTop },
  set_column: {
    column: id.describe("A column id from get_drawing's columns"),
    centre: columnFields.centre.optional(),
    width: columnFields.width.optional(),
    depth: columnFields.depth.optional(),
    rotation: columnFields.rotation.optional(),
    top: columnTop.describe(`The new top: "ceiling", a height in metres above its base (at least ${m(MIN_WALL_TOP)}), or, for a free column on the floor, a deck id (up to its underside); default: as it is`),
  },
};
