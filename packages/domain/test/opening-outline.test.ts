import { describe, expect, it } from "vitest";
import type { Point } from "@fm/protocol";
import type { Document } from "../src/model";
import { openingOutline, openingOutlineOf, openingRange, outlineTops, type OutlinePoint } from "../src/queries/opening-outline";
import { levels, openingShown } from "../src/queries/levels";
import { wallTopOver } from "../src/queries/vertical";
import { atticShell } from "./fixtures/levels-attic";
import { docOf, rectDoc, withOpening } from "./helpers";
import { isConvexCcw } from "./ring-helpers";
import { gable, house, roofed, shed } from "./roof-kit";

// A window's outline on its wall (gablewin.07, .10, .13): (t along the wall from joint a, h over the wall's bottom),
// counter-clockwise from the sill's start, the top 0.10 m under the lower face of the ceiling at each point.

const fail = (): never => { throw new Error("no level"); };
const mm = (v: number): number => Math.round(v * 1000) / 1000 + 0;
const pts = (o: readonly OutlinePoint[] | null): number[][] => (o ?? []).map((p) => [mm(p.t), mm(p.h)]);
const ring = (o: readonly OutlinePoint[] | null): Point[] => (o ?? []).map((p) => ({ x: p.t, y: p.h }));
const tops = (o: readonly OutlinePoint[] | null): readonly OutlinePoint[] => (o ?? []).slice(2);
const toCeiling = (doc: Document, wall: string, offset: number, width: number, sill = 0.9): Document =>
  withOpening(doc, { id: "win", wall, offset, width, kind: "window", sill, head: "ceiling" });

// house(): outer box x 0..6, y 0..2.55; W2 the gable end at x 5.9 running +y from y 0.1; gable falls -y, eaves 2.30,
// 35°, ridge along x at y 1.275. The top of W2 at y is 2.30 + tan 35°·min(y, 2.55 − y) on both faces.
const TAN35 = Math.tan((35 * Math.PI) / 180);
const gableTop = (y: number): number => 2.3 + TAN35 * Math.min(y, 2.55 - y);

