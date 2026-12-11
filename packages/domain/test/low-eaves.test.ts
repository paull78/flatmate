import { describe, expect, it } from "vitest";
import { execute } from "../src/commands/execute";
import type { Command } from "../src/commands/types";
import { emptyDocument, type Ceiling, type Document } from "../src/model";
import { highSide, roofBox, roofOf } from "../src/roof";
import { rangesOverlap, wallRange } from "../src/queries/vertical";
import { zones } from "../src/queries/zones";
import { validateDocument } from "../src/validate";
import { docOf, rectDoc, rectLoop, run, refusal } from "./helpers";
import { roofed } from "./roof-kit";

// Low eaves (attic.05, .06, .09, .22, .28, .36; AC-01, AC-02): a slope's eave goes from 0 to 10 m while a flat ceiling
// stays 1.00 to 10 m; a roof edit can't leave the ridge or high wall under 1.00 m and lower than before; full walls and
// columns are never too low, and count as at least 2 mm tall.

/** A 6 × 4 m outer box of 0.20 m walls: W1 and W3 the long walls, W2 and W4 the ends; the room is 5.6 × 3.6. */
const box = (): Document => rectDoc(0.1, 0.1, 5.9, 3.9);
/** Falling toward −y and +y: the ridge runs along x, over a run of 2.00. */
const gable = (h: number, p: number): Omit<Ceiling, "id"> => ({ height: h, shape: "gable", pitch: p, falls: "-y", overhang: 0.3 });
const shed = (h: number, p: number): Omit<Ceiling, "id"> => ({ height: h, shape: "shed", pitch: p, falls: "-y", overhang: 0.3 });

const roof = (fields: Omit<Extract<Command, { type: "setCeiling" }>, "type">): Command => ({ type: "setCeiling", ...fields });
const i17 = (doc: Document): string[] => {
  const r = validateDocument(doc);
  return r.ok ? [] : r.error.filter((v) => v.invariant === "I17").map((v) => v.message);
};

describe("the bound (attic.06, .09, .36)", () => {
  it("a flat ceiling stays 1.00 to 10 m; a slope's eave goes from 0 to 10 m", () => {
    expect(i17(roofed(box(), { height: 0.9 }))).toEqual(["The ceiling must be between 1.00 and 10 m"]);
    expect(i17(roofed(box(), gable(0, 45)))).toEqual([]);
    expect(i17(roofed(box(), shed(0, 10)))).toEqual([]); // no ridge invariant
    expect(i17(roofed(box(), gable(-0.05, 45)))).toEqual(["The eaves must be between 0.00 and 10 m"]);
    expect(i17(roofed(box(), shed(-0.05, 10)))).toEqual(["The low wall must be between 0.00 and 10 m"]);
    expect(i17(roofed(box(), gable(10.5, 1)))).toContain("The eaves must be between 0.00 and 10 m");
  });
});

describe("the ridge's 1.00 m (attic.22; AC-02)", () => {
  it("a roof edit is refused when it leaves the ridge under 1.00 m and lower than before", () => {
    expect(refusal(box(), roof({ shape: "gable", height: 0, highSide: 0.8, falls: "-y" }))).toBe("The roof's ridge would be 0.80 m; it must be at least 1.00 m");
    expect(refusal(box(), roof({ shape: "shed", height: 0, highSide: 0.8, falls: "-y" }))).toBe("The roof's high wall would be 0.80 m; it must be at least 1.00 m");
    expect(highSide(run(box(), roof({ shape: "gable", height: 0, pitch: 45, falls: "-y" })))).toBe(2);
  });

  it("a refused ridge that would show as 1.00 m is given to the millimetre", () => {
    expect(refusal(box(), roof({ shape: "gable", height: 0, highSide: 0.996, falls: "-y" }))).toBe("The roof's ridge would be 0.996 m; it must be at least 1.00 m");
    expect(refusal(box(), roof({ shape: "shed", height: 0, highSide: 0.996, falls: "-y" }))).toBe("The roof's high wall would be 0.996 m; it must be at least 1.00 m");
    expect(refusal(box(), roof({ shape: "gable", height: 0, highSide: 0.994, falls: "-y" }))).toBe("The roof's ridge would be 0.99 m; it must be at least 1.00 m");
  });

  it("edits that keep or raise a low ridge pass; a drop is refused", () => {
    const low = run(box(), roof({ shape: "gable", height: 0.5, pitch: 15, falls: "-y" }));
    expect(highSide(low)).toBe(1.036);
    const one = run(low, { type: "deleteEntities", ids: ["W2", "W3", "W4"].map((id) => ({ table: "walls", id })) }); // a wall edit: never refused for the ridge
    expect(roofBox(one)).toEqual({ minX: 0.1, minY: 0, maxX: 5.9, maxY: 0.2 });
    expect(highSide(one)).toBe(0.527);
    expect(refusal(one, roof({ overhang: 0.5 }))).toBe("accepted");
    expect(highSide(run(one, roof({ highSide: 0.6 })))).toBe(0.6);
    expect(refusal(one, roof({ highSide: 0.52 }))).toBe("The roof's ridge would be 0.52 m; it must be at least 1.00 m");
  });

  it("with no walls nothing is measured", () => {
    const empty = run(emptyDocument(), roof({ shape: "gable", height: 0, pitch: 45 }));
    expect(roofOf(empty)).toMatchObject({ height: 0, pitch: 45, falls: "-y" });
    expect(roofBox(empty)).toBeNull();
    const walled = run(empty, { type: "addWall", opId: "w", from: { at: { x: 0, y: 0 } }, to: { at: { x: 3, y: 0 } } });
    expect(roofBox(walled)).toEqual({ minX: 0, minY: -0.1, maxX: 3, maxY: 0.1 });
    expect(highSide(walled)).toBe(0.1);
    expect(wallRange(walled, "w/w0")).toEqual({ bottom: 0, top: 0.1 });
  });
});

