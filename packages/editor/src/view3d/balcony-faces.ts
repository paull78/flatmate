import { BALCONY_LOWER_SHARE, balconyLines, heightOnPlane, type RoofWindowView } from "@fm/domain";
import type { Point } from "@fm/protocol";
import { ROOF_WINDOW_FRAME } from "../view/roof-layer";
import type { Style3d } from "./style";
import type { Face3d, Point3 } from "./types";

// A balcony roof window drawn open (balconywin.07, AC-09), one pose at any pitch, every angle from the slope: the lower
// sash (BALCONY_LOWER_SHARE of the length) hinged on the low edge and standing upright; the top sash (the rest) hinged
// on the high edge and lying level over the opening; a railing in each side's triangle between the upright sash and the
// slope, its third corner where the sashes meet when closed. Each is a thin framed panel ROOF_WINDOW_FRAME thick, its
// frame that wide, with a pane in the windows' glass in its middle, so it shows from both sides. The lines come from the
// domain (`balconyLines`), as the plan's sash line does.

const OWNER = "roof";
const T = ROOF_WINDOW_FRAME;

const sub = (a: Point3, b: Point3): Point3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const add = (a: Point3, b: Point3): Point3 => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
const scale = (a: Point3, k: number): Point3 => ({ x: a.x * k, y: a.y * k, z: a.z * k });
const dot = (a: Point3, b: Point3): number => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a: Point3, b: Point3): Point3 => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const unit = (a: Point3): Point3 => scale(a, 1 / Math.hypot(a.x, a.y, a.z));
const ORIGIN: Point3 = { x: 0, y: 0, z: 0 };
const at = (ps: readonly Point3[], i: number): Point3 => ps[((i % ps.length) + ps.length) % ps.length] ?? ORIGIN;
const edges = (ps: readonly Point3[]): [Point3, Point3][] => ps.map((a, i): [Point3, Point3] => [a, at(ps, i + 1)]);

/**
 * A convex polygon's ring `d` inside it, in its own plane (n its normal, the polygon counter-clockwise about n): each
 * corner moved along its two sides' inward normals. Null when the ring would turn over, for a polygon thinner than 2d.
 */
function inset(ps: readonly Point3[], n: Point3, d: number): Point3[] | null {
  const inner = ps.map((p, i) => {
    const n0 = cross(n, unit(sub(p, at(ps, i - 1))));
    const n1 = cross(n, unit(sub(at(ps, i + 1), p)));
    return add(p, scale(add(n0, n1), d / (1 + dot(n0, n1))));
  });
  return inner.every((q, i) => dot(sub(at(inner, i + 1), q), sub(at(ps, i + 1), at(ps, i))) > 0) ? inner : null;
}

/** A flat convex polygon as a panel T thick about its plane: a frame T wide on both faces, its edges, a pane between. */
function panel(corners: readonly Point3[], style: Style3d): Face3d[] {
  const [a, b, c] = [at(corners, 0), at(corners, 1), at(corners, 2)];
  const n = unit(cross(sub(b, a), sub(c, a)));
  const front = (p: Point3): Point3 => add(p, scale(n, T / 2));
  const back = (p: Point3): Point3 => sub(p, scale(n, T / 2));
  const face = (points: Point3[], holes: Point3[][] = [], color = style.roofWindowFrame): Face3d => ({ points, holes, color, owner: OWNER });
  const sides = edges(corners).map(([p, q]) => face([back(p), back(q), front(q), front(p)]));
  const inner = inset(corners, n, T);
  if (!inner) return [face(corners.map(front)), face([...corners].reverse().map(back)), ...sides];
  return [
    face(corners.map(front), [[...inner].reverse().map(front)]),
    face([...corners].reverse().map(back), [inner.map(back)]),
    ...sides,
    ...edges(inner).map(([p, q]) => face([back(q), back(p), front(p), front(q)])),
    face(inner, [], style.glass),
    face([...inner].reverse(), [], style.glass),
  ];
}

/** A balcony window's two open sashes and two railings on a slab `thickness` thick; none for a plain window. */
export function balconyFaces(v: RoofWindowView, thickness: number, style: Style3d): Face3d[] {
  const lines = balconyLines(v);
  if (!lines) return [];
  const top = (p: Point): Point3 => ({ x: p.x, y: p.y, z: heightOnPlane(v.plane, p) + thickness });
  const [lowA, lowB] = [top(lines.low[0]), top(lines.low[1])];
  const [highA, highB] = [top(lines.high[0]), top(lines.high[1])];
  const [meetA, meetB] = [top(lines.meet[0]), top(lines.meet[1])];
  const lower = BALCONY_LOWER_SHARE * v.l;
  const upright = { x: 0, y: 0, z: lower };
  const downhill = scale(unit({ ...sub(lowA, highA), z: 0 }), v.l - lower);
  return [
    ...panel([lowA, lowB, add(lowB, upright), add(lowA, upright)], style),
    ...panel([highA, highB, add(highB, downhill), add(highA, downhill)], style),
    ...panel([lowA, meetA, add(lowA, upright)], style),
    ...panel([lowB, meetB, add(lowB, upright)], style),
  ];
}
