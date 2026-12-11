import { describe, expect, it } from "vitest";
import { unwrap } from "@fm/protocol";
import { execute } from "../src/commands/execute";
import type { Command } from "../src/commands/types";
import type { Document, LayoutObject } from "../src/model";
import { withoutColour } from "../src/colours";
import { OBJECT_KINDS, materialOf } from "../src/kinds";
import { deserialize, serialize } from "../src/serialize";
import { parseLayoutObject } from "../src/shape";
import { validateDocument } from "../src/validate";
import { place, rectDoc } from "./helpers";

// A piece's colour (spec: colours; colours.02, .03, .11, .12): one optional `#rrggbb` on the object, for a kind whose
// row names a material. The room: 4 × 4 m (inner faces 0.1–3.9).

const room = (): Document => rectDoc(0, 0, 4, 4);
const withPiece = (kind: string, object = "o", at: [number, number] = [2, 3.5]): Document => place(room(), { object, kind, at });
const ok = (doc: Document, cmd: Command): Document => {
  const r = unwrap(execute(doc, cmd));
  expect(validateDocument(r.doc).ok).toBe(true);
  return r.doc;
};
const colour = (colour: string | null, ...objectIds: string[]): Command => ({ type: "setObjectColour", objectIds: objectIds.length === 0 ? ["o"] : objectIds, colour });
const objectOf = (doc: Document, id = "o"): LayoutObject => {
  const o = doc.objects[id];
  if (!o) throw new Error(`no object ${id}`);
  return o;
};
const errorOf = (doc: Document, cmd: Command): string => {
  const r = execute(doc, cmd);
  if (r.ok) throw new Error("expected a refusal");
  return r.error.message;
};
const roundTrip = (doc: Document): Document => unwrap(deserialize(JSON.parse(JSON.stringify(serialize(doc)))));

// colours.12: every live kind, written out; retired kinds take none.
const MATERIALS: Readonly<Record<string, string | null>> = {
  bed: "wood", mattress: "fabric", liftBed: "wood", loftBed: "wood", builtInTable: "painted", builtInDesk: "painted", murphyBed: "painted",
  sofaBed: "fabric", sofa: "fabric", armchair: "fabric", coffeeTable: "wood", foldingTable: "wood", extendingTable: "wood", roundTable: "wood",
  desk: "wood", deskSet: "wood", hobUnit: "painted", sinkUnit: "painted", counter: "painted", fridge: "metal", dishwasher: "metal",
  ovenColumn: "painted", wallCabinet: "painted", washingMachine: "painted", wardrobe: "wood", drawers: "wood", nightstand: "wood", chair: "wood",
  shelf: "wood", tvUnit: "wood", cornerDesk: "wood", cornerWardrobe: "wood", cornerCounter: "painted", cornerSofa: "fabric", cot: "wood",
  rug: "fabric", roundRug: "fabric", vanityUnit: "wood", seatedDining: "wood", seatedRound: "wood", range: "metal", cookerHood: "metal",
  tallPantry: "painted", stool: "wood", barTable: "wood", bench: "wood", storageChest: "wood", wallUnit: "painted",
  glassCabinet: "painted", halfGlassCabinet: "painted",
  // Bathroom ceramics, plants, lights, fireplaces and stoves, heaters, stairs, the well, the beam, boxes and decor: none.
  toilet: null, bidet: null, washbasin: null, cornerBasin: null, showerTray: null, cornerShower: null, bathtub: null,
  plant: null, palm: null, fern: null, rosette: null, ceilingLight: null, globePendant: null, domePendant: null, linearPendant: null,
  trackLight: null, ceilingFan: null, wallLight: null, candleSconce: null, floorLamp: null, tripodLamp: null, fireplace: null,
  electricFireplace: null, woodStove: null, radiator: null, towelRail: null, stair: null, openStair: null, storageStair: null,
  shipsLadder: null, alternatingTread: null, rungLadder: null, spiralStair: null, winderStair: null, storageSteps: null, wheelWell: null, stairFromBelow: null,
  beam: null, block: null, roundBlock: null, cornerBlock: null, picture: null, mirror: null, clock: null, wallTv: null, pegboard: null,
  coatHooks: null, coatStand: null,
};

describe("materialOf (colours.03, .12)", () => {
  it("every furniture, storage and appliance kind has a material; ceramics, plants, lights, fireplaces, stairs, beams and wells none", () => {
    const live = OBJECT_KINDS.filter((k) => !k.retired);
    expect(Object.fromEntries(live.map((k) => [k.id, materialOf(k.id)]))).toEqual(MATERIALS);
    for (const k of OBJECT_KINDS.filter((k) => k.retired)) expect(materialOf(k.id)).toBeNull();
    expect(materialOf("nope")).toBeNull();
  });
});

