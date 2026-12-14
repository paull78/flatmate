import { describe, expect, it } from "vitest";
import { camera3d, colorChannels, type Bounds3, type Face3d, type Point3 } from "@fm/editor";
import { GLASS_OPACITY, packView3d, raster3d, triangles3d } from "../src/index";

// Glass in look's renderer (shadows.05, .06, AC-04, AC-05): drawn last, far to near, blended at GLASS_OPACITY over what
// lies behind, depth tested and never written, casting no shadow.

const SIZE = 300;
const bounds: Bounds3 = { min: { x: 0, y: 0 }, max: { x: 4, y: 4 }, top: 2 };
const cam = camera3d(bounds, { yaw: 270, tilt: 25 }); // from the south
const p = (x: number, y: number, z: number): Point3 => ({ x, y, z });
const GLASS = "#a9cdea";
const RED = "#d02020";
const FLOOR = "#c0c0c0";
const quad = (points: Point3[], color: string, glass = false): Face3d => ({ points, holes: [], color, owner: "f", ...(glass ? { glass: true } : {}) });
const floor = quad([p(0, 0, 0), p(4, 0, 0), p(4, 4, 0), p(0, 4, 0)], FLOOR);
/** A pane across y = `y` facing south (−y), toward the camera. */
const pane = (y: number, color = GLASS): Face3d => quad([p(1, y, 0.2), p(3, y, 0.2), p(3, y, 1.6), p(1, y, 1.6)], color, true);
/** A red wall behind, facing south. */
const back = quad([p(0.5, 3.5, 0), p(3.5, 3.5, 0), p(3.5, 3.5, 1.8), p(0.5, 3.5, 1.8)], RED);

function pixel(faces: Face3d[], q: Point3): number[] {
  const img = raster3d(triangles3d(faces, "#202020"), packView3d(cam.matrix, bounds), SIZE, "#ffffff");
  const s = cam.project(q);
  const i = 4 * (Math.floor(((1 - s.y) / 2) * SIZE) * SIZE + Math.floor(((s.x + 1) / 2) * SIZE));
  return [img.pixels[i] ?? 0, img.pixels[i + 1] ?? 0, img.pixels[i + 2] ?? 0];
}
const channels = (hex: string): number[] => colorChannels(hex).slice(0, 3).map((c) => c * 255);
const over = (top: string, under: number[]): number[] => channels(top).map((c, i) => GLASS_OPACITY * c + (1 - GLASS_OPACITY) * (under[i] ?? 0));
const near = (got: number[], want: number[], tol = 2): boolean => got.every((v, i) => Math.abs(v - (want[i] ?? 0)) <= tol);

describe("raster3d's glass", () => {
  it("a red wall behind a pane shows through it, blended at GLASS_OPACITY (AC-04)", () => {
    const behind = pixel([floor, back], p(2, 1, 0.9)); // the same pixel without the glass: what lies behind it
    const got = pixel([floor, back, pane(1)], p(2, 1, 0.9));
    expect(near(got, over(GLASS, behind)), `${got} against ${over(GLASS, behind)}`).toBe(true);
  });

  it("two panes blend far then near (AC-05)", () => {
    const behind = pixel([floor, back], p(2, 1, 0.9)); // the same pixel without the glass: what lies behind it
    const got = pixel([floor, back, pane(1, "#ffff00"), pane(2, "#00ffff")], p(2, 1, 0.9));
    const want = over("#ffff00", over("#00ffff", behind));
    expect(near(got, want), `${got} against ${want}`).toBe(true);
  });

  it("glass casts no shadow: the floor behind a pane keeps the floor colour", () => {
    // The sun from the north-west: a pane across y = 1 would shade the floor south of it.
    const q = p(2, 0.6, 0);
    expect(pixel([floor, pane(1)], q)).toEqual(pixel([floor], q));
  });
});
