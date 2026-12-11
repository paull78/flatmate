import { expect, test } from "@playwright/test";
import { clickAt, drawRectRoom } from "./support/canvas";
import { pickOpeningKind } from "./support/opening-kind";
import { canvasOf, field } from "./support/app-driver";

// Roof windows in the browser (spec roofwin, AC-01, AC-04, AC-06): under a shed the Opening tool offers Roof window; a
// click over the roof places one and selects it, Properties shows its preset and sizes, and the 3D panel with the Roof
// switch on draws it. drawRectRoom's 6 × 4 m room: inner faces x 0.1–5.9, y 0.1–3.9.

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

// A balcony roof window at the eave (balconywin AC-06, AC-07, AC-13): the shed's default falls −y at 10°, so a 2.52 m
// window is 2.482 m of plan, half 1.241; the eave wall's body is y −0.10…0.10. Pointed with its low side at −0.07 it
// snaps to the eave and lands on the wall's inner face: centre y 0.10 + 1.241, shown 1.34 (1.14 on the box's edge).
test("places a balcony roof window at the eave, off the wall, with no warning; Type switches (AC-06, AC-07, AC-13)", async ({ page }) => {
  await page.goto("/?name=Alice&server=off");
  await expect(canvasOf(page)).toBeVisible();
  await drawRectRoom(page, canvasOf(page), 6, 4);
  await page.keyboard.press("v");
  await page.keyboard.press("Escape");
  await field(page, "ceiling.shape").locator('[data-value="shed"]').click();
  await page.keyboard.press("d");
  await pickOpeningKind(page, "balconyRoofWindow");
  await expect(page.getByTestId("opening-kind")).toContainText("Balcony roof window");
  await clickAt(page, canvasOf(page), { x: 3, y: -0.07 + 1.241 });
  await expect(field(page, "type")).toHaveValue("balcony");
  await expect(field(page, "preset")).toHaveValue("balconyLarge");
  await expect(field(page, "centre")).toHaveValue("3.00, 1.34");
  await expect(page.getByTestId("warnings-button")).toHaveCount(0);
  await page.screenshot({ path: test.info().outputPath("balcony-plan.png") });
  await field(page, "type").selectOption("plain");
  await expect(field(page, "preset")).toHaveValue("custom");
  await field(page, "type").selectOption("balcony");
  await expect(field(page, "preset")).toHaveValue("balconyLarge");
  await page.keyboard.press("Escape");
  await page.keyboard.press("3");
  await page.locator('[data-action="roof3d"]').click();
  await page.screenshot({ path: test.info().outputPath("balcony-3d.png") });
});
