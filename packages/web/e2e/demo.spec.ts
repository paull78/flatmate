import { readFile } from "node:fs/promises";
import { devices, expect, test } from "@playwright/test";
import { DEMO_URL, SEEDED_SLUGS, drawnBox } from "./support/demo";
import { openProject } from "./support/app-driver";
import { panelPixels } from "./support/probe3d";
import { SERVER } from "./support/server";
import { deleteProjects } from "./support/stored";
import { toast } from "./support/toasts";

// The demo (spec: collaboration, local mode): the build under /try/ opens a sample house by link, framed, or "Untitled"
// with a toast when the sample can't be opened.

const projectName = (page: import("@playwright/test").Page) => page.getByTestId("project-name");

test("each seeded sample opens", async ({ page }) => {
  const names: Record<string, string> = {
    "studio-20ft": "20 ft studio", "two-lofts-28ft": "28 ft two lofts", "gooseneck-30ft": "30 ft gooseneck",
    "notched-cottage": "Notched cottage", "tokyo-loft": "Tokyo loft",
    "attic-home": "Attic home", "tree-house": "Tree house",
  };
  for (const slug of SEEDED_SLUGS) {
    await page.goto(`${DEMO_URL}?sample=${slug}`);
    await expect(projectName(page)).toHaveText(names[slug] ?? "?");
    expect((await drawnBox(page))?.count ?? 0, `${slug} draws its walls`).toBeGreaterThan(500);
    expect(await toast(page).allTextContents()).toEqual([]);
  }
});

test("no sample opens Untitled", async ({ page }) => {
  await page.goto(DEMO_URL);
  await expect(projectName(page)).toHaveText("Untitled");
  expect(await drawnBox(page)).toBeNull(); // nothing drawn: the empty drawing
});

