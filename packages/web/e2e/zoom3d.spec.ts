import { expect, test, type Page } from "@playwright/test";
import { drawRectRoom } from "./support/canvas";
import { STYLE_3D } from "@fm/editor";
import { angles3d, panelPixels, view3d } from "./support/probe3d";

// Zoom and pan in the 3D panel (camera3d step 07, AC-02, AC-04): Ctrl or ⌘ with the wheel zooms at the cursor, any other
// wheel pans, a middle-button drag pans, a primary drag still orbits; the panel takes the wheel, so neither the page nor
// the plan moves; the picture's tooltip names the gestures (camera3d.17).

const canvasOf = (page: Page) => page.getByTestId("canvas");
const host = (page: Page) => page.getByTestId("view3d");

/** A local 6 × 4 room with the 3D view open in split. */
async function room(page: Page): Promise<void> {
  await page.goto("/?name=Alice&server=off");
  await expect(canvasOf(page)).toBeVisible();
  await drawRectRoom(page, canvasOf(page), 6, 4);
  await page.keyboard.press("3");
  await page.keyboard.press("Shift+Digit3");
  await expect(page.locator('[data-testid="view3d"] canvas')).toHaveCount(1);
}

async function centre(page: Page): Promise<{ x: number; y: number }> {
  const box = await host(page).boundingBox();
  if (box === null) throw new Error("no 3D host");
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

test("Ctrl with the wheel zooms the 3D view at the cursor; neither the page nor the plan moves (AC-02)", async ({ page }) => {
  await room(page);
  const c = await centre(page);
  await page.mouse.move(c.x + 30, c.y - 20); // over the panel first: leaving the plan clears its hover
  await page.waitForTimeout(300);
  // The plan above the docked panel: the canvas's box runs under the dock, so its own screenshot would show the panel.
  const [canvasBox, panelBox] = [await canvasOf(page).boundingBox(), await host(page).boundingBox()];
  if (canvasBox === null || panelBox === null) throw new Error("no canvas or panel");
  const clip = { x: canvasBox.x, y: canvasBox.y, width: canvasBox.width, height: Math.min(canvasBox.height, panelBox.y - 40 - canvasBox.y) };
  expect(clip.height).toBeGreaterThan(100);
  const plan = await page.screenshot({ clip });
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, -120);
  await page.keyboard.up("Control");
  await expect.poll(async () => (await view3d(page)).zoom).toBeGreaterThan(1.5);
  expect(await page.evaluate(() => [window.scrollX, window.scrollY])).toEqual([0, 0]);
  expect((await page.screenshot({ clip })).equals(plan), "the plan's picture is unchanged").toBe(true);
});

test("the plain wheel pans the 3D view, its zoom kept (AC-04)", async ({ page }) => {
  await room(page);
  const c = await centre(page);
  await page.mouse.move(c.x, c.y);
  await page.mouse.wheel(40, 30);
  await expect.poll(async () => (await view3d(page)).pivot).not.toBeNull();
  expect((await view3d(page)).zoom).toBe(1);
});

test("a middle-button drag pans; a primary drag still orbits (AC-04)", async ({ page }) => {
  await room(page);
  const c = await centre(page);
  await page.mouse.move(c.x, c.y);
  await page.mouse.down({ button: "middle" });
  await page.mouse.move(c.x + 60, c.y + 20, { steps: 10 });
  await page.mouse.up({ button: "middle" });
  const panned = await view3d(page);
  expect(panned.pivot).not.toBeNull();
  expect([panned.yaw, panned.tilt]).toEqual([225, 35]);
  await page.mouse.move(c.x, c.y);
  await page.mouse.down();
  await page.mouse.move(c.x + 50, c.y, { steps: 10 });
  await page.mouse.up();
  expect((await angles3d(page)).yaw).not.toBe(225);
  expect((await view3d(page)).pivot).toEqual(panned.pivot);
});

test("the picture's tooltip names the gestures (camera3d.17)", async ({ page }) => {
  await room(page);
  await expect(host(page)).toHaveAttribute("title", /Drag to turn · (Ctrl|⌘)\+wheel or pinch to zoom · Wheel to pan · Double-click to reset/);
});

test("zoomed in, the picture fills a panel wider than tall, past the old centred square (AC-09, camera3d.49)", async ({ page }) => {
  await room(page);
  const c = await centre(page);
  await page.mouse.move(c.x, c.y);
  await page.keyboard.down("Control");
  for (let i = 0; i < 4; i++) await page.mouse.wheel(0, -100);
  await page.keyboard.up("Control");
  await expect.poll(async () => (await view3d(page)).zoom).toBeGreaterThan(2);
  await page.waitForTimeout(300);
  const { width, height, rgb } = await panelPixels(page);
  expect(width, "the docked panel is wider than tall").toBeGreaterThan(height * 1.3);
  const side = Math.min(width, height);
  const bg = [1, 3, 5].map((k) => parseInt(STYLE_3D.background.slice(k, k + 2), 16));
  // Pixels drawn (not the background) in the strips either side of where the centred square used to end.
  let drawn = 0;
  for (let y = 0; y < height; y += 2) {
    for (const x of [...Array.from({ length: 20 }, (_, i) => Math.floor((width - side) / 2) - 25 + i), ...Array.from({ length: 20 }, (_, i) => Math.ceil((width + side) / 2) + 5 + i)]) {
      const k = (y * width + x) * 3;
      if ([0, 1, 2].some((ch) => Math.abs((rgb[k + ch] ?? 0) - (bg[ch] ?? 0)) > 12)) drawn++;
    }
  }
  expect(drawn, "pixels drawn beyond the old square's sides").toBeGreaterThan(200);
});
