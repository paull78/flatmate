import { assertNever, type Point } from "@fm/protocol";
import { boxOf, clipHalfPlane, distance, pointInPolygon, segmentIntersection, signedArea, type Box } from "./geometry";
import { memo } from "./memo";
import { heightOnPlane, lowestOnPlanes } from "./planes";
import { CEILING_ID, DEFAULT_CEILING, isFloorWall, type Document } from "./model";
import { wallOutlines } from "./queries/outlines";
import { toMm } from "./format";
import type { Ends, Falls, RoofShape } from "./roof-shapes";
import type { Finish } from "./finishes";
import { ceilingWithDormers, dormerPoints, dormerViewOf, type DormerView } from "./dormer-geometry";

// The roof (roofs.01–.07, .15, .17): a shed or gable whose underside is the ceiling, over the outer box of the floor's
// walls. One formula, `planes`, answers every ceiling height, and the roof's parts and creases (attic.20) every read of
// its top; the readers in queries/vertical.ts, the editor and MCP all come through here, so the slope is written once.

export { ENDS, FALLS, ROOF_SHAPES, type Ends, type Falls, type RoofShape } from "./roof-shapes";
/** The roof as read: every field filled. `height` is the flat ceiling, or a slope's low side. */
export type Roof = { shape: RoofShape; height: number; pitch: number; falls: Falls; overhang: number; ends: Ends };

export const DEFAULT_PITCH = 10; // degrees, a tiny house shed's (roofs.04)
export const DEFAULT_OVERHANG = 0.3; // metres (roofs.08)
export const MIN_PITCH = 1;
export const MAX_PITCH = 60;
export const MAX_OVERHANG = 1;
export const MAX_HIGH_SIDE = 10;

/** The stored row with its defaults (roofs.20): a row without the new fields is today's flat ceiling. */
export function roofOf(doc: Document): Roof {
  const c = doc.ceilings[CEILING_ID];
  return { shape: c?.shape ?? "flat", height: c?.height ?? DEFAULT_CEILING, pitch: c?.pitch ?? DEFAULT_PITCH, falls: c?.falls ?? "-y", overhang: c?.overhang ?? DEFAULT_OVERHANG, ends: c?.ends ?? "gables" };
}

/** The roof's covering, as stored: kept while the ceiling is flat, drawn only under a slope. */
export function roofCovering(doc: Document): Finish | null {
  return doc.ceilings[CEILING_ID]?.covering ?? null;
}

/** The outer box of the walls standing on the floor, not columns (roofs.02), or null with none. */
export const roofBox = memo((doc: Document): Box | null => {
  const points: Point[] = [];
  for (const [id, ring] of wallOutlines(doc)) {
    const w = doc.walls[id];
    if (w && isFloorWall(w) && !w.column) points.push(...ring);
  }
  if (points.length === 0) return null;
  const b = boxOf(points);
  return { minX: mm(b.minX), minY: mm(b.minY), maxX: mm(b.maxX), maxY: mm(b.maxY) }; // whole mm, as every height
});

/** A ceiling plane: h = c + gx·x + gy·y. The ceiling is the lowest of a roof's planes (a gable is the lower of two). */
export type Plane = { c: number; gx: number; gy: number };

const tanOf = (degrees: number): number => Math.tan((degrees * Math.PI) / 180);
const degreesOf = (radians: number): number => (radians * 180) / Math.PI;
const alongY = (falls: Falls): boolean => falls === "-y" || falls === "+y";

/** A plane rising at `t` from `low` on one side of the box, toward the opposite side. */
function rising(low: number, t: number, falls: Falls, box: Box): Plane {
  switch (falls) {
    case "-y": return { c: low - t * box.minY, gx: 0, gy: t };
    case "+y": return { c: low + t * box.maxY, gx: 0, gy: -t };
    case "-x": return { c: low - t * box.minX, gx: t, gy: 0 };
    case "+x": return { c: low + t * box.maxX, gx: -t, gy: 0 };
  }
}
const OPPOSITE: Record<Falls, Falls> = { "-y": "+y", "+y": "-y", "-x": "+x", "+x": "-x" };

/** The sides a gable's hipped ends fall toward (attic.17): the ridge's start is its end at the lower coordinate. */
function hipSides(roof: Roof): Falls[] {
  const [start, end] = ridgeEnds(roof.falls);
  switch (roof.ends) {
    case "gables": return [];
    case "hipStart": return [start];
    case "hipEnd": return [end];
    case "hips": return [start, end];
  }
}