describe("a slope to Flat (attic.06, .31; AC-02)", () => {
  it("needs a height when its eave is under 1.00 m", () => {
    const low = roofed(box(), gable(0.5, 45));
    expect(refusal(low, roof({ shape: "flat" }))).toBe("A flat ceiling is at least 1.00 m: raise the eaves first");
    expect(roofOf(run(low, roof({ shape: "flat", height: 2.4 })))).toMatchObject({ height: 2.4, shape: "flat" });
    expect(refusal(low, roof({ shape: "flat", height: 0.9 }))).toBe("The ceiling must be between 1.00 and 10 m");
    expect(roofOf(run(roofed(box(), gable(1.2, 45)), roof({ shape: "flat" })))).toMatchObject({ height: 1.2, shape: "flat" });
  });
});

describe("an eave-0 gable at 45° (AC-01)", () => {
  it("keeps 0.20 m long walls, the room's area, and no door", () => {
    const flatArea = zones(box())[0]?.area ?? 0;
    const doc = run(box(), roof({ shape: "gable", height: 0, pitch: 45, falls: "-y" }));
    expect(wallRange(doc, "W1")).toEqual({ bottom: 0, top: 0.2 });
    expect(wallRange(doc, "W3")).toEqual({ bottom: 0, top: 0.2 });
    expect(wallRange(doc, "W2")?.top).toBe(2);
    expect(wallRange(doc, "W4")?.top).toBe(2);
    expect(doc.walls.W1?.top).toBe("ceiling");
    expect(flatArea).toBeCloseTo(20.16, 6);
    expect(zones(doc)[0]?.area).toBeCloseTo(20.16, 6);
    const door = execute(doc, { type: "addOpening", opId: "d", wall: "W1", kind: "swing", offset: 2 });
    expect(door.ok ? "accepted" : door.error.violations[0]?.invariant).toBe("I12");
    expect(refusal(doc, { type: "setWallTop", wallId: "W1", top: 0 })).toBe("A half wall must be at least 0.10 m high"); // what the switch would store
  });
});

describe("full walls and columns (attic.05, .28)", () => {
  it("are never too low", () => {
    const shallow = roofed(box(), gable(0, 25));
    expect(i17(shallow)).toEqual([]);
    expect(wallRange(shallow, "W1")?.top).toBe(0.093);
    const withColumn = roofed(run(box(), { type: "placeColumn", opId: "k", at: { x: 1, y: 0.3 }, width: 0.1, depth: 0.1 }), gable(0, 5));
    expect(i17(withColumn)).toEqual([]);
    expect(wallRange(withColumn, "k/w0")?.top).toBe(0.031);
  });

  it("count as at least 2 mm tall", () => {
    const doc = roofed(docOf(rectLoop("R", 0.025, 0.025, 5.975, 3.975, 0.05)), gable(0, 1));
    const r1 = wallRange(doc, "R1");
    expect(r1).toEqual({ bottom: 0, top: 0.002 });
    expect(wallRange(doc, "R2")?.top).toBe(0.035);
    expect(i17(doc)).toEqual([]);
    expect(r1 && rangesOverlap(r1, { bottom: 0, top: 1 })).toBe(true);
  });
});
