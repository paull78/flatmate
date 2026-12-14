import { colorChannels } from "@fm/editor";
import { LAYOUT3D } from "./layout";
import { DEFAULT_SUN, SHADOW, type SunVector } from "./light";
import { sortGlass } from "./glass-order";
import { inShadow, shadowMap, sunFrame } from "./shadow-map";
import { FACE3D_POLYGON_OFFSET } from "./shaders3d";
import { VIEW3D_UNIFORM, type View3dField } from "./view3d";

// The 3D view in software (real3d.02): the triangles and edge lines WebGL draws (triangles3d), through the same packed
// uniform (packView3d), into a z-buffer at twice the size, then averaged 2×2. In perspective it divides by w and clips
// at the near plane first, as WebGL does (camera3d.19); orthographic takes the path it always took. It is what Claude's `look` shows, so it
// mirrors the GLSL vertex shader and the WebGL renderer's state: back faces culled (counter-clockwise on screen is
// front, as gl.frontFace(CCW)), depth test LEQUAL, fills pushed back by polygonOffset(1, 1) so their edges draw on top,
// lines about one output pixel wide. Pure: no DOM, no Node built-ins.

const STRIDE = LAYOUT3D.face3d.strideFloats;
const SS = 2; // samples per output pixel along each axis
/** The polygon offset in window depth (0 to 1): a unit is one step of a 24-bit depth buffer, as WebGL's is. */
const OFFSET_UNITS = FACE3D_POLYGON_OFFSET.units / (1 << 24);
const OFFSET_FACTOR = FACE3D_POLYGON_OFFSET.factor;

export type Raster3d = { width: number; height: number; pixels: Uint8Array };

/** A vertex on screen: `iw` is 1/w and `wx`, `wy`, `wz` its world point times `iw`, for perspective-correct interpolation. */
type Vertex = { x: number; y: number; z: number; r: number; g: number; b: number; alpha: number; sunlit: number; iw: number; wx: number; wy: number; wz: number };
/** A vertex in clip space, before the divide by w, with its world point. */
type Clip = { x: number; y: number; z: number; w: number; r: number; g: number; b: number; alpha: number; sunlit: number; wx: number; wy: number; wz: number };

/** Inside the near plane: clip z ≥ −w, as WebGL clips (camera3d.19). */
const nearSide = (c: Clip): number => c.z + c.w;
const between = (a: Clip, b: Clip): Clip => {
  const t = nearSide(a) / (nearSide(a) - nearSide(b));
  const at = (u: number, v: number): number => u + (v - u) * t;
  return { x: at(a.x, b.x), y: at(a.y, b.y), z: at(a.z, b.z), w: at(a.w, b.w), r: a.r, g: a.g, b: a.b, alpha: a.alpha, sunlit: a.sunlit, wx: at(a.wx, b.wx), wy: at(a.wy, b.wy), wz: at(a.wz, b.wz) };
};

/** A polygon cut by the near plane (Sutherland–Hodgman, one plane), its order kept; empty when wholly behind it. */
function clipNear(points: readonly Clip[]): Clip[] {
  if (points.every((p) => nearSide(p) >= 0)) return [...points];
  const out: Clip[] = [];
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length] ?? a;
    const [ina, inb] = [nearSide(a) >= 0, nearSide(b) >= 0];
    if (ina) out.push(a);
    if (ina !== inb) out.push(between(a, b));
  });
  return out.map((p) => ({ ...p, r: points[0]?.r ?? p.r, g: points[0]?.g ?? p.g, b: points[0]?.b ?? p.b, alpha: points[0]?.alpha ?? p.alpha, sunlit: points[0]?.sunlit ?? p.sunlit })); // a face's one colour
}

/** A segment cut by the near plane; empty when wholly behind it. */
function clipNearLine([a, b]: readonly Clip[]): Clip[] {
  if (!a || !b) return [];
  const [ina, inb] = [nearSide(a) >= 0, nearSide(b) >= 0];
  if (ina && inb) return [a, b];
  if (!ina && !inb) return [];
  return ina ? [a, { ...between(a, b), r: b.r, g: b.g, b: b.b }] : [{ ...between(a, b), r: a.r, g: a.g, b: a.b }, b];
}

/**
 * The picture of `fill` and `edges` (LAYOUT3D.face3d vertices) through `view` (packView3d) as `size` × `size` RGBA
 * pixels, rows from the top, on `background`. A sunlit sample (shadows.03) that `casters` (the fills by default: the
 * ground is none) hide from the sun draws its colour × SHADOW.
 */
