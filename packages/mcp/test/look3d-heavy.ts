import { expect } from "vitest";
import { maxZoom } from "@fm/editor";
import { look3dPixels, look3dPng } from "../src/look3d-png";
import { cleanFloorPixels, floorColours, hexOf, rgbAt, scene3d, studio, surrounded } from "./look3d-kit";
import type { Surroundings } from "@fm/domain";
import { decodePng } from "./png-decode";
import { LOOK_PNG_BUDGET_BYTES } from "./look3d-kit";

// The heavy look-in-3D checks, one tilt, yaw and stop per call: each file takes one tilt or yaw so the files run side by
// side, and each case one picture pair so it meets the 30 s limit inside the full suite (snags.20).

/** In perspective at `tilt`, at zoom 1 or the inner stop (`stop`), a floor's pixels are the same with the ground's faces and without them. */
export function floorSameWithGround(value: Surroundings, tilt: number, stop: "zoom 1" | "inner stop"): void {
  const R = 2;
  const seen = scene3d(surrounded(value)(studio), { yaw: 225, tilt });
  const zoom = stop === "zoom 1" ? 1 : maxZoom(seen.bounds, null);
  const view = { ...seen.view, zoom };
  const withGround = look3dPixels({ ...seen, view });
  const without = look3dPixels({ ...seen, view, faces: seen.faces.filter((f) => !f.owner.startsWith("ground/")) });
  const n = without.width;
  const floor = cleanFloorPixels(without.pixels, n, floorColours(seen), R);
  const samples = floor.length;
  const shown: string[] = [];
  for (const { x, y, colour } of floor) {
    const got = rgbAt(withGround.pixels, 4 * (y * n + x));
    if (got !== colour) shown.push(`${x},${y}: ${hexOf(got)} for ${hexOf(colour)}`);
  }
  expect(samples, `tilt ${tilt} zoom ${zoom}`).toBeGreaterThan(1500);
  expect(shown.slice(0, 5), `tilt ${tilt} zoom ${zoom}: ${shown.length} of ${samples} floor pixels changed`).toEqual([]);
}

/** Look's PNG from `yaw` at `tilt`: within the reply budget, and no pixel on the square's border off the background. */
export function borderOnBackground(value: Surroundings, yaw: number, tilt: number): void {
  const doc = surrounded(value)(studio);
  const scene = scene3d(doc, { yaw, tilt });
  const png = look3dPng(scene); // look's own reply, read back
  expect(png.length).toBeLessThan(LOOK_PNG_BUDGET_BYTES);
  const { width, height, pixels } = decodePng(png);
  const bg = [1, 3, 5].map((k) => parseInt(scene.background.slice(k, k + 2), 16));
  const off: string[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (x > 0 && y > 0 && x < width - 1 && y < height - 1) continue;
      const i = 4 * (y * width + x);
      if ([0, 1, 2].some((c) => pixels[i + c] !== bg[c])) off.push(`${x},${y}`);
    }
  }
  expect(off.slice(0, 5), `yaw ${yaw}, tilt ${tilt}: ${off.length} border pixels off the background`).toEqual([]);
}
