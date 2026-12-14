import { SHUTTER_BOX, HEAD_CLEAR, defaultOpeningHeights, MAX_DIMENSION_OFFSET, MIN_SECTION_LENGTH, OPENING_KINDS, OPENING_KIND_IDS, type OpeningKind } from "@fm/domain";
import { DEFAULT_ANGLES, lowestTilt, SUN_BEARING_MAX, SUN_BEARING_MIN, SUN_HEIGHT_MAX, SUN_HEIGHT_MIN, TILT_MAX } from "@fm/editor";
import { z } from "zod";
import { id, layout, m, MAX_SIZE, name, point } from "./schema-parts";

// The openings', dimensions', sections', layouts' and look's schemas.

// Openings (spec: openings): widths are the domain's ranges; whether an opening fits its wall is the domain's check (I12).
// The door and window kinds are the domain table's rows each tool adds (`tool`), in its order; the first is the default.
// One width bound per tool spans its kinds' ranges; the domain refuses a width outside the kind's own (openkinds.12).
const DOOR_KINDS = OPENING_KIND_IDS.filter((k) => OPENING_KINDS[k].tool === "add_door");
const WINDOW_KINDS = OPENING_KIND_IDS.filter((k) => OPENING_KINDS[k].tool === "add_window");
/** A window's dressing on its room side (hangings.04), add_window's and set_opening's. */
const dressing = {
  sheer: z.enum(["none", "glass", "floor"]).optional().describe("A window's sheer curtain: none, to the glass (sill to head) or to the floor"),
  shutterBox: z.boolean().optional().describe(`A window's roller-shutter box above its head on the room side; needs ${SHUTTER_BOX.height} m of wall above the head`),
};
const kindList = (kinds: readonly string[]): string => kinds.map((k, i) => (i === 0 ? `${k} (default)` : k)).join(" or ");
const widthsOf = (kinds: readonly OpeningKind[]) => ({ min: Math.min(...kinds.map((k) => OPENING_KINDS[k].width.min)), max: Math.max(...kinds.map((k) => OPENING_KINDS[k].width.max)) });
const door = widthsOf(DOOR_KINDS);
const win = widthsOf(WINDOW_KINDS);
const wall = id.describe("A wall id");
const offset = z.number().min(0).max(MAX_SIZE).describe("Metres along the wall from its joint a to the opening's end nearer a");
/** A new door's and window's heights on a tall wall (sills.01), from the domain's one owner. */
const NEW_DOOR = defaultOpeningHeights(true, Infinity);
const NEW_WINDOW = defaultOpeningHeights(false, Infinity);
const openingSill = z.number().min(0).max(MAX_SIZE).describe(`Metres from the wall's bottom (the floor, or its deck's top) to the window's underside; default ${m(NEW_WINDOW.sill)}`);
const openingHeight = z.number().positive().max(MAX_SIZE).describe(`The opening's own height in metres, from its sill (a door's from the wall's bottom); default to ${m(NEW_DOOR.head)} above the wall's bottom, or ${m(HEAD_CLEAR)} under the wall's lowest top over the opening`);
/**
 * A window's height, or "ceiling" for a fixed window whose top follows the wall's (gablewin.16), as get_drawing lists
 * it (toolsreview AC-02); a number makes such a window a rectangle again.
 */
const windowHeight = z.union([openingHeight, z.literal("ceiling")]).describe(
  `The window's own height in metres from its sill; or "ceiling": a fixed window whose top follows the wall's top, ${m(HEAD_CLEAR)} m under it along its span ` +
    "(a triangle or a sloped top under a gable), on a full wall only, with no sheer or shutter box. A number makes such a window a rectangle again",
);

// Dimensions (dims): the domain anchors each end; how short a dimension may be is the domain's check.
const dimensionEnd = point.describe("An end; a room's floor corner or a joint ties it to the walls");
const dimensionOffset = z
  .number()
  .min(-MAX_DIMENSION_OFFSET)
  .max(MAX_DIMENSION_OFFSET)
  .describe("Metres from the line from→to to the dimension line, positive on the left looking from from to to");

// The underlay (import.08, .13): look's region must have area, or its zoom would be infinite, so it is strict where
// get_drawing's allows a flat box. scale_underlay's distance is only bounded: the domain refuses one of 0 or less, so
// the reason reads the same through every client.
const lookRegion = z
  .object({ min: point, max: point })
  .refine((r) => r.min.x < r.max.x && r.min.y < r.max.y, { message: "min must be below max on both axes" });

export const SECTION_SCHEMAS = {
  add_section: {
    a: point.describe("One end of the line, a point in metres; y points up"),
    b: point.describe(`The line's other end, at least ${m(MIN_SECTION_LENGTH)} m from a`),
    side: z.enum(["left", "right"]).describe("The side it looks to, going from a to b"),
    depth: z.number().min(-MAX_SIZE).max(MAX_SIZE).optional().describe("How many metres past the line it sees; zero: only the cut; default: the whole drawing"),
  },
};

