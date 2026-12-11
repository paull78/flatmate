import { describe, expect, it } from "vitest";
import type { Document } from "../src/model";
import { roofMembers, type Member, type Point3 } from "../src/queries/roof-members";
import { roofWindowViews } from "../src/queries/roof-windows";
import { segmentIntersection } from "../src/geometry";
import { dormerViews, roofParts } from "../src/roof";
import { STRUCTURE_DEFAULTS, type RoofStructure } from "../src/roof-structure";
import { run } from "./helpers";
import { gable, house, roofed, shed } from "./roof-kit";

// The structure's layout (rafters.05; AC-02, AC-03, AC-06). roof-kit's house: walls' box x 0..6, y 0..2.55 (0.20 m
// walls, inner faces x 0.2 and 5.8); a gable falling −y at 35° from eaves 2.30 has its ridge along x at y 1.275.

const on = (doc: Document, s: Partial<RoofStructure> = {}): Document => run(doc, { type: "setRoofStructure", structure: { ...STRUCTURE_DEFAULTS, ...s } });
const kind = (doc: Document, k: Member["kind"]): Member[] => roofMembers(doc).filter((m) => m.kind === k);
const mm = (v: number): number => Math.round(v * 1000) / 1000 + 0; // + 0 turns −0 into 0
const TAN35 = Math.tan((35 * Math.PI) / 180);

describe("the structure's layout on a gable and a shed", () => {
  it("no structure, no members", () => {
    expect(roofMembers(gable())).toEqual([]);
  });

  it("a gable: rafters on both slopes, centred between the gable walls' inner faces, no gap over the spacing (AC-02)", () => {
    const rafters = kind(on(gable()), "rafter");
    for (const falls of ["-y", "+y"]) {
      const xs = rafters.filter((m) => m.falls === falls).map((m) => mm(m.a.x)).sort((p, q) => p - q);
      expect(xs[0]).toBe(0.23); // flush with the inner face at 0.20, half its 0.06 width in
      expect(xs[xs.length - 1]).toBe(5.77);
      xs.slice(1).forEach((x, i) => expect(x - (xs[i] ?? 0)).toBeLessThanOrEqual(0.6 + 1e-9));
      expect(xs).toHaveLength(11);
    }
    expect(kind(on(gable(), { spacing: 1.2 }), "rafter").filter((m) => m.falls === "-y")).toHaveLength(6);
  });

  it("every member's top lies on its plane to the mm (AC-03)", () => {
    for (const m of roofMembers(on(gable(), { purlins: 2 }))) {
      for (const p of [m.a, m.b]) expect(mm(p.z)).toBe(mm(m.plane.c + m.plane.gx * p.x + m.plane.gy * p.y));
    }
  });

  it("a rafter runs from the walls' box up to the ridge (AC-03)", () => {
    const r = kind(on(gable()), "rafter").find((m) => m.falls === "-y");
    const [low, high] = [r?.a, r?.b].sort((p, q) => (p?.y ?? 0) - (q?.y ?? 0));
    expect([mm(low?.y ?? -1), mm(high?.y ?? -1)]).toEqual([0, 1.275]);
    expect(mm(low?.z ?? 0)).toBe(2.3);
    expect(mm(high?.z ?? 0)).toBe(mm(2.3 + TAN35 * 1.275));
  });

  it("a ridge beam runs along the ridge, between the gable walls", () => {
    const ridge = kind(on(gable()), "ridge");
    expect(ridge).toHaveLength(1);
    expect([mm(ridge[0]?.a.y ?? 0), mm(ridge[0]?.b.y ?? 0)]).toEqual([1.275, 1.275]);
    expect([Math.min(ridge[0]?.a.x ?? 9, ridge[0]?.b.x ?? 9), Math.max(ridge[0]?.a.x ?? 0, ridge[0]?.b.x ?? 0)].map(mm)).toEqual([0.2, 5.8]);
  });

  it("purlins: 0, 1 or 3 per slope at even heights (AC-06)", () => {
    expect(kind(on(gable(), { purlins: 0 }), "purlin")).toEqual([]);
    const one = kind(on(gable()), "purlin").filter((m) => m.falls === "-y");
    expect(one.map((m) => mm(m.a.y))).toEqual([0.638]); // halfway up the slope's run, 0 to 1.275
    const three = kind(on(gable(), { purlins: 3 }), "purlin").filter((m) => m.falls === "-y").map((m) => mm(m.a.y)).sort((p, q) => p - q);
    expect(three).toEqual([0.319, 0.638, 0.956]);
  });

  it("a member carries its kind's size", () => {
    const doc = on(gable(), { rafterWidth: 0.08, rafterDepth: 0.22 });
    expect(kind(doc, "rafter").every((m) => m.w === 0.08 && m.d === 0.22)).toBe(true);
    expect(kind(doc, "ridge").every((m) => m.w === 0.12 && m.d === 0.24)).toBe(true);
  });

  it("a shed: rafters from the low wall to the high wall, no ridge beam", () => {
    const doc = on(shed("-y", 30));
    expect(roofParts(doc).creases).toEqual([]);
    const r = kind(doc, "rafter")[0];
    expect([r?.a.y, r?.b.y].map((v) => mm(v ?? -1)).sort((p, q) => p - q)).toEqual([0, 2.55]);
    expect(kind(doc, "ridge")).toEqual([]);
  });
});

