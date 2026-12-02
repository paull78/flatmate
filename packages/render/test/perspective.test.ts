import { describe, expect, it } from "vitest";
import { camera3d, maxZoom, type Bounds3, type Camera3dView, type Face3d, type Point3 } from "@fm/editor";
import { FACE3D_VS, VIEW3D_BYTES, VIEW3D_GLSL, VIEW3D_UNIFORM, WGSL_FACE3D, raster3d, triangles3d, view3dUniform } from "../src/index";

// The pass in perspective (camera3d step 02): one 4 × 4 matrix whose last row is w, 1 in orthographic; both shaders
// and raster3d divide by it, and raster3d clips at the near plane as WebGL does (camera3d.19, .25).

const studio: Bounds3 = { min: { x: -0.1, y: -0.1 }, max: { x: 7.1, y: 2.6 }, top: 3.05 };
const pulled: Bounds3 = { ...studio, bottom: -0.75, pull: 0.88 };
const at = (name: string): number => (VIEW3D_UNIFORM.find((f) => f.name === name)?.offset ?? NaN) / 4;
const persp = (yaw: number, tilt: number, pivot: { x: number; y: number } | null = null, zoom = 1): Camera3dView => ({ yaw, tilt, pivot, zoom, projection: "perspective" });

// Today's packed uniform (row0, row1, row2, depth), captured from the orthographic code before this step.
const TODAY: Record<string, number[]> = {
  "studio 225 35": [0.16069842875003815, -0.16069842875003815, 0, -0.3615714907646179, 0.09217283874750137, 0.09217283874750137, 0.1861620545387268, -0.7217181324958801, 0.5792279839515686, 0.5792279839515686, -0.5735764503479004, 0, 1.8766287565231323, 4.74188232421875],
  "studio 270 10": [0.22726190090179443, 0, 0, -0.7954166531562805, 0, 0.03946361690759659, 0.22380928695201874, -0.39063867926597595, 0, 0.9848077297210693, -0.1736481785774231, 0, 0.9661962389945984, 2.594303846359253],
  "studio 300 90": [0.19681458175182343, 0.11363095045089722, 0, -0.8308897614479065, -0.11363095045089722, 0.19681458175182343, 1.3915778558987792e-17, 0.15169011056423187, -3.0616171314629196e-17, 5.302876236065149e-17, -1, 0, -1.524999976158142, 2.5250000953674316],
  "pulled 225 35": [0.1363876760005951, -0.1363876760005951, 0, -0.30687227845191956, 0.07822875678539276, 0.07822875678539276, 0.15799911320209503, -0.5532855987548828, 0.5792279839515686, 0.5792279839515686, -0.5735764503479004, 0, 2.09171986579895, 6.184535503387451],
  "pulled 270 10": [0.19288130104541779, 0, 0, -0.6750845909118652, 0, 0.033493489027023315, 0.18995100259780884, -0.2603105306625366, 0, 0.9848077297210693, -0.1736481785774231, 0, 1.0313142538070679, 6.184535503387451],
  "pulled 300 90": [0.16704010963439941, 0.09644065052270889, 0, -0.7051911950111389, -0.09644065052270889, 0.16704010963439941, 1.1810574121538285e-17, 0.12874214351177216, -3.0616171314629196e-17, 5.302876236065149e-17, -1, 0, -1.149999976158142, 6.184535503387451],
};

/** A box's sides and top, wound from outside, in one colour. */
function box(owner: string, x0: number, y0: number, x1: number, y1: number, z1: number, color: string): Face3d[] {
  const p = (x: number, y: number, z: number): Point3 => ({ x, y, z });
  const f = (points: Point3[]): Face3d => ({ points, holes: [], color, owner });
  return [
    f([p(x0, y0, 0), p(x1, y0, 0), p(x1, y0, z1), p(x0, y0, z1)]),
    f([p(x1, y0, 0), p(x1, y1, 0), p(x1, y1, z1), p(x1, y0, z1)]),
    f([p(x1, y1, 0), p(x0, y1, 0), p(x0, y1, z1), p(x1, y1, z1)]),
    f([p(x0, y1, 0), p(x0, y0, 0), p(x0, y0, z1), p(x0, y1, z1)]),
    f([p(x0, y0, z1), p(x1, y0, z1), p(x1, y1, z1), p(x0, y1, z1)]),
  ];
}

