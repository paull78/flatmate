import { describe, expect, it } from "vitest";
import { execute } from "../src/commands/execute";
import type { Command } from "../src/commands/types";
import { sameGuards, type Ceiling, type Document } from "../src/model";
import type { OrCeiling } from "../src/kinds";
import { ceilingAtPoint } from "../src/roof";
import { stairChecks } from "../src/queries/stair-checks";
import { stairGeometry } from "../src/queries/stairs";
import { kindOf } from "../src/kinds";
import { cutAt, defaultOpeningHeights, wallRange } from "../src/queries/vertical";
import { levels } from "../src/queries/levels";
import { openingDefaults } from "../src/queries/openings";
import { guardRuns, missingGuards } from "../src/queries/guards";
import { rectDoc, tinyHouse, withDeck, run } from "./helpers";
import { roofed, house } from "./roof-kit";

// Openings, stairs, the cut and new walls under a slope (roofs.10, .17, .18, .19; AC-07, AC-13, AC-14).

const shedOn = (doc: Document, height: number, falls: Ceiling["falls"] = "-y", pitch = 10): Document => roofed(doc, { height, shape: "shed", pitch, falls, overhang: 0.3 });
/** A 6.00 × 2.55 m outer box; W1 is the bottom wall, from J1 (0.1, 0.1) to J2 (5.9, 0.1). */
const window = (offset: number, head: number): Command => ({ type: "addOpening", opId: "o1", wall: "W1", kind: "window", offset, width: 0.6, side: "left", hinge: "a", sill: 0.9, head });

describe("an opening's head under a slope (AC-14)", () => {
  // Falling −x: the bottom wall's ceiling rises from 2.30 at x 0 to 3.36 at x 6.
  const doc = (): Document => shedOn(house(), 2.3, "-x");

  it("near the high end a head may reach 0.10 under the ceiling over its own span", () => {
    expect(execute(doc(), window(4.8, 2.95)).ok).toBe(true);
  });

  it("the same window near the low end is refused, with the wall's top over its span", () => {
    const r = execute(doc(), window(0.2, 2.95));
    expect(r.ok).toBe(false);
    expect(r.ok ? "" : r.error.message).toContain("2.35"); // the ceiling over x 0.3–0.9 at the outer face: 2.353
    expect(execute(doc(), window(0.2, 2.1)).ok).toBe(true);
  });

  it("a new window's default head fits the span it is placed on", () => {
    const low = shedOn(house(), 2, "-x");
    const d = openingDefaults(low, "W1", "window", 0, { from: 0.2, to: 0.8 });
    expect(d && "head" in d ? d.head : null).toBeLessThanOrEqual(2.053 - 0.1 + 1e-9);
    expect(execute(low, { ...window(0.2, 2.1), ...(d && "head" in d ? d : {}) }).ok).toBe(true);
  });
});

const headroomOf = (doc: Document): number => {
  const c = stairChecks(doc, "st/o0").find((x) => x.id === "headroom");
  return c && "value" in c ? c.value : Number.NaN;
};

describe("a stair's headroom over each tread (roofs.18, AC-13)", () => {
  /** The decks' tiny house under a 10° shed falling −x, with a loft over x 4.9–6.9 at +2.15 and a storage stair to it. */
  const build = (ceiling: Omit<Ceiling, "id">): Document => {
    const doc = withDeck(roofed(tinyHouse(), ceiling), { id: "L", name: "Loft", at: [5.9, 1.25], w: 2, d: 2.3, top: 2.15, solid: false });
    return run(doc, { type: "placeObject", opId: "st", state: "s0", object: { kind: "storageStair" }, at: { x: 4.9, y: 0.5 }, rotation: 270, deck: null, reaches: "L" });
  };

  it("reads the ceiling over the top tread, not the footprint's lowest corner", () => {
    const doc = build({ height: 2.6, shape: "shed", pitch: 10, falls: "-x", overhang: 0.3 });
    const o = doc.objects["st/o0"];
    const p = doc.placements["st/p0"] ?? Object.values(doc.placements).find((x) => x.object === "st/o0");
    const rule = o ? kindOf(o.kind)?.stair : null;
    if (!o || !p || !rule) throw new Error("no stair");
    const w = o.w[p.config] ?? 0;
    const d = o.d[p.config] ?? 0;
    const g = stairGeometry(rule, w, d, 2.15, null);
    const last = (g.treads - 1) * g.going;
    const front = 4.9 - d; // climbing toward +x, its back edge at x 4.9
    const pitchLast = g.pitch(last);
    const value = headroomOf(doc);
    expect(value).toBeCloseTo(ceilingAtPoint(doc, { x: front + last, y: 0 }) - pitchLast, 2);
    const oldRule = ceilingAtPoint(doc, { x: front, y: 0 }) - pitchLast;
    expect(value - oldRule).toBeCloseTo(Math.tan((10 * Math.PI) / 180) * last, 2);
  });

  it("is unchanged under a flat ceiling", () => {
    const value = headroomOf(build({ height: 3.2 }));
    expect(value).toBeCloseTo(3.2 - 9 * 0.215, 9);
  });
});

