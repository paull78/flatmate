import { highSide, wallOutlines, type Document } from "@fm/domain";
import type { Point } from "@fm/protocol";
import type { Angles3d, Bounds3, Camera3dView, Point3 } from "./types";

export type { Angles3d, Bounds3, Camera3dView, Point3 } from "./types";

// The 3D view's camera (heights.19, real3d.03, .05, camera3d.02, .16): one camera built from the box it frames and a
// view (yaw, tilt, pivot, zoom, projection), in perspective by default or orthographic. This file owns every number of
// it: the field of view, the lowest tilt per projection, the pivot's plane, the zoom's two stops and the near plane.
//
// Orthographic at the default pivot and zoom is the camera the view always had: framed on the walls' box by its 3D
// diagonal, so the picture neither zooms nor slides while it turns. With surroundings the box may start below the floor
// and the frame pulls back (surroundings.14).
//
// Perspective keeps the eye outside the house (camera3d.01): at zoom 1 the frame's sphere just fits the field of view;
// zooming in moves the eye toward the pivot until its distance is the sphere's radius plus the pivot's offset from the
// sphere's centre (camera3d.09), so everything drawn stays in front of the eye at every angle. The tilt never goes under
// half the field of view, so no ray climbs and no underside, none being drawn, is ever seen (camera3d.08).

/**
 * `matrix` is 4 × 4, row-major: clip x and y (rows 0 and 1), the depth in metres along the view (row 2, larger is
 * farther) and w (row 3: 1 in orthographic, the depth in perspective). `project` applies it and divides x and y by w;
 * its z stays the depth. `eye` is null in orthographic; `near` is the perspective near plane's depth, null in
 * orthographic. `ray(x, y)` is the direction from the eye through the clip point (x, y): `forward` in orthographic.
 * `view` is the view as built, its tilt, pivot and zoom held to their ranges; `pivot` the point it turns round, on the
 * plane at the sphere's centre's height.
 */
export type Camera3d = {
  angles: Angles3d;
  view: Camera3dView;
  pivot: Point3;
  matrix: readonly number[];
  eye: Point3 | null;
  forward: Point3;
  near: number | null;
  project(p: Point3): Point3;
  ray(x: number, y: number): Point3;
};

/** Today's view, from the south-west, 35° down (heights.19): where the panel starts and what look draws by default. */
export const DEFAULT_ANGLES: Angles3d = { yaw: 225, tilt: 35 };
/** Where the panel, cards and look start (camera3d.02, .06): perspective, the whole house, the pivot at its centre. */
export const DEFAULT_VIEW: Camera3dView = { ...DEFAULT_ANGLES, pivot: null, zoom: 1, projection: "perspective" };
/** The orthographic tilt's range in degrees (real3d.03): from nearly level to straight down. */
export const TILT_MIN = 10;
export const TILT_MAX = 90;
/** The perspective camera's field of view in degrees, across the square picture (camera3d.07). */
export const FIELD_OF_VIEW = 35;
/** The perspective near plane is never nearer the eye than this, in metres (camera3d.25). */
export const NEAR_FLOOR = 0.25;
const MARGIN = 0.06; // of the clip square, round the framed box
const DEG = Math.PI / 180;

/** The horizontal unit direction from the scene toward the camera at `yaw` degrees, counter-clockwise from +x. */
export function toCamera(yaw: number): Point {
  const a = yaw * DEG;
  return { x: Math.round(Math.cos(a) * 1e12) / 1e12, y: Math.round(Math.sin(a) * 1e12) / 1e12 };
}

/** The walls' outline bounds and the highest ceiling; null without walls. Pieces lie inside rooms, so they never widen it. */
export function shellBounds(doc: Document): Bounds3 | null {
  const points = [...wallOutlines(doc).values()].flat();
  if (points.length === 0) return null;
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  return { min: { x: Math.min(...xs), y: Math.min(...ys) }, max: { x: Math.max(...xs), y: Math.max(...ys) }, top: highSide(doc) }; // the highest ceiling (roofs.16)
}

