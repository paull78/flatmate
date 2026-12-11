import { HEAD_CLEAR, MAX_WALL_THICKNESS, MIN_EDGE, MIN_WALL_THICKNESS } from "@fm/domain";
import { m, result, strict, type Tool } from "./register-kit";
import { MAX_WALLS, SCHEMAS } from "./schemas";
import type { DrawingTools } from "./tool-types";

/** Walls and rooms, and the ceiling (set_ceiling, registered among the wall tools). */
export function registerWalls(tool: Tool, tools: DrawingTools): void {
  tool(
    "draw_room",
    {
      description:
        "Draw a free-standing rectangular room: four walls from `corner`, its lower-left corner, `width` along x and `depth` along y, its walls `thickness` metres thick (default 0.20). A side on " +
        "an existing wall is refused (walls can't overlap); to extend a room, use add_wall for the new sides. The reply's result.walls gives the four wall ids, from the corner along x first.",
      inputSchema: strict(SCHEMAS.draw_room),
    },
    async (args) => result(await tools.drawRoom(args)),
  );
  tool(
    "add_wall",
    {
      description:
        "Add a straight wall from a to b, `thickness` metres thick (default 0.20). An end on a joint connects to it; an end on a wall splits it (T-junction). " +
        "A wall crossing another wall is refused. With on set to a loft's deck id, the wall stands on the loft (a " +
        "partition or knee wall): inside the deck, up to the ceiling or set_wall_top's height above the deck; it joins " +
        "only walls on that deck, ends flush against a wall on the floor it meets, holds doors and windows measured from the deck's top and makes no room. The reply's result.walls gives its id.",
      inputSchema: strict(SCHEMAS.add_wall),
    },
    async (args) => result(await tools.addWall(args)),
  );
  tool(
    "add_walls",
    {
      description:
        `Add up to ${MAX_WALLS} straight walls in one call, in order, for bigger layouts such as a maze. Each wall follows ` +
        "add_wall's rules: walls sharing an endpoint connect at one joint, an end on a wall splits it (T-junction), " +
        "crossings are refused, and on stands a wall on a deck. The whole list is checked first: if any wall is refused, nothing is drawn and the " +
        "reply names that wall. The reply's result.walls gives the new ids in the list's order.",
      inputSchema: strict(SCHEMAS.add_walls),
    },
    async (args) => result(await tools.addWalls(args)),
  );
  tool(
    "set_wall_length",
    { description: "Set a wall's length; its joint a stays, joint b moves along the wall and connected walls follow.", inputSchema: strict(SCHEMAS.set_wall_length) },
    async (args) => result(await tools.setWallLength(args)),
  );
  tool(
    "set_wall_thickness",
    { description: `Set a wall's thickness (${m(MIN_WALL_THICKNESS)} to ${m(MAX_WALL_THICKNESS)} m); it stays centred on its line and the rooms beside it update.`, inputSchema: strict(SCHEMAS.set_wall_thickness) },
    async (args) => result(await tools.setWallThickness(args)),
  );
  tool(
    "set_wall_top",
    {
      description: `Make a wall a half wall of this height above what it stands on (the floor, or its deck's top), or "ceiling" for a full wall again; a half wall on the floor still bounds rooms, and keeps ${m(HEAD_CLEAR)} m above its doors' and windows' heads.`,
      inputSchema: strict(SCHEMAS.set_wall_top),
    },
    async (args) => result(await tools.setWallTop(args)),
  );
  tool(
    "set_ceiling",
    { description: `Set the drawing's ceiling, its \`shape\`: flat at a height, or a shed or gable roof whose underside is the ceiling over the floor walls' outer box, from a preset or its low side, pitch (or \`highSide\`), the side it falls toward, its ends (a gable's hips) and its overhang; what's left out stays, and a low side given alone keeps the high side, the pitch following. Full walls rise to it and pieces hung at it follow it. Refused when a wall would be taller than it, a piece wouldn't fit under it, or a wall that follows it would keep less than ${m(HEAD_CLEAR)} m above a door's or window's head. \`structure\` draws or removes the roof's exposed rafters, purlins and ridge.`, inputSchema: strict(SCHEMAS.set_ceiling) },
    async (args) => result(await tools.setCeiling(args)),
  );
  tool(
    "move_joint",
    {
      description:
        "Move a joint (a wall end or corner) to a point; its walls follow. Where it lands within a millimetre of another joint it merges into it, and on a wall's body it splits that wall and joins it, " +
        "so a loose end dropped on a corner connects. Refused when a wall would collapse or two walls would run between the same joints.",
      inputSchema: strict(SCHEMAS.move_joint),
    },
    async (args) => result(await tools.moveJoint(args)),
  );
  tool(
    "move_walls",
    {
      description:
        "Move walls by a distance: every end of the walls given moves by the same amount, and the walls joined to them stretch. A column in their line moves with them, whole. " +
        "It moves exactly the walls given: to move a side that is in pieces, give every piece. Doors and windows stay on their walls; one a stretch would push off its wall refuses the move. " +
        "Pass objects with their layout to move pieces along, so a part of the plan shifts whole (to shorten a room in the middle: the walls beyond it and the pieces there); a piece left in a moved wall's way refuses the move, naming it and its layout. Decks, free columns and named areas stay where they are.",
      inputSchema: strict(SCHEMAS.move_walls),
    },
    async (args) => result(await tools.moveWalls(args)),
  );
  tool(
    "straighten_wall",
    {
      description:
        "Straighten a side: the wall given and the walls going on from it nearly in line are put exactly on one horizontal or vertical line (every joint along the side takes the same y, or x), so a slant of millimetres goes (get_drawing lists such a wall's angle). " +
        "The line most of the side already holds is kept, or the other when a piece is in the way. Refused for a side that is already straight, or more than a degree off both axes.",
      inputSchema: strict(SCHEMAS.straighten_wall),
    },
    async (args) => result(await tools.straightenWall(args)),
  );
  tool(
    "split_wall",
    {
      description:
        `Split a wall in two at \`offset\` metres along its room-side face from the face's start: both pieces keep the wall's thickness, height and finishes, and its doors and windows stay where they are. ` +
        `Refused inside a door or window, or where a piece would be shorter than ${m(MIN_EDGE)} m. The pieces are two walls: give each its own finish, or move the joint between them along the wall. The reply's result.walls gives both, the one from joint a first, which keeps the wall's id.`,
      inputSchema: strict(SCHEMAS.split_wall),
    },
    async (args) => result(await tools.splitWall(args)),
  );
  tool(
    "label_room",
    { description: "Label the closed room containing `point` with `name`. A room holds one label.", inputSchema: strict(SCHEMAS.label_room) },
    async (args) => result(await tools.labelRoom(args)),
  );
}
