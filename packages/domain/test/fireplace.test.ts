import { describe, expect, it } from "vitest";
import { emptyDocument, execute, kindOf, placementRange, rectangleRoom, type Command, type Document } from "../src";

// The Fireplace (chimney.04, .09; AC-01): a piece whose footprint is its masonry breast and the hearth in front, fitted
// like any piece, so nothing stands on its hearth; its smoke way is a masonry "stack". A 4 × 3 m room of 0.20 m walls on
// centrelines (inner faces x 0.1 / 3.9, y 0.1 / 2.9); at rotation 0 a piece's back edge is at `at.y`, its front at `at.y − d`.

const build = (...cmds: Command[]): Document => {
  let doc = emptyDocument();
  for (const c of cmds) {
    const r = execute(doc, c);
    if (!r.ok) throw new Error(`${c.type}: ${r.error.message}`);
    doc = r.value.doc;
  }
  return doc;
};
const room = (): Document => build(...rectangleRoom({ x: 0, y: 0 }, 4, 3, "c"));
const S = (doc: Document): string => Object.keys(doc.states).sort()[0] ?? "";
/** A Fireplace against the north wall's inner face (y 2.9), centred at x 2: footprint x 1.25–2.75, y 2.0–2.9, its hearth y 2.0–2.4. */
const fireplace = (doc: Document, preset?: string): Command =>
  ({ type: "placeObject", opId: "f", state: S(doc), object: { kind: "fireplace", ...(preset ? { preset } : {}) }, at: { x: 2, y: 2.9 }, deck: null });

describe("the Fireplace", () => {
  it("defaults to 1.50 × 0.90, h 1.20, on the floor, with a front", () => {
    const doc = build(...rectangleRoom({ x: 0, y: 0 }, 4, 3, "c"));
    const placed = build(...rectangleRoom({ x: 0, y: 0 }, 4, 3, "c"), fireplace(doc));
    const o = Object.values(placed.objects)[0];
    expect([o?.w.standard, o?.d.standard, o?.h.standard, o?.z.standard]).toEqual([1.5, 0.9, 1.2, 0]);
    expect(placementRange(placed, Object.keys(placed.placements)[0] ?? "")).toEqual({ bottom: 0, top: 1.2 });
    expect(kindOf("fireplace")?.front).toBe(true);
  });

  it("has three presets: Fireplace, Small and Wide", () => {
    const presets = (kindOf("fireplace")?.presets ?? []).map((p) => [p.id, p.w, p.d.standard, p.h?.standard]);
    expect(presets).toEqual([["Fireplace", 1.5, 0.9, 1.2], ["Small", 1.2, 0.8, 1.1], ["Wide", 1.8, 0.9, 1.3]]);
  });

  it("refuses a chair on its hearth, naming the Fireplace", () => {
    const doc = room();
    const lit = build(...rectangleRoom({ x: 0, y: 0 }, 4, 3, "c"), fireplace(doc));
    const chair = execute(lit, { type: "placeObject", opId: "c", state: S(lit), object: { kind: "chair" }, at: { x: 2, y: 2.4 }, deck: null });
    expect(chair.ok ? "accepted" : chair.error.message).toMatch(/Fireplace/);
  });

  it("its smoke way is a stack, in the IfcSpaceHeater class", () => {
    expect(kindOf("fireplace")?.flue).toBe("stack");
    expect(kindOf("fireplace")?.semanticClass).toBe("IfcSpaceHeater USERDEFINED");
  });
});