test("a bad slug opens Untitled with a toast naming it", async ({ page }) => {
  await page.goto(`${DEMO_URL}?sample=nope`);
  await expect(toast(page)).toHaveText(/Couldn't open "nope"/);
  await expect(projectName(page)).toHaveText("Untitled");
});

for (const size of [{ width: 1280, height: 800 }, { width: 900, height: 600 }]) {
  test(`a sample is framed whole at ${size.width} × ${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto(`${DEMO_URL}?sample=tokyo-loft`); // the longest seeded house, 11.4 m
    await expect(projectName(page)).toHaveText("Tokyo loft");
    const box = await drawnBox(page);
    expect(box).not.toBeNull();
    if (box === null) return;
    // Clear of every edge of the canvas, and filling a fair part of it: framed, not merely somewhere on screen.
    expect(box.minX).toBeGreaterThan(2);
    expect(box.minY).toBeGreaterThan(2);
    expect(box.maxX).toBeLessThan(box.width - 3);
    expect(box.maxY).toBeLessThan(box.height - 3);
    expect(box.maxX - box.minX).toBeGreaterThan(box.width * 0.3);
  });
}

// The demo line ends with the demo's version, linked to GitHub (siteversion.03, AC-01).
test("the demo line shows the demo's version", async ({ page }) => {
  await page.goto(`${DEMO_URL}?sample=studio-20ft`);
  const version = page.getByTestId("demo-line").getByTestId("demo-version");
  await expect(version).toHaveText(/^(v\d+\.\d+\.\d+(\+\d+)?|dev)$/);
  await expect(version).toHaveAttribute("href", /^https:\/\/github\.com\/paull78\/flatmate\//);
  await expect(version).toHaveAttribute("target", "_blank");
});

// The demo line (AC-04): in the demo build only, over the app, both links opening a new tab so the drawing stays.
test("the demo line shows with its links, above the canvas", async ({ page }) => {
  await page.goto(`${DEMO_URL}?sample=studio-20ft`);
  const line = page.getByTestId("demo-line");
  await expect(line).toContainText("This drawing stays in this tab until you save it");
  const get = line.getByRole("link", { name: "Get Flatmate" });
  const source = line.getByRole("link", { name: "Source" });
  await expect(get).toHaveAttribute("href", "https://github.com/paull78/flatmate#run-it");
  await expect(source).toHaveAttribute("href", "https://github.com/paull78/flatmate");
  for (const link of [get, source]) {
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", /noopener/);
  }
  const lineBox = await line.boundingBox();
  const canvasBox = await page.getByTestId("canvas").boundingBox();
  expect(lineBox !== null && canvasBox !== null && canvasBox.y >= lineBox.y + lineBox.height - 0.5).toBe(true); // takes room, covers nothing
});

// Nothing leaves the demo (AC-05): no socket, and every request is one of its own files. On localhost the analytics
// rule loads nothing.
test("no WebSocket and only own files", async ({ page }) => {
  const urls: string[] = [];
  let sockets = 0;
  page.on("request", (r) => urls.push(r.url()));
  page.on("websocket", () => sockets++);
  await page.goto(`${DEMO_URL}?sample=studio-20ft`);
  await expect(projectName(page)).toHaveText("20 ft studio");
  await page.waitForLoadState("networkidle");
  expect(urls.length).toBeGreaterThan(0);
  expect(urls.filter((u) => !u.startsWith(DEMO_URL) && !u.startsWith("data:") && !u.startsWith("blob:"))).toEqual([]);
  expect(sockets).toBe(0);
});

test("a normal build has no demo line and loads no analytics", async ({ page }) => {
  const urls: string[] = [];
  page.on("request", (r) => urls.push(r.url()));
  await page.goto("/?server=off");
  await expect(projectName(page)).toHaveText("Untitled");
  await expect(page.getByTestId("demo-line")).toHaveCount(0);
  expect(urls.filter((u) => u.includes("/_vercel/"))).toEqual([]);
});

// The phone note (AC-10): a device with no mouse or trackpad sees it first; one with a fine pointer never does.
test("a touch-only device sees the note, and can open anyway", async ({ browser }) => {
  const context = await browser.newContext({ ...devices["Pixel 7"] });
  try {
    const page = await context.newPage();
    await page.goto(`${DEMO_URL}?sample=studio-20ft`);
    expect(await page.evaluate(() => matchMedia("(any-pointer: fine)").matches)).toBe(false); // the emulation is real
    const note = page.getByTestId("phone-note");
    await expect(note).toContainText("Flatmate is made for a computer with a mouse or trackpad");
    await expect(note.getByRole("link", { name: "Back to the houses" })).toHaveAttribute("href", "/#houses");
    await note.getByRole("button", { name: "Open anyway" }).click();
    await expect(note).toHaveCount(0);
    await expect(projectName(page)).toHaveText("20 ft studio"); // the app was there behind it
  } finally {
    await context.close();
  }
});

test("a desktop sees no note", async ({ page }) => {
  await page.goto(`${DEMO_URL}?sample=studio-20ft`);
  await expect(projectName(page)).toHaveText("20 ft studio");
  await expect(page.getByTestId("phone-note")).toHaveCount(0);
});

// My Home (AC-01): the frozen copy in demo/, put beside the samples by the demo build.
test("my home opens", async ({ page }) => {
  await page.goto(`${DEMO_URL}?sample=my-home`);
  await expect(projectName(page)).toHaveText("My Home");
  expect((await drawnBox(page))?.count ?? 0).toBeGreaterThan(500);
  expect(await toast(page).allTextContents()).toEqual([]);
});

// The whole demo (AC-06, AC-07), on desktop Chrome, failing on any console error or uncaught exception.
test.describe("a walk through the demo", () => {
  let errors: string[] = [];
  test.beforeEach(({ page }) => {
    errors = [];
    page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
    page.on("pageerror", (e) => errors.push(e.message));
  });
  test.afterEach(() => {
    expect(errors).toEqual([]);
  });

  /**
   * The canvas's dark pixels in its bottom-left corner (x 12–36 px, 78–92% down), clear of a framed house, its roof's
   * overhang and its section marks, and of the panels over the canvas.
   */
  const cornerInk = (page: import("@playwright/test").Page) =>
    page.getByTestId("canvas").evaluate((el) => {
      if (!(el instanceof HTMLCanvasElement)) throw new Error("the plan canvas is not a canvas");
      const ctx = el.getContext("2d");
      if (ctx === null) throw new Error("no 2D context");
      const dpr = window.devicePixelRatio;
      const top = Math.round(el.height * 0.78);
      const data = ctx.getImageData(Math.round(12 * dpr), top, Math.round(24 * dpr), Math.round(el.height * 0.92) - top).data;
      let n = 0;
      for (let i = 0; i < data.length; i += 4) if ((data[i + 3] ?? 0) > 200 && (data[i] ?? 255) < 160 && (data[i + 1] ?? 255) < 160 && (data[i + 2] ?? 255) < 160) n++;
      return n;
    });

  /** Draws one wall down the canvas's bottom-left corner (see cornerInk), and ends the chain. */
  async function drawWall(page: import("@playwright/test").Page): Promise<void> {
    const box = await page.getByTestId("canvas").boundingBox();
    if (box === null) throw new Error("no canvas");
    await page.getByTestId("floating-bar").locator('[data-tool="wall"]').click();
    await page.mouse.click(box.x + 24, box.y + box.height * 0.8);
    await page.mouse.click(box.x + 24, box.y + box.height * 0.9);
    await page.keyboard.press("Escape");
  }

  test("every house opens clean", async ({ page }) => {
    for (const slug of [...SEEDED_SLUGS, "my-home"]) {
      await page.goto(`${DEMO_URL}?sample=${slug}`);
      await expect(projectName(page)).not.toHaveText("Untitled");
      expect((await drawnBox(page))?.count ?? 0, slug).toBeGreaterThan(500);
    }
  });

  test("a wall can be drawn", async ({ page }) => {
    await page.goto(`${DEMO_URL}?sample=studio-20ft`);
    await expect(projectName(page)).toHaveText("20 ft studio");
    expect(await cornerInk(page)).toBe(0); // free floor
    await drawWall(page);
    await expect.poll(() => cornerInk(page)).toBeGreaterThan(30);
    expect(await toast(page).allTextContents()).toEqual([]); // not refused
  });

  test("the 3D panel draws", async ({ page }) => {
    await page.goto(`${DEMO_URL}?sample=studio-20ft`);
    await expect(projectName(page)).toHaveText("20 ft studio");
    await page.keyboard.press("3");
    await expect(page.locator('[data-testid="view3d"] canvas')).toHaveCount(1);
    // Most of the panel is the house, not the clear colour of its corner.
    await expect.poll(async () => {
      const { rgb } = await panelPixels(page);
      const corner = rgb.slice(0, 3);
      let drawn = 0;
      for (let i = 0; i < rgb.length; i += 3) if (Math.max(...corner.map((c, k) => Math.abs((rgb[i + k] ?? 0) - c))) > 24) drawn++;
      return drawn / (rgb.length / 3);
    }, { timeout: 10_000 }).toBeGreaterThan(0.05);
  });

  test("a PDF exports", async ({ page }) => {
    await page.goto(`${DEMO_URL}?sample=my-home`); // the biggest house
    await expect(projectName(page)).toHaveText("My Home");
    await page.getByTestId("export-button").click();
    const [download] = await Promise.all([page.waitForEvent("download", { timeout: 25_000 }), page.getByTestId("sheets-save-pdf").click()]);
    expect(download.suggestedFilename()).toBe("My Home.pdf");
    const bytes = await readFile(await download.path());
    expect(bytes.toString("latin1", 0, 5)).toBe("%PDF-");
    expect(bytes.length).toBeGreaterThan(1024);
  });

  // Save (AC-13): the drawing downloads as a file holding its name and stored document, and it counts as saved.
  test("Save downloads the drawing and a reload no longer asks", async ({ page }) => {
    const dialogs: string[] = [];
    page.on("dialog", (d) => { dialogs.push(d.type()); void d.accept(); });
    await page.goto(`${DEMO_URL}?sample=studio-20ft`);
    await expect(projectName(page)).toHaveText("20 ft studio");
    await drawWall(page);
    await expect.poll(() => cornerInk(page)).toBeGreaterThan(30);
    await expect(page.getByTestId("project-status")).toHaveText("not saved");
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByTestId("save-drawing").click()]);
    expect(download.suggestedFilename()).toBe("20 ft studio.flatmate.json");
    const file: unknown = JSON.parse(await readFile(await download.path(), "utf8"));
    expect(file).toMatchObject({ name: "20 ft studio", doc: { walls: expect.any(Object) } });
    await expect(page.getByTestId("project-status")).toHaveText("saved to file");
    await page.reload();
    await expect(projectName(page)).toHaveText("20 ft studio");
    expect(dialogs).toEqual([]); // saved: leaving doesn't ask
  });

  /** Saves the open drawing with Save and returns the downloaded file's path. */
  async function save(page: import("@playwright/test").Page): Promise<string> {
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByTestId("save-drawing").click()]);
    return download.path();
  }

  /** Picks `files` in the chooser that Open… raises. */
  async function openWith(page: import("@playwright/test").Page, files: string | { name: string; mimeType: string; buffer: Buffer }): Promise<void> {
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByTestId("open-drawing").click()]);
    await chooser.setFiles(files);
  }

  // Open (AC-14): a saved drawing comes back the same, in an empty demo.
  test("save, start empty, open: the same drawing", async ({ page }) => {
    await page.goto(`${DEMO_URL}?sample=tokyo-loft`);
    await expect(projectName(page)).toHaveText("Tokyo loft");
    await drawWall(page);
    await expect.poll(() => cornerInk(page)).toBeGreaterThan(30);
    const saved = JSON.parse(await readFile(await save(page), "utf8")) as { doc: { walls: Record<string, unknown> } };
    await page.goto(DEMO_URL);
    await expect(projectName(page)).toHaveText("Untitled");
    await openWith(page, { name: "Tokyo loft.flatmate.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(saved)) });
    await expect(projectName(page)).toHaveText("Tokyo loft");
    await expect(page.getByTestId("project-status")).toHaveText("not saved");
    // Saved again at once, it holds the same walls: the edit came back with the rest.
    const again = JSON.parse(await readFile(await save(page), "utf8")) as { doc: { walls: Record<string, unknown> } };
    expect(again.doc.walls).toEqual(saved.doc.walls);
  });

  test("open over edits asks: Cancel keeps them, Replace opens the file", async ({ page }) => {
    await page.goto(`${DEMO_URL}?sample=studio-20ft`);
    await expect(projectName(page)).toHaveText("20 ft studio");
    const studio = await readFile(await save(page), "utf8");
    await page.goto(`${DEMO_URL}?sample=notched-cottage`);
    await expect(projectName(page)).toHaveText("Notched cottage");
    await drawWall(page);
    await expect.poll(() => cornerInk(page)).toBeGreaterThan(30);
    const studioFile = { name: "20 ft studio.flatmate.json", mimeType: "application/json", buffer: Buffer.from(studio) };
    await openWith(page, studioFile);
    const note = page.getByTestId("replace-note");
    await expect(note).toContainText("Replace this drawing? Its edits aren't saved.");
    await note.getByRole("button", { name: "Cancel" }).click();
    await expect(note).toHaveCount(0);
    await expect(projectName(page)).toHaveText("Notched cottage");
    expect(await cornerInk(page)).toBeGreaterThan(30); // the edit is still there
    await openWith(page, studioFile);
    await page.getByTestId("replace-note").getByRole("button", { name: "Replace" }).click();
    await expect(projectName(page)).toHaveText("20 ft studio");
    await expect(page.getByTestId("replace-note")).toHaveCount(0);
  });

  // A file that can't be read (AC-15) leaves the drawing as it was.
  test("a file that isn't a drawing leaves the drawing, with a toast naming it", async ({ page }) => {
    await page.goto(`${DEMO_URL}?sample=studio-20ft`);
    await expect(projectName(page)).toHaveText("20 ft studio");
    await openWith(page, { name: "notes.json", mimeType: "application/json", buffer: Buffer.from('{"hello":"world"}') });
    await expect(toast(page)).toHaveText('Couldn\'t open "notes.json": it isn\'t a drawing Flatmate can read.');
    await expect(projectName(page)).toHaveText("20 ft studio");
  });

  test("Cmd+O raises the file chooser", async ({ page }) => {
    await page.goto(DEMO_URL);
    await expect(projectName(page)).toHaveText("Untitled");
    await page.getByTestId("canvas").click({ position: { x: 30, y: 300 } }); // the keys go to the canvas
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.keyboard.press("ControlOrMeta+o")]);
    expect(chooser.isMultiple()).toBe(false);
  });

  test("a reload asks after an edit, and not before", async ({ page }) => {
    const dialogs: string[] = [];
    page.on("dialog", (d) => { dialogs.push(d.type()); void d.accept(); });
    await page.goto(`${DEMO_URL}?sample=studio-20ft`);
    await expect(projectName(page)).toHaveText("20 ft studio");
    const box = await page.getByTestId("canvas").boundingBox();
    if (box === null) throw new Error("no canvas");
    await page.mouse.click(box.x + 24, box.y + box.height * 0.85); // a click, so the page may ask; nothing edited
    await page.reload();
    await expect(projectName(page)).toHaveText("20 ft studio");
    expect(dialogs).toEqual([]);
    await drawWall(page);
    await expect.poll(() => cornerInk(page)).toBeGreaterThan(30);
    await page.reload();
    expect(dialogs).toEqual(["beforeunload"]);
    await expect(projectName(page)).toHaveText("20 ft studio"); // accepted: the sample again, the edit gone
  });
});

// Server mode saves through the server: its head offers no Save (AC-13).
test("server mode has no Save", async ({ page }) => {
  const name = "Demo save check";
  try {
    await page.goto(`/?name=Alice&server=${SERVER}`);
    await openProject(page, name);
    await expect(projectName(page)).toHaveText(name);
    await expect(page.getByTestId("save-drawing")).toHaveCount(0);
  } finally {
    await deleteProjects([name]);
  }
});

test("local mode in a normal build has Save", async ({ page }) => {
  await page.goto("/?server=off");
  await expect(projectName(page)).toHaveText("Untitled");
  await expect(page.getByTestId("save-drawing")).toBeVisible();
});
