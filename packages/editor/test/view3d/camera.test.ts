import { describe, expect, it } from "vitest";
import { emptyDocument, execute, unwrap, type Command, type Document } from "@fm/domain";
import { camera3d, clampPivot, clampTilt, clampZoom, DEFAULT_ANGLES, DEFAULT_VIEW, FIELD_OF_VIEW, frameSphere, lowestTilt, maxZoom, NEAR_FLOOR, pivotOf, shellBounds, TILT_MAX, TILT_MIN, toCamera, wholeHouseDistance, type Bounds3, type Camera3dView, type Point3 } from "../../src/view3d/camera3d";
import { hiddenWalls } from "../../src/view3d/hidden";
import { framedBounds, SURROUNDINGS } from "../../src/view3d/surroundings";
import { roomDoc } from "../builders";

// The 3D camera and hidden walls (heights.19, real3d.03, .05, .06, AC-05, AC-06): orthographic, at any yaw (the
// direction from the drawing to the camera, counter-clockwise from +x) and a tilt from 10° to 90° down, framed on the
// shell's box by its 3D diagonal so the scale and the centre never change; shell walls whose outer face looks toward
// the camera are hidden, interior walls never.

const ok = (doc: Document, ...cmds: Command[]): Document => cmds.reduce((d, c) => unwrap(execute(d, c)).doc, doc);
const wall = (opId: string, a: [number, number], b: [number, number]): Command => ({ type: "addWall", opId, from: { at: { x: a[0], y: a[1] } }, to: { at: { x: b[0], y: b[1] } } });
const YAWS = Array.from({ length: 360 }, (_, i) => i);
const TILTS = Array.from({ length: 17 }, (_, i) => TILT_MIN + 5 * i);

/** A closed ring of walls through the points, as one chain. */
function ring(points: [number, number][]): Document {
  return points.reduce((d, p, i) => ok(d, wall(`w${i}`, p, points[(i + 1) % points.length] ?? p)), emptyDocument());
}

function corners(b: Bounds3) {
  const out: { x: number; y: number; z: number }[] = [];
  for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [0, b.top]) out.push({ x, y, z });
  return out;
}

/** The camera's scale: clip units per metre along the screen's x axis. */
const scaleOf = (m: readonly number[]): number => Math.hypot(m[0] ?? 0, m[1] ?? 0, m[2] ?? 0);

