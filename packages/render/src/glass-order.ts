import { LAYOUT3D } from "./layout";
import { VIEW3D_UNIFORM, type View3dField } from "./view3d";

// Glass draws far to near (shadows.06): its triangles ordered by their centroid's depth through the view, farthest
// first, so each pane blends over what lies behind it. One order for both renderers. Pure.

const STRIDE = LAYOUT3D.face3d.strideFloats;

/** `glass` (LAYOUT3D.face3d triangles) reordered far to near through `view` (packView3d); a new array. */
export function sortGlass(glass: Float32Array, view: Float32Array): Float32Array {
  const field = (name: View3dField["name"]): Float32Array => {
    const f = VIEW3D_UNIFORM.find((u) => u.name === name);
    if (!f) throw new Error(`no ${name} in the 3D uniform`);
    return view.subarray(f.offset / 4, f.offset / 4 + f.floats);
  };
  const [row2, row3, range] = [field("row2"), field("row3"), field("depth")];
  const tri = 3 * STRIDE;
  const count = Math.floor(glass.length / tri);
  const depth = new Float64Array(count);
  for (let t = 0; t < count; t++) {
    let [x, y, z] = [0, 0, 0];
    for (let k = 0; k < 3; k++) {
      x += glass[t * tri + k * STRIDE] ?? 0;
      y += glass[t * tri + k * STRIDE + 1] ?? 0;
      z += glass[t * tri + k * STRIDE + 2] ?? 0;
    }
    const at = (r: Float32Array): number => ((r[0] ?? 0) * x + (r[1] ?? 0) * y + (r[2] ?? 0) * z) / 3 + (r[3] ?? 0);
    depth[t] = (at(row2) - (range[0] ?? 0)) / (range[1] ?? 1) / at(row3); // clip z over w, as FACE3D_VS: larger is farther
  }
  const order = Array.from({ length: count }, (_, i) => i).sort((a, b) => (depth[b] ?? 0) - (depth[a] ?? 0) || a - b);
  const out = new Float32Array(count * tri);
  order.forEach((from, to) => out.set(glass.subarray(from * tri, (from + 1) * tri), to * tri));
  return out;
}
