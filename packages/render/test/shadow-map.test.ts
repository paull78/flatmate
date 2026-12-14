import { describe, expect, it } from "vitest";
import type { Face3d, Point3 } from "@fm/editor";
import { inShadow, shadowMap, sunFrame, triangles3d } from "../src/index";

// The sun's shadow map (shadows.02): the casters drawn from the sun into a depth map, a point in shadow when something
// lies between it and the sun. A 1 m box on a 4 × 4 m floor: its shadow falls south-east, 1/tan 55° ≈ 0.70 m long.

const p = (x: number, y: number, z: number): Point3 => ({ x, y, z });
const quad = (points: Point3[]): Face3d => ({ points, holes: [], color: "#808080", owner: "f" });
const floor = quad([p(0, 0, 0), p(4, 0, 0), p(4, 4, 0), p(0, 4, 0)]);
function closedBox(x0: number, y0: number, x1: number, y1: number, z0: number, z1: number): Face3d[] {
  return [
    quad([p(x0, y0, z1), p(x1, y0, z1), p(x1, y1, z1), p(x0, y1, z1)]),
    quad([p(x0, y0, z0), p(x1, y0, z0), p(x1, y0, z1), p(x0, y0, z1)]),
    quad([p(x1, y0, z0), p(x1, y1, z0), p(x1, y1, z1), p(x1, y0, z1)]),
    quad([p(x1, y1, z0), p(x0, y1, z0), p(x0, y1, z1), p(x1, y1, z1)]),
    quad([p(x0, y1, z0), p(x0, y0, z0), p(x0, y0, z1), p(x0, y1, z1)]),
  ];
}
const box = closedBox(1.5, 1.5, 2.5, 2.5, 0, 1);

function lit(faces: Face3d[]): (q: Point3) => boolean {
  const casters = triangles3d(faces, "#000000").fill;
  const frame = sunFrame(casters);
  if (!frame) throw new Error("no frame");
  const map = shadowMap(casters, frame);
  return (q) => !inShadow(map, frame, q);
}

describe("the sun's shadow map", () => {
  it("a floor point south-east of the box lies in its shadow, one north-west of it doesn't", () => {
    const isLit = lit([floor, ...box]);
    expect(isLit(p(2.7, 1.3, 0))).toBe(false);
    expect(isLit(p(2.9, 2.0, 0))).toBe(false);
    expect(isLit(p(1.2, 2.8, 0))).toBe(true);
    expect(isLit(p(3.6, 0.4, 0))).toBe(true); // past the shadow's end
  });

  it("no acne: the lit floor away from the box and the box's own top are lit at every point of a fine grid", () => {
    const isLit = lit([floor, ...box]);
    const wrong: string[] = [];
    for (let x = 0.05; x < 4; x += 0.1) {
      for (let y = 0.05; y < 4; y += 0.1) {
        const inShade = x > 1.45 && x < 3.25 && y > 0.75 && y < 2.55; // the box's footprint and its shadow, with a margin
        if (!inShade && !isLit(p(x, y, 0))) wrong.push(`floor ${x.toFixed(2)}, ${y.toFixed(2)}`);
        if (x > 1.55 && x < 2.45 && y > 1.55 && y < 2.45 && !isLit(p(x, y, 1))) wrong.push(`top ${x.toFixed(2)}, ${y.toFixed(2)}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it("the box's sunlit sides, north and west, are lit", () => {
    const isLit = lit([floor, ...box]);
    for (const z of [0.2, 0.5, 0.8]) {
      expect(isLit(p(2, 2.5, z))).toBe(true);
      expect(isLit(p(1.5, 2, z))).toBe(true);
    }
  });

  it("a point below every caster's depth, in a texel nothing covers, is lit: the ground far from the house", () => {
    const casters = triangles3d([...closedBox(0, 0, 1, 1, 0, 1), ...closedBox(5, 5, 6, 6, 0, 1)], "#000000").fill; // the map spans the gap between them
    const frame = sunFrame(casters);
    if (!frame) throw new Error("no frame");
    const map = shadowMap(casters, frame);
    const [rx, ry] = frame.rows;
    const onMap = (q: Point3): boolean => [rx, ry].every((r) => {
      const t = (r[0] ?? 0) * q.x + (r[1] ?? 0) * q.y + (r[2] ?? 0) * q.z + (r[3] ?? 0);
      return t > 0.05 && t < 0.95;
    });
    const below: Point3[] = [];
    for (let x = -3; x <= 9; x += 0.5) for (let y = -3; y <= 9; y += 0.5) if (onMap(p(x, y, -3)) && Math.hypot(x - 3, y - 3) < 1) below.push(p(x, y, -3));
    expect(below.length).toBeGreaterThan(3);
    for (const q of below) expect(inShadow(map, frame, q), `${q.x}, ${q.y}`).toBe(false);
  });

  it("a point outside the map is lit; no casters, no frame", () => {
    const isLit = lit([floor, ...box]);
    expect(isLit(p(40, 40, 0))).toBe(true);
    expect(sunFrame(new Float32Array(0))).toBeNull();
  });
});
