import { camera3d, frameSphere, type Angles3d, type Bounds3, type Camera3dView } from "@fm/editor";

// The 3D view's uniform (webgpu.12, the 3D twin of camera.ts): the camera's four matrix rows and the view's depth range,
// one layout read by the WGSL struct `View3d`, the GLSL uniforms and every 3D renderer. Row 3 is w: (0, 0, 0, 1) in
// orthographic, the depth in perspective (camera3d.02). Orthographic's depth range is the drawing's box corners through
// the third row (with a pull, the frame's sphere), a metre of margin each side, as a centre and a half range;
// perspective's runs from the camera's near plane to the sphere's far side plus a metre, stored so that clip z over w
// is −1 at the near plane and 1 at the far (camera3d.25).

export type View3dField = { name: "row0" | "row1" | "row2" | "row3" | "depth"; offset: number; floats: 2 | 4 };

/** Byte offsets: `struct View3d { row0: vec4f, row1: vec4f, row2: vec4f, row3: vec4f, depth: vec2f }`, 72 bytes rounded to 80. */
export const VIEW3D_UNIFORM: readonly View3dField[] = [
  { name: "row0", offset: 0, floats: 4 },
  { name: "row1", offset: 16, floats: 4 },
  { name: "row2", offset: 32, floats: 4 },
  { name: "row3", offset: 48, floats: 4 },
  { name: "depth", offset: 64, floats: 2 },
];
export const VIEW3D_BYTES = 80;

/** The GLSL uniform each field is, in the WebGL 3D shader. */
export const VIEW3D_GLSL: Readonly<Record<View3dField["name"], string>> = { row0: "u_row0", row1: "u_row1", row2: "u_row2", row3: "u_row3", depth: "u_depth" };

/**
 * The uniform buffer for the camera's 4 × 4 `matrix` (camera3d; a 3 × 4 one reads as orthographic) and the drawing's
 * `bounds`. Orthographic: with a `pull`, the depth range is the frame's sphere instead (surroundings.14): whatever lies
 * within the frame's radius `1 / k` (k, the matrix's row scale) of the box's centre has a depth within the centre's ±
 * that radius, a metre of margin each side. Perspective: `range` gives the near and far depths.
 */
export function packView3d(matrix: readonly number[], bounds: Bounds3, range?: { near: number; far: number }): Float32Array {
  const m = (i: number): number => matrix[i] ?? 0;
  const row3 = [m(12), m(13), m(14), matrix[15] ?? 1];
  const depths: number[] = [];
  for (const x of [bounds.min.x, bounds.max.x]) for (const y of [bounds.min.y, bounds.max.y]) for (const z of [bounds.bottom ?? 0, bounds.top]) depths.push(m(8) * x + m(9) * y + m(10) * z + m(11));
  const [lo, hi] = [Math.min(...depths), Math.max(...depths)];
  const radius = 1 / Math.max(Math.hypot(m(0), m(1), m(2)), 1e-9);
  const [near, far] = bounds.pull === undefined ? [lo - 1, hi + 1] : [(lo + hi) / 2 - radius - 1, (lo + hi) / 2 + radius + 1]; // a box's depths are even about its centre's
  // In perspective clip z is (depth − c) / h and w the depth: at the near plane z / w is −1, at the far +1.
  const depth = range === undefined ? [(near + far) / 2, (far - near) / 2] : [(2 * range.near * range.far) / (range.far + range.near), (range.far - range.near) / (range.far + range.near)];
  const values: Record<View3dField["name"], readonly number[]> = {
    row0: [m(0), m(1), m(2), m(3)],
    row1: [m(4), m(5), m(6), m(7)],
    row2: [m(8), m(9), m(10), m(11)],
    row3,
    depth,
  };
  const out = new Float32Array(VIEW3D_BYTES / 4);
  for (const f of VIEW3D_UNIFORM) out.set(values[f.name], f.offset / 4);
  return out;
}

/**
 * The uniform for the camera at `view` framing `bounds`: the one way the panel and look build their camera (real3d.23).
 * Angles alone are the orthographic camera at the default pivot and zoom.
 */
export function view3dUniform(bounds: Bounds3, view: Angles3d | Camera3dView, fov?: number): Float32Array {
  const cam = camera3d(bounds, view, fov);
  if (cam.near === null) return packView3d(cam.matrix, bounds);
  const { centre, radius } = frameSphere(bounds);
  return packView3d(cam.matrix, bounds, { near: cam.near, far: cam.project(centre).z + radius + 1 });
}

/**
 * The uniform for a `width` × `height` canvas the picture fills (camera3d.49): clip x and y (rows 0 and 1) scaled by
 * the shorter side over each side, so the camera's square units hold about the centre, at the shorter side's scale,
 * and a wide or tall canvas shows more beside them. A copy: `packed` is left as it was.
 */
export function fitView3d(packed: Float32Array, width: number, height: number): Float32Array {
  const side = Math.min(width, height);
  const out = packed.slice();
  const scale = (name: View3dField["name"], k: number): void => {
    const f = VIEW3D_UNIFORM.find((u) => u.name === name);
    if (!f) return;
    for (let i = 0; i < f.floats; i++) out[f.offset / 4 + i] = (out[f.offset / 4 + i] ?? 0) * k;
  };
  if (width !== side) scale("row0", side / width);
  if (height !== side) scale("row1", side / height);
  return out;
}
