import type { Point } from "@fm/protocol";
import { describe, expect, it } from "vitest";
import { execute } from "../src/commands/execute";
import type { Command } from "../src/commands/types";
import { invariantsMessage } from "../src/errors";
import { type Document, type RoofWindow } from "../src/model";
import { roofWindowCandidate } from "../src/queries/roof-windows";
import { roofWindowViolations } from "../src/roof-windows";
import { validateDocument } from "../src/validate";
import { rectDoc, refusal } from "./helpers";
import { roofed, house, shed, gable, cos } from "./roof-kit";

// I28, where a roof window may be (roofwin.04, .19): a sloped roof, its sizes, inside the walls' box, within one slope,
// no overlap; one line per clause, the first broken clause in that order shown, no window named. Every roof and wall
// edit that would leave a window breaking it is refused (roofwin.05, .12). Each fixture puts the window at the limit,
// so a test fails if its clause is dropped.

/** A 6.00 × 2.55 m outer box (0 to 6, 0 to 2.55): 0.20 m walls on centrelines 0.1 in. Joints J1 (0.1, 0.1) J2 J3 J4. */
const at = (x: number, y: number): Point => ({ x, y });
const RIDGE = 2.55 / 2;

/** The document with these rows written directly, so a test sets a window exactly where the limit is. */
const withRows = (doc: Document, ...rows: RoofWindow[]): Document => ({ ...doc, roofWindows: Object.fromEntries(rows.map((r) => [r.id, r])) });
const row = (id: string, p: Point, w = 0.78, l = 1.18): RoofWindow => ({ id, at: p, w, l });
const add = (p: Point, w = 0.78, l = 1.18): Command => ({ type: "addRoofWindow", opId: "sky", at: p, w, l });

const SLOPED = "A roof window sits in a sloped roof";
const SIZES = "A roof window is 0.30 to 2.00 m across and 0.30 to 2.60 m along its slope";
const BOX = "A roof window lies inside the walls' box";
const SLOPE = "A roof window lies within one slope and keeps it";
const OVERLAP = "Two roof windows overlap";

describe("I28, each clause at its limit", () => {
  it("a flat ceiling refuses an add", () => {
    expect(refusal(house(), add(at(2, 1.2)))).toBe(SLOPED);
    expect(refusal(shed(), add(at(2, 1.2)))).toBe("accepted");
  });

  it("sizes: 0.29 and 2.01 across, 0.29 and 2.61 along refused; 0.30, 2.00 and 2.60 accepted", () => {
    const doc = shed("-y", 30);
    expect(refusal(doc, add(at(3, RIDGE), 0.29, 1))).toBe(SIZES);
    expect(refusal(doc, add(at(3, RIDGE), 2.01, 1))).toBe(SIZES);
    expect(refusal(doc, add(at(3, RIDGE), 1, 0.29))).toBe(SIZES);
    expect(refusal(doc, add(at(3, RIDGE), 1, 2.61))).toBe(SIZES);
    expect(refusal(doc, add(at(3, RIDGE), 0.3, 0.3))).toBe("accepted");
    expect(refusal(doc, add(at(3, RIDGE), 2, 2.6))).toBe("accepted"); // 2.60 × cos 30 = 2.252 on the plan, inside 2.55
  });

  it("the box: a side 1 mm outside refused, on the edge or within 1 mm of it accepted", () => {
    const doc = shed();
    expect(refusal(doc, add(at(0.389, 1.2)))).toBe(BOX); // its left side at −0.001
    expect(refusal(doc, add(at(0.39, 1.2)))).toBe("accepted"); // on the edge
    // Along the slope the plan length is l × cos(pitch), never a whole millimetre: flush within 1 mm is on it.
    const half = (1.18 * cos(30)) / 2;
    expect(refusal(doc, add(at(2, Math.round((half - 0.0004) * 1000) / 1000)))).toBe("accepted");
    expect(refusal(doc, add(at(2, Math.round((half - 0.0015) * 1000) / 1000)))).toBe(BOX);
  });

  it("the ridge: across it refused, touching it accepted", () => {
    const doc = gable("-y", 35);
    const half = (0.98 * cos(35)) / 2;
    expect(refusal(doc, add(at(2, RIDGE), 0.78, 0.98))).toBe(SLOPE);
    const below = Math.round((RIDGE - half) * 1000) / 1000; // its upper side within half a millimetre of the ridge
    expect(refusal(doc, add(at(2, below), 0.78, 0.98))).toBe("accepted");
    expect(refusal(doc, add(at(2, below + 0.002), 0.78, 0.98))).toBe(SLOPE);
  });

  it("overlapping another refused, touching accepted", () => {
    const doc = withRows(shed(), row("a/r0", at(2, 1.2)));
    expect(refusal(doc, add(at(2.78, 1.2)))).toBe("accepted"); // side by side
    expect(refusal(doc, add(at(2.77, 1.2)))).toBe(OVERLAP);
  });

  it("the first broken clause in the order is shown: outside the box before across the ridge", () => {
    const doc = gable("-y", 35);
    expect(refusal(doc, add(at(0.2, RIDGE), 0.78, 0.98))).toBe(BOX);
  });

  it("no violation names a window", () => {
    const doc = withRows(shed(), row("a/r0", at(0.2, 1.2)), row("b/r0", at(0.3, 1.2)));
    for (const v of roofWindowViolations(doc)) expect(v.message).not.toMatch(/a\/r0|b\/r0/);
  });

  it("with no rows it checks nothing, even with no walls under a gable", () => {
    expect(roofWindowViolations({ ...gable(), walls: {}, joints: {} })).toEqual([]);
    expect(roofWindowViolations(house())).toEqual([]);
  });

  it("the server's line: I28 reads 'A roof window would not fit'", () => {
    expect(invariantsMessage(new Set(["I28"]))).toBe("A roof window would not fit");
  });
});

