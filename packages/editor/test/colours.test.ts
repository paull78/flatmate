import { describe, expect, it } from "vitest";
import { MATERIALS, type Command } from "@fm/domain";
import { COLOUR_TOO_CLOSE, PIECE_SWATCHES, colourCommand, colourIssue, pieceShades, swatchName } from "../src/colours";
import { STYLE_3D, type Shades } from "../src/view3d/style";

// The editor's colour rules (spec: colours; colours.06, .07, .10): the swatches per material, a name read back from a
// hex, a piece's 3D shades from its colour, and the selection-blue refusal.

const rgb = (hex: string): number[] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const distance = (a: string, b: string): number => Math.hypot(...rgb(a).map((v, i) => v - (rgb(b)[i] ?? 0)));
const shadesOf = (s: Shades): string[] => [s.top, s.lit, s.shaded];
const kinds: Readonly<Record<string, string>> = { s: "sofa", t: "coffeeTable", b: "washbasin" };
const kindOf = (id: string): string | null => kinds[id] ?? null;

describe("swatches (AC-06, AC-07)", () => {
  it("every swatch of every material is accepted, and its shades stay clear of the selection blue, the background and the deck by the slots' distance", () => {
    for (const material of MATERIALS) {
      expect(PIECE_SWATCHES[material].length).toBeGreaterThan(0);
      for (const { name, colour } of PIECE_SWATCHES[material]) {
        expect(colour, `${material} ${name}`).toMatch(/^#[0-9a-f]{6}$/);
        expect(colourIssue(colour), `${material} ${name}`).toBeNull();
        const top = pieceShades(colour).top;
        for (const other of [STYLE_3D.floor, STYLE_3D.deck.top, STYLE_3D.background]) expect(distance(top, other), `${material} ${name} vs ${other}`).toBeGreaterThan(14);
      }
    }
  });

  it("lists the spec's swatches by name", () => {
    expect(PIECE_SWATCHES.fabric.map((s) => s.name)).toEqual(["White", "Oat", "Light grey", "Charcoal", "Navy", "Sage", "Mustard", "Terracotta", "Blush"]);
    expect(PIECE_SWATCHES.wood.map((s) => s.name)).toEqual(["White", "Light oak", "Oak", "Walnut", "White-washed", "Black stained"]);
    expect(PIECE_SWATCHES.painted.map((s) => s.name)).toEqual(["White", "Cream", "Light grey", "Anthracite", "Sage", "Navy", "Black"]);
    expect(PIECE_SWATCHES.metal.map((s) => s.name)).toEqual(["White", "Steel", "Black", "Brass"]);
    for (const material of MATERIALS) expect(PIECE_SWATCHES[material][0], material).toEqual({ name: "White", colour: "#f8f7f3" }); // colours.22
  });

  it("the selection blue itself and a colour a few units from it are refused with \"Too close to the selection colour: pick another blue\"", () => {
    expect(COLOUR_TOO_CLOSE).toBe("Too close to the selection colour: pick another blue");
    for (const blue of shadesOf(STYLE_3D.selected)) expect(colourIssue(blue)).toBe(COLOUR_TOO_CLOSE);
    expect(colourIssue("#c5d9f2")).toBe(COLOUR_TOO_CLOSE); // a few units off the selection's top
    expect(colourIssue("#123456")).toBeNull();
  });

  it("swatchName reads \"Navy\" for fabric's navy hex, null for an off-list hex", () => {
    const navy = PIECE_SWATCHES.fabric.find((s) => s.name === "Navy")?.colour ?? "";
    expect(swatchName("fabric", navy)).toBe("Navy");
    expect(swatchName("fabric", "#123456")).toBeNull();
    expect(swatchName("wood", navy)).toBeNull();
  });
});

describe("colourCommand (AC-07)", () => {
  it("colourCommand takes \"Navy\" for a sofa, \"#123456\", and null; refuses \"Walnut\" for a sofa (not its material's swatch) naming the material's swatches", () => {
    const navy = PIECE_SWATCHES.fabric.find((s) => s.name === "Navy")?.colour ?? "";
    const command = (colour: string | null): Command => ({ type: "setObjectColour", objectIds: ["s"], colour });
    expect(colourCommand(kindOf, ["s"], "Navy")).toEqual({ ok: true, value: command(navy) });
    expect(colourCommand(kindOf, ["s"], "navy")).toEqual({ ok: true, value: command(navy) });
    expect(colourCommand(kindOf, ["s"], "#123456")).toEqual({ ok: true, value: command("#123456") });
    expect(colourCommand(kindOf, ["s"], "#ABCDEF")).toEqual({ ok: true, value: command("#abcdef") });
    expect(colourCommand(kindOf, ["s"], null)).toEqual({ ok: true, value: command(null) });
    expect(colourCommand(kindOf, ["s"], "Walnut")).toEqual({ ok: false, error: "\"Walnut\" is not a fabric swatch: White, Oat, Light grey, Charcoal, Navy, Sage, Mustard, Terracotta, Blush, or #rrggbb" });
    expect(colourCommand(kindOf, ["s"], STYLE_3D.selected.top)).toEqual({ ok: false, error: COLOUR_TOO_CLOSE });
    expect(colourCommand(kindOf, ["b"], "#123456")).toEqual({ ok: false, error: "A Washbasin takes no colour" });
    expect(colourCommand(kindOf, ["s", "t"], "Navy")).toEqual({ ok: false, error: "\"Navy\" is not a wood swatch: White, Light oak, Oak, Walnut, White-washed, Black stained, or #rrggbb" });
    expect(colourCommand(kindOf, ["s", "t"], "#123456")).toEqual({ ok: true, value: { type: "setObjectColour", objectIds: ["s", "t"], colour: "#123456" } });
    expect(colourCommand(kindOf, ["x"], "#123456")).toEqual({ ok: false, error: "Object not found" });
    expect(colourCommand(kindOf, [], "#123456")).toEqual({ ok: false, error: "No object given" });
  });
});

describe("pieceShades", () => {
  it("pieceShades keeps the slots' ratios: top lighter, shaded about 0.87 of lit", () => {
    for (const slot of ["fabric", "wood", "linen", "laminate", "metal"] as const) {
      const want = STYLE_3D.slots[slot];
      const got = pieceShades(want.top);
      for (const [g, w] of [[got.top, want.top], [got.lit, want.lit], [got.shaded, want.shaded]] as const) expect(distance(g, w), `${slot} ${g} vs ${w}`).toBeLessThanOrEqual(3);
    }
  });
});
