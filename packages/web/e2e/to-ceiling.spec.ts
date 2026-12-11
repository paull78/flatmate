import { expect, test, type Page } from "@playwright/test";
import type { Bounds3, Point3 } from "@fm/editor";
import { isRecord } from "@fm/protocol";
import { clickAt } from "./support/canvas";
import { canvasOf, frames, waitSaved } from "./support/app-driver";
import { startMcp } from "./support/mcp-stdio";
import { panelPixels, projector3d } from "./support/probe3d";
import { SERVER } from "./support/server";
import { deleteProjects } from "./support/stored";

// A window To ceiling in the browser (AC-01, AC-08; gablewin.16). Claude draws a 6 × 4 room under a 45° gable whose
// ridge runs along x (eaves 2.00, ridge 4.10 at y 2), so the right wall (x 6) is a gable end, with a fixed window on it
// from y 1.4 to 2.6, sill 0.90, head 2.10. In the WebGL panel, a point of the wall's inside face over the window, above
// its head and under the slope, reads wall; the To ceiling switch in Properties turns it to glass, and undo back.

/** One panel sample (frames, then a screenshot) can take seconds under load: the polls wait on its answer, not a set time. */
const PANEL_POLL_MS = 30_000;

let project = "";
test.afterEach(async () => {
  if (project !== "") await deleteProjects([project]);
  project = "";
});

/** Claude's drawing; the frame the 3D view fits (its top the ridge). */
async function gableEnd(): Promise<Bounds3> {
  const claude = await startMcp(SERVER);
  try {
    project = `zz-to-ceiling-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    await claude.call("create_project", { name: project });
    await claude.call("draw_room", { corner: { x: 0, y: 0 }, width: 6, depth: 4 });
    await claude.call("set_ceiling", { shape: "gable", falls: "lower", height: 2, pitch: 45 });
    const room: unknown = await claude.call("get_drawing");
    const walls = isRecord(room) && Array.isArray(room.walls) ? room.walls.filter(isRecord) : [];
    const right = walls.find((w) => Array.isArray(w.from) && Array.isArray(w.to) && w.from[0] === 6 && w.to[0] === 6);
    if (!right || typeof right.id !== "string" || !Array.isArray(right.from)) throw new Error("no right wall");
    const offset = right.from[1] === 0 ? 1.4 : Number(right.from[1]) - 2.6; // y 1.4–2.6 whichever way the wall runs
    await claude.call("add_window", { wall: right.id, offset, width: 1.2 });
    const roof = isRecord(room) && isRecord(room.roof) ? room.roof : null;
    if (!roof || typeof roof.highSide !== "number") throw new Error("no roof");
    return { min: { x: -0.1, y: -0.1 }, max: { x: 6.1, y: 4.1 }, top: roof.highSide };
  } finally {
    claude.close();
  }
}

async function open(page: Page): Promise<void> {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.goto(`/?name=Viewer&server=${encodeURIComponent(SERVER)}`);
  await page.getByRole("button", { name: project, exact: true }).click({ timeout: 60_000 });
  await expect(page.getByTestId("project-name")).toHaveText(project);
}

test("the To ceiling switch fills a gable end's window up to the slope in 3D, and undo brings it back (AC-01, AC-08)", async ({ page }) => {
  // Three panel polls of up to PANEL_POLL_MS each, and the drawing and page before them: under load they don't fit the
  // default 30 s test limit (toolsreview.24, toolsreview.25).
  test.setTimeout(4 * PANEL_POLL_MS);
  const bounds = await gableEnd();
  await open(page);
  await page.keyboard.press("3");
  await page.keyboard.press("Shift+Digit3"); // the plan and the 3D view side by side
  await expect(page.locator('[data-testid="view3d"] canvas')).toHaveCount(1);
  /** The colour at a point of the right wall's inside face (x 5.9). */
  const colour = async (p: Point3): Promise<number[]> => {
    await frames(page);
    const { x, y, rgb, width } = await panelPixels(page);
    const q = (await projector3d(page, bounds)).at(p);
    const k = Math.round(q.y - y) * width + Math.round(q.x - x);
    return [0, 1, 2].map((c) => rgb[k * 3 + c] ?? 0);
  };
  const glassy = (c: number[]): boolean => (c[2] ?? 0) - (c[0] ?? 0) > 20;
  const over = { x: 5.9, y: 2, z: 3.3 }; // above the 2.10 head, under the top's 4.00 at the apex
  await expect.poll(async () => glassy(await colour(over)), { message: "wall over the window", timeout: PANEL_POLL_MS }).toBe(false);

  await page.keyboard.press("v");
  await clickAt(page, canvasOf(page), { x: 6, y: 2 });
  const toCeiling = page.locator('[data-field-id="toCeiling"]');
  await expect(page.locator('[data-field-id="sill"]')).toHaveValue("0.90");
  await toCeiling.click();
  await expect(page.locator('[data-field-id="height"]')).toHaveValue("To ceiling");
  await expect.poll(async () => glassy(await colour(over)), { message: "glass up to the slope", timeout: PANEL_POLL_MS }).toBe(true);

  await waitSaved(page);
  await page.keyboard.press("ControlOrMeta+z");
  await expect.poll(async () => glassy(await colour(over)), { message: "wall again after undo", timeout: PANEL_POLL_MS }).toBe(false);
});
