import { describe, expect, it } from "vitest";
import { closeDocument } from "../src/session";
import { view3dFrame } from "../src/view3d-state";
import { camera3d, maxZoom, pivotOf, planeAt, type Camera3d } from "../src/view3d/camera3d";
import { studioDoc } from "./builders";
import { FakeShell } from "./fake-shell";

// Zoom and pan in the editor (camera3d step 06, AC-02 to AC-05): zoom3d scales the camera about the cursor's point on
// the pivot's plane (camera3d.15), within the stops; pan3d moves the pivot over its plane, held inside the box
// (camera3d.14); a pan keeps the stored zoom and the built camera backs off at the ends (camera3d.21).

const PX = 2 / 600; // a pixel of a 600 px picture, in clip units

function open3d(): FakeShell {
  const s = FakeShell.withDocument(studioDoc());
  s.key("3");
  return s;
}

function cameraOf(s: FakeShell): Camera3d {
  const f = view3dFrame(s.state);
  if (f === null) throw new Error("the 3D view should be open");
  return camera3d(f.scene.bounds, f.view);
}

const boundsOf = (s: FakeShell) => {
  const f = view3dFrame(s.state);
  if (f === null) throw new Error("the 3D view should be open");
  return f.scene.bounds;
};

describe("zoom3d (AC-02, AC-03)", () => {
  it("zooms at the cursor: the pivot plane's point under it stays under it, the pivot on its plane, the angles kept", () => {
    const s = open3d();
    const at = { x: 0.3, y: -0.2 };
    const q = planeAt(cameraOf(s), at);
    if (q === null) throw new Error("the cursor's ray should meet the plane");
    s.ui({ type: "zoom3d", at, deltaY: -50 });
    const cam = cameraOf(s);
    expect(s.state.view3d.zoom).toBeCloseTo(Math.exp(0.5), 9);
    const p = cam.project(q);
    expect(Math.hypot(p.x - at.x, p.y - at.y)).toBeLessThan(PX);
    expect(pivotOf(boundsOf(s), s.state.view3d.pivot).z).toBeCloseTo(q.z, 9);
    expect([s.state.view3d.yaw, s.state.view3d.tilt]).toEqual([225, 35]);
  });

  it("a ray off the plane zooms toward the pivot: at the lowest tilt, the top edge's level ray", () => {
    const s = open3d();
    s.ui({ type: "orbit3d", dx: 0, dy: -200 }); // the tilt to 17.5
    expect(s.state.view3d.tilt).toBe(17.5);
    s.ui({ type: "zoom3d", at: { x: 0, y: 1 }, deltaY: -30 });
    expect(s.state.view3d.pivot).toBeNull();
    expect(s.state.view3d.zoom).toBeCloseTo(Math.exp(0.3), 9);
  });

  it("stops at 1 going out, at the inner stop going in; out after a pan stays round the panned pivot (camera3d.27)", () => {
    const s = open3d();
    s.ui({ type: "zoom3d", at: { x: 0, y: 0 }, deltaY: 100 });
    expect(s.state.view3d.zoom).toBe(1);
    expect(s.state.view3d.pivot).toBeNull();
    for (let i = 0; i < 20; i++) s.ui({ type: "zoom3d", at: { x: 0, y: 0 }, deltaY: -100 });
    expect(s.state.view3d.zoom).toBeCloseTo(maxZoom(boundsOf(s), s.state.view3d.pivot), 9);
    s.ui({ type: "pan3d", dx: -60, dy: 0, side: 600 });
    const panned = s.state.view3d.pivot;
    expect(panned).not.toBeNull();
    for (let i = 0; i < 20; i++) s.ui({ type: "zoom3d", at: { x: 0, y: 0 }, deltaY: 100 });
    expect(s.state.view3d.zoom).toBe(1);
    expect(s.state.view3d.pivot).toEqual(panned);
  });
});

