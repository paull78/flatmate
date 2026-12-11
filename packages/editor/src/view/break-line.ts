import type { Point } from "@fm/protocol";
import type { Primitive } from "./scene-types";

// The plan's break line (stairs.02): where a flight goes on past what the plan shows, a stair's at the cut and a stair
// from below's partway down (atticstair.04). One owner, so both read alike.

export const BREAK_SLANT = 0.07; // m: the break line leans this much either way along the run
const BREAK_OVER = 0.08; // m: and reaches this far past the sides
const BREAK_ZIG = 0.07; // m: the zigzag in its middle

/**
 * The break line across a flight `w` wide at `yb`: leaning along the run, `over` past both sides (a stair's; a stair
 * from below's stays inside its box, whose sides carry its guards), with a zigzag in the middle.
 */
export function breakLine(w: number, yb: number, seg: (a: Point, b: Point) => Primitive, over = BREAK_OVER): Primitive[] {
  const at = (t: number, zig = 0): Point => ({ x: -w / 2 - over + t * (w + 2 * over), y: yb - BREAK_SLANT + t * 2 * BREAK_SLANT + zig });
  const points = [at(0), at(0.42), at(0.47, BREAK_ZIG), at(0.53, -BREAK_ZIG), at(0.58), at(1)];
  return points.slice(1).map((b, i) => seg(points[i] ?? b, b));
}
