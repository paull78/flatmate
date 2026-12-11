// The attic home (houses.02), furnished as Paolo drew it (atticfix.02): a one-storey house under a gable whose eaves
// come down to a 1.00 m knee wall at 40°, the ridge along x at 4.36, every room under the slopes. Three shed dormers on
// the south slope give standing room and windows at the eave: the bedroom's desk, the bathroom's shower, and the living
// room's floor-length window. No door: the way in is a stair from below in the hall.
//
//   y 8.0 ┌───────────────────┬─────────────┬───────────────────────────┐
//         │ low shelf  ▭ rw   │ (low)  ▭ rw │ chest  sofa  ▭ rw  plant  │   plain roof windows on the north
//         │                   │ stair from  │   tv   coffee   sofa      │   slope
//         │ bed ┃      wardr. ⇆ below,hooks↔ passage   kitchen run  ▢ │← a window 4.00 wide from 1.70 to
//   ridge ┤ head┃             ├──⇆ pocket───┤  on the hall's wall shelf │   the ceiling (east gable)
//         │ shelf             │vanity  bidet│     extending table       │
//         │ (low)  ╔desk╗     │╔cab. shower╗│     ╔floor-length╗        │   three dormers, fronts at 2.40
//   y 0.0 └────────╨────╨─────┴─╨──────────╨┴─────╨────────────╨────────┘
//        x 0.0             3.6            6.2                         10.4
//
// Larch outside, clay tiles on the roof, the roof's structure exposed; plaster walls in sky, sand and sage.
import { motifDefaults, rectangleRoom, STRUCTURE_DEFAULTS } from "@fm/domain";
import { SAMPLE_FINISHES as F, fixed, opening, outsideWalls, piece, raised, roomWalls } from "../seed-kit";
import type { Step } from "../seed-kit";

const L = "s0";
const FREE = { x: 8.2, y: 4.6 }; // open floor under the ridge, where a raised piece is placed before it moves
const DORMER = { falls: "-y", height: 2.4, pitch: 5 } as const;
const CHAIR = { w: 0.45, d: 0.45, h: 0.9 };

/** A piece as Paolo placed it (atticfix.02): `anchor` the middle of its back edge, as the drawing stores it. */
const at = (opId: string, kind: string, anchor: { x: number; y: number }, rotation: number, size: { w: number; d: number; h?: number }): Step =>
  fixed({ type: "placeObject", opId, state: L, object: { kind, size }, at: anchor, rotation, deck: null });

