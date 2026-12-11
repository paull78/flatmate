import { fromBelowOf } from "@fm/domain";
import { BREAK_SLANT, breakLine } from "../break-line";
import type { Primitive } from "../scene-types";
import { inner, seg, type SymbolTable } from "./lines";

// A stair from below on the plan, on paper and on its card (atticstair.04): its treads from the back edge, where you
// arrive, every `going` down to a break line partway down (the flight goes on below the floor), and an arrow down the
// flight. Its "DN" is a label, written where the stairs' are (stairBelowLabel). The front edge is y = −d, the back y = 0.

const BREAK_AT = 0.58; // the break line, as a share of the length from the back edge
const ARROW_FROM = 0.1; // m: the arrow starts this far in from the back edge
const ARROW_SHORT = 0.2; // m: and stops this far short of the break
const HEAD = 0.13; // m: its head's length
const HEAD_HALF = 0.055; // m: and half width

const MIN_D = 0.5; // m: a box shorter than this,
const MIN_W = 0.2; // m: or narrower, has no room for the break line and the arrow: one diagonal says it is there

/** The lines in footprint space: treads, the break line, the arrow; one diagonal in a box too small for them. */
export function stairBelowLines(w: number, d: number, going: number): Primitive[] {
  if (d < MIN_D || w < MIN_W) return [seg(-w / 2, 0, w / 2, -d)];
  const yb = -BREAK_AT * d;
  const treads: Primitive[] = [];
  for (let k = 1; going > 0 && -k * going > yb + BREAK_SLANT; k++) treads.push(seg(-w / 2, -k * going, w / 2, -k * going));
  const tip = yb + ARROW_SHORT;
  const arrow = [seg(0, -ARROW_FROM, 0, tip), seg(-HEAD_HALF, tip + HEAD, 0, tip), seg(HEAD_HALF, tip + HEAD, 0, tip)];
  return [...treads, ...breakLine(w, yb, (a, b) => seg(a.x, a.y, b.x, b.y), 0), ...arrow];
}

export const BELOW: SymbolTable = new Map([
  ["stairFromBelow.standard", (w, d, kind) => inner(stairBelowLines(w, d, fromBelowOf(kind) ?? 0))],
]);