/** Each plane with the side it falls toward: the long slopes first (a shed's one, a gable's two), then the hipped ends. */
function slopesOf(roof: Roof, box: Box | null): { plane: Plane; falls: Falls }[] {
  if (roof.shape === "flat" || !box) return [{ plane: { c: roof.height, gx: 0, gy: 0 }, falls: roof.falls }];
  const t = tanOf(roof.pitch);
  const sides = roof.shape === "shed" ? [roof.falls] : [roof.falls, OPPOSITE[roof.falls], ...hipSides(roof)];
  return sides.map((falls) => ({ plane: rising(roof.height, t, falls, box), falls }));
}

export function planesOf(roof: Roof, box: Box | null): readonly Plane[] {
  return slopesOf(roof, box).map((s) => s.plane);
}

/** The ceiling's planes for this drawing, read by the 3D walls (roofs.16). */
export const roofPlanes = memo((doc: Document): readonly Plane[] => planesOf(roofOf(doc), roofBox(doc)));

/**
 * The roof's outline (attic.26): the box plus the overhang, cut by each plane's half-plane where it is at 0.00 or above,
 * so an eave reaches the overhang or eave ÷ tan(pitch), whichever is shorter, and a gable end keeps its overhang. Empty
 * under a flat ceiling or with no box; otherwise four corners counter-clockwise from (minX, minY).
 */
function outlineOf(roof: Roof, box: Box | null): Point[] {
  if (roof.shape === "flat" || !box) return [];
  const o = roof.overhang;
  const ring: Point[] = [{ x: box.minX - o, y: box.minY - o }, { x: box.maxX + o, y: box.minY - o }, { x: box.maxX + o, y: box.maxY + o }, { x: box.minX - o, y: box.maxY + o }];
  const cut = planesOf(roof, box).reduce<Point[]>((r, q) => {
    const g2 = q.gx * q.gx + q.gy * q.gy;
    if (g2 === 0) return r; // a flat plane is never below the floor
    const a = { x: (-q.c * q.gx) / g2, y: (-q.c * q.gy) / g2 }; // on the plane's 0.00 line
    return clipHalfPlane(r, a, { x: a.x + q.gy, y: a.y - q.gx }); // left of a→b is where the plane is at 0.00 or above
  }, ring);
  // Every plane runs along x or y, so the cut ring is a rectangle: its box drops the near-duplicate corners the clip
  // leaves when a 0.00 line falls on the ring's edge (eave 0, overhang 0).
  const b = boxOf(cut);
  return [{ x: b.minX, y: b.minY }, { x: b.maxX, y: b.minY }, { x: b.maxX, y: b.maxY }, { x: b.minX, y: b.maxY }];
}

/** The roof's outline for this drawing, read by the plan's edge, the 3D slab, sections and framing. */
export const roofOutline = memo((doc: Document): Point[] => outlineOf(roofOf(doc), roofBox(doc)));

/** One plane's part of the roof's outline, where it is the lowest, counter-clockwise; `falls` is its own side. */
export type RoofPart = { plane: Plane; falls: Falls; ring: Point[] };
/** Where two parts meet: a ridge between opposite slopes, else a hip; `a` before `b` by x, then by y. */
export type Crease = { a: Point; b: Point; kind: "ridge" | "hip" };
export type RoofParts = { parts: RoofPart[]; creases: Crease[] };

const minus = (p: Plane, q: Plane): Plane => ({ c: p.c - q.c, gx: p.gx - q.gx, gy: p.gy - q.gy });
const TINY = 1e-9;

/** The part of a convex ring where the linear function f is at most 0 (one Sutherland–Hodgman step). */
function clipBelow(ring: readonly Point[], f: Plane): Point[] {
  const out: Point[] = [];
  ring.forEach((p, i) => {
    const n = ring[(i + 1) % ring.length] ?? p;
    const [fp, fn] = [heightOnPlane(f, p), heightOnPlane(f, n)];
    if (fp <= 0) out.push(p);
    if (fp <= 0 !== fn <= 0) out.push({ x: p.x + (fp / (fp - fn)) * (n.x - p.x), y: p.y + (fp / (fp - fn)) * (n.y - p.y) });
  });
  return out;
}

/** A ring with no corner repeated within TINY, counter-clockwise. */
function tidy(ring: readonly Point[]): Point[] {
  const out: Point[] = [];
  for (const p of ring) if (!out.some((q) => distance(p, q) <= TINY)) out.push(p);
  return signedArea(out) < 0 ? out.reverse() : out;
}

