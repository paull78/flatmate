import { describe, expect, it } from "vitest";
import { heightOnPlane, lowestOnPlanes } from "../src";

// One owner for a plane's height on the plan (attictidy.04): the roof's parts, the dormers' planes and every reader of
// the ceiling use it, so its arithmetic is written once.

describe("planes", () => {
  const slope = { c: 1.2, gx: 0, gy: 1 }; // rises 1 per metre north
  const other = { c: 7.2, gx: 0, gy: -1 }; // falls 1 per metre north

  it("a plane's height at a point is c + gx·x + gy·y, in that order", () => {
    for (const p of [{ x: 0, y: 0 }, { x: 3.7, y: 2.9 }, { x: -1.3, y: 0.1 }]) {
      for (const q of [slope, other, { c: 0.3, gx: 0.577, gy: -0.25 }]) expect(heightOnPlane(q, p)).toBe(q.c + q.gx * p.x + q.gy * p.y);
    }
  });

  it("the lowest of several planes is the ceiling under a roof's parts; Infinity over none", () => {
    expect(lowestOnPlanes([slope, other], { x: 2, y: 1 })).toBe(2.2); // the south slope is lower there
    expect(lowestOnPlanes([slope, other], { x: 2, y: 5 })).toBe(2.2); // the north one
    expect(lowestOnPlanes([slope, other], { x: 2, y: 3 })).toBe(4.2); // the ridge, where they meet
    expect(lowestOnPlanes([], { x: 0, y: 0 })).toBe(Infinity);
  });
});
