import type { Point } from "@fm/protocol";
import { describe, expect, it } from "vitest";
import { inConvex } from "../src/geometry";
import type { Document, Dormer } from "../src/model";
import { dormerViews } from "../src/queries/dormers";
import { ceilingOver } from "../src/queries/vertical";
import { ceilingAlongSegment, highestCeilingAlong, highestCeilingOver, roofParts, roofPlanes, type Ends } from "../src/roof";
import { rectDoc, rng } from "./helpers";
import { roofed, withDormers } from "./roof-kit";

// The ceiling queries under dormers against a brute-force oracle (dormers.06): random gables with and without hips,
// one to three dormers on the lower slope, random rectangles and segments; the lowest and highest over each agree with
// the ceiling sampled on a fine grid, where a sample strictly inside a dormer reads its plane and any other the roof.

const STEP = 0.01;
/** Metres: the grid misses an extreme by at most its spacing times the steepest slope (tan 60°), plus a millimetre. */
const TOL = STEP * Math.tan((60 * Math.PI) / 180) + 0.002;

function oracle(doc: Document): (p: Point) => number {
  const planes = roofPlanes(doc);
  const views = dormerViews(doc);
  return (p) => {
    const v = views.find((d) => inConvex(p, d.rect, -1e-9));
    return v ? v.plane.c + v.plane.gx * p.x + v.plane.gy * p.y : Math.min(...planes.map((q) => q.c + q.gx * p.x + q.gy * p.y));
  };
}

/** Samples a rectangle's inside and a hair inside its edges. */
function samples(r: { x0: number; y0: number; x1: number; y1: number }): Point[] {
  const out: Point[] = [];
  const nx = Math.max(2, Math.ceil((r.x1 - r.x0) / STEP));
  const ny = Math.max(2, Math.ceil((r.y1 - r.y0) / STEP));
  for (let i = 0; i <= nx; i += 1) for (let j = 0; j <= ny; j += 1) out.push({ x: r.x0 + 1e-6 + ((r.x1 - r.x0 - 2e-6) * i) / nx, y: r.y0 + 1e-6 + ((r.y1 - r.y0 - 2e-6) * j) / ny });
  return out;
}

function randomDoc(rand: () => number): Document {
  const ends: Ends[] = ["gables", "hipStart", "hipEnd", "hips"];
  const base = roofed(rectDoc(0.1, 0.1, 9.9, 5.9), { height: rand() * 1.5, shape: "gable", pitch: 25 + rand() * 30, falls: "-y", overhang: 0.3, ends: ends[Math.floor(rand() * 4)] ?? "gables" });
  const part = roofParts(base).parts.find((p) => p.falls === "-y");
  const rows: Dormer[] = [];
  for (let k = 0; k < 6 && rows.length < 3; k += 1) {
    const eave = base.ceilings.ceiling?.height ?? 0;
    const pitchMain = base.ceilings.ceiling?.pitch ?? 30;
    const row: Dormer = { id: `d${k}/m0`, falls: "-y", at: Math.round((1.5 + rand() * 7) * 1000) / 1000, w: Math.round((0.6 + rand() * 2.4) * 1000) / 1000, height: Math.round((eave + 0.3 + rand() * 1.2) * 1000) / 1000, pitch: Math.round(rand() * (pitchMain - 5) * 10) / 10 };
    const next = withDormers(base, ...rows, row);
    const view = dormerViews(next).find((v) => v.id === row.id);
    const others = dormerViews(next).filter((v) => v.id !== row.id);
    const fits = view && part && view.rect.every((c) => inConvex(c, part.ring, 1e-9));
    const clear = view && others.every((o) => Math.min(view.rect[1]?.x ?? 0, o.rect[1]?.x ?? 0) <= Math.max(view.rect[0]?.x ?? 0, o.rect[0]?.x ?? 0));
    if (fits && clear) rows.push(row);
  }
  return withDormers(base, ...rows);
}

describe("the ceiling queries under dormers agree with a sampled oracle", () => {
  it.each([1, 2, 3, 4, 5, 6, 7, 8])("seed %i", (seed) => {
    const rand = rng(seed);
    const doc = randomDoc(rand);
    const at = oracle(doc);
    const views = dormerViews(doc);
    for (let n = 0; n < 16; n += 1) {
      const near = n % 2 === 0 ? undefined : views[n % Math.max(1, views.length)]?.rect[n % 4]; // half round a dormer's corner
      const x0 = near ? near.x - rand() * 1.5 : rand() * 8;
      const y0 = near ? Math.max(0, near.y - rand() * 1.5) : rand() * 4;
      const r = { x0, y0, x1: x0 + 0.2 + rand() * 1.8, y1: y0 + 0.2 + rand() * 1.8 };
      const ring = [{ x: r.x0, y: r.y0 }, { x: r.x1, y: r.y0 }, { x: r.x1, y: r.y1 }, { x: r.x0, y: r.y1 }];
      const heights = samples(r).map(at);
      expect(Math.abs(ceilingOver(doc, ring) - Math.min(...heights)), `lowest over ${JSON.stringify(r)}`).toBeLessThanOrEqual(TOL);
      expect(Math.abs(highestCeilingOver(doc, ring) - Math.max(...heights)), `highest over ${JSON.stringify(r)}`).toBeLessThanOrEqual(TOL);
      const along = samples({ x0: r.x0, y0: r.y0, x1: r.x1, y1: r.y0 + 2e-6 }).map(at);
      const [a, b] = [{ x: r.x0, y: r.y0 }, { x: r.x1, y: r.y0 }];
      expect(Math.abs(ceilingAlongSegment(doc, a, b) - Math.min(...along)), `lowest along ${JSON.stringify(r)}`).toBeLessThanOrEqual(TOL);
      expect(Math.abs(highestCeilingAlong(doc, a, b) - Math.max(...along)), `highest along ${JSON.stringify(r)}`).toBeLessThanOrEqual(TOL);
    }
  });

  it("the seeds place dormers", () => {
    const placed = [1, 2, 3, 4, 5, 6, 7, 8].reduce((sum, seed) => sum + dormerViews(randomDoc(rng(seed))).length, 0);
    expect(placed).toBeGreaterThanOrEqual(8);
  });
});
