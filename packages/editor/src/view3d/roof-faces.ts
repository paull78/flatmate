import { ROOF_THICKNESS, boxOf, dormerViews, heightOnPlane, lowestOnPlanes, outsideOf, roofCovering, roofOf, roofOutline, roofParts, roofWindowViews, slabEdges, slabFills } from "@fm/domain";
import type { Box, Crease, Document, DormerView, Finish, FrameRect, Plane, RoofWindowView } from "@fm/domain";
import { finishGeometry, patternShows } from "../view/finish/geometry";
import { MIN_SPACING_3D } from "./pattern-faces";
import type { Point } from "@fm/protocol";
import { sideShade } from "./prism";
import { finishShades, type Style3d } from "./style";
import type { Face3d, Line3d, Point3 } from "./types";
import { clippedPieces, pieceEdges, type RoofEdge, type RoofPiece } from "./roof-cut";
import { roofWindowFaces } from "./roof-window-faces";
import { cheekFaces, dormerHole, dormerSlabRing, trimmedEdge } from "./dormer-faces";

// The roof slab (roofs.13), drawn when this viewer's Roof switch is on: one slab per roof part (attic.20), its underside
// on the part's plane and its top ROOF_THICKNESS above; parts meet at the creases (a ridge, a hip), where no side is
// drawn. Wound from outside like every solid (real3d.09).

/** The slab's thickness, measured up: a drawing value, not a build-up. */
const OWNER = "roof";
const EPS = 1e-9;
const ON = 1e-6; // an edge this close to a crease is on it
const SAME = 1e-3; // a slab edge within a millimetre of a window's side is on it, as slabFills snaps (stairwell.15)

/** Whether a point lies within ON of the line through a crease. */
function onLine(c: Crease, p: Point): boolean {
  const d = { x: c.b.x - c.a.x, y: c.b.y - c.a.y };
  const len = Math.hypot(d.x, d.y);
  return len >= EPS && Math.abs((p.x - c.a.x) * d.y - (p.y - c.a.y) * d.x) / len <= ON;
}

/**
 * Whether a slab edge lies on a crease (both ends on its line), so no side stands there. No extent test: the parts are
 * convex and the creases run to the outline's corners, so a part's edge on a crease's line lies within the crease.
 */
const onCrease = (creases: readonly Crease[]) => (a: Point, b: Point): boolean =>
  creases.some((c) => onLine(c, a) && onLine(c, b));

const ccw = (ring: readonly Point[]): Point[] => {
  const a = ring.reduce((s, p, i) => { const n = ring[(i + 1) % ring.length] ?? p; return s + p.x * n.y - n.x * p.y; }, 0);
  return a >= 0 ? [...ring] : [...ring].reverse();
};

/**
 * The covering's pattern on a slab's top (surfaces step 12): laid in the plane's own frame, u along the eave from the
 * part's lowest-left corner and v up the slope in true length from the eave, so courses keep their size on any pitch
 * (angle 0 along the eave, 90 down the slope); lifted `patternLift` above the top.
 */
function topPattern(ring: readonly Point[], q: Plane, covering: Finish, style: Style3d, holes: readonly (readonly Point[])[] = [], origin: readonly Point[] = ring): { lines: Line3d[]; shapes: Face3d[] } {
  const g = Math.hypot(q.gx, q.gy);
  if (g < EPS) return { lines: [], shapes: [] };
  const up = { x: q.gx / g, y: q.gy / g }; // up the slope, in plan
  // Along the eave, the same way on every slope (+x, else +y), so a gable's two slopes lay their seams in line from the
  // box's lower left.
  const across = { x: up.y, y: -up.x };
  const eave = across.x > EPS || (Math.abs(across.x) <= EPS && across.y > 0) ? across : { x: -across.x, y: -across.y };
  const stretch = Math.sqrt(1 + g * g); // a plan step up the slope is this much longer on the roof
  // From the part's corner, not a piece's, so a slope cut round a window keeps one pattern (roofwin.16).
  const [u0, v0] = [Math.min(...origin.map((p) => p.x * eave.x + p.y * eave.y)), Math.min(...origin.map((p) => p.x * up.x + p.y * up.y))];
  const toUV = (p: Point): Point => ({ x: p.x * eave.x + p.y * eave.y - u0, y: (p.x * up.x + p.y * up.y - v0) * stretch });
  const geometry = finishGeometry(ring.map(toUV), holes.map((h) => h.map(toUV)), covering);
  if (geometry.tooFine || !patternShows(geometry, MIN_SPACING_3D)) return { lines: [], shapes: [] };
  const world = (t: Point): Point3 => {
    const [s, r] = [t.x + u0, t.y / stretch + v0];
    const p = { x: eave.x * s + up.x * r, y: eave.y * s + up.y * r };
    return { ...p, z: heightOnPlane(q, p) + ROOF_THICKNESS + style.patternLift };
  };
  const lines = geometry.lines.map((l): Line3d => ({ a: world(l.a), b: world(l.b), color: l.color }));
  const shapes = geometry.shapes.map((s): Face3d => ({ points: ccw(s.points.map((p) => ({ x: world(p).x, y: world(p).y }))).map((p) => ({ ...p, z: heightOnPlane(q, p) + ROOF_THICKNESS + style.patternLift })), holes: [], color: s.color, owner: OWNER, outline: false }));
  return { lines, shapes };
}

