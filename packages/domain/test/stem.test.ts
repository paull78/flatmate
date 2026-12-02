import { describe, expect, it } from "vitest";
import { ceilingAtPoint, emptyDocument, execute, rectangleRoom, type Command, type Document } from "../src";
import { stemTopOver } from "../src/queries/vertical";

// Where a stem from a piece's top ends (lights.16, beamlights.07, chimney.16; AC-05): a hung light's rod, up to the
// lowest of the ceiling or roof over its centre, a deck's underside over it above its top and a beam's underside over
// its centre; a smoke way (a stove's flue, a fireplace's stack), through them to the ceiling or roof. A 4 × 3 m room of 0.20 m walls on centrelines (inner faces x 0.1 / 3.9,
// y 0.1 / 2.9) under a flat 2.50 m ceiling; a Beam (2.40 × 0.15, 0.20 deep) at x 0.8–3.2, y 1.45–1.60: 2.30–2.50.

const build = (...cmds: Command[]): Document => {
  let doc = emptyDocument();
  for (const c of cmds) {
    const r = execute(doc, c);
    if (!r.ok) throw new Error(`${c.type}: ${r.error.message}`);
    doc = r.value.doc;
  }
  return doc;
};
const room = (...more: Command[]): Document => build(...rectangleRoom({ x: 0, y: 0 }, 4, 3, "c"), ...more);
const beam: Command = { type: "placeObject", opId: "b", state: "", object: { kind: "beam" }, at: { x: 2, y: 1.6 }, deck: null };
/** The beam command in the drawing's one layout state. */
const withBeam = (doc: Document): Document => {
  const state = Object.keys(doc.states).sort()[0] ?? "";
  const r = execute(doc, { ...beam, state } as Command);
  if (!r.ok) throw new Error(r.error.message);
  return r.value.doc;
};

describe("stemTopOver", () => {
  it("a pendant under a beam: its stem ends at the beam's underside, 2.30", () => {
    expect(stemTopOver(withBeam(room()), "globePendant", { x: 2, y: 1.525 }, 2.3)).toBeCloseTo(2.3, 9);
  });

  it("a pendant dropped by a beam but centred clear of it keeps its stem to the ceiling", () => {
    // A Linear pendant laid across the beam, centre (2, 1.9): its top at 2.30, its centre under no beam.
    expect(stemTopOver(withBeam(room()), "linearPendant", { x: 2, y: 1.9 }, 2.3)).toBeCloseTo(2.5, 9);
  });

  it("a wood stove's flue under a beam still ends at the ceiling", () => {
    expect(stemTopOver(withBeam(room()), "woodStove", { x: 2, y: 1.525 }, 0.65)).toBeCloseTo(2.5, 9);
  });

  it("under a loft, a hung light at the loft's underside, 2.03, and a smoke way through it to the ceiling (chimney.16; AC-08)", () => {
    const doc = room({ type: "addDeck", opId: "loft", preset: "loft", at: { x: 1.05, y: 1.5 }, w: 1.9, d: 2.8, name: "Loft" });
    expect(stemTopOver(doc, "globePendant", { x: 1, y: 1.5 }, 2.03)).toBeCloseTo(2.03, 9);
    expect(stemTopOver(doc, "woodStove", { x: 1, y: 1.5 }, 0.65)).toBeCloseTo(2.5, 9);
    expect(stemTopOver(doc, "fireplace", { x: 1, y: 1.5 }, 1.2)).toBeCloseTo(2.5, 9);
  });

  it("a loft under the piece's top is not over it: a light standing on the loft reaches the ceiling", () => {
    const doc = room({ type: "addDeck", opId: "loft", preset: "loft", at: { x: 1.05, y: 1.5 }, w: 1.9, d: 2.8, name: "Loft" });
    expect(stemTopOver(doc, "ceilingLight", { x: 1, y: 1.5 }, 2.38)).toBeCloseTo(2.5, 9);
  });

  it("under a shed roof, at the roof over its centre", () => {
    const doc = room({ type: "setCeiling", shape: "shed", height: 2.5, pitch: 30 });
    const centre = { x: 2, y: 1.5 };
    expect(stemTopOver(doc, "globePendant", centre, 2)).toBeCloseTo(ceilingAtPoint(doc, centre), 9);
  });
});