describe("a window's outline on its wall (AC-01, AC-02)", () => {
  it("a numeric head gives a rectangle, counter-clockwise from the sill's start", () => {
    const doc = withOpening(rectDoc(0, 0, 6, 4), { id: "win", wall: "W1", offset: 1, width: 1.2, kind: "window", sill: 0.9, head: 2.1 });
    expect(pts(openingOutline(doc, "win"))).toEqual([[1, 0.9], [2.2, 0.9], [2.2, 2.1], [1, 2.1]]);
  });

  it("under a flat ceiling a To ceiling window's top is level, 0.10 m under it", () => {
    const doc = toCeiling(rectDoc(0, 0, 6, 4), "W1", 1, 1.2);
    expect(pts(openingOutline(doc, "win"))).toEqual([[1, 0.9], [2.2, 0.9], [2.2, 2.4], [1, 2.4]]);
  });

  it("on an eave wall the top is level, 0.10 m under the eave's outer face", () => {
    // W1 runs along y 0.1, its faces at y 0 (2.30) and y 0.2 (higher): the lower face sets the top.
    const doc = toCeiling(gable(), "W1", 1, 1.2);
    expect(pts(openingOutline(doc, "win"))).toEqual([[1, 0.9], [2.2, 0.9], [2.2, 2.2], [1, 2.2]]);
  });

  it("on a gable end inside one slope the top is one sloped edge, its ends 0.10 m under wallTopOver's", () => {
    const doc = toCeiling(gable(), "W2", 0.2, 0.8);
    const o = openingOutline(doc, "win");
    expect(pts(o)).toEqual([[0.2, 0.9], [1, 0.9], [1, mm(gableTop(1.1) - 0.1)], [0.2, mm(gableTop(0.3) - 0.1)]]);
    expect(mm((wallTopOver(doc, "W2", 0.2, 0.2) ?? 0) - 0.1)).toBe(mm(gableTop(0.3) - 0.1));
    expect(mm((wallTopOver(doc, "W2", 1, 1) ?? 0) - 0.1)).toBe(mm(gableTop(1.1) - 0.1));
  });

  it("across the apex the top has the apex as a vertex, at the ridge's top less 0.10", () => {
    const doc = toCeiling(gable(), "W2", 0.6, 1.2);
    expect(pts(openingOutline(doc, "win"))).toEqual([
      [0.6, 0.9], [1.8, 0.9], [1.8, mm(gableTop(1.9) - 0.1)], [1.175, mm(gableTop(1.275) - 0.1)], [0.6, mm(gableTop(0.7) - 0.1)],
    ]);
  });

  it("on a shed's side wall the top slopes once", () => {
    // shed falls -y: W2's top rises with y, from the eave at y 0.
    const doc = toCeiling(shed("-y", 30), "W2", 0.5, 1);
    const top = tops(openingOutline(doc, "win"));
    expect(top).toHaveLength(2);
    expect(top[0]?.h).toBeGreaterThan(top[1]?.h ?? Infinity);
    expect((top[0]?.h ?? 0) - (top[1]?.h ?? 0)).toBeCloseTo(Math.tan((30 * Math.PI) / 180), 2);
  });

  it("under a hip the top has a vertex at every crease it crosses", () => {
    // A wall at x 0.8 inside the hipped house, faces at x 0.7 and 0.9: the hip falling to x 0 caps it at 2.79 between
    // the two long slopes, so a window from y 0.4 to 2.15 has a top of four points.
    const base = roofed(house(), { height: 2.3, shape: "gable", pitch: 35, falls: "-y", overhang: 0.3, ends: "hips" });
    const inner = docOf({ joints: [["J5", 0.8, 0.3], ["J6", 0.8, 2.25]], walls: [["W5", "J5", "J6"]] });
    const doc = toCeiling({ ...base, joints: { ...base.joints, ...inner.joints }, walls: { ...base.walls, ...inner.walls } }, "W5", 0.1, 1.75);
    const top = tops(openingOutline(doc, "win"));
    expect(top.length).toBeGreaterThan(3);
    expect(Math.max(...top.map((p) => p.h))).toBeCloseTo(2.3 + TAN35 * 0.7 - 0.1, 3);
    expect(isConvexCcw(ring(openingOutline(doc, "win")))).toBe(true);
  });

  it("a side 0 tall collapses to one corner: a triangle under the apex has three points", () => {
    // atticShell: eave 0, 45°, ridge 3.00 at y 3; shell-2/w0 the gable end at x 7.9 running +y from y 0.1. With a 1.60
    // sill the slope meets the sill at y 1.70 and 4.30, t 1.60 and 4.20.
    const doc = toCeiling(atticShell(), "shell-2/w0", 1.6, 2.6, 1.6);
    expect(pts(openingOutline(doc, "win"))).toEqual([[1.6, 1.6], [4.2, 1.6], [2.9, 2.9]]);
  });

  it("every outline is convex and counter-clockwise", () => {
    const docs = [toCeiling(gable(), "W2", 0.2, 0.8), toCeiling(gable(), "W2", 0.6, 1.2), toCeiling(shed("-y", 30), "W2", 0.5, 1), toCeiling(atticShell(), "shell-2/w0", 1.6, 2.6, 1.6)];
    for (const doc of docs) expect(isConvexCcw(ring(openingOutline(doc, "win")))).toBe(true);
  });

  it("turning a flat ceiling into a gable reshapes the outline with no edit to the window", () => {
    const flat = toCeiling(house(), "W2", 0.6, 1.2);
    expect(tops(openingOutline(flat, "win"))).toHaveLength(2);
    const sloped = roofed(flat, { height: 2.3, shape: "gable", pitch: 35, falls: "-y", overhang: 0.3 });
    expect(tops(openingOutline(sloped, "win"))).toHaveLength(3);
  });

  it("the outline of an unstored row reads the same, and an unknown opening or wall has none", () => {
    const doc = toCeiling(gable(), "W2", 0.6, 1.2);
    const row = doc.openings.win;
    if (!row) throw new Error("no window");
    expect(openingOutlineOf(doc, row)).toEqual(openingOutline(doc, "win"));
    expect(openingOutline(doc, "nope")).toBeNull();
    expect(openingOutlineOf(doc, { ...row, wall: "nope" })).toBeNull();
  });

  it("outlineTops gives the top's lowest and highest points", () => {
    const doc = toCeiling(gable(), "W2", 0.6, 1.2);
    expect(outlineTops(openingOutline(doc, "win") ?? [])).toEqual({ lowest: mm(gableTop(1.9) - 0.1), highest: mm(gableTop(1.275) - 0.1) });
  });

  it("the plan cuts a To ceiling window whose apex crosses the floor's cut, though its ends stay under it", () => {
    // atticShell's floor cut is 1.20; the window over y 1.0 to 4.0 has tops 0.90 and 1.90 at its ends and 2.90 at the apex.
    const up = toCeiling(atticShell(), "shell-2/w0", 0.9, 3, 0.5);
    expect(openingShown(up, "win", levels(up)[0] ?? fail())).toBe("cut");
    const rect = withOpening(atticShell(), { id: "win", wall: "shell-2/w0", offset: 0.9, width: 3, kind: "window", sill: 0.5, head: 0.9 });
    expect(openingShown(rect, "win", levels(rect)[0] ?? fail())).not.toBe("cut");
  });

  it("openingRange's top is the outline's highest point over the wall's bottom", () => {
    const doc = toCeiling(gable(), "W2", 0.6, 1.2);
    expect(openingRange(doc, "win")).toEqual({ bottom: 0.9, top: mm(gableTop(1.275) - 0.1) });
  });
});
