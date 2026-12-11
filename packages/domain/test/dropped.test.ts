import { describe, expect, it } from "vitest";
import { execute, type Command, type Document } from "../src";
import { MESSAGES } from "../src/errors";
import { droppedElevation } from "../src/queries/dropped";
import { accepted, rectDoc, withDeck } from "./helpers";

// A piece that fits lower (fitlower.02, AC-04, AC-05): a hung piece keeps its height and takes the highest elevation
// that fits at its place, from the room over it. A 6 × 5 room (inner faces x 0.1–5.9, y 0.1–4.9); a wall light is
// 0.12 × 0.12, 0.22 tall at 1.70; at (3, 4.9) its back is on the north wall.

const ROOM = (ceiling = 2.5): Document => accepted(rectDoc(0, 0, 6, 5), { type: "setCeiling", height: ceiling }).doc;
const LIGHT = { kind: "wallLight", state: "s0", at: { x: 3, y: 4.9 }, rotation: 0, config: "standard", w: 0.12, d: 0.12, h: 0.22, z: 1.7, surface: null };

describe("droppedElevation", () => {
  it("under a 1.75 ceiling a wall light drops to 1.53, keeping 0.22", () => {
    expect(droppedElevation(ROOM(1.75), LIGHT)).toEqual({ z: 1.53, under: null });
  });

  it("where its default fits, nothing", () => {
    expect(droppedElevation(ROOM(), LIGHT)).toBeNull();
  });

  it("under a deck's underside it names the deck", () => {
    const doc = withDeck(ROOM(), { id: "low", name: "Low", at: [3, 4], w: 2, d: 1.8, top: 1.8, solid: false }); // underside 1.68
    expect(droppedElevation(doc, LIGHT)).toEqual({ z: 1.46, under: "low" });
  });

  it("to the millimetre", () => {
    const doc = withDeck(ROOM(), { id: "low", name: "Low", at: [3, 4], w: 2, d: 1.8, top: 1.8005, solid: false }); // underside 1.6805
    expect(droppedElevation(doc, LIGHT)).toEqual({ z: 1.46, under: "low" });
  });

  it("never for a piece at 0, one hung from the ceiling, or a kind that can't be lowered", () => {
    expect(droppedElevation(ROOM(1.75), { ...LIGHT, z: 0 })).toBeNull();
    expect(droppedElevation(ROOM(1.75), { ...LIGHT, z: "ceiling" })).toBeNull();
    expect(droppedElevation(ROOM(1.75), { ...LIGHT, kind: "murphyBed" })).toBeNull();
  });

  it("not below 0: a 0.22 piece under a 0.18 underside stays out", () => {
    const doc = withDeck(ROOM(), { id: "low", name: "Low", at: [3, 4], w: 2, d: 1.8, top: 0.3, solid: false });
    expect(droppedElevation(doc, LIGHT)).toBeNull();
  });

  it("another piece under it still refuses: nothing", () => {
    const doc = accepted(ROOM(1.75), { type: "placeObject", deck: null, opId: "case", state: "s0", object: { kind: "shelf", size: { w: 0.8, d: 0.3, h: 1.6 } }, at: { x: 3, y: 4.9 } }).doc;
    expect(droppedElevation(doc, LIGHT)).toBeNull();
  });
});

describe("placeObject with an elevation (fitlower AC-05)", () => {
  const at = (object: { kind: string; preset?: string; size?: { w: number; d: number; h?: number; z?: number } }): Command =>
    ({ type: "placeObject", deck: null, opId: "e", state: "s0", object, at: { x: 3, y: 4.9 } });
  const refusal = (doc: Document, cmd: Command): string => {
    const r = execute(doc, cmd);
    return r.ok ? "accepted" : r.error.message;
  };

  it("stores it, rounded to the mm, keeping the height", () => {
    const placed = accepted(ROOM(1.75), at({ kind: "wallLight", size: { w: 0.12, d: 0.12, z: 1.5304 } })).doc.objects["e/o0"];
    expect(placed).toMatchObject({ h: { standard: 0.22 }, z: { standard: 1.53 } });
  });

  it("refused on a kind that can't be lowered, below 0, or past the bounds", () => {
    expect(refusal(ROOM(), at({ kind: "murphyBed", size: { w: 1.6, d: 0.4, z: 0.1 } }))).toBe(MESSAGES.fixedElevation);
    expect(refusal(ROOM(), at({ kind: "domePendant", size: { w: 0.4, d: 0.4, z: 1.5 } }))).toBe(MESSAGES.fixedElevation);
    expect(refusal(ROOM(), at({ kind: "wallLight", size: { w: 0.12, d: 0.12, z: -0.1 } }))).toBe(MESSAGES.elevation);
  });

  it("the fit still holds: too high is refused as today", () => {
    expect(refusal(ROOM(1.75), at({ kind: "wallLight", size: { w: 0.12, d: 0.12, z: 1.6 } }))).not.toBe("accepted");
  });
});
