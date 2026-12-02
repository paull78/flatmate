import { describe, expect, it } from "vitest";
import { emptyDocument, execute, levels, rectangleRoom, type Command, type Document } from "../src";
import { smokeWayShape, smokeWaysAt } from "../src/queries/smoke";

// What passes through a loft (chimney.03, .10; AC-03): a stove's pipe or a fireplace's stack whose piece stands below a
// loft, its smoke way's centre under the loft's slab, shows at the loft's level as its outline; nothing at the floor's.
// A 4 × 3 m room (inner faces x 0.1 / 3.9, y 0.1 / 2.9); a Loft (top 2.15, underside 2.03) over x 1–3, y 0.5–2.5.

const build = (...cmds: Command[]): Document => {
  let doc = emptyDocument();
  for (const c of cmds) {
    const r = execute(doc, c);
    if (!r.ok) throw new Error(`${c.type}: ${r.error.message}`);
    doc = r.value.doc;
  }
  return doc;
};
const loft: Command = { type: "addDeck", opId: "loft", preset: "loft", at: { x: 2, y: 1.5 }, w: 2, d: 2, name: "Loft" };
const put = (kind: string, at: { x: number; y: number }, deck: string | null = null): Command =>
  ({ type: "placeObject", opId: "p", state: "s0", object: { kind }, at, deck });
const house = (...more: Command[]): Document => build(...rectangleRoom({ x: 0, y: 0 }, 4, 3, "c"), ...more);
const S = (doc: Document): string => Object.keys(doc.states).sort()[0] ?? "";
const atLevel = (doc: Document, i: number) => {
  const level = levels(doc)[i];
  if (!level) throw new Error(`no level ${i}`);
  return smokeWaysAt(doc, level, S(doc));
};
const bounds = (ring: readonly { x: number; y: number }[]) => {
  const xs = ring.map((p) => p.x);
  const ys = ring.map((p) => p.y);
  return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)].map((v) => Math.round(v * 1000) / 1000);
};

describe("smokeWayShape, in the piece's frame (y from the front, −d/2, to the back, d/2)", () => {
  it("a 0.75 stove's pipe: a 0.15 circle toward its back", () => {
    const pipe = smokeWayShape("woodStove", 0.75, 0.75);
    expect(pipe?.shape).toBe("circle");
    if (pipe?.shape !== "circle") return;
    expect(pipe.r).toBeCloseTo(0.075, 9);
    expect(pipe.y).toBeGreaterThan(0);
  });

  it("a 1.50 × 0.90 fireplace's stack: 0.60 × 0.45 at the back", () => {
    expect(smokeWayShape("fireplace", 1.5, 0.9)).toEqual({ shape: "rect", x0: -0.3, x1: 0.3, y0: 0, y1: 0.45 });
  });

  it("none for a kind without a smoke way", () => {
    expect(smokeWayShape("wardrobe", 1, 0.6)).toBeNull();
  });
});

describe("smokeWaysAt", () => {
  it("a stove under the loft: one circle at the loft's level, none at the floor's", () => {
    const doc = house(loft, put("woodStove", { x: 2, y: 1.9 }));
    expect(atLevel(doc, 0)).toEqual([]);
    const ways = atLevel(doc, 1);
    expect(ways).toHaveLength(1);
    const [x0, x1] = bounds(ways[0]?.ring ?? []);
    expect([x0, x1]).toEqual([1.925, 2.075]);
  });

  it("a fireplace under the loft: its stack's rectangle", () => {
    const doc = house(loft, put("fireplace", { x: 2, y: 2.4 })); // y 1.5–2.4; the stack y 1.95–2.4
    expect(bounds(atLevel(doc, 1)[0]?.ring ?? [])).toEqual([1.7, 2.3, 1.95, 2.4]);
  });

  it("a stove clear of the loft: none", () => {
    expect(atLevel(house(loft, put("woodStove", { x: 3.5, y: 1.9 })), 1)).toEqual([]);
  });

  it("a stove standing on the loft: none at the loft, it rises from there", () => {
    expect(atLevel(house({ type: "setCeiling", height: 3.2 }, loft, put("woodStove", { x: 2, y: 1.9 }, "loft/k0")), 1)).toEqual([]); // 2.15–2.80 under 3.20
  });
});
