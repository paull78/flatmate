import type { Point } from "@fm/protocol";

// A plane over the plan, z = c + gx·x + gy·y: a roof part's underside, a dormer's plane (attictidy.04). Its height at a
// point is written here once, in this order, so every reader gets the same number to the last bit.

/** A plane over the plan: its height at the origin and its rise per metre along x and y. */
export type PlaneLike = { c: number; gx: number; gy: number };

/** A plane's height at a plan point. */
export const heightOnPlane = (q: PlaneLike, p: Point): number => q.c + q.gx * p.x + q.gy * p.y;

/** The lowest of several planes at a plan point: the ceiling under a roof's parts. Infinity over none. */
export const lowestOnPlanes = (planes: readonly PlaneLike[], p: Point): number => Math.min(...planes.map((q) => heightOnPlane(q, p)));
