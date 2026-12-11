import { describe, expect, it } from "vitest";
import { camera3d, type Bounds3, type Face3d } from "@fm/editor";
import { packView3d, raster3d, triangles3d } from "../src/index";

// No seam where a floor's two triangles meet (sweep AC-06, camera3d.37): seen straight down, a floor's diagonal crosses
// sample centres, and a sample on it must be filled by one triangle or the other, never by neither (the top-left rule),
// or the ground plate under the floor shows through. A probe over every pixel of the floor, two pixels in from its
// outline (its edges draw there), on floors of several sizes, in both projections, at the four square yaws.

const SIZE = 200;
const BG = "#ffffff";
const EDGE = "#202020";
const FLOOR = "#c08040";
const GROUND = "#00ff00";

function floorPicture(w: number, d: number, yaw: number, projection: "orthographic" | "perspective") {
  const bounds: Bounds3 = { min: { x: 0, y: 0 }, max: { x: w, y: d }, top: 0.01 };
  const cam = camera3d(bounds, { yaw, tilt: 90, pivot: null, zoom: 1, projection });
  const floor: Face3d = { points: [{ x: 0, y: 0, z: 0 }, { x: w, y: 0, z: 0 }, { x: w, y: d, z: 0 }, { x: 0, y: d, z: 0 }], holes: [], color: FLOOR, owner: "f" };
  const ground: Face3d = { points: [{ x: -1, y: -1, z: -0.05 }, { x: w + 1, y: -1, z: -0.05 }, { x: w + 1, y: d + 1, z: -0.05 }, { x: -1, y: d + 1, z: -0.05 }], holes: [], color: GROUND, owner: "g", outline: false };
  const img = raster3d(triangles3d([ground, floor], EDGE), packView3d(cam.matrix, bounds), SIZE, BG);
  const toPixel = (x: number, y: number) => {
    const q = cam.project({ x, y, z: 0 });
    return { x: ((q.x + 1) / 2) * SIZE, y: ((1 - q.y) / 2) * SIZE };
  };
  return { img, toPixel };
}

const hex = (img: { width: number; pixels: Uint8Array }, x: number, y: number): string => {
  const i = 4 * (y * img.width + x);
  return `#${[0, 1, 2].map((k) => (img.pixels[i + k] ?? 0).toString(16).padStart(2, "0")).join("")}`;
};

const cases = [2, 2.2, 3.7, 6].flatMap((w) => [0, 90, 180, 270].flatMap((yaw) => (["orthographic", "perspective"] as const).map((p) => [w, yaw, p] as const)));

describe("a floor seen straight down (AC-06)", () => {
  it.each(cases)("has no seam pixels inside its outline: %f m square, yaw %i, %s", (w, yaw, projection) => {
    const { img, toPixel } = floorPicture(w, w, yaw, projection);
    const corners = [toPixel(0, 0), toPixel(w, 0), toPixel(w, w), toPixel(0, w)];
    const [x0, x1] = [Math.min(...corners.map((c) => c.x)) + 2, Math.max(...corners.map((c) => c.x)) - 2];
    const [y0, y1] = [Math.min(...corners.map((c) => c.y)) + 2, Math.max(...corners.map((c) => c.y)) - 2];
    const off: string[] = [];
    for (let y = Math.ceil(y0); y < Math.floor(y1); y++) for (let x = Math.ceil(x0); x < Math.floor(x1); x++) if (hex(img, x, y) !== FLOOR) off.push(`${x},${y} ${hex(img, x, y)}`);
    expect(off.slice(0, 6)).toEqual([]);
  });
});