describe("guards beside full walls under a slope (roofs.19, AC-13)", () => {
  /** A loft against the right wall: its right edge lies along a full wall. */
  const loftDoc = (ceiling: Omit<Ceiling, "id">): Document =>
    withDeck(roofed(tinyHouse(), ceiling), { id: "L", name: "Loft", at: [5.9, 1.25], w: 2, d: 2.3, top: 2.15, solid: false, ...sameGuards("railing") });

  it("the edges along full walls take no railing and no warning, as under a flat ceiling at the high side", () => {
    const length = (doc: Document): number => guardRuns(doc).filter((r) => r.deck === "L").reduce((s, r) => s + Math.hypot(r.b.x - r.a.x, r.b.y - r.a.y), 0);
    const flat = loftDoc({ height: 3.4 });
    const shed = loftDoc({ height: 2.6, shape: "shed", pitch: 10, falls: "-x", overhang: 0.3 });
    expect(length(shed)).toBeCloseTo(length(flat), 3);
    expect(missingGuards(shed).length).toBe(missingGuards(flat).length);
  });
});

describe("the cut under a slope (roofs.10, AC-07)", () => {
  it("the floor is cut at 1.20 under a 2.75/3.20 shed, and a loft at 2.15 reaching the high wall's inner face at 2.657", () => {
    const doc = withDeck(shedOn(house(), 2.75), { id: "L", at: [3, 1.775], w: 5.6, d: 1.15, top: 2.15, solid: false });
    const [floor, loft] = levels(doc);
    expect(floor?.cut).toBe(1.2);
    expect(loft?.cut).toBe(2.657); // the highest ceiling over the loft, at y 2.35: 3.164
  });

  it("a low flat ceiling still halves", () => {
    expect(cutAt(roofed(house(), { height: 2 }), 0)).toBe(1);
  });

  it("a full wall's highest point decides its relation to the cut", () => {
    const knee = shedOn(house(), 1, "-y", 5); // the low wall rises 1.00 to 1.02, under the cut
    expect(wallRange(knee, "W1")?.top).toBeLessThan(1.2);
  });
});

describe("new walls under a slope", () => {
  it("a full wall drawn across the slope is valid and tops at its higher end", () => {
    const doc = shedOn(house(), 2.75);
    const next = run(doc, { type: "addWall", opId: "w9", from: { at: { x: 3, y: 0.2 } }, to: { at: { x: 3, y: 2.35 } } });
    const id = Object.keys(next.walls).find((k) => !doc.walls[k]);
    expect(id && wallRange(next, id)?.top).toBeGreaterThan(3.1);
  });
});

