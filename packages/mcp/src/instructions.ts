import { DECK_THICKNESS, OVERHANG, PLATFORM_TOP, DEFAULT_CEILING, DEFAULT_WALL_THICKNESS, kindConfigs, HEAD_CLEAR, PLAN_CUT, SEAT_BACK } from "@fm/domain";
import { loft, m, platform } from "./register-kit";

/** A kind's first configuration's range in height, "0.00–0.75", for the instructions' example (it can't drift). */
function rangeOf(kind: string): string {
  const c = kindConfigs(kind)[0];
  const bottom = c && typeof c.z === "number" ? c.z : 0;
  return `${m(bottom)}–${m(bottom + (c?.h ?? 0))}`;
}

export const INSTRUCTIONS =
  "Flatmate is a collaborative 2.5D floor-plan editor. Coordinates are metres with y pointing up; walls are " +
  `${m(DEFAULT_WALL_THICKNESS)} m ` +
  "thick unless get_drawing lists another thickness, joined at shared joints. Open or create a project first, then read it with get_drawing (large drawings: " +
  "pass a region). Tracing a plan picture (the underlay): follow the steps in look's description. " +
  "Each edit is checked like a person's (walls can't cross or overlap), one at a time; a refused edit changes nothing and says why. " +
  "PDF sheets, report: add_sheet. Vertical sections: add_section. " +
  "A group of walls inside a room (a stair core) cuts a hole in it, left out of its area and listed under its holes. A column (add_column) takes its area off its room too. " +
  "Layouts share walls and rooms; a piece is the same in each unless made an exception (move_object). An object's position is its " +
  "footprint's centre; at rotation 0 its front faces −y. An object must lie inside one room, off the walls, and not " +
  "overlap another object in the same layout (a rug may), but a chair may tuck under a desk or table (open, if it folds) on the " +
  `same surface, all but its back ${m(SEAT_BACK)} m; free floor counts the overlap once. ` +
  "An object's width is shared by all its configurations; place_object and set_size take a preset, a standard size " +
  "of the kind (default: the kind's), or an exact width and depth. Use zones are the free floor a piece needs on a side, " +
  "set per layout with set_zones; " +
  "get_drawing lists, per layout, every blocked use zone and door swing with what blocks it (a piece or a " +
  "wall): warnings, not refusals. A built-in unit opens into a table, a " +
  "desk or a bed (set_options) and opens and closes with set_configuration. " +
  "Doors and windows sit on a wall, shared by every layout, at an offset in metres from its joint a, within the wall and clear of other openings. " +
  "Heights: every wall, piece and the ceiling has a vertical range above the floor (0.00). Walls go to the ceiling " +
  `unless set_wall_top makes a half wall; set_ceiling sets it, flat (${m(DEFAULT_CEILING)} m by default) or a shed or gable roof, which add_dormer lifts in places; each piece has a ` +
  "height and an elevation per configuration (set_size; \"ceiling\" hangs it from the ceiling). " +
  "Two things collide only if they overlap on the plan and " +
  `in height: touching is fine, so a desk (${rangeOf("desk")}) fits under a loft bed (${rangeOf("loftBed")}); a top above the ` +
  "ceiling is refused; refusals give the ranges. A piece still lies inside one room, even above a half wall, and " +
  `openings keep ${m(HEAD_CLEAR)} m of wall above them and may stack. ` +
  `The plan is drawn as a horizontal cut at ${m(PLAN_CUT)} m, or half the ceiling under a low one (get_drawing's cut): walls ` +
  "ending below it draw as a thin outline, pieces wholly above it as a dashed outline with no symbol. " +
  "Decks: raised rectangles shared by every layout (add_deck, set_deck). " +
  `A solid deck fills from the floor to its top; a hollow one is a ${m(DECK_THICKNESS)} m slab ` +
  `under its top with room below. Presets: ${platform.name} (top ${m(platform.top)}, solid) and ${loft.name} (top ` +
  `${m(loft.top)}, hollow). Each piece stands on the floor or on one deck (get_drawing's on); its ` +
  "elevation is measured from the top of what it stands on, except \"ceiling\", which stays against the ceiling. A " +
  `piece on a deck lies inside it, or overhangs a deck up to ${m(PLATFORM_TOP)} high by ${m(OVERHANG)}, centre on it; a piece over a deck it doesn't stand on lies wholly below its underside. ` +
  "Levels: people view one level at a time, the floor or a loft (a deck top at or above the floor's cut), each " +
  "drawn as its own cut; get_drawing's levels lists them, the floor first. You work at the floor: look draws the " +
  "floor level, and without on, place_object and move_object follow the floor level's landing rule: a piece keeps " +
  "its current surface if it fits there (a loft included), else lands on the floor or on a deck below the floor's " +
  "cut (a platform), never on a loft, even where the floor under it is taken (the edit is then refused); to put a " +
  "piece on a loft, pass on with its deck id.";