describe("camera3d", () => {
  const doc = roomDoc();
  const bounds = shellBounds(doc);
  if (!bounds) throw new Error("no bounds");

  it("starts at today's view: from the south-west, 35° down; the tilt runs 10° to 90°", () => {
    expect(DEFAULT_ANGLES).toEqual({ yaw: 225, tilt: 35 });
    expect([TILT_MIN, TILT_MAX]).toEqual([10, 90]);
    const d = toCamera(225);
    expect([d.x, d.y]).toEqual([-Math.SQRT1_2, -Math.SQRT1_2].map((v) => Math.round(v * 1e12) / 1e12));
  });

  it("project equals the matrix times the point, for random points and angles", () => {
    let seed = 3;
    const random = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 20; k++) {
      const cam = camera3d(bounds, { yaw: 360 * random(), tilt: TILT_MIN + (TILT_MAX - TILT_MIN) * random() });
      for (let i = 0; i < 20; i++) {
        const p = { x: -2 + 10 * random(), y: -2 + 8 * random(), z: 3 * random() };
        const m = cam.matrix;
        const row = (r: number): number => (m[4 * r] ?? 0) * p.x + (m[4 * r + 1] ?? 0) * p.y + (m[4 * r + 2] ?? 0) * p.z + (m[4 * r + 3] ?? 0);
        const q = cam.project(p);
        expect([q.x, q.y, q.z].map((v, r) => Math.abs(v - row(r)) < 1e-9)).toEqual([true, true, true]);
      }
    }
  });

  it("the scale and the box centre's place on screen are the same at every yaw (1° steps) and tilt (5° steps), and every corner lands inside the frame, for a long shell and a square one (AC-05)", () => {
    for (const shell of [bounds, { min: { x: 0, y: 0 }, max: { x: 12, y: 3 }, top: 2.5 }, { min: { x: -1, y: -1 }, max: { x: 4, y: 4 }, top: 3.05 }]) {
      const centre = { x: (shell.min.x + shell.max.x) / 2, y: (shell.min.y + shell.max.y) / 2, z: shell.top / 2 };
      const scale = scaleOf(camera3d(shell, DEFAULT_ANGLES).matrix);
      for (const yaw of YAWS) {
        for (const tilt of TILTS) {
          const cam = camera3d(shell, { yaw, tilt });
          expect(scaleOf(cam.matrix)).toBeCloseTo(scale, 12);
          const c = cam.project(centre);
          expect(Math.abs(c.x) + Math.abs(c.y)).toBeLessThan(1e-9);
          for (const p of corners(shell)) {
            const q = cam.project(p);
            expect(Math.abs(q.x) <= 1 && Math.abs(q.y) <= 1).toBe(true);
          }
        }
      }
    }
  });

  it("looks from the yaw's side and down: at yaw 45° the north-east corner is nearest; a higher point projects higher unless straight down", () => {
    const cam = camera3d(bounds, { yaw: 45, tilt: 35 });
    const depths = corners(bounds).filter((p) => p.z === 0).map((p) => ({ p, z: cam.project(p).z }));
    const nearest = depths.reduce((a, b) => (b.z < a.z ? b : a));
    expect([nearest.p.x, nearest.p.y]).toEqual([bounds.max.x, bounds.max.y]);
    for (const tilt of [10, 35, 89]) {
      const c = camera3d(bounds, { yaw: 200, tilt });
      expect(c.project({ x: 3, y: 2, z: 2 }).y).toBeGreaterThan(c.project({ x: 3, y: 2, z: 0 }).y);
    }
  });

  it("at tilt 90° looks straight down, the screen's up still turning with the yaw", () => {
    const a = camera3d(bounds, { yaw: 225, tilt: 90 });
    const b = camera3d(bounds, { yaw: 315, tilt: 90 });
    for (const cam of [a, b]) {
      expect(cam.project({ x: 3, y: 2, z: 2 }).x).toBeCloseTo(cam.project({ x: 3, y: 2, z: 0 }).x, 12);
      expect(cam.project({ x: 3, y: 2, z: 2 }).y).toBeCloseTo(cam.project({ x: 3, y: 2, z: 0 }).y, 12);
      expect(cam.project({ x: 3, y: 2, z: 2 }).z).toBeLessThan(cam.project({ x: 3, y: 2, z: 0 }).z); // higher is nearer
    }
    // North goes to the screen's left from the south-west and to its right from the south-east.
    const north = (cam: typeof a) => cam.project({ x: 3, y: 3, z: 0 }).x - cam.project({ x: 3, y: 2, z: 0 }).x;
    expect(north(a)).toBeLessThan(0);
    expect(north(b)).toBeGreaterThan(0);
  });

  const studio: Bounds3 = { min: { x: -0.1, y: -0.1 }, max: { x: 7.1, y: 2.6 }, top: 3.05 };
  const shells: Bounds3[] = [studio, { min: { x: 0, y: 0 }, max: { x: 12, y: 3 }, top: 2.5 }, { min: { x: -1, y: -1 }, max: { x: 0, y: 0 }, top: 2.5 }];

  it("camera3d with no pull or bottom gives today's exact matrix, row 3 (0, 0, 0, 1) added: the studio's shell, scale 1.88 over the diagonal (AC-01)", () => {
    expect(1.88 / Math.hypot(7.2, 2.7, 3.05)).toBe(0.22726190679747893);
    expect(camera3d(studio, { yaw: 225, tilt: 35 }).matrix).toEqual([
      0.16069843540198536, -0.16069843540198536, 0, -0.36157147965446707,
      0.09217283590505954, 0.09217283590505954, 0.18616205554240747, -0.7217181052512042,
      0.5792279653399398, 0.5792279653399398, -0.573576436351046, 0,
      0, 0, 0, 1,
    ]);
    expect(camera3d(studio, { yaw: 270, tilt: 10 }).matrix).toEqual([
      0.22726190679747899, -0, 0, -0.7954166737911764,
      0, 0.039463615968493994, 0.22380928777849513, -0.3906386838228225,
      0, 0.984807753012208, -0.17364817766693033, 0,
      0, 0, 0, 1,
    ]);
    expect(camera3d(studio, { yaw: 300, tilt: 90 }).matrix).toEqual([
      0.1968145845990085, 0.11363095339873949, 0, -0.8308897378449541,
      -0.11363095339873949, 0.1968145845990085, 1.3915778336372262e-17, 0.15169010614682757,
      -3.061616997868383e-17, 5.302876193621848e-17, -1, 0,
      0, 0, 0, 1,
    ]);
  });

  it("a pull of 0.88 gives 0.88 of the scale about the same centre at every yaw and tilt step (AC-03)", () => {
    for (const shell of shells) {
      for (const yaw of YAWS) {
        for (const tilt of TILTS) {
          const today = camera3d(shell, { yaw, tilt });
          const pulled = camera3d({ ...shell, pull: 0.88 }, { yaw, tilt });
          expect(scaleOf(pulled.matrix) / scaleOf(today.matrix)).toBeCloseTo(0.88, 12);
          for (const p of [...corners(shell), { x: -5, y: 9, z: -2 }]) {
            const [a, b] = [today.project(p), pulled.project(p)];
            expect([b.x - 0.88 * a.x, b.y - 0.88 * a.y, b.z - a.z].map((v) => Math.abs(v) < 1e-12)).toEqual([true, true, true]);
          }
        }
      }
    }
  });

  it("with a bottom, the box from bottom to top stays inside the frame at every step, its centre still and its scale unchanged by the turn (AC-03)", () => {
    for (const shell of shells) {
      for (const pull of [undefined, 0.88]) {
        const box: Bounds3 = { ...shell, bottom: -0.75, ...(pull === undefined ? {} : { pull }) };
        const centre = { x: (shell.min.x + shell.max.x) / 2, y: (shell.min.y + shell.max.y) / 2, z: (shell.top - 0.75) / 2 };
        const scale = ((pull ?? 1) * 1.88) / Math.hypot(shell.max.x - shell.min.x, shell.max.y - shell.min.y, shell.top + 0.75);
        for (const yaw of YAWS) {
          for (const tilt of TILTS) {
            const cam = camera3d(box, { yaw, tilt });
            expect(scaleOf(cam.matrix)).toBeCloseTo(scale, 12);
            const c = cam.project(centre);
            expect(Math.abs(c.x) + Math.abs(c.y)).toBeLessThan(1e-9);
            for (const p of corners(shell)) {
              const q = cam.project({ ...p, z: p.z === 0 ? -0.75 : p.z });
              expect(Math.hypot(q.x, q.y)).toBeLessThanOrEqual((pull ?? 1) * 0.94 + 1e-9);
            }
          }
        }
      }
    }
  });

  it("the shell's scale on the studio matches the framed box, about 0.849 of None, and doesn't change as the view turns", () => {
    const framed = framedBounds(SURROUNDINGS.wheels, studio);
    // The box from the ground at −0.75 to the ceiling, its diagonal 8.272 → 8.577, then pulled (surroundings.14).
    const scale = (0.88 * 1.88) / Math.hypot(7.2, 2.7, 3.05 + 0.75);
    const centre = { x: 3.5, y: 1.25, z: (3.05 - 0.75) / 2 };
    for (const yaw of YAWS) {
      for (const tilt of TILTS) {
        const [none, wheeled] = [camera3d(studio, { yaw, tilt }), camera3d(framed, { yaw, tilt })];
        expect(scaleOf(wheeled.matrix), `yaw ${yaw}, tilt ${tilt}`).toBeCloseTo(scale, 12);
        expect(scaleOf(wheeled.matrix) / scaleOf(none.matrix), `yaw ${yaw}, tilt ${tilt}`).toBeCloseTo(0.849, 3);
        const c = wheeled.project(centre);
        expect(Math.abs(c.x) + Math.abs(c.y), `yaw ${yaw}, tilt ${tilt}: the framed box's centre`).toBeLessThan(1e-9);
      }
    }
  });

  it("the frame ignores pieces: placing and moving a bed leaves the bounds unchanged", () => {
    const bed = ok(doc, { type: "placeObject", deck: null, opId: "b", state: "s0", object: { kind: "bed" }, at: { x: 3, y: 3.9 } });
    expect(shellBounds(bed)).toEqual(bounds);
    expect(shellBounds(ok(bed, { type: "movePlacement", placementId: "b/p0", at: { x: 2, y: 3.9 }, rotation: 0 }))).toEqual(bounds);
  });
});