function slab(part: readonly Point[], q: Plane, crease: (a: Point, b: Point) => boolean, style: Style3d, covering: Finish | null): Face3d[] {
  const ring = ccw(part);
  if (ring.length < 3) return [];
  const under = (p: Point): Point3 => ({ x: p.x, y: p.y, z: heightOnPlane(q, p) });
  const over = (p: Point): Point3 => ({ x: p.x, y: p.y, z: heightOnPlane(q, p) + ROOF_THICKNESS });
  const shades = covering ? finishShades(covering.colour) : style.roof; // the top and edges in the covering (surfaces step 12)
  const pattern = covering ? topPattern(ring, q, covering, style) : { lines: [], shapes: [] };
  const top: Face3d = { points: ring.map(over), holes: [], color: shades.top, owner: OWNER };
  const faces: Face3d[] = [
    pattern.lines.length > 0 ? { ...top, lines: pattern.lines } : top,
    ...pattern.shapes,
    { points: [...ring].reverse().map(under), holes: [], color: style.roof.shaded, owner: OWNER },
  ];
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length] ?? a;
    if (Math.hypot(b.x - a.x, b.y - a.y) < EPS || crease(a, b)) return;
    const n = { x: (b.y - a.y), y: -(b.x - a.x) }; // outward for a counter-clockwise ring
    faces.push({ points: [under(a), under(b), over(b), over(a)], holes: [], color: sideShade(n, shades), owner: OWNER });
  });
  return faces;
}

/** Whether a slab edge lies on a side of a window's rectangle (a hole's or a notch's): the frame lines it there. */
function onWindowSide(a: Point, b: Point, windows: readonly RoofWindowView[]): boolean {
  const near = (u: number, v: number): boolean => Math.abs(u - v) <= SAME;
  return windows.some(({ rect: r }) => {
    const within = [a, b].every((p) => p.x >= r.minX - SAME && p.x <= r.maxX + SAME && p.y >= r.minY - SAME && p.y <= r.maxY + SAME);
    return within && ([r.minX, r.maxX].some((x) => near(a.x, x) && near(b.x, x)) || [r.minY, r.maxY].some((y) => near(a.y, y) && near(b.y, y)));
  });
}

/** Whether a part is its own bounding rectangle: a shed, a gable's long slope with Gables. */
function isBox(part: readonly Point[]): boolean {
  const xs = part.map((p) => p.x);
  const ys = part.map((p) => p.y);
  const box = (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys));
  const area = Math.abs(part.reduce((s, p, i) => { const n = part[(i + 1) % part.length] ?? p; return s + p.x * n.y - n.x * p.y; }, 0)) / 2;
  return Math.abs(box - area) <= EPS * Math.max(1, box);
}

