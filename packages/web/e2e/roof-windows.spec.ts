import { expect, test, type Page } from "@playwright/test";
import { clickAt, drawRectRoom } from "./support/canvas";
import { pickOpeningKind } from "./support/opening-kind";

// Roof windows in the browser (spec roofwin, AC-01, AC-04, AC-06): under a shed the Opening tool offers Roof window; a
// click over the roof places one and selects it, Properties shows its preset and sizes, and the 3D panel with the Roof
// switch on draws it. drawRectRoom's 6 × 4 m room: inner faces x 0.1–5.9, y 0.1–3.9.

const canvasOf = (page: Page) => page.getByTestId("canvas");
const field = (page: Page, id: string) => page.locator(`[data-field-id="${id}"]`);

test("places a roof window under a shed and shows it in Properties and in 3D with Roof on (AC-01, AC-04, AC-06)", async ({ page }) => {
  await page.goto("/?name=Alice&server=off");
  await expect(canvasOf(page)).toBeVisible();
  await drawRectRoom(page, canvasOf(page), 6, 4);
  await page.keyboard.press("v");
  await page.keyboard.press("Escape");
  await field(page, "ceiling.shape").locator('[data-value="shed"]').click();
  await page.keyboard.press("d");
  await pickOpeningKind(page, "roofWindow");
  await expect(page.getByTestId("command-bar")).toContainText("Click over the roof to place");
  await clickAt(page, canvasOf(page), { x: 3, y: 2 });
  await expect(field(page, "preset")).toHaveValue("large");
  await expect(field(page, "width")).toHaveValue("0.78");
  await expect(field(page, "length")).toHaveValue("1.18");
  await page.keyboard.press("Escape");
  await page.keyboard.press("3");
  const roof = page.locator('[data-action="roof3d"]');
  await roof.click();
  await expect(roof).toHaveAttribute("aria-pressed", "true");
});