const SIZE = 240;
const pixel = (img: { pixels: Uint8Array }, q: Point3): string => {
  const [i, j] = [Math.floor(((q.x + 1) / 2) * SIZE), Math.floor(((1 - q.y) / 2) * SIZE)];
  return `#${[0, 1, 2].map((c) => (img.pixels[4 * (j * SIZE + i) + c] ?? 0).toString(16).padStart(2, "0")).join("")}`;
};

describe("the 3D uniform's layout", () => {
  it("has row3 at 48 and the depth at 64, 80 bytes; both shaders read row3", () => {
    expect(VIEW3D_UNIFORM.map((f) => [f.name, f.offset, f.floats])).toEqual([["row0", 0, 4], ["row1", 16, 4], ["row2", 32, 4], ["row3", 48, 4], ["depth", 64, 2]]);
    expect(VIEW3D_BYTES).toBe(80);
    for (const f of VIEW3D_UNIFORM) expect(FACE3D_VS).toContain(VIEW3D_GLSL[f.name]);
    expect(WGSL_FACE3D).toMatch(/row3: vec4f/);
    expect(FACE3D_VS).toMatch(/dot\(u_row3, p\)\)/);
  });
});

describe("orthographic is today's uniform (AC-01)", () => {
  for (const [tag, bounds] of [["studio", studio], ["pulled", pulled]] as const) {
    for (const angles of [{ yaw: 225, tilt: 35 }, { yaw: 270, tilt: 10 }, { yaw: 300, tilt: 90 }]) {
      it(`${tag} at yaw ${angles.yaw}, tilt ${angles.tilt}`, () => {
        const packed = view3dUniform(bounds, { ...angles, pivot: null, zoom: 1, projection: "orthographic" });
        const today = TODAY[`${tag} ${angles.yaw} ${angles.tilt}`] ?? [];
        // + 0: JSON, which carried today's values here, writes −0 as 0
        expect([...packed.slice(at("row0"), at("row0") + 12), ...packed.slice(at("depth"), at("depth") + 2)].map((v) => v + 0)).toEqual(today);
        expect([...packed.slice(at("row3"), at("row3") + 4)]).toEqual([0, 0, 0, 1]);
        expect([...view3dUniform(bounds, angles)]).toEqual([...packed]); // angles alone are the same orthographic camera
      });
    }
  }
});

