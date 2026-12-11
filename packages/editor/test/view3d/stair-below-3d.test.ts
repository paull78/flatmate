import { describe, expect, it } from "vitest";
import type { Document } from "@fm/domain";
import { appearanceOf } from "../../src/view3d/parts";
import { view3dItems } from "../../src/view3d/items";
import { STYLE_3D } from "../../src/view3d/style";
import { clearRoomDoc, withCommands } from "../builders";

// A stair from below in 3D (spec: atticstair, AC-05, AC-01; atticstair.05): a flat near-black panel just above its
// floor over its whole box, lighter tread bands every 0.26 m from its back edge (the arrival end), and nothing else of
// it: no 1.00 m box, nothing below the floor. Its guards are the guard query's runs, in its own layout.

const parts = (w = 0.9, d = 2.6) => appearanceOf("stairFromBelow")("standard", w, d, 1, {});
const boxes = (w?: number, d?: number) => parts(w, d).flatMap((p) => (p.shape === "box" ? [{ slot: p.slot, ...p.at }] : []));
const lum = (hex: string): number => [1, 3, 5].reduce((s, i) => s + parseInt(hex.slice(i, i + 2), 16), 0) / 3;

describe("its parts (AC-05)", () => {
  it("a near-black panel over the whole box, just above the floor; nothing taller and nothing below the floor", () => {
    expect(parts().every((p) => p.shape === "box")).toBe(true);
    const panel = boxes().find((b) => b.slot === "well");
    expect(panel).toMatchObject({ x0: -0.45, x1: 0.45, y0: -1.3, y1: 1.3, z0: 0 });
    expect(panel?.z1).toBeLessThanOrEqual(0.01);
    expect(Math.max(...boxes().map((b) => b.z1))).toBeLessThanOrEqual(0.01);
    expect(Math.min(...boxes().map((b) => b.z0))).toBeGreaterThanOrEqual(0);
    expect(lum(STYLE_3D.slots.well.top)).toBeLessThan(40);
  });

  it("lighter tread bands every 0.26 m from the back edge, over the panel", () => {
    const bands = boxes().filter((b) => b.slot !== "well");
    expect(bands.length).toBe(9); // 2.60 / 0.26 = 10 treads; the tenth is the front edge
    expect(bands.every((b) => lum(STYLE_3D.slots[b.slot].top) > lum(STYLE_3D.slots.well.top) + 20)).toBe(true);
    const backs = bands.map((b) => Math.round((1.3 - b.y1) * 100) / 100).sort((p, q) => p - q);
    expect(backs).toEqual([0.26, 0.52, 0.78, 1.04, 1.3, 1.56, 1.82, 2.08, 2.34]);
    const panelTop = boxes().find((b) => b.slot === "well")?.z1 ?? 0;
    expect(bands.every((b) => b.z0 >= panelTop - 1e-9)).toBe(true);
  });
});

function withStair(more: Record<string, unknown> = {}): Document {
  return withCommands(clearRoomDoc(6, 4, "r"), { type: "addState", opId: "n", name: "Night" },
    { type: "placeObject", opId: "sb", state: "s0", object: { kind: "stairFromBelow", ...more }, at: { x: 2, y: 3.5 }, deck: null, linked: false });
}
const guards = (doc: Document, state: string) => view3dItems(doc, state).filter((i) => i.item === "guard");

describe("its guards in 3D (AC-01)", () => {
  it("three guard items in its layout, two with its left off, none in a layout it isn't in", () => {
    expect(guards(withStair(), "s0")).toHaveLength(3);
    expect(guards(withStair({ belowGuard: { kind: "railing", left: false, right: true, end: true } }), "s0")).toHaveLength(2);
    expect(guards(withStair(), "n/s0")).toHaveLength(0);
  });
});