describe("hips and roof windows (AC-04, AC-05)", () => {
  const hipped = (ends: "hips" | "hipStart"): Document => roofed(house(), { height: 2.3, shape: "gable", pitch: 35, falls: "-y", overhang: 0.3, ends });
  /** Whether segment pq crosses segment ab inside both (not at an end). */
  const crosses = (p: Point3, q: Point3, a: { x: number; y: number }, b: { x: number; y: number }): boolean => {
    const r = segmentIntersection(p, q, a, b);
    return r.kind === "point" && r.t > 1e-6 && r.t < 1 - 1e-6 && r.u > 1e-6 && r.u < 1 - 1e-6;
  };

  it.each(["hips", "hipStart"] as const)("with %s: a hip rafter along each hip, and no rafter or purlin crosses a hip (AC-04)", (ends) => {
    const doc = on(hipped(ends));
    const hips = roofParts(doc).creases.filter((c) => c.kind === "hip");
    expect(kind(doc, "hip")).toHaveLength(hips.length);
    expect(hips.length).toBe(ends === "hips" ? 4 : 2);
    for (const m of [...kind(doc, "rafter"), ...kind(doc, "purlin")]) for (const h of hips) expect(crosses(m.a, m.b, h.a, h.b), `${m.kind} ${JSON.stringify(m.a)}`).toBe(false);
    expect(kind(doc, "rafter").filter((m) => m.falls === "-x" || m.falls === "+x").length).toBeGreaterThan(0); // the hipped end's own rafters
  });

  it("a roof window cuts the rafters and purlins crossing it: none lies over its rectangle (AC-05)", () => {
    const doc = on(run(gable(), { type: "addRoofWindow", opId: "sky", at: { x: 3, y: 0.6 }, w: 0.78, l: 0.98 }));
    const rect = roofWindowViews(doc)[0]?.rect;
    if (!rect) throw new Error("no window");
    for (const m of roofMembers(doc)) {
      for (let k = 0; k <= 20; k++) {
        const p = { x: m.a.x + ((m.b.x - m.a.x) * k) / 20, y: m.a.y + ((m.b.y - m.a.y) * k) / 20 };
        const inside = p.x > rect.minX - m.w / 2 + 1e-6 && p.x < rect.maxX + m.w / 2 - 1e-6 && p.y > rect.minY + 1e-6 && p.y < rect.maxY - 1e-6;
        expect(inside, `${m.kind} at ${JSON.stringify(p)}`).toBe(false);
      }
    }
    expect(kind(doc, "rafter").length).toBeGreaterThan(kind(on(gable()), "rafter").length); // cut ones come in two pieces
  });
});

