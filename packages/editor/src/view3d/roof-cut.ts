import { cross, dot, pointInPolygon, signedArea, slabFills, sub, type Box, type FrameRect } from "@fm/domain";
import type { Point } from "@fm/protocol";
import { clipToConvex } from "../view/finish/clip-shape";

// A roof part that isn't a rectangle (a hipped end's triangle, a long slope's trapezoid) cut round its windows
// (attic.21, roofwin.16). The part's box is cut as a deck's slab is (slabFills: a window touching the ridge, an eave or
// another window is already a notch there, every one of those edges lying on the box), each piece clipped to the part.
// A hip is the only edge off the box; a window touching it within 1 mm (I28's TOUCH) has its corner moved onto it and
// the piece's outline traced round it, a notch, or two pieces where it touches both hips; a notch at the box's edge
// that reaches a hip too is split where the clip leaves it touching itself. So no hole ring nearly meets an outer ring
// and no ring nearly meets itself (the bug class of fixes.06, which earcut fills in).

/** A piece of a slab: its counter-clockwise ring and its clockwise holes, none touching another or the ring. */
export type RoofPiece = { ring: Point[]; holes: Point[][] };
/** A boundary segment, the slab on its left and `normal` pointing off it. */
export type RoofEdge = { a: Point; b: Point; normal: Point };

/** A window corner this near a piece's edge, on either side, touches it: I28 lets a window reach 1 mm past a hip. */
const TOUCH = 1e-3;
const TINY = 1e-9;
/** Points this close are one: a corner moved onto an edge is the same object on the ring and on the hole. */
const SAME = 1e-7;

/** The point on segment ab nearest p, and how far p is from it. */
function nearestOn(p: Point, a: Point, b: Point): { at: Point; gap: number } {
  const d = sub(b, a);
  const len2 = dot(d, d);
  const t = len2 < TINY * TINY ? 0 : Math.max(0, Math.min(1, dot(sub(p, a), d) / len2));
  const at = { x: a.x + t * d.x, y: a.y + t * d.y };
  return { at, gap: Math.hypot(p.x - at.x, p.y - at.y) };
}

/** Each piece's boundary as directed edges, the slab on their left. */
export function pieceEdges(pieces: readonly RoofPiece[]): RoofEdge[] {
  return pieces.flatMap((piece) => [piece.ring, ...piece.holes].flatMap((ring) => ring.flatMap((a, i): RoofEdge[] => {
    const b = ring[(i + 1) % ring.length] ?? a;
    return Math.hypot(b.x - a.x, b.y - a.y) < TINY ? [] : [{ a, b, normal: { x: b.y - a.y, y: -(b.x - a.x) } }];
  })));
}

/** How far `to` turns left of `from`, in radians: a reversal counts as the rightmost turn. */
function leftTurn(from: { a: Point; b: Point }, to: { a: Point; b: Point }): number {
  const [u, v] = [sub(from.b, from.a), sub(to.b, to.a)];
  const turn = Math.atan2(cross(u, v), dot(u, v));
  return turn > Math.PI - TINY ? -Math.PI : turn;
}

/** Directed segments chained into loops, at each point taking the tighter left turn, as slab.ts's `chained` does. */
function chained(edges: readonly { a: Point; b: Point }[]): Point[][] {
  const key = (p: Point): string => `${Math.round(p.x / SAME)},${Math.round(p.y / SAME)}`;
  const leaving = new Map<string, { a: Point; b: Point }[]>();
  for (const e of edges) leaving.set(key(e.a), [...(leaving.get(key(e.a)) ?? []), e]);
  const used = new Set<{ a: Point; b: Point }>();
  const loops: Point[][] = [];
  for (const first of edges) {
    if (used.has(first)) continue;
    const loop: Point[] = [];
    let e: { a: Point; b: Point } | undefined = first;
    while (e && !used.has(e)) {
      used.add(e);
      loop.push(e.a);
      const from: { a: Point; b: Point } = e;
      e = (leaving.get(key(from.b)) ?? []).filter((n) => !used.has(n)).sort((p, q) => leftTurn(from, q) - leftTurn(from, p))[0];
    }
    loops.push(loop);
  }
  return loops;
}

/**
 * A clipped piece with its holes, each hole with a corner within TOUCH of the piece's edge opened into it: the corner
 * moved onto the edge, the edge split there, and the outline traced. Holes touching nothing stay holes.
 */
