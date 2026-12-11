import { describe, expect, it } from "vitest";
import { CEILING_ID, emptyDocument, inConvex, pointInPolygon, rectangleRoom, roofParts, type Ceiling, type Document } from "@fm/domain";
import type { Point } from "@fm/protocol";
import { roofLines } from "../src/view/roof-layer";
import { CANVAS_STYLE, LOOK_STYLE, PRESENTATION_STYLE as PAPER_STYLE } from "../src/view/plan-style";
import type { Primitive } from "../src/view/scene-types";
import { roomDoc, withCommands } from "./builders";
import { texts } from "./scene-readers";
import { roofed } from "./kit";

// The roof on the plan (roofs.11, .37, AC-08): its edge in a long dash along the roof's outline (the walls' box plus the
// overhang, cut where the slope meets the floor along eaves and hipped ends), apart from pieces above the cut and decks,
// a gable's ridge in the same dash labelled "Ridge", and an arrow down each slope with its pitch. roomDoc's outer box is
// −0.1…6.1 × −0.1…4.1.

const segments = (ps: readonly Primitive[]): Extract<Primitive, { kind: "segment" }>[] => ps.flatMap((p) => (p.kind === "segment" ? [p] : []));
type Text = Extract<Primitive, { kind: "text" }>;
const textsAt = (ps: readonly Primitive[]): Text[] => ps.flatMap((p) => (p.kind === "text" ? [p] : []));
const box = (ps: readonly Primitive[]): { minX: number; minY: number; maxX: number; maxY: number } => {
  const pts = segments(ps).filter((s) => s.dash?.[0] === CANVAS_STYLE.roof.dash[0]).flatMap((s) => [s.a, s.b]);
  return { minX: Math.min(...pts.map((p) => p.x)), minY: Math.min(...pts.map((p) => p.y)), maxX: Math.max(...pts.map((p) => p.x)), maxY: Math.max(...pts.map((p) => p.y)) };
};
/** An arrow's point: the stem's middle, half the stem (0.30) on from its back end toward the head. */
const anchor = (s: Extract<Primitive, { kind: "segment" }>): Point => {
  const len = Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y);
  return { x: s.a.x + ((s.b.x - s.a.x) / len) * 0.3, y: s.a.y + ((s.b.y - s.a.y) / len) * 0.3 };
};

