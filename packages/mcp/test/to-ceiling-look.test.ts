import { describe, expect, it } from "vitest";
import { emptyDocument, rectangleRoom, type Document } from "@fm/domain";
import { camera3d, lookScene3d, STYLE_3D, type Angles3d, type Point3 } from "@fm/editor";
import { GLASS_OPACITY } from "@fm/render";
import { look3dPixels } from "../src/look3d-png";
import { run } from "./harness";

// A To ceiling window in `look` (AC-08; gablewin.15): a 6 × 4 shell under a 35° gable falling −y (eaves 2.30), its east
// wall (x 6, inside face 5.9) a gable end with a To ceiling window from y 1.4 to 2.6 across the ridge at y 2. Seen from
// the west, the glass reaches the slope, far above where a rectangle's head would stop, and wall stays above it.

const TAN35 = Math.tan((35 * Math.PI) / 180);
const mm = (v: number): number => Math.round(v * 1000) / 1000;
const topAt = (y: number): number => mm(mm(2.3 + TAN35 * Math.min(y + 0.1, 4.1 - y)) - 0.1);

function gableEnd(): Document {
  const shell = run(emptyDocument(), ...rectangleRoom({ x: 0, y: 0 }, 6, 4, "s"), { type: "setCeiling", shape: "gable", falls: "-y", height: 2.3, pitch: 35 });
  const at = (id: string) => shell.joints[id];
  const east = Object.values(shell.walls).find((w) => Math.abs((at(w.a)?.x ?? 0) - 6) < 1e-9 && Math.abs((at(w.b)?.x ?? 0) - 6) < 1e-9);
  if (!east) throw new Error("no east wall");
  const offset = (at(east.a)?.y ?? 0) === 0 ? 1.4 : (at(east.a)?.y ?? 0) - 2.6;
  return run(shell, { type: "addOpening", opId: "w", wall: east.id, kind: "window", offset, width: 1.2, sill: 0.9, head: "ceiling" });
}

const rgb = (hex: string): number[] => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16));
const WALLS = Object.values(STYLE_3D.wall).map(rgb);
const dist = (a: readonly number[], b: readonly number[]): number => Math.max(...[0, 1, 2].map((c) => Math.abs((a[c] ?? 0) - (b[c] ?? 0))));

describe("a To ceiling window on a gable end in look (AC-08)", () => {
  const view: Angles3d = { yaw: 180, tilt: 20 };
  const scene = lookScene3d(gableEnd(), "s0", view);
  if ("refused" in scene) throw new Error(scene.refused);
  const img = look3dPixels(scene);
  const bare = look3dPixels({ ...scene, faces: scene.faces.filter((f) => f.glass !== true) }); // what lies behind the glass
  const cam = camera3d(scene.bounds, scene.view);
  /** The colour at a point of the east wall's inside face (x 5.9). */
  const pick = (picture: { width: number; height: number; pixels: Uint8Array }) => (y: number, z: number): number[] => {
    const q = cam.project({ x: 5.9, y, z } satisfies Point3);
    const [px, py] = [Math.floor(((q.x + 1) / 2) * picture.width), Math.floor(((1 - q.y) / 2) * picture.height)];
    const i = 4 * (py * picture.width + px);
    return [0, 1, 2].map((c) => picture.pixels[i + c] ?? 0);
  };
  const at = pick(img);
  /** Glass at (y, z): the glass colour over what lies behind it, at GLASS_OPACITY (shadows.06). */
  const glass = (y: number, z: number): number[] => rgb(STYLE_3D.glass).map((g, c) => GLASS_OPACITY * g + (1 - GLASS_OPACITY) * (pick(bare)(y, z)[c] ?? 0));
  const isWall = (c: number[]): boolean => WALLS.some((w) => dist(c, w) <= 12);

  it("glass reaches the slope: under the apex and along a sloped side, above a rectangle's 2.10 head", () => {
    for (const [y, z] of [[2, topAt(2) - 0.2], [1.7, topAt(1.7) - 0.2], [2.3, 2.6]] as const) expect(dist(at(y, z), glass(y, z)), `${y}, ${z}`).toBeLessThanOrEqual(3);
  });

  it("wall stays beside it and above its top", () => {
    expect(isWall(at(1, 2)), String(at(1, 2))).toBe(true);
    expect(isWall(at(3, 2)), String(at(3, 2))).toBe(true);
    expect(isWall(at(1.6, topAt(1.6) + 0.05)), String(at(1.6, topAt(1.6) + 0.05))).toBe(true);
  });
});