// The camera's view (camera3d step 01): yaw, tilt, a pivot on the plane at half the frame box's height, a zoom, and a
// projection. Orthographic at the default pivot and zoom is today's camera; perspective by default (camera3d.02).
describe("camera3d with a view", () => {
  const studio: Bounds3 = { min: { x: -0.1, y: -0.1 }, max: { x: 7.1, y: 2.6 }, top: 3.05 };
  const boxes: Bounds3[] = [studio, { min: { x: 0, y: 0 }, max: { x: 12, y: 3 }, top: 2.5 }, { ...studio, bottom: -0.75, pull: 0.88 }];
  const ortho = (yaw: number, tilt: number): Camera3dView => ({ yaw, tilt, pivot: null, zoom: 1, projection: "orthographic" });
  const persp = (yaw: number, tilt: number, pivot: { x: number; y: number } | null = null, zoom = 1): Camera3dView => ({ yaw, tilt, pivot, zoom, projection: "perspective" });
  const dot = (a: Point3, b: Point3): number => a.x * b.x + a.y * b.y + a.z * b.z;
  let seed = 11;
  const random = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  /** Points on the frame sphere's surface, spread by a golden spiral. */
  const sphere = (b: Bounds3, n = 400): Point3[] => {
    const { centre, radius } = frameSphere(b);
    return Array.from({ length: n }, (_, i) => {
      const z = 1 - (2 * (i + 0.5)) / n;
      const r = Math.sqrt(1 - z * z);
      const a = i * Math.PI * (3 - Math.sqrt(5));
      return { x: centre.x + radius * r * Math.cos(a), y: centre.y + radius * r * Math.sin(a), z: centre.z + radius * z };
    });
  };
  const row = (m: readonly number[], r: number, p: Point3): number => (m[4 * r] ?? 0) * p.x + (m[4 * r + 1] ?? 0) * p.y + (m[4 * r + 2] ?? 0) * p.z + (m[4 * r + 3] ?? 0);

  it("starts in perspective at today's angles, the pivot at the centre, zoom 1; the field of view 35°", () => {
    expect(DEFAULT_VIEW).toEqual({ yaw: 225, tilt: 35, pivot: null, zoom: 1, projection: "perspective" });
    expect(FIELD_OF_VIEW).toBe(35);
  });

  it("orthographic at the default pivot and zoom is today's camera: rows 0 to 2 exactly, row 3 (0, 0, 0, 1) (AC-01)", () => {
    for (const b of boxes) {
      for (let yaw = 0; yaw < 360; yaw += 7) {
        for (const tilt of [10, 35, 62, 90]) {
          const today = camera3d(b, { yaw, tilt }).matrix;
          const view = camera3d(b, ortho(yaw, tilt));
          expect(view.matrix.slice(0, 12)).toEqual(today.slice(0, 12));
          expect(view.matrix.slice(12)).toEqual([0, 0, 0, 1]);
          expect(view.eye).toBeNull();
        }
      }
    }
  });

  it("the lowest tilt is half the field of view in perspective, 10 in orthographic; a tilt below it is held to it", () => {
    expect(lowestTilt("perspective")).toBe(17.5);
    expect(lowestTilt("orthographic")).toBe(10);
    expect(lowestTilt("perspective", 45)).toBe(22.5);
    expect(clampTilt("perspective", 10)).toBe(17.5);
    expect(clampTilt("orthographic", 10)).toBe(10);
    expect(clampTilt("perspective", 95)).toBe(90);
    expect(camera3d(studio, persp(225, 10)).view.tilt).toBe(17.5);
  });

  it("the eye maps to w = 0, and project divides by w", () => {
    for (let k = 0; k < 50; k++) {
      const b = boxes[k % boxes.length] ?? studio;
      const pivot = { x: b.min.x + random() * (b.max.x - b.min.x), y: b.min.y + random() * (b.max.y - b.min.y) };
      const cam = camera3d(b, persp(360 * random(), 17.5 + 72.5 * random(), pivot, 1 + 2 * random()));
      const eye = cam.eye;
      if (!eye) throw new Error("perspective has an eye");
      expect(Math.abs(row(cam.matrix, 3, eye))).toBeLessThan(1e-9);
      const p = { x: b.min.x + random() * 3, y: b.min.y + random() * 2, z: random() * 2 };
      const w = row(cam.matrix, 3, p);
      const q = cam.project(p);
      expect([q.x - row(cam.matrix, 0, p) / w, q.y - row(cam.matrix, 1, p) / w, q.z - row(cam.matrix, 2, p)].map((v) => Math.abs(v) < 1e-9)).toEqual([true, true, true]);
    }
  });

  it("lines parallel to the view converge on the picture's centre", () => {
    const cam = camera3d(studio, persp(300, 40, { x: 2, y: 1 }, 1.5));
    for (const start of [{ x: 0, y: 0, z: 0 }, { x: 5, y: 2, z: 3 }]) {
      const far = { x: start.x + 1e7 * cam.forward.x, y: start.y + 1e7 * cam.forward.y, z: start.z + 1e7 * cam.forward.z };
      const q = cam.project(far);
      expect(Math.hypot(q.x, q.y)).toBeLessThan(1e-5);
    }
  });

  it("the whole-house view, zoom 1 with the pivot at the centre, holds the frame's sphere at every yaw and tilt", () => {
    for (const b of boxes) {
      const points = sphere(b);
      for (let yaw = 0; yaw < 360; yaw += 15) {
        for (let tilt = 17.5; tilt <= 90; tilt += 5) {
          const cam = camera3d(b, persp(yaw, tilt));
          for (const p of points) {
            const q = cam.project(p);
            expect(Math.hypot(q.x, q.y), `yaw ${yaw} tilt ${tilt}`).toBeLessThanOrEqual(1 + 1e-9);
          }
        }
      }
    }
  });

  it("the inner stop keeps the frame's sphere in front of the eye for any pivot and angle (AC-03)", () => {
    for (let k = 0; k < 120; k++) {
      const b = boxes[k % boxes.length] ?? studio;
      const pivot = { x: b.min.x + random() * (b.max.x - b.min.x), y: b.min.y + random() * (b.max.y - b.min.y) };
      const cam = camera3d(b, persp(360 * random(), 17.5 + 72.5 * random(), pivot, maxZoom(b, pivot)));
      for (const p of sphere(b, 200)) expect(cam.project(p).z).toBeGreaterThanOrEqual(-1e-9);
    }
  });

  it("the zoom is held from 1 to the inner stop, which is the whole-house distance over the radius plus the pivot's offset", () => {
    const { centre, radius } = frameSphere(studio);
    const whole = wholeHouseDistance(studio);
    expect(whole).toBeCloseTo(radius / Math.sin((17.5 * Math.PI) / 180), 12);
    expect(maxZoom(studio, null)).toBeCloseTo(whole / radius, 12);
    const end = { x: 7, y: 1.25 };
    expect(maxZoom(studio, end)).toBeCloseTo(whole / (radius + Math.hypot(end.x - centre.x, end.y - centre.y)), 12);
    expect(clampZoom(studio, end, 0.5)).toBe(1);
    expect(clampZoom(studio, end, 100)).toBe(maxZoom(studio, end));
    const cam = camera3d(studio, persp(225, 35, end, 100));
    expect(cam.view.zoom).toBe(maxZoom(studio, end));
  });

  it("the pivot lies on the plane at half the frame box's height, held inside the box in plan", () => {
    const framed: Bounds3 = { ...studio, bottom: -0.75 };
    expect(pivotOf(framed, null)).toEqual({ x: 3.5, y: 1.25, z: (3.05 - 0.75) / 2 });
    expect(pivotOf(framed, { x: 2, y: 1 })).toEqual({ x: 2, y: 1, z: (3.05 - 0.75) / 2 });
    expect(pivotOf(studio, { x: 20, y: -5 })).toEqual({ x: 7.1, y: -0.1, z: 3.05 / 2 });
    expect(clampPivot(studio, { x: 20, y: -5 })).toEqual({ x: 7.1, y: -0.1 });
    const cam = camera3d(studio, persp(225, 35, { x: 2, y: 1 }, 2));
    const c = cam.project(pivotOf(studio, { x: 2, y: 1 }));
    expect(Math.hypot(c.x, c.y)).toBeLessThan(1e-9); // the camera looks at the pivot
  });

  it("no ray climbs at the lowest tilt: the picture's top edge looks level or down (AC-06)", () => {
    for (const fov of [30, 35, 45]) {
      for (let yaw = 0; yaw < 360; yaw += 30) {
        const cam = camera3d(studio, persp(yaw, lowestTilt("perspective", fov), { x: 1, y: 2 }, 2), fov);
        const eye = cam.eye;
        if (!eye) throw new Error("perspective has an eye");
        for (const x of [-1, -0.5, 0, 0.5, 1]) {
          for (const y of [1, 0.5, -1]) {
            const r = cam.ray(x, y);
            const q = cam.project({ x: eye.x + r.x, y: eye.y + r.y, z: eye.z + r.z });
            expect([q.x - x, q.y - y].map((v) => Math.abs(v) < 1e-9)).toEqual([true, true]); // the ray is the pixel's
            expect(r.z, `fov ${fov} yaw ${yaw} at (${x}, ${y})`).toBeLessThanOrEqual(1e-9);
          }
        }
      }
    }
    // A little lower than the lowest would climb, were it allowed: the top edge's ray at 17° rises.
    const s = 1 / Math.tan((17.5 * Math.PI) / 180);
    expect(-Math.sin((17 * Math.PI) / 180) + Math.cos((17 * Math.PI) / 180) / s).toBeGreaterThan(0);
  });

  it("the near plane is the sphere's nearest depth less 1 m, never under 0.25 m", () => {
    expect(NEAR_FLOOR).toBe(0.25);
    const { centre, radius } = frameSphere(studio);
    const whole = camera3d(studio, persp(225, 35));
    const eye = whole.eye;
    if (!eye) throw new Error("perspective has an eye");
    const nearest = dot({ x: centre.x - eye.x, y: centre.y - eye.y, z: centre.z - eye.z }, whole.forward) - radius;
    expect(whole.near).toBeCloseTo(nearest - 1, 9);
    expect(camera3d(studio, persp(225, 35, null, maxZoom(studio, null))).near).toBe(0.25);
    expect(camera3d(studio, ortho(225, 35)).near).toBeNull();
  });

  it("the field of view is an argument: 45° frames the sphere at zoom 1 and holds the tilt to 22.5", () => {
    const cam = camera3d(studio, persp(225, 10), 45);
    expect(cam.view.tilt).toBe(22.5);
    for (const p of sphere(studio)) expect(Math.hypot(cam.project(p).x, cam.project(p).y)).toBeLessThanOrEqual(1 + 1e-9);
  });
});

