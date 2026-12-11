import { EPS, HEADROOM_HEIGHTS, headroomLinesAt, headroomPieces, inConvex, isFloor, levelDeckAt, levelOf, onFloor, zones, type Document, type Level } from "@fm/domain";
import type { Point } from "@fm/protocol";
import { textWidth } from "./fonts";
import { memoLast } from "./memo";
import type { PlanStyle } from "./plan-style";
import type { Primitive } from "./scene-types";

// The headroom lines on the plan (attic.10, .11, .25): where the ceiling is 1.50 m and 2.00 m above the level shown,
// as `headroomLinesAt` gives them, already cut to the level's floor. Each height has its own dash; each unbroken piece
// of line is labelled once, "1.50" or "2.00", beside the middle of its longest segment: above or right of it as "Ridge"
// is, unless a label of the same slope would leave the floor there (a line beside a wall), when that slope's labels all
// go below or left, so a slope's two heights never swap sides into each other. No clipping of its own.

/** Metres: a label above a line along x, as "Ridge" sits above a ridge (roof-layer.ts's TEXT_OFF). */
const TEXT_OFF = 0.22;
/** Metres: a label's start past a line along y, as "Ridge" past a ridge (roof-layer.ts's RIDGE_GAP). */
const TEXT_GAP = 0.12;
/** Metres past a label's anchor, away from its line, that must still be floor: about half a label at 1:50 (approximate,
 * text size being in style units). */
const CLEAR = 0.1;
/** Metres: how far off a line's middle the slope's up side is read, well inside any region a line bounds. */
const NUDGE = 0.01;

type Seg = readonly [Point, Point];

const near = (p: Point, q: Point): boolean => Math.hypot(p.x - q.x, p.y - q.y) <= EPS;
const touches = (s: Seg, t: Seg): boolean => s.some((p) => t.some((q) => near(p, q)));
const length = (s: Seg): number => Math.hypot(s[1].x - s[0].x, s[1].y - s[0].y);
const middle = (s: Seg): Point => ({ x: (s[0].x + s[1].x) / 2, y: (s[0].y + s[1].y) / 2 });

/** The segments joined into unbroken pieces, each piece's segments in input order: an O(n²) pass over shared ends. */
function pieces(segs: readonly Seg[]): Seg[][] {
  const parent = segs.map((_, i) => i);
  const root = (i: number): number => {
    const p = parent[i] ?? i;
    return p === i ? i : root(p);
  };
  for (let i = 0; i < segs.length; i++) {
    for (let j = i + 1; j < segs.length; j++) {
      const [s, t] = [segs[i], segs[j]];
      if (s && t && touches(s, t)) parent[root(j)] = root(i);
    }
  }
  const out = new Map<number, Seg[]>();
  segs.forEach((s, i) => out.set(root(i), [...(out.get(root(i)) ?? []), s]));
  return [...out.values()];
}

/** A piece's longest segment; a tie (within 1 mm) goes to the lowest middle, then the leftmost, so the label is stable. */
function longest(piece: readonly Seg[]): Seg | undefined {
  const better = (s: Seg, t: Seg): boolean => {
    const [ls, lt] = [length(s), length(t)];
    if (Math.abs(ls - lt) > EPS) return ls > lt;
    const [ms, mt] = [middle(s), middle(t)];
    return Math.abs(ms.y - mt.y) > EPS ? ms.y < mt.y : ms.x < mt.x;
  };
  return piece.reduce<Seg | undefined>((best, s) => (!best || better(s, best) ? s : best), undefined);
}

/** Above (+1) or below (-1) a line along x; right (+1) or left (-1) of one along y. */
type Side = 1 | -1;

const alongX = (s: Seg): boolean => Math.abs(s[1].x - s[0].x) >= Math.abs(s[1].y - s[0].y);
/** A point `d` metres off the segment's middle on `side` (every headroom line runs along x or y, attic.10). */
const off = (s: Seg, side: Side, d: number): Point => {
  const mid = middle(s);
  return alongX(s) ? { x: mid.x, y: mid.y + side * d } : { x: mid.x + side * d, y: mid.y };
};

