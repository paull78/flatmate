import { heightOnPlane, roofWindowType, type RoofWindowView } from "@fm/domain";
import { balconyFaces } from "./balcony-faces";
import type { Point } from "@fm/protocol";
import { ROOF_WINDOW_FRAME } from "../view/roof-layer";
import type { Style3d } from "./style";
import type { Face3d, Point3 } from "./types";

// A roof window in 3D (roofwin.07, .16, .22): a frame ROOF_WINDOW_FRAME wide lining the cut through the slab, as a ring
// from the window's rectangle to one the frame's width inside, from the slab's underside to its top; and an opaque pane
// in the windows' glass a little below the top, inside the frame. The ring's outer faces stand where the slab draws no
// side: in a hole they face into the slab, and where a window is flush with the slab's edge (no overhang) they close the
// notch, so nothing shows through from outside.

const OWNER = "roof";
/** The pane's depth below the slab's top: clear of the frame's top, so they never tie. */
const PANE_DROP = 0.03;

type Rect = { minX: number; minY: number; maxX: number; maxY: number };
const ring = (r: Rect): Point[] => [{ x: r.minX, y: r.minY }, { x: r.maxX, y: r.minY }, { x: r.maxX, y: r.maxY }, { x: r.minX, y: r.maxY }];
const edges = (ps: readonly Point[]): [Point, Point][] => ps.map((a, i): [Point, Point] => [a, ps[(i + 1) % ps.length] ?? a]);

/** One window's frame and pane on its slope's slab of `thickness`. */
export function roofWindowFaces(v: RoofWindowView, thickness: number, style: Style3d): Face3d[] {
  const under = (p: Point): Point3 => ({ x: p.x, y: p.y, z: heightOnPlane(v.plane, p) });
  const over = (p: Point): Point3 => ({ x: p.x, y: p.y, z: heightOnPlane(v.plane, p) + thickness });
  const f = ROOF_WINDOW_FRAME;
  const outer = ring(v.rect);
  const inner = ring({ minX: v.rect.minX + f, minY: v.rect.minY + f, maxX: v.rect.maxX - f, maxY: v.rect.maxY - f });
  const color = style.roofWindowFrame;
  const face = (points: Point3[], holes: Point3[][] = []): Face3d => ({ points, holes, color, owner: OWNER });
  const frame = [
    face(outer.map(over), [[...inner].reverse().map(over)]), // the frame's top
    face([...outer].reverse().map(under), [inner.map(under)]), // its underside
    ...edges(outer).map(([a, b]) => face([under(a), under(b), over(b), over(a)])), // outward, into the slab or out of a notch
    ...edges(inner).map(([a, b]) => face([under(b), under(a), over(a), over(b)])), // inward, into the opening
  ];
  // A balcony window is drawn open (balconywin.07): its sashes and railings in place of the pane.
  if (roofWindowType(v) === "balcony") return [...frame, ...balconyFaces(v, thickness, style)];
  return [...frame, { points: inner.map((p) => ({ ...over(p), z: over(p).z - PANE_DROP })), holes: [], color: style.glass, owner: OWNER }];
}
