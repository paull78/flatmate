import { expect, test, type Locator, type Page } from "@playwright/test";
import { canvasOf, openProject } from "./support/app-driver";
import { clickAt, drawRoomWithDivider } from "./support/canvas";
import { SERVER } from "./support/server";

// The floating bar at 1280 × 720 with Properties open (sweep AC-04, sweep.14): it may wrap, a stated limit, but by
// groups, its buttons full size (34 px), and nothing past the canvas, for every tool. A group's buttons share one row:
// a group wider than the canvas wraps too, which this width never asks for.

async function check(page: Page, bar: Locator, tool: string): Promise<void> {
  const canvas = await canvasOf(page).boundingBox();
  if (!canvas) throw new Error("no canvas");
  const facts = await bar.evaluate((el, c) => {
    const controls = [...el.querySelectorAll("button, label")].map((e) => e.getBoundingClientRect());
    const groups = [...el.querySelectorAll(":scope > .bar-group, :scope > .bar-steps")].map((g) => new Set([...g.children].map((k) => Math.round(k.getBoundingClientRect().top))).size);
    const icons = [...el.querySelectorAll(".fm-icon-button")].map((b) => Math.round(b.getBoundingClientRect().width));
    return {
      spilled: controls.filter((r) => r.left < c.x - 0.5 || r.right > c.x + c.width + 0.5).length,
      splitGroups: groups.filter((rows) => rows > 1).length,
      small: icons.filter((w) => w < 34).length,
    };
  }, canvas);
  expect(facts, tool).toEqual({ spilled: 0, splitGroups: 0, small: 0 });
}

test("at 1280 × 720 with Properties open the floating bar wraps by groups, full size, nothing past the canvas (AC-04)", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto(`/?name=Alice&server=${encodeURIComponent(SERVER)}&renderer=canvas2d`);
  await openProject(page, `Bar row ${Date.now()}`);
  const canvas = canvasOf(page);
  await drawRoomWithDivider(page, canvas);
  await page.keyboard.press("Escape");
  await page.keyboard.press("v");
  await clickAt(page, canvas, { x: 1.5, y: 0 }); // the bottom-left wall
  await expect(page.getByTestId("properties")).toBeVisible();
  const bar = page.getByTestId("floating-bar");
  await check(page, bar, "select");
  for (const tool of ["wall", "zone", "object", "opening", "column"]) {
    const button = bar.locator(`[data-tool="${tool}"]`);
    if ((await button.count()) === 0 || (await button.isDisabled())) continue;
    await button.click();
    await expect(page.getByTestId("properties")).toBeVisible();
    await check(page, bar, tool);
  }
  await bar.screenshot({ path: test.info().outputPath("floating-bar-1280x720.png") });
});
