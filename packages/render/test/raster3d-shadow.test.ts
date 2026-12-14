import { describe, expect, it } from "vitest";
import { camera3d, colorChannels, type Bounds3, type Face3d, type Point3 } from "@fm/editor";
import { packView3d, raster3d, SHADOW, triangles3d } from "../src/index";

// Shadows in look's renderer (shadows.03, AC-01, AC-02): a sunlit face in shadow draws its colour × SHADOW; a face
// turned away from the sun keeps its colour; edges keep the edge colour. Probes well inside faces, placed by the camera.

const SIZE = 300;
const bounds: Bounds3 = { min: { x: 0, y: 0 }, max: { x: 4, y: 4 }, top: 1 };
const cam = camera3d(bounds, { yaw: 225, tilt: 50 });
const FLOOR = "#c0c0c0";
const SIDE = "#806040";
const p = (x: number, y: number, z: number): Point3 => ({ x, y, z });
const quad = (points: Point3[], color: string): Face3d => ({ points, holes: [], color, owner: "f" });
const floor = quad([p(0, 0, 0), p(4, 0, 0), p(4, 4, 0), p(0, 4, 0)], FLOOR);
const box: Face3d[] = [
  quad([p(1.5, 1.5, 1), p(2.5, 1.5, 1), p(2.5, 2.5, 1), p(1.5, 2.5, 1)], "#e0e0e0"),
  quad([p(1.5, 1.5, 0), p(2.5, 1.5, 0), p(2.5, 1.5, 1), p(1.5, 1.5, 1)], SIDE), // south, turned away
  quad([p(2.5, 1.5, 0), p(2.5, 2.5, 0), p(2.5, 2.5, 1), p(2.5, 1.5, 1)], SIDE), // east, turned away
  quad([p(2.5, 2.5, 0), p(1.5, 2.5, 0), p(1.5, 2.5, 1), p(2.5, 2.5, 1)], SIDE),
  quad([p(1.5, 2.5, 0), p(1.5, 1.5, 0), p(1.5, 1.5, 1), p(1.5, 2.5, 1)], SIDE),
];

function pixel(faces: Face3d[], q: Point3, dx = 0): number[] {
  const img = raster3d(triangles3d(faces, "#202020"), packView3d(cam.matrix, bounds), SIZE, "#ffffff");
  const s = cam.project(q);
  const [x, y] = [Math.floor(((s.x + 1) / 2) * SIZE) + dx, Math.floor(((1 - s.y) / 2) * SIZE)];
  const i = 4 * (y * SIZE + x);
  return [img.pixels[i] ?? 0, img.pixels[i + 1] ?? 0, img.pixels[i + 2] ?? 0];
}
const rgb = (hex: string, k = 1): number[] => colorChannels(hex).slice(0, 3).map((c) => Math.round(c * k * 255));
const near = (got: number[], want: number[], tol: number): boolean => got.every((v, i) => Math.abs(v - (want[i] ?? 0)) <= tol);

describe("raster3d's shadows", () => {
  it("the floor in the box's shadow draws floor × SHADOW; without the box, the floor colour (AC-01)", () => {
    const q = p(2.75, 1.2, 0);
    expect(near(pixel([floor, ...box], q), rgb(FLOOR, SHADOW), 1)).toBe(true);
    expect(near(pixel([floor], q), rgb(FLOOR), 1)).toBe(true);
  });

  it("a floor point out of the shadow draws the floor colour", () => {
    expect(near(pixel([floor, ...box], p(0.8, 3.2, 0)), rgb(FLOOR), 1)).toBe(true);
  });

  it("the box's south side, turned away from the sun, draws exactly its colour (AC-02)", () => {
    expect(pixel([floor, ...box], p(2, 1.5, 0.5))).toEqual(rgb(SIDE));
  });

  it("a face's own line (a joint, a Grid line) in shadow draws its colour × SHADOW, as its face (shadows.29)", () => {
    const LINE = "#304050";
    const lined: Face3d = { ...floor, lines: [{ a: p(2.75, 0.2, 0.001), b: p(2.75, 3.8, 0.001), color: LINE }] };
    // Each pixel across the line, a mix of the line and its floor, is the same pixel without the box × SHADOW.
    const q = p(2.75, 1.2, 0.001);
    for (const dx of [-1, 0, 1]) expect(near(pixel([lined, ...box], q, dx), pixel([lined], q, dx).map((c) => c * SHADOW), 1), `dx ${dx}`).toBe(true);
    expect(pixel([lined, ...box], p(2.75, 3.4, 0.001))).toEqual(rgb(LINE)); // out of the shadow, the line's own colour
  });
});
