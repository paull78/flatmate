import { heightOnPlane, lowestOnPlanes, roofMembers, roofParts, roofStructure, type Document, type Member, type Plane } from "@fm/domain";
import type { Point } from "@fm/protocol";
import { orient, sideShade } from "./prism";
import type { Shades, Style3d } from "./style";
import type { Face3d, Point3 } from "./types";

// The roof's structure in 3D (rafters.04): each member a box hanging from the ceiling's planes, drawn whatever the
// viewer's Roof switch says, in the structure's colour. Wound from outside like every solid (real3d.09).

const OWNER = "structure";
/**
 * Each box is drawn this far inside its true outline: a rafter's seat lies in its wall's clipped top, the end rafters'
 * sides in the gable walls' inner faces and every top in the slab's underside, and two faces in one plane fight.
 */
const INSET = 0.001;

/** Where, along a side line from p0 to p1, `own` stays the lowest plane: a rafter's or purlin's side ends at a hip. */
function onOwn(own: Plane, planes: readonly Plane[], p0: Point, p1: Point): [number, number] | null {
  let [t0, t1] = [0, 1];
  for (const q of planes) {
    const [g0, g1] = [heightOnPlane(own, p0) - heightOnPlane(q, p0), heightOnPlane(own, p1) - heightOnPlane(q, p1)]; // at most 0 where own is lowest
    if (g0 <= 1e-9 && g1 <= 1e-9) continue;
    if (g0 > 1e-9 && g1 > 1e-9) return null;
    const t = g0 / (g0 - g1);
    if (g0 > 1e-9) t0 = Math.max(t0, t);
    else t1 = Math.min(t1, t);
  }
  return t1 - t0 > 1e-6 ? [t0, t1] : null;
}

/**
 * One member's faces, `d` deep. A rafter's or purlin's top lies on its own plane, each side stopping where another
 * plane is lower (a mitre at a hip, inside the hip rafter's width), so every face is flat; a ridge beam's or hip
 * rafter's top lies under the roof, split along its crease so each half is on its own plane.
 */
function memberBox(m: Member, planes: readonly Plane[], shades: Shades): Face3d[] {
  const under = (p: Point): number => lowestOnPlanes(planes, p);
  const d = { x: m.b.x - m.a.x, y: m.b.y - m.a.y };
  const len = Math.hypot(d.x, d.y);
  if (len < 4 * INSET) return [];
  const half = m.w / 2 - INSET;
  const n = { x: (-d.y / len) * half, y: (d.x / len) * half }; // half the width, across
  const top = (p: Point): Point3 => ({ x: p.x, y: p.y, z: under(p) - INSET });
  const low = (p: Point3): Point3 => ({ ...p, z: p.z - m.d + 2 * INSET });
  const trim = { x: (d.x / len) * INSET, y: (d.y / len) * INSET };
  const [a, b] = [{ x: m.a.x + trim.x, y: m.a.y + trim.y }, { x: m.b.x - trim.x, y: m.b.y - trim.y }];
  const crease = m.kind === "ridge" || m.kind === "hip";
  const side = (k: 1 | -1): [Point3, Point3] | null => { // a side line's two top corners
    const [p0, p1] = [{ x: a.x + n.x * k, y: a.y + n.y * k }, { x: b.x + n.x * k, y: b.y + n.y * k }];
    if (crease) return [top(p0), top(p1)];
    const span = onOwn(m.plane, planes, p0, p1);
    if (!span) return null;
    const at = (t: number): Point3 => { const p = { x: p0.x + (p1.x - p0.x) * t, y: p0.y + (p1.y - p0.y) * t }; return { ...p, z: heightOnPlane(m.plane, p) - INSET }; };
    return [at(span[0]), at(span[1])];
  };
  const [left, right] = [side(1), side(-1)];
  if (!left || !right) return [];
  const [[al, bl], [ar, br]] = [left, right];
  const [am, bm] = [top(a), top(b)];
  const centre = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (am.z + bm.z) / 2 - m.d / 2 };
  const face = (ps: Point3[], color: string): Face3d => {
    const c = ps.reduce((s, p) => ({ x: s.x + p.x / ps.length, y: s.y + p.y / ps.length, z: s.z + p.z / ps.length }), { x: 0, y: 0, z: 0 });
    return { points: orient(ps, { x: c.x - centre.x, y: c.y - centre.y, z: c.z - centre.z }), holes: [], color, owner: OWNER };
  };
  const tops = crease ? [face([al, bl, bm, am], shades.top), face([am, bm, br, ar], shades.top)] : [face([al, bl, br, ar], shades.top)];
  return [
    ...tops,
    face([low(al), low(bl), low(br), low(ar)], shades.shaded),
    face([al, bl, low(bl), low(al)], sideShade(n, shades)),
    face([ar, br, low(br), low(ar)], sideShade({ x: -n.x, y: -n.y }, shades)),
    face(crease ? [al, am, ar, low(ar), low(al)] : [al, ar, low(ar), low(al)], sideShade({ x: -d.x, y: -d.y }, shades)), // a crease's ends close up to it
    face(crease ? [bl, bm, br, low(br), low(bl)] : [bl, br, low(br), low(bl)], sideShade(d, shades)),
  ];
}

/** A member's box: its faces and its footprint on the plan, for a section's order. */
export type MemberBox = { key: string; ring: Point[]; faces: Face3d[] };

/** The structure's boxes, member by member; none when it is off. */
export function memberBoxes(doc: Document, style: Style3d): MemberBox[] {
  const s = roofStructure(doc);
  if (!s) return [];
  const planes = roofParts(doc).parts.map((p) => p.plane);
  return roofMembers(doc).flatMap((m, i): MemberBox[] => {
    const faces = memberBox(m, planes, style.slots[s.colour]);
    if (faces.length === 0) return [];
    const d = { x: m.b.x - m.a.x, y: m.b.y - m.a.y };
    const len = Math.hypot(d.x, d.y);
    const n = { x: (-d.y / len) * (m.w / 2), y: (d.x / len) * (m.w / 2) };
    const ring = [{ x: m.a.x + n.x, y: m.a.y + n.y }, { x: m.a.x - n.x, y: m.a.y - n.y }, { x: m.b.x - n.x, y: m.b.y - n.y }, { x: m.b.x + n.x, y: m.b.y + n.y }];
    return [{ key: `structure/${i}`, ring, faces }];
  });
}

/** The structure's faces, member by member; none when it is off. */
export function structureFaces(doc: Document, style: Style3d): Face3d[] {
  return memberBoxes(doc, style).flatMap((b) => b.faces);
}
