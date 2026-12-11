import { describe, expect, it } from "vitest";
import { canSwitchKind, execute, kindOf, rectangleRoom, type Command, type Document } from "../src";
import { LOFT, PLATFORM, STATE, levelsHouseBare } from "./fixtures/levels-house";
import { build } from "./helpers";

// The Stair from below (spec: atticstair, AC-06; atticstair.06, .07, .12): a kind of its own, not a stair, on the floor
// only; its guard is stored on the object (kind and sides) and its height is the object's own.

const run = (doc: Document, cmd: Command): Document => {
  const r = execute(doc, cmd);
  if (!r.ok) throw new Error(`${cmd.type}: ${r.error.message}`);
  return r.value.doc;
};
const refusal = (doc: Document, cmd: Command): string => {
  const r = execute(doc, cmd);
  return r.ok ? "" : r.error.message;
};
const room = (): Document => build(...rectangleRoom({ x: 0, y: 0 }, 6, 4, "c"));
const s0 = (doc: Document): string => Object.keys(doc.states)[0] ?? "";
// A placement's `at` is the middle of its back edge, the arrival end; the box runs 2.60 m to −y.
const place = (doc: Document, more: Record<string, unknown> = {}): Command => ({ type: "placeObject", opId: "sb", state: s0(doc), object: { kind: "stairFromBelow", ...more }, at: { x: 2, y: 3.5 }, deck: null });
const placed = (more: Record<string, unknown> = {}): Document => { const d = room(); return run(d, place(d, more)); };
const ID = "sb/o0";

describe("the kind (atticstair.07)", () => {
  it("is 0.90 × 2.60 and 1.00 tall, its tread going 0.26, not a stair, switching to no other kind", () => {
    const k = kindOf("stairFromBelow");
    expect(k?.label).toBe("Stair from below");
    expect(k?.configs.map((c) => [c.w, c.d, c.h, c.z])).toEqual([[0.9, 2.6, 1, 0]]);
    expect(k?.fromBelow).toBe(0.26);
    expect(k?.stair).toBeNull();
    expect(k?.material).toBeNull();
    for (const other of ["stair", "openStair", "block", "wheelWell", "sofa"]) {
      expect(canSwitchKind("stairFromBelow", other), other).toBe(false);
      expect(canSwitchKind(other, "stairFromBelow"), other).toBe(false);
    }
  });

  it("a new one has its guard on left, right and end, Railing, at its own height 1.00", () => {
    const o = placed().objects[ID];
    expect(o?.belowGuard).toEqual({ kind: "railing", left: true, right: true, end: true });
    expect(o?.h).toEqual({ standard: 1 });
  });

  it("placeObject takes a guard set up: Glass, left off", () => {
    expect(placed({ belowGuard: { kind: "glass", left: false, right: true, end: true } }).objects[ID]?.belowGuard).toEqual({ kind: "glass", left: false, right: true, end: true });
    const d = room();
    expect(refusal(d, place(d, { belowGuard: { kind: "none", left: true, right: true, end: true } }))).toContain("railing or glass");
  });

  it("a guard on another kind is refused", () => {
    const d = room();
    expect(refusal(d, { type: "placeObject", opId: "x", state: s0(d), object: { kind: "sofa", belowGuard: { kind: "railing", left: true, right: true, end: true } }, at: { x: 2, y: 2 }, deck: null })).toContain("Stair from below");
  });
});

