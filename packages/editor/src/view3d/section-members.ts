import type { Point } from "@fm/protocol";
import type { Primitive } from "../view/scene-types";
import { acrossOf, alongOf, clipBy, type SectionFrame } from "./section-cut";
import type { MemberBox } from "./structure-faces";

// The roof's members cut by a section (rafters.04): where the vertical plane through the line crosses a member's box,
// its section, dark like every cut, within the line's ends. The members past the plane are drawn with the rest, beyond.

const EPS = 1e-9;

/** The convex polygon where the plane crosses a box: the crossings of its faces' edges, in the picture's frame. */
function crossing(frame: SectionFrame, box: MemberBox): Point[] {
  const hits: Point[] = [];
  for (const f of box.faces) {
    f.points.forEach((p, i) => {
      const q = f.points[(i + 1) % f.points.length] ?? p;
      const [s, t] = [acrossOf(frame, p), acrossOf(frame, q)];
      if ((s > EPS && t > EPS) || (s < -EPS && t < -EPS) || Math.abs(s - t) < EPS) return;
      const k = s / (s - t);
      hits.push({ x: alongOf(frame, { x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k }), y: p.z + (q.z - p.z) * k });
    });
  }
  if (hits.length < 3) return [];
  const c = { x: hits.reduce((v, p) => v + p.x, 0) / hits.length, y: hits.reduce((v, p) => v + p.y, 0) / hits.length };
  const ring = hits.sort((p, q) => Math.atan2(p.y - c.y, p.x - c.x) - Math.atan2(q.y - c.y, q.x - c.x))
    .filter((p, i, ps) => i === 0 || Math.hypot(p.x - (ps[i - 1]?.x ?? 0), p.y - (ps[i - 1]?.y ?? 0)) > 1e-7);
  const lerp = (p: Point, q: Point, t: number): Point => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
  return clipBy(clipBy(ring, (p) => p.x, lerp), (p) => frame.length - p.x, lerp);
}

/** The members' sections where the line crosses them, in the cut's colour. */
export function memberCuts(frame: SectionFrame, boxes: readonly MemberBox[], cut: string): Primitive[] {
  return boxes.flatMap((b): Primitive[] => {
    const points = crossing(frame, b);
    return points.length >= 3 ? [{ kind: "polygon", points, holes: [], color: cut }] : [];
  });
}
