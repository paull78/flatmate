import { describe, expect, it } from "vitest";
import { boxOf } from "../src/geometry";
import type { Document } from "../src/model";
import { clearanceWarnings } from "../src/queries/clearance";
import { SIT_UP_DEPTH, sitUpArea } from "../src/queries/zone-headroom";
import { mm, place, rectDoc, withDeck } from "./helpers";
import { roofed, withCeiling } from "./roof-kit";

// Sit-up room over a bed (headuse.03, .10, AC-03): the strip at the head (a placement's back edge, where `at` lies),
// across the whole width and 0.60 m deep, needs the roof's ceiling at the mattress's top + 0.90 m, the mattress's top
// being the piece's top capped at 0.55 m over its bottom. Only the roof blocks it.

const SQRT3 = Math.sqrt(3);
/** A 6 × 6 house under a shed falling to −y at 30°, `eave` m at the box (y 0); the ceiling is eave + y·tan 30. */
const shed = (eave = 1.2): Document => roofed(rectDoc(0.1, 0.1, 5.9, 5.9), { height: eave, shape: "shed", pitch: 30, falls: "-y", overhang: 0.3 });
const lineAt = (h: number, eave = 1.2): number => (h - eave) * SQRT3;

/** The sit-up warnings of layout s0, by placement. */
const sitUps = (doc: Document): string[] =>
  clearanceWarnings(doc, "s0").filter((w) => w.zone.table === "placements" && w.zone.side === "sitUp").map((w) => `${w.zone.id} by ${w.against.table}`);
/** A piece with its head toward the eave (turned 180°): its back edge, the head, at y `head`. */
const headDown = (doc: Document, kind: string, head: number, extra: { config?: string; deck?: string } = {}): Document =>
  place(doc, { object: "b", kind, at: [3, head], rotation: 180, ...extra });

describe("the sit-up area's place", () => {
  it("is the head strip, the whole width, 0.60 m deep, turned with the piece", () => {
    expect(SIT_UP_DEPTH).toBe(0.6);
    const box = (rotation: number): number[] => {
      const b = boxOf(sitUpArea(place(shed(), { object: "b", kind: "bed", at: [3, 3], rotation }), "b/s0") ?? []);
      return [mm(b.minX), mm(b.minY), mm(b.maxX), mm(b.maxY)];
    };
    expect(box(0)).toEqual([2.15, 2.4, 3.85, 3]);
    expect(box(180)).toEqual([2.15, 3, 3.85, 3.6]);
    const [x0 = 0, y0 = 0, x1 = 0, y1 = 0] = box(90);
    expect([mm(x1 - x0), mm(y1 - y0)].sort()).toEqual([0.6, 1.7]);
  });
});

describe("what blocks it (AC-03)", () => {
  it("a bed with its head toward the eave is blocked by the roof; turned to face the eave, not", () => {
    expect(sitUps(headDown(shed(), "bed", 0.3))).toEqual(["b/s0 by ceilings"]);
    expect(sitUps(place(shed(), { object: "b", kind: "bed", at: [3, 2.6], rotation: 0 }))).toEqual([]);
  });

  it("a bed needs 1.45 m: its mattress at 0.55, not its headboard's 1.00", () => {
    expect(sitUps(headDown(shed(), "bed", lineAt(1.45) + 0.001))).toEqual([]);
    expect(sitUps(headDown(shed(), "bed", lineAt(1.45) - 0.002))).toEqual(["b/s0 by ceilings"]);
  });

  it("a mattress needs its own top + 0.90, 1.15 m; a lift bed down 1.45 m", () => {
    expect(sitUps(headDown(shed(0.8), "mattress", lineAt(1.15, 0.8) + 0.001))).toEqual([]);
    expect(sitUps(headDown(shed(0.8), "mattress", lineAt(1.15, 0.8) - 0.002))).toEqual(["b/s0 by ceilings"]);
    expect(sitUps(headDown(shed(), "liftBed", lineAt(1.45) + 0.001, { config: "down" }))).toEqual([]);
    expect(sitUps(headDown(shed(), "liftBed", lineAt(1.45) - 0.002, { config: "down" }))).toEqual(["b/s0 by ceilings"]);
  });

  it("a lift bed up, a Murphy bed, a sofa bed and a loft bed have no sit-up area", () => {
    expect(sitUps(headDown(shed(), "liftBed", 0.3, { config: "up" }))).toEqual([]);
    expect(sitUps(headDown(shed(), "murphyBed", 0.3, { config: "down" }))).toEqual([]);
    expect(sitUps(headDown(shed(), "sofaBed", 0.3, { config: "bed" }))).toEqual([]);
    expect(sitUps(headDown(shed(), "loftBed", 0.3))).toEqual([]);
  });

  it("on a platform the mattress rises with it; on a loft nothing is checked", () => {
    const platform = withDeck(shed(), { id: "p", at: [3, 1.5], w: 2.4, d: 2.8, top: 0.45, solid: true });
    expect(sitUps(headDown(platform, "bed", lineAt(1.45) + 0.2, { deck: "p" }))).toEqual(["b/s0 by ceilings"]);
    const loft = withDeck(withCeiling(rectDoc(0.1, 0.1, 5.9, 5.9), 2.6), { id: "l", at: [3, 3], w: 3, d: 3, top: 2.15, solid: false });
    expect(sitUps(headDown(loft, "mattress", 2, { deck: "l" }))).toEqual([]);
  });

  it("only the roof blocks it: a piece over the head does not", () => {
    const bed = place(shed(), { object: "b", kind: "bed", at: [3, 5.8], rotation: 0 });
    const cabinet = place(bed, { object: "c", kind: "wallCabinet", at: [3, 5.8], rotation: 0 });
    expect(sitUps(cabinet)).toEqual([]);
  });
});
