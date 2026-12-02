import { describe, expect, it } from "vitest";
import { objectLook } from "../src/view/furniture";
import { PALETTE_KINDS } from "../src/view/palette";
import { searchPalette } from "../src/view/palette-search";
import { appearanceOf } from "../src/view3d/parts";

// The Fireplace's plan symbol, card place, quick add and 3D parts (chimney.04, .05; AC-01, AC-02, AC-04).

const D = (w: number, d: number) => objectLook("fireplace", "standard", w, d, { line: "L", frontPx: 3, detail: "D" }).filter((p) => p.color === "D");
const parts = appearanceOf("fireplace");

describe("the Fireplace in the editor", () => {
  it("sits in Basic right after the wood stove", () => {
    const basic = [...new Set(PALETTE_KINDS.find((g) => g.group === "Basic")?.cards.map((c) => c.kind))];
    expect(basic.indexOf("fireplace")).toBe(basic.indexOf("woodStove") + 1);
  });

  it.each([["fireplace", "fireplace"], ["hearth", "fireplace"], ["mantel", "fireplace"], ["open fire", "fireplace"], ["log fire", "fireplace"]])(
    "quick add finds %s", (query, kind) => expect(searchPalette(query)[0]?.kind).toBe(kind));

  it("its symbol draws the hearth line across and the firebox opening", () => {
    const ps = D(1.5, 0.9);
    const hearth = ps.filter((p) => p.kind === "segment" && Math.abs(p.a.y - p.b.y) < 1e-9 && Math.abs(p.a.y - (-0.9 + 0.4)) < 1e-9);
    expect(hearth.length).toBeGreaterThanOrEqual(1);
    expect(ps.filter((p) => p.kind === "segment").length).toBeGreaterThanOrEqual(4); // the hearth line and the opening's three sides at least
  });

  it("its parts: a hearth, a breast, a firebox with a fire, a mantel; no stack without a stem", () => {
    const ps = parts("standard", 1.5, 0.9, 1.2);
    const slots = new Set(ps.flatMap((p) => [p.slot, ...(p.panels ?? []).map((q) => q.slot)])); // the fire is panels on the breast
    expect([...slots].sort()).toEqual(expect.arrayContaining(["dark", "plain", "wood", "flame"]));
    expect(Math.max(...ps.map((p) => (p.shape === "outline" || p.shape === "ring" ? p.z1 : p.at.z1)))).toBeCloseTo(1.2, 9);
  });

  it("with a stem, a 0.60 × 0.45 stack from its top to the stem, and a cap only when capped", () => {
    const stackOf = (cap: boolean) => parts("standard", 1.5, 0.9, 1.2, undefined, undefined, 3.55, cap).filter((p) => p.shape === "box" && p.at.z0 >= 1.2 - 1e-9);
    const plain = stackOf(false);
    expect(plain).toHaveLength(1);
    const s = plain[0];
    if (s?.shape !== "box") throw new Error("no stack");
    expect([s.at.x1 - s.at.x0, s.at.y1 - s.at.y0, s.at.z1]).toEqual([0.6, 0.45, 3.55].map((v) => expect.closeTo(v, 9)));
    expect(s.at.y1).toBeCloseTo(0.45, 9); // at the back of the breast
    expect(stackOf(true)).toHaveLength(2);
  });
});
