import { describe, expect, it } from "vitest";
import { execute, roofWindowView, unwrap, type Command, type Document, type RoofWindowView } from "@fm/domain";
import { roofLines, roofWindowSymbol } from "../src/view/roof-layer";
import { CANVAS_STYLE, PRESENTATION_STYLE as PAPER_STYLE } from "../src/view/plan-style";
import { pictureLayers, planPicture } from "../src/view/picture";
import { floorView } from "../src/view/plan-view";
import type { Primitive } from "../src/view/scene-types";
import { roomDoc } from "./builders";
import { FakeShell } from "./fake-shell";
import { segments, shellLayer } from "./scene-readers";

// A balcony roof window on the plan (balconywin AC-10): the roof window's symbol plus one thin solid line across its
// width where the two sashes meet, 0.45 × l × cos(pitch) from its low edge on the plan, between the frame's inner sides;
// on screen, on paper, and in the Opening tool's ghost. A plain window's symbol is unchanged. roomDoc's outer box is
// −0.1…6.1 × −0.1…4.1.

type Segment = Extract<Primitive, { kind: "segment" }>;
const run = (doc: Document, ...cmds: Command[]): Document => cmds.reduce((d, c) => unwrap(execute(d, c)).doc, doc);
const near = (a: number, b: number): boolean => Math.abs(a - b) < 1e-9;
const roof = (pitch: number, more: Partial<Extract<Command, { type: "setCeiling" }>> = {}): Command => ({ type: "setCeiling", shape: "shed", pitch, falls: "-y", height: 2.5, ...more });
const balcony = (x: number, y: number, w: number, l: number): Command => ({ type: "addRoofWindow", opId: "sky", at: { x, y }, w, l, windowType: "balcony" });
const viewOf = (doc: Document): RoofWindowView => {
  const v = roofWindowView(doc, "sky/r0");
  if (!v) throw new Error("no view");
  return v;
};
/** The solid segments whose two ends share one coordinate, inside the frame's inner rectangle: across-lines. */
const across = (ss: readonly Segment[], v: RoofWindowView): Segment[] => {
  const f = 0.06;
  const r = { minX: v.rect.minX + f, minY: v.rect.minY + f, maxX: v.rect.maxX - f, maxY: v.rect.maxY - f };
  const inside = (p: { x: number; y: number }) => p.x > r.minX - 1e-9 && p.x < r.maxX + 1e-9 && p.y > r.minY - 1e-9 && p.y < r.maxY + 1e-9;
  const onInner = (s: Segment) => (near(s.a.x, s.b.x) && (near(s.a.x, r.minX) || near(s.a.x, r.maxX))) || (near(s.a.y, s.b.y) && (near(s.a.y, r.minY) || near(s.a.y, r.maxY)));
  return ss.filter((s) => s.dash === undefined && inside(s.a) && inside(s.b) && !onInner(s));
};

describe("a balcony window's sash line on the plan", () => {
  it.each([30, 45])("at %i°: one line across the width, 0.45 × l × cos(pitch) up from the low edge", (pitch) => {
    const doc = run(roomDoc(), roof(pitch), balcony(2, 2, 0.94, 2.52));
    const v = viewOf(doc);
    for (const style of [CANVAS_STYLE, PAPER_STYLE]) {
      const lines = across(segments(roofLines(doc, style)), v);
      expect(lines).toHaveLength(1);
      const [line] = lines;
      if (!line) throw new Error("no line");
      expect(line.a.y).toBeCloseTo(v.rect.minY + 0.45 * 2.52 * Math.cos((pitch * Math.PI) / 180), 9); // falls −y: the low edge is minY
      expect(line.b.y).toBeCloseTo(line.a.y, 9);
      expect([Math.min(line.a.x, line.b.x), Math.max(line.a.x, line.b.x)].map((x) => Math.round(x * 1e6) / 1e6)).toEqual([round(2 - 0.47 + 0.06), round(2 + 0.47 - 0.06)]);
      expect(line.width).toEqual({ px: style.roof.paneLine });
    }
  });

  it("on a hipped end falling −x: the line runs along y, 0.45 of the plan length from the low side", () => {
    const doc = run(roomDoc(), roof(35, { shape: "gable", height: 2.3, ends: "hips", overhang: 0 }), balcony(0.4, 2, 0.94, 1.2));
    const v = viewOf(doc);
    expect(v.slope).toBe("-x");
    const [line, ...rest] = across(segments(roofLines(doc, CANVAS_STYLE)), v);
    expect(rest).toEqual([]);
    expect(line?.a.x).toBeCloseTo(v.rect.minX + 0.45 * 1.2 * Math.cos((35 * Math.PI) / 180), 9);
    expect(line?.b.x).toBeCloseTo(line?.a.x ?? NaN, 9);
  });

  it("drawn through the plan picture, on paper", () => {
    const doc = run(roomDoc(), roof(30), balcony(2, 2, 0.94, 2.52));
    expect(across(segments(pictureLayers(planPicture(doc, floorView(doc, "s0"), PAPER_STYLE, 40, false))), viewOf(doc))).toHaveLength(1);
  });

  it("a plain window's symbol is unchanged: 8 segments, no line across", () => {
    const doc = run(roomDoc(), roof(30), { type: "addRoofWindow", opId: "sky", at: { x: 2, y: 2 }, w: 0.94, l: 2.52 });
    const v = viewOf(doc);
    const symbol = roofWindowSymbol(v, CANVAS_STYLE.roof.ink, CANVAS_STYLE);
    expect(symbol).toHaveLength(8);
    expect(across(segments(symbol), v)).toEqual([]);
  });

  it("the ghost draws the same line as the placed window", () => {
    const shell = FakeShell.withDocument(run(roomDoc(), roof(30)));
    shell.ui({ type: "pickOpeningKind", kind: "balconyRoofWindow" });
    shell.moveTo({ x: 2, y: 2 });
    const t = shell.state.tool;
    const ghost = t.name === "opening" ? t.state.roofWindow?.view : null;
    if (!ghost) throw new Error("no ghost");
    const inGhost = across(segments(shellLayer(shell, "overlays")), ghost);
    shell.click({ x: 2, y: 2 });
    const placed = across(segments(roofLines(shell.doc(), CANVAS_STYLE)), ghost);
    expect(inGhost).toHaveLength(1);
    expect(inGhost.map((s) => [s.a, s.b])).toEqual(placed.map((s) => [s.a, s.b]));
  });
});

const round = (v: number): number => Math.round(v * 1e6) / 1e6;
