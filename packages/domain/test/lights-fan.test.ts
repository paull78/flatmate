import { describe, expect, it } from "vitest";
import { emptyDocument, execute, placementRange, rectangleRoom, type Command, type Document } from "../src";

// The Ceiling fan and the fan rule (lights.06, .15; lights step 05, AC-02, AC-04, AC-08): a fan's bottom is at least
// 2.10 m above the top of the surface it stands on, checked like any rule of the drawing, and the refusal names the
// fan presets that would fit there. A 6 × 4 m room of 0.20 m walls on centrelines, under a 2.50 m flat ceiling.

const run = (doc: Document, c: Command): Document => {
  const r = execute(doc, c);
  if (!r.ok) throw new Error(`${c.type}: ${r.error.message}`);
  return r.value.doc;
};
const refusal = (doc: Document, c: Command): string => {
  const r = execute(doc, c);
  return r.ok ? "accepted" : r.error.message;
};
const room = (...cmds: Command[]): Document => [...rectangleRoom({ x: 0, y: 0 }, 6, 4, "c"), ...cmds].reduce(run, emptyDocument());
const layout = (doc: Document): string => Object.keys(doc.states)[0] ?? "";
/** A fan whose footprint is centred on `centre` (a placement's `at` is its back edge's middle, 0.66 m behind it). */
const fan = (doc: Document, preset: string, centre = { x: 4.2, y: 2 }, deck: string | null = null): Command =>
  ({ type: "placeObject", opId: "f", state: layout(doc), object: { kind: "ceilingFan", preset }, at: { x: centre.x, y: centre.y + 0.66 }, rotation: 0, deck });
const ceiling = (height: number): Command => ({ type: "setCeiling", height });
/** A hollow loft, top 2.15 (slab 0.12, underside 2.03), 2.4 × 2.4 centred at (1.5, 2), or a platform with `preset`. */
const deck = (preset: "loft" | "platform" = "loft", at = { x: 1.5, y: 2 }): Command => ({ type: "addDeck", opId: "d", preset, at, w: 2.4, d: 2.4 });
const deckId = (doc: Document): string => Object.keys(doc.decks)[0] ?? "";
const fanRange = (doc: Document) => placementRange(doc, Object.keys(doc.placements)[0] ?? "");
const near = (r: { bottom: number; top: number } | null): [number, number] => [Math.round((r?.bottom ?? NaN) * 1000) / 1000, Math.round((r?.top ?? NaN) * 1000) / 1000];

describe("the Ceiling fan", () => {
  it("is round with no front line, hung; presets Standard, Small, Large and Low profile", () => {
    const doc = room();
    expect(near(fanRange(run(doc, fan(doc, "Standard"))))).toEqual([2.1, 2.5]);
    for (const [preset, w, bottom] of [["Small", 1.07, 2.1], ["Large", 1.52, 2.1], ["Low profile", 1.32, 2.25]] as const) {
      const placed = run(doc, fan(doc, preset));
      expect(Object.values(placed.objects)[0]?.w.standard, preset).toBe(w);
      expect(near(fanRange(placed))[0], preset).toBe(bottom);
    }
  });
});

describe("the fan rule (I27)", () => {
  it("refuses a Standard fan under a 2.40 m ceiling, naming the heights and the preset that fits", () => {
    const doc = room(ceiling(2.4));
    const why = refusal(doc, fan(doc, "Standard"));
    expect(why).toContain("2.10");
    expect(why).toContain("2.00");
    expect(why).toContain("Low profile");
    expect(why).not.toContain("Small");
  });

  it("places a Low profile fan under 2.40 m, at 2.15–2.40", () => {
    const doc = room(ceiling(2.4));
    expect(near(fanRange(run(doc, fan(doc, "Low profile"))))).toEqual([2.15, 2.4]);
  });

  it("refuses lowering the ceiling to 2.30 m over a Low profile fan", () => {
    const doc = room(ceiling(2.4));
    const placed = run(doc, fan(doc, "Low profile"));
    expect(refusal(placed, ceiling(2.3))).toContain("2.10");
  });

  it("refuses making a fan taller than the rule allows", () => {
    const doc = room(ceiling(2.4));
    const placed = run(doc, fan(doc, "Low profile"));
    const id = Object.keys(placed.objects)[0] ?? "";
    expect(refusal(placed, { type: "setObjectSize", objectId: id, w: 1.32, d: { standard: 1.32 }, h: { standard: 0.4 } })).toContain("2.10");
  });

  it("refuses moving a fan under a loft, where no fan preset fits", () => {
    const doc = room(deck());
    const placed = run(doc, fan(doc, "Low profile"));
    const id = Object.keys(placed.placements)[0] ?? "";
    const why = refusal(placed, { type: "movePlacement", placementId: id, at: { x: 1.5, y: 2.66 }, rotation: 0 });
    expect(why).toContain("2.10");
    expect(why).not.toContain("fits");
  });

  it("refuses adding a loft over a placed fan", () => {
    const doc = room();
    const placed = run(doc, fan(doc, "Low profile", { x: 1.5, y: 2 }));
    expect(refusal(placed, deck())).toContain("2.10");
  });

  it("measures from a loft's top: accepted at 4.30–4.70 under a 4.70 m ceiling, refused under 4.40 m", () => {
    const high = room(ceiling(4.7), deck());
    expect(near(fanRange(run(high, fan(high, "Standard", { x: 1.5, y: 2 }, deckId(high)))))).toEqual([4.3, 4.7]);
    const low = room(ceiling(4.4), deck());
    expect(refusal(low, fan(low, "Standard", { x: 1.5, y: 2 }, deckId(low)))).toContain("2.10");
  });

  it("measures from a platform's top: on a 0.45 m platform under 2.50 m, no fan fits", () => {
    const doc = room(deck("platform", { x: 4.2, y: 2 }));
    for (const preset of ["Standard", "Low profile"]) expect(refusal(doc, fan(doc, preset, { x: 4.2, y: 2 }, deckId(doc))), preset).toContain("2.10");
  });

  it("leaves lights alone: a Ceiling light 0.90 high (1.60–2.50) is placed", () => {
    const doc = room();
    const placed = run(doc, { type: "placeObject", opId: "c", state: layout(doc), object: { kind: "ceilingLight" }, at: { x: 3, y: 2 }, rotation: 0, deck: null });
    const id = Object.keys(placed.objects)[0] ?? "";
    expect(refusal(placed, { type: "setObjectSize", objectId: id, w: 0.35, d: { standard: 0.35 }, h: { standard: 0.9 } })).toBe("accepted");
  });
});
