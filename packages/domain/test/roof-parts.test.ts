import type { Point } from "@fm/protocol";
import { describe, expect, it } from "vitest";
import { type Document } from "../src/model";
import {
  ceilingAtPoint, highSide, highestCeilingAlong, highestCeilingOver, partsOf, planesOf, roofBox, roofOf, roofOutline, roofParts, solveRoof,
  type Crease, type Ends, type Falls, type Plane, type RoofPart,
} from "../src/roof";
import { signedArea } from "../src/geometry";
import { wallRange } from "../src/queries/vertical";
import { validateDocument } from "../src/validate";
import { docOf, rectDoc } from "./helpers";
import { run } from "./cabin";
import { roofed } from "./roof-kit";

// The roof's parts (attic.17, .20, .34; AC-04, AC-12): a gable's hipped ends add a plane each at the roof's pitch; each
// plane owns the convex part of the roof's outline where it is the lowest, and the creases are where two parts meet.
// Every read of the roof's top goes through them.

/** A 6 × 4 m outer box of 0.20 m walls: x 0–6, y 0–4. */
const box64 = (): Document => rectDoc(0.1, 0.1, 5.9, 3.9);
/** 1.50 m along x, 6 m along y: a ridge along x (falls −y) is shorter than its two runs. */
const shortBox = (): Document => rectDoc(0.1, 0.1, 1.4, 5.9);
const gable = (doc: Document, falls: Falls, ends: Ends | undefined, height = 0, overhang = 0.3, pitch = 45): Document =>
  roofed(doc, { height, shape: "gable", pitch, falls, overhang, ...(ends ? { ends } : {}) });
const at = (x: number, y: number): Point => ({ x, y });

const r3 = (v: number): string => (Math.round(v * 1000) / 1000 || 0).toFixed(3);
const key = (p: Point): string => `(${r3(p.x)},${r3(p.y)})`;
/** A ring's corners as a sorted set, to the millimetre. */
const corners = (ring: readonly Point[]): string[] => ring.map(key).sort();
const creaseKeys = (creases: readonly Crease[]): string[] => creases.map((c) => `${c.kind} ${key(c.a)}-${key(c.b)}`).sort();
const partOf = (parts: readonly RoofPart[], falls: Falls): RoofPart | undefined => parts.find((p) => p.falls === falls);
const planesOfDoc = (doc: Document): readonly Plane[] => planesOf(roofOf(doc), roofBox(doc));
const expectPlanes = (actual: readonly Plane[], expected: readonly Plane[]): void => {
  expect(actual).toHaveLength(expected.length);
  expected.forEach((q, i) => {
    expect(actual[i]?.c, `plane ${i} c`).toBeCloseTo(q.c, 9);
    expect(actual[i]?.gx, `plane ${i} gx`).toBeCloseTo(q.gx, 9);
    expect(actual[i]?.gy, `plane ${i} gy`).toBeCloseTo(q.gy, 9);
  });
};

describe("the planes (attic.17)", () => {
  it("\"gables\" gives today's two planes, in today's order", () => {
    expectPlanes(planesOfDoc(gable(box64(), "-y", "gables")), [{ c: 0, gx: 0, gy: 1 }, { c: 4, gx: 0, gy: -1 }]);
    const unset = gable(box64(), "-y", undefined);
    expect(roofOf(unset).ends).toBe("gables");
    expectPlanes(planesOfDoc(unset), [{ c: 0, gx: 0, gy: 1 }, { c: 4, gx: 0, gy: -1 }]);
  });

  it("a hipped end adds one plane at the roof's pitch, rising from that end (AC-04)", () => {
    const long = [{ c: 0, gx: 0, gy: 1 }, { c: 4, gx: 0, gy: -1 }];
    expectPlanes(planesOfDoc(gable(box64(), "-y", "hipStart")), [...long, { c: 0, gx: 1, gy: 0 }]);
    expectPlanes(planesOfDoc(gable(box64(), "-y", "hipEnd")), [...long, { c: 6, gx: -1, gy: 0 }]);
    expectPlanes(planesOfDoc(gable(box64(), "-y", "hips")), [...long, { c: 0, gx: 1, gy: 0 }, { c: 6, gx: -1, gy: 0 }]);
    expectPlanes(planesOfDoc(gable(box64(), "-x", "hipStart")), [{ c: 0, gx: 1, gy: 0 }, { c: 6, gx: -1, gy: 0 }, { c: 0, gx: 0, gy: 1 }]);
    expect(planesOfDoc(roofed(box64(), { height: 0, shape: "shed", pitch: 45, falls: "-y", overhang: 0.3, ends: "hips" }))).toHaveLength(1);
    expect(planesOfDoc(roofed(box64(), { height: 2.5, shape: "flat", ends: "hips" }))).toEqual([{ c: 2.5, gx: 0, gy: 0 }]);
  });

  it("the ceiling over a hipped end is its plane (AC-04)", () => {
    expect(ceilingAtPoint(gable(box64(), "-y", "hipStart"), at(0.5, 2))).toBe(0.5);
    expect(ceilingAtPoint(gable(box64(), "-y", "gables"), at(0.5, 2))).toBe(2);
  });
});