describe("hiddenWalls (AC-06)", () => {
  it("rectangle shell: at a corner yaw two walls are hidden, a different pair at each of the four", () => {
    const doc = roomDoc();
    const pairs = [225, 315, 45, 135].map((yaw) => [...hiddenWalls(doc, yaw)].sort().join(","));
    for (const p of pairs) expect(p.split(",")).toHaveLength(2);
    expect(new Set(pairs).size).toBe(4);
  });

  it("at any yaw, an L's shell wall is hidden exactly when its outer normal faces the camera's side; interior walls never", () => {
    // An L: (0,0) (6,0) (6,2) (3,2) (3,4) (0,4); each wall's outer normal by hand.
    const l = ring([[0, 0], [6, 0], [6, 2], [3, 2], [3, 4], [0, 4]]);
    const outer: Record<string, [number, number]> = { "w0/w0": [0, -1], "w1/w0": [1, 0], "w2/w0": [0, 1], "w3/w0": [1, 0], "w4/w0": [0, 1], "w5/w0": [-1, 0] };
    const divided = ok(roomDoc(), wall("div", [3, 0], [3, 4]));
    let seed = 7;
    const random = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (const yaw of [...[0, 90, 180, 270].map((y) => y + 0.5), ...Array.from({ length: 40 }, () => 360 * random())]) {
      const d = toCamera(yaw);
      const want = Object.entries(outer).filter(([, n]) => n[0] * d.x + n[1] * d.y > 1e-9).map(([id]) => id).sort();
      expect({ yaw, hidden: [...hiddenWalls(l, yaw)].sort() }).toEqual({ yaw, hidden: want });
      expect(hiddenWalls(divided, yaw).has("div/w0")).toBe(false);
    }
  });
});
