import { describe, expect, it } from "vitest";
import { unwrap } from "@fm/protocol";
import { execute } from "../src/commands/execute";
import type { Command } from "../src/commands/types";
import type { Document, Opening } from "../src/model";
import { applyPatch, invertPatch } from "../src/patch";
import { HEIGHT_WHILE_CEILING } from "../src/kinds";
import { ceilingOffHead, openingOutline } from "../src/queries/opening-outline";
import { openingHeightsFor } from "../src/queries/openings";
import { atticShell } from "./fixtures/levels-attic";
import { gable } from "./roof-kit";
import { rectDoc, withOpening, refusal, run } from "./helpers";

// Heights in the commands (AC-08's domain half; sills.07): addOpening and setOpening take a sill and a
// head, and a kind switch between doors and windows keeps the head and takes the new kind's sill. The 6 × 4 room under
// a 3.05 ceiling: W1 runs (0, 0) → (6, 0).

const room = (): Document => run(rectDoc(0, 0, 6, 4), { type: "setCeiling", height: 3.05 });
const on = (o: Partial<Opening>): Document => withOpening(room(), { id: "x", wall: "W1", offset: 1, ...o });
const heights = (doc: Document) => [doc.openings.x?.sill, doc.openings.x?.head];
const set = (doc: Document, c: Partial<Extract<Command, { type: "setOpening" }>>): Document => run(doc, { type: "setOpening", openingId: "x", ...c });

describe("heights in the opening commands", () => {
  it("addOpening takes a sill and a head", () => {
    const doc = run(room(), { type: "addOpening", opId: "w", wall: "W1", kind: "window", offset: 1, sill: 2.4, head: 2.9 });
    expect([doc.openings["w/d0"]?.sill, doc.openings["w/d0"]?.head]).toEqual([2.4, 2.9]);
  });

  it("setOpening sets them, and refuses a pair that doesn't fit, leaving the drawing as it was", () => {
    const doc = on({ kind: "window" });
    expect(heights(set(doc, { sill: 1.2, head: 2.4 }))).toEqual([1.2, 2.4]);
    expect(heights(set(doc, { head: 2.95 }))).toEqual([0.9, 2.95]);
    const r = execute(doc, { type: "setOpening", openingId: "x", head: 3 });
    expect(r.ok ? "accepted" : r.error.violations[0]?.plain).toBe("A window's head must be at least 0.10 m under its wall's top, at 3.05 m");
    expect(heights(doc)).toEqual([0.9, 2.1]);
  });

  it("a kind switch keeps the head and takes the new kind's sill", () => {
    expect(heights(set(on({ kind: "window", sill: 1.2, head: 1.8 }), { kind: "swing" }))).toEqual([0, 1.8]);
    expect(heights(set(on({ kind: "swing" }), { kind: "window" }))).toEqual([0.9, 2.1]);
    expect(heights(set(on({ kind: "casement", width: 0.6, sill: 1.1, head: 1.7 }), { kind: "twoLeaf" }))).toEqual([1.1, 1.7]);
    expect(heights(set(on({ kind: "swing", head: 1.9 }), { kind: "passage" }))).toEqual([0, 1.9]);
  });

  it("a door too low to be a window is refused as one", () => {
    const r = execute(on({ kind: "swing", head: 1.1 }), { type: "setOpening", openingId: "x", kind: "window" });
    expect(r.ok ? "accepted" : r.error.violations[0]?.plain).toBe("An opening must be at least 0.30 m tall");
  });

  it("heights given with a kind switch win over the switch's", () => {
    expect(heights(set(on({ kind: "swing" }), { kind: "window", sill: 1.5, head: 2 }))).toEqual([1.5, 2]);
  });

  it("openingHeightsFor: a given sill keeps the height, a given height keeps the sill, to the millimetre", () => {
    const win = { kind: "window" as const, sill: 0.9, head: 2.1 };
    expect(openingHeightsFor(win, "window", { sill: 1.2 })).toEqual({ sill: 1.2, head: 2.4 });
    expect(openingHeightsFor(win, "window", { height: 0.6 })).toEqual({ sill: 0.9, head: 1.5 });
    expect(openingHeightsFor(win, "window", { sill: 2.4, height: 0.5 })).toEqual({ sill: 2.4, head: 2.9 });
    expect(openingHeightsFor(win, "swing", { height: 1.9 })).toEqual({ sill: 0, head: 1.9 });
    expect(openingHeightsFor(win, "swing")).toEqual({ sill: 0, head: 2.1 });
  });

  it("a switch that clamps the width and moves the sill is one patch, undone in one step", () => {
    const doc = on({ kind: "window", width: 2.4, sill: 1.2, head: 1.8 });
    const r = unwrap(execute(doc, { type: "setOpening", openingId: "x", kind: "swing" }));
    expect(r.doc.openings.x).toMatchObject({ kind: "swing", width: 2, sill: 0, head: 1.8 });
    expect(unwrap(applyPatch(r.doc, invertPatch(r.patch))).openings.x).toEqual(doc.openings.x);
  });
});

