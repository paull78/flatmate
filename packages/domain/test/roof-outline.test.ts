import type { Point } from "@fm/protocol";
import { describe, expect, it } from "vitest";
import { type Document } from "../src/model";
import { FALLS, roofOutline, roofPlanes, type Falls } from "../src/roof";
import { rng, mm } from "./helpers";
import { roofed, house } from "./roof-kit";

// The roof's outline (attic.26, AC-08): the walls' box plus the overhang, cut where a plane falls below the floor. Along
// the eaves it reaches the overhang or eave ÷ tan(pitch), whichever is shorter; gable ends and a shed's high and sloping
// sides keep the whole overhang. house()'s outer box is 0…6 × 0…2.55.

const roof = (shape: "shed" | "gable", falls: Falls, height: number, pitch: number, overhang = 0.3): Document =>
  roofed(house(), { height, shape, pitch, falls, overhang });
/** The outline's extent to the mm, as [minX, maxX, minY, maxY]. */
const extent = (ring: readonly Point[]): number[] => [
  Math.min(...ring.map((p) => p.x)), Math.max(...ring.map((p) => p.x)), Math.min(...ring.map((p) => p.y)), Math.max(...ring.map((p) => p.y)),
].map(mm);
const tan = (degrees: number): number => Math.tan((degrees * Math.PI) / 180);
/** Twice the ring's signed area: positive when it runs counter-clockwise. */
const signedArea = (ring: readonly Point[]): number =>
  ring.reduce((s, p, i) => {
    const q = ring[(i + 1) % ring.length] ?? p;
    return s + p.x * q.y - q.x * p.y;
  }, 0);

describe("the roof's outline", () => {
  it("empty under a flat ceiling and with no floor walls", () => {
    expect(roofOutline(roofed(house(), { height: 2.5, shape: "flat" }))).toEqual([]);
    expect(roofOutline(house())).toEqual([]);
    expect(roofOutline(roofed({ ...house(), walls: {} }, { height: 0, shape: "gable", pitch: 45, falls: "-y", overhang: 0.3 }))).toEqual([]);
  });

  it("a gable at eave 0 ends at the eaves' outer face and keeps 0.30 past the gable ends", () => {
    const ring = roofOutline(roof("gable", "-y", 0, 45));
    expect(ring.length).toBe(4);
    expect(extent(ring)).toEqual([-0.3, 6.3, 0, 2.55]);
  });

  it("the eaves reach eave ÷ tan(pitch), up to the overhang (AC-08)", () => {
    expect(extent(roofOutline(roof("gable", "-y", 0.1, 45)))).toEqual([-0.3, 6.3, -0.1, 2.65]);
    expect(extent(roofOutline(roof("gable", "-y", 0.5, 45)))).toEqual([-0.3, 6.3, -0.3, 2.85]);
    expect(extent(roofOutline(roof("gable", "-y", 0.1, 30)))).toEqual([-0.3, 6.3, -0.173, 2.723]);
    // a clipped ring keeps the promised order: four corners counter-clockwise from (minX, minY)
    expect(roofOutline(roof("gable", "-y", 0.1, 45)).map((p) => [mm(p.x), mm(p.y)])).toEqual([[-0.3, -0.1], [6.3, -0.1], [6.3, 2.65], [-0.3, 2.65]]);
  });

  it("a shed keeps the whole overhang on its high side and both sloping sides", () => {
    expect(extent(roofOutline(roof("shed", "-y", 0, 45)))).toEqual([-0.3, 6.3, 0, 2.85]);
    expect(extent(roofOutline(roof("shed", "+x", 0, 45)))).toEqual([-0.3, 6, -0.3, 2.85]);
  });

  it("a ridge along y: the eaves are the left and right sides", () => {
    expect(extent(roofOutline(roof("gable", "+x", 0, 45)))).toEqual([0, 6, -0.3, 2.85]);
  });

  it("overhang 0 at eave 0 is the box itself, four corners", () => {
    const ring = roofOutline(roof("gable", "-y", 0, 45, 0));
    expect(ring.map((p) => [mm(p.x), mm(p.y)])).toEqual([[0, 0], [6, 0], [6, 2.55], [0, 2.55]]);
  });

  it("today's eave 1.00 at 60° with a 1.00 m overhang stops 0.577 past the eaves", () => {
    expect(extent(roofOutline(roof("gable", "-y", 1, 60, 1)))).toEqual([-1, 7, -0.577, 3.127]);
  });

  it("over random roofs: four corners, the box ⊆ the outline ⊆ the box plus the overhang, every corner on or above the floor", () => {
    const r = rng(26);
    const box = { minX: 0, minY: 0, maxX: 6, maxY: 2.55 };
    for (let n = 0; n < 200; n++) {
      const shape = r() < 0.5 ? "shed" : "gable";
      const falls = FALLS[Math.floor(r() * FALLS.length)] ?? "-y";
      const eave = r() * 3;
      const pitch = 1 + r() * 59;
      const o = r();
      const doc = roof(shape, falls, eave, pitch, o);
      const ring = roofOutline(doc);
      const planes = roofPlanes(doc);
      const where = `case ${n}: ${shape} ${falls} eave ${eave} pitch ${pitch} overhang ${o}`;
      expect(ring.length, where).toBe(4);
      const [first] = ring;
      expect(first?.x, where).toBe(Math.min(...ring.map((p) => p.x)));
      expect(first?.y, where).toBe(Math.min(...ring.map((p) => p.y)));
      expect(signedArea(ring), where).toBeGreaterThan(0);
      for (const p of ring) expect(Math.min(...planes.map((q) => q.c + q.gx * p.x + q.gy * p.y)), where).toBeGreaterThanOrEqual(-1e-9);
      const reach = Math.min(o, eave / tan(pitch));
      const opposite: Record<Falls, Falls> = { "-y": "+y", "+y": "-y", "-x": "+x", "+x": "-x" };
      const toward = new Set<Falls>(shape === "gable" ? [falls, opposite[falls]] : [falls]);
      const want = (side: Falls): number => (toward.has(side) ? reach : o);
      const xs = ring.map((p) => p.x);
      const ys = ring.map((p) => p.y);
      expect(Math.min(...xs) <= box.minX + 1e-9 && Math.max(...xs) >= box.maxX - 1e-9, where).toBe(true);
      expect(Math.min(...ys) <= box.minY + 1e-9 && Math.max(...ys) >= box.maxY - 1e-9, where).toBe(true);
      expect(Math.min(...xs) >= box.minX - o - 1e-9 && Math.max(...xs) <= box.maxX + o + 1e-9, where).toBe(true);
      expect(Math.min(...ys) >= box.minY - o - 1e-9 && Math.max(...ys) <= box.maxY + o + 1e-9, where).toBe(true);
      expect(Math.abs(box.minX - Math.min(...xs) - want("-x")), where).toBeLessThan(1e-9);
      expect(Math.abs(Math.max(...xs) - box.maxX - want("+x")), where).toBeLessThan(1e-9);
      expect(Math.abs(box.minY - Math.min(...ys) - want("-y")), where).toBeLessThan(1e-9);
      expect(Math.abs(Math.max(...ys) - box.maxY - want("+y")), where).toBeLessThan(1e-9);
    }
  });
});
