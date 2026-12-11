import { MOTIF_IDS, MOTIFS, motifsFor, PAPER_NAMES, SHEET_SCALES, SURROUNDINGS_VALUES, TRAILER_AXLES, TRAILER_HITCHES, sizeDigits, type MotifId } from "@fm/domain";
import { m, result, strict, type Tool } from "./register-kit";
import { SCHEMAS } from "./schemas";
import type { DrawingTools } from "./tool-types";

/** What a finish's size measures, per motif (the spec's motifs table); the ranges come from MOTIFS (finishes.20). */
const SIZE_MEANS: Record<MotifId, string> = {
  planks: "plank width", widePlanks: "plank width", herringbone: "plank width", squareTiles: "tile side", largeTiles: "short side",
  mosaic: "tile side", cementTiles: "tile side", plain: "no pattern, size", brick: "course", subwayTiles: "tile height",
  boardAndBatten: "batten width", shingles: "course", standingSeam: "seam spacing", corrugated: "rib spacing", roofTiles: "tile side",
};
/** "planks: plank width 0.10–0.40 (default 0.20); …; plain: no pattern, size 0", for set_finish's description. */
const MOTIF_SIZES = MOTIF_IDS.map((id) => {
  const { min, max, default: d } = MOTIFS[id].size;
  const digits = sizeDigits(id);
  return max === 0 ? `${id}: ${SIZE_MEANS[id]} ${max}` : `${id}: ${SIZE_MEANS[id]} ${m(min, digits)}–${m(max, digits)} (default ${m(d, digits)})`;
}).join("; ");

/** Across the drawing: rename, set_finish, set_project_field, delete. */
export function registerAcrossDrawing(tool: Tool, tools: DrawingTools): void {
  tool(
    "rename",
    {
      description:
        "Rename a room label, a layout or a piece (its object, in every layout), by `id`, to `name`. A deck, a named area and a sheet " +
        "keep their names in set_deck, set_area and set_sheet.",
      inputSchema: strict(SCHEMAS.rename),
    },
    async (args) => result(await tools.rename(args)),
  );
  tool(
    "set_finish",
    {
      description:
        "Set or remove a finish (a motif, base colour, strength, size and angle) on one target: label (a room's floor; " +
        "label_room first), deck (its floor), wallsOf (a room label: its walls' default), outside (the house's outside " +
        "walls' default), wall with side (one side: it becomes custom, starting from what it shows; reset, with no motif, " +
        "returns it to the default it faces; a wall on a loft takes no default: custom or nothing), or roof (a shed or gable's covering). With wall, wallsOf or outside, lower " +
        `sets the band up to height instead. Floors take ${motifsFor("floor").join(", ")}; walls ${motifsFor("wall").join(", ")}; ` +
        `the roof ${motifsFor("roof").join(", ")}. get_drawing lists the defaults and custom sides. "none" removes the part ` +
        "named; a custom side keeps a finish. A new motif keeps the colour and direction and takes its own size and " +
        "strength; the same motif keeps the fields left out. " +
        `What size measures, in metres: ${MOTIF_SIZES}. Angle: lines along x at ${MOTIFS.planks.angle}; herringbone's ` +
        `default ${MOTIFS.herringbone.angle} runs its zigzag along x. A value out of range is refused with the range.`,
      inputSchema: strict(SCHEMAS.set_finish),
    },
    async (args) => result(await tools.setFinish(args)),
  );
  tool(
    "set_project_field",
    {
      description:
        "Set `key`, one of the drawing's title block fields (client, address, revision…), printed on its PDF sheet " +
        "(get_drawing lists the set ones under fields). An empty value clears it. The same goes for the sheet set's settings: " +
        "north (whole degrees clockwise from up on the plan, an arrow on every sheet with a plan; empty: no arrow), " +
        `paper (${PAPER_NAMES.join(", ")}; empty: ${PAPER_NAMES[0]}), generalScale (the N of a scale of one to N, one of ${SHEET_SCALES.join(", ")}; empty: fit the drawing to the paper), ` +
        "accent (a colour as #rrggbb in lower case), issueDate (prints as typed; empty: today's) and the studio's letterhead, studioName, studioAddress and studioContact. " +
        `Also surroundings (what the 3D view shows around the house, one of ${SURROUNDINGS_VALUES.map((s) => s.value).join(", ")}; empty: None; printed on no sheet) ` +
        `and, on wheels, the trailer: trailerHitch (${TRAILER_HITCHES.join(" or ")}, the end of the walls' box's longer side the drawbar is on; empty: high), ` +
        `trailerAxles (${TRAILER_AXLES.join(" or ")}; empty: ${TRAILER_AXLES[0]}) and tongueBox (on; empty: none). A wrong value is refused with what it must be.`,
      inputSchema: strict(SCHEMAS.set_project_field),
    },
    async (args) => result(await tools.setProjectField(args)),
  );
  tool(
    "delete",
    {
      description:
        "Delete walls (with their doors and windows), columns (one in a wall's line heals the wall), joints (a corner takes its walls; " +
        "a joint between two walls in line joins them into one, refused when they differ), room labels, openings, dimensions, decks, holes, named areas, roof windows, dormers (with their windows), sections (by letter, with their sheets) or pieces by id, `ids`, as one edit. A piece needs layout. An exception (get_drawing's linked: false) leaves that layout only; " +
        "a piece the same in every layout is deleted from every layout, as on the canvas: to take it out of one, first make it an exception there (move_object everyLayout: false). " +
        "Deleting a wall that cut another stitches the pieces it leaves back into one wall when they are in line and alike. " +
        "A piece left in no layout is gone. A deck a piece stands on is refused: move the piece off, or delete it in " +
        "the same call when it stands there in that layout only. A layout id deletes a layout, on its own in the call, with the pieces only it held; the last one stays.",
      inputSchema: strict(SCHEMAS.delete),
    },
    async (args) => result(await tools.delete(args)),
  );
}
