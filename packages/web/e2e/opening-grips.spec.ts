import { expect, test, type Page } from "@playwright/test";
import { isRecord } from "@fm/protocol";
import { clickAt, dragFromTo } from "./support/canvas";
import { canvasOf, waitSaved } from "./support/app-driver";
import { startMcp } from "./support/mcp-stdio";
import { SERVER } from "./support/server";
import { deleteProjects } from "./support/stored";

// An opening's end grip in the browser (AC-09; opendrag.01, .02). Claude draws a 6 × 4 room and a 1.00 m window on its
// bottom wall from x 1.0 to 2.0; selected with the Select tool, its far grip dragged 0.40 m along the wall widens it to
// 1.40 m in Properties, and undo brings back 1.00.

let project = "";
test.afterEach(async () => {
  if (project !== "") await deleteProjects([project]);
  project = "";
});

/** Claude's drawing; the window's ends along x, and the end farther from the room's corner at x 0. */
async function room(): Promise<{ near: number; far: number }> {
  const claude = await startMcp(SERVER);
  try {
    project = `zz-grips-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    await claude.call("create_project", { name: project });
    await claude.call("draw_room", { corner: { x: 0, y: 0 }, width: 6, depth: 4 });
    const drawing: unknown = await claude.call("get_drawing");
    const walls = isRecord(drawing) && Array.isArray(drawing.walls) ? drawing.walls.filter(isRecord) : [];
    const bottom = walls.find((w) => Array.isArray(w.from) && Array.isArray(w.to) && w.from[1] === 0 && w.to[1] === 0);
    if (!bottom || typeof bottom.id !== "string" || !Array.isArray(bottom.from)) throw new Error("no bottom wall");
    await claude.call("add_window", { wall: bottom.id, offset: bottom.from[0] === 0 ? 1 : Number(bottom.from[0]) - 2, width: 1 });
    return { near: 1, far: 2 };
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

test("a window's end grip drags it wider, and undo brings it back (AC-09)", async ({ page }) => {
  const { far } = await room();
  await open(page);
  const canvas = canvasOf(page);
  await page.keyboard.press("v");
  await clickAt(page, canvas, { x: 1.5, y: 0 });
  const width = page.locator('[data-field-id="width"]');
  await expect(width).toHaveValue("1.00");
  await dragFromTo(page, canvas, { x: far, y: 0 }, { x: far + 0.4, y: 0 });
  await expect(width).toHaveValue("1.40");
  await waitSaved(page); // an undo pressed while the edit waits for its ack does nothing
  await page.keyboard.press("ControlOrMeta+z");
  await expect(width).toHaveValue("1.00");
});