export function raster3d(geometry: { fill: Float32Array; glass?: Float32Array; edges: Float32Array }, view: Float32Array, size: number, background: string, casters: Float32Array = geometry.fill, sun: SunVector = DEFAULT_SUN): Raster3d {
  const n = size * SS;
  const field = (name: View3dField["name"]): Float32Array => {
    const f = VIEW3D_UNIFORM.find((u) => u.name === name);
    if (!f) throw new Error(`no ${name} in the 3D uniform`);
    return view.subarray(f.offset / 4, f.offset / 4 + f.floats);
  };
  const [row0, row1, row2, row3, depth] = [field("row0"), field("row1"), field("row2"), field("row3"), field("depth")];
  const dot = (row: Float32Array, a: Float32Array, i: number): number => (row[0] ?? 0) * (a[i] ?? 0) + (row[1] ?? 0) * (a[i + 1] ?? 0) + (row[2] ?? 0) * (a[i + 2] ?? 0) + (row[3] ?? 0);
  // Orthographic leaves w at 1 for every point: the path it always took, no clipping (camera3d step 02).
  const perspective = !(row3[0] === 0 && row3[1] === 0 && row3[2] === 0 && row3[3] === 1);
  // As FACE3D_VS: clip x, y from rows 0 and 1, clip z = (row 2 − centre) / half range, w from row 3.
  const clip = (a: Float32Array, i: number): Clip => ({
    x: dot(row0, a, i), y: dot(row1, a, i), z: (dot(row2, a, i) - (depth[0] ?? 0)) / (depth[1] ?? 1), w: perspective ? dot(row3, a, i) : 1,
    r: a[i + 3] ?? 0, g: a[i + 4] ?? 0, b: a[i + 5] ?? 0, alpha: a[i + 6] ?? 1, sunlit: a[i + 7] ?? 0, wx: a[i] ?? 0, wy: a[i + 1] ?? 0, wz: a[i + 2] ?? 0,
  });
  // Then the divide and the viewport, y down.
  const vertex = (c: Clip): Vertex => ({ x: ((c.x / c.w + 1) / 2) * n, y: ((1 - c.y / c.w) / 2) * n, z: 0.5 * (c.z / c.w) + 0.5, r: c.r, g: c.g, b: c.b, alpha: c.alpha, sunlit: c.sunlit, iw: 1 / c.w, wx: c.wx / c.w, wy: c.wy / c.w, wz: c.wz / c.w });
  // The sun's map, once per picture (shadows.02).
  const frame = sunFrame(casters, undefined, sun);
  const map = frame ? shadowMap(casters, frame) : null;
  const shade = (q: { x: number; y: number; z: number }): number => (frame && map && inShadow(map, frame, q) ? SHADOW : 1);

  const zbuf = new Float32Array(n * n).fill(1);
  const [br, bg, bb] = colorChannels(background);
  const color = new Float32Array(n * n * 3);
  for (let i = 0; i < n * n; i++) color.set([br, bg, bb], i * 3);
  const plot = (x: number, y: number, z: number, v: Vertex, world?: () => { x: number; y: number; z: number }): void => {
    if (x < 0 || y < 0 || x >= n || y >= n) return;
    const k = y * n + x;
    if (z > (zbuf[k] ?? 1)) return; // LEQUAL
    zbuf[k] = z;
    const s = world ? shade(world()) : 1; // only a sunlit sample asks
    color[k * 3] = v.r * s;
    color[k * 3 + 1] = v.g * s;
    color[k * 3 + 2] = v.b * s;
  };
  // Glass (shadows.06): depth tested, never written, blended over what is there.
  const blend = (x: number, y: number, z: number, v: Vertex): void => {
    if (x < 0 || y < 0 || x >= n || y >= n) return;
    const k = y * n + x;
    if (z > (zbuf[k] ?? 1)) return;
    for (const [c, value] of [v.r, v.g, v.b].entries()) color[k * 3 + c] = v.alpha * value + (1 - v.alpha) * (color[k * 3 + c] ?? 0);
  };

  const fills = (data: Float32Array, put: typeof plot): void => {
    for (let t = 0; t + 3 * STRIDE <= data.length; t += 3 * STRIDE) {
      const corners = [clip(data, t), clip(data, t + STRIDE), clip(data, t + 2 * STRIDE)];
      const kept = perspective ? clipNear(corners) : corners; // a fan, in the triangle's own order
      const [first] = kept;
      if (!first) continue;
      for (let k = 1; k + 1 < kept.length; k++) {
        const [b, c] = [kept[k], kept[k + 1]];
        if (b && c) triangle(vertex(first), vertex(b), vertex(c), n, put);
      }
    }
  };
  fills(geometry.fill, plot);
  for (let t = 0; t + 2 * STRIDE <= geometry.edges.length; t += 2 * STRIDE) {
    const ends = [clip(geometry.edges, t), clip(geometry.edges, t + STRIDE)];
    const kept = perspective ? clipNearLine(ends) : ends;
    const [a, b] = kept;
    if (a && b) line(vertex(a), vertex(b), plot);
  }
  if (geometry.glass && geometry.glass.length > 0) fills(sortGlass(geometry.glass, view), blend); // last, far to near

  const pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      for (let c = 0; c < 3; c++) {
        let sum = 0;
        for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) sum += color[((y * SS + sy) * n + x * SS + sx) * 3 + c] ?? 0;
        pixels[(y * size + x) * 4 + c] = Math.round((sum / (SS * SS)) * 255);
      }
      pixels[(y * size + x) * 4 + 3] = 255;
    }
  }
  return { width: size, height: size, pixels };
}