describe("on the floor only (AC-06)", () => {
  const at = (deck: string | null, x: number, y: number): Command => ({ type: "placeObject", opId: "sb", state: STATE, object: { kind: "stairFromBelow", size: { w: 0.9, d: 0.6 } }, at: { x, y }, deck });
  it.each([["the platform", PLATFORM, 6.6, 1], ["the loft", LOFT, 3, 3]] as const)("placed on %s it is refused, with the reason", (_, deck, x, y) => {
    expect(refusal(levelsHouseBare(), at(deck, x, y))).toMatch(/^Stair from below stands on the floor only, not on (Platform|Loft)/);
  });
  it("on a loft whose ceiling it would also pass, the floor-only reason still names the refusal (sweep AC-05)", () => {
    // A 6 × 4 room under a flat 2.50 ceiling with a loft at 2.00: a stair from below on it would reach 2.00 + its guard,
    // past the ceiling, and lies on a deck; the deck is the reason to give.
    const low = build(...rectangleRoom({ x: 0, y: 0 }, 6, 4), { type: "setCeiling", height: 2.5 }, { type: "addDeck", opId: "lf", preset: "loft", at: { x: 2, y: 2 }, w: 3, d: 3, top: 2, name: "Loft" });
    const state = Object.keys(low.states).sort()[0] ?? "";
    expect(refusal(low, { type: "placeObject", opId: "sb", state, object: { kind: "stairFromBelow", size: { w: 0.9, d: 0.6 } }, at: { x: 2, y: 2 }, deck: "lf/k0" })).toMatch(/^Stair from below stands on the floor only, not on Loft/);
  });
});

describe("its height range: the floor to its guard's top", () => {
  it("a bed over it is refused; a pendant from the ceiling over it is placed", () => {
    const doc = placed();
    expect(refusal(doc, { type: "placeObject", opId: "bed", state: s0(doc), object: { kind: "singleBed" }, at: { x: 2, y: 3.5 }, deck: null })).not.toBe("");
    expect(refusal(doc, { type: "placeObject", opId: "pend", state: s0(doc), object: { kind: "globePendant" }, at: { x: 2, y: 2.5 }, deck: null })).toBe("");
  });
});

describe("setStairBelow (AC-01, AC-02 in the domain)", () => {
  const set = (more: Record<string, unknown>): Command => ({ type: "setStairBelow", objectId: ID, ...more });

  it("switches the left side off and keeps right and end", () => {
    expect(run(placed(), set({ sides: { left: false } })).objects[ID]?.belowGuard).toEqual({ kind: "railing", left: false, right: true, end: true });
  });

  it("Glass at 0.90 changes the kind for every side and the object's height", () => {
    const o = run(placed(), set({ guard: { kind: "glass", height: 0.9 } })).objects[ID];
    expect(o?.belowGuard).toEqual({ kind: "glass", left: true, right: true, end: true });
    expect(o?.h).toEqual({ standard: 0.9 });
  });

  it("refuses a height past 1.10, None, a side that isn't one, another kind of object, and changes nothing", () => {
    const doc = placed();
    expect(refusal(doc, set({ guard: { height: 1.2 } }))).not.toBe("");
    expect(refusal(doc, set({ guard: { kind: "none" } }))).toContain("railing or glass");
    expect(refusal(doc, set({ sides: { back: false } }))).not.toBe("");
    expect(refusal(doc, set({ sides: { left: "no" } }))).not.toBe("");
    const withSofa = run(doc, { type: "placeObject", opId: "so", state: s0(doc), object: { kind: "sofa" }, at: { x: 4.5, y: 3.4 }, deck: null });
    expect(refusal(withSofa, { type: "setStairBelow", objectId: "so/o0", sides: { left: false } })).toContain("Stair from below");
    expect(refusal(doc, { type: "setStairBelow", objectId: "nope", sides: { left: false } })).toContain("not found");
  });
});

describe("its height is its guard's, and it lies on the floor (any edit)", () => {
  it("a size with height 2.00, an elevation of 0.50 or ceiling, and a placed size 2.00 high are refused; a longer one is resized", () => {
    const doc = placed();
    const size = (more: Record<string, unknown>): Command => ({ type: "setObjectSize", objectId: ID, w: 0.9, d: {}, ...more });
    expect(refusal(doc, size({ h: { standard: 2 } }))).toContain("0.30 to 1.10");
    expect(refusal(doc, size({ z: { standard: 0.5 } }))).toContain("on its floor");
    expect(refusal(doc, size({ z: { standard: "ceiling" } }))).toContain("on its floor");
    const d = room();
    expect(refusal(d, { type: "placeObject", opId: "sb", state: s0(d), object: { kind: "stairFromBelow", size: { w: 0.9, d: 2.6, h: 2 } }, at: { x: 2, y: 3.5 }, deck: null })).toContain("0.30 to 1.10");
    expect(run(doc, size({ d: { standard: 3 } })).objects[ID]?.d).toEqual({ standard: 3 });
  });
});