describe("perspective in raster3d", () => {
  it("the depth range runs from the camera's near plane to the sphere's far side plus a metre", () => {
    const view = persp(225, 35);
    const cam = camera3d(studio, view);
    const packed = view3dUniform(studio, view);
    const [c = NaN, h = NaN] = packed.slice(at("depth"), at("depth") + 2);
    const near = cam.near ?? NaN;
    // clip z / w is −1 at the near plane: (n − c) / (h n) = −1
    expect((near - c) / (h * near)).toBeCloseTo(-1, 6); // the uniform is Float32
    expect(near).toBeGreaterThan(0.25);
  });

  it("a triangle crossing the near plane draws as its part in front, cut in the world; one wholly behind draws nothing", () => {
    const view = persp(270, 40, { x: 3.5, y: 1.25 }, maxZoom(studio, { x: 3.5, y: 1.25 }));
    const cam = camera3d(studio, view);
    const eye = cam.eye;
    const near = cam.near;
    if (!eye || near === null) throw new Error("perspective");
    const f = cam.forward;
    const along = (d: number, side: number, lift: number): Point3 => {
      const right = { x: -f.y, y: f.x }; // level, across the view
      const k = Math.hypot(right.x, right.y);
      return { x: eye.x + d * f.x + (side * right.x) / k, y: eye.y + d * f.y + (side * right.y) / k, z: eye.z + d * f.z + lift };
    };
    // Wound so it faces the eye; one corner 1 m behind the eye, two 3 m in front.
    const a = along(-1, 0, -0.3);
    const b = along(3, -0.8, -0.6);
    const c = along(3, 0.8, -0.6);
    const tri = (points: Point3[]): Face3d => ({ points, holes: [], color: "#ff0000", owner: "t", outline: false });
    const facing = (pts: Point3[]): Point3[] => {
      const [p, q, r] = [pts[0] ?? a, pts[1] ?? a, pts[2] ?? a];
      const n = { x: (q.y - p.y) * (r.z - p.z) - (q.z - p.z) * (r.y - p.y), y: (q.z - p.z) * (r.x - p.x) - (q.x - p.x) * (r.z - p.z), z: (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x) };
      return n.x * (eye.x - p.x) + n.y * (eye.y - p.y) + n.z * (eye.z - p.z) > 0 ? pts : [...pts].reverse();
    };
    const cut = (p: Point3, q: Point3): Point3 => {
      const dp = (p.x - eye.x) * f.x + (p.y - eye.y) * f.y + (p.z - eye.z) * f.z;
      const dq = (q.x - eye.x) * f.x + (q.y - eye.y) * f.y + (q.z - eye.z) * f.z;
      const t = (near - dp) / (dq - dp);
      return { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, z: p.z + (q.z - p.z) * t };
    };
    const packed = view3dUniform(studio, view);
    const crossing = raster3d(triangles3d([tri(facing([a, b, c]))], "#000000"), packed, SIZE, "#ffffff");
    const inFront = raster3d(triangles3d([tri(facing([cut(a, b), b, c, cut(a, c)]))], "#000000"), packed, SIZE, "#ffffff");
    let red = 0;
    let differ = 0;
    for (let i = 0; i < crossing.pixels.length; i += 4) {
      if (crossing.pixels[i] === 255 && crossing.pixels[i + 1] === 0) red++;
      if ([0, 1, 2].some((k) => Math.abs((crossing.pixels[i + k] ?? 0) - (inFront.pixels[i + k] ?? 0)) > 1)) differ++;
    }
    expect(red).toBeGreaterThan(100);
    expect(differ).toBeLessThan(SIZE * 2); // along the cut's edge, at most a sample's rounding
    const behind = raster3d(triangles3d([tri(facing([along(-1, 0, 0), along(-2, -1, 0), along(-2, 1, 0)]))], "#000000"), packed, SIZE, "#ffffff");
    expect([...behind.pixels].every((v) => v === 255)).toBe(true);
  });

  it("a panel 0.5 mm off its face keeps its colour, far away at zoom 1 and at the inner stop (AC-03, camera3d.25)", () => {
    // The deepest frame: the Tokyo loft's size with surroundings, a box at its far side seen across the house.
    const tokyo: Bounds3 = { min: { x: 0, y: 0 }, max: { x: 11.4, y: 4 }, top: 5.2, bottom: -0.75, pull: 0.88 };
    const body = box("b", 10.4, 1.5, 11.2, 2.5, 1, "#3355aa").map((f) => ({ ...f, outline: false as const }));
    // The panel on the box's west face (x = 10.4), 0.5 mm out toward the camera, in the middle of that face.
    const panel: Face3d = { points: [{ x: 10.3995, y: 2.2, z: 0.3 }, { x: 10.3995, y: 1.8, z: 0.3 }, { x: 10.3995, y: 1.8, z: 0.7 }, { x: 10.3995, y: 2.2, z: 0.7 }], holes: [], color: "#cc2222", owner: "p", outline: false };
    for (const zoom of [1, maxZoom(tokyo, null)]) {
      const view = persp(180, 30, null, zoom); // from the west, looking east at the face
      const img = raster3d(triangles3d([...body, panel], "#000000"), view3dUniform(tokyo, view), SIZE, "#ffffff");
      expect(pixel(img, camera3d(tokyo, view).project({ x: 10.3995, y: 2, z: 0.5 })), `zoom ${zoom}`).toBe("#cc2222");
    }
  });

  it("edges stay over their fills far away (camera3d.24)", () => {
    const tokyo: Bounds3 = { min: { x: 0, y: 0 }, max: { x: 11.4, y: 4 }, top: 5.2, bottom: -0.75, pull: 0.88 };
    const view = persp(180, 30);
    const cam = camera3d(tokyo, view);
    const img = raster3d(triangles3d(box("b", 10.4, 1.5, 11.2, 2.5, 1, "#3355aa"), "#111111"), view3dUniform(tokyo, view), SIZE, "#ffffff");
    // The top's west edge, seen in front: its pixels are the edge's colour or a mix with it, never the fill's alone.
    let edge = 0;
    for (const y of [1.7, 1.9, 2.1, 2.3]) if (pixel(img, cam.project({ x: 10.4, y, z: 1 })) !== "#3355aa") edge++;
    expect(edge).toBe(4);
  });
});