describe("the roof on the plan", () => {
  it("draws nothing under a flat ceiling", () => {
    expect(roofLines(roomDoc(), CANVAS_STYLE)).toEqual([]);
  });

  it("a shed: its edge dashed at the box plus 0.30, one arrow toward the low side with its pitch", () => {
    const ps = roofLines(roofed({ height: 2.5, shape: "shed", pitch: 10, falls: "-y", overhang: 0.3 }), CANVAS_STYLE);
    const b = box(ps);
    expect([b.minX, b.minY, b.maxX, b.maxY].map((v) => Math.round(v * 1000) / 1000)).toEqual([-0.4, -0.4, 6.4, 4.4]);
    expect(texts(ps)).toEqual(["10°"]);
    const arrows = segments(ps).filter((s) => s.dash === undefined);
    expect(arrows.length).toBe(1);
    const [a] = arrows;
    expect(a && a.b.y < a.a.y).toBe(true); // it points down the slope, toward −y
    const at = a ? anchor(a) : { x: 0, y: 0 };
    expect(at.x).toBeCloseTo(1.45, 6); // a quarter along from the middle toward the start, off the room's tag (roofs.28)
    expect(at.y).toBeCloseTo(2, 6);
    expect(segments(ps).filter((s) => s.dash !== undefined).length).toBe(4); // the edge only: no ridge, no label
  });

  it("an overhang of 0 draws the edge on the box", () => {
    const b = box(roofLines(roofed({ height: 2.5, shape: "shed", pitch: 10, falls: "+x", overhang: 0 }), CANVAS_STYLE));
    expect([b.minX, b.maxX].map((v) => Math.round(v * 1000) / 1000)).toEqual([-0.1, 6.1]);
  });

  it("the edge's dash is longer than the one for pieces above the cut and decks' edges, in every style", () => {
    for (const style of [CANVAS_STYLE, PAPER_STYLE, LOOK_STYLE]) {
      const [dash = 0] = style.roof.dash;
      expect(dash).toBeGreaterThan(style.aboveDash[0] ?? 0);
      expect(dash).toBeGreaterThan(style.deck.dash[0] ?? 0);
    }
  });

  it("a gable: the ridge along x in the edge's dash, and two arrows away from it", () => {
    const ps = roofLines(roofed({ height: 2.3, shape: "gable", pitch: 35, falls: "-y", overhang: 0.3 }), CANVAS_STYLE);
    const ridge = segments(ps).filter((s) => s.dash !== undefined && Math.abs(s.a.y - s.b.y) < 1e-9 && Math.abs(s.a.y - 2) < 1e-6);
    expect(ridge.length).toBe(1);
    expect(ridge[0]?.dash).toEqual(CANVAS_STYLE.roof.dash);
    expect(texts(ps).sort()).toEqual(["35°", "35°", "Ridge"]);
    const arrows = segments(ps).filter((s) => s.dash === undefined);
    expect(arrows.map((s) => Math.sign(s.b.y - s.a.y)).sort()).toEqual([-1, 1]);
    const ats = arrows.map(anchor).sort((p, q) => p.y - q.y);
    for (const p of ats) expect(p.x).toBeCloseTo(1.45, 6); // a quarter along toward the start (roofs.28)
    expect(ats.map((p) => Number(p.y.toFixed(6)))).toEqual([0.95, 3.05]); // a quarter of the depth toward each eave
  });

  for (const falls of ["-y", "+x"] as const) {
    it(`a gable falling ${falls}: "Ridge" beside its ridge, clear of the arrows' pitch`, () => {
      const ps = roofLines(roofed({ height: 2.3, shape: "gable", pitch: 35, falls, overhang: 0.3 }), CANVAS_STYLE);
      const ts = textsAt(ps);
      const ridge = ts.find((t) => t.text === "Ridge");
      expect(ridge).toBeDefined();
      const off = falls === "-y" ? Math.abs((ridge?.at.y ?? 0) - 2) : Math.abs((ridge?.at.x ?? 0) - 3);
      expect(off).toBeLessThan(0.5); // beside the ridge line (y 2, or x 3)
      if (falls === "-y") {
        expect(ridge?.align).toBe("center"); // above a ridge along x
        expect(ridge?.at.y).toBeGreaterThan(2);
      } else {
        expect(ridge?.align).toBe("left"); // just past a ridge along y
        expect(ridge?.at.x).toBeGreaterThan(3);
      }
      for (const t of ts.filter((q) => q.text === "35°")) expect(Math.hypot(t.at.x - (ridge?.at.x ?? 0), t.at.y - (ridge?.at.y ?? 0))).toBeGreaterThan(1);
      expect(Math.hypot((ridge?.at.x ?? 0) - 3, (ridge?.at.y ?? 0) - 2)).toBeGreaterThan(1); // off the middle, where a room's tag sits
    });
  }

  it("the roof's edge stops where the slope meets the floor and keeps 0.30 past the gable ends (AC-08)", () => {
    const at = (height: number): Primitive[] => [...roofLines(roofed({ height, shape: "gable", pitch: 45, falls: "-y", overhang: 0.3 }), CANVAS_STYLE)];
    const extent = (ps: readonly Primitive[]): number[] => { const b = box(ps); return [b.minX, b.minY, b.maxX, b.maxY].map((v) => Math.round(v * 1000) / 1000); };
    expect(extent(at(0))).toEqual([-0.4, -0.1, 6.4, 4.1]);
    expect(extent(at(0.1))).toEqual([-0.4, -0.2, 6.4, 4.2]);
    expect(extent(at(0.5))).toEqual([-0.4, -0.4, 6.4, 4.4]);
    const ridgeY = 2; // the ridge along x over the box's middle
    const edge = segments(at(0)).filter((s) => s.dash !== undefined && !(Math.abs(s.a.y - ridgeY) < 1e-9 && Math.abs(s.b.y - ridgeY) < 1e-9));
    expect(edge.length).toBe(4);
  });

  it("draws on paper in the paper's units", () => {
    const ps = roofLines(roofed({ height: 2.5, shape: "shed", pitch: 10, falls: "-y", overhang: 0.3 }), PAPER_STYLE);
    expect(segments(ps).every((s) => "px" in s.width && s.width.px === PAPER_STYLE.roof.line)).toBe(true);
  });
});

