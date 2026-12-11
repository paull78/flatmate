import type { Point } from "@fm/protocol";
import { describe, expect, it } from "vitest";
import type { Command } from "../src/commands/types";
import { boxOf } from "../src/geometry";
import type { Document, RoofWindow } from "../src/model";
import { BALCONY_ZONE_DEPTH, balconyZone } from "../src/queries/balcony-window";
import { clearanceWarnings, zoneBlocks } from "../src/queries/clearance";
import { mm, place, refusal, withDeck } from "./helpers";
import { roofed, house, shed } from "./roof-kit";

// A balcony window's clear zone (balconywin.02, .08): as wide as the window, 0.90 m deep, from under its low edge
// running uphill, on the floor in every layout; warned on like a door's swing, never refused. Each blocking case is
// checked against the same drawing without the blocker, so a test fails if the zone is dropped.

/** The shed and gable house is 6.00 × 2.55 (walls' box 0–6, 0–2.55), its inner faces at 0.2 and 2.35. */
const row = (at: Point, extra: Partial<RoofWindow> = {}): RoofWindow => ({ id: "b/r0", at, w: 0.94, l: 1.18, type: "balcony", ...extra });
const withRow = (doc: Document, r: RoofWindow): Document => ({ ...doc, roofWindows: { ...doc.roofWindows, [r.id]: r } });
const box = (q: readonly Point[] | null): number[] => {
  if (q === null) return [];
  const b = boxOf(q);
  return [mm(b.minX), mm(b.minY), mm(b.maxX), mm(b.maxY)];
};
/** A 1.18 window's plan length at 30°: 1.18 × cos 30. */
const PLAN = 1.18 * Math.cos(Math.PI / 6);
const blocked = (doc: Document, state = "s0"): string[] =>
  clearanceWarnings(doc, state).filter((w) => w.zone.table === "roofWindows").map((w) => `${w.zone.id} by ${w.against.table}:${w.against.id}`);
/** A stool (a small piece) at p, on the floor or on a deck, in layout s0. */
const stool = (doc: Document, p: Point, deck: string | null = null, state = "s0", object = "st"): Document => place(doc, { object, kind: "stool", at: [p.x, p.y], deck, state });

describe("the balcony zone's place", () => {
  it("is w by 0.90 m from under the low edge, uphill, for each fall", () => {
    expect(BALCONY_ZONE_DEPTH).toBe(0.9);
    const lowY = 1.4 - PLAN / 2;
    expect(box(balconyZone(withRow(shed("-y", 30), row({ x: 3, y: 1.4 })), "b/r0"))).toEqual([2.53, mm(lowY), 3.47, mm(lowY + 0.9)]);
    const highY = 1.4 + PLAN / 2;
    expect(box(balconyZone(withRow(shed("+y", 30), row({ x: 3, y: 1.4 })), "b/r0"))).toEqual([2.53, mm(highY - 0.9), 3.47, mm(highY)]);
    const lowX = 3 - PLAN / 2;
    expect(box(balconyZone(withRow(shed("-x", 30), row({ x: 3, y: 1.275 })), "b/r0"))).toEqual([mm(lowX), 0.805, mm(lowX + 0.9), 1.745]);
    const highX = 3 + PLAN / 2;
    expect(box(balconyZone(withRow(shed("+x", 30), row({ x: 3, y: 1.275 })), "b/r0"))).toEqual([mm(highX - 0.9), 0.805, mm(highX), 1.745]);
  });

  it("on a hipped end it runs up that end's fall", () => {
    const hipped = roofed(house(), { height: 2.3, shape: "gable", pitch: 35, falls: "-y", overhang: 0.3, ends: "hips" });
    const doc = withRow(hipped, row({ x: 0.5, y: 1.275 }, { w: 0.5, l: 0.5, falls: "-x" }));
    const lowX = 0.5 - (0.5 * Math.cos((35 * Math.PI) / 180)) / 2;
    expect(box(balconyZone(doc, "b/r0"))).toEqual([mm(lowX), 1.025, mm(lowX + 0.9), 1.525]);
  });

  it("runs past the high edge when the window's plan is less than 0.90 m deep", () => {
    const doc = withRow(shed("-y", 30), row({ x: 3, y: 1.4 }, { l: 0.6 }));
    const z = balconyZone(doc, "b/r0");
    expect(mm(boxOf(z ?? []).maxY - boxOf(z ?? []).minY)).toBe(0.9);
    expect(boxOf(z ?? []).maxY).toBeGreaterThan(1.4 + (0.6 * Math.cos(Math.PI / 6)) / 2);
  });

  it("a plain roof window has no zone", () => {
    const plain: RoofWindow = { id: "b/r0", at: { x: 3, y: 1.4 }, w: 0.94, l: 1.18 };
    expect(balconyZone(withRow(shed("-y", 30), plain), "b/r0")).toBeNull();
    expect(blocked(stool(withRow(shed("-y", 30), plain), { x: 3, y: 1.3 }))).toEqual([]);
  });

  it("is counter-clockwise", () => {
    const q = balconyZone(withRow(shed("-y", 30), row({ x: 3, y: 1.4 })), "b/r0") ?? [];
    const area = q.reduce((s, p, i) => { const n = q[(i + 1) % q.length] ?? p; return s + p.x * n.y - n.x * p.y; }, 0);
    expect(area).toBeGreaterThan(0);
  });
});

