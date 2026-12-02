import { describe, expect, it } from "vitest";
import { fromStored, SURROUNDINGS_VALUES, type Document } from "@fm/domain";
import { camera3d, frameSphere, lowestTilt, lookScene3d, maxZoom, type Point3 } from "@fm/editor";
import { unwrap } from "@fm/protocol";
import { createInMemoryRepository, SAMPLES, seedProject } from "@fm/server";

// The inner stop clears the real faces (camera3d.09, .18, step 08, AC-03): on every sample house, with no surroundings
// and each of the four, Roof off and on, every drawn point lies at least 0.30 m in front of the eye at the closest zoom,
// over yaws every 15°, tilts from the lowest to 90° and pivots at the box's corners, edge middles and centre. And the
// frame's sphere, which the stop is built on, holds every drawn point. The samples come from the server's seed scripts,
// the faces from the editor: only sync-tests may hold both (camera3d.28).

const CLEARANCE = 0.3;
const SETTINGS: readonly (string | null)[] = [null, ...SURROUNDINGS_VALUES.map((s) => s.value)];
const dot = (a: Point3, b: Point3): number => a.x * b.x + a.y * b.y + a.z * b.z;

async function sampleDocs(): Promise<{ name: string; doc: Document }[]> {
  const repo = createInMemoryRepository();
  const out: { name: string; doc: Document }[] = [];
  for (const s of SAMPLES) {
    const meta = await seedProject(repo, s.name, s.steps(), s.prefix);
    const state = await repo.load(meta.id);
    if (!state) throw new Error(`${s.name} was not saved`);
    out.push({ name: s.name, doc: unwrap(fromStored(state.doc)) });
  }
  return out;
}

describe("the inner stop on the samples' real faces (AC-03)", async () => {
  const docs = await sampleDocs();
  for (const { name, doc } of docs) {
    it(`${name}: every drawn point at least ${CLEARANCE} m in front of the eye, and inside the frame's sphere`, () => {
      const state = Object.values(doc.states).sort((a, b) => a.order - b.order)[0]?.id ?? "";
      let least = Infinity;
      let where = "";
      let farthest = 0;
      let outside = "";
      for (const value of SETTINGS) {
        const d: Document = value === null ? doc : { ...doc, projectFields: { ...doc.projectFields, surroundings: { id: "surroundings", value } } };
        for (const roof of [false, true]) {
          for (let yaw = 0; yaw < 360; yaw += 15) {
            const scene = lookScene3d(d, state, { yaw, tilt: 35 }, undefined, roof);
            if ("refused" in scene) throw new Error(scene.refused);
            const points = scene.faces.flatMap((f) => [...f.points, ...f.holes.flat()]);
            const { centre, radius } = frameSphere(scene.bounds);
            for (const f of scene.faces) {
              for (const p of f.points) {
                const r = Math.hypot(p.x - centre.x, p.y - centre.y, p.z - centre.z) / radius;
                if (r > farthest) [farthest, outside] = [r, `${f.owner} (${value ?? "none"}, roof ${roof})`];
              }
            }
            const b = scene.bounds;
            const pivots = [0, 0.5, 1].flatMap((fx) => [0, 0.5, 1].map((fy) => ({ x: b.min.x + fx * (b.max.x - b.min.x), y: b.min.y + fy * (b.max.y - b.min.y) })));
            for (let tilt = lowestTilt("perspective"); tilt <= 90; tilt += 12.5) {
              for (const pivot of pivots) {
                const cam = camera3d(b, { yaw, tilt, pivot, zoom: maxZoom(b, pivot), projection: "perspective" });
                const eye = cam.eye;
                if (!eye) throw new Error("perspective has an eye");
                for (const p of points) {
                  const depth = dot({ x: p.x - eye.x, y: p.y - eye.y, z: p.z - eye.z }, cam.forward);
                  if (depth < least) [least, where] = [depth, `${value ?? "none"}, roof ${roof}, yaw ${yaw}, tilt ${tilt}, pivot (${pivot.x.toFixed(2)}, ${pivot.y.toFixed(2)})`];
                }
              }
            }
          }
        }
      }
      expect(farthest, `the farthest drawn point, ${outside}, in sphere radii`).toBeLessThanOrEqual(1);
      expect(least, `the nearest drawn point's depth at the stop: ${where}`).toBeGreaterThanOrEqual(CLEARANCE);
    }, 120_000);
  }
});