/** The label beside a segment's middle on `side`: centred off one along x, starting or ending off one along y. */
function label(s: Seg, text: string, side: Side, style: PlanStyle): Primitive {
  const { ink, textSize } = style.headroom;
  const x = alongX(s);
  const at = off(s, side, x ? TEXT_OFF : TEXT_GAP);
  const align = x ? "center" : side === 1 ? "left" : "right";
  return { kind: "text", text, at, size: textSize, color: ink, align, rotation: 0, font: style.font };
}

/** Whether `p` is on the level's floor: a room's floor less its holes at the floor's level, a loft's slab at a loft's. */
const onLevelFloor = (doc: Document, level: Level, p: Point): boolean =>
  isFloor(level) ? zones(doc).some((z) => onFloor(z, p)) : levelDeckAt(doc, level, p) !== null;

type Pending = { seg: Seg; text: string; slope: string; fits: boolean };

/**
 * The labels: each piece's longest segment, grouped by slope (its direction and its up side, where the ceiling rises
 * past h); a slope whose labels all keep the floor on the default side keeps it, else its labels all take the other.
 */
function labels(doc: Document, level: Level, lines: readonly { h: number; segs: readonly Seg[] }[], style: PlanStyle): Primitive[] {
  const pending: Pending[] = [];
  for (const { h, segs } of lines) {
    if (segs.length === 0) continue;
    const region = headroomPieces(doc, level.height + h); // dormers.11: the main region and the dormers' pieces
    for (const piece of pieces(segs)) {
      const seg = longest(piece);
      if (!seg) continue;
      const up = region.length > 0 && !region.some((piece) => inConvex(off(seg, 1, NUDGE), piece, 0)) ? "-" : "+";
      const clear = off(seg, 1, (alongX(seg) ? TEXT_OFF : TEXT_GAP) + CLEAR);
      pending.push({ seg, text: h.toFixed(2), slope: `${alongX(seg) ? "x" : "y"}${up}`, fits: onLevelFloor(doc, level, clear) });
    }
  }
  const moved = new Set(pending.flatMap((p) => (p.fits ? [] : [p.slope])));
  return pending.map((p) => label(p.seg, p.text, moved.has(p.slope) ? -1 : 1, style));
}

/**
 * The level's headroom lines in a style: every segment dashed, then one label per piece. Memoised on the document, the
 * level and the style, so the canvas and `planPicture` share one array and a pan or a zoom keeps it (graphics.16).
 */
export const headroomLayer = memoLast((doc: Document, level: Level, style: PlanStyle): readonly Primitive[] => {
  const all = headroomLinesAt(doc, level);
  const lines = HEADROOM_HEIGHTS.map((h) => ({ h, segs: all.flatMap((l): Seg[] => (l.h === h ? l.segments : [])) }));
  const { ink, line } = style.headroom;
  const drawn = lines.flatMap(({ h, segs }) =>
    segs.map(([a, b]): Primitive => ({ kind: "segment", a, b, width: { px: line }, color: ink, cap: "butt", dash: style.headroom.dash[h] })),
  );
  return drawn.length === 0 ? [] : [...drawn, ...labels(doc, level, lines, style)];
});

/**
 * The floor level's headroom labels as boxes in metres at `zoom` (drawing units per metre): what a room's tag keeps off
 * (sweep AC-03), as it keeps off a deck's label. A label's text is centred on its point in height; across, it is
 * centred, or starts or ends there, as it is drawn.
 */
export function headroomLabelBoxes(doc: Document, style: PlanStyle, zoom: number): { min: Point; max: Point }[] {
  return headroomLayer(doc, levelOf(doc, null), style).flatMap((p) => {
    if (p.kind !== "text") return [];
    const w = textWidth(style.font, p.text, p.size) / zoom;
    const h = p.size / zoom;
    const left = p.align === "center" ? p.at.x - w / 2 : p.align === "left" ? p.at.x : p.at.x - w;
    return [{ min: { x: left, y: p.at.y - h / 2 }, max: { x: left + w, y: p.at.y + h / 2 } }];
  });
}
