import { expect, test, type Browser, type Page } from "@playwright/test";
import { clickAt } from "./support/canvas";
import { canvasOf, field } from "./support/app-driver";
import { startMcp } from "./support/mcp-stdio";
import { SERVER } from "./support/server";

// A roof window under a piece reached by clicking (roofpick AC-04): the Attic home's case, a sofa under a plain roof
// window on a 40° gable. A click selects the sofa, a second the window, a third the sofa again, as a hole under pieces
// is reached (tools.md, the click cycle).

const PAST_DOUBLE_CLICK_MS = 500; // the browser's double-click gap; two clicks, not a double-click

async function openAs(browser: Browser, name: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto(`/?name=${name}&server=${encodeURIComponent(SERVER)}`);
  await expect(page.getByTestId("project-list")).toBeVisible();
  return page;
}

test("a roof window under a sofa is selected by clicking the sofa again, and a third click goes back (roofpick AC-04)", async ({ browser }) => {
  const project = `Roof pick ${Date.now()}`;
  const mcp = await startMcp(SERVER);
  await mcp.call("create_project", { name: project });
  await mcp.call("draw_room", { corner: { x: 0, y: 0 }, width: 6, depth: 4 });
  await mcp.call("set_ceiling", { shape: "gable", height: 1, pitch: 40 });
  await mcp.call("add_roof_window", { centre: { x: 3, y: 3 } });
  await mcp.call("place_object", { layout: "s0", kind: "sofa", centre: { x: 3, y: 3.2 }, rotation: 0, width: 1.5, depth: 0.9 });
  mcp.close();

  const page = await openAs(browser, "Alice");
  await page.getByRole("button", { name: project }).click();
  await expect(page.getByTestId("project-name")).toHaveText(project);
  const canvas = canvasOf(page);
  const ON_BOTH = { x: 3, y: 3.1 };
  await clickAt(page, canvas, ON_BOTH);
  await expect(field(page, "width")).toHaveValue("1.50"); // the sofa
  await expect(field(page, "type")).toHaveCount(0);
  await page.waitForTimeout(PAST_DOUBLE_CLICK_MS);
  await clickAt(page, canvas, ON_BOTH);
  await expect(field(page, "type")).toHaveValue("plain"); // the roof window's Type
  await expect(field(page, "width")).toHaveValue("0.78");
  await page.waitForTimeout(PAST_DOUBLE_CLICK_MS);
  await clickAt(page, canvas, ON_BOTH);
  await expect(field(page, "width")).toHaveValue("1.50");
});
