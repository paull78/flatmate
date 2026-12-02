import { expect, test, type Page } from "@playwright/test";
import { STYLE_3D } from "@fm/editor";
import { isRecord } from "@fm/protocol";
import { startMcp } from "./support/mcp-stdio";
import { distance, screenPixel } from "./support/pixels";
import { screen3d } from "./support/probe3d";
import { SERVER } from "./support/server";
import { deleteProjects } from "./support/stored";

// The Lofts switch in the panel (camera3d.50, step 12, AC-10): with a loft, the 3D title bar shows it, pressed while the
// lofts show; a click hides the loft, and the floor under it shows where its slab was.

let project = "";
test.afterEach(async () => {
  if (project !== "") await deleteProjects([project]);
  project = "";
});

const ROOM = { min: { x: -0.1, y: -0.1 }, max: { x: 6.1, y: 4.1 }, top: 3.05 };

/** The composited colour at the 3D panel's pixel where world point `p` lands. */
async function probe3d(page: Page, bounds: typeof ROOM, p: { x: number; y: number; z: number }): Promise<number[]> {
  const s = await screen3d(page, bounds, p);
  return screenPixel(page, s.x, s.y);
}

test("the Lofts switch hides the loft; the floor under it shows (AC-10)", async ({ page }) => {
  test.setTimeout(90_000);
  const claude = await startMcp(SERVER);
  try {
    project = `zz-lofts3d-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    await claude.call("create_project", { name: project });
    await claude.call("draw_room", { corner: { x: 0, y: 0 }, width: 6, depth: 4 });
    await claude.call("set_ceiling", { height: 3.05 });
    const added: unknown = await claude.call("add_deck", { preset: "loft", centre: { x: 1.5, y: 2 }, width: 2.8, depth: 3.8 });
    expect(isRecord(added) && isRecord(added.result) && typeof added.result.deck === "string").toBe(true);
    await page.setViewportSize({ width: 1600, height: 1200 });
    await page.goto(`/?name=Alice&server=${encodeURIComponent(SERVER)}`);
    await page.getByRole("button", { name: project, exact: true }).click({ timeout: 60_000 });
    await expect(page.getByTestId("project-name")).toHaveText(project);
    await page.keyboard.press("3");
    await page.keyboard.press("Shift+Digit3");
    const button = page.locator('[data-action="lofts3d"]');
    await expect(button).toHaveAttribute("aria-pressed", "true");
    await expect(button).toHaveAttribute("title", "Hide the lofts");
    // The middle of the loft's top, 2.15 up: the deck's colour, then, with the lofts hidden, what lies under it.
    const top = { x: 1.5, y: 2, z: 2.15 };
    await expect.poll(async () => distance(await probe3d(page, ROOM, top), STYLE_3D.deck.top)).toBeLessThanOrEqual(14);
    await button.click();
    await expect(button).toHaveAttribute("aria-pressed", "false");
    await expect(button).toHaveAttribute("title", "Show the lofts");
    await expect.poll(async () => distance(await probe3d(page, ROOM, top), STYLE_3D.deck.top)).toBeGreaterThan(14);
    await button.click();
    await expect.poll(async () => distance(await probe3d(page, ROOM, top), STYLE_3D.deck.top)).toBeLessThanOrEqual(14);
  } finally {
    claude.close();
  }
});
