import { localFacer } from "./local-faces";
import { defaultParts, partSolids } from "./parts/solids";
import type { Style3d } from "./style";
import type { Face3d, PieceItem, Point3 } from "./types";

// A tripod lamp in 3D (lights.12): its drum from its parts, and three legs of its own faces splayed from near its rim
// at the floor to under the drum, as the fan's blades are (fan-faces.ts), since an upright prism can't lean. The parts'
// foot ring and upright legs stay for a section's cut and the parts rules.
//
//      ▄▄▄▄▄     the drum
//      ╱ │ ╲     three legs, 120° apart, each a thin four-sided prism
//     ╱  │  ╲
//    ╱   │   ╲

/** A tripod lamp's faces, or null for any other kind. */
export function tripodFaces(owner: string, item: PieceItem, style: Style3d): Face3d[] | null {
  if (item.objectKind !== "tripodLamp") return null;
  const parts = defaultParts(item);
  const drum = parts.find((p) => p.slot === "linen");
  const kept = partSolids(owner, item, style, drum ? [drum] : []).flatMap((p) => p.faces);
  const h = item.top - item.bottom;
  const under = drum && drum.shape === "cylinder" ? drum.at.z0 : 0.75 * h;
  const { face } = localFacer(owner, item);
  const shades = item.selected ? style.selected : style.slots.wood;
  const r = Math.min(item.w, item.d) / 2;
  const leg = Math.min(0.03, 0.1 * r);
  const [foot, head] = [r - leg, 0.2 * r]; // the leg's centre: near the rim at the floor, near the middle under the drum
  const legs = [0, 1, 2].flatMap((k): Face3d[] => {
    const a = (2 * Math.PI * k) / 3 - Math.PI / 2;
    const [ux, uy, vx, vy] = [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a)];
    /** A corner of the leg's square section at radius `along`, height z, offset (s, t) across and along the radius. */
    const at = (along: number, z: number, s: number, t: number): Point3 => ({ x: ux * (along + t) + vx * s, y: uy * (along + t) + vy * s, z });
    const half = leg / 2;
    const corners: [number, number][] = [[-half, -half], [half, -half], [half, half], [-half, half]];
    return corners.map(([s, t], i): Face3d => {
      const [s2, t2] = corners[(i + 1) % 4] ?? [s, t];
      const mid = { x: ux * (t + t2) / 2 + vx * (s + s2) / 2, y: uy * (t + t2) / 2 + vy * (s + s2) / 2, z: 0 };
      return face([at(foot, 0, s, t), at(foot, 0, s2, t2), at(head, under, s2, t2), at(head, under, s, t)], shades, mid);
    });
  });
  return [...kept, ...legs];
}