export function atticHomeSteps(): Step[] {
  return [
    ...rectangleRoom({ x: 0.1, y: 0.1 }, 10.2, 7.8, "shell", 0.2).map(fixed),
    fixed({ type: "setCeiling", shape: "gable", height: 1, pitch: 40, falls: "-y" }),
    // Partitions to the roof: the bedroom's, the living room's, and the bathroom's off the hall.
    fixed({ type: "addWall", opId: "part-w", from: { at: { x: 3.6, y: 0.1 } }, to: { at: { x: 3.6, y: 7.9 } }, thickness: 0.1 }),
    fixed({ type: "addWall", opId: "part-e", from: { at: { x: 6.2, y: 0.1 } }, to: { at: { x: 6.2, y: 7.9 } }, thickness: 0.1 }),
    fixed({ type: "addWall", opId: "part-bath", from: { at: { x: 3.6, y: 4.0 } }, to: { at: { x: 6.2, y: 4.0 } }, thickness: 0.1 }),
    // Three dormers on the south slope, each with a window in its front.
    fixed({ type: "addDormer", opId: "dormer-bed", at: 1.9, w: 1.6, ...DORMER }),
    fixed({ type: "addDormer", opId: "dormer-bath", at: 4.9, w: 2.0, ...DORMER }),
    fixed({ type: "addDormer", opId: "dormer-living", at: 8.3, w: 2.0, ...DORMER }),
    opening("w-bed", "casement", { x: 1.9, y: 0.1 }, 0.9, { sill: 1.0, head: 2.3 }),
    opening("w-bath", "casement", { x: 4.78, y: 0.1 }, 0.45, { sill: 1.2, head: 2.2 }),
    opening("w-living", "twoLeaf", { x: 8.3, y: 0.1 }, 1.4, { sill: 0.15, head: 2.25 }), // floor-length
    // The east gable: no door (the way in is the stair from below in the hall), a wide window from 1.70 to the ceiling.
    opening("w-gable", "window", { x: 10.3, y: 4.1 }, 4.0, { sill: 1.7, head: "ceiling" }),
    // Inside doors where the slopes leave room for them.
    opening("bedroom", "pocket", { x: 3.6, y: 5.22 }, 0.8, { side: "right" }),
    opening("bathroom", "pocket", { x: 5.0, y: 4.0 }, 0.75, { side: "right" }),
    opening("living", "passage", { x: 6.2, y: 5.0 }, 0.9),
    // Rooms and floors.
    fixed({ type: "labelZone", id: "attic-bed", at: { x: 1.9, y: 4.0 }, name: "Bedroom", finish: motifDefaults("planks") }),
    fixed({ type: "labelZone", id: "attic-bath", at: { x: 4.9, y: 2.0 }, name: "Bathroom", finish: F.terracotta }),
    fixed({ type: "labelZone", id: "attic-hall", at: { x: 4.9, y: 6.0 }, name: "Hall", finish: motifDefaults("planks") }),
    fixed({ type: "labelZone", id: "attic-living", at: { x: 7.9, y: 4.9 }, name: "Living room", finish: motifDefaults("herringbone") }),
    outsideWalls(F.larch),
    ...roomWalls("attic-bed", F.sky),
    ...roomWalls("attic-hall", F.sand),
    ...roomWalls("attic-living", F.sage),
    ...roomWalls("attic-bath", F.white, { finish: F.zellige, height: 1.2 }),
    fixed({ type: "setRoofCovering", finish: motifDefaults("roofTiles") }),
    fixed({ type: "setRoofStructure", structure: { ...STRUCTURE_DEFAULTS } }),
    // Roof windows on the north slope: over the bedroom, the hall and the living room.
    fixed({ type: "addRoofWindow", opId: "rw-bed", at: { x: 1.9, y: 6.713 }, w: 1.0, l: 2.5 }),
    fixed({ type: "addRoofWindow", opId: "rw-hall", at: { x: 4.9, y: 6.2 }, w: 0.78, l: 1.18 }),
    fixed({ type: "addRoofWindow", opId: "rw-living", at: { x: 8.171, y: 6.713 }, w: 1.0, l: 2.5 }),
    // The bedroom: the bed's head on the west gable under the ridge, a desk in the dormer.
    piece("bed", L, "bed", { x: 1.25, y: 4.0 }, 2.1, 90, { preset: "Double" }),
    piece("night-s", L, "nightstand", { x: 0.4, y: 2.95 }, 0.4, 90),
    piece("night-n", L, "nightstand", { x: 0.4, y: 5.05 }, 0.4, 90),
    at("desk", "desk", { x: 1.9, y: 0.2 }, 180, { w: 1.6, d: 0.8, h: 0.75 }),
    fixed({ type: "setOption", objectId: "desk/o0", option: "computer", on: true }),
    piece("desk-chair", L, "chair", { x: 1.9, y: 1.075 }, 0.45, 0),
    piece("wardrobe", L, "wardrobe", { x: 3.25, y: 2.6 }, 0.6, 270, { preset: "150" }),
    at("shelf-bed", "shelf", { x: 0.2, y: 1.7 }, 90, { w: 1.0, d: 0.4, h: 1.5 }),
    at("shelf-eave", "shelf", { x: 1.875, y: 7.8 }, 0, { w: 3.35, d: 0.4, h: 0.6 }),
    fixed({ type: "setZoneExtent", placementId: "shelf-eave/p0", side: "front", extent: { depth: 0.4, start: 0, end: 0 } }),
    fixed({ type: "setZoneSides", placementId: "shelf-eave/p0", sides: { front: false, back: false, left: false, right: false } }),
    // The bathroom: the shower in the dormer, the vanity, mirror and cabinets on the west wall, the toilet, bidet and rail on the east.
    piece("shower", L, "showerTray", { x: 5.45, y: 0.6 }, 0.8, 180),
    at("vanity", "vanityUnit", { x: 3.65, y: 2.5 }, 90, { w: 1.4, d: 0.5, h: 1.05 }),
    piece("wc", L, "toilet", { x: 5.8, y: 2.8 }, 0.65, 270, { preset: "Standard" }),
    at("bidet", "bidet", { x: 6.15, y: 3.42 }, 270, { w: 0.36, d: 0.54, h: 0.42 }),
    at("mirror", "mirror", { x: 3.65, y: 2.5 }, 90, { w: 1.2, d: 0.03, h: 0.8 }),
    at("cabinet-glass", "glassCabinet", { x: 3.65, y: 1.2 }, 90, { w: 1.2, d: 0.3, h: 0.8 }),
    at("cabinet-tall", "halfGlassCabinet", { x: 4.05, y: 3.95 }, 0, { w: 0.8, d: 0.3, h: 2.02 }),
    ...raised("hooks-bath", L, "coatHooks", FREE, { x: 3.69, y: 1.65 }, { w: 0.3, d: 0.08, h: 0.12 }, 1.0, 90),
    ...raised("rail", L, "towelRail", FREE, { x: 6.1, y: 1.5 }, { w: 0.7, d: 0.1, h: 1.6 }, 0.15, 270),
    // The hall: the stair from below, the only way in, and the coat hooks by it.
    at("hatch", "stairFromBelow", { x: 4.9, y: 5.64 }, 180, { w: 0.9, d: 1.46, h: 1 }),
    // The living room: the kitchen along the hall's wall, the table in the dormer's light, the sofas round the rug.
    piece("fridge", L, "fridge", { x: 6.58, y: 2.2 }, 0.65, 90, { preset: "Tall" }),
    piece("sink", L, "sinkUnit", { x: 6.55, y: 2.9 }, 0.6, 90, { preset: "80" }),
    piece("counter", L, "counter", { x: 6.55, y: 3.6 }, 0.6, 90, { preset: "60" }),
    piece("range", L, "range", { x: 6.55, y: 4.2 }, 0.6, 90, { preset: "60" }),
    at("table", "extendingTable", { x: 8.2, y: 2.625 }, 90, { w: 0.9, d: 1.6 }),
    fixed({ type: "setObjectSize", objectId: "table/o0", w: 0.9, d: { closed: 1.6, extended: 2.4 } }),
    at("chair-n", "chair", { x: 8.668, y: 3.34 }, 0, CHAIR),
    at("chair-ne", "chair", { x: 9.429, y: 3.342 }, 0, CHAIR),
    at("chair-s", "chair", { x: 8.617, y: 1.862 }, 180, CHAIR),
    at("chair-se", "chair", { x: 9.438, y: 1.842 }, 180, CHAIR),
    ...raised("fern", L, "fern", FREE, { x: 9.0, y: 2.6 }, { w: 0.362, d: 0.4, h: 0.8 }, 0.75, 0),
    at("sofa", "sofa", { x: 8.193, y: 7.45 }, 0, { w: 1.4, d: 0.9, h: 0.9 }),
    at("sofa-e", "sofa", { x: 10.2, y: 5.757 }, 270, { w: 1.4, d: 0.9, h: 0.9 }),
    at("coffee", "coffeeTable", { x: 8.2, y: 6.007 }, 0, { w: 1.0, d: 0.5, h: 0.45 }),
    at("rug", "rug", { x: 8.305, y: 7.0 }, 0, { w: 2.5, d: 2.2, h: 0.01 }),
    fixed({ type: "setObjectColour", objectIds: ["rug/o0"], colour: "#d8c8ad" }),
    at("tv", "tvUnit", { x: 6.25, y: 6.0 }, 90, { w: 1.0, d: 0.4, h: 1.2 }),
    at("chest", "storageChest", { x: 7.055, y: 7.45 }, 0, { w: 0.8, d: 0.45, h: 0.5 }),
    at("shelf-gable", "shelf", { x: 10.2, y: 4.3 }, 270, { w: 0.8, d: 0.4, h: 1.5 }),
    // Lived in (showcase.03).
    at("hooks", "coatHooks", { x: 6.15, y: 5.868 }, 270, { w: 0.6, d: 0.08, h: 0.12 }),
    ...raised("frame-hall", L, "picture", FREE, { x: 3.665, y: 6.3 }, { w: 0.4, d: 0.03, h: 0.5 }, 1.3, 90),
    ...raised("frame-bed", L, "picture", FREE, { x: 0.215, y: 4.0 }, { w: 0.6, d: 0.03, h: 0.4 }, 1.4, 90),
    // The living room's plant east of where Paolo drew it (x 9.575), between the rafters at 9.59 and 10.17 (atticfix.03).
    at("plant-living", "plant", { x: 9.88, y: 7.225 }, 0, { w: 0.5, d: 0.6, h: 1.6 }),
    at("plant-hall", "plant", { x: 5.8, y: 4.75 }, 0, { w: 0.6, d: 0.6, h: 2.2 }),
    at("plant-hall-w", "plant", { x: 3.65, y: 4.35 }, 90, { w: 0.6, d: 0.6, h: 2.2 }),
    at("plant-bed", "plant", { x: 3.55, y: 4.2 }, 270, { w: 0.6, d: 0.6, h: 2.2 }),
    // Lights.
    // Every light between two rafters, off the ridge beam (treefix.05): the pendant a little east of the table's middle.
    piece("lamp-table", L, "domePendant", { x: 9.2, y: 2.6 }, 0.25, 0, { preset: "Small dome" }),
    piece("lamp-bed", L, "ceilingLight", { x: 2.27, y: 3.7 }, 0.35, 0, { preset: "Flush" }),
    piece("lamp-bath", L, "ceilingLight", { x: 4.615, y: 2.8 }, 0.35, 0, { preset: "Flush" }),
    piece("lamp-hall", L, "ceilingLight", { x: 4.615, y: 4.8 }, 0.35, 0, { preset: "Flush" }),
    fixed({ type: "addSection", a: { x: 8.3, y: -0.6 }, b: { x: 8.3, y: 8.6 }, side: 1 }),
  ];
}
