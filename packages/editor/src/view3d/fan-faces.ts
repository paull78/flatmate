import { FAN_BLADES } from "../view/symbols/lights";
import { localFacer } from "./local-faces";
import { defaultParts, partSolids } from "./parts/solids";
import type { Style3d } from "./style";
import type { Face3d, PieceItem, Point3 } from "./types";

// A ceiling fan in 3D (lights.12): its parts but the blades' sweep (the bowl, the hub, the downrod and its stem), and
// five blades of its own faces, as the clock's and the plants' (hangings.20, .22), since an upright prism can't turn a
// blade round a hub. The wood disc stays in the parts for a section's cut and the parts rules.
//
//   top view          a blade, end on
//    \  |  /            ╲  pitched 12° about its long axis,
//   --( ● )--            ╲ at the disc's middle height
//    /  |  \

/** Degrees a blade turns about its long axis. */
const PITCH = 12;

/** A ceiling fan's faces, or null for any other kind. */
export function fanFaces(owner: string, item: PieceItem, style: Style3d): Face3d[] | null {
  if (item.objectKind !== "ceilingFan") return null;
  const parts = defaultParts(item);
  const disc = parts.findIndex((p) => p.shape === "outline" && p.slot === "wood");
  const kept = partSolids(owner, item, style, parts.filter((_, i) => i !== disc)).flatMap((p) => p.faces);
  const sweep = parts[disc];
  if (sweep === undefined || sweep.shape !== "outline") return kept;
  const { face } = localFacer(owner, item);
  const shades = item.selected ? style.selected : style.slots.wood;
  const r = Math.min(item.w, item.d) / 2;
  const z = (sweep.z0 + sweep.z1) / 2;
  const [inner, outer] = [0.1 * r, 0.92 * r];
  const [root, tip] = [0.06 * r, 0.1 * r]; // half widths
  const lift = Math.sin((PITCH * Math.PI) / 180);
  const blades = Array.from({ length: FAN_BLADES }, (_, k): Face3d[] => {
    const a = (2 * Math.PI * k) / FAN_BLADES + Math.PI / 2;
    const [ux, uy, vx, vy] = [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a)];
    // Across the blade its leading edge rises and its trailing edge falls: the pitch.
    const at = (along: number, side: number, half: number): Point3 => ({ x: ux * along + vx * side, y: uy * along + vy * side, z: z + (side / half) * half * lift });
    const quad = [at(inner, -root, root), at(outer, -tip, tip), at(outer, tip, tip), at(inner, root, root)];
    return [face(quad, shades), face([...quad].reverse(), shades)];
  });
  return [...kept, ...blades.flat()];
}
