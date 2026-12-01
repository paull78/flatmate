import { describe, expect, it } from "vitest";
import { linearCords, trackSpots } from "../../src/view/symbols/lights";
import { OBJECT_KINDS } from "@fm/domain";
import { appearanceOf } from "../../src/view3d/parts";
import type { Part } from "../../src/view3d/parts/types";

// The ceiling lights' bodies (lights.12, .27; lights step 08, AC-06): a pendant's shade at the bottom of its height, a
// linear pendant's bar on two cords (lightlook), a track's spots as many in 3D as on the plan. The parts rules for every kind run in
// parts-properties.test.ts.

const partsOf = (kind: string, w: number, d: number, h: number, stem?: number): readonly Part[] => appearanceOf(kind)("standard", w, d, h, undefined, undefined, stem);
const z0 = (p: Part): number => (p.shape === "outline" || p.shape === "ring" ? p.z0 : p.at.z0);
const z1 = (p: Part): number => (p.shape === "outline" || p.shape === "ring" ? p.z1 : p.at.z1);

describe("the ceiling lights' bodies", () => {
  it.each([["globePendant", 0.3, 0.8, "plain"], ["domePendant", 0.4, 0.8, "dark"]] as const)("a %s's shade sits at the bottom of its height, its cord above it", (kind, w, h, slot) => {
    const parts = partsOf(kind, w, w, h);
    const shade = parts.find((p) => p.shape === "outline");
    expect(shade?.slot).toBe(slot);
    expect(Math.min(...parts.map(z0))).toBe(0);
    expect(Math.max(...parts.map(z1))).toBeCloseTo(h, 9);
    const cord = parts.filter((p) => p.shape === "cylinder" && p.at.x1 - p.at.x0 < 0.02);
    expect(cord).toHaveLength(1);
    expect(z0(cord[0] as Part)).toBeGreaterThan(shade ? z1(shade) : 1);
  });

  it("a pendant's stem runs on from its top to what is over it", () => {
    const parts = partsOf("globePendant", 0.3, 0.3, 0.8, 1.1);
    expect(Math.max(...parts.map(z1))).toBeCloseTo(1.1, 9);
  });

  it("a linear pendant hangs a dark bar over a white strip on two metal cords and canopies (lightlook step 01, AC-04)", () => {
    const [w, d, h] = [1.2, 0.1, 0.8];
    const parts = partsOf("linearPendant", w, d, h);
    const strip = parts.find((p) => p.slot === "plain");
    const bar = parts.find((p) => p.slot === "dark");
    expect(strip?.shape).toBe("box");
    expect(bar?.shape).toBe("box");
    expect(strip && z0(strip)).toBe(0);
    expect(bar && strip && z0(bar)).toBeCloseTo(strip ? z1(strip) : 0, 9);
    for (const p of [strip, bar]) if (p?.shape === "box") expect([p.at.x0, p.at.x1, p.at.y0, p.at.y1]).toEqual([-w / 2, w / 2, -d / 2, d / 2]);
    const metal = parts.filter((p) => p.slot === "metal");
    expect(metal).toHaveLength(4); // two cords, two canopies
    for (const x of linearCords(w)) {
      const at = metal.filter((p) => p.shape === "cylinder" && Math.abs((p.at.x0 + p.at.x1) / 2 - x) < 1e-9);
      expect(at).toHaveLength(2);
      expect(Math.max(...at.map(z1))).toBeCloseTo(h, 9);
      expect(Math.min(...at.map(z0))).toBeCloseTo(bar ? z1(bar) : 0, 9);
    }
  });

  it.each([[0.15, 1], [0.35, 2]])("a %s m candle sconce has %s candles under as many shades", (w, n) => {
    const parts = partsOf("candleSconce", w, 0.18, 0.35);
    expect(parts.filter((p) => p.slot === "plain")).toHaveLength(n);
    expect(parts.filter((p) => p.slot === "linen")).toHaveLength(n);
  });

  it("a floor lamp's drum shade is its drawn shape, at its top, over a stem and a base", () => {
    const parts = partsOf("floorLamp", 0.4, 0.4, 1.6);
    const drum = parts.find((p) => p.shape === "outline");
    expect([drum?.slot, drum ? z1(drum) : 0]).toEqual(["linen", 1.6]);
    expect(parts.find((p) => z0(p) === 0)?.slot).toBe("dark");
  });

  it.each([[1.2, 3], [0.6, 2], [2.0, 5], [10, 8]])("a %s m track has %s spots, on the plan and in 3D", (w, n) => {
    expect(trackSpots(w)).toHaveLength(n);
    expect(partsOf("trackLight", w, 0.1, 0.15).filter((p) => p.slot === "dark")).toHaveLength(n);
  });
});

describe("the lights' looks (lightlook step 02, AC-06, AC-07)", () => {
  const LIGHT_KINDS = OBJECT_KINDS.filter((k) => k.light !== null);

  it("no light has a part in fabric: the three shades are linen", () => {
    expect(LIGHT_KINDS.length).toBeGreaterThan(5);
    for (const k of LIGHT_KINDS) {
      for (const p of k.presets) {
        const parts = partsOf(k.id, p.w, p.d.standard ?? p.w, p.h?.standard ?? 0.5);
        expect(parts.filter((q) => q.slot === "fabric"), `${k.id} ${p.id}`).toEqual([]);
      }
    }
    expect(partsOf("tripodLamp", 0.55, 0.55, 1.55).filter((q) => q.slot === "linen")).toHaveLength(1);
  });

  it.each([0.35, 0.6])("a %s m Ceiling light has a 0.12 m metal base over a white diffuser its full width", (w) => {
    const parts = partsOf("ceilingLight", w, w, 0.12);
    const base = parts.filter((p) => p.slot === "metal");
    expect(base).toHaveLength(1);
    const b = base[0];
    if (b?.shape !== "cylinder") throw new Error("the base is a cylinder");
    expect([b.at.x0, b.at.x1, b.at.y0, b.at.y1].map((v) => Math.round(v * 1e9) / 1e9)).toEqual([-0.06, 0.06, -0.06, 0.06]);
    expect(z1(b)).toBeCloseTo(0.12, 9);
    const diffuser = parts.find((p) => p.slot === "plain");
    expect(diffuser?.shape).toBe("outline");
    expect(diffuser && z0(diffuser)).toBe(0);
    expect(diffuser && z1(diffuser)).toBeCloseTo(z0(b), 9);
  });
});