/** A rectangular part's pieces and boundary: the decks' slabFills and slabEdges over it, the cuts as holes. */
function boxCut(part: readonly Point[], cuts: readonly Box[]): { fills: RoofPiece[]; edges: RoofEdge[] } {
  const xs = part.map((p) => p.x);
  const ys = part.map((p) => p.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const c = { x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
  const holes: FrameRect[] = cuts.map((r) => ({ x0: r.minX - c.x, y0: r.minY - c.y, x1: r.maxX - c.x, y1: r.maxY - c.y }));
  const back = (p: Point): Point => ({ x: p.x + c.x, y: p.y + c.y });
  return {
    fills: slabFills(x1 - x0, y1 - y0, holes).map((f) => ({ ring: f.ring.map(back), holes: f.holes.map((h) => h.map(back)) })),
    edges: slabEdges(x1 - x0, y1 - y0, holes).map((e) => ({ a: back(e.a), b: back(e.b), normal: e.normal })),
  };
}

/**
 * A slope's slab cut round its windows (roofwin.16): its pieces with their holes, one top and one underside face each,
 * and no outline runs across the top (the roof gets no seam pass, roofwin.22). A rectangular part is cut as a deck's
 * slab; any other (a hipped end, a long slope beside a hip) by roof-cut.ts, a window touching a hip leaving a notch.
 * Sides on every boundary edge but the creases and the windows' sides, which the frames line.
 */
function cutSlab(part: readonly Point[], q: Plane, crease: (a: Point, b: Point) => boolean, style: Style3d, covering: Finish | null, windows: readonly RoofWindowView[], dormers: readonly DormerView[], outline: readonly Point[]): Face3d[] {
  const cuts = [...windows.map((v) => v.rect), ...dormers.map((v) => dormerHole(v, outline))];
  const rects = dormers.map((v) => boxOf(v.rect));
  const { fills, edges } = isBox(part) ? boxCut(part, cuts) : (() => {
    const pieces = clippedPieces(ccw(part), cuts);
    return { fills: pieces, edges: pieceEdges(pieces) };
  })();
  const under = (p: Point): Point3 => ({ x: p.x, y: p.y, z: heightOnPlane(q, p) });
  const over = (p: Point): Point3 => ({ x: p.x, y: p.y, z: heightOnPlane(q, p) + ROOF_THICKNESS });
  const shades = covering ? finishShades(covering.colour) : style.roof;
  const faces: Face3d[] = fills.flatMap((fill) => {
    const pattern = covering ? topPattern(fill.ring, q, covering, style, fill.holes, part) : { lines: [], shapes: [] };
    const top: Face3d = { points: fill.ring.map(over), holes: fill.holes.map((h) => h.map(over)), color: shades.top, owner: OWNER };
    return [
      pattern.lines.length > 0 ? { ...top, lines: pattern.lines } : top,
      ...pattern.shapes,
      { points: [...fill.ring].reverse().map(under), holes: fill.holes.map((h) => [...h].reverse().map(under)), color: style.roof.shaded, owner: OWNER },
    ];
  });
  for (const edge of edges) {
    if (crease(edge.a, edge.b) || onWindowSide(edge.a, edge.b, windows)) continue;
    for (const [a, b] of trimmedEdge(edge.a, edge.b, rects, SAME)) { // a dormer's cheeks and slab close its sides (dormers.12)
      if (Math.hypot(b.x - a.x, b.y - a.y) >= EPS) faces.push({ points: [under(a), under(b), over(b), over(a)], holes: [], color: sideShade(edge.normal, shades), owner: OWNER });
    }
  }
  return [...faces, ...windows.flatMap((v) => roofWindowFaces(v, ROOF_THICKNESS, style))];
}

/**
 * The roof's faces, or none under a flat ceiling or with no floor walls; with `finishes` (the viewer's switch, as for
 * floors and walls, surfaces.19) its covering on the top and edges.
 */
export function roofFaces(doc: Document, style: Style3d, finishes: boolean): Face3d[] {
  if (roofOf(doc).shape === "flat") return [];
  const { parts, creases } = roofParts(doc);
  if (parts.length === 0) return [];
  const covering = finishes ? roofCovering(doc) : null;
  const crease = onCrease(creases);
  // Each window on the slope it keeps (attic.30): I28 refuses one whose slope has no part. A slope with none keeps the
  // plain slab.
  const windows = roofWindowViews(doc);
  const dormers = dormerViews(doc); // each cuts its slope and adds its own slab and cheeks (dormers.12)
  const outline = roofOutline(doc);
  const faces = parts.flatMap(({ plane: q, falls, ring }) => {
    const own = windows.filter((v) => v.slope === falls);
    const cut = dormers.filter((v) => v.falls === falls);
    return own.length === 0 && cut.length === 0 ? slab(ring, q, crease, style, covering) : cutSlab(ring, q, crease, style, covering, own, cut, outline);
  });
  const overhang = roofOf(doc).overhang;
  const outside = finishes ? (outsideOf(doc)?.finish ?? null) : null;
  faces.push(...dormers.flatMap((v) => [...slab(dormerSlabRing(v, overhang), v.plane, onBack(v), style, covering), ...cheekFaces(v, style, outside)]));
  // Each crease once, in the shaded colour and lifted as the covering's pattern is: the faces' outlines are in `edge`, nearly
  // the roof's own grey, so a ridge or hip between two tops would otherwise read as nothing (attic.57).
  const colour = (covering ? finishShades(covering.colour) : style.roof).shaded;
  const top = (p: Point): Point3 => ({ x: p.x, y: p.y, z: lowestOnPlanes(parts.map((x) => x.plane), p) + ROOF_THICKNESS + style.patternLift });
  const lines = creases.map((c): Line3d => ({ a: top(c.a), b: top(c.b), color: colour }));
  const [first, ...rest] = faces;
  return first && lines.length > 0 ? [{ ...first, lines: [...(first.lines ?? []), ...lines] }, ...rest] : faces;
}

/** Whether a dormer slab's edge lies on its back, where it meets the slope: no side stands there. */
const onBack = (v: DormerView) => (a: Point, b: Point): boolean => {
  const [b1, b0] = [v.rect[2], v.rect[3]];
  if (!b1 || !b0) return false;
  const d = { x: b1.x - b0.x, y: b1.y - b0.y };
  const len = Math.hypot(d.x, d.y) || 1;
  return [a, b].every((p) => Math.abs((p.x - b0.x) * d.y - (p.y - b0.y) * d.x) / len <= ON);
};
