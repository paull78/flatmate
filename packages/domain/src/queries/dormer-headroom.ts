import type { Point } from "@fm/protocol";
import { clipHalfPlane, convexIntersection, cross, distance, inConvex, signedArea, sub } from "../geometry";
import type { DormerView } from "../dormer-geometry";
import { heightOnPlane, lowestOnPlanes } from "../planes";
import { dormerCandidates, dormerViews, roofOf, roofPlanes } from "../roof";
import type { Document } from "../model";

// Headroom with dormers (dormers.11): where the ceiling is at least z is the main roof's convex region plus each
// dormer's convex piece, its rectangle where its plane is at least z (the dormer's plane is the ceiling over its whole
// rectangle and at least the main slope there, so main ∩ rectangle lies in its piece). The plan's lines are the union's
// edges on the roof: the main lines outside the rectangles, each piece's own z line, and the stretches of its cheeks
// where it is above z and the main slope below. Convex clips only, no polygon library. Only read with dormers: a
// drawing without them keeps the main region's rules exactly.

/** Metres: consecutive points this close are one (clipHalfPlane pushes a vertex on the line twice). */
const SAME_POINT = 1e-9;
/** Metres: a ceiling this near z is at z, as the main region's. */
const SAME_HEIGHT = 1e-9;
/** Metres on the plan: an edge within this of a region or a rectangle lies on it. */
const ON = 1e-6;

const tanOf = (deg: number): number => Math.tan((deg * Math.PI) / 180);

export function withoutRepeats(ring: readonly Point[]): Point[] {
  const out: Point[] = [];
  for (const p of ring) {
    const last = out[out.length - 1];
    if (!last || distance(p, last) > SAME_POINT) out.push(p);
  }
  const [first, last] = [out[0], out[out.length - 1]];
  if (first && last && out.length > 1 && distance(first, last) <= SAME_POINT) out.pop();
  return out;
}

/** A dormer's piece at z: its rectangle where its plane is at least z, or null. */
export function dormerPiece(v: DormerView, z: number): Point[] | null {
  const q = v.plane;
  const g2 = q.gx * q.gx + q.gy * q.gy;
  if (g2 === 0) return q.c >= z - SAME_HEIGHT ? [...v.rect] : null;
  const a = { x: (q.gx * (z - q.c)) / g2, y: (q.gy * (z - q.c)) / g2 }; // on the plane's z line
  const ring = withoutRepeats(clipHalfPlane(v.rect, a, { x: a.x + q.gy, y: a.y - q.gx })); // its left points up the plane
  return ring.length < 3 || Math.abs(signedArea(ring)) <= SAME_POINT ? null : ring;
}

/** Every dormer's piece at z. */
export const dormerPieces = (doc: Document, z: number): Point[][] => dormerViews(doc).flatMap((v) => { const piece = dormerPiece(v, z); return piece ? [piece] : []; });

/** The parts of a→b not within `tol` of a convex ring (either winding): none, one or two. */
function outside(a: Point, b: Point, ring: readonly Point[], tol: number): [Point, Point][] {
  const sign = signedArea(ring) < 0 ? -1 : 1;
  let [lo, hi] = [0, 1];
  for (let i = 0; i < ring.length && lo <= hi; i++) {
    const p = ring[i];
    const q = ring[(i + 1) % ring.length];
    if (!p || !q || distance(p, q) === 0) continue;
    const side = (r: Point): number => (sign * cross(sub(q, p), sub(r, p))) / distance(p, q) + tol; // ≥ 0 inside
    const [fa, fb] = [side(a), side(b)];
    if (fa < 0 && fb < 0) return [[a, b]];
    if (fa < 0) lo = Math.max(lo, fa / (fa - fb));
    else if (fb < 0) hi = Math.min(hi, fa / (fa - fb));
  }
  if (lo > hi) return [[a, b]];
  const at = (t: number): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  const parts: [Point, Point][] = [];
  if (lo * distance(a, b) > ON) parts.push([a, at(lo)]);
  if ((1 - hi) * distance(a, b) > ON) parts.push([at(hi), b]);
  return parts;
}