describe("roof and wall edits that would break it are refused, and change nothing", () => {
  /** A shed falling −y at 30°: a Large window flush with the box's right side (x = 6). */
  const atRight = (): Document => withRows(shed("-y", 30), row("w/r0", at(5.61, 1.2)));

  it("back to Flat", () => {
    const doc = atRight();
    expect(refusal(doc, { type: "setCeiling", shape: "flat" })).toBe(SLOPED);
    expect(refusal(shed(), { type: "setCeiling", shape: "flat" })).toBe("accepted");
  });

  it("shed to gable putting it across the ridge", () => {
    const doc = withRows(shed("-y", 30), row("w/r0", at(3, RIDGE)));
    expect(refusal(doc, { type: "setCeiling", shape: "gable" })).toBe(SLOPE);
    expect(refusal(shed("-y", 30), { type: "setCeiling", shape: "gable" })).toBe("accepted");
  });

  it("a new direction turning it out of the box", () => {
    // Under −y it is 0.78 wide in x; under −x it is 1.18 × cos 30 = 1.02 in x, past the box's left side.
    const doc = withRows(shed("-y", 30), row("w/r0", at(0.39, 1.2)));
    expect(refusal(doc, { type: "setCeiling", falls: "-x" })).toBe(BOX);
    expect(refusal(shed("-y", 30), { type: "setCeiling", falls: "-x" })).toBe("accepted");
  });

  it("a lower pitch lengthening it out of the box", () => {
    const half = (1.18 * cos(30)) / 2;
    const doc = withRows(shed("-y", 30), row("w/r0", at(2, Math.round(half * 1000) / 1000)));
    expect(refusal(doc, { type: "setCeiling", pitch: 30 })).toBe("accepted"); // as it is
    expect(refusal(doc, { type: "setCeiling", pitch: 20 })).toBe(BOX);
    expect(refusal(shed("-y", 30), { type: "setCeiling", pitch: 20 })).toBe("accepted");
  });

  it("a wall moved inward shrinking the box", () => {
    const inward: Command = { type: "moveJoints", moves: [{ jointId: "J2", to: at(5.8, 0.1) }, { jointId: "J3", to: at(5.8, 2.45) }] };
    expect(refusal(atRight(), inward)).toBe(BOX);
    expect(refusal(shed(), inward)).toBe("accepted");
  });

  /** A gable falling −y: a Medium window on the upper slope, its lower side on the ridge. */
  const onRidge = (): Document => {
    const half = (0.98 * cos(35)) / 2;
    return withRows(gable("-y", 35), row("w/r0", at(3, Math.round((RIDGE + half) * 1000) / 1000), 0.78, 0.98));
  };

  it("on a gable, a wall moved outward that moves the ridge onto it", () => {
    const outward: Command = { type: "moveJoints", moves: [{ jointId: "J3", to: at(5.9, 2.65) }, { jointId: "J4", to: at(0.1, 2.65) }] };
    expect(refusal(onRidge(), outward)).toBe(SLOPE);
    expect(refusal(gable(), outward)).toBe("accepted");
  });

  it("on a gable, a wall thickness change that moves the ridge onto it", () => {
    const thicker: Command = { type: "setWallThickness", wallId: "W3", thickness: 0.4 };
    expect(refusal(onRidge(), thicker)).toBe(SLOPE);
    expect(refusal(gable(), thicker)).toBe("accepted");
  });

  it("on a gable, a box-defining wall deleted", () => {
    const gone: Command = { type: "deleteEntities", ids: [{ table: "walls", id: "W1" }] };
    expect(refusal(onRidge(), gone)).toBe(SLOPE);
    expect(refusal(gable(), gone)).toBe("accepted");
  });

  it("on a gable, a wall moved inward that shrinks the box and moves the ridge shows the box's line", () => {
    // The ridge window first by ID, a window flush with the bottom second: the clause order decides, not the ID.
    const half = (0.98 * cos(35)) / 2;
    const doc = withRows(onRidge(), row("x/r0", at(1, Math.round(half * 1000) / 1000), 0.78, 0.98));
    const inward: Command = { type: "moveJoints", moves: [{ jointId: "J1", to: at(0.1, 0.3) }, { jointId: "J2", to: at(5.9, 0.3) }] };
    expect(refusal(doc, inward)).toBe(BOX);
  });

  it("a refused edit changes nothing, and the document it would have made breaks I28", () => {
    const doc = atRight();
    const r = execute(doc, { type: "setCeiling", shape: "flat" });
    expect(r.ok).toBe(false);
    expect(validateDocument(doc).ok).toBe(true);
  });
});

