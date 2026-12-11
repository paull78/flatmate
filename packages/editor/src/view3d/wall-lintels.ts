import type { Point } from "@fm/protocol";
import { clipRing, mix2 } from "./ceiling-clip";
import { orient, sideShade } from "./prism";
import type { Style3d } from "./style";
import type { Face3d, Point3 } from "./types";
import type { HeadPoint, WallAxes } from "./wall-spans";

// The wall over a To ceiling window (gablewin.15): the traced grid sees its hole as a slot open to the wall's top, and
// these pieces fill the wall back in above the window's top line, under the ceiling once clipped:
//
//      wall's top ─────────────────────        each lintel piece is convex: one per stretch of the top line,
//                  │╲ piece │ piece ╱│         per band of a side, so a cut between the sill and the top
//                  │  ╲     │     ╱  │         never splits one in two
//                  │    ╲   │   ╱    │ ← the top line, and under it a sloped soffit across the wall
//                  │ glass ╲│╱ glass │
//
// Each piece shares its edges with the slot's sides and its neighbours; `wallSeams` drops the shared stretches.

/** A slot: a To ceiling window's kept span and top line, `lo`–`hi` along the wall. */
export type Slot = { lo: number; hi: number; head: readonly HeadPoint[] };

/** Pairs of neighbouring points of a top line: its stretches. */
const stretches = (head: readonly HeadPoint[]): [HeadPoint, HeadPoint][] =>
  head.slice(1).map((b, i): [HeadPoint, HeadPoint] => [head[i] ?? b, b]).filter(([a, b]) => b.s - a.s > 1e-9);

/**
 * The lintel pieces on a long side, as (s, z) rings counter-clockwise: the wall from each stretch of a slot's top line
 * up to the wall's top `top`, kept to the side's `lo`–`hi` and to the band `zLo`–`zHi`.
 */
export function lintelRings(slots: readonly Slot[], lo: number, hi: number, zLo: number, zHi: number, top: number): [number, number][][] {
  const keep = (ring: Point[], d: (p: Point) => number): Point[] => (ring.length < 3 ? ring : clipRing(ring, d, mix2));
  return slots.flatMap((slot) => stretches(slot.head).flatMap(([a, b]) => {
    let ring: Point[] = [{ x: a.s, y: a.z }, { x: b.s, y: b.z }, { x: b.s, y: top }, { x: a.s, y: top }];
    for (const d of [(p: Point) => lo - p.x, (p: Point) => p.x - hi, (p: Point) => zLo - p.y, (p: Point) => p.y - zHi]) ring = keep(ring, d);
    return ring.length < 3 || Math.abs(ringArea(ring)) < 1e-9 ? [] : [ring.map((p): [number, number] => [p.x, p.y])];
  }));
}

/**
 * The soffits: under each sloped stretch of a slot's top line, a quad across the wall facing down into the hole. A level
 * stretch draws none, as no head draws a downward face (sills.18); a sloped one is seen from its high side.
 */
export function soffits(owner: string, axes: WallAxes, slots: readonly Slot[], style: Style3d): Face3d[] {
  const { at, half, along } = axes;
  return slots.flatMap((slot) => stretches(slot.head).flatMap(([a, b]): Face3d[] => {
    const [ds, dz] = [b.s - a.s, b.z - a.z];
    if (Math.abs(dz) < 1e-9) return [];
    const len = Math.hypot(ds, dz);
    const n = { x: (along.x * dz) / len, y: (along.y * dz) / len, z: -ds / len }; // down, out of the stretch
    const points = orient([at(a.s, -half, a.z), at(b.s, -half, b.z), at(b.s, half, b.z), at(a.s, half, a.z)], n);
    return [{ points, holes: [], color: sideShade(n, style.wall), owner }];
  }));
}

/** A slot at a free wall end (`c0` with nothing before it, or `c1` with nothing after): the end face over its top. */
export function slotEnds(owner: string, axes: WallAxes, slots: readonly Slot[], top: number, style: Style3d): Face3d[] {
  const { at, half, along, c0, c1, solidBefore, solidAfter } = axes;
  const ends: [number, number, boolean][] = [[c0, -1, solidBefore], [c1, 1, solidAfter]];
  return slots.flatMap((slot) => ends.flatMap(([s, sign, solid]): Face3d[] => {
    const touches = sign < 0 ? slot.lo <= s + 1e-9 : slot.hi >= s - 1e-9;
    const z = sign < 0 ? slot.head[0]?.z : slot.head[slot.head.length - 1]?.z;
    if (solid || !touches || z === undefined || top - z < 1e-9) return [];
    const n: Point3 = { x: along.x * sign, y: along.y * sign, z: 0 };
    return [{ points: orient([at(s, -half, z), at(s, half, z), at(s, half, top), at(s, -half, top)], n), holes: [], color: sideShade(n, style.wall), owner }];
  }));
}

const ringArea = (r: readonly Point[]): number => r.reduce((sum, p, i) => sum + p.x * (r[(i + 1) % r.length] ?? p).y - (r[(i + 1) % r.length] ?? p).x * p.y, 0) / 2;
