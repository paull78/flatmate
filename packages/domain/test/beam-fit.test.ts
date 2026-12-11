import { describe, expect, it } from "vitest";
import { placementFit, placementRange, rectangleRoom, type Command, type Document } from "../src";
import { build, firstState, refusalWith, runWith } from "./helpers";

// Beams into walls (beams.05; AC-02, AC-03). A 3 × 3 m room of 0.20 m walls on centrelines: inner faces at 0.1 and
// 2.9, outer faces at −0.1 and 3.1. At rotation 0 a piece's back edge is at `at.y`, its front at `at.y − d`.

const room = (): Document => build(...rectangleRoom({ x: 0, y: 0 }, 3, 3, "c"));
const place = (opId: string, kind: string, x: number, backY: number, size?: { w: number; d: number; h?: number }): (doc: Document) => Command => (doc) => ({
  type: "placeObject", opId, state: firstState(doc), object: { kind, ...(size ? { size } : {}) }, at: { x, y: backY }, deck: null,
});
const previews = (doc: Document, kind: string, x: number, backY: number, size: { w: number; d: number; h?: number }): boolean =>
  placementFit(doc, { kind, state: firstState(doc), at: { x, y: backY }, rotation: 0, config: "standard", surface: null, w: size.w, d: size.d, ...(size.h !== undefined ? { h: size.h } : {}) }).fits;

/** A 3.20 m beam from x −0.1 to 3.1, into both side walls to their outer faces, at y 1.45–1.6. */
const ACROSS = { w: 3.2, d: 0.15 };

describe("a beam into walls (AC-02)", () => {
  it("a 3.20 m beam across the room, its ends into both walls, is accepted, and the preview agrees", () => {
    expect(refusalWith(room(), place("b", "beam", 1.5, 1.6, ACROSS))).toBeNull();
    expect(previews(room(), "beam", 1.5, 1.6, ACROSS)).toBe(true);
  });

  it("a block of the same size, hung no differently, is refused against the wall", () => {
    expect(refusalWith(room(), place("k", "block", 1.5, 1.6, { ...ACROSS, h: 0.2 }))).toMatch(/overlaps a wall/);
  });

  it("a beam whose centre lies under a wall is refused as not inside a room, and the preview agrees", () => {
    // y −0.075 to 0.075: its centre at y 0, in the lower wall's body.
    expect(refusalWith(room(), place("b", "beam", 1.5, 0.075))).toMatch(/not inside a room/);
    expect(previews(room(), "beam", 1.5, 0.075, { w: 2.4, d: 0.15 })).toBe(false);
  });

  it("a beam still meets a deck: lowered through a loft's slab it is refused", () => {
    const loft = build(...rectangleRoom({ x: 0, y: 0 }, 3, 3, "c"), { type: "addDeck", opId: "loft", preset: "loft", at: { x: 1.5, y: 2.4 }, w: 2.8, d: 1, name: "Loft" });
    const placed = runWith(loft, place("b", "beam", 1.5, 1.2));
    // 2.00–2.20 crosses the slab's 2.03–2.15; moved under the loft it meets it.
    const low = runWith(placed, () => ({ type: "setObjectSize", objectId: "b/o0", w: 2.4, d: { standard: 0.15 }, h: { standard: 0.2 }, z: { standard: 2 } }));
    const id = Object.keys(low.placements)[0] ?? "";
    expect(refusalWith(low, () => ({ type: "movePlacement", placementId: id, at: { x: 1.5, y: 2.5 }, rotation: 0 }))).toMatch(/Loft/);
  });
});

describe("pieces under a beam (AC-03)", () => {
  const withBeam = (): Document => runWith(room(), place("b", "beam", 1.5, 1.6, ACROSS)); // 2.30–2.50

  it("a 2.00 m wardrobe under it fits; a 2.40 m one is refused naming the Beam", () => {
    expect(refusalWith(withBeam(), place("w", "wardrobe", 1.5, 1.9, { w: 1, d: 0.6, h: 2 }))).toBeNull();
    expect(refusalWith(withBeam(), place("w", "wardrobe", 1.5, 1.9, { w: 1, d: 0.6, h: 2.4 }))).toMatch(/Beam/);
  });
});

describe("hung lights under a beam (beamlights.01; AC-01)", () => {
  const withBeam = (): Document => runWith(room(), place("b", "beam", 1.5, 1.6, ACROSS)); // 2.30–2.50 at y 1.45–1.60

  it("a globe pendant under it is placed; a cooker hood is refused naming the Beam", () => {
    expect(refusalWith(withBeam(), place("g", "globePendant", 1.5, 1.675))).toBeNull();
    expect(previews(withBeam(), "globePendant", 1.5, 1.675, { w: 0.3, d: 0.3 })).toBe(true);
    expect(refusalWith(withBeam(), place("h", "cookerHood", 1.5, 1.775))).toMatch(/Beam/);
  });
});

describe("beam edits over hung lights (beamlights.03; AC-03)", () => {
  // A Globe pendant (Ø 0.30, h 0.80) centred at (1.5, 1.0): y 0.85–1.15, 1.70–2.50 from the ceiling.
  const globe = (doc: Document): Document => runWith(doc, place("g", "globePendant", 1.5, 1.15));
  const r = (doc: Document, id: string): number[] => { const got = placementRange(doc, id); return [got?.bottom, got?.top].map((v) => Math.round((v ?? NaN) * 1000) / 1000); };
  const beamId = (doc: Document): string => Object.values(doc.placements).find((p) => doc.objects[p.object]?.kind === "beam" && p.state === firstState(doc))?.id ?? "";
  const moveBeam = (backY: number) => (doc: Document): Command => ({ type: "movePlacement", placementId: beamId(doc), at: { x: 1.5, y: backY }, rotation: 0 });

  it("moving a beam over a pendant drops it to 1.50–2.30; moving it away raises it back to 1.70–2.50", () => {
    const start = globe(runWith(room(), place("b", "beam", 1.5, 1.6, ACROSS)));
    expect(r(start, "g/p0")).toEqual([1.7, 2.5]);
    const over = runWith(start, moveBeam(1.075)); // y 0.925–1.075, across the pendant
    expect(r(over, "g/p0")).toEqual([1.5, 2.3]);
    expect(r(runWith(over, moveBeam(1.6)), "g/p0")).toEqual([1.7, 2.5]);
  });

  it("adding a beam over a pendant drops it; deleting the beam raises it", () => {
    const lit = globe(room());
    const added = runWith(lit, place("b", "beam", 1.5, 1.075, ACROSS));
    expect(r(added, "g/p0")).toEqual([1.5, 2.3]);
    const removed = runWith(added, () => ({ type: "deleteEntities", ids: [{ table: "objects", id: "b/o0" }] }));
    expect(r(removed, "g/p0")).toEqual([1.7, 2.5]);
  });

  it("a beam move that would drop a 1.65 m pendant onto a desk is refused, naming the pendant", () => {
    const sized = runWith(globe(runWith(room(), place("b", "beam", 1.5, 1.6, ACROSS))), () => ({ type: "setObjectSize", objectId: "g/o0", w: 0.3, d: { standard: 0.3 }, h: { standard: 1.65 } }));
    const withDesk = runWith(sized, place("d", "desk", 1.5, 1.3)); // 0.00–0.75 under it
    expect(r(withDesk, "g/p0")).toEqual([0.85, 2.5]);
    const why = refusalWith(withDesk, moveBeam(1.075));
    expect(why).toMatch(/Globe pendant/);
    expect(why).toMatch(/Desk/); // the pendant dropped onto the desk, not the beam meeting the pendant
  });
});

