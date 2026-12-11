import { describe, expect, it } from "vitest";
import { execute } from "../src/commands/execute";
import type { Command } from "../src/commands/types";
import type { Document } from "../src/model";
import { attic, DORMER, withDormers } from "./roof-kit";

// Edits that would leave a dormer breaking I29 are refused with the clause's line, the dormer never moved (dormers.07,
// AC-06); a To ceiling window can't cross a dormer's side (dormers.21).

const refusal = (doc: Document, cmd: Command): string | null => {
  const r = execute(doc, cmd);
  return r.ok ? null : r.error.message;
};
const roofed = (): Document => withDormers(attic(), DORMER);

describe("edits a dormer refuses (AC-06)", () => {
  it("back to Flat", () => {
    expect(refusal(roofed(), { type: "setCeiling", shape: "flat", height: 2.5 })).toBe("A dormer sits in a sloped roof");
  });

  it("a lower main pitch sending its back past the ridge", () => {
    expect(refusal(roofed(), { type: "setCeiling", pitch: 25 })).toBe("A dormer lies within one slope and keeps it");
    expect(refusal(roofed(), { type: "setCeiling", pitch: 40 })).toBeNull();
  });

  it("the eave wall under its front deleted, or given a fixed top", () => {
    expect(refusal(roofed(), { type: "deleteEntities", ids: [{ table: "walls", id: "W1" }] })).toBe("A dormer stands on outside walls to the ceiling");
    expect(refusal(roofed(), { type: "setWallTop", wallId: "W1", top: 0.6 })).toBe("A dormer stands on outside walls to the ceiling");
  });

  it("a hip added under it", () => {
    const nearEnd = withDormers(attic(), { ...DORMER, at: 1.5 });
    expect(refusal(nearEnd, { type: "setCeiling", ends: "hipStart" })).toBe("A dormer lies within one slope and keeps it");
  });

  it("a pitch as steep as the slope over a wardrobe names the dormer's clause, not the wardrobe (dormers.37, sweep AC-05)", () => {
    const doc = roofed();
    const state = Object.keys(doc.states).sort()[0] ?? "";
    const r = execute(doc, { type: "placeObject", opId: "w", state, object: { kind: "wardrobe" }, at: { x: 4, y: 0.6 }, rotation: 180, deck: null });
    if (!r.ok) throw new Error(r.error.message);
    // Both break: I29 (the pitch) and I17 (the slope comes back down to 1.40 m over the 2.05 m wardrobe).
    expect(refusal(r.value.doc, { type: "setDormer", id: "d/m0", pitch: 45 })).toBe("A dormer's roof is flatter than its slope");
  });

  it("a roof window added over it", () => {
    expect(refusal(roofed(), { type: "addRoofWindow", opId: "sky", at: { x: 4, y: 1 }, w: 0.78, l: 1.18 })).toBe("A dormer overlaps a roof window");
  });

  it("a dormer moved onto another", () => {
    const two = withDormers(attic(), DORMER, { ...DORMER, id: "e/m0", at: 6.5 });
    expect(refusal(two, { type: "setDormer", id: "e/m0", at: 5.5 })).toBe("Two dormers overlap");
  });
});

describe("a To ceiling window across a dormer's side (dormers.21)", () => {
  const window = (offset: number): Command => ({ type: "addOpening", opId: "win", wall: "W1", kind: "window", offset, width: 1, sill: 0.3, head: "ceiling" }); // a low sill, so the main eave alone would fit it

  it("is refused; inside the front it is fine", () => {
    expect(refusal(roofed(), window(2.4))).toBe("A window to the ceiling can't cross a dormer's side"); // x 2.5 to 3.5
    expect(refusal(roofed(), window(3.4))).toBeNull(); // x 3.5 to 4.5
  });

  it("a dormer moved under one is refused", () => {
    const withWindow = execute(roofed(), window(3.4));
    if (!withWindow.ok) throw new Error(withWindow.error.message);
    expect(refusal(withWindow.value.doc, { type: "setDormer", id: DORMER.id, w: 0.8 })).toBe("A window to the ceiling can't cross a dormer's side");
  });
});