describe("To ceiling in the opening commands (gablewin.11, .12)", () => {
  // gable(): W2 the gable end at x 5.9 running +y from y 0.1; a window over t 0.6..1.8 crosses the ridge at t 1.175, its
  // lowest top 2.655 at t 1.8 (2.30 + tan 35° · 0.65 less 0.10).
  const upOnGable = (): Document => run(gable(), { type: "addOpening", opId: "g", wall: "W2", kind: "window", offset: 0.6, width: 1.2, sill: 0.9, head: "ceiling" });
  const g = (doc: Document): Opening => {
    const o = doc.openings["g/d0"];
    if (!o) throw new Error("no window");
    return o;
  };

  it("addOpening with head \"ceiling\" stores it, and setOpening turns a window To ceiling", () => {
    expect(g(upOnGable()).head).toBe("ceiling");
    expect(set(on({ kind: "window" }), { head: "ceiling" }).openings.x?.head).toBe("ceiling");
  });

  it("switching off keeps the sill and takes the lowest top over the span as the head", () => {
    const doc = upOnGable();
    expect(ceilingOffHead(doc, "g/d0")).toBe(2.655);
    const off = run(doc, { type: "setOpening", openingId: "g/d0", head: ceilingOffHead(doc, "g/d0") ?? 0 });
    expect([g(off).sill, g(off).head]).toEqual([0.9, 2.655]);
  });

  it("the off head isn't capped at 2.10 under a tall ceiling", () => {
    const doc = set(on({ kind: "window" }), { head: "ceiling" });
    expect(ceilingOffHead(doc, "x")).toBe(2.95);
  });

  it("a true triangle can't switch off: its rectangle would be 0 tall", () => {
    const doc = run(atticShell(), { type: "addOpening", opId: "t", wall: "shell-2/w0", kind: "window", offset: 1.6, width: 2.6, sill: 1.6, head: "ceiling" });
    expect(ceilingOffHead(doc, "t/d0")).toBe(1.6);
    expect(refusal(doc, { type: "setOpening", openingId: "t/d0", head: 1.6 })).toMatch(/0\.00 m tall; an opening must be at least 0\.30 m tall/);
  });

  it("a sill edit on a To ceiling window keeps it To ceiling", () => {
    const doc = upOnGable();
    expect(openingHeightsFor(g(doc), "window", { sill: 1 })).toEqual({ sill: 1, head: "ceiling" });
    const moved = run(doc, { type: "setOpening", openingId: "g/d0", ...openingHeightsFor(g(doc), "window", { sill: 1 }) });
    expect([g(moved).sill, g(moved).head]).toEqual([1, "ceiling"]);
  });

  it("a height on a To ceiling window is refused, unless it switches off with it", () => {
    const o = g(upOnGable());
    expect(openingHeightsFor(o, "window", { height: 1 })).toEqual({ refused: HEIGHT_WHILE_CEILING });
    expect(openingHeightsFor({ ...o, head: 2.655 }, "window", { height: 1 })).toEqual({ sill: 0.9, head: 1.9 });
  });

  it("switching a To ceiling window to a casement or a door takes the off head first", () => {
    const casement = run(upOnGable(), { type: "setOpening", openingId: "g/d0", kind: "casement" });
    expect([g(casement).kind, g(casement).sill, g(casement).head]).toEqual(["casement", 0.9, 2.655]);
    const door = run(upOnGable(), { type: "setOpening", openingId: "g/d0", kind: "swing" });
    expect([g(door).kind, g(door).sill, g(door).head]).toEqual(["swing", 0, 2.655]);
  });

  it("switching on and off are one patch each, undone in one step", () => {
    const before = run(gable(), { type: "addOpening", opId: "g", wall: "W2", kind: "window", offset: 0.6, width: 1.2, sill: 0.9, head: 2 });
    const on1 = unwrap(execute(before, { type: "setOpening", openingId: "g/d0", head: "ceiling" }));
    expect(unwrap(applyPatch(on1.doc, invertPatch(on1.patch)))).toEqual(before);
    expect(openingOutline(on1.doc, "g/d0")).toHaveLength(5);
    const off = unwrap(execute(on1.doc, { type: "setOpening", openingId: "g/d0", head: 2.655 }));
    expect(unwrap(applyPatch(off.doc, invertPatch(off.patch)))).toEqual(on1.doc);
  });
});
