import type { Point } from "@fm/protocol";
import { unwrap } from "@fm/protocol";
import { describe, expect, it } from "vitest";
import { execute } from "../src/commands/execute";
import type { Command } from "../src/commands/types";
import { CEILING_ID, type Document, type RoofWindow } from "../src/model";
import { applyPatch, invertPatch } from "../src/patch";
import { DEFAULT_ROOF_WINDOW, ROOF_WINDOW_PRESETS, roofWindowView, roofWindowViews } from "../src/queries/roof-windows";
import { partsOf, roofBox, roofOf } from "../src/roof";
import { rectDoc, accepted } from "./helpers";
import { roofed, house, shed, gable, cos } from "./roof-kit";

// Roof windows' commands and views (roofwin.03, .14, .15): rows to the millimetre, the ceiling row and
// the window as the only dependencies, and one query that turns a row into its slope, plan rectangle, plane and corners.

/** A 6.00 × 2.55 m outer box: 0.20 m walls on centrelines 0.1 in from the box (as roof.test.ts). */
const at = (x: number, y: number): Point => ({ x, y });
const add = (opId: string, p: Point, w = 0.78, l = 1.18): Command => ({ type: "addRoofWindow", opId, at: p, w, l });

describe("addRoofWindow and setRoofWindow", () => {
  it("adds a row <opId>/r0 to the millimetre, and its inverse removes it", () => {
    const r = accepted(shed(), add("sky", at(2.00004, 1.2), 0.7801, 1.18));
    expect(r.doc.roofWindows["sky/r0"]).toEqual({ id: "sky/r0", at: { x: 2, y: 1.2 }, w: 0.78, l: 1.18, falls: "-y" });
    expect(unwrap(applyPatch(r.doc, invertPatch(r.patch))).roofWindows).toEqual({});
  });

  it("setRoofWindow changes only the fields given", () => {
    const doc = accepted(shed(), add("sky", at(2, 1.2))).doc;
    const moved = accepted(doc, { type: "setRoofWindow", id: "sky/r0", at: at(3, 1.2) }).doc;
    expect(moved.roofWindows["sky/r0"]).toEqual({ id: "sky/r0", at: { x: 3, y: 1.2 }, w: 0.78, l: 1.18, falls: "-y" });
    const resized = accepted(moved, { type: "setRoofWindow", id: "sky/r0", w: 0.55, l: 0.78 }).doc;
    expect(resized.roofWindows["sky/r0"]).toEqual({ id: "sky/r0", at: { x: 3, y: 1.2 }, w: 0.55, l: 0.78, falls: "-y" });
  });

  it("setRoofWindow with an unknown id is refused", () => {
    const r = execute(shed(), { type: "setRoofWindow", id: "nope/r0", at: at(1, 1) });
    expect(r.ok ? "accepted" : r.error.message).toBe("Roof window not found");
  });

  it("a non-finite size or position is refused", () => {
    const refusal = (cmd: Command): string => { const r = execute(shed(), cmd); return r.ok ? "accepted" : r.error.message; };
    expect(refusal(add("a", at(Number.NaN, 1)))).toBe("Invalid position");
    expect(refusal(add("b", at(2, 1), Number.POSITIVE_INFINITY))).toBe("Invalid size");
  });

  it("each command depends on the ceiling row and the window only (roofwin.14)", () => {
    const one = accepted(shed(), add("sky", at(2, 1.2)));
    const expected = [{ table: "ceilings", id: CEILING_ID }, { table: "roofWindows", id: "sky/r0" }];
    expect(one.patch.dependencies).toEqual(expected);
    const two = accepted(one.doc, { type: "setRoofWindow", id: "sky/r0", w: 0.55 });
    expect(two.patch.dependencies).toEqual(expected);
  });
});