const dot = (a: Point3, b: Point3): number => a.x * b.x + a.y * b.y + a.z * b.z;

/** The camera's scale (clip units per metre) and the box's centre, which it frames at any angle. */
function frame(bounds: Bounds3): { k: number; centre: Point3 } {
  const bottom = bounds.bottom ?? 0;
  const size = { x: bounds.max.x - bounds.min.x, y: bounds.max.y - bounds.min.y, z: bounds.top - bottom };
  const fit = (2 * (1 - MARGIN)) / Math.max(Math.hypot(size.x, size.y, size.z), 1e-9); // the diagonal bounds the box seen from anywhere
  const k = fit * (bounds.pull ?? 1); // then pulled back about the same centre (surroundings.14)
  return { k, centre: { x: (bounds.min.x + bounds.max.x) / 2, y: (bounds.min.y + bounds.max.y) / 2, z: (bounds.top + bottom) / 2 } };
}

/**
 * The frame's sphere: whatever lies within `radius` metres of `centre` draws within clip radius 1 at every angle, as
 * an orthographic view never moves a point farther from the centre than it is (surroundings.13).
 */
export function frameSphere(bounds: Bounds3): { centre: Point3; radius: number } {
  const { k, centre } = frame(bounds);
  return { centre, radius: 1 / k };
}

/** The lowest tilt in degrees: half the field of view in perspective, so no ray climbs (camera3d.08); 10 in orthographic. */
export function lowestTilt(projection: Camera3dView["projection"], fov = FIELD_OF_VIEW): number {
  return projection === "perspective" ? fov / 2 : TILT_MIN;
}

export function clampTilt(projection: Camera3dView["projection"], tilt: number, fov = FIELD_OF_VIEW): number {
  return Math.min(TILT_MAX, Math.max(lowestTilt(projection, fov), tilt));
}

/** A plan point held inside the box in plan (camera3d.04). */
export function clampPivot(bounds: Bounds3, p: Point): Point {
  return { x: Math.min(bounds.max.x, Math.max(bounds.min.x, p.x)), y: Math.min(bounds.max.y, Math.max(bounds.min.y, p.y)) };
}

/** The pivot in 3D: its plan point held inside the box (the box's centre when null), on the plane through the sphere's centre. */
export function pivotOf(bounds: Bounds3, pivot: Point | null): Point3 {
  const { centre } = frame(bounds);
  if (pivot === null) return centre;
  return { ...clampPivot(bounds, pivot), z: centre.z };
}

/** The eye's distance from the pivot at zoom 1: where the frame's sphere just fits the field of view. */
export function wholeHouseDistance(bounds: Bounds3, fov = FIELD_OF_VIEW): number {
  return frameSphere(bounds).radius / Math.sin((fov / 2) * DEG);
}

/** The closest zoom at a pivot (camera3d.09): the eye no nearer the pivot than the sphere's radius plus the pivot's offset. */
export function maxZoom(bounds: Bounds3, pivot: Point | null, fov = FIELD_OF_VIEW): number {
  const { centre, radius } = frameSphere(bounds);
  const p = pivotOf(bounds, pivot);
  return Math.max(1, wholeHouseDistance(bounds, fov) / (radius + Math.hypot(p.x - centre.x, p.y - centre.y)));
}

export function clampZoom(bounds: Bounds3, pivot: Point | null, zoom: number, fov = FIELD_OF_VIEW): number {
  return Math.min(maxZoom(bounds, pivot, fov), Math.max(1, zoom));
}

/** The view held to its ranges: the tilt to the projection's, the pivot inside the box, the zoom between its stops. */
function heldView(bounds: Bounds3, view: Camera3dView, fov: number): Camera3dView {
  const pivot = view.pivot === null ? null : clampPivot(bounds, view.pivot);
  return { ...view, tilt: clampTilt(view.projection, view.tilt, fov), pivot, zoom: clampZoom(bounds, pivot, view.zoom, fov) };
}