/** The line where two planes meet, clipped in 1D (Cyrus–Beck) to where every `f` is at most 0; null under a µm. */
function meeting(p: Plane, q: Plane, fs: readonly Plane[]): [Point, Point] | null {
  const g = minus(p, q);
  const n2 = g.gx * g.gx + g.gy * g.gy;
  if (n2 < TINY * TINY) return null; // parallel planes never meet
  const o = { x: (-g.c * g.gx) / n2, y: (-g.c * g.gy) / n2 };
  const d = { x: -g.gy, y: g.gx };
  let [lo, hi] = [-Infinity, Infinity];
  for (const f of fs) {
    const [v, s] = [heightOnPlane(f, o), f.gx * d.x + f.gy * d.y];
    if (Math.abs(s) < TINY * TINY) {
      if (v > TINY) return null;
    } else if (s > 0) hi = Math.min(hi, -v / s);
    else lo = Math.max(lo, -v / s);
  }
  if (!(hi - lo > 1e-6 / Math.sqrt(n2))) return null;
  const [a, b] = [{ x: o.x + lo * d.x, y: o.y + lo * d.y }, { x: o.x + hi * d.x, y: o.y + hi * d.y }];
  return a.x < b.x - TINY || (Math.abs(a.x - b.x) <= TINY && a.y < b.y) ? [a, b] : [b, a];
}

/**
 * The roof's parts (attic.20): each plane's convex part of the roof's outline, and the creases, each derived from a pair
 * of planes (where they meet, inside the outline, under every third plane), never by matching ring edges. Empty under
 * a flat ceiling or with no walls. Where hips meet before the ridge, the parts are what the planes give.
 */
export function partsOf(roof: Roof, box: Box | null): RoofParts {
  if (roof.shape === "flat" || !box) return { parts: [], creases: [] };
  const slopes = slopesOf(roof, box);
  const outline = outlineOf(roof, box);
  const parts = slopes.flatMap(({ plane, falls }, i) => {
    const ring = tidy(slopes.reduce((r, o, k) => (k === i ? r : clipBelow(r, minus(plane, o.plane))), outline));
    return signedArea(ring) > TINY ? [{ plane, falls, ring }] : [];
  });
  const sides = outline.map((a, i): Plane => { // inside the counter-clockwise outline: left of each edge
    const b = outline[(i + 1) % outline.length] ?? a;
    const d = { x: b.x - a.x, y: b.y - a.y };
    return { c: d.x * a.y - d.y * a.x, gx: d.y, gy: -d.x };
  });
  const creases: Crease[] = [];
  slopes.forEach(({ plane: p }, i) => slopes.forEach(({ plane: q }, j) => {
    if (j <= i) return;
    const line = meeting(p, q, [...sides, ...slopes.filter((_, k) => k !== i && k !== j).map((o) => minus(p, o.plane))]);
    const ridge = Math.abs(p.gx + q.gx) < TINY && Math.abs(p.gy + q.gy) < TINY;
    if (line) creases.push({ a: line[0], b: line[1], kind: ridge ? "ridge" : "hip" });
  }));
  return { parts, creases };
}

/** The roof's parts for this drawing: every read of the roof's top, the 3D slab, the plan and sections (attic.20). */
export const roofParts = memo((doc: Document): RoofParts => partsOf(roofOf(doc), roofBox(doc)));

/**
 * Where a concave roof can be highest over a ring, or along a segment when not `closed`: its corners, where its edges
 * cross a crease and, for a ring, the crease ends inside it. A crease end on an edge needs nothing more: inside the
 * outline three or more creases meet there, so one crosses the edge at an angle and the crossing's tolerance takes it;
 * on the outline it is no higher than the rest of its crease. Exact over the roof's outline; past it, where the creases
 * stop, an edge may read lower than the ceiling on it (nothing stands there).
 */
function peaks(creases: readonly Crease[], ring: readonly Point[], closed: boolean): Point[] {
  const out = [...ring];
  const edges = closed ? ring.length : ring.length - 1;
  for (let i = 0; i < edges; i += 1) {
    const [a, b] = [ring[i], ring[(i + 1) % ring.length]];
    if (!a || !b) continue;
    for (const c of creases) {
      const hit = segmentIntersection(a, b, c.a, c.b);
      if (hit.kind === "point") out.push(hit.point);
    }
  }
  if (closed) for (const c of creases) for (const e of [c.a, c.b]) if (pointInPolygon(e, ring)) out.push(e);
  return out;
}

/** The highest ceiling over a ring, unrounded, from the roof's parts alone: pure, for `solveRoof`. */
function highestOver({ parts, creases }: RoofParts, ring: readonly Point[]): number {
  const planes = parts.map((p) => p.plane);
  return Math.max(...peaks(creases, ring, true).map((p) => lowestOnPlanes(planes, p)));
}

