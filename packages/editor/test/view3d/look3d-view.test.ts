import { describe, expect, it } from "vitest";
import { view3dFrame } from "../../src/view3d-state";
import { camera3d, maxZoom, shellBounds } from "../../src/view3d/camera3d";
import { lookScene3d } from "../../src/view3d/look3d";
import { studioDoc } from "../builders";
import { FakeShell } from "../fake-shell";

// look's centre, zoom and lofts (camera3d.11, .16, .50, step 09, AC-08): the same four values as the panel's state build
// the same camera; a point outside the house, a zoom under 1 or past the stop is refused with the range; the caption
// names the point and the zoom, and hidden lofts.

const persp = "perspective" as const;

describe("look's centre and zoom (AC-08)", () => {
  it("builds the panel's camera and faces for the same yaw, tilt, pivot and zoom", () => {
    const s = FakeShell.withDocument(studioDoc());
    s.key("3");
    s.state = { ...s.state, view3d: { ...s.state.view3d, yaw: 300, tilt: 40, pivot: { x: 2, y: 1.5 }, zoom: 2 } };
    const f = view3dFrame(s.state);
    const look = lookScene3d(s.doc(), "s0", { yaw: 300, tilt: 40 }, undefined, false, persp, { centre: { x: 2, y: 1.5 }, zoom: 2 });
    if (f === null || "refused" in look) throw new Error("no picture");
    expect(look.view).toEqual(f.view);
    expect(camera3d(look.bounds, look.view).matrix).toEqual(camera3d(f.scene.bounds, f.view).matrix);
    // The walls the panel hides, look leaves out too: one cutaway, from one camera.
    expect(f.scene.hidden.size).toBeGreaterThan(0);
    for (const id of f.scene.hidden) expect(look.faces.some((x) => x.owner === `wall/${id}`), id).toBe(false);
  });

  it("refuses a point outside the house, naming the house's ranges", () => {
    const doc = studioDoc();
    const b = shellBounds(doc);
    if (!b) throw new Error("no walls");
    expect(lookScene3d(doc, "s0", { yaw: 225, tilt: 35 }, undefined, false, persp, { centre: { x: 40, y: 1 } })).toEqual({
      refused: `The point is outside the house: x ${b.min.x.toFixed(2)} to ${b.max.x.toFixed(2)}, y ${b.min.y.toFixed(2)} to ${b.max.y.toFixed(2)}`,
    });
  });

  it("refuses a zoom under 1, and one past the stop naming the closest zoom there, which draws", () => {
    const doc = studioDoc();
    const b = shellBounds(doc);
    if (!b) throw new Error("no walls");
    const at = { x: 1, y: 1 };
    expect(lookScene3d(doc, "s0", { yaw: 225, tilt: 35 }, undefined, false, persp, { zoom: 0.5 })).toEqual({ refused: "The zoom is 1, the whole house, or more" });
    const closest = Math.floor(maxZoom(b, at) * 10) / 10;
    expect(lookScene3d(doc, "s0", { yaw: 225, tilt: 35 }, undefined, false, persp, { centre: at, zoom: 50 })).toEqual({ refused: `The closest zoom at that point is ${closest.toFixed(1)}` });
    const drawn = lookScene3d(doc, "s0", { yaw: 225, tilt: 35 }, undefined, false, persp, { centre: at, zoom: closest });
    if ("refused" in drawn) throw new Error(drawn.refused);
    expect(drawn.view.zoom).toBe(closest);
  });

  it("names the point and the zoom in its caption, and hidden lofts; today's caption at the defaults", () => {
    const doc = studioDoc();
    const plain = lookScene3d(doc, "s0", { yaw: 225, tilt: 35 });
    const turned = lookScene3d(doc, "s0", { yaw: 225, tilt: 35 }, undefined, false, persp, { centre: { x: 2, y: 1.5 }, zoom: 1.6 });
    if ("refused" in plain || "refused" in turned) throw new Error("refused");
    expect(plain.caption).not.toMatch(/turning round|zoom/);
    expect(turned.caption).toMatch(/turning round \(2\.00, 1\.50\), zoom 1\.6/);
    const centred = lookScene3d(doc, "s0", { yaw: 225, tilt: 35 }, undefined, false, persp, { zoom: 1.5 });
    if ("refused" in centred) throw new Error(centred.refused);
    expect(centred.caption).toMatch(/turning round \(3\.00, 2\.00\), zoom 1\.5/); // the house's centre when no point is given
    const noLofts = lookScene3d(doc, "s0", { yaw: 225, tilt: 35 }, undefined, false, persp, { lofts: false });
    if ("refused" in noLofts) throw new Error("refused");
    expect(noLofts.caption).toMatch(/the lofts hidden/);
    expect(plain.caption).not.toMatch(/lofts/);
  });
});
