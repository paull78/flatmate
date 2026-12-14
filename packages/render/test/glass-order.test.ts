import { describe, expect, it } from "vitest";
import { camera3d, type Bounds3, type Face3d, type Point3 } from "@fm/editor";
import { packView3d, sortGlass, triangles3d } from "../src/index";

// Glass draws far to near (shadows.06): the glass triangles sorted by their centroid's depth from the eye, the same
// order in both renderers.

const F = 8;
const bounds: Bounds3 = { min: { x: 0, y: 0 }, max: { x: 4, y: 4 }, top: 2 };
const p = (x: number, y: number, z: number): Point3 => ({ x, y, z });
/** A pane across y = `y`, facing +y and −y both (two faces), coloured by its place. */
const pane = (y: number, color: string): Face3d[] => {
  const ring = [p(1, y, 0.5), p(3, y, 0.5), p(3, y, 1.5), p(1, y, 1.5)];
  return [{ points: ring, holes: [], color, owner: "w", glass: true }, { points: [...ring].reverse(), holes: [], color, owner: "w", glass: true }];
};
const order = (glass: Float32Array): number[] => {
  const ys: number[] = [];
  for (let t = 0; t < glass.length; t += 3 * F) ys.push(glass[t + 1] ?? NaN);
  return ys;
};

describe("sortGlass", () => {
  const { glass } = triangles3d([...pane(1, "#ff0000"), ...pane(3, "#0000ff")], "#000000");
  for (const projection of ["perspective", "orthographic"] as const) {
    it(`${projection}: from the south the pane at y 3 comes first, from the north the pane at y 1`, () => {
      for (const [yaw, first] of [[270, 3], [90, 1]] as const) {
        const cam = camera3d(bounds, { yaw, tilt: 30, pivot: null, zoom: 1, projection });
        const ys = order(sortGlass(glass, packView3d(cam.matrix, bounds)));
        expect(ys.length).toBe(8);
        expect(ys.slice(0, 4).every((y) => y === first), `${yaw}: ${ys}`).toBe(true);
      }
    });
  }

  it("keeps every vertex: the same floats, reordered by whole triangles", () => {
    const cam = camera3d(bounds, { yaw: 270, tilt: 30 });
    const sorted = sortGlass(glass, packView3d(cam.matrix, bounds));
    expect([...sorted].sort()).toEqual([...glass].sort());
  });
});