/**
 * The camera framing `bounds` from `view`; angles alone (no projection) are today's orthographic camera at the default
 * pivot and zoom. `fov` is the perspective field of view in degrees: `FIELD_OF_VIEW` but for the gate's picture round.
 */
export function camera3d(bounds: Bounds3, view: Angles3d | Camera3dView, fov = FIELD_OF_VIEW): Camera3d {
  const asked: Camera3dView = "projection" in view ? view : { yaw: view.yaw, tilt: view.tilt, pivot: null, zoom: 1, projection: "orthographic" };
  const held = "projection" in view ? heldView(bounds, asked, fov) : asked; // angles alone: today's camera, untouched
  const d = toCamera(held.yaw);
  const t = held.tilt * DEG;
  const forward: Point3 = { x: -d.x * Math.cos(t), y: -d.y * Math.cos(t), z: -Math.sin(t) };
  const right: Point3 = { x: -d.y, y: d.x, z: 0 }; // across the view, from the yaw alone: defined straight down too
  const up: Point3 = { x: right.y * forward.z - right.z * forward.y, y: right.z * forward.x - right.x * forward.z, z: right.x * forward.y - right.y * forward.x };
  const pivot = pivotOf(bounds, held.pivot);
  const angles = { yaw: held.yaw, tilt: held.tilt };
  if (held.projection === "orthographic") {
    const k = frame(bounds).k * held.zoom;
    const [cx, cy] = [dot(pivot, right), dot(pivot, up)];
    const matrix = [k * right.x, k * right.y, k * right.z, -k * cx, k * up.x, k * up.y, k * up.z, -k * cy, forward.x, forward.y, forward.z, 0, 0, 0, 0, 1];
    const row = (r: number, p: Point3): number => (matrix[4 * r] ?? 0) * p.x + (matrix[4 * r + 1] ?? 0) * p.y + (matrix[4 * r + 2] ?? 0) * p.z + (matrix[4 * r + 3] ?? 0);
    return { angles, view: held, pivot, matrix, eye: null, forward, near: null, project: (p) => ({ x: row(0, p), y: row(1, p), z: row(2, p) }), ray: () => forward };
  }
  const s = 1 / Math.tan((fov / 2) * DEG);
  const distance = wholeHouseDistance(bounds, fov) / held.zoom;
  const eye: Point3 = { x: pivot.x - distance * forward.x, y: pivot.y - distance * forward.y, z: pivot.z - distance * forward.z };
  const matrix = [
    s * right.x, s * right.y, s * right.z, -s * dot(right, eye),
    s * up.x, s * up.y, s * up.z, -s * dot(up, eye),
    forward.x, forward.y, forward.z, -dot(forward, eye),
    forward.x, forward.y, forward.z, -dot(forward, eye),
  ];
  const row = (r: number, p: Point3): number => (matrix[4 * r] ?? 0) * p.x + (matrix[4 * r + 1] ?? 0) * p.y + (matrix[4 * r + 2] ?? 0) * p.z + (matrix[4 * r + 3] ?? 0);
  const { centre, radius } = frameSphere(bounds);
  const nearest = dot({ x: centre.x - eye.x, y: centre.y - eye.y, z: centre.z - eye.z }, forward) - radius;
  return {
    angles, view: held, pivot, matrix, eye, forward,
    near: Math.max(NEAR_FLOOR, nearest - 1), // the sphere's nearest depth less the metre the orthographic range keeps (camera3d.25)
    project: (p) => {
      const w = row(3, p);
      return { x: row(0, p) / w, y: row(1, p) / w, z: row(2, p) };
    },
    ray: (x, y) => ({ x: forward.x + (x * right.x + y * up.x) / s, y: forward.y + (x * right.y + y * up.y) / s, z: forward.z + (x * right.z + y * up.z) / s }),
  };
}

/**
 * Where the clip point `at`'s ray meets the horizontal plane at `z` (the pivot's plane by default), or null when it
 * misses it in front of the eye (camera3d.15): rows 0 and 1 against row 3 give two planes through the ray, so with z
 * fixed it is two equations in x and y.
 */
