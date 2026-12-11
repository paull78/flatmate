import { expect, test, type Locator, type Page } from "@playwright/test";
import { DEMO_URL } from "./support/demo";
import { pickCard } from "./support/palette";
import { toast } from "./support/toasts";

// A piece that fits lower (fitlower AC-01, AC-02, AC-03), on the Tree house in the demo: a wall light, 0.22 tall at
// 1.70 by default, doesn't fit on the loft's west gable (the loft at +2.30 under a 4.16 ridge) nor low under the south
// slope at the floor; its ghost drops to the highest elevation that fits and a click places it. Then Properties'
// Elevation moves it. The drop clears the roof's members too (dropclear). The demo frames a sample on its walls' joints (`frameBox`, a 48 px margin), so the canvas's
// camera is worked out here from the sample's own file.

const FRAME_MARGIN_PX = 48; // packages/editor/src/underlay.ts
type XY = { x: number; y: number };
type Camera = { centre: XY; zoom: number; box: { x: number; y: number; width: number; height: number } };

async function cameraOf(page: Page, canvas: Locator): Promise<Camera> {
  const box = await canvas.boundingBox();
  if (box === null) throw new Error("no canvas");
  const sample = (await (await page.request.get(`${DEMO_URL}samples/tree-house.json`)).json()) as { doc: { joints: Record<string, XY> } };
  const js = Object.values(sample.doc.joints);
  const [x0, x1, y0, y1] = [Math.min(...js.map((j) => j.x)), Math.max(...js.map((j) => j.x)), Math.min(...js.map((j) => j.y)), Math.max(...js.map((j) => j.y))];
  const zoom = Math.min((box.width - 2 * FRAME_MARGIN_PX) / (x1 - x0), (box.height - 2 * FRAME_MARGIN_PX) / (y1 - y0));
  return { centre: { x: (x0 + x1) / 2, y: (y0 + y1) / 2 }, zoom, box };
}

async function clickWorld(page: Page, cam: Camera, p: XY): Promise<void> {
  const sx = cam.box.x + cam.box.width / 2 + (p.x - cam.centre.x) * cam.zoom;
  const sy = cam.box.y + cam.box.height / 2 - (p.y - cam.centre.y) * cam.zoom;
  await page.mouse.move(sx, sy, { steps: 4 });
  await page.mouse.down();
  await page.mouse.up();
}

const field = (page: Page, id: string): Locator => page.locator(`[data-field-id="${id}"]`);

/** Places a wall light by a click at `at`, then selects it with the Select tool. */
async function placeLight(page: Page, cam: Camera, at: XY): Promise<void> {
  await pickCard(page, "wallLight");
  await clickWorld(page, cam, at);
  await expect(toast(page)).toHaveCount(0); // a red ghost's click toasts its refusal
  await page.keyboard.press("Escape");
  await clickWorld(page, cam, at);
  await expect(field(page, "name")).toHaveValue("Wall light");
}

test("a wall light fits lower on the Tree house: on the loft's gable over the bed's head clear of the end rafter, and under the low slope; Elevation edits it (fitlower AC-01, AC-02, AC-03; dropclear AC-01)", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1000 }); // Properties shows Elevation without scrolling
  await page.goto(`${DEMO_URL}?sample=tree-house`);
  await expect(page.getByTestId("project-name")).toHaveText("Tree house");
  const cam = await cameraOf(page, page.getByTestId("canvas"));
  const strip = page.getByTestId("level-strip");

  // The loft: the sample's own wall light over the bed's head comes off first, so the new one has its place.
  const OVER_BED = { x: 0.21, y: 2.4 };
  await strip.locator('button[data-level="loft/k0"]').click();
  await clickWorld(page, cam, OVER_BED);
  await expect(field(page, "name")).toHaveValue("Wall light");
  await page.keyboard.press("Delete");
  await expect(field(page, "name")).toHaveCount(0);
  await placeLight(page, cam, OVER_BED);
  // Dropped from its default as high as the gable's end rafter allows: 1.353, shown 1.35, not the slope's 1.53
  // (dropclear AC-01; the members check is samples-attic's dropclear AC-02).
  await expect(field(page, "elevation.standard")).toHaveValue("1.35");
  await expect(field(page, "height.standard")).toHaveValue("0.22"); // its height kept

  // Its value shows beside a long unit, "m above Sleeping loft" (fitlower.06): the box keeps a width.
  expect((await field(page, "elevation.standard").boundingBox())?.width ?? 0).toBeGreaterThan(20);
  // Properties' Elevation still edits it.
  await field(page, "elevation.standard").fill("1.20");
  await field(page, "elevation.standard").press("Enter");
  await expect(field(page, "elevation.standard")).toHaveValue("1.20");

  // The floor, under the south slope by the bathroom's west wall: 0.90 under the west end rafter, where the slope
  // alone would allow about 1.06 (dropclear).
  await strip.locator('button[data-level="floor"]').click();
  const LOW = { x: 0.21, y: 0.8 };
  await placeLight(page, cam, LOW);
  await expect(field(page, "elevation.standard")).toHaveValue("0.90");
  await expect(field(page, "height.standard")).toHaveValue("0.22");
});
