import { describe, expect, it } from "vitest";
import { cardFrame3d, CLOSED_3D, view3dFrame } from "../../src/view3d-state";
import { camera3d, DEFAULT_ANGLES, shellBounds } from "../../src/view3d/camera3d";
import { lookScene3d } from "../../src/view3d/look3d";
import { studioDoc } from "../builders";
import { FakeShell } from "../fake-shell";
import { buildViewModel } from "../../src/view/view-model";

// The wiring (camera3d step 03): the panel, project cards and look build their camera from one view, in perspective
// by default (camera3d.02); orbits and look hold the tilt to the projection's lowest (camera3d.08).

function open3d(): FakeShell {
  const s = FakeShell.withDocument(studioDoc());
  s.key("3");
  return s;
}

describe("perspective by default (AC-01, AC-06)", () => {
  it("the panel opens in perspective at today's angles, the pivot at the centre, zoom 1", () => {
    expect(CLOSED_3D).toMatchObject({ projection: "perspective", pivot: null, zoom: 1, ...DEFAULT_ANGLES });
    const f = view3dFrame(open3d().state);
    expect(f?.view).toEqual({ ...DEFAULT_ANGLES, pivot: null, zoom: 1, projection: "perspective" });
  });

  it("the panel's view model carries the whole view", () => {
    const s = open3d();
    expect(buildViewModel(s.state, s.host).view3d).toMatchObject({ yaw: 225, tilt: 35, pivot: null, zoom: 1, projection: "perspective" });
  });

  it("a card draws in perspective at the default pivot and zoom", () => {
    const f = cardFrame3d(studioDoc(), "s0", null, 300, 40);
    expect(f?.view).toEqual({ yaw: 300, tilt: 40, pivot: null, zoom: 1, projection: "perspective" });
  });

  it("look draws in perspective, or orthographic when asked", () => {
    const doc = studioDoc();
    const seen = lookScene3d(doc, "s0", DEFAULT_ANGLES);
    const ortho = lookScene3d(doc, "s0", DEFAULT_ANGLES, undefined, false, "orthographic");
    if ("refused" in seen || "refused" in ortho) throw new Error("refused");
    expect(seen.view.projection).toBe("perspective");
    expect(ortho.view.projection).toBe("orthographic");
  });

  it("the orbit holds the tilt to 17.5 in perspective", () => {
    const s = open3d();
    s.ui({ type: "orbit3d", dx: 0, dy: -200 }); // up lowers the tilt: 80° asked, from 35
    expect(s.state.view3d.tilt).toBe(17.5);
  });

  it("look refuses a tilt under the lowest, naming the range, and draws at it", () => {
    const doc = studioDoc();
    expect(lookScene3d(doc, "s0", { yaw: 225, tilt: 10 })).toEqual({ refused: "The tilt is 17.5 to 90 degrees" });
    expect("refused" in lookScene3d(doc, "s0", { yaw: 225, tilt: 17.5 })).toBe(false);
    expect("refused" in lookScene3d(doc, "s0", { yaw: 225, tilt: 10 }, undefined, false, "orthographic")).toBe(false);
  });

  it("the panel and look build one camera from the same view (real3d.23)", () => {
    const s = open3d();
    const f = view3dFrame(s.state);
    const seen = lookScene3d(s.doc(), "s0", DEFAULT_ANGLES);
    if (f === null || "refused" in seen) throw new Error("no picture");
    const bounds = shellBounds(s.doc());
    if (!bounds) throw new Error("no walls");
    expect(camera3d(f.scene.bounds, f.view).matrix).toEqual(camera3d(seen.bounds, seen.view).matrix);
  });
});
