import { expect, test } from "@playwright/test";
import { canvasOf, field } from "./support/app-driver";
import { clickAt, dragFromTo, drawRectRoom } from "./support/canvas";
import { pickOpeningKind } from "./support/opening-kind";
import { toast } from "./support/toasts";

// Dormers in the browser (spec dormers, AC-07, AC-10, AC-11, AC-12): under a gable at eave 0.80 m and 45° the Opening
// tool offers Dormer; a click over the lower slope adds the default dormer, 1.60 m wide, its front on the eave wall
// (y 0, its body −0.10…0.10) centred on the pointer, x 2.20–3.80. A default window placed on that wall at x 3 (1.00 m wide) sits in its front;
// dragging the dormer 0.50 m along the eave carries the window, so the wall at x 3.75 is then the window's; Delete
// removes both and says so. drawRectRoom's 6 × 4 m room: inner faces x 0.1–5.9, y 0.1–3.9.

test("places a dormer, a window in its front, slides both and deletes both; 3D with Roof on (AC-07, AC-10, AC-11, AC-12)", async ({ page }) => {
  await page.goto("/?name=Alice&server=off");
  await expect(canvasOf(page)).toBeVisible();
  const canvas = canvasOf(page);
  await drawRectRoom(page, canvas, 6, 4);
  await page.keyboard.press("v");
  await page.keyboard.press("Escape");
  await field(page, "ceiling.shape").locator('[data-value="gable"]').click();
  for (const [id, value, shown] of [["ceiling.height", "0.8", "0.80"], ["ceiling.pitch", "45", "45.0"]] as const) {
    await field(page, id).fill(value);
    await field(page, id).press("Enter");
    await expect(field(page, id)).toHaveValue(shown);
  }

  await page.keyboard.press("d");
  await pickOpeningKind(page, "dormer");
  await expect(page.getByTestId("command-bar")).toContainText("Click over a slope to place");
  await clickAt(page, canvas, { x: 3, y: 1 });
  await expect(field(page, "width")).toHaveValue("1.60");
  await expect(field(page, "height")).toHaveValue("2.20");
  await expect(field(page, "depth")).toHaveValue("1.53"); // (2.20 − 0.80) ÷ (1 − tan 5°)

  await pickOpeningKind(page, "window");
  await clickAt(page, canvas, { x: 3, y: 0 }); // x 2.50–3.50, inside the front
  await page.keyboard.press("Escape");
  await page.keyboard.press("v");
  await clickAt(page, canvas, { x: 3, y: 0 });
  await expect(field(page, "kind")).toContainText("Fixed window");
  await page.keyboard.press("Escape");

  await clickAt(page, canvas, { x: 3, y: 1 }); // selects the dormer
  await expect(field(page, "depth")).toHaveValue("1.53");
  await dragFromTo(page, canvas, { x: 3, y: 1 }, { x: 3.5, y: 1 });
  await page.keyboard.press("Escape");
  await clickAt(page, canvas, { x: 3.75, y: 0 }); // past the window's old end, inside its new span 3.00–4.00
  await expect(field(page, "kind")).toContainText("Fixed window");
  await page.keyboard.press("Escape");

  await clickAt(page, canvas, { x: 3.5, y: 1 });
  await expect(field(page, "depth")).toHaveValue("1.53");
  await page.keyboard.press("Delete");
  await expect(toast(page)).toContainText("Deleted the dormer and 1 window");
  await clickAt(page, canvas, { x: 3.5, y: 0 });
  await expect(field(page, "kind")).toHaveCount(0); // the wall, no window left
  await page.keyboard.press("Control+z");

  await page.keyboard.press("Escape");
  await page.keyboard.press("3");
  const roof = page.locator('[data-action="roof3d"]');
  await roof.click();
  await expect(roof).toHaveAttribute("aria-pressed", "true");
  await page.screenshot({ path: test.info().outputPath("dormer-3d.png") });
});
