import type { Point } from "@fm/protocol";
import { unwrap } from "@fm/protocol";
import { describe, expect, it } from "vitest";
import { execute } from "../src/commands/execute";
import type { Command } from "../src/commands/types";
import { CEILING_ID, type Ceiling, type Document } from "../src/model";
import { applyPatch, invertPatch } from "../src/patch";
import { DEFAULT_ROOF_WINDOW, ROOF_WINDOW_PRESETS, roofWindowView, roofWindowViews } from "../src/queries/roof-windows";
import type { Falls } from "../src/roof";
import { rectDoc } from "./helpers";

// Roof windows' commands and views (roofwin step 02, roofwin.03, .14, .15): rows to the millimetre, the ceiling row and
// the window as the only dependencies, and one query that turns a row into its slope, plan rectangle, plane and corners.

/** A 6.00 × 2.55 m outer box: 0.20 m walls on centrelines 0.1 in from the box (as roof.test.ts). */
const house = (): Document => rectDoc(0.1, 0.1, 5.9, 2.45);
const roofed = (doc: Document, c: Omit<Ceiling, "id">): Document => ({ ...doc, ceilings: { [CEILING_ID]: { id: CEILING_ID, ...c } } });
const shed = (falls: Falls = "-y", pitch = 30): Document => roofed(house(), { height: 2.4, shape: "shed", pitch, falls, overhang: 0.3 });
const gable = (falls: Falls = "-y", pitch = 35): Document => roofed(house(), { height: 2.3, shape: "gable", pitch, falls, overhang: 0.3 });
const at = (x: number, y: number): Point => ({ x, y });
const run = (doc: Document, cmd: Command) => unwrap(execute(doc, cmd));
const add = (opId: string, p: Point, w = 0.78, l = 1.18): Command => ({ type: "addRoofWindow", opId, at: p, w, l });
const cos = (deg: number): number => Math.cos((deg * Math.PI) / 180);

describe("addRoofWindow and setRoofWindow", () => {
  it("adds a row <opId>/r0 to the millimetre, and its inverse removes it", () => {
    const r = run(shed(), add("sky", at(2.00004, 1.2), 0.7801, 1.18));
    expect(r.doc.roofWindows["sky/r0"]).toEqual({ id: "sky/r0", at: { x: 2, y: 1.2 }, w: 0.78, l: 1.18 });
    expect(unwrap(applyPatch(r.doc, invertPatch(r.patch))).roofWindows).toEqual({});
  });

  it("setRoofWindow changes only the fields given", () => {
    const doc = run(shed(), add("sky", at(2, 1.2))).doc;
    const moved = run(doc, { type: "setRoofWindow", id: "sky/r0", at: at(3, 1.2) }).doc;
    expect(moved.roofWindows["sky/r0"]).toEqual({ id: "sky/r0", at: { x: 3, y: 1.2 }, w: 0.78, l: 1.18 });
    const resized = run(moved, { type: "setRoofWindow", id: "sky/r0", w: 0.55, l: 0.78 }).doc;
    expect(resized.roofWindows["sky/r0"]).toEqual({ id: "sky/r0", at: { x: 3, y: 1.2 }, w: 0.55, l: 0.78 });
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
    const one = run(shed(), add("sky", at(2, 1.2)));
    const expected = [{ table: "ceilings", id: CEILING_ID }, { table: "roofWindows", id: "sky/r0" }];
    expect(one.patch.dependencies).toEqual(expected);
    const two = run(one.doc, { type: "setRoofWindow", id: "sky/r0", w: 0.55 });
    expect(two.patch.dependencies).toEqual(expected);
  });
});

describe("roofWindowViews", () => {
  it("on a shed: the slope, the plan rectangle w × l·cos(pitch), the stretch and the corners on the plane", () => {
    const doc = run(shed("-y", 30), add("sky", at(2, 1.2))).doc;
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
    const doc = run(shed("+x", 20), add("sky", at(3, 1.2))).doc;
    const v = roofWindowView(doc, "sky/r0");
    expect(v?.slope).toBe("+x");
    expect((v?.rect.maxX ?? 0) - (v?.rect.minX ?? 0)).toBeCloseTo(1.18 * cos(20), 12);
    expect((v?.rect.maxY ?? 0) - (v?.rect.minY ?? 0)).toBeCloseTo(0.78, 12);
  });

  it("on a gable: a window each side of the ridge gets its own slope", () => {
    const one = run(gable("-y"), add("low", at(2, 0.6), 0.78, 0.98)).doc;
    const both = run(one, add("high", at(2, 1.95), 0.78, 0.98)).doc;
    expect(roofWindowView(both, "low/r0")?.slope).toBe("-y");
    expect(roofWindowView(both, "high/r0")?.slope).toBe("+y");
  });

  it("under a flat ceiling, or with no walls, there are none", () => {
    const doc: Document = { ...house(), roofWindows: { "sky/r0": { id: "sky/r0", at: at(2, 1.2), w: 0.78, l: 1.18 } } };
    expect(roofWindowViews(doc)).toEqual([]);
    expect(roofWindowViews({ ...shed(), walls: {}, roofWindows: doc.roofWindows })).toEqual([]);
  });

  it("is cached per document", () => {
    const doc = run(shed(), add("sky", at(2, 1.2))).doc;
    expect(roofWindowViews(doc)).toBe(roofWindowViews(doc));
  });

  it("the presets, Large by default (roofwin.03)", () => {
    expect(ROOF_WINDOW_PRESETS.map((p) => [p.id, p.w, p.l])).toEqual([["small", 0.55, 0.78], ["medium", 0.78, 0.98], ["large", 0.78, 1.18], ["wide", 1.14, 1.18]]);
    expect(DEFAULT_ROOF_WINDOW.id).toBe("large");
  });
});
