// A wheel's deltas in pixels (camera3d step 07): browsers report lines or pages for some mice, and the plan's wheel and
// the 3D panel's must read them alike. Shared here, outside the adapters, so the panel can use it too.

const LINE_PX = 16;
const PAGE_PX = 800;

/** The wheel's deltas in CSS pixels, whatever its `deltaMode`. */
export function wheelPixels(e: { deltaX: number; deltaY: number; deltaMode: number }): { deltaX: number; deltaY: number } {
  const scale = e.deltaMode === 1 ? LINE_PX : e.deltaMode === 2 ? PAGE_PX : 1;
  return { deltaX: e.deltaX * scale, deltaY: e.deltaY * scale };
}
