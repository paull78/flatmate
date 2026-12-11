import { describe, expect, it } from "vitest";
import { emptyDocument, levelOf, rectangleRoom, type Command, type Document } from "@fm/domain";
import { sheetPages } from "../src/export/sheet";
import { cardPicture } from "../src/view/cards";
import { CARD_STYLE } from "../src/view/card-look";
import { headroomLayer } from "../src/view/headroom-layer";
import { LOOK_LONG_SIDE, lookPicture, type LookPicture } from "../src/view/look";
import { CANVAS_STYLE, LOOK_STYLE, PRESENTATION_STYLE, markedBounds, pictureLayers, planPicture } from "../src/view/picture";
import type { PlanStyle } from "../src/view/plan-style";
import { floorView, viewAt } from "../src/view/plan-view";
import { LAYER_ORDER, sceneDocument } from "../src/view/scene";
import type { LayerName, Primitive, Scene } from "../src/view/scene-types";
import { roomDoc, wallBetween, withCommands } from "./builders";
import { FakeHost, FakeShell } from "./fake-shell";
import { segments } from "./scene-readers";

// The headroom lines on the plan (attic.10, .11, .25; AC-05): the 1.50 and 2.00 m lines `headroomLinesAt` gives, each
// height in a dash of its own, each unbroken piece labelled once, in a level-aware layer of their own, drawn on the
// canvas, on paper and in look, never on a card.

/** An 8 × 6 m box (outer faces x 0–8, y 0–6; inner 0.20–7.80, 0.20–5.80) under a gable at eave 0 and 45°: ridge 3.00 along x. */
const attic = (...cmds: Command[]): Document =>
  withCommands(emptyDocument(), ...rectangleRoom({ x: 0.1, y: 0.1 }, 7.8, 5.8), { type: "labelZone", id: "L1", at: { x: 4, y: 3 }, name: "Attic", finish: null }, { type: "setCeiling", shape: "gable", height: 0, pitch: 45, falls: "-y" }, ...cmds);
/** The attic with a loft (top 1.30) whose slab is x 1–4, y 1.8–4.2 (AC-07's drawing). */
const lofted = (): Document => attic({ type: "addDeck", opId: "loft", preset: "loft", at: { x: 2.5, y: 3 }, w: 3, d: 2.4, top: 1.3 });
/** The attic with a door in its left gable-end wall, where the ceiling clears it, so the openings layer draws. */
const withDoor = (): Document => {
  const doc = attic();
  return withCommands(doc, { type: "addOpening", opId: "door", wall: wallBetween(doc, { x: 0.1, y: 0.1 }, { x: 0.1, y: 5.9 }), kind: "swing", offset: 2.5, width: 0.8 });
};

type Segment = Extract<Primitive, { kind: "segment" }>;
type Text = Extract<Primitive, { kind: "text" }>;
const textsAt = (ps: readonly Primitive[]): Text[] => ps.flatMap((p) => (p.kind === "text" ? [p] : []));
const texts = (ps: readonly Primitive[]): string[] => textsAt(ps).map((t) => t.text);
const close = (a: number, b: number): boolean => Math.abs(a - b) < 0.001;
const sameDash = (s: Segment, dash: readonly number[]): boolean => JSON.stringify(s.dash) === JSON.stringify(dash);
/** A segment as [x1, y1, x2, y2], its ends in ascending order, rounded to the mm. */
const ends = (s: Segment): number[] => {
  const [p, q] = s.a.x < s.b.x - 1e-9 || (Math.abs(s.a.x - s.b.x) <= 1e-9 && s.a.y <= s.b.y) ? [s.a, s.b] : [s.b, s.a];
  return [p.x, p.y, q.x, q.y].map((v) => Math.round(v * 1000) / 1000);
};
const sortedEnds = (ss: readonly Segment[]): number[][] => ss.map(ends).sort((a, b) => a.join(",").localeCompare(b.join(",")));
const atHeight = (ps: readonly Primitive[], h: 1.5 | 2, style: PlanStyle = CANVAS_STYLE): Segment[] => segments(ps).filter((s) => sameDash(s, style.headroom.dash[h]));
const floorLayer = (doc: Document, style: PlanStyle = CANVAS_STYLE): readonly Primitive[] => headroomLayer(doc, floorView(doc, "s0").level, style);
const rect = (minX: number, minY: number, maxX: number, maxY: number): number[][] =>
  [
    [minX, minY, maxX, minY],
    [maxX, minY, maxX, maxY],
    [minX, maxY, maxX, maxY],
    [minX, minY, minX, maxY],
  ].sort((a, b) => a.join(",").localeCompare(b.join(",")));