/**
 * One filled triangle if it faces the camera, sample centres inside it with a top-left rule; depth pushed back by the
 * offset. Counter-clockwise in clip space (y up) is clockwise in this y-down raster: a positive area here is a back face.
 */
function triangle(a: Vertex, b: Vertex, c: Vertex, n: number, plot: (x: number, y: number, z: number, v: Vertex, world?: () => { x: number; y: number; z: number }) => void): void {
  const area = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y);
  if (area >= 0) return; // a back face, or edge on
  const [p, q, r] = [a, c, b];
  const s = -area;
  // Depth as a plane z = z0 + zx·x + zy·y; polygonOffset's slope term is its largest step per sample.
  const zx = ((q.z - p.z) * (r.y - p.y) - (r.z - p.z) * (q.y - p.y)) / s;
  const zy = ((r.z - p.z) * (q.x - p.x) - (q.z - p.z) * (r.x - p.x)) / s;
  const offset = OFFSET_FACTOR * Math.max(Math.abs(zx), Math.abs(zy)) + OFFSET_UNITS;
  // In a y-down raster, positive area is clockwise on screen: an edge is "top" or "left" by the direction it runs.
  const topLeft = (u: Vertex, v: Vertex): boolean => (u.y === v.y && v.x < u.x) || v.y > u.y;
  const edges: [Vertex, Vertex][] = [[p, q], [q, r], [r, p]];
  const owns = edges.map(([u, v]) => topLeft(u, v));
  const x0 = Math.max(0, Math.floor(Math.min(p.x, q.x, r.x)));
  const x1 = Math.min(n - 1, Math.ceil(Math.max(p.x, q.x, r.x)));
  const y0 = Math.max(0, Math.floor(Math.min(p.y, q.y, r.y)));
  const y1 = Math.min(n - 1, Math.ceil(Math.max(p.y, q.y, r.y)));
  for (let y = y0; y <= y1; y++) {
    const cy = y + 0.5;
    for (let x = x0; x <= x1; x++) {
      const cx = x + 0.5;
      let inside = true;
      edges.forEach(([u, v], i) => {
        const w = edgeSide(u, v, cx, cy);
        if (!(w > 0 || (w === 0 && owns[i]))) inside = false;
      });
      if (!inside) continue;
      // The world point under the sample, perspective-correct: each corner's weight is the area opposite it.
      const world = p.sunlit > 0 ? () => {
        const [l0, l1, l2] = [edgeSide(q, r, cx, cy), edgeSide(r, p, cx, cy), edgeSide(p, q, cx, cy)];
        const iw = l0 * p.iw + l1 * q.iw + l2 * r.iw;
        return { x: (l0 * p.wx + l1 * q.wx + l2 * r.wx) / iw, y: (l0 * p.wy + l1 * q.wy + l2 * r.wy) / iw, z: (l0 * p.wz + l1 * q.wz + l2 * r.wz) / iw };
      } : undefined;
      plot(x, y, p.z + zx * (cx - p.x) + zy * (cy - p.y) + offset, p, world);
    }
  }
}

/**
 * Which side of the edge u → v the sample (cx, cy) lies on, as twice the signed area. Worked out from the edge's ends in
 * one fixed order and negated for the other, so two triangles sharing an edge get exact opposites and a sample on it
 * goes to exactly one of them by the top-left rule: computed both ways, rounding could leave it to neither, a crack
 * along the seam (sweep AC-06, camera3d.37).
 */
function edgeSide(u: Vertex, v: Vertex, cx: number, cy: number): number {
  const swap = u.x > v.x || (u.x === v.x && u.y > v.y);
  const [s, t] = swap ? [v, u] : [u, v];
  const w = (t.x - s.x) * (cy - s.y) - (t.y - s.y) * (cx - s.x);
  return swap ? -w : w;
}

/** One line about one output pixel wide (SS samples across), depth interpolated along it. */
function line(a: Vertex, b: Vertex, plot: (x: number, y: number, z: number, v: Vertex, world?: () => { x: number; y: number; z: number }) => void): void {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))));
  const across = Math.abs(dx) >= Math.abs(dy) ? { x: 0, y: 1 } : { x: 1, y: 0 };
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = a.x + dx * t;
    const y = a.y + dy * t;
    const z = a.z + (b.z - a.z) * t;
    // A face's own line on a sunlit face asks the sun's map at its world point, perspective-correct (shadows.29).
    const iw = a.iw + (b.iw - a.iw) * t;
    const world = a.sunlit > 0 ? () => ({ x: (a.wx + (b.wx - a.wx) * t) / iw, y: (a.wy + (b.wy - a.wy) * t) / iw, z: (a.wz + (b.wz - a.wz) * t) / iw }) : undefined;
    for (let k = 0; k < SS; k++) {
      const o = k - (SS - 1) / 2;
      plot(Math.floor(x + across.x * o), Math.floor(y + across.y * o), z, a, world);
    }
  }
}
