import { MIN_AREA_SIZE, MIN_EDGE, SIZE_LIMITS } from "@fm/domain";
import { m, result, strict, type Tool } from "./register-kit";
import { SCHEMAS } from "./schemas";
import type { DrawingTools } from "./tool-types";

const { width: columnWidth, depth: columnDepth } = SIZE_LIMITS.column;

/** Named areas and columns. */
export function registerStructure(tool: Tool, tools: DrawingTools): void {
  tool(
    "add_area",
    {
      description:
        "Name part of a room without a wall, as small-home plans do: \"Kitchen\" and \"Living\" in one open room, a " +
        "\"Laundry\" nook. A named area is a rectangle square to the page, centred at `centre` (which must lie in a room), `width` by `depth` metres, " +
        `at least ${m(MIN_AREA_SIZE)} m a side; it may touch another area but not overlap it. It is a label only: its tag ` +
        "shows its name over its area, its rectangle cut to its room's clear floor; nothing else reads it, and the room " +
        "keeps its own label. Walls are never refused for it: one that moves through it cuts its area. The reply's result " +
        "gives its id; get_drawing lists it under its room's areas. Change it with set_area, remove it with delete.",
      inputSchema: strict(SCHEMAS.add_area),
    },
    async (args) => result(await tools.addArea(args)),
  );
  tool(
    "set_area",
    {
      description: "Rename, move or resize a named area: a new name, centre (in a room) or size (width, depth); what's left out stays, and add_area's rules apply.",
      inputSchema: strict(SCHEMAS.set_area),
    },
    async (args) => result(await tools.setArea(args)),
  );
  tool(
    "add_column",
    {
      description:
        "Add a column (a structural pillar): a rectangle in plan centred at `centre`, `width` along its rotation " +
        `(${m(columnWidth.min)} to ${m(columnWidth.max)} m) and \`depth\` across it (${m(columnDepth.min)} to ${m(columnDepth.max)} m). ` +
        "With its centre on a wall standing on the same base (within half the wall's thickness of its centreline) it goes in that wall's line, " +
        "splitting it: centred on the centreline and turned to the wall (rotation is ignored), at least as deep as the " +
        `wall, and it takes its base and top; at least ${MIN_EDGE * 100} cm of wall stays on each side and it can't cover a door or window. ` +
        "Elsewhere it stands free, turned `rotation` degrees counter-clockwise (default 0): on the floor inside a room, " +
        "its body clear of every wall (touching one is refused), or with `on` a loft's deck id on that deck. It reaches up " +
        "to the ceiling, or to `top`: a height above its base, or, for a free column on the floor, a loft's deck id (up " +
        "to its underside; the post under a loft). A loft a column stands on or reaches up to can't be moved, turned, " +
        "resized or deleted (the reason names the column); raising or lowering it moves the column's ends with it. " +
        "Its area leaves its room's, and " +
        "pieces can't overlap it. The reply's result gives the column id; get_drawing lists it under columns (inLineOf: " +
        "the two walls of its line), never under walls or joints. Change it with set_column and remove it with delete; " +
        "the wall tools refuse it and its joints.",
      inputSchema: strict(SCHEMAS.add_column),
    },
    async (args) => result(await tools.addColumn(args)),
  );
  tool(
    "set_column",
    {
      description:
        "Move, resize or turn a column, or give it a new top: a new centre, width, depth, rotation or top; what's left out stays, and " +
        "add_column's rules apply. A column in a wall's line slides along its wall: a new centre is taken onto the " +
        "wall's centreline, a new width keeps the centre, and its rotation follows the wall (a different one is " +
        "refused, and so is a new top: it keeps its wall's); a free column moves and turns. A refusal gives the reason; nothing changes.",
      inputSchema: strict(SCHEMAS.set_column),
    },
    async (args) => result(await tools.setColumn(args)),
  );
}
