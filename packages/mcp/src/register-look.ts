import { PROVISIONAL_METRES_PER_PIXEL } from "@fm/domain";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { result, strict, type Tool } from "./register-kit";
import { SCHEMAS } from "./schemas";
import type { LookReply } from "./tool-types";
import type { DrawingTools } from "./tool-types";

/**
 * look's picture as plain content, the image then its caption. No outputSchema or structuredContent: Claude Code
 * turns image results that carry them into text (import.08, issue 31208).
 */
function lookResult(r: LookReply): CallToolResult {
  if (!("png" in r)) return result(r);
  return {
    content: [
      { type: "image", data: Buffer.from(r.png).toString("base64"), mimeType: "image/png" },
      { type: "text", text: r.text },
    ],
    isError: false,
  };
}

/** The picture (look) and the underlay's scale. */
export function registerLook(tool: Tool, tools: DrawingTools): void {
  tool(
    "look",
    {
      description:
        "A PNG of the plan: the underlay faded grey, the walls, doors, windows, decks with their labels (a deck above " +
        "the cut as a dashed outline), a layout's pieces (default the first) with blocked zones and swings in amber with a \"!\", room names and dimension lines, metre rulers; plus a line with the region, metres per look pixel, y up, the layout, UNSCALED first while the " +
        "underlay is unscaled. Default region: the underlay with a margin, else the drawing. Read " +
        "coordinates in plan metres off the rulers (y up); pass a region { min, max } to zoom in. UNSCALED: the " +
        `picture is at a provisional ${PROVISIONAL_METRES_PER_PIXEL * 100} cm per pixel, its rulers not yet real lengths: scale it ` +
        "with scale_underlay first. With view \"3d\": the layout in 3D " +
        "from yaw and tilt (default: the panel's first view): floors, walls, decks and every piece at its " +
        "height, in parts and material colours where its kind has them, else as a coloured box (walls facing the camera " +
        "hidden, the ceiling not drawn), to check heights; no region, no rulers; `roof` shows it from outside, " +
        "`centre` and `zoom` frame it, `lofts` false hides lofts. Lighting: `shadows` true, `roofShadows` false; `sunDirection` 0–360° (315 default), `sunHeight` 5–90° (55 default). " +
        "With view \"section\": a section (its letter) in the layout; no region, no rulers. " +
        "Tracing a plan picture (the underlay): when get_drawing lists one, inspect it. If look's caption starts with " +
        "UNSCALED, find the longest printed dimension; zoom to small (~1 m) regions at both ends, read their metre " +
        "coordinates from rulers, and call scale_underlay with both points and its length. Check a second printed " +
        "dimension; if off by more than 2 %, stop and ask the user to set scale with the Scale tool. Trace the outer " +
        "shell with add_walls at its shown thickness; look after each batch, zoom on regions to check, fix with " +
        "set_wall_length and move_joint. Then add inner walls, doors (add_door), windows (add_window), and room names " +
        "(label_room). Leave furniture drawn on the plan out: layouts are the user's.",
      inputSchema: strict(SCHEMAS.look),
    },
    async (args) => lookResult(await tools.look(args)),
  );
  tool(
    "scale_underlay",
    {
      description:
        "Sets the underlay's scale from two points `a` and `b` in plan metres (read off look's rulers at the ends of a printed " +
        "dimension) and the real distance between them; a stays fixed, walls never move. Then check a second printed " +
        "dimension on the rulers: if it is off by more than 2 %, ask the user to set the scale with the Scale tool.",
      inputSchema: strict(SCHEMAS.scale_underlay),
    },
    async (args) => result(await tools.scaleUnderlay(args)),
  );
}