const boxRing = (b: Box): Point[] => [{ x: b.minX, y: b.minY }, { x: b.maxX, y: b.minY }, { x: b.maxX, y: b.maxY }, { x: b.minX, y: b.maxY }];

const mm = (v: number): number => toMm(v) / 1000;

/**
 * Every dormer on this roof, in ID order (dormers.05): none under a flat ceiling or with no walls, and a row with no
 * slope falling its way left out. Read through `dormerViews` in queries/dormers.ts.
 */
export const dormerViews = memo((doc: Document): readonly DormerView[] => {
  const box = roofBox(doc);
  if (roofOf(doc).shape === "flat" || !box) return [];
  const { parts } = roofParts(doc);
  return Object.keys(doc.dormers).sort().flatMap((id) => {
    const row = doc.dormers[id];
    const view = row ? dormerViewOf(row, box, parts) : null;
    return view ? [view] : [];
  });
});

/** The ceiling at a point, unrounded: the roof's planes, or a dormer's over its rectangle (dormers.06); `low` on a cheek. */
function rawAt(doc: Document, p: Point, low: boolean): number {
  const views = dormerViews(doc);
  const planes = roofPlanes(doc);
  return views.length === 0 ? lowestOnPlanes(planes, p) : ceilingWithDormers(views, (q) => lowestOnPlanes(planes, q), p, low);
}

/** The ceiling at a point, unrounded, the lower side on a dormer's cheek: for drawing a wall's top (roofs.29). */
export const ceilingRawAt = (doc: Document, p: Point): number => rawAt(doc, p, true);

/** The ceiling at a point, in whole millimetres (roofs.17), the lower side on a dormer's cheek (dormers.06). */
export function ceilingAtPoint(doc: Document, p: Point): number {
  return mm(rawAt(doc, p, true));
}

/** The ceiling at a point, in whole millimetres, the higher side on a dormer's cheek. */
const highestAtPoint = (doc: Document, p: Point): number => mm(rawAt(doc, p, false));

/** The dormers' extra candidates for an extreme over a ring or along a segment (dormers.06). */
export const dormerCandidates = (doc: Document, ring: readonly Point[], closed: boolean): Point[] => dormerPoints(dormerViews(doc), ring, closed);

/**
 * The high side: a shed's high wall or a gable's ridge, the true top of the slopes over the walls' box, hips included
 * (attic.34): over the box, not the parts, since a shed's part reaches past its high wall; the height itself when flat.
 * The roof's alone: no dormer passes it (dormers.15).
 */
export function highSide(doc: Document): number {
  const roof = roofOf(doc);
  const box = roofBox(doc);
  if (roof.shape === "flat" || !box) return roof.height;
  const planes = roofPlanes(doc);
  return Math.max(...peaks(roofParts(doc).creases, boxRing(box), true).map((p) => mm(lowestOnPlanes(planes, p))));
}

/**
 * The lowest ceiling along a segment: one of its ends, since every roof is concave (roofs.17), or where it crosses a
 * dormer's edge or meets its corner (dormers.06).
 */
export function ceilingAlongSegment(doc: Document, a: Point, b: Point): number {
  return Math.min(...[a, b, ...dormerCandidates(doc, [a, b], false)].map((p) => ceilingAtPoint(doc, p)));
}

/** The lowest ceiling over an opening's span on its wall (roofs.17): the same rule as a segment. */
export const ceilingOverSpan = ceilingAlongSegment;

/** The highest ceiling along a segment over the roof's outline: an end, where it crosses a crease (attic.20) or a dormer's edge. */
export function highestCeilingAlong(doc: Document, a: Point, b: Point): number {
  return Math.max(...[...peaks(roofParts(doc).creases, [a, b], false), ...dormerCandidates(doc, [a, b], false)].map((p) => highestAtPoint(doc, p)));
}

/**
 * The highest ceiling over a footprint within the roof's outline: a corner, a crease crossing it, or a crease's end
 * inside (roofs.17), or a dormer's edge crossing it or corner inside (dormers.06).
 */
export function highestCeilingOver(doc: Document, ring: readonly Point[]): number {
  if (ring.length === 0) return highSide(doc);
  return Math.max(...[...peaks(roofParts(doc).creases, ring, true), ...dormerCandidates(doc, ring, true)].map((p) => highestAtPoint(doc, p)));
}

