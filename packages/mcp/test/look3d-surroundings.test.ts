import { describe, expect, it } from "vitest";
import { camera3d, DEFAULT_ANGLES } from "@fm/editor";
import { VIEW3D_UNIFORM, view3dUniform } from "@fm/render";
import { drawing } from "./fixture-pictures";
import { DRAWN, TILTS, YAWS, scene3d, studio, surrounded } from "./look3d-kit";

// Look's 3D picture with each surroundings: the ground inside the depth range (the border is look3d-border-*, the plate
// and Grid's lines look3d-surroundings-plate).

describe("look in 3D with surroundings (surroundings.03, .13, .14)", () => {
  it.each(DRAWN)("%s: every line and ring vertex is inside packView3d's depth range at yaw steps of 15° and tilt steps of 5° (AC-02)", (value) => {
    const depth = (VIEW3D_UNIFORM.find((f) => f.name === "depth")?.offset ?? NaN) / 4;
    for (const doc of [studio, drawing("random1"), drawing("kinds")]) {
      const scene = scene3d(surrounded(value)(doc), DEFAULT_ANGLES);
      const ground = scene.faces.filter((f) => f.owner.startsWith("ground/")).flatMap((f) => [...f.points, ...f.holes.flat(), ...(f.lines ?? []).flatMap((l) => [l.a, l.b])]);
      expect(ground.length).toBeGreaterThan(1000);
      for (const yaw of YAWS) {
        for (const tilt of TILTS) {
          const view = view3dUniform(scene.bounds, { yaw, tilt });
          const [mid = NaN, half = NaN] = view.slice(depth, depth + 2);
          const cam = camera3d(scene.bounds, { yaw, tilt });
          const zs = ground.map((p) => cam.project(p).z);
          const label = `yaw ${yaw}, tilt ${tilt}: ${mid - half} to ${mid + half}`;
          expect(Math.min(...zs), `near, ${label}`).toBeGreaterThan(mid - half);
          expect(Math.max(...zs), `far, ${label}`).toBeLessThan(mid + half);
        }
      }
    }
  });
});
