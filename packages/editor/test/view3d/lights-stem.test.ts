import { describe, expect, it } from "vitest";
import { ceilingAtPoint, execute, footprints, quadCentre, unwrap, type Command, type Document } from "@fm/domain";
import { view3dItems } from "../../src/view3d/items";
import type { PieceItem } from "../../src/view3d/types";
import { appearanceOf } from "../../src/view3d/parts";
import { roomDoc } from "../builders";

// A hung light's stem (lights.08, .16; lights step 03, AC-05): its 3D item's `stemTop` is what is over its centre, the
// ceiling, the roof or a loft's underside, while its body's top is the lowest of what is over its footprint. The stove's
// flue is the same fact. roomDoc: 6 × 4, ceiling 2.50.

const ok = (doc: Document, ...cmds: Command[]): Document => cmds.reduce((d, c) => unwrap(execute(d, c)).doc, doc);
const light: Command = { type: "placeObject", deck: null, opId: "c", state: "s0", object: { kind: "ceilingLight", preset: "Large" }, at: { x: 3, y: 2 } };
const shed: Command = { type: "setCeiling", shape: "shed", height: 2.5, pitch: 30 }; // low at y 0, high at y 4
const loftOver: Command = { type: "addDeck", opId: "l", preset: "loft", at: { x: 3, y: 2 }, w: 2, d: 2 };
const itemOf = (doc: Document, kind: string): PieceItem | undefined =>
  view3dItems(doc, "s0", null, new Set(), false).find((i): i is PieceItem => i.item === "piece" && i.objectKind === kind);

describe("a ceiling light's stem", () => {
  it("under a flat ceiling ends at the body's top, 2.50", () => {
    const item = itemOf(ok(roomDoc(), light), "ceilingLight");
    expect(item?.top).toBeCloseTo(2.5, 9);
    expect(item?.stemTop).toBeCloseTo(2.5, 9);
  });

  it("under a shed roof ends at the roof over its centre, above the body's top at the lowest point over it", () => {
    const doc = ok(roomDoc(), shed, light);
    const item = itemOf(doc, "ceilingLight");
    const centre = quadCentre(footprints(doc).get(Object.keys(doc.placements)[0] ?? "") ?? []);
    if (!item || !centre) throw new Error("no light");
    expect(item.stemTop).toBeCloseTo(ceilingAtPoint(doc, centre), 9);
    expect((item.stemTop ?? 0) - item.top).toBeGreaterThan(0.1); // half of 0.60 m across at 30°: about 0.17
  });

  it("a fan's downrod under a shed roof ends at the roof over its centre", () => {
    const fan: Command = { type: "placeObject", deck: null, opId: "f", state: "s0", object: { kind: "ceilingFan", preset: "Low profile" }, at: { x: 3, y: 2.66 } };
    const doc = ok(roomDoc(), { type: "setCeiling", shape: "shed", height: 3.2, pitch: 15 }, fan);
    const item = itemOf(doc, "ceilingFan");
    const centre = quadCentre(footprints(doc).get(Object.keys(doc.placements)[0] ?? "") ?? []);
    if (!item || !centre) throw new Error("no fan");
    expect(item.stemTop).toBeCloseTo(ceilingAtPoint(doc, centre), 9);
    expect((item.stemTop ?? 0) - item.top).toBeGreaterThan(0.1);
  });

  it("under a loft ends at the loft's underside", () => {
    const item = itemOf(ok(roomDoc(), loftOver, light), "ceilingLight");
    expect(item?.top).toBeCloseTo(2.15 - 0.12, 9);
    expect(item?.stemTop).toBeCloseTo(2.15 - 0.12, 9);
  });

  it("under a beam ends at the beam's underside, as the domain's stemTopOver says (beamlights.07; AC-05)", () => {
    // A Beam (2.40 × 0.15, 0.20 deep) over the light's centre (3, 1.7) at y 1.625–1.775 (the light, Ø 0.60, at y 1.4–2.0): 2.30–2.50.
    const beam: Command = { type: "placeObject", deck: null, opId: "b", state: "s0", object: { kind: "beam" }, at: { x: 3, y: 1.775 } };
    const doc = ok(roomDoc(), beam, light);
    const item = itemOf(doc, "ceilingLight");
    expect(item?.top).toBeCloseTo(2.3, 9);
    expect(item?.stemTop).toBeCloseTo(2.3, 9);
  });

  it("draws a metal stem from the body's top up to the stem's top, above the body's box", () => {
    const parts = appearanceOf("ceilingLight")("standard", 0.6, 0.6, 0.12, undefined, undefined, 0.3);
    const stem = parts.filter((p) => p.shape === "cylinder" && p.slot === "metal" && p.at.z0 >= 0.12); // the base is metal too (lightlook.06)
    expect(stem).toHaveLength(1);
    expect(stem[0]?.shape === "cylinder" ? [stem[0].at.z0, stem[0].at.z1] : []).toEqual([0.12, 0.3]);
    expect(appearanceOf("ceilingLight")("standard", 0.6, 0.6, 0.12, undefined, undefined, 0.12).filter((p) => p.shape === "cylinder" && p.slot === "metal" && p.at.z0 >= 0.12)).toHaveLength(0);
  });
});
