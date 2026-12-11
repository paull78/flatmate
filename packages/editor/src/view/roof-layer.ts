import { centroid, distance, EPS, inConvex, roofBox, roofOf, roofOutline, roofParts, roofWindowViews, dormerViews, balconySashLine, type Crease, type RoofWindowView, type DormerView, type Document, type Falls, type RoofPart, type Roof } from "@fm/domain";
import type { Point } from "@fm/protocol";
import { memoLast } from "./memo";
import type { PlanStyle } from "./plan-style";
import type { Primitive } from "./scene-types";

// The roof on the plan (roofs.11, .37, attic.17, .20): overhead at every level and on paper, drawn with the decks'
// overheads. Its edge is a long dash along the roof's outline (the walls' box plus the overhang, stopped where the slope
// meets the floor), longer than the dash of pieces above the cut and decks' edges, as drafting gives the eaves a line of
// their own; every crease, ridge or hip, has the same dash, a ridge the word "Ridge" beside it; each part of the roof has
// an arrow pointing down it with its pitch, as ISO 7519 marks a fall. Built from the domain's roof (roofBox, roofOf,
// roofOutline, roofParts), never from its own formula.

/** The arrow's stem and head in metres: a drawing symbol, scaled with the plan like a stair's arrow. */
const STEM = 0.6;
const HEAD = 0.16;
const HEAD_HALF = 0.08;
const TEXT_OFF = 0.22; // the pitch's text, beside the stem's middle; "Ridge" above a ridge along x
const RIDGE_GAP = 0.12; // "Ridge"'s start, past a ridge along y

/** The unit vector pointing down a slope falling toward `falls`. */
const DOWN: Record<Falls, Point> = { "-y": { x: 0, y: -1 }, "+y": { x: 0, y: 1 }, "-x": { x: -1, y: 0 }, "+x": { x: 1, y: 0 } };
const OPPOSITE: Record<Falls, Falls> = { "-y": "+y", "+y": "-y", "-x": "+x", "+x": "-x" };

function arrow(mid: Point, down: Point, label: string, style: PlanStyle): Primitive[] {
  const { ink, line, textSize } = style.roof;
  const a = { x: mid.x - (down.x * STEM) / 2, y: mid.y - (down.y * STEM) / 2 };
  const tip = { x: mid.x + (down.x * STEM) / 2, y: mid.y + (down.y * STEM) / 2 };
  const back = { x: tip.x - down.x * HEAD, y: tip.y - down.y * HEAD };
  const side = { x: -down.y, y: down.x };
  const head = [tip, { x: back.x + side.x * HEAD_HALF, y: back.y + side.y * HEAD_HALF }, { x: back.x - side.x * HEAD_HALF, y: back.y - side.y * HEAD_HALF }];
  const at = { x: mid.x + side.x * TEXT_OFF, y: mid.y + side.y * TEXT_OFF };
  return [
    { kind: "segment", a, b: back, width: { px: line }, color: ink, cap: "butt" },
    { kind: "polygon", points: head, holes: [], color: ink },
    { kind: "text", text: label, at, size: textSize, color: ink, align: "center", rotation: 0, font: style.font },
  ];
}

/**
 * Each dormer (dormers.11): its rectangle in the roof's long dash, and an arrow down its roof toward the front with its
 * pitch at its centre, none on a flat one (0°).
 */
const middleOf = (r: readonly Point[]): Point => ({ x: r.reduce((s, p) => s + p.x, 0) / r.length, y: r.reduce((s, p) => s + p.y, 0) / r.length });
function dormerLines(doc: Document, style: PlanStyle): Primitive[] {
  return dormerViews(doc).flatMap((v) => dormerSymbol(v, style.roof.ink, style));
}

/** One dormer's symbol in an ink: the plan's lines, the Opening tool's ghost (dormers.10). */
export function dormerSymbol(v: DormerView, ink: string, style: PlanStyle): Primitive[] {
  const { line, dash } = style.roof;
  const sides = v.rect.map((a, i): Primitive => ({ kind: "segment", a, b: v.rect[(i + 1) % v.rect.length] ?? a, width: { px: line }, color: ink, cap: "butt", dash }));
  return v.pitch === 0 ? sides : [...sides, ...arrow(middleOf(v.rect), DOWN[v.falls], `${Number(v.pitch.toFixed(1))}°`, { ...style, roof: { ...style.roof, ink } })];
}

/** A roof window's frame on the plan, from the inside of its outline to the pane: the frame's width in 3D (roofwin.07). */
export const ROOF_WINDOW_FRAME = 0.06;

/** A rectangle's four sides, counter-clockwise from its lowest corner. */
function sides(r: { minX: number; minY: number; maxX: number; maxY: number }): [Point, Point][] {
  const c = [{ x: r.minX, y: r.minY }, { x: r.maxX, y: r.minY }, { x: r.maxX, y: r.maxY }, { x: r.minX, y: r.maxY }];
  return c.map((a, i): [Point, Point] => [a, c[(i + 1) % 4] ?? a]);
}

