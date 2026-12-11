import { describe, expect, it } from "vitest";
import type { Point } from "@fm/protocol";
import type { Command } from "../src/commands/types";
import { inConvex, signedArea } from "../src/geometry";
import { emptyDocument, type Document } from "../src/model";
import { areaAbove, headroomLinesAt, headroomRegion, roofEdges } from "../src/queries/headroom";
import { zones } from "../src/queries/zones";
import { ceilingAtPoint } from "../src/roof";
import { rectangleRoom } from "../src/scripts";
import { ATTIC_ROOM, atticShell, segmentsMm } from "./fixtures/levels-attic";
import { run } from "./fixtures/levels-house";
import { rng, floorOf, roomKey } from "./helpers";

// Where an attic has standing height (attic.10, .11, .25; AC-05, AC-06): the convex region where the roof is at least
// z, its edges on the roof as the 1.50 and 2.00 m lines cut to the rooms' floors, and a room's floor above 1.50 m.
// Stair headroom is another thing, in headroom-holes.test.ts.

const linesAtFloor = (doc: Document) => segmentsMm(headroomLinesAt(doc, floorOf(doc)));
const with_ = (...commands: Command[]): Document => run(atticShell(), ...commands);

const hips = (): Document => with_({ type: "setCeiling", ends: "hips" });
const shed = (): Document => with_({ type: "setCeiling", shape: "shed", falls: "-y", height: 1, pitch: 45 });
const highEaves = (): Document => with_({ type: "setCeiling", height: 2, pitch: 45 });
const lowRidge = (): Document => with_({ type: "setCeiling", height: 0, pitch: 20 });
/** A shed whose low corners are 1.499 m: a mm under 1.50 once rounded, the 1.50 line 4 mm inside the floor. */
const shedJustUnder = (): Document => with_({ type: "setCeiling", shape: "shed", falls: "-y", height: 1.464, pitch: 10 });
/** Eave 1.30 at 45°: exactly 1.50 at the walls' inner faces, so 1.50 m everywhere on the floor. */
const eavesAtFaces = (): Document => with_({ type: "setCeiling", height: 1.3, pitch: 45 });
const column = (): Document => with_({ type: "placeColumn", opId: "col", at: { x: 4, y: 1.5 }, width: 0.4, depth: 0.4 });
/** The same walls under the default flat 2.50 m ceiling. */
const flatRoom = (): Document =>
  run(emptyDocument(), ...rectangleRoom({ x: 0.1, y: 0.1 }, 7.8, 5.8, "shell"), { type: "labelZone", id: ATTIC_ROOM, at: { x: 4, y: 3 }, name: "Attic", finish: null });

function expectBox(ring: readonly Point[] | null, [x0, y0, x1, y1]: [number, number, number, number]): void {
  if (!ring) throw new Error("no region");
  const xs = ring.map((p) => p.x);
  const ys = ring.map((p) => p.y);
  for (const [got, want] of [[Math.min(...xs), x0], [Math.min(...ys), y0], [Math.max(...xs), x1], [Math.max(...ys), y1]] as const) {
    expect(Math.abs(got - want)).toBeLessThan(1e-6);
  }
}

describe("headroomRegion", () => {
  it("gable over the 8 × 6 box", () => {
    const region = headroomRegion(atticShell(), 1.5);
    expectBox(region, [0, 1.5, 8, 4.5]);
    expect(Math.abs(signedArea(region ?? []))).toBeCloseTo(24, 6);
    expect(headroomRegion(atticShell(), 3)).toBeNull(); // the ridge
    expect(headroomRegion(atticShell(), 3.5)).toBeNull();
    expect(headroomRegion(emptyDocument(), 1.5)).toBeNull(); // no box
  });

  it("flat ceiling", () => {
    const region = headroomRegion(flatRoom(), 1.5);
    expectBox(region, [0, 0, 8, 6]);
    expect(Math.abs(signedArea(region ?? []))).toBeCloseTo(48, 6);
    expect(headroomRegion(flatRoom(), 2.6)).toBeNull();
  });

  it("agrees with ceilingAtPoint", () => {
    const next = rng(11);
    for (const [name, doc] of [["gable", atticShell()], ["shed", shed()], ["hips", hips()]] as const) {
      for (const z of [0.5, 1.5, 2, 2.9]) {
        const region = headroomRegion(doc, z);
        let compared = 0;
        for (let i = 0; i < 500; i++) {
          const p = { x: next() * 8, y: next() * 6 };
          const ceiling = ceilingAtPoint(doc, p);
          if (Math.abs(ceiling - z) <= 0.002) continue; // within 2 mm of a line: ceilingAtPoint rounds to the mm
          compared++;
          expect(region !== null && inConvex(p, region, 0), `${name} z ${z} at (${p.x}, ${p.y}), ceiling ${ceiling}`).toBe(ceiling >= z);
        }
        expect(compared).toBeGreaterThan(450);
      }
    }
  });
});

describe("roofEdges", () => {
  // Only the region's edges on a sloped plane's z line, never the walls' box: the floor clip must not be what hides it.
  it("keeps the edges on the roof, drops the box's sides", () => {
    expect(segmentsMm([{ h: 1.5, segments: roofEdges(atticShell(), 1.5) }])).toEqual([
      { h: 1.5, segments: [[0, 1.5, 8, 1.5], [0, 4.5, 8, 4.5]] },
    ]);
    expect(segmentsMm([{ h: 1.5, segments: roofEdges(shed(), 1.5) }])).toEqual([{ h: 1.5, segments: [[0, 0.5, 8, 0.5]] }]);
    expect(roofEdges(flatRoom(), 1.5)).toEqual([]);
  });
});

