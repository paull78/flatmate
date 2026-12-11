import { describe, expect, it } from "vitest";
import { placementRange, type Command } from "@fm/domain";
import { objectsLayer } from "../src/view/objects-layer";
import { PALETTE_KINDS } from "../src/view/palette";
import { CANVAS_STYLE } from "../src/view/plan-style";
import { floorView } from "../src/view/plan-view";
import type { Primitive } from "../src/view/scene-types";
import { roomDoc, withCommands } from "./builders";
import { FakeShell } from "./fake-shell";
import { segments, fullArcs } from "./scene-readers";
import { close } from "./numbers";
import { detailOf } from "./object-look-helpers";

// The range, cooker hood and tall pantry (spec pieces): their symbols as the mock-up draws them (pieces.07),
// the hood dashed above the cut, their palette places, and sizes free in Properties. Footprint space: x from −w/2 to
// w/2, y from −d (the front) to 0 (the back).

type Segment = Extract<Primitive, { kind: "segment" }>;
const across = (s: Segment, y: number, x0: number, x1: number) => close(s.a.y, y) && close(s.b.y, y) && close(Math.min(s.a.x, s.b.x), x0) && close(Math.max(s.a.x, s.b.x), x1);
const place = (opId: string, kind: string, x: number, y: number, rotation = 0, preset?: string): Command => ({ type: "placeObject", deck: null, opId, state: "s0", object: preset === undefined ? { kind } : { kind, preset }, at: { x, y }, rotation });

describe("the range, cooker hood and tall pantry on the plan (AC-03, AC-04)", () => {
  it("the range draws its plate, four rings and the oven door's line", () => {
    const ps = detailOf("range", 0.6, 0.6);
    expect(fullArcs(ps)).toHaveLength(4);
    expect(segments(ps).some((s) => across(s, -0.88 * 0.6, -0.3, 0.3))).toBe(true);
  });

  it("the tall pantry draws three shelves, its door band and a joint per 0.50 m: one at 0.80 wide, none at 0.60", () => {
    const ps = segments(detailOf("tallPantry", 0.8, 0.6));
    const shelves = ps.filter((s) => close(s.a.y, s.b.y) && [0.25, 0.45, 0.65].some((f) => close(s.a.y, -f * 0.6)));
    expect(shelves).toHaveLength(3);
    expect(ps.some((s) => across(s, -0.9 * 0.6, -0.4, 0.4))).toBe(true);
    const joints = (w: number) => segments(detailOf("tallPantry", w, 0.6)).filter((s) => close(s.a.x, s.b.x) && !close(s.a.y, s.b.y));
    expect(joints(0.8)).toHaveLength(1);
    expect(joints(0.6)).toHaveLength(0);
  });

  it("the cooker hood's card shows its canopy and the chimney's square at the back", () => {
    const ps = segments(detailOf("cookerHood", 0.6, 0.5));
    const chimney = ps.filter((s) => Math.max(Math.abs(s.a.x), Math.abs(s.b.x)) <= 0.15 + 1e-6 && Math.min(s.a.y, s.b.y) >= -0.3 - 1e-6);
    expect(chimney.length).toBeGreaterThanOrEqual(4);
  });

  it("a cooker hood draws dashed above the cut, with no polygon and no symbol, at its default and as the slim one", () => {
    for (const preset of [undefined, "Slim"]) {
      const doc = withCommands(roomDoc(), place("h", "cookerHood", 3, 0.1, 180, preset)); // x 2.7–3.3, y 0.1–0.6
      const ps = objectsLayer(doc, floorView(doc, "s0"), CANVAS_STYLE, "", 80).filter((p) => {
        const pts = p.kind === "polygon" ? p.points : p.kind === "segment" ? [p.a, p.b] : [];
        return pts.length > 0 && pts.every((q) => q.x >= 2.7 - 1e-6 && q.x <= 3.3 + 1e-6 && q.y >= 0.1 - 1e-6 && q.y <= 0.6 + 1e-6);
      });
      expect(ps.length, String(preset)).toBe(4);
      expect(ps.every((p) => p.kind === "segment" && p.dash !== undefined), String(preset)).toBe(true);
    }
  });
});

describe("the palette (AC-02)", () => {
  it("Kitchen gains the range after the hob, the tall pantry after the oven column and the hood after the wall cabinet", () => {
    const kitchen = PALETTE_KINDS.find((g) => g.group === "Kitchen")?.cards.map((c) => c.kind);
    expect([...new Set(kitchen)]).toEqual(["hobUnit", "range", "sinkUnit", "counter", "fridge", "dishwasher", "ovenColumn", "tallPantry", "wallCabinet", "cookerHood", "cornerCounter"]);
  });
});

describe("sizes stay free (AC-07, pieces.06)", () => {
  it("a tall pantry takes 0.45 deep and 2.30 high in Properties, in one step each", () => {
    const shell = FakeShell.withDocument(withCommands(roomDoc(), place("p", "tallPantry", 3, 3.9)));
    shell.click({ x: 3, y: 3.6 });
    shell.ui({ type: "setField", fieldId: "depth", value: "0.45" });
    shell.ui({ type: "setField", fieldId: "height.standard", value: "2.30" });
    expect(shell.view().toast).toBeNull();
    const object = Object.values(shell.doc().objects)[0];
    expect([object?.d.standard, object?.h?.standard]).toEqual([0.45, 2.3]);
  });

  it("the Tall preset places a 2.40 m pantry", () => {
    const doc = withCommands(roomDoc(), place("p", "tallPantry", 3, 3.9, 0, "Tall"));
    expect(placementRange(doc, Object.keys(doc.placements)[0] ?? "")).toMatchObject({ bottom: 0, top: 2.4 });
  });
});
