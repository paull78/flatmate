import { describe, expect, it } from "vitest";
import { STRUCTURE_DEFAULTS, execute, roofMembers, roofParts, unwrap, type Document, type RoofStructure } from "@fm/domain";
import { lookScene3d } from "../../src/view3d/look3d";
import { sceneFaces } from "../../src/view3d/scene-faces";
import { structureFaces } from "../../src/view3d/structure-faces";
import { STYLE_3D } from "../../src/view3d/style";
import type { Face3d } from "../../src/view3d/types";
import { view3dFrame } from "../../src/view3d-state";
import { FakeShell } from "../fake-shell";
import { gable, roofed } from "../kit";
import { normal } from "./visible";

// The roof's structure in 3D (rafters.04; AC-07): a box per member hanging from the ceiling's planes, wood or dark,
// with the Roof switch on or off, in the panel and in look.

const on = (doc: Document, s: Partial<RoofStructure> = {}): Document => unwrap(execute(doc, { type: "setRoofStructure", structure: { ...STRUCTURE_DEFAULTS, ...s } })).doc;
const hips = (): Document => roofed({ height: 2.3, shape: "gable", pitch: 35, falls: "-y", overhang: 0.3, ends: "hips" });
const ceilingAt = (doc: Document, p: { x: number; y: number }): number => Math.min(...roofParts(doc).parts.map(({ plane: q }) => q.c + q.gx * p.x + q.gy * p.y));
const centre = (fs: readonly Face3d[]) => {
  const ps = fs.flatMap((f) => f.points);
  return { x: ps.reduce((s, p) => s + p.x, 0) / ps.length, y: ps.reduce((s, p) => s + p.y, 0) / ps.length, z: ps.reduce((s, p) => s + p.z, 0) / ps.length };
};
const owned = (fs: readonly Face3d[]): Face3d[] => fs.filter((f) => f.owner === "structure");

describe("the roof's structure in 3D", () => {
  it("off, no faces; on, a closed box per member, every face wound from outside", () => {
    expect(structureFaces(gable(), STYLE_3D)).toEqual([]);
    for (const doc of [on(gable()), on(hips())]) {
      const members = roofMembers(doc);
      const fs = structureFaces(doc, STYLE_3D);
      expect(members.length).toBeGreaterThan(0);
      let k = 0;
      for (const m of members) {
        const box = fs.slice(k, k + (m.kind === "ridge" || m.kind === "hip" ? 7 : 6));
        k += box.length;
        const c = centre(box);
        for (const f of box) {
          const n = normal(f.points);
          const p = f.points[0] ?? c;
          expect(n.x * (p.x - c.x) + n.y * (p.y - c.y) + n.z * (p.z - c.z), m.kind).toBeGreaterThan(0);
        }
      }
      expect(k).toBe(fs.length);
    }
  });

  it("no member face rises above the ceiling's planes", () => {
    for (const doc of [on(gable(), { purlins: 3 }), on(hips())]) {
      for (const f of structureFaces(doc, STYLE_3D)) for (const p of f.points) expect(p.z).toBeLessThanOrEqual(ceilingAt(doc, p) + 1e-6);
    }
  });

  it("wood by default, Dark changes their colour", () => {
    const shades = (doc: Document): Set<string> => new Set(structureFaces(doc, STYLE_3D).map((f) => f.color));
    const wood = Object.values(STYLE_3D.slots.wood);
    const dark = Object.values(STYLE_3D.slots.dark);
    expect([...shades(on(gable()))].every((c) => wood.includes(c))).toBe(true);
    expect([...shades(on(gable(), { colour: "dark" }))].every((c) => dark.includes(c))).toBe(true);
  });

  it("the panel draws them with the Roof switch off and on", () => {
    const s = FakeShell.withDocument(on(gable()));
    s.ui({ type: "toggle3d" });
    const count = (): number => { const f = view3dFrame(s.state); return f ? owned(sceneFaces(f.scene)).length : 0; };
    const n = structureFaces(on(gable()), STYLE_3D).length;
    expect(count()).toBe(n);
    s.ui({ type: "toggleRoof3d" });
    expect(count()).toBe(n);
  });

  it("look draws them with the roof or without", () => {
    const doc = on(gable());
    const state = Object.keys(doc.states)[0] ?? "";
    for (const roof of [false, true]) {
      const seen = lookScene3d(doc, state, { yaw: 225, tilt: 35 }, STYLE_3D, roof);
      if ("refused" in seen) throw new Error(seen.refused);
      expect(owned(seen.faces).length).toBe(structureFaces(doc, STYLE_3D).length);
    }
  });
});

describe("under a low eave", () => {
  it("no member face dips below the floor, hip rafters included", () => {
    const doc = on(roofed({ height: 0.05, shape: "gable", pitch: 31, falls: "-y", overhang: 0.3, ends: "hipStart" }));
    expect(roofMembers(doc).some((m) => m.kind === "hip")).toBe(true);
    for (const f of structureFaces(doc, STYLE_3D)) for (const p of f.points) expect(p.z, f.color).toBeGreaterThanOrEqual(-1e-9);
  });

  it("a ridge beam's and a hip rafter's ends close up to the crease", () => {
    const crease = roofMembers(on(hips())).filter((m) => m.kind === "ridge" || m.kind === "hip").length;
    expect(structureFaces(on(hips()), STYLE_3D).filter((f) => f.points.length === 5)).toHaveLength(2 * crease);
  });
});
