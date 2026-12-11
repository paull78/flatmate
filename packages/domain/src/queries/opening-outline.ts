import { toMm } from "../format";
import { wallFrame } from "../graph";
import { memo } from "../memo";
import type { Document, Opening } from "../model";
import { ceilingRawAt, dormerCandidates, dormerViews, roofPlanes, type Plane } from "../roof";
import { ceilingHeight, flat, HEAD_CLEAR, wallRange, type Range } from "./vertical";

// An opening's outline on its wall (gablewin.07, .13): the one owner of a To ceiling window's shape. Every reader (I12,
// stacking, the plan's crossing test, 3D, sections, Properties, Claude's tools) takes the top from here.

/** A point of an opening's outline: `t` metres along its wall from joint a, `h` metres over the wall's bottom. */
export type OutlinePoint = { t: number; h: number };

const mm = (v: number): number => toMm(v) / 1000;

/** A line along the wall: the height of one ceiling plane over one face of it, at t. */
type Line = { c: number; k: number };
const valueAt = (l: Line, t: number): number => l.c + l.k * t;
const lowest = (lines: readonly Line[], t: number): number => Math.min(...lines.map((l) => valueAt(l, t)));

/**
 * The ceiling over each face of a wall as lines in t: the frame's two faces, `a + dir·t ± left·half`, under each plane,
 * the same corners `wallTopOver` reads.
 */
function faceLines(doc: Document, wallId: string): Line[] | null {
  const f = wallFrame(doc, wallId);
  if (!f) return null;
  const lines: Line[] = [];
  for (const q of roofPlanes(doc)) for (const side of [-1, 1]) lines.push(lineOf(q, f.a.x + f.left.x * f.half * side, f.a.y + f.left.y * f.half * side, f.dir));
  return lines;
}
const lineOf = (q: Plane, x: number, y: number, dir: { x: number; y: number }): Line => ({ c: q.c + q.gx * x + q.gy * y, k: q.gx * dir.x + q.gy * dir.y });

/**
 * The top's points over [from, to], from `to` back to `from`: the lower envelope of the face lines, with a point at
 * each end and at every crease inside, where the envelope turns. Heights in whole millimetres, as `ceilingAtPoint`.
 * Under dormers (dormers.06) `at` reads the ceiling at t and `extra` adds where a face crosses a dormer's edge.
 */
function envelope(lines: readonly Line[], from: number, to: number, at: (t: number) => number = (t) => lowest(lines, t), extra: readonly number[] = []): { t: number; z: number }[] {
  const ts = [from, to, ...extra.filter((t) => t > from + 1e-9 && t < to - 1e-9)];
  for (const [i, p] of lines.entries()) {
    for (const q of lines.slice(i + 1)) {
      if (p.k === q.k) continue;
      const t = (q.c - p.c) / (p.k - q.k);
      if (t > from + 1e-9 && t < to - 1e-9) ts.push(t);
    }
  }
  const sorted = [...new Set(ts)].sort((a, b) => b - a).map((t) => ({ t, z: at(t) }));
  // keep the ends and every point where the envelope turns
  const kept = sorted.filter((p, i) => {
    const prev = sorted[i - 1];
    const next = sorted[i + 1];
    if (!prev || !next) return true;
    const onLine = prev.z + ((next.z - prev.z) * (p.t - prev.t)) / (next.t - prev.t);
    return Math.abs(onLine - p.z) > 1e-9;
  });
  return kept.map((p) => ({ t: p.t, z: mm(p.z) }));
}

/**
 * The top's points under dormers (dormers.06): the face lines of the roof's planes and the dormers', each face read
 * through the ceiling at its points, turning also where a face crosses a dormer's edge.
 */
function dormerEnvelope(doc: Document, wallId: string, from: number, to: number): { t: number; z: number }[] | null {
  const f = wallFrame(doc, wallId);
  const lines = faceLines(doc, wallId);
  if (!f || !lines) return null;
  const face = (side: number) => (t: number) => ({ x: f.a.x + f.dir.x * t + f.left.x * f.half * side, y: f.a.y + f.dir.y * t + f.left.y * f.half * side });
  const faces = [face(-1), face(1)];
  const planes = dormerViews(doc).map((v) => v.plane);
  for (const q of planes) for (const side of [-1, 1]) lines.push(lineOf(q, f.a.x + f.left.x * f.half * side, f.a.y + f.left.y * f.half * side, f.dir));
  const along = (p: { x: number; y: number }): number => (p.x - f.a.x) * f.dir.x + (p.y - f.a.y) * f.dir.y;
  const extra = faces.flatMap((at) => dormerCandidates(doc, [at(from), at(to)], false).map(along));
  return envelope(lines, from, to, (t) => Math.min(...faces.map((at) => ceilingRawAt(doc, at(t)))), extra);
}