describe("the parts and creases (attic.20)", () => {
  it("one hip: two trapezoids and a triangle, the ridge from x 2.00 to 6.00 (AC-04)", () => {
    const { parts, creases } = roofParts(gable(box64(), "-y", "hipStart", 0, 0));
    expect(parts.map((p) => p.falls)).toEqual(["-y", "+y", "-x"]);
    expect(corners(partOf(parts, "-y")?.ring ?? [])).toEqual(corners([at(0, 0), at(6, 0), at(6, 2), at(2, 2)]));
    expect(corners(partOf(parts, "+y")?.ring ?? [])).toEqual(corners([at(0, 4), at(2, 2), at(6, 2), at(6, 4)]));
    expect(corners(partOf(parts, "-x")?.ring ?? [])).toEqual(corners([at(0, 0), at(2, 2), at(0, 4)]));
    const areas = parts.map((p) => signedArea(p.ring));
    expect(areas[0]).toBeCloseTo(10, 9);
    expect(areas[1]).toBeCloseTo(10, 9);
    expect(areas[2]).toBeCloseTo(4, 9);
    expect(areas.reduce((s, a) => s + a, 0)).toBeCloseTo(24, 9); // counter-clockwise: every area positive
    expect(creaseKeys(creases)).toEqual(["hip (0.000,0.000)-(2.000,2.000)", "hip (0.000,4.000)-(2.000,2.000)", "ridge (2.000,2.000)-(6.000,2.000)"]);
    // The gable end keeps its 0.30 overhang; at eave 0 the eaves and the hipped end stop at the walls' outer face.
    const overhung = roofParts(gable(box64(), "-y", "hipStart", 0, 0.3)).creases;
    expect(creaseKeys(overhung)).toEqual(["hip (0.000,0.000)-(2.000,2.000)", "hip (0.000,4.000)-(2.000,2.000)", "ridge (2.000,2.000)-(6.300,2.000)"]);
  });

  it("hips meeting first: a ridge across, midway, 2.00 m long at 2.00 (AC-12)", () => {
    const doc = gable(box64(), "-x", "hips");
    const { parts, creases } = roofParts(doc);
    expect(corners(partOf(parts, "-x")?.ring ?? [])).toEqual(corners([at(0, 0), at(2, 2), at(0, 4)]));
    expect(corners(partOf(parts, "+x")?.ring ?? [])).toEqual(corners([at(6, 0), at(6, 4), at(4, 2)]));
    expect(corners(partOf(parts, "-y")?.ring ?? [])).toEqual(corners([at(0, 0), at(6, 0), at(4, 2), at(2, 2)]));
    expect(corners(partOf(parts, "+y")?.ring ?? [])).toEqual(corners([at(0, 4), at(2, 2), at(4, 2), at(6, 4)]));
    expect(creaseKeys(creases)).toEqual([
      "hip (0.000,0.000)-(2.000,2.000)", "hip (0.000,4.000)-(2.000,2.000)", "hip (4.000,2.000)-(6.000,0.000)", "hip (4.000,2.000)-(6.000,4.000)",
      "ridge (2.000,2.000)-(4.000,2.000)",
    ]);
    expect(highSide(doc)).toBe(2);
    expect(ceilingAtPoint(doc, at(3, 2))).toBe(2);
    expect(validateDocument(doc).ok).toBe(true);
  });

  it("a square box under hips is a pyramid", () => {
    const doc = gable(rectDoc(0.1, 0.1, 3.9, 3.9), "-y", "hips");
    const { creases } = roofParts(doc);
    expect(creases.every((c) => c.kind === "hip")).toBe(true);
    expect(creaseKeys(creases)).toEqual([
      "hip (0.000,0.000)-(2.000,2.000)", "hip (0.000,4.000)-(2.000,2.000)", "hip (2.000,2.000)-(4.000,0.000)", "hip (2.000,2.000)-(4.000,4.000)",
    ]);
    expect(highSide(doc)).toBe(2);
  });

  it("a shed is one part with no crease; flat and no walls have none", () => {
    const shed = roofParts(roofed(box64(), { height: 2, shape: "shed", pitch: 10, falls: "+x", overhang: 0.3 }));
    expect(shed.parts).toHaveLength(1);
    expect(shed.parts[0]?.falls).toBe("+x");
    expect(shed.creases).toEqual([]);
    expect(roofParts(roofed(box64(), { height: 2.5 }))).toEqual({ parts: [], creases: [] });
    expect(roofParts(gable(docOf({}), "-y", "hips"))).toEqual({ parts: [], creases: [] });
  });

  it("roofParts is partsOf memoised per document", () => {
    const doc = gable(box64(), "-y", "hipEnd");
    expect(roofParts(doc)).toBe(roofParts(doc));
    expect(roofParts(doc)).toEqual(partsOf(roofOf(doc), roofBox(doc)));
  });
});