function opened(piece: RoofPiece): RoofPiece[] {
  const ring = piece.ring;
  const touches: { edge: number; hole: number; corner: number; at: Point }[] = [];
  piece.holes.forEach((hole, h) => hole.forEach((c, k) => {
    const best = ring.reduce<{ edge: number; at: Point; gap: number } | null>((found, a, i) => {
      const n = nearestOn(c, a, ring[(i + 1) % ring.length] ?? a);
      return n.gap <= TOUCH && (found === null || n.gap < found.gap) ? { edge: i, ...n } : found;
    }, null);
    if (best !== null) touches.push({ edge: best.edge, hole: h, corner: k, at: best.at });
  }));
  if (touches.length === 0) return [piece];
  const segments: { a: Point; b: Point }[] = [];
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length] ?? a;
    const d = sub(b, a);
    const along = (p: Point): number => dot(sub(p, a), d);
    const stops = [a, ...touches.filter((t) => t.edge === i).map((t) => t.at).sort((p, q) => along(p) - along(q)), b];
    stops.forEach((p, k) => {
      const q = stops[k + 1];
      if (q && Math.hypot(q.x - p.x, q.y - p.y) > SAME) segments.push({ a: p, b: q });
    });
  });
  const touched = new Set(touches.map((t) => t.hole));
  piece.holes.forEach((hole, h) => {
    if (!touched.has(h)) return;
    const moved = hole.map((c, k) => touches.find((t) => t.hole === h && t.corner === k)?.at ?? c);
    moved.forEach((p, k) => {
      const q = moved[(k + 1) % moved.length] ?? p;
      if (Math.hypot(q.x - p.x, q.y - p.y) > SAME) segments.push({ a: p, b: q });
    });
  });
  const rest = piece.holes.filter((_, h) => !touched.has(h));
  return chained(segments).filter((loop) => signedArea(loop) > TINY).map((loop) => ({
    ring: loop,
    holes: rest.filter((hole) => hole[0] !== undefined && pointInPolygon(hole[0], loop)),
  }));
}

/**
 * A clipped ring as simple loops. A notch that reaches a hip as well as the box's edge (a window flush with the eave,
 * touching a hip) leaves the clip's corners on the hip: the ring runs back along it over a sliver and touches itself
 * there. Corners within TOUCH of each other are merged, each corner within TOUCH of an edge not its own is moved onto
 * it and the edge split there, and the outline traced: a pinch at k points makes k + 1 loops.
 */
function unpinched(clipped: readonly Point[]): Point[][] {
  const ring = clipped.reduce<Point[]>((kept, p) => {
    const last = kept[kept.length - 1];
    return last && Math.hypot(p.x - last.x, p.y - last.y) <= TOUCH ? kept : [...kept, p];
  }, []);
  while (ring.length > 1 && Math.hypot((ring[0]?.x ?? 0) - (ring[ring.length - 1]?.x ?? 0), (ring[0]?.y ?? 0) - (ring[ring.length - 1]?.y ?? 0)) <= TOUCH) ring.pop();
  const n = ring.length;
  if (n < 3) return [];
  const pinches = ring.flatMap((c, k) => {
    const best = ring.reduce<{ edge: number; at: Point; gap: number } | null>((found, a, i) => {
      if (i === k || (i + 1) % n === k) return found; // its own edges
      const m = nearestOn(c, a, ring[(i + 1) % n] ?? a);
      return m.gap <= TOUCH && (found === null || m.gap < found.gap) ? { edge: i, ...m } : found;
    }, null);
    return best === null ? [] : [{ edge: best.edge, corner: k, at: best.at }];
  });
  if (pinches.length === 0) return [ring];
  const moved = ring.map((c, k) => pinches.find((p) => p.corner === k)?.at ?? c);
  const segments: { a: Point; b: Point }[] = [];
  moved.forEach((a, i) => {
    const b = moved[(i + 1) % n] ?? a;
    const d = sub(b, a);
    const along = (p: Point): number => dot(sub(p, a), d);
    const stops = [a, ...pinches.filter((p) => p.edge === i).map((p) => p.at).sort((p, q) => along(p) - along(q)), b];
    stops.forEach((p, k) => {
      const q = stops[k + 1];
      if (q && Math.hypot(q.x - p.x, q.y - p.y) > SAME) segments.push({ a: p, b: q });
    });
  });
  return chained(segments).filter((loop) => signedArea(loop) > TINY);
}

/** A ring's centroid: inside a convex ring, as a window's rectangle is. */
const centroid = (ring: readonly Point[]): Point => ({ x: ring.reduce((s, p) => s + p.x, 0) / ring.length, y: ring.reduce((s, p) => s + p.y, 0) / ring.length });

/**
 * The slab pieces of a convex part (counter-clockwise) less its windows' rectangles: the part's box cut by slabFills,
 * each piece clipped to the part, split where it pinches, then opened where a window touches a hip.
 */
export function clippedPieces(part: readonly Point[], windows: readonly Box[]): RoofPiece[] {
  const xs = part.map((p) => p.x);
  const ys = part.map((p) => p.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const c = { x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
  const holes: FrameRect[] = windows.map((r) => ({ x0: r.minX - c.x, y0: r.minY - c.y, x1: r.maxX - c.x, y1: r.maxY - c.y }));
  const back = (p: Point): Point => ({ x: p.x + c.x, y: p.y + c.y });
  return slabFills(x1 - x0, y1 - y0, holes).flatMap((fill) => {
    const ring = clipToConvex(fill.ring.map(back), part);
    if (ring.length < 3 || signedArea(ring) <= TINY) return [];
    const inner = fill.holes.map((h) => h.map(back));
    return unpinched(ring).flatMap((loop) => opened({ ring: loop, holes: inner.filter((h) => h.length > 0 && pointInPolygon(centroid(h), loop)) }));
  });
}
