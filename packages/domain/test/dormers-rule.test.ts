import { describe, expect, it } from "vitest";
import { CEILING_ID, type Document, type Dormer } from "../src/model";
import { validateDocument } from "../src/validate";
import { docOf } from "./helpers";
import { attic, DORMER, roofed, withDormers, withTop } from "./roof-kit";

// I29, where a dormer may be (dormers.07, AC-05): eight clauses in order, the first broken one naming the refusal,
// none naming a dormer.

/** The first I29 line, or null. */
function line(doc: Document): string | null {
  const r = validateDocument(doc);
  return r.ok ? null : (r.error.find((v) => v.invariant === "I29")?.message ?? null);
}
const one = (row: Partial<Dormer>, doc: Document = attic()): Document => withDormers(doc, { ...DORMER, ...row });

/** The attic with a stub wall standing out below the house at x 6: the walls' box drops to y −1.9, its edge there bare. */
const stubbed = (): Document =>
  roofed(
    docOf({
      joints: [["J1", 0.1, 0.1], ["J2", 7.9, 0.1], ["J3", 7.9, 5.9], ["J4", 0.1, 5.9], ["S", 6, -1.9]],
      walls: [["W1", "J1", "J2"], ["W2", "J2", "J3"], ["W3", "J3", "J4"], ["W4", "J4", "J1"], ["W5", "S", "J2"]],
    }),
    { height: 0.8, shape: "gable", pitch: 45, falls: "-y", overhang: 0.3 },
  );

describe("I29", () => {
  it("AC-01's dormer passes", () => {
    expect(validateDocument(one({})).ok).toBe(true);
  });

  it("1. a dormer sits in a sloped roof", () => {
    const flat: Document = { ...one({}), ceilings: { [CEILING_ID]: { id: CEILING_ID, height: 2.5 } } };
    expect(line(flat)).toBe("A dormer sits in a sloped roof");
  });

  it("2. a dormer is at least 0.60 m wide", () => {
    expect(line(one({ w: 0.5 }))).toBe("A dormer is at least 0.60 m wide");
    expect(line(one({ w: 0.6 }))).toBeNull();
  });

  it("3. a dormer's front is at least 0.30 m above the eaves", () => {
    expect(line(one({ height: 1 }))).toBe("A dormer's front is at least 0.30 m above the eaves");
    expect(line(one({ height: 1.1 }))).toBeNull();
  });

  it("4. a dormer's roof is flatter than its slope", () => {
    expect(line(one({ pitch: 45 }))).toBe("A dormer's roof is flatter than its slope");
    expect(line(one({ pitch: -1 }))).toBe("A dormer's roof is flatter than its slope");
    expect(line(one({ pitch: 0 }))).toBeNull();
  });

  it("5. a dormer stands on outside walls to the ceiling: not a half wall, not bare box edge", () => {
    expect(line(one({}, withTop(attic(), "W1", 0.6)))).toBe("A dormer stands on outside walls to the ceiling");
    expect(line(one({}, stubbed()))).toBe("A dormer stands on outside walls to the ceiling");
  });

  it("6. a dormer lies within one slope: its back past the ridge, or across a hip", () => {
    expect(line(one({ height: 3.7 }))).toBe("A dormer lies within one slope and keeps it");
    const hipped = roofed(attic(), { height: 0.8, shape: "gable", pitch: 45, falls: "-y", overhang: 0.3, ends: "hips" });
    expect(line(one({ at: 1.5 }, hipped))).toBe("A dormer lies within one slope and keeps it");
    expect(line(one({ at: 4 }, hipped))).toBeNull();
  });

  it("6. a dormer on a slope the roof doesn't have keeps none", () => {
    expect(line(one({ falls: "-x" }))).toBe("A dormer lies within one slope and keeps it");
  });

  it("7. two dormers overlap; touching is fine", () => {
    expect(line(withDormers(attic(), DORMER, { ...DORMER, id: "e/m0", at: 5 }))).toBe("Two dormers overlap");
    expect(line(withDormers(attic(), DORMER, { ...DORMER, id: "e/m0", at: 6 }))).toBeNull();
  });

  it("8. a dormer overlaps a roof window", () => {
    const sky = { id: "sky/r0", at: { x: 4, y: 1 }, w: 0.78, l: 1.18, falls: "-y" as const };
    expect(line({ ...one({}), roofWindows: { [sky.id]: sky } })).toBe("A dormer overlaps a roof window");
    expect(line({ ...one({}), roofWindows: { [sky.id]: { ...sky, at: { x: 6.5, y: 1 } } } })).toBeNull();
  });

  it("the clauses come in order: a narrow dormer on a half wall is named for its width", () => {
    expect(line(one({ w: 0.5 }, withTop(attic(), "W1", 0.6)))).toBe("A dormer is at least 0.60 m wide");
  });
});
