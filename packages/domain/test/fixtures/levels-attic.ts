import { emptyDocument, type Document } from "../../src/model";
import type { HeadroomLines } from "../../src/queries/headroom";
import { rectangleRoom } from "../../src/scripts";
import { run } from "./levels-house";

// The sloped levels fixture (cycle attic, AC-05 to AC-07): one room under an eave-0 gable, and the same with a hollow
// loft, for the headroom lines and the area above 1.50 m. `levels-house.ts` stays flat: a slope over it would refuse
// its loft and the wall and door on it.
//
//   y 6 ┌────────────────────────────────┐  outer faces x 0..8, y 0..6; 0.20 m walls
//       │ ─ ─ ─ ─ ─ 1.50 (y 4.5) ─ ─ ─ ─ │  gable, falls -y (ridge along x at y 3), eave 0, 45°: ridge 3.00
//       │ ┌─────────┐  2.00 (y 4.0)      │  room "attic": floor x 0.2..7.8, y 0.2..5.8 (42.56 m²)
//       │ │ loft    │  ridge (y 3.0)     │  atticHouse(): hollow loft, top 1.30, x 1..4, y 1.8..4.2
//       │ └─────────┘  2.00 (y 2.0)      │
//       │ ─ ─ ─ ─ ─ 1.50 (y 1.5) ─ ─ ─ ─ │
//   y 0 └────────────────────────────────┘
//      x 0                              x 8

export const ATTIC_ROOM = "attic";
export const ATTIC_LOFT = "loft/k0";

/** The room under the gable, no loft. The walls' centre lines start at 0.1, so the outer faces fall on 0 and 8. */
export function atticShell(): Document {
  return run(emptyDocument(),
    ...rectangleRoom({ x: 0.1, y: 0.1 }, 7.8, 5.8, "shell"),
    { type: "setCeiling", shape: "gable", falls: "-y", height: 0, pitch: 45 },
    { type: "labelZone", id: ATTIC_ROOM, at: { x: 4, y: 3 }, name: "Attic", finish: null });
}

/** The shell with a hollow loft, top 1.30, over x 1..4, y 1.8..4.2. */
export function atticHouse(): Document {
  return run(atticShell(), { type: "addDeck", opId: "loft", preset: "loft", at: { x: 2.5, y: 3 }, w: 3, d: 2.4, top: 1.3 });
}

const mm = (v: number): number => Math.round(v * 1000) / 1000 + 0; // + 0 turns −0 into 0

/**
 * Lines to the mm, each segment as [x0, y0, x1, y1] with its lower point first (by x, then y), the segments sorted:
 * floats put tan 45° slightly off 1, and a ring's direction is not fixed.
 */
export function segmentsMm(lines: readonly HeadroomLines[]): { h: number; segments: number[][] }[] {
  return lines.map(({ h, segments }) => ({
    h,
    segments: segments
      .map(([a, b]) => {
        const [p, q] = [[mm(a.x), mm(a.y)], [mm(b.x), mm(b.y)]];
        const [lo, hi] = (p[0] ?? 0) < (q[0] ?? 0) || ((p[0] ?? 0) === (q[0] ?? 0) && (p[1] ?? 0) <= (q[1] ?? 0)) ? [p, q] : [q, p];
        return [...lo, ...hi];
      })
      .sort((s, t) => s.reduce((d, v, i) => d || v - (t[i] ?? 0), 0)),
  }));
}
