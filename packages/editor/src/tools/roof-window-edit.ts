import { ROOF_WINDOW_SIZES, add, dot, floorWallBodies, roofBox, roofWindowType, roofWindowCandidate, roofWindowView, roofWindowViews, roundMm, scale, type Document, type ResizeSide, type RoofWindowView, type Falls } from "@fm/domain";
import type { Point } from "@fm/protocol";
import { sideOf, widthSide } from "../snapping/resize";
import { pullToLine } from "./pull-line";
import type { DragTry } from "./types";

// Editing a roof window on the canvas (roofwin.09, .12), as a hole is edited: a drag moves its centre by the snap step's
// delta, then snapRoofWindowAt puts a side within the tolerance on the walls' box's edge or another window's side,
// never on the ridge (a window there would block every outward move of that slope's walls); a side grip moves that side
// with the opposite one fixed, landing on the same lines, else to the centimetre, never under 0.30 m. Every rectangle
// is axis-aligned on the plan (`falls` is a side); along the slope the plan size is the true length / stretch.

type Rect = { minX: number; minY: number; maxX: number; maxY: number };
const roundCm = (v: number): number => Math.round(v * 100) / 100;
const ring = (r: Rect): Point[] => [{ x: r.minX, y: r.minY }, { x: r.maxX, y: r.minY }, { x: r.maxX, y: r.maxY }, { x: r.minX, y: r.maxY }];

/** Whether the slope runs along y: its plan y size is the length, its x size the width. */
const alongY = (v: Pick<RoofWindowView, "slope">): boolean => v.slope === "-y" || v.slope === "+y";

/** The lines a roof window's sides land on: the walls' box's edges and the other windows' sides. */
function lines(doc: Document, skip: string | null): { xs: number[]; ys: number[] } {
  const box = roofBox(doc);
  const others = roofWindowViews(doc).filter((v) => v.id !== skip);
  return {
    xs: [...(box ? [box.minX, box.maxX] : []), ...others.flatMap((v) => [v.rect.minX, v.rect.maxX])],
    ys: [...(box ? [box.minY, box.maxY] : []), ...others.flatMap((v) => [v.rect.minY, v.rect.maxY])],
  };
}

/**
 * A roof window's centre `at`, its plan half-sizes from `v`, moved on each axis so that the side nearer a line, within
 * `tol` metres, lies on it; `at` as given when nothing is near, or with `tol` 0 (Ctrl). `skip`: the window being moved.
 * A balcony window's low side then leaves any wall body it ends on (`offWalls`).
 */
export function snapRoofWindowAt(doc: Document, skip: string | null, at: Point, v: Pick<RoofWindowView, "rect" | "slope" | "type">, tol: number): Point {
  if (tol <= 0) return at;
  const half = halfOf(v);
  const { xs, ys } = lines(doc, skip);
  const snapped = { x: roundMm(pullToLine(at.x, half.x, xs, tol)), y: roundMm(pullToLine(at.y, half.y, ys, tol)) };
  return roofWindowType(v) === "balcony" ? offWalls(doc, snapped, half, v.slope) : snapped;
}

/** Below this a side touches a face rather than lying inside the body; within EDGE past the outer face it is on it, as I28 reads a side less than 1 mm past an edge. */
const TOUCH = 1e-6;
const EDGE = 0.001;

/**
 * A balcony window's centre moved so its low side lies on no floor wall's body that crosses its fall under its width
 * (balconywin.28, AC-13): such a side moves to the body's face on the window's high side, the room side, rounded to
 * the millimetre away from the wall, so its clear zone never starts in a wall. Repeated for walls side by side.
 */
