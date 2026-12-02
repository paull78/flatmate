import { describe, expect, it } from "vitest";
import { ROOF_THICKNESS, ceilingAtPoint, chimneyTop, execute, footprints, quadCentre, unwrap, type Command, type Document } from "@fm/domain";
import { appearanceOf } from "../../src/view3d/parts";
import { view3dItems } from "../../src/view3d/items";
import { lookScene3d } from "../../src/view3d/look3d";
import type { PieceItem } from "../../src/view3d/types";
import { roomDoc } from "../builders";

// The stove's pipe through the roof (chimney.05, .08; AC-02, AC-03): with the roof drawn, a smoke way's stemTop is
// chimneyTop, through any loft, and the pipe ends in a cap; with no roof drawn it ends at the ceiling, through any loft
// too (chimney.16). roomDoc: 6 × 4, ceiling 2.50.

const ok = (doc: Document, ...cmds: Command[]): Document => cmds.reduce((d, c) => unwrap(execute(d, c)).doc, doc);
const stove: Command = { type: "placeObject", deck: null, opId: "w", state: "s0", object: { kind: "woodStove" }, at: { x: 3, y: 2 } };
const loftOver: Command = { type: "addDeck", opId: "l", preset: "loft", at: { x: 3, y: 2 }, w: 2, d: 2 };
const gable: Command = { type: "setCeiling", shape: "gable", height: 2.4, pitch: 30 };
const stoveItem = (doc: Document, roof: boolean): PieceItem | undefined =>
  view3dItems(doc, "s0", null, new Set(), false, roof).find((i): i is PieceItem => i.item === "piece" && i.objectKind === "woodStove");
const centreOf = (doc: Document): { x: number; y: number } => quadCentre(footprints(doc).get(Object.keys(doc.placements)[0] ?? "") ?? []) ?? { x: NaN, y: NaN };

describe("a stove's pipe with the roof drawn", () => {
  it("under a gable: stemTop is chimneyTop, 0.90 m above the roof's top over its centre", () => {
    const doc = ok(roomDoc(), gable, stove);
    const centre = centreOf(doc);
    expect(stoveItem(doc, true)?.stemTop).toBeCloseTo(chimneyTop(doc, centre), 9);
    expect(stoveItem(doc, true)?.stemTop).toBeCloseTo(ceilingAtPoint(doc, centre) + ROOF_THICKNESS + 0.9, 9);
  });

  it("with the roof off it ends at the ceiling over its centre, as before", () => {
    const doc = ok(roomDoc(), gable, stove);
    expect(stoveItem(doc, false)?.stemTop).toBeCloseTo(ceilingAtPoint(doc, centreOf(doc)), 9);
  });

  it("under a loft: with the roof the pipe passes the loft to above the roof; without, it passes the loft to the ceiling (AC-08)", () => {
    const doc = ok(roomDoc(), loftOver, stove);
    expect(stoveItem(doc, true)?.stemTop).toBeCloseTo(2.5 + 0.15 + 0.9, 9);
    expect(stoveItem(doc, false)?.stemTop).toBeCloseTo(2.5, 9); // not the loft's underside, 2.03 (chimney.16)
  });

  it("the stove's parts end in a cap wider than the pipe at the stem's top, only when the item says it rises above the roof", () => {
    const stoveParts = appearanceOf("woodStove");
    const capped = stoveParts("standard", 0.75, 0.75, 0.65, undefined, undefined, 3.55, true);
    const pipe = capped.filter((p) => p.shape === "cylinder");
    const top = Math.max(...pipe.map((p) => p.at.z1));
    expect(top).toBeCloseTo(3.55, 9);
    const widest = (z: number) => Math.max(...pipe.filter((p) => p.at.z1 >= z - 1e-9).map((p) => p.at.x1 - p.at.x0));
    expect(widest(3.55)).toBeGreaterThan(0.15);
    const plain = stoveParts("standard", 0.75, 0.75, 0.65, undefined, undefined, 1.85).filter((p) => p.shape === "cylinder");
    expect(plain).toHaveLength(1);
  });

  it("look with the roof: some face of the stove reaches above the roof's top", () => {
    const doc = ok(roomDoc(), gable, stove);
    const scene = lookScene3d(doc, "s0", { yaw: 30, tilt: 30 }, undefined, true);
    if ("refused" in scene) throw new Error(scene.refused);
    const roofTop = ceilingAtPoint(doc, centreOf(doc)) + ROOF_THICKNESS;
    const above = scene.faces.filter((f) => f.owner.startsWith("piece/w/") && f.points.some((p) => p.z > roofTop + 0.5));
    expect(above.length).toBeGreaterThan(0);
  });
});
