import { describe, expect, it } from "vitest";
import { CEILING_ID, execute, levelOf, roofWindowView, unwrap, type Command, type Document } from "@fm/domain";
import { cardPicture } from "../src/view/cards";
import { lookPicture } from "../src/view/look";
import { pictureLayers, planPicture } from "../src/view/picture";
import { CANVAS_STYLE, LOOK_STYLE, PRESENTATION_STYLE as PAPER_STYLE, type PlanStyle } from "../src/view/plan-style";
import { floorView, viewAt } from "../src/view/plan-view";
import { roofLines } from "../src/view/roof-layer";
import type { Primitive } from "../src/view/scene-types";
import { roomDoc } from "./builders";

// A roof window on the plan (roofwin.13, AC-05): its rectangle on the plan in the roof's long dash, a thin solid
// rectangle 0.06 m inside it, in the roof's layer: at every level, on paper, in PNG, SVG and look; not on cards.
// roomDoc's outer box is −0.1…6.1 × −0.1…4.1.

type Segment = Extract<Primitive, { kind: "segment" }>;
const segments = (ps: readonly Primitive[]): Segment[] => ps.flatMap((p) => (p.kind === "segment" ? [p] : []));
const run = (doc: Document, cmd: Command): Document => unwrap(execute(doc, cmd)).doc;
const shed = (): Document => run(roomDoc(), { type: "setCeiling", shape: "shed", pitch: 30, falls: "-y", height: 2.5 });
const withWindow = (): Document => run(shed(), { type: "addRoofWindow", opId: "sky", at: { x: 2, y: 2 }, w: 0.78, l: 1.18 });
const round = (v: number): number => Math.round(v * 1e6) / 1e6;
/** The segments lying on a rectangle's sides, as [minX, minY, maxX, maxY] of their points. */
const onRect = (ss: readonly Segment[], r: { minX: number; minY: number; maxX: number; maxY: number }): Segment[] =>
  ss.filter((s) => [s.a, s.b].every((p) => (Math.abs(p.x - r.minX) < 1e-9 || Math.abs(p.x - r.maxX) < 1e-9 || Math.abs(p.y - r.minY) < 1e-9 || Math.abs(p.y - r.maxY) < 1e-9)
    && p.x >= r.minX - 1e-9 && p.x <= r.maxX + 1e-9 && p.y >= r.minY - 1e-9 && p.y <= r.maxY + 1e-9));
const inset = (r: { minX: number; minY: number; maxX: number; maxY: number }, d: number) => ({ minX: r.minX + d, minY: r.minY + d, maxX: r.maxX - d, maxY: r.maxY - d });

describe("a roof window on the plan", () => {
  const doc = withWindow();
  const view = roofWindowView(doc, "sky/r0");
  if (!view) throw new Error("no view");

  it.each<[string, PlanStyle]>([["screen", CANVAS_STYLE], ["paper", PAPER_STYLE], ["look", LOOK_STYLE]])(
    "%s: a dashed rectangle w × l·cos(pitch) and a solid one 0.06 m inside it",
    (_, style) => {
      const ss = segments(roofLines(doc, style));
      const outer = onRect(ss, view.rect).filter((s) => s.dash !== undefined);
      expect(outer).toHaveLength(4);
      for (const s of outer) expect(s.dash).toEqual(style.roof.dash);
      const xs = outer.flatMap((s) => [s.a.x, s.b.x]).map(round);
      const ys = outer.flatMap((s) => [s.a.y, s.b.y]).map(round);
      expect([Math.min(...xs), Math.max(...xs)]).toEqual([round(2 - 0.39), round(2 + 0.39)]);
      expect(round(Math.max(...ys) - Math.min(...ys))).toEqual(round(1.18 * Math.cos(Math.PI / 6)));
      const inner = onRect(ss, inset(view.rect, 0.06)).filter((s) => s.dash === undefined);
      expect(inner).toHaveLength(4);
      for (const s of inner) expect(s.width).toEqual({ px: style.roof.paneLine });
    },
  );

  it("drawn at the floor's level and at a loft's", () => {
    const lofted = run(doc, { type: "addDeck", opId: "loft", preset: "loft", at: { x: 4.5, y: 2 }, w: 2, d: 1.75 });
    const at = (layers: readonly Primitive[]) => onRect(segments(layers), view.rect).filter((s) => s.dash !== undefined).length;
    expect(at(pictureLayers(planPicture(lofted, floorView(lofted, "s0"), CANVAS_STYLE, 40, true)))).toBe(4);
    expect(at(pictureLayers(planPicture(lofted, viewAt("s0", levelOf(lofted, "loft/k0")), CANVAS_STYLE, 40, true)))).toBe(4);
  });

  it("on paper and in look's picture, through the roof layer", () => {
    for (const style of [PAPER_STYLE, LOOK_STYLE]) {
      const lines = onRect(segments(pictureLayers(planPicture(doc, floorView(doc, "s0"), style, 40, false))), view.rect);
      expect(lines.filter((s) => s.dash !== undefined)).toHaveLength(4);
    }
  });

  it("look draws it, with the roof's edge: the picture Claude sees (roofs memory: the roof draws in look)", () => {
    const picture = lookPicture(doc, null);
    if ("refused" in picture) throw new Error(picture.refused);
    const ss = segments(picture.primitives);
    expect(onRect(ss, view.rect).filter((s) => s.dash !== undefined)).toHaveLength(4);
    expect(onRect(ss, { minX: -0.4, minY: -0.4, maxX: 6.4, maxY: 4.4 }).filter((s) => s.dash !== undefined).length).toBeGreaterThanOrEqual(4); // the roof's edge
  });

  it("a project card leaves it out with the rest of the roof", () => {
    const card = cardPicture(doc, "s0");
    expect(onRect(segments(card?.primitives ?? []), view.rect)).toEqual([]);
  });

  it("no roof windows: the roof's lines are as before", () => {
    const plain = shed();
    const before = roofLines(plain, CANVAS_STYLE);
    expect(roofLines(withWindow(), CANVAS_STYLE).length).toBe(before.length + 8);
  });

  it("under a flat ceiling nothing is drawn", () => {
    expect(roofLines({ ...doc, ceilings: { [CEILING_ID]: { id: CEILING_ID, height: 2.5 } } }, CANVAS_STYLE)).toEqual([]);
  });
});