function offWalls(doc: Document, at: Point, half: Point, slope: Falls): Point {
  const axis = slope === "-y" || slope === "+y" ? "y" : "x";
  const other = axis === "y" ? "x" : "y";
  const up = slope === "-y" || slope === "-x" ? 1 : -1; // uphill along the axis
  const bodies = [...floorWallBodies(doc).values()].map((q) => ({
    lo: Math.min(...q.map((p) => p[axis])), hi: Math.max(...q.map((p) => p[axis])),
    from: Math.min(...q.map((p) => p[other])), to: Math.max(...q.map((p) => p[other])),
  })).filter((b) => b.to - b.from > b.hi - b.lo && b.from < at[other] + half[other] - TOUCH && b.to > at[other] - half[other] + TOUCH);
  let centre = at[axis];
  for (let moved = true; moved;) {
    const low = centre - up * half[axis];
    const on = bodies.find((b) => (up > 0 ? low >= b.lo - EDGE && low < b.hi - TOUCH : low <= b.hi + EDGE && low > b.lo + TOUCH));
    moved = on !== undefined;
    if (on) centre = up > 0 ? Math.ceil((on.hi + half[axis]) * 1000 - TOUCH) / 1000 : Math.floor((on.lo - half[axis]) * 1000 + TOUCH) / 1000;
  }
  return axis === "y" ? { x: at.x, y: centre } : { x: centre, y: at.y };
}

/** A view's plan half-sizes. */
export const halfOf = (v: Pick<RoofWindowView, "rect">): Point => ({ x: (v.rect.maxX - v.rect.minX) / 2, y: (v.rect.maxY - v.rect.minY) / 2 });

/** A roof window side's middle and outward normal on the plan. */
export function roofWindowSide(v: Pick<RoofWindowView, "rect">, side: ResizeSide): { mid: Point; normal: Point } | null {
  return sideOf(ring(v.rect), side);
}

/**
 * The window a side grip dragged by `drag` (plan) leaves: its new centre, width and length. The side lands on a line
 * within `tol`, else its size is to the centimetre (the true length along the slope); never under 0.30 m. The opposite
 * side stays. Null for a gone window.
 */
export function roofWindowResize(doc: Document, v: RoofWindowView, side: ResizeSide, drag: Point, tol: number): { at: Point; w: number; l: number } | null {
  const s = roofWindowSide(v, side);
  if (!s) return null;
  const onX = widthSide(side); // left and right are the plan's x sides
  const planWas = onX ? v.rect.maxX - v.rect.minX : v.rect.maxY - v.rect.minY;
  const along = onX !== alongY(v); // this side's axis runs along the slope
  const raw = planWas + dot(drag, s.normal);
  const moved = (onX ? s.mid.x : s.mid.y) + raw - planWas;
  const { xs, ys } = lines(doc, v.id);
  const near = tol > 0 ? (onX ? xs : ys).filter((l) => Math.abs(l - moved) <= tol).sort((a, b) => Math.abs(a - moved) - Math.abs(b - moved))[0] : undefined;
  const planRaw = near === undefined ? raw : raw + (near - moved);
  const min = along ? ROOF_WINDOW_SIZES.l.min : ROOF_WINDOW_SIZES.w.min;
  const size = Math.max(min, along ? (near === undefined ? roundCm(planRaw * v.stretch) : roundMm(planRaw * v.stretch)) : (near === undefined ? roundCm(planRaw) : roundMm(planRaw)));
  const planNew = along ? size / v.stretch : size;
  const at = add(v.at, scale(s.normal, (planNew - planWas) / 2));
  const centre = { x: roundMm(at.x), y: roundMm(at.y) };
  return along ? { at: centre, w: v.w, l: size } : { at: centre, w: size, l: v.l };
}

/**
 * A drag of a selected roof window by `delta` (already stepped): its new centre, snapped with the sizes of the slope
 * under it there, the one the move stores (attic.30); null for a gone window.
 */
export function roofWindowMoveTry(doc: Document, id: string, delta: Point, tol: number): DragTry | null {
  const v = roofWindowView(doc, id);
  if (!v) return null;
  const moved = add(v.at, delta);
  const at = { x: roundMm(moved.x), y: roundMm(moved.y) };
  const there = roofWindowCandidate(doc, { id, at, w: v.w, l: v.l, ...(v.type ? { type: v.type } : {}) }) ?? v; // no falls: the slope at the new centre
  return { kind: "roofWindowMove", at: snapRoofWindowAt(doc, id, at, there, tol) };
}

/** A side grip's drag: the window's new centre and sizes; null for a gone window. */
export function roofWindowSizeTry(doc: Document, id: string, side: ResizeSide, drag: Point, tol: number): DragTry | null {
  const v = roofWindowView(doc, id);
  const r = v ? roofWindowResize(doc, v, side, drag, tol) : null;
  return r ? { kind: "roofWindowSize", ...r } : null;
}