describe("headroomLinesAt", () => {
  it("AC-05 · gable lines at the floor", () => {
    expect(linesAtFloor(atticShell())).toEqual([
      { h: 1.5, segments: [[0.2, 1.5, 7.8, 1.5], [0.2, 4.5, 7.8, 4.5]] },
      { h: 2, segments: [[0.2, 2, 7.8, 2], [0.2, 4, 7.8, 4]] },
    ]);
  });

  it("AC-05 · hips close the lines into rectangles", () => {
    expect(linesAtFloor(hips())).toEqual([
      { h: 1.5, segments: [[1.5, 1.5, 1.5, 4.5], [1.5, 1.5, 6.5, 1.5], [1.5, 4.5, 6.5, 4.5], [6.5, 1.5, 6.5, 4.5]] },
      { h: 2, segments: [[2, 2, 2, 4], [2, 2, 6, 2], [2, 4, 6, 4], [6, 2, 6, 4]] },
    ]);
  });

  it("AC-05 · none where the eaves are 2.00 m or more", () => {
    expect(linesAtFloor(highEaves())).toEqual([]);
    expect(linesAtFloor(flatRoom())).toEqual([]);
  });

  it("shed · one line per height", () => {
    expect(linesAtFloor(shed())).toEqual([
      { h: 1.5, segments: [[0.2, 0.5, 7.8, 0.5]] },
      { h: 2, segments: [[0.2, 1, 7.8, 1]] },
    ]);
  });

  it("a ridge under 1.50 m draws no line", () => {
    expect(linesAtFloor(lowRidge())).toEqual([]);
  });

  it("lines are cut around a room's holes", () => {
    expect(linesAtFloor(column())).toEqual([
      { h: 1.5, segments: [[0.2, 1.5, 3.8, 1.5], [0.2, 4.5, 7.8, 4.5], [4.2, 1.5, 7.8, 1.5]] },
      { h: 2, segments: [[0.2, 2, 7.8, 2], [0.2, 4, 7.8, 4]] },
    ]);
  });
});

describe("areaAbove", () => {
  it("AC-06 · area above 1.50 m", () => {
    const doc = atticShell();
    expect(zones(doc)[0]?.area ?? NaN).toBeCloseTo(42.56, 6);
    expect(areaAbove(doc, roomKey(doc), 1.5) ?? NaN).toBeCloseTo(22.8, 6);
    expect(areaAbove(hips(), roomKey(hips()), 1.5) ?? NaN).toBeCloseTo(15, 6);
    expect(areaAbove(shed(), roomKey(shed()), 1.5) ?? NaN).toBeCloseTo(40.28, 6);
    expect(areaAbove(column(), roomKey(column()), 1.5) ?? NaN).toBeCloseTo(22.72, 6);
  });

  it("AC-06 · null when the whole floor is at least h", () => {
    expect(areaAbove(flatRoom(), roomKey(flatRoom()), 1.5)).toBeNull();
    expect(areaAbove(highEaves(), roomKey(highEaves()), 1.5)).toBeNull();
  });

  it("AC-06 · shows whenever a 1.50 line crosses the floor, on the planes unrounded", () => {
    const under = shedJustUnder();
    expect(linesAtFloor(under)[0]).toEqual({ h: 1.5, segments: [[0.2, 0.204, 7.8, 0.204]] });
    expect(areaAbove(under, roomKey(under), 1.5) ?? NaN).toBeCloseTo(7.6 * (5.8 - 0.036 / Math.tan((10 * Math.PI) / 180)), 6);
    // Low corners 1.49998, which round to 1.500: the line is still 0.45 mm inside the floor.
    const subMm = with_({ type: "setCeiling", shape: "shed", falls: "-y", height: 1.493, pitch: 2 });
    const lineY = 0.007 / Math.tan((2 * Math.PI) / 180);
    const [line] = headroomLinesAt(subMm, floorOf(subMm)).find((l) => l.h === 1.5)?.segments ?? [];
    expect(line?.[0].y ?? NaN).toBeCloseTo(lineY, 9);
    expect(areaAbove(subMm, roomKey(subMm), 1.5) ?? NaN).toBeCloseTo(7.6 * (5.8 - lineY), 6);
    const atFaces = eavesAtFaces();
    expect(linesAtFloor(atFaces).find((l) => l.h === 1.5)).toBeUndefined();
    expect(areaAbove(atFaces, roomKey(atFaces), 1.5)).toBeNull();
    const flatAt = (height: number): Document => run(flatRoom(), { type: "setCeiling", height });
    expect(areaAbove(flatAt(1.5), roomKey(flatAt(1.5)), 1.5)).toBeNull();
    expect(areaAbove(flatAt(1.499), roomKey(flatAt(1.499)), 1.5)).toBe(0); // a mm under: all of it is under h
    expect(headroomRegion(flatAt(1.499), 1.5)).toBeNull();
  });

  it("area above is 0, not null, when the floor is all under h", () => {
    expect(areaAbove(lowRidge(), roomKey(lowRidge()), 1.5)).toBe(0);
  });

  it("unknown zone", () => {
    expect(areaAbove(atticShell(), "nope", 1.5)).toBeNull();
  });
});
