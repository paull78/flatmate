import { describe, expect, it } from "vitest";
import { execute } from "../src/commands/execute";
import type { Command } from "../src/commands/types";
import type { Document } from "../src/model";
import { dormerOpenings } from "../src/dormers";
import { OPENING_KINDS, type OpeningKind } from "../src/opening-kinds";
import { attic, DORMER, withDormers } from "./roof-kit";

// A dormer's openings (dormers.08, .17, AC-07): those on a wall under its front lying wholly within its width, whatever
// their height, move with it along the eave and go with it when it is deleted; the opening rules refuse the rest.

function run(doc: Document, ...cmds: Command[]): Document {
  return cmds.reduce((d, cmd) => {
    const r = execute(d, cmd);
    if (!r.ok) throw new Error(r.error.message);
    return r.value.doc;
  }, doc);
}
const refusal = (doc: Document, cmd: Command): string | null => {
  const r = execute(doc, cmd);
  return r.ok ? null : r.error.message;
};
/** W1 runs +x from x 0.1 along y 0.1, so an offset t is at x 0.1 + t; the dormer's front spans x 3 to 5. */
const window = (opId: string, offset: number, width = 1.2, head = 2.1): Command => ({ type: "addOpening", opId, wall: "W1", kind: "window", offset, width, sill: head === 2.1 ? 0.9 : 0.2, head });
const withWindow = (): Document => run(withDormers(attic(), DORMER), window("win", 3.3)); // x 3.4 to 4.6
const offsetOf = (doc: Document, id: string): number | undefined => doc.openings[id]?.offset;

describe("a dormer's openings (AC-07)", () => {
  it("a 1.20 m window, head 2.10, inside the front is accepted and is the dormer's", () => {
    const doc = withWindow();
    expect(dormerOpenings(doc, DORMER.id)).toEqual(["win/d0"]);
  });

  it("one reaching past the front, or on another wall, is not the dormer's", () => {
    const doc = run(withDormers(attic(), DORMER), window("low", 2.5, 0.6, 0.6), window("far", 6, 0.6, 0.6)); // x 2.6–3.2 and 6.1–6.7, low enough for the main eave
    expect(dormerOpenings(doc, DORMER.id)).toEqual([]);
  });

  it("moving the dormer 0.50 along the eave moves the window 0.50", () => {
    const moved = run(withWindow(), { type: "setDormer", id: DORMER.id, at: 4.5 });
    expect(offsetOf(moved, "win/d0")).toBeCloseTo(3.8, 9);
  });

  it("on a wall running the other way the offset moves the other way", () => {
    // W3 runs −x from x 7.9 along y 5.9: offset t is at x 7.9 − t. An upper-slope dormer, front x 3 to 5.
    const upper = { ...DORMER, falls: "+y" as const };
    const doc = run(withDormers(attic(), upper), { type: "addOpening", opId: "up", wall: "W3", kind: "window", offset: 3.3, width: 1.2, sill: 0.9, head: 2.1 });
    expect(dormerOpenings(doc, DORMER.id)).toEqual(["up/d0"]);
    expect(offsetOf(run(doc, { type: "setDormer", id: DORMER.id, at: 4.5 }), "up/d0")).toBeCloseTo(2.8, 9);
  });

  it("a resize, a new front or a new pitch carries nothing", () => {
    const doc = run(withWindow(), { type: "setDormer", id: DORMER.id, w: 2.4, height: 2.3, pitch: 8 });
    expect(offsetOf(doc, "win/d0")).toBeCloseTo(3.3, 9);
  });

  it("deleting the dormer deletes the window in the same edit", () => {
    const r = execute(withWindow(), { type: "deleteEntities", ids: [{ table: "dormers", id: DORMER.id }] });
    if (!r.ok) throw new Error(r.error.message);
    expect(r.value.doc.openings).toEqual({});
    expect(r.value.doc.dormers).toEqual({});
  });

  it("narrowing the dormer past the window is refused, naming the window's head", () => {
    expect(refusal(withWindow(), { type: "setDormer", id: DORMER.id, w: 1 })).toMatch(/^Window win\/d0/);
  });

  it("a move that would push its door onto another opening is refused naming them", () => {
    const low: Command = { type: "addOpening", opId: "next", wall: "W1", kind: "window", offset: 5.2, width: 0.6, sill: 0.2, head: 0.6 }; // x 5.3–5.9, under the main eave
    const doc = run(withDormers(attic(), DORMER), { type: "addOpening", opId: "door", wall: "W1", kind: "swing", offset: 3.5, width: 0.8, head: 2.0 }, low); // door x 3.6–4.4
    expect(refusal(doc, { type: "setDormer", id: DORMER.id, at: 5 })).toMatch(/door\/d0/); // carried to x 4.6–5.4, over the low window (a window above 0.10 clear may stack)
  });

  it("a door within the width is carried too (dormers.17)", () => {
    const doc = run(withDormers(attic(), DORMER), { type: "addOpening", opId: "door", wall: "W1", kind: "swing", offset: 3.5, width: 0.8, head: 2.0 });
    expect(offsetOf(run(doc, { type: "setDormer", id: DORMER.id, at: 3.6 }), "door/d0")).toBeCloseTo(3.1, 9);
  });

  // Every kind that starts at the floor (the doors, the open passage, the curtain) in the front under the 2.20 front:
  // 1.00 wide (the sliding glass door's least) at x 3.5–4.5, head 2.00, so 0.20 of wall stays above it (dormerfix item 2).
  const FROM_FLOOR = (Object.keys(OPENING_KINDS) as OpeningKind[]).filter((k) => OPENING_KINDS[k].fromFloor);
  const inFront = (kind: OpeningKind): Document => run(withDormers(attic(), DORMER), { type: "addOpening", opId: "o", wall: "W1", kind, offset: 3.4, width: 1, head: 2.0 });

  it.each(FROM_FLOOR)("a %s from the floor in the front is the dormer's, moves 0.50 with it and goes when it is deleted", (kind) => {
    const doc = inFront(kind);
    expect(doc.openings["o/d0"]?.kind).toBe(kind);
    expect(dormerOpenings(doc, DORMER.id)).toEqual(["o/d0"]);
    expect(offsetOf(run(doc, { type: "setDormer", id: DORMER.id, at: 4.5 }), "o/d0")).toBeCloseTo(3.9, 9);
    const r = execute(doc, { type: "deleteEntities", ids: [{ table: "dormers", id: DORMER.id }] });
    if (!r.ok) throw new Error(r.error.message);
    expect(r.value.doc.openings).toEqual({});
  });
});