describe("pan3d (AC-04)", () => {
  it("moves the pivot over its plane with the hand: straight down, the plane point under the cursor follows it", () => {
    const s = open3d();
    s.ui({ type: "orbit3d", dx: 0, dy: 200 }); // straight down
    s.ui({ type: "zoom3d", at: { x: 0, y: 0 }, deltaY: -60 });
    const from = { x: 0.2, y: 0.1 };
    const q = planeAt(cameraOf(s), from);
    if (q === null) throw new Error("the plane should be under the cursor");
    s.ui({ type: "pan3d", dx: 30, dy: -12, side: 600 });
    const p = cameraOf(s).project(q);
    expect(Math.hypot(p.x - (from.x + 30 * PX), p.y - (from.y + 12 * PX))).toBeLessThan(PX);
  });

  it("holds the pivot on its plane and inside the house's box in plan, however far the pan", () => {
    const s = open3d();
    for (let i = 0; i < 30; i++) s.ui({ type: "pan3d", dx: -400, dy: 300, side: 600 });
    const b = boundsOf(s);
    const p = s.state.view3d.pivot;
    if (p === null) throw new Error("panned");
    expect(p.x).toBeGreaterThanOrEqual(b.min.x);
    expect(p.x).toBeLessThanOrEqual(b.max.x);
    expect(p.y).toBeGreaterThanOrEqual(b.min.y);
    expect(p.y).toBeLessThanOrEqual(b.max.y);
  });

  it("a pan toward an end keeps the stored zoom; the built camera backs off to that pivot's stop and comes back", () => {
    const s = open3d();
    for (let i = 0; i < 20; i++) s.ui({ type: "zoom3d", at: { x: 0, y: 0 }, deltaY: -100 });
    const stored = s.state.view3d.zoom;
    s.ui({ type: "pan3d", dx: -150, dy: -150, side: 600 }); // the hand to the upper left: the pivot toward the far corner
    expect(s.state.view3d.zoom).toBe(stored);
    const pivot = s.state.view3d.pivot;
    expect(cameraOf(s).view.zoom).toBeCloseTo(maxZoom(boundsOf(s), pivot), 9);
    expect(cameraOf(s).view.zoom).toBeLessThan(stored);
    s.state = { ...s.state, view3d: { ...s.state.view3d, pivot: null } }; // back to the centre
    expect(cameraOf(s).view.zoom).toBeCloseTo(stored, 9);
  });

  it("the pivot keeps its pixel, the picture's centre, while orbiting after a pan", () => {
    const s = open3d();
    s.ui({ type: "pan3d", dx: 40, dy: 25, side: 600 });
    for (let k = 0; k < 6; k++) {
      s.ui({ type: "orbit3d", dx: 37, dy: k % 2 === 0 ? 20 : -15 });
      const c = cameraOf(s).project(pivotOf(boundsOf(s), s.state.view3d.pivot));
      expect(Math.hypot(c.x, c.y)).toBeLessThan(1e-9);
    }
  });
});

describe("resets, turns and edits (AC-05)", () => {
  function zoomedAndPanned(): FakeShell {
    const s = open3d();
    s.ui({ type: "zoom3d", at: { x: 0.1, y: 0 }, deltaY: -40 });
    s.ui({ type: "pan3d", dx: 20, dy: 10, side: 600 });
    return s;
  }

  it("a double-click returns to the whole-house view at today's angles", () => {
    const s = zoomedAndPanned();
    s.ui({ type: "orbit3d", dx: 50, dy: 30 });
    s.ui({ type: "reset3d" });
    expect(s.state.view3d).toMatchObject({ yaw: 225, tilt: 35, pivot: null, zoom: 1, projection: "perspective" });
  });

  it("[ and ] turn round the current pivot, keeping the zoom; size and close-and-reopen keep both", () => {
    const s = zoomedAndPanned();
    const { pivot, zoom } = s.state.view3d;
    s.key("]");
    expect(s.state.view3d).toMatchObject({ yaw: 315, pivot, zoom });
    s.ui({ type: "set3dSize", size: "split" });
    s.key("3");
    s.key("3");
    expect(s.state.view3d).toMatchObject({ open: true, pivot, zoom });
  });

  it("an edit that leaves the pivot outside the box builds the camera with it pulled inside, the stored pivot untouched", () => {
    const s = open3d();
    s.state = { ...s.state, view3d: { ...s.state.view3d, pivot: { x: 40, y: -9 }, zoom: 2 } };
    const cam = cameraOf(s);
    const b = boundsOf(s);
    expect(cam.view.pivot).toEqual({ x: b.max.x, y: b.min.y });
    expect(s.state.view3d.pivot).toEqual({ x: 40, y: -9 });
  });

  it("opening another drawing starts at the whole-house view", () => {
    const s = zoomedAndPanned();
    expect(closeDocument(s.state).view3d).toMatchObject({ pivot: null, zoom: 1 });
  });
});
