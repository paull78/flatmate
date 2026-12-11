import { describe, expect, it } from "vitest";
import { camera3d } from "@fm/editor";
import { look3dPixels } from "../src/look3d-png";
import { DRAWN, TOLERANCE, cleanFloorPixels, floorColours, hexOf, rgbAt, scene3d, studio, surrounded } from "./look3d-kit";

// Look's 3D picture with each surroundings: no plate or line through a floor, orthographic (its own file: about 20 s).

describe("look in 3D with surroundings (surroundings.03, .13, .14)", () => {
  // One case per surroundings and tilt (sweep AC-09): two renders each, so a loaded machine slows each case by a quarter of
  // the old one's work, and the per-test limit stays as it was (lights.20, consolidate.22).
  const CASES = DRAWN.flatMap((value) => [10, 35, 60, 90].map((tilt) => [value, tilt] as const));
  it.each(CASES)("%s: a floor's pixels at tilt %i show no plate or line through them, against None apart from the framing (orthographic)", (value, tilt) => {
    // Orthographic: None's framing maps onto the styled one by a scale and a shift only without perspective, where the
    // pulled frame moves the eye; the perspective check below compares one camera with and without the ground.
    // Every pixel, not every 3rd: with Grid's box cut removed (surroundings.16), its lines show on 39 of 1955 floor
    // pixels at tilt 10 and about 100 of 9161 at 35 (every 3rd: 5 and 13). At 60 and 90 they show on none, under the plate's
    // 5 mm drop, so those two tilts guard the plate alone and 10 and 35 carry the lines.
    const R = 2; // a floor pixel counts when its neighbours this far out are its colour too, so no outline or joint is near
    {
      const none = scene3d(studio, { yaw: 225, tilt }, "orthographic");
      const withSurroundings = scene3d(surrounded(value)(studio), { yaw: 225, tilt }, "orthographic");
      // A point's clip x and y under the styled camera from None's: both look along the same view, so it is a scale (the
      // pull, and On wheels' taller box) about None's centre, then the shift of the framed box's centre (its bottom).
      const [camNone, camStyled] = [camera3d(none.bounds, none.view), camera3d(withSurroundings.bounds, withSurroundings.view)];
      const scale = Math.hypot(...camStyled.matrix.slice(0, 3)) / Math.hypot(...camNone.matrix.slice(0, 3));
      const origin = { x: 0, y: 0, z: 0 };
      const [o, p] = [camNone.project(origin), camStyled.project(origin)];
      const styled = (cx: number, cy: number): [number, number] => [p.x + scale * (cx - o.x), p.y + scale * (cy - o.y)];
      const [a, b] = [look3dPixels(none), look3dPixels(withSurroundings)];
      const n = a.width;
      const floor = cleanFloorPixels(a.pixels, n, floorColours(none), R);
      const samples = floor.length;
      const shown: string[] = [];
      for (const { x, y, colour } of floor) {
        // The same point under the styled camera.
        const [sx, sy] = styled(((x + 0.5) / n) * 2 - 1, 1 - ((y + 0.5) / n) * 2);
        const [px, py] = [Math.floor(((sx + 1) / 2) * n), Math.floor(((1 - sy) / 2) * n)];
        const j = 4 * (py * n + px);
        const want = [(colour >> 16) & 0xff, (colour >> 8) & 0xff, colour & 0xff];
        if ([0, 1, 2].some((c) => Math.abs((b.pixels[j + c] ?? 0) - (want[c] ?? 0)) > TOLERANCE)) shown.push(`${px},${py}: ${hexOf(rgbAt(b.pixels, j))} for ${hexOf(colour)}`);
      }
      expect(samples, `tilt ${tilt}`).toBeGreaterThan(1500); // 1955 at tilt 10, where the floors are thin
      expect(shown.slice(0, 5), `tilt ${tilt}: ${shown.length} of ${samples} floor pixels changed`).toEqual([]);
    }
  }, 30_000);
});