describe("a dormer (dormers.12, AC-12)", () => {
  // At x 3 on the −y slope, 1.60 wide (x 2.2…3.8), 2.70 at its front (y 0), 5°: its back at y ≈ 0.65, under the ridge.
  const dormered = (): Document => on(run(gable(), { type: "addDormer", opId: "dm", falls: "-y", at: 3, w: 1.6, height: 2.7, pitch: 5 }));
  const rectOf = (doc: Document): { minX: number; minY: number; maxX: number; maxY: number } => {
    const ps = dormerViews(doc)[0]?.rect ?? [];
    return { minX: Math.min(...ps.map((p) => p.x)), minY: Math.min(...ps.map((p) => p.y)), maxX: Math.max(...ps.map((p) => p.x)), maxY: Math.max(...ps.map((p) => p.y)) };
  };

  it("the rafters and purlins crossing it are cut at its rectangle: none lies over it, and it has none of its own", () => {
    const doc = dormered();
    const rect = rectOf(doc);
    for (const m of roofMembers(doc)) {
      for (let k = 0; k <= 20; k++) {
        const p = { x: m.a.x + ((m.b.x - m.a.x) * k) / 20, y: m.a.y + ((m.b.y - m.a.y) * k) / 20 };
        const inside = p.x > rect.minX - m.w / 2 + 1e-6 && p.x < rect.maxX + m.w / 2 - 1e-6 && p.y > rect.minY + 1e-6 && p.y < rect.maxY - 1e-6;
        expect(inside, `${m.kind} at ${JSON.stringify(p)}`).toBe(false);
      }
    }
    const cut = kind(doc, "rafter").filter((m) => m.falls === "-y" && Math.min(m.a.x, m.b.x) > rect.minX && Math.max(m.a.x, m.b.x) < rect.maxX);
    expect(cut.length).toBeGreaterThan(0); // the rafters there start at its back
    for (const m of cut) expect(mm(Math.min(m.a.y, m.b.y))).toBe(mm(rect.maxY + m.w / 2)); // clear by half its width, as at a roof window
  });

  it("a purlin crossing it is cut in two", () => {
    const doc = on(run(gable(), { type: "addDormer", opId: "dm", falls: "-y", at: 3, w: 1.6, height: 2.9, pitch: 5 })); // its back past the purlin's line
    const rect = rectOf(doc);
    const plain = kind(on(gable()), "purlin").filter((m) => m.falls === "-y" && m.a.y > rect.minY && m.a.y < rect.maxY);
    expect(plain.length).toBeGreaterThan(0);
    const pieces = kind(doc, "purlin").filter((m) => m.falls === "-y" && plain.some((q) => mm(q.a.y) === mm(m.a.y)));
    expect(pieces).toHaveLength(plain.length * 2);
  });

  it("members away from it are unchanged", () => {
    const away = (doc: Document): Member[] => roofMembers(doc).filter((m) => m.falls === "+y" || m.kind === "ridge");
    expect(away(dormered())).toEqual(away(on(gable())));
  });
});

describe("a low eave", () => {
  it("a member stops where its underside would meet the floor, at its lower end", () => {
    const doc = on(roofed(house(), { height: 0.05, shape: "gable", pitch: 31, falls: "-y", overhang: 0.3, ends: "hipStart" }), { purlins: 3 });
    const ms = roofMembers(doc);
    expect(ms.length).toBeGreaterThan(0);
    for (const m of ms) for (const p of [m.a, m.b]) expect(mm(p.z - m.d), `${m.kind}`).toBeGreaterThanOrEqual(0);
    const r = kind(doc, "rafter").find((m) => m.falls === "-y");
    expect(mm(Math.min(r?.a.z ?? 0, r?.b.z ?? 0))).toBe(0.18); // its underside on the floor
  });
});
