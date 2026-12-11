import { describe, expect, it } from "vitest";
import type { Command } from "../src/commands/types";
import { CEILING_ID, type Document } from "../src/model";
import { clearanceWarnings, swingZone } from "../src/queries/clearance";
import { rectDoc, run } from "./helpers";

// The roof blocks a door's swing where the ceiling over the swing is lower than the door's head over its surface
// (sweep.03, AC-08): a warning, never a refusal, with the ceiling's row as the blocker, as for a use zone (headuse.06).

/**
 * A 6 × 4 room under a 45° gable with 1.20 m knee walls, falling −y: the ceiling at y is 1.20 + (y − 0.10) up to the
 * ridge at y 2. A partition across the slope at y 1.6 (ceiling there 2.70) holds a door 0.80 wide, head 2.10: its swing
 * reaches 0.80 m to −y (down to 1.90 m of ceiling) or to +y (up the slope).
 */
const roofed = (): Document =>
  run(rectDoc(0, 0, 6, 4), { type: "setCeiling", shape: "gable", falls: "-y", height: 1.2, pitch: 45 }, { type: "addWall", opId: "p", from: { at: { x: 0.1, y: 1.6 } }, to: { at: { x: 5.9, y: 1.6 } } });
const partition = (doc: Document): string => Object.entries(doc.walls).find(([, w]) => doc.joints[w.a]?.y === 1.6 && doc.joints[w.b]?.y === 1.6 && (doc.joints[w.a]?.x ?? 0) < 3)?.[0] ?? "";
const door = (doc: Document, kind: "swing" | "sliding" | "double" | "folding", side: "left" | "right"): Command => ({ type: "addOpening", opId: "d", wall: partition(doc), kind, offset: 1, width: 0.8, sill: 0, head: 2.1, side });
const state = (doc: Document): string => Object.keys(doc.states).sort()[0] ?? "";
const roofOnSwing = (doc: Document): boolean => clearanceWarnings(doc, state(doc)).some((w) => w.zone.table === "openings" && w.against.table === "ceilings" && w.against.id === CEILING_ID);
/** The side whose swing runs to −y, down the slope, read from the swing zone itself. */
const downhill = (doc: Document, kind: "swing" | "double" | "folding"): "left" | "right" => {
  const zone = swingZone(run(doc, door(doc, kind, "left")), "d/d0") ?? [];
  return zone.length > 0 && zone.reduce((sum, q) => sum + q.y, 0) / zone.length < 1.6 ? "left" : "right";
};

describe("a door's swing blocked by the roof (AC-08)", () => {
  it("a swing door whose swing runs down the slope under its head is blocked by the roof; turned up the slope it is not", () => {
    const doc = roofed();
    const results = (["left", "right"] as const).map((side) => roofOnSwing(run(doc, door(doc, "swing", side))));
    expect(results.filter(Boolean)).toHaveLength(1); // one side swings down the slope, the other up
  });

  it("a door whose head is under the ceiling over the whole swing is not blocked", () => {
    const doc = roofed();
    const side = downhill(doc, "swing");
    expect(roofOnSwing(run(doc, { ...door(doc, "swing", side), head: 1.85 } as Command))).toBe(false);
  });

  it("a double door downhill is blocked too", () => {
    const doc = roofed();
    // A double door 1.60 wide: two leaves 0.80 deep, as far down the slope as the single door's.
    expect(roofOnSwing(run(doc, { ...door(doc, "double", downhill(doc, "double")), width: 1.6 } as Command))).toBe(true);
  });

  it("a sliding door there is never blocked", () => {
    const doc = roofed();
    for (const side of ["left", "right"] as const) expect(roofOnSwing(run(doc, door(doc, "sliding", side)))).toBe(false);
  });

  it("under a flat ceiling no swing is blocked by the roof", () => {
    const doc = run(rectDoc(0, 0, 6, 4), { type: "addWall", opId: "p", from: { at: { x: 0.1, y: 1.6 } }, to: { at: { x: 5.9, y: 1.6 } } });
    for (const side of ["left", "right"] as const) expect(roofOnSwing(run(doc, door(doc, "swing", side)))).toBe(false);
  });
});
