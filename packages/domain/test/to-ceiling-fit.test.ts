import { describe, expect, it } from "vitest";
import { execute } from "../src/commands/execute";
import type { Command } from "../src/commands/types";
import type { Violation } from "../src/errors";
import { TO_CEILING_DRESSING, TO_CEILING_FULL_WALL, toCeilingRefusal } from "../src/kinds";
import type { Document } from "../src/model";
import { openingOutline, outlineTops } from "../src/queries/opening-outline";
import { atticShell } from "./fixtures/levels-attic";
import { LOFT, LOFT_WINDOW, levelsHouse } from "./fixtures/levels-house";
import { rectDoc, run } from "./helpers";

// A To ceiling window's limits (gablewin.05, .06, .12, .17; AC-03 to AC-07): only a fixed window, only on a full
// wall, no dressing, each end's top at or above the sill, the tallest point at least 0.30 m over it; refused through
// the window's own edits and through roof, wall and deck edits, each with a plain sentence.

const GABLE_END = "shell-2/w0"; // atticShell: 45°, eave 0, ridge 3.00 at y 3; the wall runs +y at x 7.9 from y 0.1
const BELOW_SILL = "The ceiling comes down below the window's sill at one end";
const MIN_TALL = "An opening must be at least 0.30 m tall";

const win = (opId: string, wall: string, offset: number, width: number, sill: number, extra: Partial<Extract<Command, { type: "addOpening" }>> = {}): Command =>
  ({ type: "addOpening", opId, wall, kind: "window", offset, width, sill, head: "ceiling", ...extra });
/** The command's plain sentences: an I12 refusal's violations, or a field refusal's message. */
function plains(doc: Document, cmd: Command): string[] {
  const r = execute(doc, cmd);
  if (r.ok) return ["accepted"];
  const vs: readonly Violation[] = r.error.violations ?? [];
  return vs.length === 0 ? [r.error.message] : vs.filter((v) => v.invariant === "I12").map((v) => v.plain ?? v.message);
}

/**
 * A 6 × 4 room under a 45° gable with 1.20 m knee walls (gablewin.17), falling -y: the ridge along x at y 2, 3.30 m;
 * W2 (6, 0) → (6, 4) a gable end whose top at t is 1.20 + min(t, 4 − t) less nothing at the faces' y.
 */
const kneeGable = (): Document => run(rectDoc(0, 0, 6, 4), { type: "setCeiling", shape: "gable", falls: "-y", height: 1.2, pitch: 45 });

describe("a To ceiling window's limits (AC-03)", () => {
  it("a triangle under the apex whose ends meet the slope at the sill is accepted", () => {
    const doc = run(atticShell(), win("t", GABLE_END, 1.6, 2.6, 1.6));
    expect(openingOutline(doc, "t/d0")).toHaveLength(3);
  });

  it("1 mm wider, at either end, is refused with a plain reason", () => {
    expect(plains(atticShell(), win("t", GABLE_END, 1.6, 2.601, 1.6))).toContain(BELOW_SILL);
    expect(plains(atticShell(), win("t", GABLE_END, 1.599, 2.601, 1.6))).toContain(BELOW_SILL);
  });

  it("a sill 1 mm higher is refused", () => {
    expect(plains(atticShell(), win("t", GABLE_END, 1.6, 2.6, 1.601))).toContain(BELOW_SILL);
  });

  it("a tallest point under 0.30 m over the sill is refused, its ends still on the slope", () => {
    // sill 2.71: the slope meets it at y 2.81 and 3.19, the apex 2.90, 0.19 m over the sill
    expect(plains(atticShell(), win("t", GABLE_END, 2.71, 0.38, 2.71))).toContain(MIN_TALL);
  });
});

