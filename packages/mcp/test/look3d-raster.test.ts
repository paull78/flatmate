import { describe, expect, it } from "vitest";
import { PERF } from "./perf-switch";
import { camera3d, DEFAULT_ANGLES, lookScene3d, shellBounds, STYLE_3D, type Angles3d } from "@fm/editor";
import { LAYOUT3D, packView3d, raster3d, triangles3d } from "@fm/render";
import { look3dPixels, look3dPng } from "../src/look3d-png";
import { decodePng } from "./png-decode";
import { drawing, fixtureFaces, index, yawOf } from "./fixture-pictures";
import { LOOK_PNG_BUDGET_BYTES, TOLERANCE, lightAndShade } from "./look3d-kit";
// Look's 3D picture on raster3d (real3d.02, .11, .13): its faces, kinds and culling, timed (AC-12), and within the
// reply's PNG budget (AC-15); held to the painter's frozen pictures (AC-16) in look3d-frozen-even and -odd.

/** How many pixels beside a probe to look as well. */
const SIDE_PROBE = 6;

describe("look in 3D on raster3d", () => {
  it("lookScene3d gives each frozen picture's faces and today's background, bounds and colours (AC-01)", () => {
    for (const p of index.pictures) {
      const doc = drawing(p.drawing);
      const scene = lookScene3d(doc, p.state, { yaw: yawOf(p.turn), tilt: 35 });
      if ("refused" in scene) throw new Error(scene.refused);
      expect(scene.faces, p.file).toEqual(fixtureFaces(p));
      expect(scene.bounds, p.file).toEqual(shellBounds(doc));
      expect(scene.bounds, p.file).toEqual(p.bounds);
      expect([scene.background, scene.edge]).toEqual([STYLE_3D.background, STYLE_3D.edge]);
    }
    expect(STYLE_3D.background).toBe("#ffffff");
  });

  it("every kind on the kinds sheet is drawn: its own colours at the centre of its largest top (painter.test's parts check, on raster3d)", () => {
    const sheet = drawing("kinds");
    const bounds = shellBounds(sheet);
    if (!bounds) throw new Error("no walls");
    const scene = lookScene3d(sheet, "s0", DEFAULT_ANGLES);
    if ("refused" in scene) throw new Error(scene.refused);
    const img = look3dPixels(scene);
    const cam = camera3d(scene.bounds, scene.view); // the camera look drew with
    const wrong: string[] = [];
    let probed = 0;
    for (const id of Object.keys(sheet.placements)) {
      const owner = `piece/${id}`;
      const tops = scene.faces.filter((f) => f.owner === owner && f.points.every((p) => Math.abs(p.z - (f.points[0]?.z ?? 0)) < 1e-9));
      const area = (f: (typeof tops)[number]): number => Math.abs(f.points.reduce((a, p, k) => { const q = f.points[(k + 1) % f.points.length] ?? p; return a + p.x * q.y - q.x * p.y; }, 0)) / 2;
      const top = tops.reduce<(typeof tops)[number] | undefined>((best, f) => (best === undefined || area(f) > area(best) ? f : best), undefined);
      if (!top || top.points.length < 3) continue;
      const c = { x: top.points.reduce((s, p) => s + p.x, 0) / top.points.length, y: top.points.reduce((s, p) => s + p.y, 0) / top.points.length, z: top.points[0]?.z ?? 0 };
      const q = cam.project(c);
      const px = Math.floor(((q.x + 1) / 2) * img.width);
      const py = Math.floor(((1 - q.y) / 2) * img.height);
      const own = new Set(scene.faces.filter((f) => f.owner === owner).map((f) => f.color));
      const nearAt = (x: number, y: number, hex: string): boolean => [1, 3, 5].every((k, c) => Math.abs((img.pixels[4 * (y * img.width + x) + c] ?? 0) - parseInt(hex.slice(k, k + 2), 16)) <= TOLERANCE);
      probed++;
      // Beside the centre too: a flight's thin handrail, its own or a neighbour's, may pass in front of it, all edge and antialiasing.
      const seen = [0, -SIDE_PROBE, SIDE_PROBE].some((dx) => [0, -SIDE_PROBE, SIDE_PROBE].some((dy) => [...own, scene.edge].some((hex) => nearAt(px + dx, py + dy, hex))));
      if (!seen) wrong.push(`${sheet.placements[id]?.object ?? id}: none of its colours at ${px},${py}`);
    }
    expect(probed).toBeGreaterThan(40);
    expect(wrong).toEqual([]);
  });

  // One case per picture, so each meets its limit inside the full suite (snags.20).
  it.each(index.pictures.map((p) => [p.file, p] as const))("culling by winding takes no visible face away: %s draws as with every triangle two-sided (AC-14)", (_file, p) => {
    const stride = LAYOUT3D.face3d.strideFloats;
    const failures: string[] = [];
    const tris = triangles3d(fixtureFaces(p), STYLE_3D.edge);
    // Each triangle again, wound the other way: raster3d then culls nothing, as a renderer without culling would.
    const both = new Float32Array(tris.fill.length * 2);
    both.set(tris.fill);
    for (let t = 0; t < tris.fill.length; t += 3 * stride) {
      for (const [k, from] of [0, 2, 1].entries()) both.set(tris.fill.subarray(t + from * stride, t + (from + 1) * stride), tris.fill.length + t + k * stride);
    }
    const view = packView3d(p.matrix, p.bounds);
    const culled = raster3d(tris, view, 400, STYLE_3D.background).pixels;
    const twoSided = raster3d({ fill: both, glass: tris.glass, edges: tris.edges }, view, 400, STYLE_3D.background).pixels;
    let differ = 0;
    for (let i = 0; i < culled.length; i += 4) if ([0, 1, 2].some((c) => Math.abs((culled[i + c] ?? 0) - (twoSided[i + c] ?? 0)) > TOLERANCE)) differ++;
    if (differ / (400 * 400) > 0.002) failures.push(`${p.file}: ${((100 * differ) / (400 * 400)).toFixed(2)} % differ`);
    expect(failures).toEqual([]);
  }, 60_000);

  const studio = drawing("studio");
  const studioState = index.pictures.find((p) => p.drawing === "studio")?.state ?? "";

  it("the platform's bare top shows the deck colour from above (studio AC-05)", () => {
    const above: Angles3d = { yaw: 225, tilt: 90 };
    const scene = lookScene3d(studio, studioState, above);
    if ("refused" in scene) throw new Error(scene.refused);
    const img = look3dPixels(scene);
    const q = camera3d(scene.bounds, scene.view).project({ x: 2.85, y: 1.85, z: 0.45 }); // west of where the new seed's sofa stands
    const i = 4 * (Math.floor(((1 - q.y) / 2) * img.height) * img.width + Math.floor(((q.x + 1) / 2) * img.width));
    const wants = lightAndShade(STYLE_3D.deck.top).map((c) => [(c >> 16) & 0xff, (c >> 8) & 0xff, c & 0xff]); // in the sun or a shadow (shadows.03)
    expect(wants.some((want) => [0, 1, 2].every((c) => Math.abs((img.pixels[i + c] ?? 0) - (want[c] ?? 0)) <= TOLERANCE))).toBe(true);
  });

  it("the studio's PNG is within the reply budget and decodes to raster3d's exact pixels (AC-15)", () => {
    const scene = lookScene3d(studio, studioState, DEFAULT_ANGLES);
    if ("refused" in scene) throw new Error(scene.refused);
    const png = look3dPng(scene);
    expect(png.length).toBeLessThan(LOOK_PNG_BUDGET_BYTES);
    const pixels = look3dPixels(scene).pixels;
    expect(decodePng(png).pixels.every((v, i) => v === pixels[i])).toBe(true);
    expect(shellBounds(studio)).toEqual(scene.bounds);
  });

});

describe.skipIf(!PERF)("look's speed, with FM_PERF=1 (real3d AC-12)", () => {
  const studio = drawing("studio");
  const studioState = index.pictures.find((p) => p.drawing === "studio")?.state ?? "";
  it("renders the studio in under a second (AC-12)", () => {
    const scene = lookScene3d(studio, studioState, DEFAULT_ANGLES);
    if ("refused" in scene) throw new Error(scene.refused);
    look3dPng(scene); // warm-up
    const t0 = performance.now();
    look3dPng(scene);
    expect(performance.now() - t0).toBeLessThan(1000);
  });
});
