import { expect, test } from "@playwright/test";
import { canvasOf } from "./support/app-driver";

// Quick add's rows in the narrow palette (sweep AC-07): a row's name and preset detail take at most two lines, an ellipsis
// ending a longer one, and the row's title holds the full text. "160" finds "Extending table · 6 seats 90 × 160
// (extended 206)", which wrapped to three or four lines (quick-add design note).

test("the longest preset detail renders in at most two lines, its full text in the row's title (AC-07)", async ({ page }) => {
  await page.goto("/?name=Alice&server=off&renderer=canvas2d");
  await expect(canvasOf(page)).toBeVisible();
  for (const text of ["160", "table", "bed", "sofa"]) {
    await page.getByTestId("quick-add-input").fill(text);
    await expect(page.locator(".quick-add-row").first()).toBeVisible();
    const rows = await page.locator(".quick-add-row").evaluateAll((els) =>
      els.map((row) => {
        const label = row.querySelector(".quick-add-label");
        if (!(label instanceof HTMLElement)) return { text: "", lines: 0, title: "" };
        const line = parseFloat(getComputedStyle(label).lineHeight);
        return { text: label.textContent ?? "", lines: Math.round(label.getBoundingClientRect().height / line), title: row.getAttribute("title") ?? "" };
      }),
    );
    for (const r of rows) {
      expect(r.lines, r.text).toBeLessThanOrEqual(2);
      expect(r.title, r.text).toBe(r.text);
    }
    if (text === "160") expect(rows.some((r) => r.text.includes("Extending table") && r.lines === 2)).toBe(true);
  }
});
