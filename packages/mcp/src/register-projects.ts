import { AREA_ABOVE_HEIGHT, MAX_LISTED_WALLS } from "./drawing";
import { m, result, strict, type Tool } from "./register-kit";
import { SCHEMAS } from "./schemas";
import type { DrawingTools } from "./tool-types";

/** Projects, and reading the drawing (get_drawing). */
export function registerProjects(tool: Tool, tools: DrawingTools): void {
  tool(
    "list_projects",
    { description: "List the projects on the server. Leaves the open drawing, like the project list in the web app.", inputSchema: strict({}) },
    async () => result(await tools.listProjects()),
  );
  tool(
    "create_project",
    { description: "Create a project named `name` and open it. Returns the (empty) drawing.", inputSchema: strict(SCHEMAS.create_project) },
    async (args) => result(await tools.createProject(args)),
  );
  tool(
    "open_project",
    { description: "Open a project by id and return its drawing.", inputSchema: strict(SCHEMAS.open_project) },
    async (args) => result(await tools.openProject(args)),
  );
  tool(
    "get_drawing",
    {
      description:
        "The open drawing: layouts (id, name, in order), walls (ids, joint ids, endpoints, lengths, on: the deck " +
        "a wall stands on, left out for the floor; top: a wall's height above what it stands on, " +
        "left out for a wall up to the ceiling; angle: degrees off its axis, when slightly off; and their " +
        "doors and windows by offset), joints, rooms " +
        `(labels with their floor finish or null; clear areas in m² net of holes, areaAbove150 (m² with ceiling ≥ ${m(AREA_ABOVE_HEIGHT)} m, where some is lower), outlines, floor outlines, holes, free ` +
        "floor per layout where furnished), unplaced " +
        "labels, decks (id, name, centre, width, depth, rotation, corners, top, solid, guards, range { bottom, top } in metres), " +
        "columns (id, centre, width, depth, rotation, range, inLineOf: the walls of its line or null, " +
        "on and top: the decks it stands on and reaches, left out when none; " +
        "not under walls or joints), " +
        "levels (the floor, then each deck top at or above its cut: height, name, deck ids, cut), " +
        "objects (kind, name, size per configuration, and its placement: centre, rotation, configuration, what it stands " +
        "on (on: \"floor\" or a deck id) and " +
        "use-zone sides with each zone (depth, two insets); placements per " +
        "layout instead, null where absent, when it differs; a stair adds stair { line: the decks it starts at and reaches, risers × riser, going, run; warnings; handrail(s) }), per layout the blocked clearances (each use zone or door swing a piece " +
        "or a wall overlaps, with ids), dimensions (ends, offset, length; " +
        "left out when none), sections (id: letter, a, b, side, depth (null: whole); left out when none) and " +
        "fields by key, counts, ceiling (a flat height, or a roof's low side), roof (shed or gable, its windows, dormers), outside (outside walls' finish), sheets (add_sheet; a report's first line, read_report its text) and the underlay (to trace): " +
        `{ bounds { min, max } in metres, metresPerPixel, scaled }, or null. A drawing of more than ${MAX_LISTED_WALLS} walls is an ` +
        "overview (counts, layouts, bounds, underlay, levels, sheets, sections); pass a region " +
        "{ min, max } to list only what touches that box.",
      inputSchema: strict(SCHEMAS.get_drawing),
    },
    async (args) => result(await tools.getDrawing(args)),
  );
}