/** One edit to a slope (roofs.03): the low side, the pitch or the high side; the other value stays or is solved. */
export type RoofEdit = { height: number } | { pitch: number } | { highSide: number };

/**
 * The run the pitch climbs, from the eave to the roof's top over the walls' box, hips included (attic.20): every slope
 * shares the pitch and rises from the same eave at the box's edges, so the top's place depends on neither: it is
 * measured at 45° from an eave at 0.00, whose outline always holds the box (a stored pitch may be 0 under a flat ceiling
 * about to slope, and a raw eave may be negative). Null when flat, with no box, or with no rise.
 */
function effectiveRun(roof: Roof, box: Box | null): number | null {
  if (roof.shape === "flat" || !box) return null;
  const run = highestOver(partsOf({ ...roof, height: 0, pitch: 45 }, box), boxRing(box)) / tanOf(45);
  return run > 0 ? run : null;
}

/**
 * The stored pair after an edit (attic.07, .23): a low side keeps the high side, as `highSide` reads it, and solves the
 * pitch over the effective run, which may come out of range (the command refuses it); a pitch keeps the low side; a
 * high side keeps the low side and solves the pitch. A low side keeps the pitch when flat, with no box or when unchanged
 * (so re-typing it never re-solves through the rounded high side). Null when a high side can't be solved (flat or no
 * box). Pure: it solves for the roof it is given, its ends included.
 */
export function solveRoof(roof: Roof, box: Box | null, edit: RoofEdit): { height: number; pitch: number } | null {
  if ("pitch" in edit) return { height: roof.height, pitch: edit.pitch };
  const run = "height" in edit && edit.height === roof.height ? null : effectiveRun(roof, box);
  if ("height" in edit) {
    if (run === null) return { height: edit.height, pitch: roof.pitch };
    const high = mm(roof.height + tanOf(roof.pitch) * run);
    return { height: edit.height, pitch: degreesOf(Math.atan((high - edit.height) / run)) };
  }
  return run === null ? null : { height: roof.height, pitch: degreesOf(Math.atan((edit.highSide - roof.height) / run)) };
}

/** The roof presets (roofs.04, attic.19, .24): rules of thumb, each a shape, a low side and a pitch. */
export const ROOF_PRESETS = [
  { id: "tinyShed", label: "Tiny house shed", shape: "shed", height: 2.75, pitch: 10 },
  { id: "tinyGable", label: "Tiny house gable", shape: "gable", height: 2.3, pitch: 35 },
  { id: "smallShed", label: "Small home shed", shape: "shed", height: 2.5, pitch: 10 },
  { id: "smallGable", label: "Small home gable", shape: "gable", height: 2.5, pitch: 25 },
  { id: "aFrame", label: "A-frame", shape: "gable", height: 0, pitch: 60 },
] as const satisfies readonly { id: string; label: string; shape: RoofShape; height: number; pitch: number }[];
export type RoofPreset = (typeof ROOF_PRESETS)[number];

/** The preset the roof matches to the shown centimetre and tenth of a degree, or null (as furniture presets, catalog.47). */
export function roofPresetOf(roof: Roof): RoofPreset | null {
  if (roof.shape === "gable" && roof.ends !== "gables") return null; // every preset has gables at both ends; a shed's or flat's stored ends are hidden (attic.24)
  return ROOF_PRESETS.find((p) => p.shape === roof.shape && Math.round(p.height * 100) === Math.round(roof.height * 100) && Math.round(p.pitch * 10) === Math.round(roof.pitch * 10)) ?? null;
}

/** The sides a roof falls toward as the plan names them (roofs.05): no compass, north being a sheet setting. */
export const FALLS_LABELS: Record<Falls, string> = { "-y": "Bottom", "+y": "Top", "-x": "Left", "+x": "Right" };

/** The sides a ridge's start and end face (attic.17), the lower coordinate first: the falls of a hip at each. */
export function ridgeEnds(falls: Falls): readonly [Falls, Falls] {
  return alongY(falls) ? ["-x", "+x"] : ["-y", "+y"];
}

/** A gable's ends as the plan names them (attic.24): "Gables", "Hips", or "Hip on the left" … "Hip on the top". */
export function endsSides(ends: Ends, falls: Falls): string {
  const [start, end] = ridgeEnds(falls);
  switch (ends) {
    case "gables": return "Gables";
    case "hips": return "Hips";
    case "hipStart": return `Hip on the ${FALLS_LABELS[start].toLowerCase()}`;
    case "hipEnd": return `Hip on the ${FALLS_LABELS[end].toLowerCase()}`;
    default: return assertNever(ends);
  }
}
