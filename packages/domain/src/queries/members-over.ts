import { clipHalfPlane, signedArea } from "../geometry";
import type { Point } from "@fm/protocol";
import type { Document } from "../model";
import { roofMembers, type Member } from "./roof-members";

// The roof's members over a footprint (dropclear): the lowest underside of a member whose plan strip overlaps it, for
// a hung piece's drop (fitlower.02). A member's strip is its top edge widened by half its width each side and at each
// end; its underside is its depth under its top, as the samples' members check reads it (treefix.05).

/** The lowest member underside over the footprint, absolute, with its kind; null where no member is over it. */
export type MemberOver = { z: number; kind: Member["kind"] };

const MIN_AREA = 1e-6; // m²: a strip only touching the footprint is not over it

export function membersOver(doc: Document, parts: readonly (readonly Point[])[]): MemberOver | null {
  let lowest: MemberOver | null = null;
  for (const m of roofMembers(doc)) {
    const dx = m.b.x - m.a.x;
    const dy = m.b.y - m.a.y;
    const len = Math.hypot(dx, dy);
    if (len === 0) continue;
    const [ux, uy] = [dx / len, dy / len];
    const half = m.w / 2;
    const corner = (t: number, s: number): Point => ({ x: m.a.x + ux * t - uy * s, y: m.a.y + uy * t + ux * s });
    const strip = [corner(-half, -half), corner(len + half, -half), corner(len + half, half), corner(-half, half)]; // counter-clockwise
    for (const part of parts) {
      let ring: Point[] = [...part];
      strip.forEach((a, i) => (ring = clipHalfPlane(ring, a, strip[(i + 1) % strip.length] ?? a)));
      if (ring.length < 3 || Math.abs(signedArea(ring)) < MIN_AREA) continue;
      for (const p of ring) {
        const t = Math.max(0, Math.min(1, ((p.x - m.a.x) * dx + (p.y - m.a.y) * dy) / (len * len)));
        const z = m.a.z + t * (m.b.z - m.a.z) - m.d;
        if (lowest === null || z < lowest.z) lowest = { z, kind: m.kind };
      }
    }
  }
  return lowest;
}