describe("a hipped roof on the plan (AC-04, AC-08, AC-12)", () => {
  type Seg = Extract<Primitive, { kind: "segment" }>;
  const withRow = (doc: Document, c: Omit<Ceiling, "id">): Document => ({ ...doc, ceilings: { [CEILING_ID]: { id: CEILING_ID, ...c } } });
  /** Outer box 0..6 × 0..4, a hip on the left. */
  const hipLeft = withRow(withCommands(emptyDocument(), ...rectangleRoom({ x: 0.1, y: 0.1 }, 5.8, 3.8)), { shape: "gable", height: 0, pitch: 45, falls: "-y", overhang: 0, ends: "hipStart" });
  /** Outer box 0..4 × 0..6 (AC-12's box): hips at both ends, meeting before the ridge. */
  const shortHips = withRow(withCommands(emptyDocument(), ...rectangleRoom({ x: 0.1, y: 0.1 }, 3.8, 5.8)), { shape: "gable", height: 0, pitch: 45, falls: "-y", overhang: 0, ends: "hips" });
  const lowHip = roofed({ height: 0.1, shape: "gable", pitch: 45, falls: "-y", overhang: 0.3, ends: "hipStart" });
  const dashed = (ps: readonly Primitive[]): Seg[] => segments(ps).filter((s) => s.dash !== undefined);
  const arrows = (ps: readonly Primitive[]): Seg[] => segments(ps).filter((s) => s.dash === undefined);
  const near = (p: Point, q: Point): boolean => Math.hypot(p.x - q.x, p.y - q.y) < 1e-6;
  /** Whether a segment runs from p to q, either way round. */
  const runs = (s: Seg, p: Point, q: Point): boolean => (near(s.a, p) && near(s.b, q)) || (near(s.a, q) && near(s.b, p));
  const has = (ps: readonly Primitive[], p: Point, q: Point): boolean => dashed(ps).some((s) => runs(s, p, q));
  const mid = (s: Seg): Point => ({ x: (s.a.x + s.b.x) / 2, y: (s.a.y + s.b.y) / 2 });
  const way = (s: Seg): string => (Math.abs(s.b.x - s.a.x) > Math.abs(s.b.y - s.a.y) ? (s.b.x > s.a.x ? "+x" : "-x") : s.b.y > s.a.y ? "+y" : "-y");
  const ridgeText = (ps: readonly Primitive[]): Text | undefined => textsAt(ps).find((t) => t.text === "Ridge");

  it("a hip on the left: two hip lines to the box's corners, the ridge from x 2 to 6, an arrow on the hipped end", () => {
    const ps = roofLines(hipLeft, CANVAS_STYLE);
    expect(dashed(ps).length).toBe(7);
    expect(dashed(ps).every((s) => s.dash === CANVAS_STYLE.roof.dash)).toBe(true);
    for (const [p, q] of [[{ x: 0, y: 0 }, { x: 6, y: 0 }], [{ x: 6, y: 0 }, { x: 6, y: 4 }], [{ x: 6, y: 4 }, { x: 0, y: 4 }], [{ x: 0, y: 4 }, { x: 0, y: 0 }]] as const) expect(has(ps, p, q)).toBe(true);
    expect(has(ps, { x: 2, y: 2 }, { x: 6, y: 2 })).toBe(true); // the ridge
    expect(has(ps, { x: 0, y: 0 }, { x: 2, y: 2 })).toBe(true); // the hips
    expect(has(ps, { x: 0, y: 4 }, { x: 2, y: 2 })).toBe(true);
    expect(texts(ps).sort()).toEqual(["45°", "45°", "45°", "Ridge"]);
    const r = ridgeText(ps);
    expect(Math.abs((r?.at.y ?? 0) - 2)).toBeLessThan(0.5);
    expect(r?.at.x).toBeGreaterThan(2);
    expect(r?.at.x).toBeLessThan(6);
    expect(r?.align).toBe("center");
    expect(r?.at.y).toBeGreaterThan(2);
    const as = arrows(ps);
    expect(as.length).toBe(3);
    expect(as.map(way).sort()).toEqual(["+y", "-x", "-y"]);
    for (const s of as.filter((q) => way(q) !== "-x")) expect(anchor(s).x).toBeCloseTo(1.5, 6); // the long slopes keep the quarter point, clear of the hip
    const end = as.find((s) => way(s) === "-x");
    expect(end && pointInPolygon(mid(end), [{ x: 0, y: 0 }, { x: 2, y: 2 }, { x: 0, y: 4 }])).toBe(true);
  });

  it("hips meeting before the ridge: a short ridge across, four hips, an arrow in each part", () => {
    const ps = roofLines(shortHips, CANVAS_STYLE);
    expect(dashed(ps).length).toBe(9);
    expect(has(ps, { x: 2, y: 2 }, { x: 2, y: 4 })).toBe(true); // the ridge, across
    for (const [p, q] of [[{ x: 0, y: 0 }, { x: 2, y: 2 }], [{ x: 4, y: 0 }, { x: 2, y: 2 }], [{ x: 0, y: 6 }, { x: 2, y: 4 }], [{ x: 4, y: 6 }, { x: 2, y: 4 }]] as const) expect(has(ps, p, q)).toBe(true);
    expect(texts(ps).sort()).toEqual(["45°", "45°", "45°", "45°", "Ridge"]);
    const r = ridgeText(ps);
    expect(Math.abs((r?.at.x ?? 0) - 2)).toBeLessThan(0.5);
    expect(r?.at.y).toBeGreaterThan(2);
    expect(r?.at.y).toBeLessThan(4);
    expect(r?.align).toBe("left"); // a ridge along y: the word just past it
    expect(r?.at.x).toBeGreaterThan(2);
    const as = arrows(ps);
    expect(as.length).toBe(4);
    const parts: Record<string, Point[]> = {
      "-y": [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 2, y: 2 }],
      "+y": [{ x: 0, y: 6 }, { x: 2, y: 4 }, { x: 4, y: 6 }],
      "-x": [{ x: 0, y: 0 }, { x: 2, y: 2 }, { x: 2, y: 4 }, { x: 0, y: 6 }],
      "+x": [{ x: 4, y: 0 }, { x: 4, y: 6 }, { x: 2, y: 4 }, { x: 2, y: 2 }],
    };
    expect(as.map(way).sort()).toEqual(["+x", "+y", "-x", "-y"]);
    for (const s of as) expect(pointInPolygon(mid(s), parts[way(s)] ?? [])).toBe(true);
  });

  /** Whether every arrow's whole stem, from its back end to its tip, lies inside the part falling its way, clear of the creases. */
  const stemsInside = (doc: Document): boolean => {
    const { parts } = roofParts(doc);
    return arrows(roofLines(doc, CANVAS_STYLE)).every((s) => {
      const ring = parts.find((p) => p.falls === way(s))?.ring ?? [];
      const at = anchor(s);
      const tip = { x: 2 * at.x - s.a.x, y: 2 * at.y - s.a.y };
      return inConvex(s.a, ring, -1e-4) && inConvex(tip, ring, -1e-4);
    });
  };
  const boxRoof = (w: number, d: number, c: Omit<Ceiling, "id">): Document => withRow(withCommands(emptyDocument(), ...rectangleRoom({ x: 0.1, y: 0.1 }, w - 0.2, d - 0.2)), c);

  it("a square box under Hips is a pyramid: four hips, no ridge or 'Ridge', an arrow wholly in each part", () => {
    const pyramid = boxRoof(4, 4, { shape: "gable", height: 0, pitch: 45, falls: "-y", overhang: 0, ends: "hips" });
    const ps = roofLines(pyramid, CANVAS_STYLE);
    expect(dashed(ps).length).toBe(8); // the 4 edges and the 4 hips
    for (const c of [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 4 }, { x: 0, y: 4 }]) expect(has(ps, c, { x: 2, y: 2 })).toBe(true);
    expect(texts(ps)).not.toContain("Ridge");
    expect(arrows(ps).map(way).sort()).toEqual(["+x", "+y", "-x", "-y"]);
    expect(stemsInside(pyramid)).toBe(true);
    const ats = Object.fromEntries(arrows(ps).map((s) => [way(s), anchor(s)]));
    expect(ats["-y"]?.x).toBeCloseTo(ats["+y"]?.x ?? NaN, 6); // drawn as symmetric as the roof
    expect(ats["-x"]?.y).toBeCloseTo(ats["+x"]?.y ?? NaN, 6);
  });

  it("a long slope's arrow leaves the quarter point for its part's centroid when the stem would cross a hip", () => {
    for (const [w, d] of [[5, 5], [5, 4.2]] as const) {
      const doc = boxRoof(w, d, { shape: "gable", height: 0, pitch: 30, falls: "-y", overhang: 0, ends: "hipStart" });
      expect(stemsInside(doc)).toBe(true);
    }
  });

  it("a plain gable keeps the quarter point even on a box too shallow for the stem (roofs.28)", () => {
    const narrow = boxRoof(6, 1, { shape: "gable", height: 2, pitch: 30, falls: "-y", overhang: 0, ends: "gables" });
    for (const s of arrows(roofLines(narrow, CANVAS_STYLE))) expect(anchor(s).x).toBeCloseTo(1.5, 6);
  });

  it("every arrow's whole stem lies in its own part, over boxes, directions, ends, overhangs and eaves", () => {
    const failing: string[] = [];
    for (const [w, d] of [[6, 4], [4, 6], [5, 5], [8, 3], [3, 8], [2.4, 7.3], [5, 4.2], [4.6, 4]] as const) {
      for (const falls of ["-y", "+y", "-x", "+x"] as const) {
        for (const ends of ["gables", "hipStart", "hipEnd", "hips"] as const) {
          for (const overhang of [0, 0.3]) {
            for (const height of [0, 0.1, 2]) {
              const doc = boxRoof(w, d, { shape: "gable", height, pitch: 30, falls, overhang, ends });
              if (!stemsInside(doc)) failing.push(`${w}x${d} ${falls} ${ends} ${overhang} ${height}`);
            }
          }
        }
        if (!stemsInside(boxRoof(w, d, { shape: "shed", height: 2, pitch: 10, falls, overhang: 0.3 }))) failing.push(`${w}x${d} ${falls} shed`);
      }
    }
    expect(failing).toEqual([]);
  });

  it("at eave 0.10 and 45° the edge ends 0.10 past the eaves and the hipped end, 0.30 past the gable end", () => {
    const ps = roofLines(lowHip, CANVAS_STYLE);
    const b = box(ps);
    expect([b.minX, b.minY, b.maxX, b.maxY].map((v) => Math.round(v * 1000) / 1000)).toEqual([-0.2, -0.2, 6.4, 4.2]);
    expect(has(ps, { x: -0.2, y: -0.2 }, { x: 2, y: 2 })).toBe(true);
    expect(has(ps, { x: -0.2, y: 4.2 }, { x: 2, y: 2 })).toBe(true);
    expect(has(ps, { x: 2, y: 2 }, { x: 6.4, y: 2 })).toBe(true);
  });
});

