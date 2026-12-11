// Number helpers shared by the tests: a seeded random source and closeness checks.
import type { Point } from "@fm/protocol";
import { expect } from "vitest";

/** A seeded random source (mulberry32): the same seed gives the same numbers. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Equal to within rounding (under 1e-9 by default). */
export const near = (a: number, b: number, tol = 1e-9): boolean => Math.abs(a - b) < tol;

/** Equal to within a micrometre (1e-6 by default, inclusive). */
export const close = (a: number, b: number, tol = 1e-6): boolean => Math.abs(a - b) <= tol;

/** A matcher for a point at (x, y), to 9 decimals. */
export const nearPoint = (x: number, y: number) => ({ x: expect.closeTo(x, 9), y: expect.closeTo(y, 9) });

/** Whether two points are equal to within rounding. */
export const samePoint = (p: Point, q: Point): boolean => Math.abs(p.x - q.x) < 1e-9 && Math.abs(p.y - q.y) < 1e-9;