describe("which openings follow the ceiling (AC-05, AC-06)", () => {
  const room = (): Document => rectDoc(0, 0, 6, 4);

  it.each(["casement", "twoLeaf", "swing", "passage"] as const)("a %s refuses \"ceiling\" with a reason", (kind) => {
    const sill = kind === "swing" || kind === "passage" ? 0 : 0.9;
    expect(plains(room(), { type: "addOpening", opId: "o", wall: "W1", kind, offset: 1, sill, head: "ceiling" })).toEqual([toCeilingRefusal(kind)]);
  });

  it("on a half wall \"ceiling\" is refused", () => {
    const half = run(room(), { type: "setWallTop", wallId: "W1", top: 2 });
    expect(plains(half, win("w", "W1", 1, 1, 0.9))).toContain(TO_CEILING_FULL_WALL);
  });

  it("a sheer or a shutter box with \"ceiling\" is refused, both ways", () => {
    expect(plains(room(), win("w", "W1", 1, 1, 0.9, { sheer: "glass" }))).toEqual([TO_CEILING_DRESSING]);
    const up = run(room(), win("w", "W1", 1, 1, 0.9));
    expect(plains(up, { type: "setOpening", openingId: "w/d0", shutterBox: true })).toEqual([TO_CEILING_DRESSING]);
    const dressed = run(room(), { type: "addOpening", opId: "w", wall: "W1", kind: "window", offset: 1, sheer: "floor" });
    expect(plains(dressed, { type: "setOpening", openingId: "w/d0", head: "ceiling" })).toEqual([TO_CEILING_DRESSING]);
  });
});

describe("a gable glazed whole (AC-07)", () => {
  // W2's inner span runs t 0.1 to 3.9: three windows touching, a door under the middle one.
  const glazed = (doorHead: number): Command[] => [
    win("a", "W2", 0.1, 1.3, 0.9), win("b", "W2", 1.4, 1.2, 2.1), win("c", "W2", 2.6, 1.3, 0.9),
    { type: "addOpening", opId: "d", wall: "W2", kind: "swing", offset: 1.55, width: 0.9, sill: 0, head: doorHead },
  ];

  it("three To ceiling windows touching fill a gable end, a door 0.10 m under the middle one's sill", () => {
    const doc = run(kneeGable(), ...glazed(2));
    expect(outlineTops(openingOutline(doc, "b/d0") ?? []).highest).toBeCloseTo(3.2, 3); // the ridge's 3.30 less 0.10
    expect(Object.keys(doc.openings)).toHaveLength(4);
  });

  it("one 4.00 m To ceiling window covers the gable end; 4.01 m is refused with the kind's width (AC-12)", () => {
    const doc = run(kneeGable(), win("w", "W2", 0, 4, 0.9));
    expect(outlineTops(openingOutline(doc, "w/d0") ?? [])).toMatchObject({ lowest: 1.2 });
    expect(plains(kneeGable(), win("w", "W1", 1, 4.01, 0.5))).toEqual(["Fixed window width must be between 0.30 and 4.00 m"]);
  });

  it("1 mm closer is refused", () => {
    const [a, b, c, d] = glazed(2.001);
    if (!a || !b || !c || !d) throw new Error("four commands");
    expect(plains(run(kneeGable(), a, b, c), d)).toContain("Stacked openings keep 0.10 m of wall between them");
  });
});

describe("roof, wall and deck edits that break a To ceiling window are refused (AC-04)", () => {
  const withWindows = (): Document => run(kneeGable(), win("a", "W2", 0.1, 1.3, 0.9), win("b", "W2", 1.4, 1.2, 2.1));

  it("a lower eave that leaves an end under the sill is refused, and nothing changes", () => {
    expect(plains(withWindows(), { type: "setCeiling", height: 0.6 })).toContain(BELOW_SILL);
  });

  it("a smaller pitch is refused", () => {
    expect(plains(withWindows(), { type: "setCeiling", shape: "gable", falls: "-y", height: 1.2, pitch: 10 })).toContain(BELOW_SILL);
  });

  it("a number for the wall's top is refused while a To ceiling window is on it", () => {
    expect(plains(withWindows(), { type: "setWallTop", wallId: "W2", top: 3 })).toContain(TO_CEILING_FULL_WALL);
  });

  it("moving the opposite long wall moves the ridge, and is refused past a window's limits", () => {
    expect(plains(withWindows(), { type: "moveJoints", moves: [{ jointId: "J3", to: { x: 6, y: 3.4 } }, { jointId: "J4", to: { x: 0, y: 3.4 } }] })).toContain(BELOW_SILL);
  });

  it("raising a loft past its wall's To ceiling window is refused", () => {
    const doc = run(levelsHouse(), { type: "setOpening", openingId: LOFT_WINDOW, head: "ceiling" });
    const r = execute(doc, { type: "setDeck", deckId: LOFT, top: 4 });
    expect(r.ok).toBe(false);
    const forWindow = r.ok ? [] : (r.error.violations ?? []).filter((v) => v.invariant === "I12" && v.entities.some((e) => e.id === LOFT_WINDOW));
    expect(forWindow.map((v) => v.plain)).toContain(MIN_TALL);
  });
});
