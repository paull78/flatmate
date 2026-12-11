import { EDGE_TOLERANCE, FAN_HEADROOM, MAX_GUARD_HEIGHT, MIN_GUARD_HEIGHT, OBJECT_KINDS, PLATFORM_TOP } from "@fm/domain";
import { m, result, strict, type Tool } from "./register-kit";
import { SCHEMAS } from "./schemas";
import type { DrawingTools } from "./tool-types";

/** The stair kinds an L can be made of, from the kinds table: "stair, openStair and storageStair". */
const TURNING_KINDS = ((ids: string[]) => `${ids.slice(0, -1).join(", ")} and ${ids.at(-1) ?? ""}`)(
  OBJECT_KINDS.filter((k) => !k.retired && k.stair?.turns === true).map((k) => k.id),
);

/** Pieces, with the stair tools and the layouts, in the order they are registered. */
export function registerPieces(tool: Tool, tools: DrawingTools): void {
  tool(
    "place_object",
    {
      description:
        "Place a new object of a kind in a layout, centred at `centre`, turned by `rotation`, in its first configuration, at the kind's " +
        "default size, a preset of the kind, or `width` and `depth`, its height `height` if given; `name` names it, `colour` colours it. " +
        "It must fit: inside one room, off the walls, clear of the layout's other " +
        "objects (a rug overlaps any object, blocks no use zone or door swing and takes no free floor; a wheelWell may run under walls and stands on the floor only; a beam's ends may run into walls, its centre in a room, it may pass over a platform, and it stands in every layout). A piece whose elevation is \"ceiling\" (a beam, a cooker hood, a ceiling light) hangs from what is over it: the ceiling, or a loft's underside; a hung light or ceilingFan also hangs from a beam over it. A woodStove's flue or a fireplace's chimney rises through any loft, beam and the roof, refusing nothing. A ceilingFan's blades must be " + `${m(FAN_HEADROOM)}` + " m above what it stands on: under a low ceiling use its Low profile preset; no fan fits under a loft. It stands on `on` (\"floor\" or a deck id), or without it where it lands at the floor level: the " +
        "floor if it fits there, else a deck below the floor's cut (a platform) under its centre; putting it on a loft needs `on`. " +
        "A piece too tall for what's over it is refused with the ranges: it never lowers by itself, so pass a lower `height`. " +
        "A stair stands in every layout and links to a deck only when `reaches` names it (touching a deck's edge " +
        "links nothing); its height follows that deck, its risers and going are derived (set_size and set_stair change them); " +
        `its handrails start as none on a stair rising ${m(PLATFORM_TOP)} m or less, else glass when the deck's side or hole it arrives on is glass, else railing. ` +
        "A stairFromBelow takes `guard` and `sides` (see set_stair_below). " +
        "It goes into every layout where it fits, else this one only, result.note naming where it didn't fit; " +
        "everyLayout false places it in this layout only, true in every layout or nowhere. " +
        "The reply's result gives the object id.",
      inputSchema: strict(SCHEMAS.place_object),
    },
    async (args) => result(await tools.placeObject(args)),
  );
  tool(
    "move_object",
    {
      description:
        "Move or turn an object in one layout: `centre` is the new centre (default: where it is), `rotation` the new " +
        "angle (default: as it is); turning keeps the centre. `on` puts it on \"floor\" or a deck id; with only `on` it " +
        "stays where it is on the plan. Moved or turned without `on`, it stays on its surface if it fits there, else " +
        "lands on the floor, else on a deck below the floor's cut (a platform) under its centre; putting it on a loft needs `on`. " +
        "A stair keeps what it reaches wherever it goes; `reaches` links it to a deck id or, with \"nothing\", unlinks it " +
        "(its height stays). A piece the same in every layout moves in every layout, refused where it doesn't fit; an exception " +
        "(get_drawing's linked: false) moves in this layout only. everyLayout links or unlinks it. " +
        "A group: `objects` in place of `object` moves pieces of this layout as one edit, all or none, as a drag of a selection does: " +
        "`centre` is the new centre of their bounding box, `turn`, in quarter turns, turns the group about it, each piece with it; " +
        "each keeps its surface; rotation, on, reaches and everyLayout are for one piece.",
      inputSchema: strict(SCHEMAS.move_object),
    },
    async (args) => result(await tools.moveObject(args)),
  );
  tool(
    "add_stair",
    {
      description:
        "Put a stair or ladder up to a deck's edge, as the Object tool's stair gesture does: `at` is where the middle " +
        `of the stair's back goes, a point on one of the deck's edges within ${EDGE_TOLERANCE * 100} cm. The stair stands on the floor with its ` +
        "back on the edge, facing away from the deck, and reaches that deck (`reaches`): its height is its top, its width " +
        "the kind's, its run the kind's recommended run for that height (set_size changes them). An edge takes a " +
        "stair when the deck's top is above the floor, the edge is at least as long as the stair is wide, and it is " +
        "not flush against a wall. A spiral's landing is its way off and runs along the edge from `at`, so a spiral too near " +
        "that end of the edge moves along it until the landing's back is on the edge. `shape` l-left or l-right makes an L instead: the upper flight with its back on the " +
        "edge, at its foot a solid square landing as wide as the flight, halfway up (each flight takes half the " +
        "risers), and the lower flight turning off the landing's side down to the floor. Left and right are as seen " +
        "from the floor facing the edge: l-left puts the lower flight on the left. Only " + TURNING_KINDS + " turn: " +
        "any other kind doesn't turn and makes no L. Each flight of an L needs two risers, so a Platform preset deck " +
        "takes only a straight flight. Every part must fit like any piece, and stands in every layout. `handrail` " +
        `(railing, glass or none) is what every flight's handrails are, both sides; without it, none on a stair rising ${m(PLATFORM_TOP)} m or less, else glass if the side or hole it arrives on is glass, else railing, ` +
        "kept when the deck changes later (set_stair changes it). A " +
        "refusal gives the reason; nothing changes. The reply's result gives the flight's object id; for an L, " +
        "object is the upper flight, objects both flights (upper, lower) and deck the landing's deck id. " +
        "storageSteps are two or three deep steps with a drawer in each riser, for a platform; winderStair turns a quarter at its foot " +
        "through three winders, entered from its front square's right, or left by a wall (set_stair leftEntry).",
      inputSchema: strict(SCHEMAS.add_stair),
    },
    async (args) => result(await tools.addStair(args)),
  );
  tool(
    "set_configuration",
    {
      description:
        "Set an object's configuration (`config`) in one layout (e.g. a murphy bed folded or down); the back edge stays " +
        "where it is and the footprint grows or shrinks forward.",
      inputSchema: strict(SCHEMAS.set_configuration),
    },
    async (args) => result(await tools.setConfiguration(args)),
  );
  tool(
    "set_size",
    {
      description:
        "Set an object's size in every layout, either from a preset of its kind (every configuration's width and " +
        "depth) or as a width, shared by all its configurations, and the depth, height or elevation of one configuration " +
        "(`config`; default: its first); not both. `backArm` and `leftArm` set an L piece's arm depths. Heights alone keep the width and depth. The back edge stays.",
      inputSchema: strict(SCHEMAS.set_size),
    },
    async (args) => result(await tools.setSize(args)),
  );
  tool(
    "set_zones",
    {
      description:
        "Turn an object's use zones on or off by side (front, back, left, right) in one layout, or set a side's depth and its two insets along " +
        "the side; sides left out stay as they are, and other layouts keep theirs. A use zone is the free floor the piece " +
        "needs on that side; get_drawing lists the sides and their zones.",
      inputSchema: strict(SCHEMAS.set_zones),
    },
    async (args) => result(await tools.setZones(args)),
  );
  tool(
    "set_options",
    {
      description:
        "Set the options of `object`, in every layout, as one edit; what's left out stays. opensInto switches a built-in unit " +
        "between opening into a table, a desk or a bed, its sizes kept (open or close it with set_configuration); a " +
        "switch drops the other options, so it is sent first. computer turns \"With computer\" on or off for a desk or " +
        "a desk with chair: a monitor at the back, a keyboard and a mouse on its top. roundChairs turns \"Round chairs\" " +
        "on or off for a table or desk with chairs, or a loose chair: round seats and curved backs. Options never change " +
        "a piece's size or fit. get_drawing lists the ones on as options: [\"computer\", \"roundChairs\"].",
      inputSchema: strict(SCHEMAS.set_options),
    },
    async (args) => result(await tools.setOptions(args)),
  );
  tool(
    "set_stair",
    {
      description:
        "Set a stair's (`object`) target riser, its going, its handrails (railing, glass or none: handrail for a spiral's one or both sides of a flight, handrailLeft and handrailRight for one side as you walk up; a rung ladder has none), a rung ladder's hooks, a winder stair's leftEntry, or several as one edit, in every layout. " +
        "Each side is shared by both flights of an L: given on either flight, it sets both; a riser or going sets only the flight named. A target riser sets the " +
        "riser count (the rise over it, rounded up) and keeps the run, so the going gives way; it stays what you asked " +
        "when the rise changes. A going keeps the riser and sets the run, its back edge staying; a run that no longer " +
        "fits is refused. get_drawing's stair line gives the result; the rules of thumb are warnings.",
      inputSchema: strict(SCHEMAS.set_stair),
    },
    async (args) => result(await tools.setStair(args)),
  );
  tool(
    "place_set",
    {
      description:
        "Place a `set` of pieces in `layout` as one edit, all or none, centred at `centre` and turned by `rotation`: bedAndNightstands (a bed with a nightstand each side, flush at the head) " +
        "or sofaAndRug (a sofa, a coffee table and a rug under it). They stand exactly as listed, turned together about the " +
        "overall box's centre, with no snapping. Each is then an independent piece, with nothing linking them. If one doesn't " +
        "fit, nothing is placed and the reason says which.",
      inputSchema: strict(SCHEMAS.place_set),
    },
    async (args) => result(await tools.placeSet(args)),
  );
  tool(
    "break_apart",
    {
      description:
        "Split a table or desk with chairs into its table and loose chairs, in every layout, each exactly where the set " +
        "draws it and on the same surface, as one edit. The set's object goes, and each chair then moves alone; there's no " +
        "regrouping. Refused for any other piece.",
      inputSchema: strict(SCHEMAS.break_apart),
    },
    async (args) => result(await tools.breakApart(args)),
  );
  tool(
    "set_colour",
    {
      description:
        "Colour pieces (`objects`) to match furniture someone owns: one colour on each piece's main material (a sofa's fabric, a " +
        "table's top, a bed's frame, a wardrobe's or a fridge's body), shown in 3D only; the plan and PDF stay white, and " +
        "a set's chairs keep theirs. Give a swatch name of the material or #rrggbb, or null for the default; several " +
        "pieces take one colour as one edit, shared by every layout. Refused: a kind with no material (bathroom " +
        "ceramics, plants, lights, fireplaces, stairs), a name off the material's list, a colour near the selection " +
        "blue. get_drawing lists colour and, for a swatch, its name.",
      inputSchema: strict(SCHEMAS.set_colour),
    },
    async (args) => result(await tools.setColour(args)),
  );
  tool(
    "set_stair_below",
    {
      description:
        "Set up a stairFromBelow (`object`): the opening of a stair coming up from the storey below, its back edge where you arrive. " +
        `Its guard is Railing or Glass, one kind and height (${m(MIN_GUARD_HEIGHT)} to ${m(MAX_GUARD_HEIGHT)} m, its height in get_drawing's sizes) on every ` +
        "side that is on: left, right and end, named as you walk up toward the back edge, which is never guarded. Switch " +
        "a side off to leave it open; a wall along a side closes it, with no guard there. Shared by every layout. " +
        "get_drawing lists guard and sides. place_object takes the same guard and sides.",
      inputSchema: strict(SCHEMAS.set_stair_below),
    },
    async (args) => result(await tools.setStairBelow(args)),
  );
  tool(
    "add_layout",
    { description: "Add an empty layout named `name` after the last one. The reply's result gives its id.", inputSchema: strict(SCHEMAS.add_layout) },
    async (args) => result(await tools.addLayout(args)),
  );
  tool(
    "copy_layout",
    {
      description: "Add a layout named `name` holding a copy of every object placement of `layout`. The reply's result gives its id.",
      inputSchema: strict(SCHEMAS.copy_layout),
    },
    async (args) => result(await tools.copyLayout(args)),
  );
}
