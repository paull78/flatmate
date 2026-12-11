// The tree house (houses.02): a tiny A-frame cabin under the A-frame preset, a gable from eave 0 at 60° with its ridge
// along x, a sleeping loft over the bathroom at the west end. No tree is drawn: the name is the tiny-house use.
//
//   y 4.65 ┌──────────────────────────────────────────────────────────────────────────────┐
//          │ (low)  linen  │ stove  range · counter · sink · fridge          plant        │   the roof meets the
//          │ shelf over wc │                                          chair               │   floor at y 0 and
//          │ wc        pocket                                   (rug) table         window│   4.8; the ridge at
//          │ shower      hooks ladder ↑                              chair                │   y 2.40, 4.16 high
//          │ vanity shelves│ chest       ← stair from below (DN)  sofa        bench, shelf│
//   y 0.15 └──────────────────────────────────────────────────────────────────────────────┘
//         x 0.15     2.55                                                          8.25
//
// The loft at 2.30 over x 0.15–2.875, y 1.35–3.45 (0.25 m past the bathroom's wall, for the ladder), a double mattress
// on it, a wall light over its head, a railing on its open sides; a rung ladder from the main room. No door: the stair
// from below is the only way in, a floor-length window where the door was (treefix.03). Cedar outside, shingles on the
// roof, the roof's structure exposed, no piece running into it (treefix.05). Furnished as a cabin someone lives in
// (cabin.03): a wood stove at the head of the kitchen run, its pipe through the north slope; storage in the low bands
// along both slopes and by the window; a rug and a pendant at the table.
import { anchorAt, motifDefaults, rectangleRoom, STRUCTURE_DEFAULTS } from "@fm/domain";
import { SAMPLE_FINISHES as F, fixed, opening, outsideWalls, piece, raised, roomWalls, wallThrough } from "../seed-kit";
import type { Step } from "../seed-kit";

const L = "s0";
const LOFT = "loft/k0";
const FREE = { x: 6.0, y: 2.4 }; // open floor under the ridge, where a raised piece is placed before it moves
const RAIL = { kind: "railing", height: 1 } as const;

