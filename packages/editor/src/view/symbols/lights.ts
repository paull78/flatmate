import { TAU, arc, inner, seg, type SymbolOf, type SymbolTable } from "./lines";
import type { Primitive } from "../scene-types";

// Lights and fans on the plan (lights.03), in footprint space: x from −w/2 to w/2, y from −d (the front) to 0. A light
// is the trade's symbol, a circle with a cross through it. Above the plan's cut a light keeps its symbol inside its
// dashed outline, the one exception to "no symbol above the cut" (objects-layer.ts).

/** A light: a circle at 70 % of the smaller half-side, crossed corner to corner. */
function light(w: number, d: number): Primitive[] {
  const r = 0.7 * Math.min(w, d) / 2;
  const [cx, cy] = [0, -d / 2];
  const k = r * Math.SQRT1_2;
  return [arc(cx, cy, r, 0, TAU), seg(cx - k, cy - k, cx + k, cy + k), seg(cx - k, cy + k, cx + k, cy - k)];
}

/** m: a track's spots are one every SPOT_EVERY along its length (lights.27); the 3D body reads the same. */
const SPOT_EVERY = 0.4;
/** At most this many spots, as the parts repeat at most 8 times (`MAX_REPEAT`), so a long track keeps the face cap. */
const MAX_SPOTS = 8;

/** Where a track's spots sit along its length, from its centre, in metres: evenly spaced, from two to eight. */
export function trackSpots(w: number): number[] {
  const n = Math.min(MAX_SPOTS, Math.max(2, Math.floor(w / SPOT_EVERY + 1e-9)));
  return Array.from({ length: n }, (_, k) => -w / 2 + (w * (k + 0.5)) / n);
}

/** A track light: a line along its rail and a spot circle at each of its spots. */
function track(w: number, d: number): Primitive[] {
  const cy = -d / 2;
  const r = Math.min(0.35 * d, (0.4 * w) / trackSpots(w).length);
  return [seg(-w / 2, cy, w / 2, cy), ...trackSpots(w).map((x) => arc(x, cy, r, 0, TAU))];
}

/** Where a linear pendant's two cords hang, from its centre, in metres: a sixth of its length in from each end (lightlook.04); the 3D body reads the same. */
export function linearCords(w: number): number[] {
  return [-w / 3, w / 3];
}

/** A linear pendant: a line along its length and a light's circle and cross at each cord. */
function linear(w: number, d: number): Primitive[] {
  const cy = -d / 2;
  const r = Math.min(0.35 * d, 0.15 * w); // a cord is w/6 from its end: the circle stays inside a short, deep one
  const k = r * Math.SQRT1_2;
  const cross = (x: number): Primitive[] => [arc(x, cy, r, 0, TAU), seg(x - k, cy - k, x + k, cy + k), seg(x - k, cy + k, x + k, cy - k)];
  return [seg(-w / 2, cy, w / 2, cy), ...linearCords(w).flatMap(cross)];
}

/** The fan's blades, five round its hub at 72°, each a long narrow outline from the hub to near the rim. */
export const FAN_BLADES = 5;

/** A ceiling fan: a hub circle and five blade outlines round it. */
function fan(w: number, d: number): Primitive[] {
  const r = Math.min(w, d) / 2;
  const [cx, cy] = [0, -d / 2];
  const hub = 0.12 * r;
  const [inner, outer, half] = [hub, 0.92 * r, 0.09 * r];
  const blades = Array.from({ length: FAN_BLADES }, (_, k) => {
    const a = (k * TAU) / FAN_BLADES + TAU / 4;
    const [ux, uy, vx, vy] = [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a)];
    const at = (along: number, side: number): [number, number] => [cx + ux * along + vx * side, cy + uy * along + vy * side];
    const [a0, a1, b1, b0] = [at(inner, -half * 0.6), at(outer, -half), at(outer, half), at(inner, half * 0.6)];
    return [seg(...a0, ...a1), seg(...a1, ...b1), seg(...b1, ...b0)];
  });
  return [arc(cx, cy, hub, 0, TAU), ...blades.flat()];
}

export const LIGHTS: SymbolTable = new Map<string, SymbolOf>([
  ["ceilingLight.standard", (w, d) => inner(light(w, d))],
  ["globePendant.standard", (w, d) => inner(light(w, d))],
  ["domePendant.standard", (w, d) => inner(light(w, d))],
  ["linearPendant.standard", (w, d) => inner(linear(w, d))],
  ["trackLight.standard", (w, d) => inner(track(w, d))],
  ["ceilingFan.standard", (w, d) => inner(fan(w, d))],
  ["wallLight.standard", (w, d) => inner(light(w, d))],
  ["candleSconce.standard", (w, d) => inner(light(w, d))],
  ["floorLamp.standard", (w, d) => inner(light(w, d))],
  ["tripodLamp.standard", (w, d) => inner(light(w, d))],
]);