describe("the highs read the parts (attic.20, .34)", () => {
  it("highSide is the true top of the slopes over the walls' box", () => {
    expect(highSide(gable(box64(), "-y", "hipStart"))).toBe(2);
    expect(highSide(gable(shortBox(), "-y", "hips"))).toBe(0.75);
    expect(highSide(gable(shortBox(), "-y", "gables"))).toBe(3);
  });

  it("a full wall along the ridge reaches the hips' crease, 1.50 (AC-04)", () => {
    const box64Hips = gable(box64(), "-y", "hips");
    const doc = run(box64Hips, { type: "addWall", opId: "p", from: { at: { x: 0.1, y: 1.4 } }, to: { at: { x: 5.9, y: 1.4 } } });
    expect(Object.keys(doc.walls)).toHaveLength(7); // the two end walls split at the partition
    const id = Object.keys(doc.walls).find((w) => {
      const wall = doc.walls[w];
      const [a, b] = [doc.joints[wall?.a ?? ""], doc.joints[wall?.b ?? ""]];
      return w.startsWith("p") && a?.y === 1.4 && b?.y === 1.4;
    });
    expect(id).toBeDefined();
    expect(wallRange(doc, id ?? "")?.top).toBe(1.5);
    expect(highestCeilingAlong(box64Hips, at(0.1, 1.5), at(5.9, 1.5))).toBe(1.5); // where the hips cross, x 1.50 and 4.50
    expect(ceilingAtPoint(box64Hips, at(0.1, 1.5))).toBe(0.1);
    expect(ceilingAtPoint(box64Hips, at(5.9, 1.5))).toBe(0.1);
  });

  it("a segment or edge along a crease reads the top at the crease's inner end", () => {
    const hips = gable(box64(), "-y", "hips"); // ridge (2,2)–(4,2) at 2.00, hips to the corners
    expect(highestCeilingAlong(hips, at(1, 2), at(5, 2))).toBe(2); // along the ridge, through both inner ends
    expect(highestCeilingAlong(hips, at(1, 2), at(2, 2))).toBe(2); // ending at one
    expect(highestCeilingAlong(gable(box64(), "-y", "hipStart"), at(0.5, 0.5), at(3, 3))).toBe(2); // along a hip, past its end
    const pyramid = gable(rectDoc(0.1, 0.1, 3.9, 3.9), "-y", "hips");
    expect(highestCeilingAlong(pyramid, at(0.5, 0.5), at(3.5, 3.5))).toBe(2); // a diagonal through the apex
    const ac12 = gable(box64(), "-x", "hips"); // ridge across, (2,2)–(4,2)
    expect(highestCeilingOver(ac12, [at(1, 2), at(5, 2), at(5, 3), at(1, 3)])).toBe(2); // an edge along the ridge
  });

  it("solveRoof solves over the effective run", () => {
    const ac12 = gable(box64(), "-x", "hips");
    const steep = solveRoof(roofOf(ac12), roofBox(ac12), { highSide: 3 });
    expect(steep?.pitch).toBeCloseTo((Math.atan(3 / 2) * 180) / Math.PI, 6); // 56.31°, not 45°
    expect(highSide(roofed(ac12, { ...roofOf(ac12), ...steep }))).toBe(3);
    // The run doesn't depend on the pitch: a flat ceiling's stored pitch of 0, about to slope, still solves.
    expect(solveRoof({ ...roofOf(ac12), pitch: 0 }, roofBox(ac12), { highSide: 3 })?.pitch).toBeCloseTo((Math.atan(3 / 2) * 180) / Math.PI, 6);
    const hips = gable(shortBox(), "-y", "hips", 0.5);
    expect(solveRoof(roofOf(hips), roofBox(hips), { highSide: 1.25 })?.pitch).toBeCloseTo(45, 6); // run 0.75
    const gables = gable(shortBox(), "-y", "gables", 0.5);
    const gablesRoof = roofOf(gables);
    expect(solveRoof(gablesRoof, roofBox(gables), { highSide: 1.25 })?.pitch).toBeCloseTo((Math.atan(0.75 / 3) * 180) / Math.PI, 6); // 14.04°, run 3
    expect(solveRoof({ ...gablesRoof, ends: "hips" }, roofBox(gables), { highSide: 1.25 })?.pitch).toBeCloseTo(45, 6); // the roof it is given
  });

  it("the outline stops where the slopes meet 0.00 past a hipped end too (AC-08)", () => {
    const ring = roofOutline(gable(box64(), "-y", "hipStart", 0.1, 0.3));
    const xs = ring.map((p) => p.x);
    const ys = ring.map((p) => p.y);
    expect(Math.min(...xs)).toBeCloseTo(-0.1, 9); // the hipped end: eave ÷ tan 45°
    expect(Math.max(...xs)).toBeCloseTo(6.3, 9); // the gable end keeps its overhang
    expect(Math.min(...ys)).toBeCloseTo(-0.1, 9); // the eaves
    expect(Math.max(...ys)).toBeCloseTo(4.1, 9);
  });
});