export function treeHouseSteps(): Step[] {
  return [
    ...rectangleRoom({ x: 0.075, y: 0.075 }, 8.25, 4.65, "shell", 0.15).map(fixed),
    fixed({ type: "setCeiling", shape: "gable", height: 0, pitch: 60, falls: "-y" }),
    // The bathroom's wall in three: up to the roof at each end, and under the loft's slab (2.18) between.
    fixed({ type: "addWall", opId: "part-s", from: { at: { x: 2.6, y: 0.075 } }, to: { at: { x: 2.6, y: 1.35 } }, thickness: 0.1 }),
    fixed({ type: "addWall", opId: "part-m", from: { at: { x: 2.6, y: 1.35 } }, to: { at: { x: 2.6, y: 3.45 } }, thickness: 0.1 }),
    fixed({ type: "addWall", opId: "part-n", from: { at: { x: 2.6, y: 3.45 } }, to: { at: { x: 2.6, y: 4.725 } }, thickness: 0.1 }),
    (doc) => ({ type: "setWallTop", wallId: wallThrough(doc, { x: 2.6, y: 2.4 }).wall, top: 2.18 }),
    fixed({ type: "addDeck", opId: "loft", preset: "loft", at: { x: 1.525, y: 2.4 }, w: 2.75, d: 2.1, top: 2.3, name: "Sleeping loft", guardFront: RAIL, guardBack: RAIL, guardRight: RAIL }),
    // No door: the stair from below is the only way in (treefix.03); a floor-length fixed window where the door was.
    opening("w-east-floor", "window", { x: 8.325, y: 2.4 }, 0.8, { sill: 0, head: 2.0 }),
    opening("bath", "pocket", { x: 2.6, y: 2.9 }, 0.7, { side: "right", head: 2.0 }),
    opening("w-east", "window", { x: 8.325, y: 3.2 }, 0.5, { sill: 1.0, head: 2.0 }),
    opening("w-east-high", "window", { x: 8.325, y: 2.4 }, 0.6, { sill: 2.4, head: 3.2 }), // over the door, under the ridge
    opening("w-west-loft", "window", { x: 0.075, y: 2.4 }, 0.8, { sill: 2.6, head: 3.2 }),
    // Rooms and floors.
    fixed({ type: "labelZone", id: "tree-bath", at: { x: 1.35, y: 2.4 }, name: "Bathroom", finish: F.zellige }),
    fixed({ type: "labelZone", id: "tree-main", at: { x: 5, y: 2.4 }, name: "Main room", finish: motifDefaults("planks") }),
    outsideWalls(F.cedar),
    ...roomWalls("tree-main", F.sage),
    ...roomWalls("tree-bath", F.white, { finish: F.subway, height: 1.2 }),
    fixed({ type: "setRoofCovering", finish: motifDefaults("shingles") }),
    fixed({ type: "setRoofStructure", structure: { ...STRUCTURE_DEFAULTS } }),
    fixed({ type: "setDeckFinish", deckId: LOFT, finish: { ...motifDefaults("widePlanks"), colour: "#a99c8a" } }),
    // Up to the loft.
    fixed({ type: "placeStair", opId: "ladder", state: L, kind: "rungLadder", deck: LOFT, at: { x: 2.9, y: 1.9 }, shape: "straight", surface: null }),
    piece("bed", L, "mattress", { x: 1.35, y: 2.4 }, 2, 90, { deck: LOFT, preset: "Double" }),
    // The bathroom.
    piece("shower", L, "showerTray", { x: 0.55, y: 1.9 }, 0.8, 90, {}),
    piece("wc", L, "toilet", { x: 0.5, y: 2.95 }, 0.65, 90, { preset: "Standard" }),
    piece("vanity", L, "vanityUnit", { x: 2.25, y: 1.95 }, 0.5, 270, { preset: "60" }),
    // The kitchen along the north slope.
    piece("fridge", L, "fridge", { x: 6.1, y: 3.75 }, 0.6, 0, { preset: "Under-counter" }),
    piece("sink", L, "sinkUnit", { x: 5.4, y: 3.75 }, 0.6, 0, { preset: "80" }),
    piece("counter", L, "counter", { x: 4.7, y: 3.75 }, 0.6, 0, { preset: "60" }),
    piece("range", L, "range", { x: 4.1, y: 3.75 }, 0.6, 0, { preset: "60" }),
    // The way in from below, the only one: a stair up through the floor along the south slope, arriving at its west end;
    // 1.60 long as Paolo shortened it (treefix.04), its south guard clear of the rafters (treefix.05).
    fixed({ type: "placeObject", opId: "hatch", state: L, object: { kind: "stairFromBelow", size: { w: 0.9, d: 1.6, h: 1 } }, at: anchorAt({ x: 5.4, y: 1.15 }, 1.6, 90), rotation: 90, deck: null }),
    // The living end: a sofa under the south slope facing the round table, the chairs tucked under it so the aisle
    // between them is a person wide (cabin.04, treefix.05).
    piece("sofa", L, "sofa", { x: 7.0, y: 1.09 }, 0.9, 180, { preset: "2 seats" }), // its back clear of the rafters (treefix.05)
    piece("table", L, "roundTable", { x: 6.9, y: 2.87 }, 0.9, 0, {}),
    piece("chair-n", L, "chair", { x: 6.9, y: 3.37 }, 0.45, 0, {}),
    piece("chair-s", L, "chair", { x: 6.9, y: 2.37 }, 0.45, 180, {}),
    // Lived in (showcase.03): hooks on the bathroom wall by the stair's arrival (treefix.03), two frames on the bathroom wall's main-room side, a plant by the sofa,
    // one on the counter and one on the loft; a mirror over the vanity and a towel rail past the toilet.
    piece("hooks", L, "coatHooks", { x: 2.69, y: 1.45 }, 0.08, 90, { preset: "60" }),
    ...raised("frame-s", L, "picture", FREE, { x: 2.665, y: 1.0 }, { w: 0.2, d: 0.03, h: 0.3 }, 1.2, 90),
    ...raised("frame-n", L, "picture", FREE, { x: 2.665, y: 3.8 }, { w: 0.2, d: 0.03, h: 0.3 }, 1.2, 90),
    piece("plant", L, "plant", { x: 7.95, y: 3.55 }, 0.4, 0, { preset: "40" }),
    ...raised("rosette", L, "rosette", FREE, { x: 4.7, y: 3.8 }, { w: 0.3, d: 0.3, h: 0.3 }, 0.9, 0), // on the counter
    piece("rosette-loft", L, "rosette", { x: 2.65, y: 2.95 }, 0.3, 0, { deck: LOFT, preset: "30" }),
    piece("mirror", L, "mirror", { x: 2.535, y: 1.95 }, 0.03, 270, { preset: "Bathroom" }),
    ...raised("rail", L, "towelRail", FREE, { x: 0.2, y: 3.45 }, { w: 0.5, d: 0.1, h: 0.8 }, 0.85, 90),
    // Warm and stowed (cabin.03): a small wood stove at the head of the kitchen run, its pipe up through the north slope;
    // a storage bench under the hooks and a wall shelf over them; a chest under the low south side by the ladder; in the
    // bathroom a linen chest under the north slope, open shelves under the south one, a shelf over the toilet; a rug and a
    // pendant at the table.
    piece("stove", L, "woodStove", { x: 3.2, y: 3.75 }, 0.75, 0, { preset: "Small" }),
    piece("bench", L, "bench", { x: 8.025, y: 1.35 }, 0.45, 270, { preset: "Storage bench" }),
    ...raised("shelf-door", L, "shelf", FREE, { x: 8.125, y: 1.7 }, { w: 0.6, d: 0.25, h: 0.3 }, 1.75, 270), // over the bench, as Paolo cut it (treefix.04)
    piece("linen", L, "storageChest", { x: 1.4, y: 4.1 }, 0.45, 0, { preset: "80" }),
    piece("chest", L, "storageChest", { x: 3.1, y: 0.65 }, 0.45, 180, { preset: "80" }),
    piece("shelves", L, "shelf", { x: 1.4, y: 1.2 }, 0.4, 180, {}),
    ...raised("shelf-wc", L, "shelf", FREE, { x: 0.275, y: 2.8 }, { w: 0.8, d: 0.25, h: 0.3 }, 1.5, 90), // over the toilet
    piece("rug", L, "roundRug", { x: 6.9, y: 2.87 }, 1.6, 0, { preset: "160" }),
    piece("lamp-table", L, "domePendant", { x: 6.9, y: 2.87 }, 0.25, 0, { preset: "Small dome" }), // between two rafters (treefix.05)
    // Lights.
    piece("lamp-main", L, "globePendant", { x: 5, y: 2.4 }, 0.3, 0, {}),
    // Over the bed's head on the loft, above the west window: a wall light at the highest elevation clear of the ridge
    // beam and the end rafter over it (treefix.06).
    ...raised("lamp-bed", L, "wallLight", FREE, { x: 0.21, y: 2.4 }, { w: 0.12, d: 0.12, h: 0.22 }, 1.35, 90, LOFT),
    piece("lamp-bath", L, "ceilingLight", { x: 1.35, y: 2.4 }, 0.35, 0, { preset: "Flush" }),
    fixed({ type: "addRoofWindow", opId: "rw", at: { x: 4.5, y: 1.2 }, w: 0.6, l: 0.9 }),
    fixed({ type: "addSection", a: { x: 4.5, y: -0.5 }, b: { x: 4.5, y: 5.3 }, side: 1 }),
  ];
}