describe("addOpening's default heights under a slope (attic AC-10)", () => {
  // A 6.00 × 4.00 m outer box under a gable falling −y at 45°: W1 is the bottom wall, an eave wall, the ceiling 2.00 at
  // its outer face and 2.20 at its inner face.
  const eaveAt = (height: number): Document => roofed(rectDoc(0.1, 0.1, 5.9, 3.9), { height, shape: "gable", pitch: 45, falls: "-y", overhang: 0.3 });
  const add = (extra: Partial<Extract<Command, { type: "addOpening" }>> = {}): Command => ({ type: "addOpening", opId: "d", wall: "W1", kind: "swing", offset: 1, ...extra });
  const heights = (doc: Document): { sill: number; head: OrCeiling } | null => {
    const o = doc.openings["d/d0"];
    return o ? { sill: o.sill, head: o.head } : null;
  };

  it("a door with no heights takes 0.00–1.90 from the lowest ceiling over its span", () => {
    expect(heights(run(eaveAt(2), add()))).toEqual({ sill: 0, head: 1.9 });
    // Before: the default from the wall's highest point, 2.20, gave head 2.10, which I12 refuses.
    expect(defaultOpeningHeights(true, 2.2).head).toBeCloseTo(2.1, 9);
    const old = execute(eaveAt(2), add({ head: 2.1 }));
    expect(old.ok ? "accepted" : old.error.violations[0]?.invariant).toBe("I12");
  });

  it("at eave 0 a door on the long wall is refused as 0.00 m tall, never a negative height", () => {
    // The ceiling over W1 is 0.00 at its outer face: the default head would be −0.10, under its sill.
    const r = execute(eaveAt(0), add());
    expect(r.ok ? "accepted" : r.error.violations[0]?.invariant).toBe("I12");
    expect(r.ok ? "" : r.error.message).toContain("0.00 m tall");
    expect(r.ok ? "" : r.error.message).not.toContain("-0.");
    expect(defaultOpeningHeights(true, 0)).toEqual({ sill: 0, head: 0 });
    expect(defaultOpeningHeights(false, 0.5)).toEqual({ sill: 0.9, head: 0.9 });
  });

  it("a window with no heights takes 0.90–1.90", () => {
    expect(heights(run(eaveAt(2), add({ kind: "window", offset: 3 })))).toEqual({ sill: 0.9, head: 1.9 });
  });

  it("on a gable end the head comes from the span's low end, whichever end that is", () => {
    // Eave 1.50: past the ridge (y 2.00) the ceiling is 1.50 + (4 − y). A 0.80 m door over y 3.00–3.80 has 2.50 over
    // one end and 1.70 over the other: head 1.70 − 0.10 = 1.60, where the ceiling at the high end alone would give 2.10.
    // W2 runs +y from J2 (y 0.10), so its offset 2.90 is the high end; W4 runs −y from J4 (y 3.90), so 0.10 is the low.
    const doc = eaveAt(1.5);
    const door = (wall: string, offset: number): Command => add({ wall, offset, width: 0.8 });
    expect(heights(run(doc, door("W2", 2.9)))).toEqual({ sill: 0, head: 1.6 });
    expect(heights(run(doc, door("W4", 0.1)))).toEqual({ sill: 0, head: 1.6 });
  });

  it("a given height wins and only the missing one is filled", () => {
    expect(heights(run(eaveAt(2), add({ head: 1.5 })))).toEqual({ sill: 0, head: 1.5 });
    expect(heights(run(eaveAt(2), add({ kind: "window", offset: 3, sill: 0.5 })))).toEqual({ sill: 0.5, head: 1.9 });
  });

  it("unchanged under a flat 2.50 m ceiling and on a half wall", () => {
    const flat = rectDoc(0.1, 0.1, 5.9, 3.9);
    expect(heights(run(flat, add()))).toEqual({ sill: 0, head: 2.1 });
    expect(heights(run(flat, add({ kind: "window", offset: 3 })))).toEqual({ sill: 0.9, head: 2.1 });
    const half = run(flat, { type: "setWallTop", wallId: "W1", top: 1.5 });
    expect(heights(run(half, add()))?.head).toBeCloseTo(1.4, 9);
  });

  it("a bad offset or width is still refused by its own words", () => {
    const bad = execute(eaveAt(2), add({ offset: Number.NaN }));
    expect(bad.ok ? "accepted" : bad.error.message).toBe("Invalid offset");
    const wide = execute(eaveAt(2), add({ width: 9 }));
    expect(wide.ok ? "accepted" : wide.error.message).toMatch(/width must be between/);
  });

  it("on an eave-0 long wall a door with no heights is still refused under I12 (attic AC-01)", () => {
    // Over the span the lowest ceiling is 0 at the outer face: head 0 − 0.10 would be −0.10, kept at its sill, 0.00
    // (attic.45), and refused by the minimum height, not by fieldError and not by the head's clearance.
    const r = execute(eaveAt(0), add());
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.error.kind).toBe("invalid");
    expect(r.error.violations[0]?.invariant).toBe("I12");
    expect(r.error.violations[0]?.message).toMatch(/ 0\.00 m tall; an opening must be at least/);
  });
});