export const OPENING_SCHEMAS = {
  add_door: {
    wall,
    offset,
    width: z.number().min(door.min).max(door.max).optional().describe(`Width in metres, ${door.min} to ${door.max} by kind; default the kind's`),
    kind: z.enum(DOOR_KINDS).optional().describe(kindList(DOOR_KINDS)),
    side: z.enum(["left", "right"]).optional().describe("The side it opens to or hangs on, looking from joint a to joint b; default left"),
    hinge: z.enum(["a", "b"]).optional().describe("The end nearer joint a or b where it is hinged, parks, has its pocket or stacks; default a"),
    glazed: z.boolean().optional().describe("A door with glass; default false"),
    height: openingHeight.optional(),
  },
  add_window: {
    wall,
    offset,
    width: z.number().min(win.min).max(win.max).optional().describe(`Width in metres, ${win.min} to ${win.max} by kind; default the kind's`),
    kind: z.enum(WINDOW_KINDS).optional().describe(kindList(WINDOW_KINDS)),
    side: z.enum(["left", "right"]).optional().describe("The side a casement or two-leaf window opens to, looking from joint a to joint b; default left"),
    hinge: z.enum(["a", "b"]).optional().describe("The end nearer joint a or b where a casement is hinged; default a"),
    sill: openingSill.optional(),
    height: windowHeight.optional(),
    ...dressing,
  },
  set_opening: {
    opening: id.describe("The opening id from get_drawing's walls"),
    offset: offset.optional().describe("Metres along the wall from its joint a to the opening's end nearer a: it moves along its wall"),
    kind: z.enum(OPENING_KIND_IDS).optional().describe("Its new kind; a window becoming a door keeps its head and starts at the wall's bottom, a To ceiling window first taking the lowest top over its span as its head"),
    width: z.number().min(win.min < door.min ? win.min : door.min).max(win.max > door.max ? win.max : door.max).optional().describe("Width in metres, in its kind's range, from the same end nearer joint a; a new kind without a width keeps its centre"),
    side: z.enum(["left", "right"]).optional().describe("The side it opens to or hangs on, looking from joint a to joint b"),
    hinge: z.enum(["a", "b"]).optional().describe("The end nearer joint a or b where it is hinged, parks, has its pocket or stacks"),
    glazed: z.boolean().optional().describe("A door with glass"),
    sill: openingSill.optional(),
    height: windowHeight.optional(),
    ...dressing,
  },
};

export const LAYOUT_AND_VIEW_SCHEMAS = {
  add_layout: { name },
  copy_layout: { layout: layout.describe("The layout id to copy"), name },
  add_dimension: { from: dimensionEnd, to: dimensionEnd, offset: dimensionOffset },
  look: {
    region: lookRegion.optional().describe("The box to show (plan view only); default: the whole underlay with a small margin, else the drawing"),
    view: z.enum(["plan", "3d", "section"]).optional().describe("plan (default): the plan and its rulers; 3d: the furniture and walls in 3D, from a corner; section: one section, named by section"),
    yaw: z.number().optional().describe(`3D only: the camera's side in degrees, counter-clockwise from +x (east) to it, any value; default ${DEFAULT_ANGLES.yaw}, the south-west`),
    tilt: z.number().optional().describe(`3D only: degrees the camera looks down, ${lowestTilt("perspective")} to ${TILT_MAX} (straight down); default ${DEFAULT_ANGLES.tilt}`),
    layout: layout.optional().describe("The layout whose pieces it shows, on the plan, in 3D or in a section; default the first"),
    section: id.optional().describe("Section view only, and needed there: a letter from get_drawing's sections"),
    roof: z.boolean().optional().describe("3D only: true shows every wall from outside, with a shed or gable roof over the house (under a flat ceiling, no roof: its outside walls); default false, open to see inside"),
    centre: point.optional().describe("3D only: the plan point in metres the camera turns round, the picture's centre, at half the house's height, inside the house's box; default the house's centre"),
    zoom: z.number().optional().describe("3D only: how close, the whole house being the least and the default; more comes closer, up to the closest the centre allows (a refusal names it)"),
    lofts: z.boolean().optional().describe("3D only: false hides the lofts and what stands on them, as the 3D view's Lofts switch; default true"),
    shadows: z.boolean().optional().describe("3D only: whether faces cast shadows; default true"),
    roofShadows: z.boolean().optional().describe("3D only: let the roof and its framing cast while hidden; default false"),
    sunDirection: z.number().min(SUN_BEARING_MIN).max(SUN_BEARING_MAX).optional().describe(`3D only: compass bearing, north 0°, east 90°; ${SUN_BEARING_MIN} to ${SUN_BEARING_MAX}°; default 315°`),
    sunHeight: z.number().min(SUN_HEIGHT_MIN).max(SUN_HEIGHT_MAX).optional().describe(`3D only: degrees above the horizon, ${SUN_HEIGHT_MIN} to ${SUN_HEIGHT_MAX}°; default 55°`),
  },
  scale_underlay: {
    a: point.describe("One end of a printed dimension, in plan metres read off look's rulers; it stays where it is"),
    b: point.describe("The dimension's other end, in plan metres"),
    distance: z.number().min(-MAX_SIZE).max(MAX_SIZE).describe("The real distance from a to b in metres, as printed on the plan"),
  },
};
