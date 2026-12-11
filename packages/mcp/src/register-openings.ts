import { MIN_SECTION_LENGTH } from "@fm/domain";
import { m, result, strict, type Tool } from "./register-kit";
import { SCHEMAS } from "./schemas";
import type { DrawingTools } from "./tool-types";

/** Openings, and the lines: dimensions and sections. */
export function registerOpenings(tool: Tool, tools: DrawingTools): void {
  tool(
    "add_door",
    {
      description:
        "Add a door, an open passage or a curtain on a wall, from `offset` metres along it (measured from joint a) for " +
        "`width` metres, in its kind's width range. It opens to or hangs on `side` (left or right looking from joint a to " +
        "b); `hinge` is the end where it is hinged, a sliding door parks, a pocket door's pocket runs (one width of wall " +
        "past that end, checked like the door) or a folding door stacks. `glazed` gives it glass. It must lie within the wall and not overlap " +
        "another opening at its height (openings may stack). The reply's result gives the door id.",
      inputSchema: strict(SCHEMAS.add_door),
    },
    async (args) => result(await tools.addDoor(args)),
  );
  tool(
    "add_window",
    {
      description:
        "Add a window on a wall, from `offset` metres along it (measured from joint a) for `width` metres, in its kind's " +
        "width range. A casement opens to `side`, hinged at `hinge`; a two-leaf window opens to `side`. `sill` is its underside above the wall's bottom. `sheer` hangs a sheer " +
        "curtain and `shutterBox` adds a roller-shutter box, on the room side. `height: \"ceiling\"` makes a fixed window's top follow " +
        "the wall's top, a triangle or a sloped top under a gable, as get_drawing lists it. It must lie " +
        "within the wall and not overlap another opening at its height (a window may sit over a door). The reply's result gives the window id.",
      inputSchema: strict(SCHEMAS.add_window),
    },
    async (args) => result(await tools.addWindow(args)),
  );
  tool(
    "set_opening",
    {
      description:
        "Change an opening's (`opening`) kind, width, side, hinge, glazed, sill or height, or a window's sheer or shutterBox, or move it along its wall to `offset`; " +
        "what's left out stays. A new sill keeps its height, a new height keeps its sill. `height: \"ceiling\"` turns a fixed window's " +
        "top to follow the wall's top; a number turns it back to a rectangle that tall. Refused, changing nothing, " +
        "when it wouldn't fit its wall. It keeps its id.",
      inputSchema: strict(SCHEMAS.set_opening),
    },
    async (args) => result(await tools.setOpening(args)),
  );
  tool(
    "add_dimension",
    {
      description:
        "Add a dimension line measuring from `from` to `to`, drawn `offset` metres to the side (positive on the left " +
        "looking from `from` to `to`); dimension lines are shared by every layout. An end given at a joint or at " +
        "a room's floor corner where two walls meet at an angle (from get_drawing) is tied to it and follows the walls; " +
        "any other end, a step between walls of different thickness included, stays where given. The reply's result " +
        "gives the dimension id.",
      inputSchema: strict(SCHEMAS.add_dimension),
    },
    async (args) => result(await tools.addDimension(args)),
  );
  tool(
    "add_section",
    {
      description:
        `Add a section, a vertical cut along a straight line from a to b, at least ${m(MIN_SECTION_LENGTH)} m long, looking to \`side\` (left or right, going from a to b). ` +
        "It sees the whole drawing past the line, or only `depth` metres past it (zero: only the cut). It's shared by every layout and marked on the plan. The reply's " +
        "result gives its letter, the first free one from A to Z, which never changes; after Z it's refused. Nothing changes a section: delete it and add it again, which also " +
        "deletes its sheets and may give it another letter. Draw it with look (view \"section\"), print it with add_sheet (kind section).",
      inputSchema: strict(SCHEMAS.add_section),
    },
    async (args) => result(await tools.addSection(args)),
  );
}
