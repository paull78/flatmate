import { BALCONY_ZONE_DEPTH, DORMER_HEIGHT, DORMER_MIN_RISE, DORMER_MIN_WIDTH, DORMER_PITCH, DORMER_WIDTH } from "@fm/domain";
import { m, result, strict, type Tool } from "./register-kit";
import { SCHEMAS } from "./schemas";
import type { DrawingTools } from "./tool-types";

/** Roof windows and dormers. */
export function registerRoof(tool: Tool, tools: DrawingTools): void {
  tool(
    "add_roof_window",
    {
      description:
        "Add a roof window in a shed's or gable's slope: `centre` on the plan, a `kind` (plain, or balcony: two sashes " +
        `opening into a small balcony, drawn open, with a clear zone on the floor ${m(BALCONY_ZONE_DEPTH)} m deep from under its low edge, ` +
        "warned on like a door's swing), and a `preset` or a `width` " +
        "across the slope and a `length` along it (its true length; the plan shows length × cos pitch); large of its type by default. " +
        "It lies inside the walls' outer box, never on the overhang, within one slope (touching a ridge or hip at most), " +
        "which it keeps: an edit to the roof or the walls that would put a ridge or hip under it is refused. It overlaps no " +
        "other (touching is fine). It is drawn only: on the plan, in 3D with the roof and in sections; it " +
        "changes no height. An edit to the roof or the walls that would leave one outside these rules is refused. The " +
        "reply's result gives its id; get_drawing lists it under roof.windows with its slope.",
      inputSchema: strict(SCHEMAS.add_roof_window),
    },
    async (args) => result(await tools.addRoofWindow(args)),
  );
  tool(
    "set_roof_window",
    {
      description: "Move, resize or change the kind of a roof window, named by `roofWindow`: a new centre on the plan, a kind, a preset, a width or a length; what's left out stays, and add_roof_window's rules apply. Remove it with delete.",
      inputSchema: strict(SCHEMAS.set_roof_window),
    },
    async (args) => result(await tools.setRoofWindow(args)),
  );
  tool(
    "add_dormer",
    {
      description:
        "Add a shed dormer to a sloped roof: a box that lifts part of one slope, with its own roof at a gentle pitch. Give a centre over the slope: " +
        "the dormer sits on that slope, its front flush with the eave wall below and centred at that point along it; " +
        `${m(DORMER_WIDTH)} m wide (\`width\`) by default, its front's top (\`height\`) at ${m(DORMER_HEIGHT)} m (or ${m(DORMER_MIN_RISE)} m above the eaves if higher), its roof at ${DORMER_PITCH}°. ` +
        "Its back is where its roof meets the slope. " +
        "Under it the ceiling is the dormer's roof, so its headroom counts for walls, pieces and lofts. It stands on full walls to the ceiling " +
        "under its whole front, lies within one slope, and overlaps no other dormer or roof window; an edit to the roof or the walls that " +
        "would break this is refused. It is placed bare: add a window on the wall under its front with add_window. The reply's result " +
        "gives its id; get_drawing lists it under roof.dormers with its slope, its front's ends along the eave and its depth.",
      inputSchema: strict(SCHEMAS.add_dormer),
    },
    async (args) => result(await tools.addDormer(args)),
  );
  tool(
    "set_dormer",
    {
      description: `Move a dormer along its eave (a new \`centre\`) or change its width, its front's top (\`height\`) or its pitch; what's left out stays, and add_dormer's rules apply. Windows wholly within its front move with it. Remove it with delete. At least ${m(DORMER_MIN_WIDTH)} m wide.`,
      inputSchema: strict(SCHEMAS.set_dormer),
    },
    async (args) => result(await tools.setDormer(args)),
  );
}
