import { describe, expect, it } from "vitest";
import type { Bounds3 } from "@fm/editor";
import { fitView3d, VIEW3D_UNIFORM, view3dUniform } from "../src/index";

// The picture fills the panel (camera3d.49, step 11): the uniform's clip x and y rows scaled by the shorter side over
// each side, so the square's units hold at the centre and a wide or tall panel shows more beside them.

const studio: Bounds3 = { min: { x: -0.1, y: -0.1 }, max: { x: 7.1, y: 2.6 }, top: 3.05 };
const at = (name: string): number => (VIEW3D_UNIFORM.find((f) => f.name === name)?.offset ?? NaN) / 4;
const view = { yaw: 225, tilt: 35, pivot: null, zoom: 1.5, projection: "perspective" as const };
/** Clip x and y after the divide, through a packed uniform. */
function clipOf(u: Float32Array, p: { x: number; y: number; z: number }): { x: number; y: number } {
  const row = (name: string): number => {
    const o = at(name);
    return (u[o] ?? 0) * p.x + (u[o + 1] ?? 0) * p.y + (u[o + 2] ?? 0) * p.z + (u[o + 3] ?? 0);
  };
  const w = row("row3");
  return { x: row("row0") / w, y: row("row1") / w };
}

describe("fitView3d", () => {
  const packed = view3dUniform(studio, view);
  const p = { x: 2, y: 1, z: 1.2 };
  const square = clipOf(packed, p);

  it("leaves a square canvas's uniform alone", () => {
    expect([...fitView3d(packed, 600, 600)]).toEqual([...packed]);
  });

  it("on a wide canvas, keeps a point's offset from the centre in pixels of the shorter side", () => {
    const wide = clipOf(fitView3d(packed, 1200, 600), p);
    expect(wide.x).toBeCloseTo(square.x / 2, 6); // x pixels: 600 × (wide.x) = 300 × (square.x)
    expect(wide.y).toBeCloseTo(square.y, 6);
  });

  it("on a tall canvas, the same on y", () => {
    const tall = clipOf(fitView3d(packed, 400, 1000), p);
    expect(tall.x).toBeCloseTo(square.x, 6);
    expect(tall.y).toBeCloseTo(square.y * 0.4, 6);
  });

  it("leaves the depth rows and range alone, and doesn't change the uniform it was given", () => {
    const before = [...packed];
    const wide = fitView3d(packed, 1200, 600);
    expect([...wide.slice(at("row2"))]).toEqual([...packed.slice(at("row2"))]);
    expect([...packed]).toEqual(before);
  });
});
