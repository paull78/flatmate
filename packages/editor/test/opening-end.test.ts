import { describe, expect, it } from "vitest";
import type { Document, OpeningKind } from "@fm/domain";
import { openingEndTry } from "../src/tools/opening-end";
import { roomDoc, withCommands } from "./builders";
import { north } from "./kit";

// Where a dragged end lands (AC-02, AC-04, AC-05; opendrag.02, .03), in metres along the north wall from its joint a:
// the centre line runs 0 to 6, its clear span 0.10 to 5.90 between the corner walls' faces. `along` is the drag along
// the wall; the step 0.10 m, the catch tolerance 0.125 m (10 px at 80 px/m).

const OPTS = { step: 0.1, tolerance: 0.125, free: false };
function withOpenings(...rows: [opId: string, offset: number, width: number, kind?: OpeningKind][]): Document {
  const doc = roomDoc();
  const wall = north(doc);
  return withCommands(doc, ...rows.map(([opId, offset, width, kind = "window"]) => ({ type: "addOpening" as const, opId, wall, kind, offset, width })));
}
const tried = (doc: Document, end: "a" | "b", along: number, opts = OPTS) => openingEndTry(doc, "w/d0", end, along, opts);

describe("where a dragged end lands", () => {
  it("the far end moves by the step, the near end stays (AC-02)", () => {
    expect(tried(withOpenings(["w", 1, 1]), "b", 0.37)).toEqual({ kind: "openingSize", offset: 1, width: 1.4 });
  });

  it("the near end moves the offset and the width together, the far end staying (AC-02)", () => {
    expect(tried(withOpenings(["w", 1, 1]), "a", -0.37)).toEqual({ kind: "openingSize", offset: 0.6, width: 1.4 });
  });

  it("free, the width follows the drag to the centimetre (AC-02)", () => {
    expect(tried(withOpenings(["w", 1, 1]), "b", 0.373, { ...OPTS, free: true })).toEqual({ kind: "openingSize", offset: 1, width: 1.37 });
  });

  it("near the wall's clear end it lands flush on it, whatever the step (AC-04)", () => {
    expect(tried(withOpenings(["w", 1, 1]), "a", -0.85)).toEqual({ kind: "openingSize", offset: 0.1, width: 1.9 });
    expect(tried(withOpenings(["w", 1, 1]), "a", -0.7)).toEqual({ kind: "openingSize", offset: 0.3, width: 1.7 }); // 0.20 off: the step
  });

  it("near a neighbour's end it lands touching it, whatever the step (AC-04)", () => {
    expect(tried(withOpenings(["w", 1, 1], ["n", 3.05, 1]), "b", 0.97)).toEqual({ kind: "openingSize", offset: 1, width: 2.05 });
  });

  it("free, nothing catches", () => {
    expect(tried(withOpenings(["w", 1, 1]), "a", -0.85, { ...OPTS, free: true })).toEqual({ kind: "openingSize", offset: 0.15, width: 1.85 });
  });

  it("the width stops at the kind's range (AC-05)", () => {
    expect(tried(withOpenings(["w", 1, 1]), "b", 5)).toEqual({ kind: "openingSize", offset: 1, width: 4 });
    expect(tried(withOpenings(["w", 1, 1]), "a", 0.9)).toEqual({ kind: "openingSize", offset: 1.7, width: 0.3 });
    const door = withOpenings(["w", 1, 0.8, "swing"]);
    expect(tried(door, "b", 2)).toEqual({ kind: "openingSize", offset: 1, width: 2 });
    expect(tried(door, "b", -1)).toEqual({ kind: "openingSize", offset: 1, width: 0.5 });
  });

  it("a gone opening has no try", () => {
    expect(openingEndTry(roomDoc(), "nope", "b", 0.3, OPTS)).toBeNull();
  });
});