describe("the roof in the scene and on paper", () => {
  it("the plan carries it above the walls and openings, with the decks' labels, and nothing new under a flat ceiling", async () => {
    const { FakeShell } = await import("./fake-shell");
    const shed = FakeShell.withDocument(roofed({ height: 2.5, shape: "shed", pitch: 10, falls: "-y", overhang: 0.3 }));
    const flat = FakeShell.withDocument(roomDoc());
    const overheads = (s: InstanceType<typeof FakeShell>): readonly Primitive[] => s.scene().layers.find((l) => l.name === "deckLabels")?.primitives ?? [];
    expect(texts(overheads(shed))).toEqual(["10°"]);
    expect(overheads(flat)).toEqual([]);
  });
});

describe("the roof on paper", () => {
  it("the paper plan's overheads carry the roof's edge and pitch", async () => {
    const { planPicture } = await import("../src/view/picture");
    const { floorView } = await import("../src/view/plan-view");
    const doc = roofed({ height: 2.3, shape: "gable", pitch: 35, falls: "-y", overhang: 0.3 });
    const p = planPicture(doc, floorView(doc, null), PAPER_STYLE, 20, true);
    expect(texts(p.roof).sort()).toEqual(["35°", "35°", "Ridge"]);
    expect(segments(p.roof).filter((s) => s.dash?.[0] === PAPER_STYLE.roof.dash[0]).length).toBe(5); // the edge and the ridge
  });

  it("draws after the walls and the openings, so a door's span never cuts a slope's arrow (the user's review)", async () => {
    const { pictureLayers, planPicture } = await import("../src/view/picture");
    const { floorView } = await import("../src/view/plan-view");
    const doc = roofed({ height: 2.3, shape: "gable", pitch: 35, falls: "-y", overhang: 0.3 });
    const p = planPicture(doc, floorView(doc, null), PAPER_STYLE, 20, true);
    const all = pictureLayers(p);
    const first = p.roof[0];
    const lastWall = p.walls[p.walls.length - 1];
    if (!first || !lastWall) throw new Error("no roof or no walls");
    expect(all.indexOf(first)).toBeGreaterThan(all.lastIndexOf(lastWall));
  });
});

