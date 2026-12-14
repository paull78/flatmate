import earcut from "earcut";
import { colorChannels, newell, type Face3d, type Point3 } from "@fm/editor";
import { LAYOUT3D } from "./layout";
import { DEFAULT_SUN, GLASS_OPACITY, type SunVector } from "./light";

// The 3D view's vertex data (heights.34; in the render format since webgpu.09): the faces cut into triangles for the
// depth buffer, so their order doesn't matter. Each triangle is wound as its face is, from outside (real3d.12): earcut
// drops a ring's orientation, so it is put back from the face's own normal, and back-face culling can work. Each face's
// outline becomes line pairs for the edges, in the edge colour, after its own lines (a floor's joints) in theirs, unless
// the face says `outline: false` (a floor pattern's shape, shown.12): a shader can't switch a uniform between two draws
// of one WebGPU pass (webgpu.08), so the colour travels in the vertices. So do the light's flags (shadows.03, .05): an
// opaque face toward the sun is `sunlit`, its own lines with it (a joint in a shadow darkens as its floor, shadows.29),
// never its outline; glass goes to a buffer of its own at GLASS_OPACITY, drawn last.

/** Floats per vertex: world x, y, z (metres), r, g, b, alpha, sunlit (LAYOUT3D.face3d). */
export const VERTEX_FLOATS = LAYOUT3D.face3d.strideFloats;

const snap = (v: number): number => Math.round(v * 1e6) / 1e6; // earcut needs hole edges that touch the ring to match exactly

/** The two in-plane axes of a flat face with normal `n`: the axis it leans on least is dropped. */
function flatten(n: Point3): (p: Point3) => [number, number] {
  const [ax, ay, az] = [Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)];
  if (az >= ax && az >= ay) return (p) => [snap(p.x), snap(p.y)];
  if (ay >= ax) return (p) => [snap(p.x), snap(p.z)];
  return (p) => [snap(p.y), snap(p.z)];
}

/**
 * The opaque faces as triangles wound as each face is (`fill`), the glass faces the same way (`glass`), and as segments
 * each face's lines in their colours then its outline in `edgeColor` (`edges`), `VERTEX_FLOATS` per vertex.
 */
export function triangles3d(faces: readonly Face3d[], edgeColor: string, sun: SunVector = DEFAULT_SUN): { fill: Float32Array; glass: Float32Array; edges: Float32Array } {
  const [er, eg, eb] = colorChannels(edgeColor);
  const fill: number[] = [];
  const glass: number[] = [];
  const edges: number[] = [];
  for (const face of faces) {
    if (face.points.length < 3) continue;
    const [r, g, b] = colorChannels(face.color);
    const rings = [face.points, ...face.holes.filter((h) => h.length >= 3)];
    const verts = rings.flat();
    const n = newell(face.points);
    const flat = flatten(n);
    const isGlass = face.glass === true;
    const alpha = isGlass ? GLASS_OPACITY : 1;
    const sunlit = !isGlass && n.x * sun.x + n.y * sun.y + n.z * sun.z > 0 ? 1 : 0;
    const out = isGlass ? glass : fill;
    const holeIndices: number[] = [];
    let start = face.points.length;
    for (const h of rings.slice(1)) {
      holeIndices.push(start);
      start += h.length;
    }
    const index = earcut(verts.flatMap(flat), holeIndices);
    for (let t = 0; t + 2 < index.length; t += 3) {
      const tri = [verts[index[t] ?? 0], verts[index[t + 1] ?? 0], verts[index[t + 2] ?? 0]];
      const [a, bq, c] = tri;
      if (!a || !bq || !c) continue;
      const tn = newell([a, bq, c]);
      for (const p of tn.x * n.x + tn.y * n.y + tn.z * n.z < 0 ? [a, c, bq] : [a, bq, c]) out.push(p.x, p.y, p.z, r, g, b, alpha, sunlit);
    }
    for (const l of face.lines ?? []) { // a floor's joints, before the outlines so an outline wins where they meet (finishes.12)
      const [lr, lg, lb] = colorChannels(l.color);
      // A line in the edge colour is what is left of the face's outline after the seam pass (wall-seams.ts): an outline,
      // never shaded (AC-02). A joint or a Grid line takes the face's light.
      const lit = l.color === edgeColor ? 0 : sunlit;
      edges.push(l.a.x, l.a.y, l.a.z, lr, lg, lb, 1, lit, l.b.x, l.b.y, l.b.z, lr, lg, lb, 1, lit);
    }
    if (face.outline === false) continue; // a floor pattern's shape: no outline, as on the plan (shown.12)
    for (const ring of rings) {
      ring.forEach((p, i) => {
        const q = ring[(i + 1) % ring.length] ?? p;
        edges.push(p.x, p.y, p.z, er, eg, eb, 1, 0, q.x, q.y, q.z, er, eg, eb, 1, 0);
      });
    }
  }
  return { fill: new Float32Array(fill), glass: new Float32Array(glass), edges: new Float32Array(edges) };
}
