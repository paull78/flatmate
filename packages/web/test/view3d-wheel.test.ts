import { describe, expect, it } from "vitest";
import { view3dWheel } from "../src/panels/view3d-wheel";

// The 3D panel's wheel (camera3d step 07, AC-02, AC-04): Ctrl or ⌘ with the wheel, or a pinch, zooms at the cursor's
// place in the picture's centred square; any other wheel pans, the content moving as the plan's does.

const wheel = (clientX: number, clientY: number, deltaX: number, deltaY: number, mods: { ctrl?: boolean; meta?: boolean } = {}, deltaMode = 0) => ({
  clientX, clientY, deltaX, deltaY, deltaMode, shiftKey: false, altKey: false, ctrlKey: mods.ctrl ?? false, metaKey: mods.meta ?? false,
});
// A 500 × 300 host at (100, 50): its picture is the centred 300 px square from x 200 to 500.
const host = { left: 100, top: 50, width: 500, height: 300 };

describe("view3dWheel", () => {
  it("Ctrl with the wheel zooms at the cursor's place in the picture's square, y up", () => {
    expect(view3dWheel(wheel(350, 200, 0, -40, { ctrl: true }), host)).toEqual({ type: "zoom3d", at: { x: 0, y: 0 }, deltaY: -40 });
    expect(view3dWheel(wheel(500, 50, 0, 10, { ctrl: true }), host)).toEqual({ type: "zoom3d", at: { x: 1, y: 1 }, deltaY: 10 });
    expect(view3dWheel(wheel(200, 350, 0, 10, { meta: true }), host)).toEqual({ type: "zoom3d", at: { x: -1, y: -1 }, deltaY: 10 });
  });

  it("any other wheel pans, the hand's move the opposite of the deltas, over the square's side", () => {
    expect(view3dWheel(wheel(350, 200, 12, -30), host)).toEqual({ type: "pan3d", dx: -12, dy: 30, side: 300 });
  });

  it("lines and pages read in pixels, as the plan's wheel", () => {
    expect(view3dWheel(wheel(350, 200, 0, 3, { ctrl: true }, 1), host)).toEqual({ type: "zoom3d", at: { x: 0, y: 0 }, deltaY: 48 });
  });
});
