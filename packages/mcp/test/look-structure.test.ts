import { describe, expect, it } from "vitest";
import { STRUCTURE_DEFAULTS, emptyDocument, rectangleRoom, roofMembers, type Document, type RoofStructure } from "@fm/domain";
import { camera3d, lookScene3d, shellBounds, STYLE_3D } from "@fm/editor";
import { look3dPixels } from "../src/look3d-png";
import { rgb } from "./pictures";
import { run } from "./harness";

// The roof's structure in look (rafters.04; AC-07): straight down over a gable with the roof off, the pixel at a
// rafter's middle shows the rafter in its colour, wood or dark; with no structure, neither.

const cabin = (s: RoofStructure | null): Document => run(emptyDocument(), ...rectangleRoom({ x: 0, y: 0 }, 4, 3, "cabin"),
  { type: "setCeiling", shape: "gable", falls: "-y", height: 2.3, pitch: 35 }, { type: "setRoofStructure", structure: s });

function pixelAt(doc: Document, p: { x: number; y: number; z: number }): [number, number, number] {
  const angles = { yaw: 225, tilt: 90 };
  const scene = lookScene3d(doc, "s0", angles);
  if ("refused" in scene) throw new Error(scene.refused);
  const bounds = shellBounds(doc);
  if (!bounds) throw new Error("no bounds");
  const { width, height, pixels } = look3dPixels(scene);
  const c = camera3d(bounds, angles).project(p);
  const i = 4 * (Math.round(((1 - c.y) / 2) * height) * width + Math.round(((c.x + 1) / 2) * width));
  return [pixels[i] ?? 0, pixels[i + 1] ?? 0, pixels[i + 2] ?? 0];
}
const near = (a: readonly number[], b: readonly number[]): boolean => a.every((v, k) => Math.abs(v - (b[k] ?? 0)) <= 8);
const shows = (px: readonly number[], slot: "wood" | "dark"): boolean => Object.values(STYLE_3D.slots[slot]).map(rgb).some((c) => near(px, c));

describe("look shows the roof's structure", () => {
  it("a rafter's middle shows wood, or dark; with no structure, neither", () => {
    const wood = cabin(STRUCTURE_DEFAULTS);
    const r = roofMembers(wood).filter((m) => m.kind === "rafter")[3];
    if (!r) throw new Error("no rafter");
    const mid = { x: (r.a.x + r.b.x) / 2, y: (r.a.y + r.b.y) / 2, z: (r.a.z + r.b.z) / 2 };
    expect(shows(pixelAt(wood, mid), "wood"), String(pixelAt(wood, mid))).toBe(true);
    const dark = pixelAt(cabin({ ...STRUCTURE_DEFAULTS, colour: "dark" }), mid);
    expect(shows(dark, "dark"), String(dark)).toBe(true);
    const none = pixelAt(cabin(null), mid);
    expect(shows(none, "wood") || shows(none, "dark"), String(none)).toBe(false);
  });
});