const minus = (segs: [Point, Point][], ring: readonly Point[], tol: number): [Point, Point][] => segs.flatMap(([a, b]) => outside(a, b, ring, tol));

/** Whether p lies on the line through a dormer's front. */
function onFront(v: DormerView, p: Point): boolean {
  const [a, b] = v.front;
  return Math.abs(cross(sub(b, a), sub(p, a))) / distance(a, b) <= ON;
}

/** The union's edges on the roof at z, from the main region and its edges on the roof. */
export function edgesWithDormers(doc: Document, main: Point[] | null, mainEdges: [Point, Point][], z: number): [Point, Point][] {
  const views = dormerViews(doc);
  let out = mainEdges;
  for (const v of views) out = minus(out, v.rect, 0); // under a dormer the ceiling is its plane
  const pieces = views.map((v) => dormerPiece(v, z));
  views.forEach((v, i) => {
    const piece = pieces[i];
    if (!piece) return;
    piece.forEach((p, k) => {
      const q = piece[(k + 1) % piece.length];
      if (!q) return;
      const onLine = (r: Point): boolean => Math.abs(heightOnPlane(v.plane, r) - z) <= ON;
      if (onLine(p) && onLine(q) && (v.plane.gx !== 0 || v.plane.gy !== 0)) return void out.push([p, q]); // its own line
      if (onFront(v, p) && onFront(v, q)) return; // the box's side
      let stretch: [Point, Point][] = [[p, q]]; // a cheek or the back: a line where the main side is below z
      if (main) stretch = minus(stretch, main, ON);
      pieces.forEach((other, j) => void (other && j !== i && (stretch = minus(stretch, other, ON))));
      out.push(...stretch);
    });
  });
  return out;
}

const clippedArea = (ring: readonly Point[], region: readonly Point[]): number => Math.abs(signedArea(convexIntersection(ring, region)));

/** A ring's area where the ceiling is at least z: in the main region but no rectangle, or in a piece. */
export function areaWithDormers(doc: Document, ring: readonly Point[], main: Point[] | null, z: number): number {
  const inMain = main ? convexIntersection(ring, main) : [];
  return dormerViews(doc).reduce((sum, v) => {
    const piece = dormerPiece(v, z);
    return sum - (inMain.length > 2 ? clippedArea(inMain, v.rect) : 0) + (piece ? clippedArea(ring, piece) : 0);
  }, inMain.length > 2 ? Math.abs(signedArea(inMain)) : 0);
}

/** Whether the ceiling is at least h over the whole ring: at its corners, its crossings with the rectangles' edges and the rectangles' corners in it. */
export function wholeAbove(doc: Document, ring: readonly Point[], h: number, at: (p: Point) => number): boolean {
  return [...ring, ...dormerCandidates(doc, ring, true)].every((p) => at(p) >= h - SAME_HEIGHT);
}

/**
 * Whether some of a convex quad lies where the ceiling is lower than z, a point `tol` past its line counting as on it:
 * the main slope over the quad outside every rectangle, each dormer's plane over the quad inside it. Both are concave
 * there, so their corners decide: the quad's, its crossings with the rectangles' edges, the rectangles' corners in it.
 */
export function lowWithDormers(doc: Document, quad: readonly Point[], z: number, tol: number): boolean {
  const views = dormerViews(doc);
  const planes = roofPlanes(doc);
  const mainAt = (p: Point): number => lowestOnPlanes(planes, p);
  const mainTol = tol * tanOf(roofOf(doc).pitch) + SAME_HEIGHT;
  const pokesOut = views.map((v) => quad.some((q) => !inConvex(q, v.rect, tol)));
  return [...quad, ...dormerCandidates(doc, quad, true)].some((p) => {
    const inside = views.flatMap((v, i) => (inConvex(p, v.rect, tol) ? [{ v, i }] : []));
    if (inside.some(({ v }) => heightOnPlane(v.plane, p) < z - tol * tanOf(v.pitch) - SAME_HEIGHT)) return true;
    const mainSide = inside.every(({ v, i }) => !inConvex(p, v.rect, -tol) && pokesOut[i]); // on a cheek with the quad past it
    return mainSide && mainAt(p) < z - mainTol;
  });
}
