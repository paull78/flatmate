import { describe, expect, it } from "vitest";
import type { Point } from "@fm/protocol";
import type { Document } from "../src/model";
import { droppedElevation } from "../src/queries/dropped";
import { candidateShape } from "../src/queries/fit";
import { roofMembers } from "../src/queries/roof-members";
import { STRUCTURE_DEFAULTS } from "../src/roof-structure";
import { run } from "./helpers";
import { house, roofed } from "./roof-kit";

// The drop clears the roof's members (dropclear AC-02, AC-04). roof-kit's house (inner faces x 0.2..5.8, y 0.2..2.35)
// under a gable from eaves 1.00 at 40° falling −y: the slope is about 1.75 high at y 1.0, where a wall light's 1.70
// default doesn't fit. With the structure shown, rafters (0.06 wide, 0.18 deep) cross the slope at most 0.60 apart.

const ROOF = (): Document => roofed(house(), { height: 1.0, shape: "gable", pitch: 40, falls: "-y", overhang: 0.3 });
const SHOWN = (): Document => run(ROOF(), { type: "setRoofStructure", structure: { ...STRUCTURE_DEFAULTS } });
const LIGHT = { kind: "wallLight", state: "s0", rotation: 0, config: "standard", w: 0.12, d: 0.12, h: 0.22, z: 1.7, surface: null };

/** Whether a 0.22 piece at `z` over an unturned `ring` meets a member: sampled on a 25 × 25 grid, its edges included,
 * a member's strip within half its width of its top edge (a hair less, so a strip only touching it doesn't count), its
 * underside its depth under its top (the samples' members check, treefix.05). */
function meets(doc: Document, ring: readonly Point[], z: number): boolean {
  const xs = ring.map((q) => q.x);
  const ys = ring.map((q) => q.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  return roofMembers(doc).some((m) => {
    const [dx, dy] = [m.b.x - m.a.x, m.b.y - m.a.y];
    for (let i = 0; i <= 24; i++) {
      for (let j = 0; j <= 24; j++) {
        const [x, y] = [x0 + ((x1 - x0) * i) / 24, y0 + ((y1 - y0) * j) / 24];
        const t = Math.max(0, Math.min(1, ((x - m.a.x) * dx + (y - m.a.y) * dy) / (dx * dx + dy * dy)));
        if (Math.hypot(x - m.a.x - t * dx, y - m.a.y - t * dy) > m.w / 2 - 1e-6) continue;
        const top = m.a.z + t * (m.b.z - m.a.z);
        if (z < top && z + 0.22 > top - m.d + 1e-9) return true;
      }
    }
    return false;
  });
}

describe("the drop clears the roof's members (dropclear)", () => {
  it("along the slope at y 1.0, a dropped light meets no member, and 1 mm higher it meets one where one limits it (AC-02)", () => {
    const doc = SHOWN();
    let limited = 0;
    for (let x = 2.4; x <= 3.6; x += 0.05) {
      const at = { x, y: 1.0 };
      const drop = droppedElevation(doc, { ...LIGHT, at });
      expect(drop, `x ${x.toFixed(2)}`).not.toBeNull();
      if (drop === null) continue;
      const { ring } = candidateShape("wallLight", at, 0.12, 0.12, 0);
      expect(meets(doc, ring, drop.z), `x ${x.toFixed(2)} at ${drop.z}`).toBe(false);
      if (drop.member !== undefined) {
        limited++;
        expect(drop.member).toBe("rafter");
        expect(meets(doc, ring, drop.z + 0.001), `x ${x.toFixed(2)} 1 mm higher`).toBe(true);
      }
    }
    expect(limited).toBeGreaterThan(0); // some spots lie under a rafter
  });

  it("between two rafters, or with no structure shown, the drop is the roof's surface alone (AC-04)", () => {
    const at = { x: 3, y: 1.0 };
    const plain = droppedElevation(ROOF(), { ...LIGHT, at });
    expect(plain).not.toBeNull();
    expect(plain?.member).toBeUndefined();
    const rafterXs = roofMembers(SHOWN()).filter((m) => m.kind === "rafter").map((m) => m.a.x).sort((p, q) => p - q);
    const gap = rafterXs.findIndex((x, i) => i > 0 && x - (rafterXs[i - 1] ?? 0) > 0.3 && x > 3);
    const mid = ((rafterXs[gap] ?? 0) + (rafterXs[gap - 1] ?? 0)) / 2;
    const between = droppedElevation(SHOWN(), { ...LIGHT, at: { x: mid, y: 1.0 } });
    expect(between).toEqual(droppedElevation(ROOF(), { ...LIGHT, at: { x: mid, y: 1.0 } }));
  });
});
