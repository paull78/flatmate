import { describe, expect, it } from "vitest";
import { dormerView, execute, levelOf, unwrap, type Command, type Document } from "@fm/domain";
import type { Point } from "@fm/protocol";
import { cardPicture } from "../src/view/cards";
import { lookPicture } from "../src/view/look";
import { pictureLayers, planPicture } from "../src/view/picture";
import { CANVAS_STYLE, LOOK_STYLE, PRESENTATION_STYLE as PAPER_STYLE, type PlanStyle } from "../src/view/plan-style";
import { floorView, viewAt } from "../src/view/plan-view";
import { roofLines } from "../src/view/roof-layer";
import type { Primitive } from "../src/view/scene-types";
import { segments } from "./scene-readers";
import { shed } from "./kit";

// A dormer on the plan (dormers.11, AC-12): its rectangle in the roof's long dash and an arrow down its roof toward the
// front with its pitch at its centre, none at 0°, in the roof's layer: at every level, on paper and in look; not on
// cards. The shed falls toward −y, 2.50 at its eave; roomDoc's outer box is −0.1…6.1 × −0.1…4.1.

type Segment = Extract<Primitive, { kind: "segment" }>;
type Text = Extract<Primitive, { kind: "text" }>;
const run = (doc: Document, cmd: Command): Document => unwrap(execute(doc, cmd)).doc;
const withDormer = (pitch = 5): Document => run(shed(), { type: "addDormer", opId: "dm", falls: "-y", at: 3, w: 1.6, pitch });
const ID = "dm/m0";

/** A dormer's rectangle as its box. */
function boxOf(doc: Document): { minX: number; minY: number; maxX: number; maxY: number } {
  const rect = dormerView(doc, ID)?.rect ?? [];
  const xs = rect.map((p) => p.x);
  const ys = rect.map((p) => p.y);
  return { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) };
}
const near = (a: number, b: number): boolean => Math.abs(a - b) < 1e-9;
/** The dashed segments lying on the box's sides. */
function onBox(ss: readonly Segment[], r: ReturnType<typeof boxOf>): Segment[] {
  const on = (p: Point): boolean =>
    (near(p.x, r.minX) || near(p.x, r.maxX) || near(p.y, r.minY) || near(p.y, r.maxY)) && p.x >= r.minX - 1e-9 && p.x <= r.maxX + 1e-9 && p.y >= r.minY - 1e-9 && p.y <= r.maxY + 1e-9;
  return ss.filter((s) => s.dash !== undefined && on(s.a) && on(s.b));
}
const texts = (ps: readonly Primitive[]): Text[] => ps.filter((p): p is Text => p.kind === "text");

describe("a dormer on the plan", () => {
  it.each<[string, PlanStyle]>([["screen", CANVAS_STYLE], ["paper", PAPER_STYLE], ["look", LOOK_STYLE]])(
    "%s: its rectangle in the roof's dash, and an arrow with 5° at its centre",
    (_, style) => {
      const doc = withDormer();
      const box = boxOf(doc);
      const lines = roofLines(doc, style);
      const sides = onBox(segments(lines), box);
      expect(sides).toHaveLength(4);
      for (const s of sides) expect(s.dash).toEqual(style.roof.dash);
      const five = texts(lines).filter((t) => t.text === "5°");
      expect(five).toHaveLength(1);
      const centre = { x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2 };
      expect(Math.hypot((five[0]?.at.x ?? 0) - centre.x, (five[0]?.at.y ?? 0) - centre.y)).toBeLessThan(0.3);
    },
  );

  it("the arrow points down its roof, toward the front", () => {
    const doc = withDormer();
    const box = boxOf(doc);
    const heads = roofLines(doc, CANVAS_STYLE).filter((p): p is Extract<Primitive, { kind: "polygon" }> => p.kind === "polygon");
    const mine = heads.filter((h) => h.points.every((p) => p.x > box.minX && p.x < box.maxX && p.y > box.minY - 0.5 && p.y < box.maxY));
    expect(mine).toHaveLength(1);
    const [tip, b, c] = mine[0]?.points ?? [];
    expect(tip && b && c && tip.y < Math.min(b.y, c.y)).toBe(true); // the front is at the box's low y
  });

  it("no arrow at 0°", () => {
    const flat = roofLines(withDormer(0), CANVAS_STYLE);
    const sloped = roofLines(withDormer(), CANVAS_STYLE);
    expect(texts(flat).some((t) => t.text === "0°")).toBe(false);
    expect(sloped.length - flat.length).toBe(3); // stem, head, text
  });

  it("the main slope's arrow keeps its place", () => {
    const main = (ps: readonly Primitive[]): Text[] => texts(ps).filter((t) => t.text === "30°");
    expect(main(roofLines(withDormer(), CANVAS_STYLE))).toEqual(main(roofLines(shed(), CANVAS_STYLE)));
  });

  it("drawn at the floor's level and at a loft's", () => {
    const doc = run(withDormer(), { type: "addDeck", opId: "loft", preset: "loft", at: { x: 4.5, y: 2 }, w: 2, d: 1.75 });
    const box = boxOf(doc);
    const at = (layers: readonly Primitive[]): number => onBox(segments(layers), box).length;
    expect(at(pictureLayers(planPicture(doc, floorView(doc, "s0"), CANVAS_STYLE, 40, true)))).toBe(4);
    expect(at(pictureLayers(planPicture(doc, viewAt("s0", levelOf(doc, "loft/k0")), CANVAS_STYLE, 40, true)))).toBe(4);
  });

  it("look draws it; a project card leaves it out", () => {
    const doc = withDormer();
    const box = boxOf(doc);
    const picture = lookPicture(doc, null);
    if ("refused" in picture) throw new Error(picture.refused);
    expect(onBox(segments(picture.primitives), box)).toHaveLength(4);
    expect(onBox(segments(cardPicture(doc, "s0")?.primitives ?? []), box)).toEqual([]);
  });
});