describe("setObjectColour (AC-02, AC-09)", () => {
  it("setObjectColour sets #1f3a5f on a sofa and clears it with null", () => {
    const sofa = withPiece("sofa");
    const navy = ok(sofa, colour("#1f3a5f"));
    expect(objectOf(navy).colour).toBe("#1f3a5f");
    const cleared = ok(navy, colour(null));
    expect(Object.hasOwn(objectOf(cleared), "colour")).toBe(false);
    expect(objectOf(cleared)).toEqual(objectOf(sofa));
    const again = unwrap(execute(navy, colour("#1f3a5f")));
    expect(again.patch.puts).toEqual([]);
  });

  it("setObjectColour refuses an upper-case or short hex, and a kind without a material (a basin), naming the reason; nothing changes", () => {
    const sofa = withPiece("sofa");
    for (const bad of ["#1F3A5F", "#123", "1f3a5f", "#1f3a5g", "navy"]) expect(errorOf(sofa, colour(bad))).toBe("A colour must be #rrggbb, in lower case");
    expect(errorOf(withPiece("washbasin"), colour("#1f3a5f"))).toBe("A Washbasin takes no colour");
    expect(errorOf(sofa, colour("#1f3a5f", "missing"))).toBe("Object not found");
  });

  it("setObjectColour on several ids is one changeset; one refused id refuses all", () => {
    const two = place(withPiece("sofa", "a", [1.5, 3.4]), { object: "b", kind: "wardrobe", at: [2, 0.5] });
    const r = unwrap(execute(two, colour("#6b4a2b", "a", "b")));
    expect(r.patch.puts.map((p) => [p.table, p.entity.id]).sort()).toEqual([["objects", "a"], ["objects", "b"]]);
    expect([objectOf(r.doc, "a").colour, objectOf(r.doc, "b").colour]).toEqual(["#6b4a2b", "#6b4a2b"]);
    const three = place(two, { object: "c", kind: "toilet", at: [3.5, 2] });
    expect(errorOf(three, colour("#6b4a2b", "a", "c"))).toBe("A Toilet takes no colour");
    expect(errorOf(two, { type: "setObjectColour", objectIds: [], colour: "#6b4a2b" })).toBe("No object given");
  });

  it("placeObject places a new piece coloured, and refuses a colour its kind doesn't take", () => {
    const base = withPiece("chair", "x", [0.6, 0.6]); // a layout, s0, to place in
    const placed = ok(base, { type: "placeObject", opId: "n", state: "s0", object: { kind: "sofa", colour: "#123456" }, at: { x: 2, y: 3.4 }, deck: null });
    expect(objectOf(placed, "n/o0").colour).toBe("#123456");
    expect(errorOf(base, { type: "placeObject", opId: "n", state: "s0", object: { kind: "toilet", colour: "#123456" }, at: { x: 2, y: 3.6 }, deck: null })).toBe("A Toilet takes no colour");
  });

  it("placePieces gives a piece its colour, checked as placeObject's (colours.15)", () => {
    const base = withPiece("chair", "x", [0.6, 0.6]);
    const piece = (kind: string, colour: string) => ({ kind, colour, placements: [{ state: "s0", at: { x: 2, y: 2 }, rotation: 0, deck: null }] });
    const placed = ok(base, { type: "placePieces", opId: "b", pieces: [piece("coffeeTable", "#6e4a32")] });
    expect(Object.values(placed.objects).find((o) => o.kind === "coffeeTable")?.colour).toBe("#6e4a32");
    expect(errorOf(base, { type: "placePieces", opId: "b", pieces: [piece("toilet", "#6e4a32")] })).toContain("A Toilet takes no colour");
  });

  it("a duplicate keeps its piece's colour", () => {
    const navy = ok(withPiece("sofa"), colour("#1f3a5f"));
    const placement = Object.values(navy.placements)[0];
    if (!placement) throw new Error("no placement");
    const copied = ok(navy, { type: "duplicatePlacements", opId: "c", copies: [{ placementId: placement.id, at: { x: 2, y: 1.5 }, rotation: 0 }] });
    expect(objectOf(copied, "c/o0").colour).toBe("#1f3a5f");
  });

  it("setObjectKind keeps a sofa's colour to an armchair and drops it to a kind with no material", () => {
    const navy = ok(withPiece("sofa"), colour("#1f3a5f"));
    expect(objectOf(ok(navy, { type: "setObjectKind", objectId: "o", kind: "armchair" })).colour).toBe("#1f3a5f");
    const boxed = ok(navy, { type: "setObjectKind", objectId: "o", kind: "block" });
    expect(Object.hasOwn(objectOf(boxed), "colour")).toBe(false);
  });

  it("a coloured document serialises and loads with its colour; one without loads unchanged", () => {
    const navy = ok(withPiece("sofa"), colour("#1f3a5f"));
    expect(roundTrip(navy)).toEqual(navy);
    const plain = withPiece("sofa");
    expect(roundTrip(plain)).toEqual(plain);
    const row = { ...objectOf(navy) };
    expect(parseLayoutObject(row)).toEqual(row);
    expect(parseLayoutObject({ ...row, colour: "#1F3A5F" })).toBeNull();
    expect(parseLayoutObject({ ...row, kind: "washbasin", colour: undefined })).toBeNull(); // the key present, not a colour
    expect(parseLayoutObject({ ...withoutColour(row), kind: "washbasin" })).not.toBeNull();
    expect(parseLayoutObject({ ...row, kind: "washbasin", colour: "#1f3a5f" })).toBeNull();
  });
});
