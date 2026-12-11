import { describe, expect, it } from "vitest";
import { frozenFiles, frozenMismatches } from "./look3d-frozen";

// Look in 3D on raster3d against the painter's frozen pictures at odd places in the index (the other half:
// look3d-frozen-even); split so the two run side by side, and one case per picture, two renders at 2200² samples
// each, so a loaded machine slows each case and not twelve pictures at once (sweep.20).

describe("look in 3D on raster3d", () => {
  it.each(frozenFiles(1))("matches the frozen painter picture %s within 8 per channel: 99.5 % away from outlines, 97 % whole (AC-16, real3d.17)", (file) => {
    const { failures, out } = frozenMismatches(file);
    expect(failures, `diffs in ${out}`).toEqual([]);
  }, 60_000);
});
