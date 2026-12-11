import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { PIECE_SWATCHES, pieceShades } from "@fm/editor";
import { clickAt, moveTo, type WorldPoint } from "./support/canvas";
import { canvasOf, frames, waitSaved } from "./support/app-driver";
import { startMcp } from "./support/mcp-stdio";
import { panelPixels, rgbOf } from "./support/probe3d";
import { SERVER } from "./support/server";
import { deleteProjects } from "./support/stored";

// A piece's colour in a real browser (spec: colours, AC-01, AC-06): in a 5 × 4 room seeded over MCP with a sofa against
// the top wall, Properties' Colour row picks Navy, then a custom colour, then Default, and the 3D panel's pixels follow.
// A selected piece draws in the selection blue, so each read clears the selection first.

const SOFA: WorldPoint = { x: 2.5, y: 3.4 }; // the sofa's centre; its back against the top wall's face, y 3.9
const AWAY: WorldPoint = { x: 8, y: -1 };
const NAVY = PIECE_SWATCHES.fabric.find((s) => s.name === "Navy")?.colour ?? "";
const CUSTOM = "#8c2f7a"; // a plum, far from the walls, the floor and the selection
const DEFAULT_FABRIC = "#9db09a"; // the fabric slot's top (view3d.md)

let projects: string[] = [];
let contexts: BrowserContext[] = [];
test.afterEach(async () => {
  for (const c of contexts) await c.close();
  await deleteProjects(projects);
  projects = [];
  contexts = [];
});

/** How many panel pixels lie within 6 per channel of any of the colour's three 3D shades. */
async function shaded(page: Page, colour: string): Promise<number> {
  const shades = Object.values(pieceShades(colour)).map(rgbOf);
  const { rgb } = await panelPixels(page);
  let n = 0;
  for (let k = 0; k * 3 < rgb.length; k++) if (shades.some((s) => s.every((v, c) => Math.abs((rgb[k * 3 + c] ?? 0) - v) <= 6))) n++;
  return n;
}

/** Selects the sofa and opens its Colour row. */
async function openColour(page: Page): Promise<void> {
  await clickAt(page, canvasOf(page), SOFA);
  await page.locator('[data-finish-id="row:colour"]').click();
  await expect(page.locator('select[data-field-id="colour"]')).toBeVisible();
}

/** Clears the selection (Esc closes the row, then the selection), so the sofa draws in its own colours. */
async function deselect(page: Page): Promise<void> {
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await expect(page.locator('[data-finish-id="row:colour"]')).toHaveCount(0);
  await moveTo(page, canvasOf(page), AWAY);
  await waitSaved(page);
  await frames(page);
}

test("the Colour row colours the sofa in the 3D panel: Navy, a custom colour, then Default (AC-01, AC-06)", async ({ browser }) => {
  const project = `zz-colours-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  projects.push(project);
  const claude = await startMcp(SERVER);
  try {
    await claude.call("create_project", { name: project });
    await claude.call("draw_room", { corner: { x: 0, y: 0 }, width: 5, depth: 4 });
    await claude.call("place_object", { layout: "s0", kind: "sofa", centre: SOFA });
  } finally {
    claude.close();
  }
  const context = await browser.newContext();
  contexts.push(context);
  const page = await context.newPage();
  await page.goto(`/?name=Alice&server=${encodeURIComponent(SERVER)}`);
  await page.getByRole("button", { name: project, exact: true }).click();
  await expect(page.getByTestId("project-name")).toHaveText(project);
  await moveTo(page, canvasOf(page), AWAY);
  await page.keyboard.press("3");
  await expect(page.locator('[data-testid="view3d"] canvas')).toHaveCount(1);
  await frames(page);
  await expect.poll(() => shaded(page, DEFAULT_FABRIC), { message: "the sofa's default fabric" }).toBeGreaterThan(200);
  expect(await shaded(page, NAVY)).toBeLessThan(20);

  await openColour(page);
  await page.locator('select[data-field-id="colour"]').selectOption({ label: "Navy" });
  await expect(page.locator('[data-finish-id="row:colour"]')).toContainText("Navy");
  await deselect(page);
  await expect.poll(() => shaded(page, NAVY), { message: "the sofa in navy" }).toBeGreaterThan(200);
  expect(await shaded(page, DEFAULT_FABRIC)).toBeLessThan(20);

  await openColour(page);
  const hex = page.locator('input[data-field-id="colourHex"]');
  await hex.fill(CUSTOM);
  await hex.press("Enter");
  await expect(page.locator('[data-finish-id="row:colour"]')).toContainText(`Custom ${CUSTOM}`);
  await deselect(page);
  await expect.poll(() => shaded(page, CUSTOM), { message: "the sofa in the custom colour" }).toBeGreaterThan(200);

  await openColour(page);
  await page.locator('select[data-field-id="colour"]').selectOption({ label: "Default" });
  await expect(page.locator('[data-finish-id="row:colour"]')).toContainText("Default");
  await deselect(page);
  await expect.poll(() => shaded(page, DEFAULT_FABRIC), { message: "the sofa back to its default fabric" }).toBeGreaterThan(200);
  expect(await shaded(page, CUSTOM)).toBeLessThan(20);
});
