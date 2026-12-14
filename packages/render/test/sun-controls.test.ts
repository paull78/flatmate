import { describe, expect, it } from "vitest";
import type { Face3d, Point3 } from "@fm/editor";
import { DEFAULT_SUN, sunVector, type SunVector } from "../src/light";
import { LAYOUT3D } from "../src/layout";
import { triangles3d } from "../src/triangles3d";
import { sunFrame } from "../src/shadow-map";

const p = (x: number, y: number, z: number): Point3 => ({ x, y, z });
const face = (points: Point3[]): Face3d => ({ points, holes: [], color: "#808080", owner: "f" });
const F = LAYOUT3D.face3d.strideFloats;
const sunlit = (f: Face3d, sun: SunVector = DEFAULT_SUN): number[] => {
  const data = triangles3d([f], "#000000", sun).fill;
  return Array.from({ length: data.length / F }, (_, i) => data[i * F + 7] ?? NaN);
};

describe("variable sun rendering", () => {
  it("wraps 360° exactly to 0° and makes all overhead bearings the same exact vector", () => {
    expect(sunVector(360, 45)).toEqual(sunVector(0, 45));
    expect(sunVector(0, 90)).toEqual({ x: 0, y: 0, z: 1 });
    expect(sunVector(270, 90)).toEqual(sunVector(0, 90));
    expect(sunVector(135, 90)).toEqual(sunVector(0, 90));
  });

  it("keeps the canonical 315°, 55° default and the legacy default vector", () => {
    expect(sunVector(315, 55)).toEqual(DEFAULT_SUN);
    expect(sunVector(315, 55).x).toBeCloseTo(DEFAULT_SUN.x, 14);
    expect(sunVector(315, 55).y).toBeCloseTo(DEFAULT_SUN.y, 14);
    expect(sunVector(315, 55).z).toBeCloseTo(DEFAULT_SUN.z, 14);
    const top = face([p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1)]);
    expect(triangles3d([top], "#000000").fill).toEqual(triangles3d([top], "#000000", DEFAULT_SUN).fill);
  });

  it("uses compass bearing and height, with a finite basis directly overhead", () => {
    const east = sunVector(90, 45);
    expect(east.x).toBeCloseTo(Math.SQRT1_2, 12);
    expect(east.y).toBeCloseTo(0, 12);
    expect(east.z).toBeCloseTo(Math.SQRT1_2, 12);
    const overhead = sunFrame(triangles3d([face([p(0, 0, 2), p(1, 0, 2), p(1, 1, 2)])], "#000000").fill, 32, sunVector(90, 90));
    expect(overhead?.rows.flat().every(Number.isFinite)).toBe(true);
  });

  it("moves the fitted map with direction and height", () => {
    const casters = triangles3d([face([p(0, 0, 0), p(3, 0, 0), p(3, 1, 2), p(0, 1, 2)])], "#000000").fill;
    expect(sunFrame(casters, 64)).toEqual(sunFrame(casters, 64, DEFAULT_SUN));
    expect(sunFrame(casters, 64, sunVector(90, 35))).not.toEqual(sunFrame(casters, 64, sunVector(180, 70)));
  });

  it("sets receiver flags from the supplied vector", () => {
    const west = face([p(0, 0, 0), p(0, 0, 1), p(0, 1, 1), p(0, 1, 0)]);
    expect(new Set(sunlit(west, sunVector(270, 45)))).toEqual(new Set([1]));
    expect(new Set(sunlit(west, sunVector(90, 45)))).toEqual(new Set([0]));
  });
});
