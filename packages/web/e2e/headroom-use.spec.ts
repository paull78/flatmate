import { expect, test } from "@playwright/test";
import { clickAt, drawRectRoom } from "./support/canvas";
import { canvasOf, field } from "./support/app-driver";
import { pickCard } from "./support/palette";

// Headroom per use in the browser (headuse.02, AC-01): under a shed whose low wall is typed down to 1.20 m, a sofa
// facing the low wall in the middle of the room has its front zone across the 2.00 m line, so the warnings list it as
// blocked by the roof; placing it is not refused. drawRectRoom's 6 × 4 m room: inner faces x 0.1–5.9, y 0.1–3.9.

test("a sofa whose front zone crosses the 2.00 m line is listed as blocked by the roof (AC-01)", async ({ page }) => {
  await page.goto("/?name=Alice&server=off");
  await expect(canvasOf(page)).toBeVisible();
  await drawRectRoom(page, canvasOf(page), 6, 4);
  await page.keyboard.press("v");
  await page.keyboard.press("Escape");
  await field(page, "ceiling.shape").locator('[data-value="shed"]').click();
  await field(page, "ceiling.height").fill("1.2");
  await field(page, "ceiling.height").press("Enter");
  await expect(field(page, "ceiling.height")).toHaveValue("1.20");
  await pickCard(page, "sofa");
  await clickAt(page, canvasOf(page), { x: 3, y: 2.2 });
  await page.keyboard.press("Escape");
  await page.keyboard.press("v");
  await page.getByTestId("warnings-button").click();
  await expect(page.getByTestId("warnings-list").getByRole("menuitem")).toContainText(["Sofa's front is blocked by the roof"]);
  await page.screenshot({ path: test.info().outputPath("headroom-use.png") });
});