describe("the roof on a project card", () => {
  it("is left out: a card shows the plan, not its overhead roof (the hands-on run, roofs.28)", async () => {
    const { cardPicture } = await import("../src/view/cards");
    const doc = roofed({ height: 2.3, shape: "gable", pitch: 35, falls: "-y", overhang: 0.3 });
    const flat = cardPicture(roomDoc(), null);
    expect(cardPicture(doc, null)?.primitives.length).toBe(flat?.primitives.length);
  });
});

describe("framing the roof", () => {
  it("a sheet's fit and an image take the roof's overhang", async () => {
    const { drawnBounds, markedBounds } = await import("../src/view/picture");
    const doc = roofed({ height: 2.5, shape: "shed", pitch: 10, falls: "-y", overhang: 1 });
    expect(drawnBounds(doc, null)?.min.x).toBeCloseTo(-1.1, 6);
    expect(markedBounds(doc, null).min.x).toBeCloseTo(-1.6, 6);
    expect(markedBounds(roomDoc(), null).min.x).toBeCloseTo(-0.6, 6);
  });

  it("a sheet's fit takes the outline at eave 0", async () => {
    const { drawnBounds } = await import("../src/view/picture");
    const b = drawnBounds(roofed({ height: 0, shape: "gable", pitch: 45, falls: "-y", overhang: 0.3 }), null);
    expect(b?.min.y).toBeCloseTo(-0.1, 6); // the walls' outer face, not −0.4
    expect(b?.min.x).toBeCloseTo(-0.4, 6);
  });
});
