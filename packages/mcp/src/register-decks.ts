import { DECK_THICKNESS, MAX_DECK_TOP, MIN_DECK_SIZE, MIN_DECK_TOP } from "@fm/domain";
import { loft, m, platform, result, strict, type Tool } from "./register-kit";
import { SCHEMAS } from "./schemas";
import type { DrawingTools } from "./tool-types";

/** Decks and their holes. */
export function registerDecks(tool: Tool, tools: DrawingTools): void {
  tool(
    "add_deck",
    {
      description:
        "Add a deck (a raised platform or loft, shared by every layout) centred at `centre`, width along x and depth " +
        `along y before rotation, from a preset: platform (the default; top ${m(platform.top)}, solid) or loft (top ` +
        `${m(loft.top)}, hollow, a ${m(DECK_THICKNESS)} m slab); name, top, solid, guard (or \`guards\` per side) and rotation override the preset's. It ` +
        "is refused unless it lies over the building, crosses no wall taller than its underside, overlaps no other " +
        `deck (touching is fine), stays under the ceiling, and measures at least ${m(MIN_DECK_SIZE)} m a side with a top ` +
        `from ${m(MIN_DECK_TOP)} to ${MAX_DECK_TOP} m. The reply's result gives the deck id.`,
      inputSchema: strict(SCHEMAS.add_deck),
    },
    async (args) => result(await tools.addDeck(args)),
  );
  tool(
    "set_deck",
    {
      description:
        "Change a deck's name, centre, width, depth, rotation, top, solid flag, guard or `guards` per side; what's left out stays, and " +
        "add_deck's limits apply. A new centre alone moves it and carries the pieces standing on it, in every layout, " +
        "and its holes. A turn turns its holes with it. A new size, even with a new centre in the same call, is a " +
        "resize: its pieces stay where they are on the plan, and so do its holes. A new top raises or lowers its pieces with it. A move, a resize or a new top is refused if a piece no longer " +
        "fits. A deck can't be " +
        "turned or deleted while a piece stands on it, nor moved, turned, resized or deleted while a column stands on " +
        "it or reaches up to it (the reason names the column); a new top moves those columns' ends with it.",
      inputSchema: strict(SCHEMAS.set_deck),
    },
    async (args) => result(await tools.setDeck(args)),
  );
  tool(
    "add_hole",
    {
      description:
        "Cut a rectangular hole through a deck, as a stairwell: centred at `centre` in plan coordinates, `width` and " +
        "`depth` along the deck's own width and depth (it turns with the deck). It lies inside the deck and may reach its " +
        `edge (a notch), with \`guard\` on its sides (default: a railing on a deck high enough to need one), at least ${m(MIN_DECK_SIZE)} m a side, overlapping no other hole of the deck (touching is fine). ` +
        "Nothing stands on the deck over a hole, and a piece, wall or column below whose part inside the deck lies in a " +
        "hole may rise through it, whatever its height: a ship's ladder up to a loft stands in its hole. A stair caught on " +
        "a hole's side (add_stair) hangs into the hole. Moving or turning the deck carries its holes; a resize leaves them " +
        "where they are on the plan and is refused if one would lie outside; deleting the deck deletes its holes. The reply's result gives the hole id; get_drawing lists it " +
        "under its deck's holes, with the slab's area.",
      inputSchema: strict(SCHEMAS.add_hole),
    },
    async (args) => result(await tools.addHole(args)),
  );
  tool(
    "set_hole",
    {
      description: "Move or resize a hole: a new centre (plan coordinates), width, depth or guard; what's left out stays, and add_hole's rules apply. Remove it with delete.",
      inputSchema: strict(SCHEMAS.set_hole),
    },
    async (args) => result(await tools.setHole(args)),
  );
}
