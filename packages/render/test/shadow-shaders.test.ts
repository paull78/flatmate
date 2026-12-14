import { describe, expect, it } from "vitest";
import { FACE3D_FS, SHADOW3D_VS, SUN3D_GLSL } from "../src/index";

// The panel's shadow lookup and pass (shadows.02, .03) name the uniforms the WebGL renderer sets.
describe("the sun's GLSL names", () => {
  it("FACE3D_FS declares the map, the three rows and the shade; SHADOW3D_VS the rows", () => {
    expect(FACE3D_FS).toMatch(new RegExp(`uniform highp sampler2D ${SUN3D_GLSL.shadow};`));
    expect(FACE3D_FS).toMatch(new RegExp(`uniform float ${SUN3D_GLSL.shade};`));
    for (const row of SUN3D_GLSL.rows) {
      expect(FACE3D_FS).toMatch(new RegExp(`uniform vec4 ${row};`));
      expect(SHADOW3D_VS).toMatch(new RegExp(`uniform vec4 ${row};`));
    }
  });
  it("an empty texel shades nothing, as raster3d's inShadow (shadows.18)", () => {
    expect(FACE3D_FS).toMatch(/nearest < 1\.0/);
  });
});
