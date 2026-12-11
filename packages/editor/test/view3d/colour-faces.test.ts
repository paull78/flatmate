import { describe, expect, it } from "vitest";
import { OBJECT_KINDS, execute, kindConfigs, materialOf, unwrap, type Document } from "@fm/domain";
import { PIECE_SWATCHES, materialSlots, pieceShades } from "../../src/colours";
import { floorView } from "../../src/view/plan-view";
import { CANVAS_STYLE, PRESENTATION_STYLE, planPicture } from "../../src/view/picture";
import { appearanceOf } from "../../src/view3d/parts";
import { partSolids } from "../../src/view3d/parts/solids";
import { STYLE_3D, type Shades } from "../../src/view3d/style";
import type { PieceItem } from "../../src/view3d/types";
import { labelledDoc } from "../builders";
import { pieceOf } from "./parts-fixtures";

// A piece's colour in 3D (spec: colours, AC-01, AC-03, AC-08, AC-10; colours.13, .16): its own parts in its material's
// slot take the colour's shades; other slots, a set's chairs and the plan keep theirs.

const NAVY = PIECE_SWATCHES.fabric.find((s) => s.name === "Navy")?.colour ?? "";
const WALNUT = PIECE_SWATCHES.wood.find((s) => s.name === "Walnut")?.colour ?? "";
const shadeSet = (s: Shades): Set<string> => new Set([s.top, s.lit, s.shaded]);
const coloursOf = (item: PieceItem): string[] => partSolids("o", item, STYLE_3D).flatMap((s) => s.faces.map((f) => f.color));
const sofa = (colour?: string, selected = false): PieceItem => ({ ...pieceOf("sofa", "standard", 2.1, 0.9, 0.9, 0, undefined, 0.3, selected), ...(colour === undefined ? {} : { colour }) });

describe("a coloured piece in 3D (AC-01, AC-08)", () => {
  it("a navy sofa draws its fabric faces in navy's shades and its legs in dark", () => {
    const colours = coloursOf(sofa(NAVY));
    const navy = shadeSet(pieceShades(NAVY));
    const fabric = shadeSet(STYLE_3D.slots.fabric);
    expect(colours.some((c) => navy.has(c))).toBe(true);
    expect(colours.some((c) => fabric.has(c))).toBe(false);
    expect(colours.some((c) => shadeSet(STYLE_3D.slots.dark).has(c))).toBe(true); // the legs
    expect(colours.every((c) => navy.has(c) || shadeSet(STYLE_3D.slots.dark).has(c))).toBe(true);
  });

  it("a coloured piece cleared draws exactly as before", () => {
    const plain = partSolids("o", sofa(), STYLE_3D);
    const navy = partSolids("o", sofa(NAVY), STYLE_3D);
    expect(navy.map((s) => s.faces.map((f) => f.points))).toEqual(plain.map((s) => s.faces.map((f) => f.points)));
    expect(coloursOf(sofa())).not.toEqual(coloursOf(sofa(NAVY)));
  });

  it("a selected coloured piece draws all in the selection blue", () => {
    const selection = shadeSet(STYLE_3D.selected);
    expect(coloursOf(sofa(NAVY, true)).every((c) => selection.has(c))).toBe(true);
  });

  it("a Walnut dining table with four chairs draws its top walnut and its chairs as an uncoloured table's chairs", () => {
    const set = (colour?: string): PieceItem => ({ ...pieceOf("seatedDining", "standard", 1.2, 2, 0.9), ...(colour === undefined ? {} : { colour }) });
    const plain = partSolids("o", set(), STYLE_3D);
    const walnut = partSolids("o", set(WALNUT), STYLE_3D);
    const fixed = appearanceOf("seatedDining")("standard", 1.2, 2, 0.9).map((p) => p.fixed === true);
    expect(fixed.filter(Boolean).length).toBeGreaterThan(0); // the chairs
    const shades = shadeSet(pieceShades(WALNUT));
    walnut.forEach((s, i) => {
      const colours = s.faces.map((f) => f.color);
      if (fixed[i]) expect(colours, `chair part ${i}`).toEqual(plain[i]?.faces.map((f) => f.color));
      else expect(colours.every((c) => shades.has(c)), `table part ${i}`).toBe(true);
    });
  });
});

describe("every material is drawn (AC-10)", () => {
  it("every kind with a material draws at least one of its own parts in that material's slot", () => {
    for (const k of OBJECT_KINDS.filter((k) => !k.retired)) {
      const material = materialOf(k.id);
      if (material === null) continue;
      const c = kindConfigs(k.id)[0];
      if (!c) throw new Error(`${k.id} has no configuration`);
      const slots = materialSlots(material);
      const own = appearanceOf(k.id)(c.id, c.w, c.d, c.h).filter((p) => p.fixed !== true);
      expect(own.some((p) => slots.includes(p.slot)), `${k.id} (${material})`).toBe(true);
    }
  });
});

describe("the plan stays white (AC-03)", () => {
  it("the plan's primitives are equal with and without a colour", () => {
    const doc = labelledDoc();
    const state = Object.keys(doc.states)[0] ?? "";
    const placed = unwrap(execute(doc, { type: "placeObject", opId: "n", state, object: { kind: "sofa" }, at: { x: 1.5, y: 3.4 }, deck: null })).doc;
    const navy: Document = unwrap(execute(placed, { type: "setObjectColour", objectIds: ["n/o0"], colour: NAVY })).doc;
    for (const style of [CANVAS_STYLE, PRESENTATION_STYLE]) {
      expect(planPicture(navy, floorView(navy, state), style, 20, true)).toEqual(planPicture(placed, floorView(placed, state), style, 20, true));
    }
  });
});