export function planeAt(cam: Camera3d, at: Point, z = cam.pivot.z): Point3 | null {
  const m = cam.matrix;
  const r = (i: number): number => m[i] ?? 0;
  // (row0 − x·row3)·q = x·o3 − o0 and (row1 − y·row3)·q = y·o3 − o1, q.z given.
  const [a1, b1, c1] = [r(0) - at.x * r(12), r(1) - at.x * r(13), at.x * r(15) - r(3) - (r(2) - at.x * r(14)) * z];
  const [a2, b2, c2] = [r(4) - at.y * r(12), r(5) - at.y * r(13), at.y * r(15) - r(7) - (r(6) - at.y * r(14)) * z];
  const det = a1 * b2 - a2 * b1;
  if (Math.abs(det) < 1e-12) return null;
  const q = { x: (c1 * b2 - c2 * b1) / det, y: (a1 * c2 - a2 * c1) / det, z };
  if (cam.eye !== null && cam.project(q).z <= 1e-9) return null; // behind the eye: the ray climbs, or runs level
  if (cam.eye !== null) {
    const p = cam.project(q);
    if (Math.abs(p.x - at.x) > 1e-6 || Math.abs(p.y - at.y) > 1e-6) return null; // the plane's point isn't on this pixel's ray
  }
  return q;
}

const inBox = (bounds: Bounds3, p: Point): boolean => p.x >= bounds.min.x && p.x <= bounds.max.x && p.y >= bounds.min.y && p.y <= bounds.max.y;

/**
 * The view zoomed by `factor` at the clip point `at` (camera3d.03, .15): the camera scaled about the point where the
 * cursor's ray meets the pivot's plane, which stays under the cursor, or about the pivot when the ray misses the plane
 * or meets it outside the house's box; the zoom held between 1 and the stop at the new pivot (camera3d.05, .09), the
 * pivot inside the box. Orthographic zooms about the pivot.
 */
export function zoomAt(bounds: Bounds3, view: Camera3dView, at: Point, factor: number): Pick<Camera3dView, "pivot" | "zoom"> {
  const cam = camera3d(bounds, view);
  const from = cam.view.zoom;
  const q = cam.eye === null ? null : planeAt(cam, at);
  const anchor = q !== null && inBox(bounds, q) ? q : null;
  if (anchor === null) return { pivot: view.pivot, zoom: clampZoom(bounds, view.pivot, from * factor) };
  // The pivot moves toward the anchor as the eye does: the same scale, (from / to), about the anchor.
  const toward = (to: number): Point => {
    const s = from / to;
    return clampPivot(bounds, { x: anchor.x + (cam.pivot.x - anchor.x) * s, y: anchor.y + (cam.pivot.y - anchor.y) * s });
  };
  let zoom = Math.max(1, from * factor);
  let pivot = toward(zoom);
  for (let k = 0; k < 4; k++) { // a farther pivot has a nearer stop: settle the two together
    zoom = Math.min(Math.max(1, from * factor), maxZoom(bounds, pivot));
    pivot = toward(zoom);
  }
  const moved = Math.hypot(pivot.x - cam.pivot.x, pivot.y - cam.pivot.y) > 1e-9;
  return { pivot: moved ? pivot : view.pivot, zoom };
}

/**
 * The view's pivot after the hand moved (dx, dy) pixels over a picture `side` pixels across (camera3d.04, .14): the
 * pivot's plane slides with the hand, so the new pivot is the plane's point that lay under the picture's centre less
 * the hand's move; held inside the box. Unchanged when that point's ray misses the plane. The zoom isn't touched: the
 * built camera backs off at the ends (camera3d.21).
 */
export function panBy(bounds: Bounds3, view: Camera3dView, dx: number, dy: number, side: number): Point | null {
  const cam = camera3d(bounds, view);
  const q = planeAt(cam, { x: (-2 * dx) / side, y: (2 * dy) / side });
  return q === null ? view.pivot : clampPivot(bounds, q);
}
