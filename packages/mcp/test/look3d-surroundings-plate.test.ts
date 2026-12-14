import { describe, expect, it } from "vitest";
import { SURROUNDINGS, type LookScene3d } from "@fm/editor";
import { look3dPixels } from "../src/look3d-png";
import { DRAWN, PLATE_SHARE, TOLERANCE, lightAndShade, scene3d, studio, surrounded } from "./look3d-kit";

// Look's 3D picture with each surroundings: the plate round the house, Grid's lines (the border is look3d-border-*).

describe("look in 3D with surroundings (surroundings.03, .13, .14)", () => {
  it.each(DRAWN.flatMap((value) => [17.5, 35, 70, 90].map((tilt) => [value, tilt] as const)))("%s: look's PNG at tilt %s shows the plate round the house, and None shows none of its colour", (value, tilt) => {
    // One case per tilt, so each meets the 30 s limit inside the full suite (snags.20); 17.5 is the lowest in
    // perspective (camera3d.08). Catches a plate lost between the scene and the raster, such as quads wound the wrong way and culled by raster3d.
    // Its exact colour: the studio's own greys come within 8 of Interior's slab (1.6 % of None's pixels at tilt 10).
    const plate = SURROUNDINGS[value].ground;
    const wants = lightAndShade(plate).map((c) => [(c >> 16) & 0xff, (c >> 8) & 0xff, c & 0xff]); // in the sun or the house's shadow
    const share = (scene: LookScene3d): number => {
      const { pixels } = look3dPixels(scene);
      let n = 0;
      for (let i = 0; i < pixels.length; i += 4) if (wants.some((want) => [0, 1, 2].every((c) => pixels[i + c] === want[c]))) n++;
      return n / (pixels.length / 4);
    };
    const least = PLATE_SHARE[value];
    expect(share(scene3d(studio, { yaw: 225, tilt })), `None, tilt ${tilt}`).toBe(0);
    expect(share(scene3d(surrounded(value)(studio), { yaw: 225, tilt })), `${value}, tilt ${tilt}`).toBeGreaterThan(least);
  }, 30_000);

  it.each([17.5, 35, 70, 90])("Grid: its lines change look's PNG at tilt %s, against the same scene without them (surroundings.16)", (tilt) => {
    // Catches lines lost between the scene and the raster: Grid's ride on a face with no outline (triangles3d). They
    // change 0.37 % of the pixels at tilt 10, 0.81 % at 90.
    const scene = scene3d(surrounded("grid")(studio), { yaw: 225, tilt });
    const bare = { ...scene, faces: scene.faces.map(({ lines: _, ...f }) => f) };
    expect(scene.faces.some((f) => (f.lines ?? []).length > 0), `tilt ${tilt}`).toBe(true);
    const [a, b] = [look3dPixels(scene).pixels, look3dPixels(bare).pixels];
    let changed = 0;
    for (let i = 0; i < a.length; i += 4) if ([0, 1, 2].some((c) => Math.abs((a[i + c] ?? 0) - (b[i + c] ?? 0)) > TOLERANCE)) changed++;
    expect(changed / (a.length / 4), `tilt ${tilt}`).toBeGreaterThan(0.002);
  }, 30_000);
});