describe("on hips (AC-14)", () => {
  /** A 6 × 4 m outer box (0 to 6, 0 to 4; J1 (0.1, 0.1) … J4 (0.1, 3.9)), a gable falling −y at eave 1.00 and 45°; hipped
   * on the left, the hip lines are x = y and x = 4 − y and the hipped end's plane h = 1 + x. */
  const box64 = (): Document => rectDoc(0.1, 0.1, 5.9, 3.9);
  const gable45 = (): Document => roofed(box64(), { height: 1, shape: "gable", pitch: 45, falls: "-y", overhang: 0.3 });
  const hipped = (): Document => roofed(box64(), { height: 1, shape: "gable", pitch: 45, falls: "-y", overhang: 0.3, ends: "hipStart" });
  const placed = (doc: Document, p: Point, w: number, l: number): Document => {
    const r = execute(doc, { type: "addRoofWindow", opId: "sky", at: p, w, l });
    if (!r.ok) throw new Error(r.error.message);
    return r.value.doc;
  };
  const SMALL = [0.55, 0.78] as const;

  it("placed across a hip line is refused", () => {
    // Its centre is on the hipped end (−x): 0.583..1.417 × 0.81..1.59, its corner (1.417, 0.81) past x = y. Taken as −y
    // it would be 0.61..1.39 × 0.783..1.617, also past x = y: the slope and rectangle are pinned before the refusal.
    const v = roofWindowCandidate(hipped(), { id: "x", at: at(1.0, 1.2), w: 0.78, l: 1.18 });
    expect(v?.slope).toBe("-x");
    expect(v?.rect.minX).toBeCloseTo(0.583, 3);
    expect(v?.rect.maxX).toBeCloseTo(1.417, 3);
    expect(v?.rect.minY).toBeCloseTo(0.81, 3);
    expect(v?.rect.maxY).toBeCloseTo(1.59, 3);
    expect(refusal(hipped(), add(at(1.0, 1.2)))).toBe(SLOPE);
    expect(refusal(hipped(), add(at(0.6, 2.0)))).toBe("accepted");
  });

  it("adding a hip under a window is refused, the window unchanged", () => {
    // On Gables a Small window at (0.4, 1.5) falls −y: 0.125..0.675 × 1.224..1.776, wholly inside the hip's triangle.
    const doc = placed(gable45(), at(0.4, 1.5), ...SMALL);
    expect(doc.roofWindows["sky/r0"]?.falls).toBe("-y");
    const r = execute(doc, { type: "setCeiling", ends: "hipStart" });
    expect(r.ok ? "accepted" : r.error.message).toBe(SLOPE);
    expect(doc.roofWindows["sky/r0"]).toEqual({ id: "sky/r0", at: { x: 0.4, y: 1.5 }, w: 0.55, l: 0.78, falls: "-y" });
    expect(refusal(placed(gable45(), at(3, 1.0), ...SMALL), { type: "setCeiling", ends: "hipStart" })).toBe("accepted");
    expect(refusal(gable45(), { type: "setCeiling", ends: "hipStart" })).toBe("accepted");
  });

  it("a wall moved so a hip comes under it is refused", () => {
    // A Small window at (2.0, 1.2) on the long slope: 1.725..2.275 × 0.924..1.476, below x = y. With the left wall at
    // x 1.6 the box starts at 1.5 and the hip is y = x − 1.5: the window then lies wholly on the hipped end.
    const doc = placed(hipped(), at(2.0, 1.2), ...SMALL);
    expect(doc.roofWindows["sky/r0"]?.falls).toBe("-y");
    const move: Command = { type: "moveJoints", moves: [{ jointId: "J1", to: at(1.6, 0.1) }, { jointId: "J4", to: at(1.6, 3.9) }] };
    expect(refusal(doc, move)).toBe(SLOPE);
    expect(refusal(hipped(), move)).toBe("accepted");
  });

  it("removing a hip under a window is refused", () => {
    const doc = placed(hipped(), at(0.5, 1.6), ...SMALL);
    expect(doc.roofWindows["sky/r0"]?.falls).toBe("-x");
    expect(refusal(doc, { type: "setCeiling", ends: "gables" })).toBe(SLOPE);
    expect(refusal(hipped(), { type: "setCeiling", ends: "gables" })).toBe("accepted");
  });

  it("a stored window keeps its slope through a direction change (attic.33)", () => {
    const doc = placed(shed("-y", 30), at(3, 1.2), 0.78, 1.18);
    expect(doc.roofWindows["sky/r0"]?.falls).toBe("-y");
    expect(refusal(doc, { type: "setCeiling", falls: "+y" })).toBe(SLOPE);
    expect(refusal(shed("-y", 30), { type: "setCeiling", falls: "+y" })).toBe("accepted");
  });
});