describe("roofWindowViews", () => {
  it("on a shed: the slope, the plan rectangle w × l·cos(pitch), the stretch and the corners on the plane", () => {
    const doc = accepted(shed("-y", 30), add("sky", at(2, 1.2))).doc;
    const v = roofWindowView(doc, "sky/r0");
    expect(v?.slope).toBe("-y");
    expect(v?.stretch).toBeCloseTo(1 / cos(30), 12);
    const along = 1.18 * cos(30);
    expect(v?.rect.minX).toBeCloseTo(2 - 0.39, 12);
    expect(v?.rect.maxX).toBeCloseTo(2 + 0.39, 12);
    expect(v?.rect.minY).toBeCloseTo(1.2 - along / 2, 12);
    expect(v?.rect.maxY).toBeCloseTo(1.2 + along / 2, 12);
    expect(v?.corners).toHaveLength(4);
    for (const c of v?.corners ?? []) expect(c.z).toBeCloseTo((v?.plane.c ?? 0) + (v?.plane.gx ?? 0) * c.x + (v?.plane.gy ?? 0) * c.y, 12);
    // Up the slope the corners climb the true length: the rise over the plan run is l · sin(pitch).
    const zs = (v?.corners ?? []).map((c) => c.z);
    expect(Math.max(...zs) - Math.min(...zs)).toBeCloseTo(1.18 * Math.sin(Math.PI / 6), 12);
  });

  it("across x when the roof falls along x", () => {
    const doc = accepted(shed("+x", 20), add("sky", at(3, 1.2))).doc;
    const v = roofWindowView(doc, "sky/r0");
    expect(v?.slope).toBe("+x");
    expect((v?.rect.maxX ?? 0) - (v?.rect.minX ?? 0)).toBeCloseTo(1.18 * cos(20), 12);
    expect((v?.rect.maxY ?? 0) - (v?.rect.minY ?? 0)).toBeCloseTo(0.78, 12);
  });

  it("on a gable: a window each side of the ridge gets its own slope", () => {
    const one = accepted(gable("-y"), add("low", at(2, 0.6), 0.78, 0.98)).doc;
    const both = accepted(one, add("high", at(2, 1.95), 0.78, 0.98)).doc;
    expect(roofWindowView(both, "low/r0")?.slope).toBe("-y");
    expect(roofWindowView(both, "high/r0")?.slope).toBe("+y");
  });

  it("under a flat ceiling, or with no walls, there are none", () => {
    const doc: Document = { ...house(), roofWindows: { "sky/r0": { id: "sky/r0", at: at(2, 1.2), w: 0.78, l: 1.18 } } };
    expect(roofWindowViews(doc)).toEqual([]);
    expect(roofWindowViews({ ...shed(), walls: {}, roofWindows: doc.roofWindows })).toEqual([]);
  });

  it("is cached per document", () => {
    const doc = accepted(shed(), add("sky", at(2, 1.2))).doc;
    expect(roofWindowViews(doc)).toBe(roofWindowViews(doc));
  });

  it("the presets, Large by default (roofwin.03)", () => {
    expect(ROOF_WINDOW_PRESETS.map((p) => [p.id, p.w, p.l])).toEqual([["small", 0.55, 0.78], ["medium", 0.78, 0.98], ["large", 0.78, 1.18], ["wide", 1.14, 1.18]]);
    expect(DEFAULT_ROOF_WINDOW.id).toBe("large");
  });
});

describe("on hips: a window keeps the slope it is placed on (attic.30, AC-14)", () => {
  /** A 6 × 4 m outer box (0 to 6, 0 to 4), a gable falling −y at eave 1.00 and 45°: hipped on the left, the hip lines
   * are x = y and x = 4 − y, the ridge runs from x 2 to 6, and the hipped end's plane is h = 1 + x. */
  const box64 = (): Document => rectDoc(0.1, 0.1, 5.9, 3.9);
  const gable45 = (ends?: "hipStart"): Document => roofed(box64(), { height: 1, shape: "gable", pitch: 45, falls: "-y", overhang: 0.3, ...(ends ? { ends } : {}) });
  const hipped = (): Document => gable45("hipStart");
  /** A row written directly, with no `falls`: a window saved before the field existed. */
  const withRows = (doc: Document, ...rows: RoofWindow[]): Document => ({ ...doc, roofWindows: Object.fromEntries(rows.map((r) => [r.id, r])) });
  const row = (id: string, p: Point, w = 0.78, l = 1.18): RoofWindow => ({ id, at: p, w, l });

  it("a window on the hipped end lies along that end's fall", () => {
    const doc = accepted(hipped(), add("sky", at(0.6, 2.0))).doc;
    expect(doc.roofWindows["sky/r0"]?.falls).toBe("-x");
    const v = roofWindowView(doc, "sky/r0");
    expect(v?.slope).toBe("-x");
    const along = 1.18 * cos(45); // 0.834
    expect(v?.rect.minX).toBeCloseTo(0.6 - along / 2, 9); // 0.183
    expect(v?.rect.maxX).toBeCloseTo(0.6 + along / 2, 9); // 1.017
    expect(v?.rect.minY).toBeCloseTo(1.61, 9);
    expect(v?.rect.maxY).toBeCloseTo(2.39, 9);
    for (const c of v?.corners ?? []) expect(c.z).toBeCloseTo(1 + c.x, 9);
  });

  it("setRoofWindow moved onto the hipped end takes its slope", () => {
    const doc = accepted(hipped(), add("sky", at(3, 1.0), 0.55, 0.78)).doc;
    expect(doc.roofWindows["sky/r0"]?.falls).toBe("-y");
    const moved = accepted(doc, { type: "setRoofWindow", id: "sky/r0", at: at(0.5, 1.6) }).doc;
    expect(moved.roofWindows["sky/r0"]?.falls).toBe("-x");
    const resized = accepted(moved, { type: "setRoofWindow", id: "sky/r0", w: 0.5 }).doc;
    expect(resized.roofWindows["sky/r0"]).toEqual({ id: "sky/r0", at: { x: 0.5, y: 1.6 }, w: 0.5, l: 0.78, falls: "-x" });
  });

  it("a row without falls reads the slope under its centre", () => {
    const doc = withRows(hipped(), row("end/r0", at(0.6, 2.0)), row("long/r0", at(3, 1.0)));
    expect(roofWindowView(doc, "end/r0")?.slope).toBe("-x");
    expect(roofWindowView(doc, "long/r0")?.slope).toBe("-y");
  });

  it("on a tie, the first part in partsOf's order", () => {
    const doc = withRows(gable45(), row("ridge/r0", at(3, 2)));
    const first = partsOf(roofOf(doc), roofBox(doc)).parts[0];
    expect(first?.falls).toBe("-y");
    expect(roofWindowView(doc, "ridge/r0")?.slope).toBe(first?.falls);
  });
});