describe("what blocks the balcony zone", () => {
  const doc = (): Document => withRow(shed("-y", 30), row({ x: 3, y: 1.4 }));

  it("a piece in the zone blocks it, in its layout only", () => {
    const two = stool(stool(doc(), { x: 3, y: 1.3 }), { x: 5, y: 2 }, null, "s1", "other");
    expect(blocked(two)).toEqual(["b/r0 by placements:st/s0"]);
    expect(blocked(two, "s1")).toEqual([]);
    expect(blocked(stool(doc(), { x: 5, y: 2 }))).toEqual([]); // the same piece outside the zone
    expect(zoneBlocks(two, "s0").find((b) => b.zone.table === "roofWindows")?.blockers).toEqual([{ kind: "piece", placement: "st/s0", object: "st", name: "Stool" }]);
  });

  it("a wall under the low edge blocks it", () => {
    const low = withRow(shed("-y", 30), row({ x: 3, y: 0.6 })); // low edge at y 0.089, over the wall's body (0–0.2)
    const byWall = blocked(stool(low, { x: 5, y: 2 }));
    expect(byWall).toHaveLength(1);
    expect(byWall[0]).toMatch(/^b\/r0 by walls:/);
    expect(blocked(stool(doc(), { x: 5, y: 2 }))).toEqual([]);
  });

  it("a loft over the zone and a piece on the loft don't block it", () => {
    const loft = withDeck(doc(), { id: "loft", at: [3, 1.4], w: 2, d: 1.4, top: 2.15, solid: false });
    expect(blocked(stool(loft, { x: 3, y: 1.3 }, "loft"))).toEqual([]);
    expect(blocked(stool(loft, { x: 3, y: 1.3 }))).toEqual(["b/r0 by placements:st/s0"]); // the same stool on the floor
  });

  it("on a platform under the zone, a piece on the platform blocks it and the platform doesn't", () => {
    const platform = withDeck(doc(), { id: "plat", at: [3, 1.4], w: 2, d: 1.4, top: 0.45, solid: true });
    expect(blocked(stool(platform, { x: 5, y: 2 }))).toEqual([]);
    expect(blocked(stool(platform, { x: 3, y: 1.3 }, "plat"))).toEqual(["b/r0 by placements:st/s0"]);
  });

  it("a piece in the zone is placed, not refused", () => {
    const cmd: Command = { type: "placeObject", deck: null, opId: "p", state: "s0", object: { kind: "stool" }, at: { x: 3, y: 1.3 }, rotation: 0 };
    expect(refusal(stool(doc(), { x: 5, y: 2 }), cmd)).toBe("accepted");
  });
});

describe("where a balcony window may sit", () => {
  it("at 10 and 60 degrees and high on its slope, where a plain one may", () => {
    for (const pitch of [10, 60]) {
      for (const y of [1.0, 1.9]) {
        const add = (windowType: "plain" | "balcony"): Command => ({ type: "addRoofWindow", opId: "sky", at: { x: 3, y }, w: 0.94, l: 0.78, windowType });
        expect(refusal(shed("-y", pitch), add("balcony"))).toBe(refusal(shed("-y", pitch), add("plain")));
        expect(refusal(shed("-y", pitch), add("balcony"))).toBe("accepted");
      }
    }
  });
});
