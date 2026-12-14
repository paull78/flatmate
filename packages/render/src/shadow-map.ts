import { LAYOUT3D } from "./layout";
import { DEFAULT_SUN, SHADOW_MAP_SIZE, SHADOW_OFFSET, type SunVector } from "./light";

// The sun's shadow map (shadows.02): the casters' triangles seen from the sun, orthographic, fitted to their bounds,
// keeping at each texel the depth nearest the sun. Both renderers make it the same way, through the same three rows: the
// WebGL renderer into a depth texture with the same polygon offset, raster3d here in software. Pure: no DOM, no Node.

const STRIDE = LAYOUT3D.face3d.strideFloats;
/** One step of a 24-bit depth buffer, as WebGL's is. */
const DEPTH_UNIT = 1 / (1 << 24);

/**
 * The sun's frame: `rows` map a world point (x, y, z, 1) to the map's x and y (0 to 1 across it) and depth (0 nearest
 * the sun, 1 farthest), each as one dot product, as a shader reads them.
 */
export type SunFrame = { readonly rows: readonly [readonly number[], readonly number[], readonly number[]] };

const dot3 = (a: { x: number; y: number; z: number }, x: number, y: number, z: number): number => a.x * x + a.y * y + a.z * z;

/** The sun's frame round `casters` (LAYOUT3D.face3d triangles), a texel's margin all round; null when there are none. */
export function sunFrame(casters: Float32Array, size = SHADOW_MAP_SIZE, sun: SunVector = DEFAULT_SUN): SunFrame | null {
  if (casters.length < 3 * STRIDE) return null;
  // Two axes across the sun's rays, and the depth along them, away from the sun.
  const h = Math.hypot(sun.x, sun.y);
  const u = h > 1e-12 ? { x: -sun.y / h, y: sun.x / h, z: 0 } : { x: 1, y: 0, z: 0 };
  const v = { x: sun.y * u.z - sun.z * u.y, y: sun.z * u.x - sun.x * u.z, z: sun.x * u.y - sun.y * u.x };
  const d = { x: -sun.x, y: -sun.y, z: -sun.z };
  let [u0, v0, d0, u1, v1, d1] = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let i = 0; i < casters.length; i += STRIDE) {
    const [x, y, z] = [casters[i] ?? 0, casters[i + 1] ?? 0, casters[i + 2] ?? 0];
    const [cu, cv, cd] = [dot3(u, x, y, z), dot3(v, x, y, z), dot3(d, x, y, z)];
    [u0, v0, d0] = [Math.min(u0, cu), Math.min(v0, cv), Math.min(d0, cd)];
    [u1, v1, d1] = [Math.max(u1, cu), Math.max(v1, cv), Math.max(d1, cd)];
  }
  const span = Math.max(u1 - u0, v1 - v0, 1e-6) * (1 + 2 / size); // square texels, a texel's margin
  const [uc, vc] = [(u0 + u1) / 2 - span / 2, (v0 + v1) / 2 - span / 2];
  const depth = Math.max(d1 - d0, 1e-6) * 1.01; // so the farthest point stays under 1
  const row = (a: { x: number; y: number; z: number }, origin: number, scale: number): number[] => [a.x / scale, a.y / scale, a.z / scale, -origin / scale];
  return { rows: [row(u, uc, span), row(v, vc, span), row(d, d0 - 0.005 * depth, depth)] };
}

/** `rows`' dot product with (x, y, z, 1). */
const apply = (r: readonly number[], x: number, y: number, z: number): number => (r[0] ?? 0) * x + (r[1] ?? 0) * y + (r[2] ?? 0) * z + (r[3] ?? 0);

/**
 * The map: at each texel (row-major, y up) the depth of the nearest caster at its centre, plus the polygon offset
 * WebGL's pass applies (`SHADOW_OFFSET`: its factor times the triangle's largest depth step per texel, plus its units);
 * 1 where nothing casts. Every triangle casts from both sides.
 */
export function shadowMap(casters: Float32Array, frame: SunFrame, size = SHADOW_MAP_SIZE): Float32Array {
  const map = new Float32Array(size * size).fill(1);
  const [rx, ry, rz] = frame.rows;
  const corner = (i: number): [number, number, number] => {
    const [x, y, z] = [casters[i] ?? 0, casters[i + 1] ?? 0, casters[i + 2] ?? 0];
    return [apply(rx, x, y, z) * size, apply(ry, x, y, z) * size, apply(rz, x, y, z)];
  };
  for (let t = 0; t + 3 * STRIDE <= casters.length; t += 3 * STRIDE) {
    const [a, b, c] = [corner(t), corner(t + STRIDE), corner(t + 2 * STRIDE)];
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
    if (Math.abs(area) < 1e-12) continue; // edge-on to the sun: casts nothing a neighbour doesn't
    const zx = ((b[2] - a[2]) * (c[1] - a[1]) - (c[2] - a[2]) * (b[1] - a[1])) / area;
    const zy = ((c[2] - a[2]) * (b[0] - a[0]) - (b[2] - a[2]) * (c[0] - a[0])) / area;
    const offset = SHADOW_OFFSET.factor * Math.max(Math.abs(zx), Math.abs(zy)) + SHADOW_OFFSET.units * DEPTH_UNIT;
    const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])));
    const x1 = Math.min(size - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
    const y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])));
    const y1 = Math.min(size - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
    const sign = area > 0 ? 1 : -1;
    for (let y = y0; y <= y1; y++) {
      const cy = y + 0.5;
      for (let x = x0; x <= x1; x++) {
        const cx = x + 0.5;
        // Inside with its edges, either winding: both sides cast.
        const w0 = sign * ((b[0] - a[0]) * (cy - a[1]) - (b[1] - a[1]) * (cx - a[0]));
        const w1 = sign * ((c[0] - b[0]) * (cy - b[1]) - (c[1] - b[1]) * (cx - b[0]));
        const w2 = sign * ((a[0] - c[0]) * (cy - c[1]) - (a[1] - c[1]) * (cx - c[0]));
        if (w0 < 0 || w1 < 0 || w2 < 0) continue;
        const z = a[2] + zx * (cx - a[0]) + zy * (cy - a[1]) + offset;
        const k = y * size + x;
        if (z < (map[k] ?? 1)) map[k] = z;
      }
    }
  }
  return map;
}

/** Whether world point `q` lies behind the map's depth at its texel: something between it and the sun. A texel no caster covers shades nothing, so the ground far below the casters stays lit. */
export function inShadow(map: Float32Array, frame: SunFrame, q: { x: number; y: number; z: number }, size = SHADOW_MAP_SIZE): boolean {
  const [rx, ry, rz] = frame.rows;
  const x = Math.floor(apply(rx, q.x, q.y, q.z) * size);
  const y = Math.floor(apply(ry, q.x, q.y, q.z) * size);
  if (x < 0 || y < 0 || x >= size || y >= size) return false;
  const nearest = map[y * size + x] ?? 1;
  return nearest < 1 && apply(rz, q.x, q.y, q.z) > nearest; // where nothing casts, nothing shades, however far below
}
