import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { ErrorCode, McpError, type ToolAnnotations } from "@modelcontextprotocol/sdk/types.js";
import { INSTRUCTIONS } from "./instructions";
import { registerAcrossDrawing } from "./register-drawing";
import { registerDecks } from "./register-decks";
import { registerLook } from "./register-look";
import { registerOpenings } from "./register-openings";
import { registerPieces } from "./register-pieces";
import { registerProjects } from "./register-projects";
import { registerRoof } from "./register-roof";
import { registerSheets } from "./register-sheets";
import { registerStructure } from "./register-structure";
import { registerWalls } from "./register-walls";
import type { DrawingTools } from "./tool-types";

// The MCP surface: tool names, annotations and the server; each group registers its tools with their descriptions in
// register-*.ts, their input schemas in schemas-*.ts (toolsreview.08). Behaviour lives in tools.ts (and its groups) and session.ts.

export const TOOL_NAMES = [
  "list_projects", "create_project", "open_project", "get_drawing", "draw_room", "add_wall", "add_walls",
  "set_wall_length", "set_wall_thickness", "set_wall_top", "set_ceiling", "move_joint", "move_walls", "split_wall", "straighten_wall", "label_room", "rename", "set_finish", "set_project_field", "delete",
  "add_deck", "set_deck", "add_hole", "set_hole", "add_roof_window", "set_roof_window", "add_dormer", "set_dormer", "add_area", "set_area", "add_column", "set_column", "place_object", "move_object", "set_stair", "place_set", "break_apart", "add_stair", "set_configuration", "set_size", "set_zones", "set_options", "set_colour", "set_stair_below", "add_layout", "copy_layout",
  "add_door", "add_window", "set_opening", "add_dimension", "add_section", "look", "scale_underlay",
  "add_sheet", "set_sheet", "delete_sheet", "move_sheet", "read_report",
] as const;
type ToolName = (typeof TOOL_NAMES)[number];

/**
 * What a tool does to the drawing, for its annotations: read reads only; open changes which drawing is open (stored
 * drawings stay); add creates rows; set overwrites values (the same call again changes nothing); rescale overwrites
 * relative to the current value, so a second call changes it again (scaleUnderlay multiplies the scale).
 */
type Effect = "read" | "open" | "add" | "set" | "rescale";
const EFFECTS: Record<ToolName, Effect> = {
  get_drawing: "read", look: "read", read_report: "read",
  list_projects: "open", open_project: "open",
  create_project: "add", draw_room: "add", add_wall: "add", add_walls: "add", add_deck: "add", add_hole: "add", add_roof_window: "add", add_dormer: "add", add_area: "add", add_column: "add", place_object: "add", add_stair: "add", add_layout: "add",
  copy_layout: "add", add_door: "add", add_window: "add", add_dimension: "add", add_section: "add", label_room: "add", add_sheet: "add",
  set_wall_length: "set", set_wall_thickness: "set", set_wall_top: "set", set_ceiling: "set", move_joint: "set", rename: "set", move_walls: "rescale", split_wall: "add", straighten_wall: "set", set_finish: "set",
  set_project_field: "set", delete: "set", set_deck: "set", set_hole: "set", set_roof_window: "set", set_dormer: "set", set_area: "set", set_column: "set", move_object: "set", set_configuration: "set", set_size: "set", set_zones: "set",
  set_options: "set", set_opening: "set", set_stair: "set", set_colour: "set", set_stair_below: "set", break_apart: "set", place_set: "add", set_sheet: "set", delete_sheet: "set", move_sheet: "set",
  scale_underlay: "rescale",
};
/** Every tool works only on the Flatmate server's drawings, so none is open-world. */
const HINTS: Record<Effect, ToolAnnotations> = {
  read: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  open: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  add: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  set: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  rescale: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
};
const EFFECT_OF = new Map<string, Effect>(Object.entries(EFFECTS));

/** A tool's annotations: a title from its name ("get_drawing" → "Get drawing") and the hints of its effect. */
function annotationsOf(name: string): ToolAnnotations {
  const words = name.replaceAll("_", " ");
  const effect = EFFECT_OF.get(name);
  return { title: words.charAt(0).toUpperCase() + words.slice(1), ...(effect === undefined ? {} : HINTS[effect]) };
}

/** The open drawing as a resource: get_drawing's reply without a region, for a client to attach as context. */
export const DRAWING_URI = "flatmate://drawing";

export function createMcpServer(tools: DrawingTools): McpServer {
  const server = new McpServer({ name: "flatmate", version: "0.1.0" }, { instructions: INSTRUCTIONS });
  /** registerTool with the tool's annotations added. */
  const tool: typeof server.registerTool = (name, config, cb) => server.registerTool(name, { ...config, annotations: annotationsOf(name) }, cb);
  server.registerResource(
    "drawing",
    DRAWING_URI,
    { title: "Open drawing", description: "The open drawing as get_drawing returns it without a region.", mimeType: "application/json" },
    async (uri) => {
      const r = await tools.getDrawing();
      if (r.isError) throw new McpError(ErrorCode.InvalidRequest, r.text);
      return { contents: [{ uri: uri.href, mimeType: "application/json", text: r.text }] };
    },
  );
  // Registered in this order, which is tools/list's order.
  registerProjects(tool, tools);
  registerWalls(tool, tools);
  registerAcrossDrawing(tool, tools);
  registerDecks(tool, tools);
  registerRoof(tool, tools);
  registerStructure(tool, tools);
  registerPieces(tool, tools);
  registerOpenings(tool, tools);
  registerLook(tool, tools);
  registerSheets(tool, tools);
  return server;
}
