import { describe, expect, it } from "vitest";
import { OBJECT_KINDS, ceilingAtPoint, emptyDocument, execute, rectangleRoom, type Command, type Document } from "../src";
import { CHIMNEY_ABOVE_ROOF, ROOF_THICKNESS, chimneyTop } from "../src/queries/vertical";

// Where a smoke way ends above the roof (chimney.05, .08; AC-02): the roof's top over its centre, the ceiling there plus
// ROOF_THICKNESS, plus CHIMNEY_ABOVE_ROOF. A loft or a beam under the roof changes nothing (chimney.03).

const build = (...cmds: Command[]): Document => {
  let doc = emptyDocument();
  for (const c of cmds) {
    const r = execute(doc, c);
    if (!r.ok) throw new Error(`${c.type}: ${r.error.message}`);
    doc = r.value.doc;
  }
  return doc;
};

describe("chimneyTop", () => {
  it("the constants: 0.15 m of roof, 0.90 m above it", () => {
    expect([ROOF_THICKNESS, CHIMNEY_ABOVE_ROOF]).toEqual([0.15, 0.9]);
  });

  it("under a flat 2.50 m ceiling: 3.55", () => {
    expect(chimneyTop(build(...rectangleRoom({ x: 0, y: 0 }, 4, 3, "c")), { x: 2, y: 1.5 })).toBeCloseTo(3.55, 9);
  });

  it("under a gable, the roof over the centre plus 1.05, at the ridge and near an eave", () => {
    const doc = build(...rectangleRoom({ x: 0, y: 0 }, 6, 2.5, "c"), { type: "setCeiling", shape: "gable", height: 2.3, pitch: 35 });
    for (const centre of [{ x: 3, y: 1.25 }, { x: 3, y: 0.3 }]) {
      expect(chimneyTop(doc, centre)).toBeCloseTo(ceilingAtPoint(doc, centre) + 1.05, 9);
    }
  });

  it("a loft over the centre changes nothing", () => {
    const doc = build(...rectangleRoom({ x: 0, y: 0 }, 4, 3, "c"), { type: "addDeck", opId: "loft", preset: "loft", at: { x: 2, y: 1.5 }, w: 2, d: 2 });
    expect(chimneyTop(doc, { x: 2, y: 1.5 })).toBeCloseTo(3.55, 9);
  });
});

describe("the flue column (chimney.09)", () => {
  it("is \"pipe\" for the wood stove, \"stack\" for the fireplace and null for every other kind", () => {
    const flues = OBJECT_KINDS.filter((k) => k.flue !== null).map((k) => [k.id, k.flue]);
    expect(flues).toEqual([["woodStove", "pipe"], ["fireplace", "stack"]]);
  });
});
