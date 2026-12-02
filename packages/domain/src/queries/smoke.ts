import type { Point } from "@fm/protocol";
import { add, rotateAbout } from "../geometry";
import { sortedIds } from "../graph";
import { kindOf } from "../kinds";
import { EPS, type Document } from "../model";
import { sizeOf } from "./footprints";
import { isFloor, levelDeckAt, type Level } from "./levels";
import { placementRange } from "./vertical";

// A piece's smoke way (chimney.03, .05, .09, .10): where a stove's pipe or a fireplace's masonry stack stands in its
// piece, one owner for the 3D parts and the plan, and what passes through a loft. Drawn only: nothing is fitted against it.

/** m: a fireplace's masonry stack across and deep (chimney.05). */
export const STACK_W = 0.6;
export const STACK_D = 0.45;
/** m: the most a stove's pipe is across (pieces.04). */
const PIPE = 0.15;
/** The sides of a pipe's outline at a loft. */
const PIPE_SIDES = 16;

/**
 * A smoke way's shape in its piece's frame, the parts' (x across, −w/2 … w/2; y from the front, −d/2, to the back, d/2):
 * a stove's pipe, a circle toward the back of its stove's square (as `woodStove`'s parts place the stove); a fireplace's
 * stack, a 0.60 × 0.45 rectangle at the back of its breast, the hearth being the front 4/9 of its depth. Null for a kind
 * with none.
 */
export type SmokeShape = { shape: "circle"; x: number; y: number; r: number } | { shape: "rect"; x0: number; x1: number; y0: number; y1: number };

export function smokeWayShape(kind: string, w: number, d: number): SmokeShape | null {
  switch (kindOf(kind)?.flue ?? null) {
    case "pipe": {
      const m = Math.min(w, d);
      const [s, back] = [0.53 * m, 0.107 * m];
      return { shape: "circle", x: 0, y: d / 2 - back - 0.3 * s, r: Math.min(PIPE, 0.4 * s) / 2 };
    }
    case "stack": {
      const [sw, sd] = [Math.min(STACK_W, w), Math.min(STACK_D, (5 / 9) * d)];
      return { shape: "rect", x0: -sw / 2, x1: sw / 2, y0: d / 2 - sd, y1: d / 2 };
    }
    case null:
      return null;
  }
}

/** A smoke way passing a level: its piece and its outline there, counter-clockwise in plan coordinates. */
export type SmokeWay = { placement: string; ring: Point[] };

/**
 * The smoke ways passing through `level` in `state` (chimney.03, .10): at a loft's level, each piece with a smoke way
 * whose top lies below the loft deck under the way's centre, its outline there; none at the floor's level. A piece on
 * the loft itself rises from it, so it passes nothing at its own level.
 */
export function smokeWaysAt(doc: Document, level: Level, state: string): SmokeWay[] {
  if (isFloor(level)) return [];
  return sortedIds(doc.placements).flatMap((id) => {
    const p = doc.placements[id];
    const kind = p ? doc.objects[p.object]?.kind : undefined;
    const size = p ? sizeOf(doc, p) : null;
    const shape = kind && size ? smokeWayShape(kind, size.w, size.d) : null;
    const range = placementRange(doc, id);
    if (!p || p.state !== state || !size || !shape || !range) return [];
    // The parts' frame to the plan: y from the back edge's middle (`at`), then turned about it.
    const world = (q: Point): Point => rotateAbout(add(p.at, { x: q.x, y: q.y - size.d / 2 }), p.at, p.rotation);
    const local: Point[] = shape.shape === "rect"
      ? [{ x: shape.x0, y: shape.y0 }, { x: shape.x1, y: shape.y0 }, { x: shape.x1, y: shape.y1 }, { x: shape.x0, y: shape.y1 }]
      : Array.from({ length: PIPE_SIDES }, (_, i) => ({ x: shape.x + shape.r * Math.cos((2 * Math.PI * i) / PIPE_SIDES), y: shape.y + shape.r * Math.sin((2 * Math.PI * i) / PIPE_SIDES) }));
    const centre = world(shape.shape === "rect" ? { x: (shape.x0 + shape.x1) / 2, y: (shape.y0 + shape.y1) / 2 } : { x: shape.x, y: shape.y });
    const deck = levelDeckAt(doc, level, centre);
    if (!deck || range.top > deck.range.bottom + EPS) return [];
    return [{ placement: id, ring: local.map(world) }];
  });
}
