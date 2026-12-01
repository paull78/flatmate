import type { Point } from "@fm/protocol";
import { ccw, prism, sideShade } from "./prism";
import { STYLE_3D, type Style3d } from "./style";
import type { Face3d, WallItem } from "./types";
import { bandFaces, bandShades, isLongSide, sideBands } from "./wall-faces";
import type { SideFrame } from "./wall-pattern";

// A wall's joint caps (studio.10, spec finishes): each its share of the joint as a prism from the shorter wall's top
// to this wall's. A cap face lying in one of its owner's long sides continues that side, so it shows what the side
// shows at its heights, band by band; the cap's other faces and its top stay plain.
//
//    owner's side   cap   other half         (seen from the room, the partition below the cap)
//   ┌────────────┬─────┬────────────┐
//   │  finish    │  ←  │  its own   │  the cap face takes the owner side's bands
//   │            ├─────┤            │  2.03: the partition's top
//   │            │     │            │

const EPS = 1e-9;

/** A long side: its plane (outward normal, offset along it) and its frame from end to end, as its own face is laid. */
type Side = { n: Point; d: number; frame: SideFrame; len: number };

/** The owner's long sides, from its outline as `prism` winds it. */
function longSides(item: WallItem): Side[] {
  const r = ccw(item.outline);
  return r.flatMap((a, i) => {
    const b = r[(i + 1) % r.length] ?? a;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < EPS) return [];
    const n = { x: (b.y - a.y) / len, y: -(b.x - a.x) / len };
    const frame: SideFrame = { origin: a, along: { x: (b.x - a.x) / len, y: (b.y - a.y) / len }, n };
    return isLongSide(item, n) ? [{ n, d: n.x * a.x + n.y * a.y, frame, len }] : [];
  });
}

/** The long side `face` lies in, if any: a side face (four corners, a level bottom edge) in that side's plane. */
function sideOf(face: Face3d, sides: readonly Side[]): Side | null {
  const [p, q] = face.points;
  if (!p || !q || face.points.length !== 4 || Math.abs(p.z - q.z) > EPS) return null;
  const len = Math.hypot(q.x - p.x, q.y - p.y);
  if (len < EPS) return null;
  const n = { x: (q.y - p.y) / len, y: -(q.x - p.x) / len };
  return sides.find((s) => s.n.x * n.x + s.n.y * n.y > 1 - 1e-6 && face.points.every((pt) => Math.abs(s.n.x * pt.x + s.n.y * pt.y - s.d) < 1e-6)) ?? null;
}

/**
 * A cap face in the owner's side, cut into that side's bands between `bottom` and `top`, each in its shade, its pattern
 * laid in the side's own frame from the side's left end (its `span`), so the joints run on from the side.
 */
function inBands(owner: string, face: Face3d, side: Side, item: WallItem, bottom: number, top: number, style: Style3d): Face3d[] {
  const [p, q] = face.points;
  if (!p || !q) return [face];
  const { origin, along } = side.frame;
  const sOf = (pt: Point): number => (pt.x - origin.x) * along.x + (pt.y - origin.y) * along.y;
  return sideBands(item, side.n).flatMap((band) => {
    const [lo, hi] = [Math.max(band.lo, bottom), Math.min(band.hi, top)];
    if (hi - lo < EPS) return [];
    const quad = { ...face, points: [{ ...p, z: lo }, { ...q, z: lo }, { ...q, z: hi }, { ...p, z: hi }], color: sideShade(side.n, bandShades(band, style)) };
    const region = { ring: [[sOf(p), lo], [sOf(q), lo], [sOf(q), hi], [sOf(p), hi]] as const, holes: [], span: [0, side.len] as const };
    return bandFaces(owner, item, quad, band, side.frame, region, style);
  });
}

/** A wall's joint caps, the faces in its long sides in their finishes. */
export function capFaces(owner: string, item: WallItem, style: Style3d = STYLE_3D): Face3d[] {
  const sides = item.sides ? longSides(item) : [];
  return item.caps.flatMap((cap) => prism(owner, cap.ring, cap.bottom, item.top, style.wall).flatMap((face) => {
    const side = sides.length > 0 ? sideOf(face, sides) : null;
    return side ? inBands(owner, face, side, item, cap.bottom, item.top, style) : [face];
  }));
}
