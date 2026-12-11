import type { Page } from "@playwright/test";

// The demo build (spec: collaboration, local mode), served under /try/ by playwright.config.ts on E2E_DEMO_PORT.
export const DEMO_PORT = process.env.E2E_DEMO_PORT ?? "5197";
export const DEMO_URL = `http://localhost:${DEMO_PORT}/try/`;

/** The seeded sample houses' slugs (packages/server/scripts/samples). */
export const SEEDED_SLUGS = ["studio-20ft", "two-lofts-28ft", "gooseneck-30ft", "notched-cottage", "tokyo-loft", "attic-home", "tree-house"];

/**
 * The box of the plan canvas's drawn pixels (walls, text, symbols), in canvas pixels, read from the Canvas2D canvas
 * itself, so no panel over it counts; null when nothing is drawn. Walls are mid-grey (about 120 on every channel), so the
 * cut is 160: lighter than walls, darker than the grid and the background; a wood floor's red channel stays above it.
 */
export async function drawnBox(page: Page): Promise<{ minX: number; minY: number; maxX: number; maxY: number; width: number; height: number; count: number } | null> {
  return page.getByTestId("canvas").evaluate((el) => {
    const DRAWN = 160; // the page can't see the module's constant
    if (!(el instanceof HTMLCanvasElement)) throw new Error("the plan canvas is not a canvas");
    const ctx = el.getContext("2d");
    if (ctx === null) throw new Error("no 2D context");
    const { width, height } = el;
    const data = ctx.getImageData(0, 0, width, height).data;
    let minX = width, minY = height, maxX = -1, maxY = -1, count = 0;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        if ((data[i + 3] ?? 0) > 200 && (data[i] ?? 255) < DRAWN && (data[i + 1] ?? 255) < DRAWN && (data[i + 2] ?? 255) < DRAWN) {
          count++;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    return count === 0 ? null : { minX, minY, maxX, maxY, width, height, count };
  });
}
