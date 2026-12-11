import { describe, expect, it } from "vitest";
import { execute, guardRuns, missingGuards, rectangleRoom, type Command, type Document, type GuardRun } from "../src";
import { build } from "./helpers";

// A stair from below's guard runs (spec: atticstair, AC-01, AC-02, AC-03; atticstair.03, .09): from the one guard query,
// along its left, right and end sides that are on, never its back (the arrival end), cut where a wall closes a side, in
// the layout its placement stands in. The sides are named as a stair's rails: as you walk up, toward the back.

const run = (doc: Document, cmd: Command): Document => {
  const r = execute(doc, cmd);
  if (!r.ok) throw new Error(`${cmd.type}: ${r.error.message}`);
  return r.value.doc;
};
const room = (): Document => build(...rectangleRoom({ x: 0, y: 0 }, 6, 4, "c"), { type: "addState", opId: "n", name: "Night" });
const s0 = (doc: Document): string => Object.keys(doc.states).sort()[0] ?? "";
/** A stair from below with its back edge's middle at `at` (the arrival end); the 0.90 × 2.60 box runs to −y. */
const placed = (at = { x: 2, y: 3.5 }, rotation = 0, more: Record<string, unknown> = {}, doc = room()): Document =>
  run(doc, { type: "placeObject", opId: "sb", state: s0(doc), object: { kind: "stairFromBelow", ...more }, at, rotation, deck: null, linked: false });
const own = (doc: Document): GuardRun[] => guardRuns(doc).filter((r) => r.object === "sb/o0");
const r2 = (n: number): number => Math.round(n * 100) / 100;
const ends = (r: GuardRun): number[][] => [[r2(r.a.x), r2(r.a.y)], [r2(r.b.x), r2(r.b.y)]].sort((p, q) => (p[0] ?? 0) - (q[0] ?? 0) || (p[1] ?? 0) - (q[1] ?? 0));

describe("its guard runs (AC-01)", () => {
  it("a new one gives three Railing runs, 0.00 to 1.00, on left, right and end; none on its back", () => {
    const runs = own(placed());
    expect(runs.map((r) => r.side).sort()).toEqual(["end", "left", "right"]);
    expect(runs.every((r) => r.kind === "railing" && r.bottom === 0 && r.top === 1 && r.deck === null && r.state === s0(placed()))).toBe(true);
    const by = (side: string): number[][] => ends(runs.find((r) => r.side === side) ?? runs[0]!);
    expect(by("left")).toEqual([[1.55, 0.9], [1.55, 3.5]]); // its −x side, as you walk up toward the back
    expect(by("right")).toEqual([[2.45, 0.9], [2.45, 3.5]]);
    expect(by("end")).toEqual([[1.55, 0.9], [2.45, 0.9]]);
  });

  it("turned 90° its sides turn with it: the end on +x, the back never guarded", () => {
    const runs = own(placed({ x: 2, y: 2 }, 90));
    expect(runs).toHaveLength(3);
    const end = runs.find((r) => r.side === "end");
    expect(end && ends(end).map((p) => p[0])).toEqual([4.6, 4.6]);
  });

  it("its left side off gives two runs; Glass at 0.90 gives glass runs to 0.90", () => {
    const doc = placed();
    expect(own(run(doc, { type: "setStairBelow", objectId: "sb/o0", sides: { left: false } })).map((r) => r.side).sort()).toEqual(["end", "right"]);
    const glass = own(run(doc, { type: "setStairBelow", objectId: "sb/o0", guard: { kind: "glass", height: 0.9 } }));
    expect(glass.map((r) => [r.kind, r.top])).toEqual([["glass", 0.9], ["glass", 0.9], ["glass", 0.9]]);
  });

  it("a run belongs to the layout its placement stands in", () => {
    const doc = placed();
    const night = Object.keys(doc.states).find((s) => s !== s0(doc)) ?? "";
    expect(own(doc).every((r) => r.state === s0(doc))).toBe(true);
    const both = run(doc, { type: "placeObject", opId: "sb2", state: night, object: { existing: "sb/o0" }, at: { x: 4, y: 3.5 }, deck: null });
    expect(own(both).filter((r) => r.state === night)).toHaveLength(3);
  });
});

describe("a wall closes a side (AC-03)", () => {
  it("its left side against the room's left wall has no run there; right and end stay", () => {
    expect(own(placed({ x: 0.55, y: 3.5 })).map((r) => r.side).sort()).toEqual(["end", "right"]);
  });

  it("its end against the bottom wall has none there", () => {
    expect(own(placed({ x: 2, y: 2.7 })).map((r) => r.side).sort()).toEqual(["left", "right"]);
  });
});

describe("the decks' guards are as they were", () => {
  it("a deck's runs carry no object and every layout, and missingGuards never lists a stair from below", () => {
    const doc = placed();
    expect(guardRuns(doc).filter((r) => r.object === null)).toEqual([]);
    expect(missingGuards(doc)).toEqual([]);
  });
});