/** Where `q` stands in `ps`: -1 when absent, or for no primitive. */
const indexIn = (ps: readonly Primitive[], q: Primitive | undefined): number => (q ? ps.indexOf(q) : -1);

const layer = (scene: Scene, name: LayerName): readonly Primitive[] => {
  const found = scene.layers.find((l) => l.name === name);
  if (!found) throw new Error(`no ${name} layer`);
  return found.primitives;
};

function look(doc: Document): LookPicture {
  const r = lookPicture(doc, null);
  if ("refused" in r) throw new Error(`refused: ${r.refused}`);
  return r;
}

describe("the headroom lines on the plan (AC-05)", () => {
  it("AC-05 a gable at eave 0 and 45° draws \"1.50\" at y 1.50 and 4.50 and \"2.00\" at y 2.00 and 4.00, each from x 0.20 to 7.80", () => {
    const ps = floorLayer(attic());
    expect(sortedEnds(atHeight(ps, 1.5))).toEqual([
      [0.2, 1.5, 7.8, 1.5],
      [0.2, 4.5, 7.8, 4.5],
    ]);
    expect(sortedEnds(atHeight(ps, 2))).toEqual([
      [0.2, 2, 7.8, 2],
      [0.2, 4, 7.8, 4],
    ]);
    expect(segments(ps).length).toBe(4);
    for (const s of segments(ps)) {
      expect(s.width).toEqual({ px: CANVAS_STYLE.headroom.line });
      expect(s.color).toBe(CANVAS_STYLE.headroom.ink);
    }
  });

  it("each unbroken piece is labelled once, at its longest segment's middle", () => {
    const labels = textsAt(floorLayer(attic()));
    expect(labels.map((t) => t.text).sort()).toEqual(["1.50", "1.50", "2.00", "2.00"]);
    const lines = { "1.50": [1.5, 4.5], "2.00": [2, 4] };
    for (const t of labels) {
      expect(close(t.at.x, 4), `${t.text} at x ${t.at.x}`).toBe(true);
      const ys = t.text === "1.50" ? lines["1.50"] : lines["2.00"];
      expect(ys.some((y) => Math.abs(t.at.y - y) <= 0.3), `${t.text} at y ${t.at.y}`).toBe(true);
      expect(t).toMatchObject({ font: CANVAS_STYLE.font, size: CANVAS_STYLE.headroom.textSize, rotation: 0, align: "center", color: CANVAS_STYLE.headroom.ink });
    }
    // One label beside each line: the two "1.50" sit by different lines.
    const ones = labels.filter((t) => t.text === "1.50").map((t) => t.at.y).sort((a, b) => a - b);
    expect(ones[0]).toBeLessThan(3);
    expect(ones[1]).toBeGreaterThan(3);
  });

  it("AC-05 with Hips the lines close into rectangles, one label each", () => {
    const ps = floorLayer(attic({ type: "setCeiling", ends: "hips" }));
    expect(sortedEnds(atHeight(ps, 1.5))).toEqual(rect(1.5, 1.5, 6.5, 4.5));
    expect(sortedEnds(atHeight(ps, 2))).toEqual(rect(2, 2, 6, 4));
    expect(texts(ps).sort()).toEqual(["1.50", "2.00"]);
    const one = textsAt(ps).find((t) => t.text === "1.50");
    expect(one && close(one.at.x, 4)).toBe(true);
    expect(one && Math.abs(one.at.y - 1.5) <= 0.3).toBe(true); // the two 5.00 m sides tie: the lower midpoint wins
    const two = textsAt(ps).find((t) => t.text === "2.00");
    expect(two && Math.abs(two.at.y - 2) <= 0.3).toBe(true);
  });

  it("a partition breaks a line into two pieces, each labelled", () => {
    const doc = attic({ type: "addWall", opId: "p", from: { at: { x: 4, y: 0.1 } }, to: { at: { x: 4, y: 5.9 } } }, { type: "labelZone", id: "L2", at: { x: 6, y: 3 }, name: "East", finish: null });
    const ps = floorLayer(doc);
    expect(sortedEnds(atHeight(ps, 1.5).filter((s) => close(s.a.y, 1.5)))).toEqual([
      [0.2, 1.5, 3.9, 1.5],
      [4.1, 1.5, 7.8, 1.5],
    ]);
    expect(texts(ps).sort()).toEqual(["1.50", "1.50", "1.50", "1.50", "2.00", "2.00", "2.00", "2.00"]);
  });

  it("a ridge along y labels beside the line", () => {
    const ps = floorLayer(attic({ type: "setCeiling", falls: "-x" }));
    expect(sortedEnds(atHeight(ps, 1.5))).toEqual([
      [1.5, 0.2, 1.5, 5.8],
      [6.5, 0.2, 6.5, 5.8],
    ]);
    const ones = textsAt(ps).filter((t) => t.text === "1.50");
    expect(ones.length).toBe(2);
    for (const t of ones) {
      expect(t.align).toBe("left");
      expect(close(t.at.y, 3), `at y ${t.at.y}`).toBe(true);
      const line = [1.5, 6.5].find((x) => t.at.x > x && t.at.x - x <= 0.3);
      expect(line, `just past a line: x ${t.at.x}`).toBeDefined();
    }
  });

  it("a line beside a wall keeps its label on the floor, off the wall's fill", () => {
    // Each fixture has a line within a label's offset of the top or the right wall's inner face (y 5.80, x 7.80).
    const near = [
      attic({ type: "setCeiling", shape: "gable", height: 1.25, pitch: 45, falls: "-y" }), // 1.50 at y 5.75
      attic({ type: "setCeiling", shape: "shed", height: 1.3, pitch: 30, falls: "+y" }), // 1.50 near y 5.65
      attic({ type: "setCeiling", shape: "gable", height: 1.25, pitch: 45, falls: "-x" }), // 1.50 at x 7.75
    ];
    for (const doc of near) {
      const labels = textsAt(floorLayer(doc));
      expect(labels.length).toBeGreaterThan(0);
      for (const t of labels) {
        const on = t.at.x > 0.2 && t.at.x < 7.8 && t.at.y > 0.2 && t.at.y < 5.8;
        expect(on, `${t.text} at (${t.at.x.toFixed(3)}, ${t.at.y.toFixed(3)})`).toBe(true);
      }
    }
  });

  it("the two heights on one slope keep their labels apart, beside a wall and on a loft", () => {
    const docs = [
      attic({ type: "setCeiling", shape: "gable", height: 1.25, pitch: 45, falls: "-y" }), // 1.50 at y 5.75, 2.00 at 5.25
      attic({ type: "setCeiling", shape: "gable", height: 1.25, pitch: 45, falls: "-x" }), // 1.50 at x 7.75, 2.00 at 7.25
      attic({ type: "setCeiling", shape: "shed", height: 1.3, pitch: 30, falls: "+y" }),
    ];
    const pictures = [...docs.map((d) => floorLayer(d)), headroomLayer(lofted(), viewAt("s0", levelOf(lofted(), "loft/k0")).level, CANVAS_STYLE)];
    for (const ps of pictures) {
      const labels = textsAt(ps);
      expect(labels.length).toBeGreaterThan(1);
      labels.forEach((t, i) => {
        for (const u of labels.slice(i + 1)) {
          const d = Math.hypot(t.at.x - u.at.x, t.at.y - u.at.y);
          expect(d, `${t.text} (${t.at.x.toFixed(2)}, ${t.at.y.toFixed(2)}) and ${u.text} (${u.at.x.toFixed(2)}, ${u.at.y.toFixed(2)})`).toBeGreaterThanOrEqual(0.3);
        }
      });
    }
    // Moved below a line along x, a label stays centred; moved left of a line along y, it ends there.
    const below = textsAt(floorLayer(docs[0] ?? attic())).filter((t) => t.at.y > 3);
    expect(below.map((t) => t.align)).toEqual(["center", "center"]);
    expect(below.every((t) => t.at.y < 5.75)).toBe(true);
    const left = textsAt(floorLayer(docs[1] ?? attic())).filter((t) => t.at.x > 4);
    expect(left.length).toBe(2);
    for (const t of left) expect(t.align).toBe("right");
  });

  it("AC-05 eaves of 2.00 m or more draw none at the floor", () => {
    expect(floorLayer(attic({ type: "setCeiling", shape: "gable", height: 2, pitch: 35 }))).toEqual([]);
    expect(floorLayer(roomDoc())).toEqual([]);
  });

  it("at a loft's level the lines are measured from its top and cut to its slab", () => {
    const doc = lofted();
    const floor = floorLayer(doc);
    expect(floor).toEqual(floorLayer(attic()));
    const loft = headroomLayer(doc, viewAt("s0", levelOf(doc, "loft/k0")).level, CANVAS_STYLE);
    expect(atHeight(loft, 2)).toEqual([]);
    expect(sortedEnds(segments(loft))).toEqual([
      [1, 2.8, 4, 2.8],
      [1, 3.2, 4, 3.2],
    ]);
    expect(segments(loft).every((s) => sameDash(s, CANVAS_STYLE.headroom.dash[1.5]))).toBe(true);
    expect(texts(loft)).toEqual(["1.50", "1.50"]);
  });

  it("every style has two dashes of its own", () => {
    for (const style of [CANVAS_STYLE, PRESENTATION_STYLE, LOOK_STYLE]) {
      const own = [style.headroom.dash[1.5], style.headroom.dash[2]].map((d) => JSON.stringify(d));
      expect(own[0]).not.toBe(own[1]);
      const others = [style.roof.dash, style.aboveDash, style.deck.dash, style.mark.dash].map((d) => JSON.stringify(d));
      for (const d of own) expect(others).not.toContain(d);
    }
    const paper = floorLayer(attic(), PRESENTATION_STYLE);
    expect(segments(paper).length).toBe(4);
    for (const s of segments(paper)) expect(s.width).toEqual({ px: PRESENTATION_STYLE.headroom.line });
    expect(atHeight(paper, 1.5, PRESENTATION_STYLE).length).toBe(2);
    for (const t of textsAt(paper)) expect(t).toMatchObject({ size: PRESENTATION_STYLE.headroom.textSize, font: PRESENTATION_STYLE.font, color: PRESENTATION_STYLE.headroom.ink });
  });

  it("the canvas Scene's headroom layer is the array planPicture builds; a pan and a zoom keep it", () => {
    const shell = FakeShell.withDocument(attic());
    const doc = sceneDocument(shell.state);
    if (!doc) throw new Error("no document");
    const built = planPicture(doc, floorView(doc, "s0"), CANVAS_STYLE, shell.state.camera.zoom, true).headroom;
    expect(texts(built).length).toBe(4);
    expect(layer(shell.scene(), "headroom")).toBe(built);
    shell.wheel(40, 25);
    expect(layer(shell.scene(), "headroom")).toBe(built);
    shell.wheel(0, -40, { ctrl: true });
    expect(layer(shell.scene(), "headroom")).toBe(built);

    const lofty = FakeShell.withDocument(lofted());
    lofty.ui({ type: "setViewedLevel", deck: "loft/k0" });
    expect(texts(layer(lofty.scene(), "headroom"))).toEqual(["1.50", "1.50"]);
  });

  it("stacking: over the walls and openings, under the roof's lines and the labels, on the canvas and on paper", () => {
    const at = (name: LayerName): number => LAYER_ORDER.indexOf(name);
    expect(at("headroom")).toBeGreaterThan(-1);
    for (const below of ["openings", "walls", "objects"] as const) expect(at("headroom")).toBeGreaterThan(at(below));
    for (const above of ["deckLabels", "tags"] as const) expect(at("headroom")).toBeLessThan(at(above));

    const doc = withDoor();
    const p = planPicture(doc, floorView(doc, "s0"), PRESENTATION_STYLE, 20, true);
    expect(p.openings.length).toBeGreaterThan(0);
    expect(p.headroom.length).toBeGreaterThan(0);
    const all = pictureLayers(p);
    const first = indexIn(all, p.headroom[0]);
    const last = (layerPs: readonly Primitive[]): number => Math.max(...layerPs.map((q) => all.indexOf(q)));
    expect(first).toBeGreaterThan(last(p.openings));
    expect(first).toBeGreaterThan(last(p.walls));
    expect(first).toBeLessThan(indexIn(all, p.roof[0]));
    expect(first).toBeLessThan(indexIn(all, p.tags[0]));
  });

  it("AC-05 an SVG export and a sheet carry the lines", () => {
    const shell = FakeShell.withDocument(attic());
    shell.ui({ type: "openExport" });
    shell.ui({ type: "download", format: "svg" });
    const [save] = shell.effectsOf("saveFile");
    if (save?.content.kind !== "svg") throw new Error("not an svg");
    const svg = save.content.primitives;
    expect(texts(svg).filter((t) => t === "1.50").length).toBe(2);
    expect(texts(svg).filter((t) => t === "2.00").length).toBe(2);
    expect(atHeight(svg, 1.5, PRESENTATION_STYLE).length).toBeGreaterThan(0);

    const host = new FakeHost();
    host.today = () => "2026-12-02";
    const page = sheetPages(attic(), { projectName: "Flat", paper: "A4", scale: "fit", host, finishes: true })?.pages[0];
    if (!page) throw new Error("no page");
    const onPage = texts(page.primitives);
    expect(onPage.filter((t) => t === "1.50").length).toBe(2);
    expect(onPage.filter((t) => t === "2.00").length).toBe(2);
  });

  it("AC-05 look draws them; a card leaves them out", () => {
    const doc = withDoor();
    const picture = look(doc);
    const inked = textsAt(picture.primitives).filter((t) => t.color === LOOK_STYLE.headroom.ink);
    expect(inked.filter((t) => t.text === "1.50").length).toBe(2);
    expect(inked.filter((t) => t.text === "2.00").length).toBe(2);
    // look's plan, built again with its own arguments: the memoised layers hand back the arrays look drew.
    const b = markedBounds(doc, null);
    const plan = planPicture(doc, floorView(doc, "s0"), LOOK_STYLE, LOOK_LONG_SIDE / Math.max(b.max.x - b.min.x, b.max.y - b.min.y), false);
    expect(plan.openings.length).toBeGreaterThan(0);
    expect(Math.min(...plan.openings.map((q) => picture.primitives.indexOf(q))), "look drew these openings").toBeGreaterThanOrEqual(0);
    const first = indexIn(picture.primitives, plan.headroom[0]);
    expect(first).toBeGreaterThan(Math.max(...plan.openings.map((q) => picture.primitives.indexOf(q))));
    expect(first).toBeLessThan(indexIn(picture.primitives, plan.roof[0]));

    const card = cardPicture(attic(), null)?.primitives ?? [];
    expect(card.length).toBeGreaterThan(0);
    expect(texts(card)).not.toContain("1.50");
    expect(segments(card).some((s) => sameDash(s, CARD_STYLE.headroom.dash[1.5]))).toBe(false);
  });
});
