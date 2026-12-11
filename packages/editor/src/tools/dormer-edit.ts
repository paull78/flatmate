import { DORMER_MIN_WIDTH, dormerView, roundMm, type DormerView } from "@fm/domain";
import type { Point } from "@fm/protocol";
import type { DormerEnd, DragTry } from "./types";

// Editing a dormer on the canvas (dormers.12): its front stays on its eave, so a drag slides it along the eave by the
// along-eave part of the stepped delta (the cross part is dropped), and a cheek's grip moves that cheek along the eave
// with the other fixed, its width to the centimetre, never under 0.60 m. I29 refuses the rest, in its words.

const roundCm = (v: number): number => Math.round(v * 100) / 100;

/** Whether a dormer's eave runs along x (a slope falling toward −y or +y). */
export const alongX = (v: Pick<DormerView, "falls">): boolean => v.falls === "-y" || v.falls === "+y";

/** A plan vector's part along a dormer's eave. */
const along = (v: Pick<DormerView, "falls">, d: Point): number => (alongX(v) ? d.x : d.y);

/** A cheek's middle on the plan and its outward normal along the eave. */
export function dormerCheek(v: DormerView, end: DormerEnd): { mid: Point; normal: Point } {
  const t = end === "lo" ? v.at - v.w / 2 : v.at + v.w / 2;
  const across = v.rect.map((p) => (alongX(v) ? p.y : p.x));
  const middle = (Math.min(...across) + Math.max(...across)) / 2;
  const sign = end === "lo" ? -1 : 1;
  return alongX(v) ? { mid: { x: t, y: middle }, normal: { x: sign, y: 0 } } : { mid: { x: middle, y: t }, normal: { x: 0, y: sign } };
}

/** A drag of a selected dormer by `delta` (already stepped): its new centre along the eave; null for a gone dormer. */
export function dormerMoveTry(doc: Parameters<typeof dormerView>[0], id: string, delta: Point): DragTry | null {
  const v = dormerView(doc, id);
  return v ? { kind: "dormerMove", at: roundMm(v.at + along(v, delta)) } : null;
}

/** A cheek's drag by `drag` (plan): the dormer's new centre and width, the other cheek fixed; null for a gone dormer. */
export function dormerSizeTry(doc: Parameters<typeof dormerView>[0], id: string, end: DormerEnd, drag: Point): DragTry | null {
  const v = dormerView(doc, id);
  if (!v) return null;
  const sign = end === "lo" ? -1 : 1;
  const w = Math.max(DORMER_MIN_WIDTH, roundCm(v.w + sign * along(v, drag)));
  const fixed = v.at - (sign * v.w) / 2;
  return { kind: "dormerSize", at: roundMm(fixed + (sign * w) / 2), w };
}
