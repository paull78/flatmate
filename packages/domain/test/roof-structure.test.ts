import { describe, expect, it } from "vitest";
import { unwrap } from "@fm/protocol";
import { execute } from "../src/commands/execute";
import { CEILING_ID, type Document } from "../src/model";
import { STRUCTURE_DEFAULTS, type RoofStructure } from "../src/roof-structure";
import { deserialize, serialize } from "../src/serialize";
import { parseCeiling } from "../src/shape";
import { applyPatch, invertPatch } from "../src/patch";
import { refusal, run } from "./helpers";
import { gable, house } from "./roof-kit";

// The roof's structure on the ceiling row (rafters.02, .03, .06, .07): an optional `structure`, set or cleared by
// setRoofStructure alone, range-checked, kept by setCeiling, absent in rows saved before.

const structureOf = (doc: Document): RoofStructure | undefined => doc.ceilings[CEILING_ID]?.structure;
const set = (structure: RoofStructure | null) => ({ type: "setRoofStructure" as const, structure });

describe("the roof's structure on the ceiling row", () => {
  it("setRoofStructure stores it and null clears it, one patch each", () => {
    const before = gable();
    const on = unwrap(execute(before, set(STRUCTURE_DEFAULTS)));
    expect(structureOf(on.doc)).toEqual(STRUCTURE_DEFAULTS);
    expect(unwrap(applyPatch(on.doc, invertPatch(on.patch)))).toEqual(before);
    expect(structureOf(run(on.doc, set(null)))).toBeUndefined();
  });

  it("the defaults: one purlin per slope, 0.60 m spacing, wood, rafters 0.06 × 0.18, purlins and ridge 0.12 × 0.24", () => {
    expect(STRUCTURE_DEFAULTS).toEqual({ purlins: 1, spacing: 0.6, colour: "wood", rafterWidth: 0.06, rafterDepth: 0.18, purlinWidth: 0.12, purlinDepth: 0.24, ridgeWidth: 0.12, ridgeDepth: 0.24 });
  });

  it("a value out of range is refused with a reason, nothing changed", () => {
    expect(refusal(gable(), set({ ...STRUCTURE_DEFAULTS, purlins: 4 }))).toBe("Purlins per slope must be 0 to 3");
    expect(refusal(gable(), set({ ...STRUCTURE_DEFAULTS, purlins: 1.5 }))).toBe("Purlins per slope must be 0 to 3");
    expect(refusal(gable(), set({ ...STRUCTURE_DEFAULTS, spacing: 0.2 }))).toBe("Rafter spacing must be between 0.30 and 1.20 m");
    expect(refusal(gable(), set({ ...STRUCTURE_DEFAULTS, rafterWidth: 0 }))).toBe("A rafter's width must be between 0.03 and 0.40 m");
    expect(refusal(gable(), set({ ...STRUCTURE_DEFAULTS, ridgeDepth: 0.7 }))).toBe("The ridge beam's depth must be between 0.05 and 0.60 m");
  });

  it("is refused under a flat ceiling, which has no roof", () => {
    expect(refusal(house(), set(STRUCTURE_DEFAULTS))).toBe("A flat ceiling has no roof");
  });

  it("setCeiling keeps it", () => {
    const on = run(gable(), set(STRUCTURE_DEFAULTS));
    expect(structureOf(run(on, { type: "setCeiling", pitch: 30 }))).toEqual(STRUCTURE_DEFAULTS);
    expect(structureOf(run(on, { type: "setCeiling", shape: "flat" }))).toEqual(STRUCTURE_DEFAULTS); // kept while flat, as the covering
  });

  it("round-trips, and a row saved before has none (AC-09)", () => {
    const on = run(gable(), set({ ...STRUCTURE_DEFAULTS, colour: "dark", purlins: 2 }));
    expect(unwrap(deserialize(JSON.parse(JSON.stringify(serialize(on)))))).toEqual(on);
    expect(structureOf(unwrap(deserialize(JSON.parse(JSON.stringify(serialize(gable()))))))).toBeUndefined();
  });

  it("parseCeiling refuses a malformed structure", () => {
    const row = { id: CEILING_ID, height: 2.3, shape: "gable", pitch: 35 };
    expect(parseCeiling({ ...row, structure: STRUCTURE_DEFAULTS })).not.toBeNull();
    expect(parseCeiling({ ...row, structure: { ...STRUCTURE_DEFAULTS, colour: "oak" } })).toBeNull();
    expect(parseCeiling({ ...row, structure: { ...STRUCTURE_DEFAULTS, rafterWidth: "0.06" } })).toBeNull();
    expect(parseCeiling({ ...row, structure: { ...STRUCTURE_DEFAULTS, rafter: { w: 0.06, d: 0.18 } } })).toBeNull(); // nested: the wire refuses it
  });

  it("every field is a primitive, as the wire requires of a row's fields", () => {
    expect(Object.values(STRUCTURE_DEFAULTS).every((v) => typeof v === "number" || typeof v === "string")).toBe(true);
  });
});
