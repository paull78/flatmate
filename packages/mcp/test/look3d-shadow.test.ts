import { describe, expect, it } from "vitest";
import { camera3d, lookScene3d, shellBounds, type Angles3d, type Point3 } from "@fm/editor";
import { SHADOW, view3dUniform } from "@fm/render";
import { look3dPixels, rasterFaces } from "../src/look3d-png";
import { studio, studioState, surrounded } from "./look3d-kit";

// The sun's shadows in look (shadows.02, .03, .04): the ground receives the house's shadow (AC-07), and a shadow stays
// put while the camera turns and zooms (AC-03). The studio fixture with Outside's ground, the roof on, so no wall hides.

const doc = surrounded("outside")(studio);
const shell = shellBounds(doc);
if (!shell) throw new Error("the studio has walls");
const midX = (shell.min.x + shell.max.x) / 2;

/** The picture at `angles`, and the same drawn with nothing casting: the colour each point would have in the sun. */
function look(angles: Angles3d, zoom = 1): { colourAt: (q: Point3) => number[]; sunAt: (q: Point3) => number[]; groundZ: number } {
  const scene = lookScene3d(doc, studioState, angles, undefined, true, "perspective", { zoom });
  if ("refused" in scene) throw new Error(scene.refused);
  const plate = scene.faces.find((f) => f.owner === "ground/plate");
  if (!plate) throw new Error("no ground");
  const cam = camera3d(scene.bounds, scene.view);
  const probe = (img: { width: number; height: number; pixels: Uint8Array }) => (q: Point3): number[] => {
    const s = cam.project(q);
    const i = 4 * (Math.floor(((1 - s.y) / 2) * img.height) * img.width + Math.floor(((s.x + 1) / 2) * img.width));
    return [img.pixels[i] ?? 0, img.pixels[i + 1] ?? 0, img.pixels[i + 2] ?? 0];
  };
  const sun = rasterFaces(scene.faces, view3dUniform(scene.bounds, scene.view), scene, []);
  return { colourAt: probe(look3dPixels(scene)), sunAt: probe(sun), groundZ: plate.points[0]?.z ?? 0 };
}
const within = (got: number[], want: number[], tol: number): boolean => got.every((v, i) => Math.abs(v - (want[i] ?? 0)) <= tol);

describe("the sun's shadows in look", () => {
  const first = look({ yaw: 225, tilt: 35 });
  const south: Point3 = { x: midX, y: shell.min.y - 0.6, z: first.groundZ };
  const north: Point3 = { x: midX, y: shell.max.y + 0.6, z: first.groundZ };
  const fromNorth = look({ yaw: 135, tilt: 35 });

  it("the ground south of the house lies in its shadow, darker by SHADOW; the ground north of it doesn't (AC-07)", () => {
    const sun = first.sunAt(south);
    expect(within(first.colourAt(south), sun.map((c) => c * SHADOW), 2), `${first.colourAt(south)} against ${sun}`).toBe(true);
    expect(fromNorth.colourAt(north)).toEqual(fromNorth.sunAt(north));
  });

  it("the shadow stays put as the camera turns and zooms (AC-03)", () => {
    for (const [angles, zoom] of [[{ yaw: 315, tilt: 35 }, 1], [{ yaw: 225, tilt: 60 }, 1], [{ yaw: 225, tilt: 35 }, 1.4]] as const) {
      const other = look(angles, zoom);
      expect(other.colourAt(south), `${angles.yaw}°, ${angles.tilt}°, zoom ${zoom}`).toEqual(first.colourAt(south));
    }
    for (const yaw of [100, 160]) expect(look({ yaw, tilt: 35 }).colourAt(north), `${yaw}°`).toEqual(fromNorth.colourAt(north));
  }, 60_000); // five pictures of look, as the floor-perspective tests: under a loaded check they pass 30 s

  it("with the roof off, every wall casts whatever the cutaway hides: the same casters at every yaw (shadows.20, AC-03)", () => {
    const owners = (yaw: number): { casters: string[]; drawnWalls: number } => {
      const scene = lookScene3d(doc, studioState, { yaw, tilt: 35 });
      if ("refused" in scene) throw new Error(scene.refused);
      return { casters: [...new Set(scene.casters.map((f) => f.owner))].sort(), drawnWalls: new Set(scene.faces.filter((f) => f.owner.startsWith("wall/")).map((f) => f.owner)).size };
    };
    const [a, b] = [owners(225), owners(45)];
    expect(a.casters).toEqual(b.casters);
    expect(a.casters.filter((o) => o.startsWith("wall/")).length).toBeGreaterThan(a.drawnWalls); // the hidden walls cast too
  });

  it("adds hidden flat-ceiling casters without changing visible faces, and disables all casters when requested", () => {
    const plain = lookScene3d(doc, studioState, { yaw: 225, tilt: 35 });
    const roofLit = lookScene3d(doc, studioState, { yaw: 225, tilt: 35 }, undefined, false, "perspective", { roofShadows: true });
    const sunless = lookScene3d(doc, studioState, { yaw: 225, tilt: 35 }, undefined, false, "perspective", { shadows: false, roofShadows: true });
    if ("refused" in plain || "refused" in roofLit || "refused" in sunless) throw new Error("look refused");
    expect(roofLit.faces).toEqual(plain.faces);
    expect(roofLit.casters.some((f) => f.owner.startsWith("roof/ceiling/"))).toBe(true);
    expect(sunless.casters).toEqual([]);
    expect(look3dPixels(sunless).pixels).not.toEqual(look3dPixels(plain).pixels);
  });
});