/**
 * An opening's outline (gablewin.10, .13), convex and counter-clockwise: the sill's start and end, then the top's
 * points from the end back to the start. A numeric head is a rectangle; a "ceiling" head runs HEAD_CLEAR under the
 * lower face of the ceiling at each point, an end whose top meets the sill collapsing into the sill's corner, so a
 * triangle has three points. For a stored row or an unstored one (a preview); null for an unknown wall.
 */
export function openingOutlineOf(doc: Document, o: Opening): readonly OutlinePoint[] | null {
  const range = wallRange(doc, o.wall);
  if (!range) return null;
  const from = o.offset;
  const to = o.offset + o.width;
  const sill: OutlinePoint[] = [{ t: from, h: o.sill }, { t: to, h: o.sill }];
  if (o.head !== "ceiling") return [...sill, { t: to, h: o.head }, { t: from, h: o.head }];
  const lines = flat(doc) ? [{ c: ceilingHeight(doc), k: 0 }] : faceLines(doc, o.wall);
  if (!lines) return null;
  const top = !flat(doc) && dormerViews(doc).length > 0 ? dormerEnvelope(doc, o.wall, from, to) : envelope(lines, from, to);
  if (!top) return null;
  const tops = top.map((p) => ({ t: p.t, h: mm(p.z - range.bottom - HEAD_CLEAR) }));
  const atSill = (p: OutlinePoint | undefined): boolean => p !== undefined && toMm(p.h) === toMm(o.sill);
  const first = atSill(tops[0]) ? 1 : 0;
  const last = atSill(tops[tops.length - 1]) ? tops.length - 1 : tops.length;
  return [...sill, ...tops.slice(first, last)];
}

/** The outline of each opening by ID, per document: the roof's planes come from every floor wall (attic.20). */
const outlines = memo((_doc: Document) => new Map<string, readonly OutlinePoint[] | null>());

/** A stored opening's outline (`openingOutlineOf`); null for an unknown opening or wall. */
export function openingOutline(doc: Document, openingId: string): readonly OutlinePoint[] | null {
  const cache = outlines(doc);
  const hit = cache.get(openingId);
  if (hit !== undefined) return hit;
  const o = Object.hasOwn(doc.openings, openingId) ? doc.openings[openingId] : undefined;
  const outline = o ? openingOutlineOf(doc, o) : null;
  cache.set(openingId, outline);
  return outline;
}

/**
 * The top's lowest and highest points over the wall's bottom: the points past the sill's two corners, and the sill
 * itself where an end collapsed into its corner (a side 0 tall).
 */
export function outlineTops(outline: readonly OutlinePoint[]): { lowest: number; highest: number } {
  const [start, end, ...top] = outline;
  const sill = start?.h ?? 0;
  const collapsed = top.length === 0 || top[0]?.t !== end?.t || top[top.length - 1]?.t !== start?.t;
  const hs = [...top.map((p) => p.h), ...(collapsed ? [sill] : [])];
  return { lowest: Math.min(...hs), highest: Math.max(...hs) };
}

/**
 * An opening's range (sills.01): its sill and the outline's highest point, above the floor; null for an unknown
 * opening or wall. The plan, the 3D view, sections and look all read it.
 */
export function openingRange(doc: Document, openingId: string): Range | null {
  const o = Object.hasOwn(doc.openings, openingId) ? doc.openings[openingId] : undefined;
  const wall = o ? wallRange(doc, o.wall) : null;
  const outline = openingOutline(doc, openingId);
  if (!o || !wall || !outline) return null;
  return { bottom: toMm(wall.bottom + o.sill) / 1000, top: toMm(wall.bottom + outlineTops(outline).highest) / 1000 };
}

/**
 * The head a To ceiling window takes when switched off (gablewin.11): the lowest top over its span, to the mm and
 * uncapped, its sill kept; a triangle's is its sill, which I12 then refuses as 0 tall. A numeric head's is itself; null
 * for an unknown opening or wall.
 */
export function ceilingOffHead(doc: Document, openingId: string): number | null {
  const outline = openingOutline(doc, openingId);
  return outline ? outlineTops(outline).lowest : null;
}