/**
 * Each roof window (roofwin.13): its rectangle on the plan in the roof's long dash, and a thin solid rectangle the frame's
 * width inside it, so it reads as a window and not as a deck's edge or a light.
 */
function roofWindowLines(doc: Document, style: PlanStyle): Primitive[] {
  return roofWindowViews(doc).flatMap((v) => roofWindowSymbol(v, style.roof.ink, style));
}

/**
 * One roof window's symbol in an ink: the plan layer's, or a preview's (the Opening tool, roofwin.17). A balcony window
 * adds, in the pane's line, where its two sashes meet, between the frame's inner sides (balconywin AC-10).
 */
export function roofWindowSymbol(v: RoofWindowView, ink: string, style: PlanStyle): Primitive[] {
  const { line, dash, paneLine } = style.roof;
  const f = ROOF_WINDOW_FRAME;
  const rect = v.rect;
  const inner = { minX: rect.minX + f, minY: rect.minY + f, maxX: rect.maxX - f, maxY: rect.maxY - f };
  const clamp = (p: Point): Point => ({ x: Math.min(Math.max(p.x, inner.minX), inner.maxX), y: Math.min(Math.max(p.y, inner.minY), inner.maxY) });
  const sash = balconySashLine(v);
  const panes: [Point, Point][] = sash ? [...sides(inner), [clamp(sash[0]), clamp(sash[1])]] : sides(inner);
  return [
    ...sides(rect).map(([a, b]): Primitive => ({ kind: "segment", a, b, width: { px: line }, color: ink, cap: "butt", dash })),
    ...panes.map(([a, b]): Primitive => ({ kind: "segment", a, b, width: { px: paneLine }, color: ink, cap: "butt" })),
  ];
}

/** The roof's drawn edge, the roof's outline, or nothing under a flat ceiling: what a sheet or an image frames. */
export function roofEdge(doc: Document): Point[] {
  return roofOutline(doc);
}

type Box = { minX: number; minY: number; maxX: number; maxY: number };

/** Metres: half the pitch's text, "45.0°" at the plan's size, across and up (an estimate: the text's size is in pixels). */
const TEXT_HALF_W = 0.2;
const TEXT_HALF_H = 0.08;
/** Metres: the step along the fall line when looking for a clear place, and how far it looks each way. */
const CLEAR_STEP = 0.05;
const CLEAR_REACH = 12;

/** What an arrow at `mid` covers: its stem and head, and its pitch's text beside the stem. */
export function arrowBox(mid: Point, down: Point): Box {
  const side = { x: -down.y, y: down.x };
  const ends = [-1, 1].flatMap((k) => [-HEAD_HALF, HEAD_HALF].map((s) => ({ x: mid.x + (down.x * STEM * k) / 2 + side.x * s, y: mid.y + (down.y * STEM * k) / 2 + side.y * s })));
  const at = { x: mid.x + side.x * TEXT_OFF, y: mid.y + side.y * TEXT_OFF };
  const pts = [...ends, { x: at.x - TEXT_HALF_W, y: at.y - TEXT_HALF_H }, { x: at.x + TEXT_HALF_W, y: at.y + TEXT_HALF_H }];
  return { minX: Math.min(...pts.map((p) => p.x)), minY: Math.min(...pts.map((p) => p.y)), maxX: Math.max(...pts.map((p) => p.x)), maxY: Math.max(...pts.map((p) => p.y)) };
}

const boxesOverlap = (a: Box, b: Box): boolean => a.minX < b.maxX - EPS && b.minX < a.maxX - EPS && a.minY < b.maxY - EPS && b.minY < a.maxY - EPS;

/**
 * Where an arrow at `mid` goes clear of `obstacles` (sweep AC-02): `mid` while it is clear; else the nearest place along
 * the fall line, toward the eave first at each distance, whose stem's ends and text lie in `ring`; `mid` when there is none.
 */
export function clearPlace(mid: Point, down: Point, ring: readonly Point[], obstacles: readonly Box[]): Point {
  const clear = (p: Point): boolean => !obstacles.some((o) => boxesOverlap(arrowBox(p, down), o));
  if (clear(mid)) return mid;
  const side = { x: -down.y, y: down.x };
  const fits = (p: Point): boolean =>
    [{ x: p.x - (down.x * STEM) / 2, y: p.y - (down.y * STEM) / 2 }, { x: p.x + (down.x * STEM) / 2, y: p.y + (down.y * STEM) / 2 }, { x: p.x + side.x * TEXT_OFF, y: p.y + side.y * TEXT_OFF }]
      .every((e) => inConvex(e, ring, -EPS));
  for (let k = 1; k * CLEAR_STEP <= CLEAR_REACH; k++) {
    for (const sign of [1, -1]) {
      const p = { x: mid.x + down.x * k * CLEAR_STEP * sign, y: mid.y + down.y * k * CLEAR_STEP * sign };
      if (fits(p) && clear(p)) return p;
    }
  }
  return mid;
}

