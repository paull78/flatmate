import type { UiAction } from "@fm/editor";
import { wheelPixels } from "../wheel-units";

type WheelSource = { clientX: number; clientY: number; deltaX: number; deltaY: number; deltaMode: number; ctrlKey: boolean; metaKey: boolean };
type HostRect = { left: number; top: number; width: number; height: number };

/**
 * The 3D panel's wheel as the editor's action (camera3d.03, .04, step 07): with Ctrl or ⌘, or a pinch (Chrome and
 * Firefox send it as a Ctrl wheel), it zooms at the cursor's place in the picture, the host's centred square, from −1
 * to 1 with y up; any other wheel pans, the content moving as the plan's wheel moves it. Deltas read in pixels as the
 * plan's do (`wheelPixels`).
 */
export function view3dWheel(e: WheelSource, rect: HostRect): UiAction {
  const { deltaX, deltaY } = wheelPixels(e);
  const side = Math.min(rect.width, rect.height);
  if (e.ctrlKey || e.metaKey) {
    const [x, y] = [e.clientX - rect.left - (rect.width - side) / 2, e.clientY - rect.top - (rect.height - side) / 2];
    return { type: "zoom3d", at: { x: (x / side) * 2 - 1, y: 1 - (y / side) * 2 }, deltaY };
  }
  return { type: "pan3d", dx: -deltaX, dy: -deltaY, side };
}
