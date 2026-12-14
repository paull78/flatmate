import { expect, test, type Page } from "@playwright/test";
import { STYLE_3D, type Point3 } from "@fm/editor";
import { SHADOW } from "@fm/render";
import { drawRectRoom } from "./support/canvas";
import { screenPixel } from "./support/pixels";
import { offBy, panel, rgbOf, ROOM, screen3d } from "./support/probe3d";
import { canvasOf } from "./support/app-driver";

// The sun's shadows in the panel (AC-01, AC-03, AC-07): drawRectRoom's 6 × 4 m room under 2.50 walls, sun from the
// north-west 55° up. The north and west walls shade the floor along them, about 1.2 m out (2.5 / tan 55° on the
// diagonal); the floor's middle south is lit. A wall the cutaway hides still casts (shadows.20), so the shade stays as
// the view turns.

const IN_SHADE: Point3 = { x: 0.5, y: 3.4, z: 0 };
const LIT: Point3 = { x: 4.2, y: 1.2, z: 0 };

async function floorAt(page: Page, p: Point3): Promise<number[]> {
  const s = await screen3d(page, ROOM, p);
  return screenPixel(page, s.x, s.y);
}

async function roomIn3d(page: Page): Promise<void> {
  await page.goto("/?name=Alice&server=off");
  await expect(canvasOf(page)).toBeVisible();
  await drawRectRoom(page, canvasOf(page), 6, 4);
  await page.keyboard.press("Escape");
  await page.keyboard.press("3");
  await page.keyboard.press("Shift+Digit3");
  await expect(panel(page)).toHaveAttribute("data-size", "split");
}

test("the floor by the north-west walls is the lit floor times SHADOW, and stays so as the view turns", async ({ page }) => {
  await roomIn3d(page);
  const floor = rgbOf(STYLE_3D.floor);
  const shade = floor.map((c) => Math.round(c * SHADOW));
  await expect.poll(async () => offBy(await floorAt(page, LIT), floor), { message: "the lit floor" }).toBeLessThanOrEqual(3);
  await expect.poll(async () => offBy(await floorAt(page, IN_SHADE), shade), { message: "the floor in the walls' shadow" }).toBeLessThanOrEqual(3);
  const yaw = await panel(page).getAttribute("data-yaw");
  await page.keyboard.press("]");
  await expect(panel(page)).not.toHaveAttribute("data-yaw", yaw ?? "");
  await expect.poll(async () => offBy(await floorAt(page, IN_SHADE), shade), { message: "the same shade from the next corner" }).toBeLessThanOrEqual(3);
  await expect.poll(async () => offBy(await floorAt(page, LIT), floor), { message: "the same lit floor from the next corner" }).toBeLessThanOrEqual(3);
});

test("the corner Lighting popover stays inside its frame and controls shadows at 1040 px", async ({ page }) => {
  await roomIn3d(page);
  await page.setViewportSize({ width: 1040, height: 900 });
  await page.keyboard.press("Shift+Digit3"); // review the small corner panel, where the canvas used to cover the popover
  const frame = panel(page);
  await expect(frame).toHaveAttribute("data-size", "corner");
  await page.getByTestId("lighting-button").click();
  const popover = page.getByTestId("lighting-popover");
  await expect(popover).toBeVisible();
  const bounds = await frame.boundingBox();
  const roofControl = page.getByRole("checkbox", { name: "Roof casts shadows" });
  const target = await roofControl.boundingBox();
  expect(bounds).not.toBeNull();
  expect(target).not.toBeNull();
  expect(target!.x).toBeGreaterThanOrEqual(bounds!.x);
  expect(target!.x + target!.width).toBeLessThanOrEqual(bounds!.x + bounds!.width);
  expect(target!.y + target!.height).toBeLessThanOrEqual(bounds!.y + bounds!.height);

  // Keep the 1040px corner target check, then dock so all known floor probes remain comfortably visible.
  await page.getByTestId("lighting-button").click();
  await page.locator('[data-action="size3d"]').click();
  await expect(frame).toHaveAttribute("data-size", "split");
  await page.getByTestId("lighting-button").click();
  const floor = rgbOf(STYLE_3D.floor);
  const shade = floor.map((c) => Math.round(c * SHADOW));
  const shadows = page.getByRole("checkbox", { name: "Shadows", exact: true });
  await shadows.uncheck();
  await page.getByTestId("lighting-button").click();
  await expect.poll(async () => offBy(await floorAt(page, IN_SHADE), floor), { message: "shadows switch off" }).toBeLessThanOrEqual(3);
  await page.getByTestId("lighting-button").click();
  await shadows.check();
  await page.getByTestId("lighting-button").click();
  await expect.poll(async () => offBy(await floorAt(page, IN_SHADE), shade), { message: "shadows switch back on" }).toBeLessThanOrEqual(3);

  await page.getByTestId("lighting-button").click();
  const direction = page.getByRole("textbox", { name: "Sun direction" });
  await direction.fill("90");
  await direction.press("Enter");
  await expect(direction).toHaveValue("90");
  const height = page.getByRole("textbox", { name: "Sun height" });
  await height.fill("89");
  await height.press("Enter");
  await expect(height).toHaveValue("89");
  await roofControl.check();
  await page.getByTestId("lighting-button").click();
  await expect.poll(async () => offBy(await floorAt(page, LIT), shade), { message: "hidden flat ceiling casts on the lit floor point" }).toBeLessThanOrEqual(3);
  await page.getByTestId("lighting-button").click();
  await roofControl.uncheck();
  await page.getByTestId("lighting-button").click();
  await expect.poll(async () => offBy(await floorAt(page, LIT), floor), { message: "flat roof casting switch off" }).toBeLessThanOrEqual(3);
});

test("sun angle sliders update during a drag and stay independent", async ({ page }) => {
  await roomIn3d(page);
  await page.getByTestId("lighting-button").click();
  const direction = page.getByRole("slider", { name: "Sun direction" });
  const directionText = page.getByRole("textbox", { name: "Sun direction" });
  const height = page.getByRole("slider", { name: "Sun height" });
  const heightText = page.getByRole("textbox", { name: "Sun height" });
  await expect(direction).toHaveAttribute("min", "0");
  await expect(direction).toHaveAttribute("max", "360");
  await expect(direction).toHaveAttribute("step", "1");
  await expect(direction).toHaveAttribute("aria-valuetext", "315 degrees");
  await expect(directionText).toHaveValue("315");
  await expect(heightText).toHaveValue("55");

  const bounds = await direction.boundingBox();
  expect(bounds).not.toBeNull();
  const startX = bounds!.x + (315 / 360) * bounds!.width;
  const eastBearingX = bounds!.x + 0.25 * bounds!.width;
  const centerY = bounds!.y + bounds!.height / 2;
  await page.mouse.move(startX, centerY);
  await page.mouse.down();
  await page.mouse.move(eastBearingX, centerY, { steps: 6 });
  await expect(directionText).not.toHaveValue("315");
  await expect(direction).not.toHaveAttribute("aria-valuetext", "315 degrees");
  await expect(heightText).toHaveValue("55");
  await page.mouse.up();

  await height.focus();
  await page.keyboard.press("ArrowUp");
  await expect(heightText).toHaveValue("56");
  await expect(directionText).not.toHaveValue("315");
});