/** The rectangles a slope's arrow keeps clear of: every roof window's and dormer's. */
function arrowObstacles(doc: Document): Box[] {
  const bounds = (pts: readonly Point[]): Box => ({ minX: Math.min(...pts.map((p) => p.x)), minY: Math.min(...pts.map((p) => p.y)), maxX: Math.max(...pts.map((p) => p.x)), maxY: Math.max(...pts.map((p) => p.y)) });
  return [...roofWindowViews(doc).map((v) => v.rect), ...dormerViews(doc).map((v) => bounds(v.rect))];
}

/**
 * Where a part's arrow goes. A long slope (the roof's falls or its opposite) takes the plain roof's point: a quarter along
 * the box from its middle toward the start, and for a gable a quarter of the depth toward its eave, off the middle where
 * a room's tag sits (the hands-on run, roofs.28). Under hips it keeps that point only while the whole stem lies in its
 * part, clear of the hips; a hipped end, or a long slope the hips have cut short, takes its part's centroid.
 */
function arrowAt(roof: Roof, box: Box, part: RoofPart): Point {
  const alongX = roof.falls === "-y" || roof.falls === "+y";
  const across = alongX ? { x: (box.maxX - box.minX) / 4, y: 0 } : { x: 0, y: (box.maxY - box.minY) / 4 };
  const start = { x: (box.minX + box.maxX) / 2 - across.x, y: (box.minY + box.maxY) / 2 - across.y };
  const centre = centroid(part.ring) ?? start;
  if (part.falls !== roof.falls && part.falls !== OPPOSITE[roof.falls]) return centre;
  const d = DOWN[part.falls];
  const quarter = (alongX ? box.maxY - box.minY : box.maxX - box.minX) / 4;
  const point = roof.shape === "shed" ? start : { x: start.x + d.x * quarter, y: start.y + d.y * quarter };
  if (roof.shape === "shed" || roof.ends === "gables") return point; // a plain roof draws as before
  const reach = { x: (d.x * STEM) / 2, y: (d.y * STEM) / 2 };
  const ends = [{ x: point.x - reach.x, y: point.y - reach.y }, { x: point.x + reach.x, y: point.y + reach.y }];
  return ends.every((e) => inConvex(e, part.ring, -EPS)) ? point : centre;
}

/**
 * "Ridge" a quarter of the ridge's length in from its end farther from the box's middle (its `b` end on a tie), away
 * from a hipped end and the room's tag at the middle: above a ridge along x, just past one along y.
 */
function ridgeName(c: Crease, middle: Point, style: PlanStyle): Primitive {
  const [far, near] = distance(c.a, middle) > distance(c.b, middle) + 1e-9 ? [c.a, c.b] : [c.b, c.a];
  const at = { x: far.x + (near.x - far.x) / 4, y: far.y + (near.y - far.y) / 4 };
  const { ink, textSize } = style.roof;
  return Math.abs(c.b.x - c.a.x) >= Math.abs(c.b.y - c.a.y)
    ? { kind: "text", text: "Ridge", at: { x: at.x, y: at.y + TEXT_OFF }, size: textSize, color: ink, align: "center", rotation: 0, font: style.font }
    : { kind: "text", text: "Ridge", at: { x: at.x + RIDGE_GAP, y: at.y }, size: textSize, color: ink, align: "left", rotation: 0, font: style.font };
}

export const roofLines = memoLast((doc: Document, style: PlanStyle): readonly Primitive[] => {
  const roof = roofOf(doc);
  const box = roofBox(doc);
  if (roof.shape === "flat" || !box) return [];
  const { ink, line, dash } = style.roof;
  const dashed = (a: Point, b: Point): Primitive => ({ kind: "segment", a, b, width: { px: line }, color: ink, cap: "butt", dash });
  const corners = roofEdge(doc);
  const edge = corners.map((a, i) => dashed(a, corners[(i + 1) % corners.length] ?? a));
  const { parts, creases } = roofParts(doc);
  const middle = { x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2 };
  const label = `${Number(roof.pitch.toFixed(1))}°`;
  const obstacles = arrowObstacles(doc);
  return [
    ...edge,
    ...creases.map((c) => dashed(c.a, c.b)), // a pyramid's ridge is a point, which the domain leaves out: no line, no word
    ...roofWindowLines(doc, style),
    ...dormerLines(doc, style),
    ...creases.flatMap((c) => (c.kind === "ridge" ? [ridgeName(c, middle, style)] : [])),
    ...parts.flatMap((part) => arrow(clearPlace(arrowAt(roof, box, part), DOWN[part.falls], part.ring, obstacles), DOWN[part.falls], label, style)),
  ];
});

/**
 * The roof's lines with the decks' labels after them, in the layer over the walls and openings: a door's span drawn
 * over half an arrow reads as a stray shape (the user's review). The same array while both are, so the layer cache
 * keeps hitting (graphics.16).
 */
export const withRoof = memoLast((roof: readonly Primitive[], labels: readonly Primitive[]): readonly Primitive[] => (roof.length === 0 ? labels : [...roof, ...labels]));
