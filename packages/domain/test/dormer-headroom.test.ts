import type { Point } from "@fm/protocol";
import { describe, expect, it } from "vitest";
import { inConvex } from "../src/geometry";
import type { Document, Dormer } from "../src/model";
import { areaAbove, headroomPieces, roofEdges } from "../src/queries/headroom";
import { dormerViews } from "../src/queries/dormers";
import { zones } from "../src/queries/zones";
import { ceilingRawAt } from "../src/roof";
import { attic, DORMER, withDormers } from "./roof-kit";

// Headroom with dormers (dormers.11, AC-08): the region at z is the main roof's convex region plus each dormer's
// convex piece, its rectangle where its plane is at least z; the plan's lines are that union's edges on the roof, and a
// room's area above 1.50 m counts the pieces once.
//
// The attic: walls' box 0..8 × 0..6, gable eave 0.80 at 45°, so the lower slope's ceiling is 0.80 + y and its 1.50 line
// runs at y 0.70. The room's floor is x 0.2..7.8, y 0.2..5.8.

/** Segments to the mm, each with its lower point first, sorted, as strings. */
const mm = (v: number): number => Math.round(v * 1000) / 1000 + 0;
function segs(list: readonly [Point, Point][]): string[] {
  return list
    .map(([a, b]) => {
      const [p, q] = [[mm(a.x), mm(a.y)], [mm(b.x), mm(b.y)]] as const;
      const [lo, hi] = p[0] < q[0] || (p[0] === q[0] && p[1] <= q[1]) ? [p, q] : [q, p];
      return `${lo[0]},${lo[1]} ${hi[0]},${hi[1]}`;
    })
    .sort();
}
const lower = (list: string[]): string[] => list.filter((s) => Number(s.split(/[ ,]/)[1]) < 3); // the lower slope's

describe("the lines with a dormer", () => {
  it("the 1.50 line stops at the cheeks, and each cheek carries it down to the front where the dormer is above (AC-08)", () => {
    expect(lower(segs(roofEdges(withDormers(attic(), DORMER), 1.5)))).toEqual(["0,0.7 3,0.7", "3,0 3,0.7", "5,0 5,0.7", "5,0.7 8,0.7"]);
  });

  it("the line runs across the dormer where its plane passes 1.50, and the cheeks carry it from there", () => {
    // front 1.40, pitch 20°: its plane is 1.50 at y 0.10 / tan 20° = 0.275, and the main slope at y 0.70.
    const steep = withDormers(attic(), { ...DORMER, height: 1.4, pitch: 20 });
    expect(lower(segs(roofEdges(steep, 1.5)))).toEqual(["0,0.7 3,0.7", "3,0.275 3,0.7", "3,0.275 5,0.275", "5,0.275 5,0.7", "5,0.7 8,0.7"]);
  });

  it("with no dormer the lines are the main roof's alone", () => {
    expect(headroomPieces(attic(), 1.5)).toHaveLength(1);
  });
});

describe("the area above 1.50 m (AC-08)", () => {
  it("grows by the dormer's piece over the room less what the main region already counted", () => {
    const key = (doc: Document): string => zones(doc)[0]?.face.key ?? "";
    const before = areaAbove(attic(), key(attic()), 1.5) ?? Number.NaN;
    const doc = withDormers(attic(), DORMER);
    // The dormer is above 1.50 everywhere: it adds x 3..5 over the floor from y 0.2 to the main line at 0.7.
    expect((areaAbove(doc, key(doc), 1.5) ?? Number.NaN) - before).toBeCloseTo(1, 9);
  });
});

/** A small seeded generator (mulberry32), so a failure reruns the same. */
function rng(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("a fuzz: the region is where the ceiling is at least z", () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    it(`seed ${seed}`, () => {
      const r = rng(seed);
      const between = (lo: number, hi: number): number => lo + (hi - lo) * r();
      const row = (id: string, falls: Dormer["falls"]): Dormer => ({ id, falls, at: between(1.5, 6.5), w: between(0.6, 2.5), height: between(1.1, 2.2), pitch: between(0, 25) }); // at most 2.62 deep: short of the ridge at 3
      const doc = withDormers(attic(), row("a/m0", "-y"), row("b/m0", "+y"));
      const rects = dormerViews(doc).map((v) => v.rect);
      for (let k = 0; k < 40; k++) {
        const z = between(0.9, 3.7);
        const pieces = headroomPieces(doc, z);
        for (let i = 0; i < 50; i++) {
          const p = { x: between(0, 8), y: between(0, 6) };
          const ceiling = ceilingRawAt(doc, p);
          const nearEdge = rects.some((rect) => inConvex(p, rect, 1e-6) && !inConvex(p, rect, -1e-6));
          if (nearEdge || Math.abs(ceiling - z) < 1e-6) continue;
          expect(pieces.some((piece) => inConvex(p, piece, 0)), `z ${z} at ${p.x},${p.y}`).toBe(ceiling >= z);
        }
      }
    });
  }
});
