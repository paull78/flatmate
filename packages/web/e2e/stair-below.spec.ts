import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { clickAt, moveTo, type WorldPoint } from "./support/canvas";
import { canvasOf, frames, waitSaved } from "./support/app-driver";
import { startMcp } from "./support/mcp-stdio";
import { pickCard } from "./support/palette";
import { panelPixels, rgbOf } from "./support/probe3d";
import { SERVER } from "./support/server";
import { deleteProjects, storedDocument } from "./support/stored";
import { toast } from "./support/toasts";

// A stair from below in a real browser (spec: atticstair, AC-05, AC-06): a 5 × 4 room under 3.60 with a loft over its
// right part, seeded over MCP. The Stairs card places one on the floor; the 3D panel shows its near-black well. On the
// loft's level a click on the loft is refused with the domain's reason.

const FLOOR_SPOT: WorldPoint = { x: 1.2, y: 2 }; // the stair's centre on the floor, left of the loft
const LOFT_SPOT: WorldPoint = { x: 3.8, y: 2 }; // on the loft: x 2.9–4.7, y 0.2–3.8
const AWAY: WorldPoint = { x: 8, y: -1 };
const WELL = ["#1d1c1b", "#1a1918", "#161615"]; // the well slot's top, lit and shaded (view3d style)

let projects: string[] = [];
let contexts: BrowserContext[] = [];
test.afterEach(async () => {
  for (const c of contexts) await c.close();
  await deleteProjects(projects);
  projects = [];
  contexts = [];
});

/** How many panel pixels lie within 6 per channel of the well's shades. */
async function wellPixels(page: Page): Promise<number> {
  const shades = WELL.map(rgbOf);
  const { rgb } = await panelPixels(page);
  let n = 0;
  for (let k = 0; k * 3 < rgb.length; k++) if (shades.some((s) => s.every((v, c) => Math.abs((rgb[k * 3 + c] ?? 0) - v) <= 6))) n++;
  return n;
}

test("the Stairs card places a stair from below; the 3D panel shows its dark well; on the loft it is refused (AC-05, AC-06)", async ({ browser }) => {
  const project = `zz-stair-below-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  projects.push(project);
  const claude = await startMcp(SERVER);
  try {
    await claude.call("create_project", { name: project });
    await claude.call("draw_room", { corner: { x: 0, y: 0 }, width: 5, depth: 4 });
    await claude.call("set_ceiling", { height: 3.6 });
    await claude.call("add_deck", { preset: "loft", centre: LOFT_SPOT, width: 1.8, depth: 3.6 });
  } finally {
    claude.close();
  }
  const context = await browser.newContext();
  contexts.push(context);
  const page = await context.newPage();
  await page.goto(`/?name=Alice&server=${encodeURIComponent(SERVER)}`);
  await page.getByRole("button", { name: project, exact: true }).click();
  await expect(page.getByTestId("project-name")).toHaveText(project);
  const canvas = canvasOf(page);

  // On the floor: placed, with its guard on three sides.
  await pickCard(page, "stairFromBelow");
  await clickAt(page, canvas, FLOOR_SPOT);
  await waitSaved(page);
  await expect.poll(async () => Object.values((await storedDocument(project)).objects).map((o) => [o.kind, o.belowGuard]))
    .toEqual([["stairFromBelow", { kind: "railing", left: true, right: true, end: true }]]);

  // The 3D panel, with nothing selected: the near-black well.
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await moveTo(page, canvas, AWAY);
  await page.keyboard.press("3");
  await expect(page.locator('[data-testid="view3d"] canvas')).toHaveCount(1);
  await frames(page);
  await expect.poll(() => wellPixels(page), { message: "the dark well" }).toBeGreaterThan(200);
  await page.keyboard.press("3"); // the panel closed, so the click below lands on the plan
  await expect(page.getByTestId("view3d")).toBeHidden();

  // On the loft's level, on the loft: refused, with the reason; nothing more stored.
  await page.keyboard.press("PageUp");
  await expect(page.getByTestId("cut-height")).not.toHaveText("Cut +1.20");
  await pickCard(page, "stairFromBelow");
  await clickAt(page, canvas, LOFT_SPOT);
  await expect(toast(page)).toContainText("stands on the floor only");
  expect(Object.keys((await storedDocument(project)).objects)).toHaveLength(1);
});
