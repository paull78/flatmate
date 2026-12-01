import { localFacer } from "./local-faces";
import type { Slot } from "./parts/types";
import { defaultParts, partSolids } from "./parts/solids";
import type { Style3d } from "./style";
import type { Face3d, PieceItem, Point3 } from "./types";

// The Globe and Dome pendants in 3D (lightlook.06): their parts but the body (the cord, the canopy and the stem), and the
// body as faces of its own, as the fan's blades (lights.13), since upright prisms can't make a curve. The body's parts
// stay, in the same slot, for a section's cut and the parts rules.
//
//   globe          dome
//     │              │
//   ╭───╮          ╭───╮   a half-sphere bowl, open at the bottom:
//   │   │          ╵   ╵   dark outside, white inside
//   ╰───╯

/** Sides round a pendant's body, and its bands from pole to pole (globe) or pole to rim (dome). */
const SEGMENTS = 12;
const GLOBE_BANDS = 6;
const DOME_BANDS = 4;

type Body = { slot: Slot; inner?: Slot; centre: number; rz: number; bands: number; to: number };

/** The body of a pendant kind, in the local frame, or null for any other kind. */
function bodyOf(item: PieceItem, h: number): Body | null {
  const m = Math.min(item.w, item.d);
  const canopy = Math.min(0.03, 0.1 * h); // the parts' `canopyOf`
  if (item.objectKind === "globePendant") {
    const g = Math.min(m, h - canopy);
    return { slot: "plain", centre: g / 2, rz: g / 2, bands: GLOBE_BANDS, to: Math.PI };
  }
  if (item.objectKind === "domePendant") return { slot: "dark", inner: "plain", centre: 0, rz: Math.min(m / 2, h - canopy), bands: DOME_BANDS, to: Math.PI / 2 };
  return null;
}

/** A Globe or Dome pendant's faces, or null for any other kind. */
export function pendantFaces(owner: string, item: PieceItem, style: Style3d): Face3d[] | null {
  const body = bodyOf(item, item.top - item.bottom);
  if (body === null) return null;
  const kept = partSolids(owner, item, style, defaultParts(item).filter((p) => p.slot !== body.slot)).flatMap((p) => p.faces);
  const { face } = localFacer(owner, item);
  const [rx, ry] = [item.w / 2, item.d / 2];
  const dir = (t: number, a: number): Point3 => ({ x: Math.sin(t) * Math.cos(a), y: Math.sin(t) * Math.sin(a), z: Math.cos(t) });
  const at = (t: number, a: number): Point3 => {
    const n = dir(t, a);
    return { x: rx * n.x, y: ry * n.y, z: body.centre + body.rz * n.z };
  };
  const shade = (slot: Slot) => (item.selected ? style.selected : style.slots[slot]);
  const faces: Face3d[] = [];
  for (let j = 0; j < body.bands; j++) {
    const [t0, t1] = [(body.to * j) / body.bands, (body.to * (j + 1)) / body.bands];
    for (let k = 0; k < SEGMENTS; k++) {
      const [a0, a1] = [(2 * Math.PI * k) / SEGMENTS, (2 * Math.PI * (k + 1)) / SEGMENTS];
      // At a pole a band's quad closes to a triangle.
      const quad = j === 0 ? [at(t0, a0), at(t1, a0), at(t1, a1)] : t1 === Math.PI ? [at(t0, a0), at(t1, a0), at(t0, a1)] : [at(t0, a0), at(t1, a0), at(t1, a1), at(t0, a1)];
      const out = dir((t0 + t1) / 2, (a0 + a1) / 2);
      faces.push(face(quad, shade(body.slot), out));
      if (body.inner) faces.push(face([...quad].reverse(), shade(body.inner), { x: -out.x, y: -out.y, z: -out.z }));
    }
  }
  return [...kept, ...faces];
}
